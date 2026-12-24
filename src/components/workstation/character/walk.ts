// He gets up and leaves (ADR-016 §5/§6, plan-0013 slice 12). The one driver
// that moves the figure's root, and only during the ending.
//
// **A pure function of three clocks.** `apply(stands, walks, leaves)` takes the
// seconds played of each beat and writes the whole body, so a skip, a slow frame
// or a restart cannot leave him in a pose no moment of the film contains.
//
// **Feet lead and the body follows.** Footprints are laid along the route once.
// Each frame a foot is either standing on its print or on its way to the next,
// and the legs are solved from the hips down to it: that is why a planted foot
// does not slide. It is the one per-frame solve in the figure, two bones and
// closed-form, and it allocates nothing. The arms keep ADR-013 §1's rule: poses
// solved up front, and only their pivots turn, the wrists' among them.
//
// He never touches the room's own objects except through `propHandles.wayOut`.

import {
  CubicBezierCurve3,
  Quaternion,
  Vector3,
  type Object3D,
} from "three";
import { propHandles, type WayOut } from "../scene/propHandles";
import { ARM_JOINTS, armPointLocal, LEG_JOINTS } from "./buildBody";
import { headOffset } from "./idle";

export interface WalkRig {
  root: Object3D;
  torso: Object3D;
  legs: { hip: Object3D; knee: Object3D; ankle: Object3D }[];
  arms: { shoulder: Object3D; elbow: Object3D; wrist: Object3D }[];
}

export interface Walk {
  /** Seconds played of `stands`, `walks` and `lampOff`. */
  apply(stands: number, walks: number, leaves: number): void;
  /** Back in the chair, exactly as built, with the chair and the door too. */
  reset(): void;
}

/** Index 0 is his right, +X; 1 is his left. */
const SIDES = [1, -1] as const;

const smooth = (t: number) => {
  const k = Math.min(Math.max(t, 0), 1);
  return k * k * (3 - 2 * k);
};
/** Eased 0→1 between two times. */
const ramp = (t: number, from: number, to: number) =>
  smooth((t - from) / (to - from));
/** Up and back down between two times. */
const swell = (t: number, from: number, to: number) => {
  const k = Math.min(Math.max((t - from) / (to - from), 0), 1);
  return Math.sin(k * Math.PI) ** 2;
};
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

// --- Proportions ---------------------------------------------------------------

const THIGH = LEG_JOINTS.hip.distanceTo(LEG_JOINTS.knee);
const SHIN = LEG_JOINTS.knee.distanceTo(LEG_JOINTS.ankle);
const ANKLE_Y = LEG_JOINTS.ankle.y;
const SEAT_HIP_Y = LEG_JOINTS.hip.y;
/** Hips when he stands, a hair short of locked knees… */
const STAND_HIP_Y = ANKLE_Y + (THIGH + SHIN) * 0.985;
/** …and the lowest they dip with both feet down, mid-stride. */
const STRIDE_HIP_Y = STAND_HIP_Y - 0.034;
const STANCE = 0.095;

// --- Where he goes --------------------------------------------------------------

/** Standing place: far enough back from the desk to turn in front of the
 *  chair, which rolls to `CHAIR_Z`. */
const STAND_Z = 0.27;
const ROLL_BACK = 0.32;
/** Into `stands`: he pushes off, and the sound of it starts. */
export const PUSH_BACK_AT_S = 0.3;
const CHAIR_SEAT_Z = 0.1;
const CHAIR_Z = 0.86;
/** He stops this far short of the doorway, beside the lamp. */
const DOORSTEP = 0.36;

const STEP_S = 0.58;
const STEPS_TO_DOOR = 6;
const STEPS_OUT = 5;
const LIFT = 0.085;
const LEAVE_AT = 0.95;
/** Door, fully open. A little past square, so it is out of his way. */
const DOOR_OPEN = 1.8;

// --- Arms -----------------------------------------------------------------------

type ArmQuats = { shoulder: Quaternion; elbow: Quaternion };

/** Directions for a right arm; the left mirrors x. */
function armToward(side: number, upper: Vector3, fore: Vector3): ArmQuats {
  const flip = (v: Vector3) => new Vector3(v.x * side, v.y, v.z).normalize();
  const upperRest = flip(ARM_JOINTS.elbow.clone().sub(ARM_JOINTS.shoulder));
  const foreRest = flip(ARM_JOINTS.wrist.clone().sub(ARM_JOINTS.elbow));
  const shoulder = new Quaternion().setFromUnitVectors(upperRest, flip(upper));
  const elbow = new Quaternion().setFromUnitVectors(
    foreRest,
    flip(fore).applyQuaternion(shoulder.clone().invert()),
  );
  return { shoulder, elbow };
}

/** The palm to a point in the torso's space, elbow hanging down and out. */
function armTo(side: number, target: Vector3): ArmQuats {
  const at = (v: Vector3) => new Vector3(v.x * side, v.y, v.z);
  const root = at(ARM_JOINTS.shoulder);
  const upperRest = at(ARM_JOINTS.elbow).sub(root);
  const foreRest = armPointLocal(side === 1 ? 1 : -1, "palm");
  const a = upperRest.length();
  const b = foreRest.length();
  const along = target.clone().sub(root);
  const reach = Math.min(along.length(), a + b - 0.002);
  along.normalize();
  const x = (a * a - b * b + reach * reach) / (2 * reach);
  const y = Math.sqrt(Math.max(a * a - x * x, 0));
  const down = new Vector3(side * 0.3, -1, 0.2);
  down.addScaledVector(along, -down.dot(along)).normalize();
  const upper = along.clone().multiplyScalar(x).addScaledVector(down, y);
  const fore = along.clone().multiplyScalar(reach).sub(upper);
  const shoulder = new Quaternion().setFromUnitVectors(
    upperRest.normalize(),
    upper.normalize(),
  );
  const elbow = new Quaternion().setFromUnitVectors(
    foreRest.normalize(),
    fore.normalize().applyQuaternion(shoulder.clone().invert()),
  );
  return { shoulder, elbow };
}

// --- Footprints ------------------------------------------------------------------

interface Print {
  x: number;
  z: number;
  yaw: number;
}

/** One stretch of walking: a route, and where every foot comes down on it. */
interface Stretch {
  steps: number;
  /** 0 or 1: whose foot goes first. */
  first: number;
  /** `prints[k + 1]` is footfall k; −1 and 0 are where the feet start. */
  prints: Print[];
  /** How far along the body is at each footfall. */
  along: number[];
  length: number;
  /** Even samples of the route: x, z and heading. */
  x: number[];
  z: number[];
  heading: number[];
  startYaw: number;
}

const SAMPLES = 80;
/** Footfalls over which he turns from how he stood to where he is going. */
const TURN_STEPS = 2;

const at = (list: number[], share: number) => {
  const f = Math.min(Math.max(share, 0), 1) * (list.length - 1);
  const i = Math.min(Math.floor(f), list.length - 2);
  return mix(list[i], list[i + 1], f - i);
};

function layStretch(
  curve: CubicBezierCurve3,
  steps: number,
  first: number,
  startYaw: number,
  endYaw: number | null,
): Stretch {
  const x: number[] = [];
  const z: number[] = [];
  const heading: number[] = [];
  const p = new Vector3();
  const d = new Vector3();
  for (let i = 0; i <= SAMPLES; i++) {
    curve.getPointAt(i / SAMPLES, p);
    curve.getTangentAt(i / SAMPLES, d);
    x.push(p.x);
    z.push(p.z);
    // He faces −Z at yaw 0. Kept continuous, or a blend goes the long way.
    let yaw = Math.atan2(-d.x, -d.z);
    const last = heading[i - 1] ?? startYaw;
    while (yaw - last > Math.PI) yaw -= Math.PI * 2;
    while (yaw - last < -Math.PI) yaw += Math.PI * 2;
    heading.push(yaw);
  }
  if (endYaw !== null) {
    for (let i = 0; i <= SAMPLES; i++) {
      heading[i] = mix(heading[i], endYaw, ramp(i / SAMPLES, 0.72, 1));
    }
  }
  const length = curve.getLength();
  const stride = length / (steps - 1);
  const reached = (k: number) =>
    k <= 0 ? 0 : k >= steps - 1 ? length : k * stride;
  const prints: Print[] = [];
  const along: number[] = [];
  for (let k = -1; k <= steps; k++) {
    const share = reached(k) / length;
    const yaw = mix(startYaw, at(heading, share), smooth(k / TURN_STEPS));
    const foot = (k & 1) === 1 ? first : 1 - first;
    const out = STANCE * SIDES[foot];
    prints.push({
      x: at(x, share) + Math.cos(yaw) * out,
      z: at(z, share) - Math.sin(yaw) * out,
      yaw,
    });
    if (k >= 0) along.push((reached(k) + reached(k - 1)) / 2);
  }
  return { steps, first, prints, along, length, x, z, heading, startYaw };
}

/** Distance along the route at `q` footfalls, with no jolt at any of them. */
function travelled(stretch: Stretch, q: number): number {
  const { along, steps } = stretch;
  const i = Math.min(Math.floor(q), steps - 1);
  const t = q - i;
  const slope = (k: number) =>
    k <= 0 || k >= steps ? 0 : (along[k + 1] - along[k - 1]) / 2;
  const t2 = t * t;
  const t3 = t2 * t;
  return (
    along[i] * (2 * t3 - 3 * t2 + 1) +
    slope(i) * (t3 - 2 * t2 + t) +
    along[i + 1] * (3 * t2 - 2 * t3) +
    slope(i + 1) * (t3 - t2)
  );
}

/** How near its footfall a moving foot is already down: the end of `stride`'s
 *  swing, both feet being on the floor for a moment either side. */
const TOUCHDOWN = 0.09;

/** Footfalls so far, for the sound of them. Same clocks as `Walk.apply`. */
export function footfalls(walks: number, leaves: number): number {
  const landed = (seconds: number, steps: number) =>
    Math.min(Math.max(Math.floor(seconds / STEP_S + TOUCHDOWN), 0), steps);
  return (
    landed(walks, STEPS_TO_DOOR) + landed(leaves - LEAVE_AT, STEPS_OUT)
  );
}
/** The ones inside the room; the rest are down the hall. */
export const FOOTFALLS_IN_ROOM = STEPS_TO_DOOR;
/** Into `leaves`: his hand is on the handle, just before the leaf moves. */
export const DOOR_SOUND_AT_S = 0.4;

export function createWalk(rig: WalkRig): Walk {
  const { root, torso, legs, arms } = rig;
  const identity = new Quaternion();
  const X = new Vector3(1, 0, 0);
  const Y = new Vector3(0, 1, 0);

  // Named arm poses, one per side.
  const pose = (upper: Vector3, fore: Vector3) =>
    SIDES.map((side) => armToward(side, upper, fore));
  const typing = SIDES.map(() => ({ shoulder: identity, elbow: identity }));
  const lap = pose(new Vector3(0.15, -0.85, -0.42), new Vector3(-0.1, -0.3, -1));
  const hang = pose(new Vector3(0.13, -1, 0.05), new Vector3(0.02, -1, -0.16));
  /** Elbows in, for the doorway. */
  const tucked = pose(new Vector3(0.03, -1, 0.05), new Vector3(-0.06, -0.95, -0.3));
  const bent = pose(new Vector3(0.13, -1, 0.05), new Vector3(-0.05, -0.8, -0.6));
  const stretch = pose(new Vector3(0.5, 0.9, 0), new Vector3(-0.3, 1, 0.06));
  const push = pose(new Vector3(0.1, -0.6, -0.8), new Vector3(0.05, 0.2, -1));

  // A hand is built to type: bent up at the wrist, palm down. Hanging, that is a palm
  // turned to the back. Let go, the thumb comes forward and the wrist straightens.
  const loose = SIDES.map((side) => {
    const fore = ARM_JOINTS.wrist.clone().sub(ARM_JOINTS.elbow).normalize();
    fore.x *= side;
    return new Quaternion()
      .setFromAxisAngle(fore, 1.3 * side)
      .multiply(new Quaternion().setFromAxisAngle(X, -0.34));
  });

  // Rest directions of the leg bones, for the solve.
  const bones = SIDES.map((side) => {
    const j = (v: Vector3) => new Vector3(v.x * side, v.y, v.z);
    const hip = j(LEG_JOINTS.hip);
    const knee = j(LEG_JOINTS.knee);
    const ankle = j(LEG_JOINTS.ankle);
    return {
      hip,
      thigh: knee.clone().sub(hip).normalize(),
      shin: ankle.clone().sub(knee).normalize(),
    };
  });

  let way: WayOut | null = null;
  let toDoor: Stretch | null = null;
  let out: Stretch | null = null;
  let lampReach: ArmQuats | null = null;

  const prepare = (found: WayOut) => {
    way = found;
    const { door, lampSwitch } = found;
    const stopZ = door.z + DOORSTEP;
    // Out past the end of the desk, then down the lane between it and the amp.
    toDoor = layStretch(
      new CubicBezierCurve3(
        new Vector3(0, 0, STAND_Z),
        new Vector3(-0.85, 0, STAND_Z + 0.13),
        new Vector3(door.x + 0.02, 0, STAND_Z - 0.02),
        new Vector3(door.x, 0, stopZ),
      ),
      STEPS_TO_DOOR,
      1,
      0,
      0,
    );
    // Through it, then along the hall and out of sight behind the wall.
    out = layStretch(
      new CubicBezierCurve3(
        new Vector3(door.x, 0, stopZ),
        new Vector3(door.x, 0, door.z - 0.2),
        new Vector3(door.x + 0.02, 0, door.z - 0.72),
        new Vector3(door.x + 0.62, 0, door.z - 0.74),
      ),
      STEPS_OUT,
      0,
      0,
      null,
    );
    // The switch, as his left hand sees it from the doorstep.
    lampReach = armTo(
      -1,
      new Vector3(
        lampSwitch.x - door.x + 0.03,
        lampSwitch.y - (STAND_HIP_Y - SEAT_HIP_Y),
        lampSwitch.z - stopZ + 0.02,
      ),
    );
  };

  // --- Per-frame scratch -----------------------------------------------------
  const hipToFoot = new Vector3();
  const forward = new Vector3();
  const bone = new Vector3();
  const lower = new Vector3();
  const turn = new Quaternion();
  const undo = new Quaternion();

  /** Hips to a foot on (or over) the floor. `yaw` and `pitch` are the foot's. */
  const setLeg = (
    i: number,
    x: number,
    lift: number,
    z: number,
    yaw: number,
    pitch: number,
  ) => {
    const { hip, thigh, shin } = bones[i];
    const facing = root.rotation.y;
    const dx = x - root.position.x;
    const dz = z - root.position.z;
    const c = Math.cos(facing);
    const s = Math.sin(facing);
    hipToFoot.set(
      dx * c - dz * s - hip.x,
      ANKLE_Y + lift - root.position.y - hip.y,
      dx * s + dz * c - hip.z,
    );
    const reach = Math.min(hipToFoot.length(), THIGH + SHIN - 0.0005);
    hipToFoot.normalize();
    const along = (THIGH * THIGH - SHIN * SHIN + reach * reach) / (2 * reach);
    const bend = Math.sqrt(Math.max(THIGH * THIGH - along * along, 0));
    // Knees go forward, toward the toes, and never the other way.
    forward.set(-Math.sin(yaw - facing), 0.02, -Math.cos(yaw - facing));
    forward.addScaledVector(hipToFoot, -forward.dot(hipToFoot)).normalize();
    bone.copy(hipToFoot).multiplyScalar(along).addScaledVector(forward, bend);
    lower.copy(hipToFoot).multiplyScalar(reach).sub(bone).normalize();
    bone.normalize();

    const leg = legs[i];
    leg.hip.quaternion.setFromUnitVectors(thigh, bone);
    lower.applyQuaternion(undo.copy(leg.hip.quaternion).invert());
    leg.knee.quaternion.setFromUnitVectors(shin, lower);
    // The sole takes its angle from the floor, not from the shin.
    leg.ankle.quaternion
      .copy(leg.hip.quaternion)
      .multiply(leg.knee.quaternion)
      .invert()
      .multiply(turn.setFromAxisAngle(Y, yaw - facing))
      .multiply(undo.setFromAxisAngle(X, pitch));
  };

  const setArm = (i: number, a: ArmQuats, b: ArmQuats, t: number) => {
    arms[i].shoulder.quaternion.slerpQuaternions(a.shoulder, b.shoulder, t);
    arms[i].elbow.quaternion.slerpQuaternions(a.elbow, b.elbow, t);
  };
  /** Ease an arm from the pose it was just given toward another. */
  const easeArm = (i: number, to: ArmQuats, t: number) => {
    arms[i].shoulder.quaternion.slerp(to.shoulder, t);
    arms[i].elbow.quaternion.slerp(to.elbow, t);
  };

  /** 0 as he types, 1 let go. */
  const loosen = (i: number, t: number) => {
    arms[i].wrist.quaternion.slerpQuaternions(identity, loose[i], t);
  };

  /** Lean the body above the hips; negative is forward. */
  const lean = (pitch: number, twist: number) => {
    torso.rotation.set(pitch, twist, 0);
    // About the hips, though the group's own origin is on the floor.
    const y = SEAT_HIP_Y;
    torso.position.set(
      0,
      y - Math.cos(pitch) * y,
      -Math.sin(pitch) * y,
    );
  };

  const stand = (t: number) => {
    const back = ramp(t, PUSH_BACK_AT_S, 1);
    const up = ramp(t, 1.5, 2.6);
    const z = mix(ROLL_BACK * back, STAND_Z, up);
    root.position.set(0, mix(SEAT_HIP_Y, STAND_HIP_Y, up) - SEAT_HIP_Y, z);
    root.rotation.y = 0;

    // Feet stay put while he rolls, then come back under him one at a time.
    for (let i = 0; i < 2; i++) {
      const from = i === 0 ? 0.95 : 1.2;
      const step = ramp(t, from, from + 0.32);
      setLeg(
        i,
        SIDES[i] * mix(LEG_JOINTS.ankle.x, STANCE, step),
        0.05 * swell(t, from, from + 0.32),
        mix(LEG_JOINTS.ankle.z, STAND_Z + LEG_JOINTS.hip.z, step),
        0,
        0,
      );
    }

    if (way) {
      way.chair.position.z = mix(
        CHAIR_SEAT_Z + ROLL_BACK * back,
        CHAIR_Z,
        ramp(t, 1.75, 2.7),
      );
    }

    // Weight forward to get up, then a stretch back.
    const reachUp = swell(t, 2.65, 4.35);
    lean(-0.62 * swell(t, 1.1, 2.6) + 0.1 * reachUp, 0);
    for (let i = 0; i < 2; i++) {
      setArm(i, typing[i], lap[i], ramp(t, 0.1, 0.7));
      easeArm(i, hang[i], ramp(t, 1.9, 2.7));
      easeArm(i, stretch[i], reachUp);
      loosen(i, ramp(t, 1.5, 2.6) * (1 - 0.7 * reachUp));
    }

    // To whoever is watching, for the last line.
    const turned = ramp(t, 4.2, 4.9);
    headOffset.yaw = -1 * turned;
    headOffset.pitch = 0.12 * reachUp + 0.1 * turned;
  };

  /** Body and legs at `q` footfalls into a stretch. */
  const stride = (way: Stretch, q: number) => {
    const { steps, first, prints } = way;
    const share = travelled(way, q) / way.length;
    const yaw = mix(way.startYaw, at(way.heading, share), smooth(q / TURN_STEPS));
    // Full gait in the middle, standing at both ends.
    const going = smooth(Math.min(q, steps - q));
    const sway =
      0.016 * going * Math.sin(Math.PI * q) * (first === 1 ? 1 : -1);
    root.position.set(
      at(way.x, share) + Math.cos(yaw) * sway,
      mix(
        STAND_HIP_Y,
        STRIDE_HIP_Y + 0.013 * (1 - Math.cos(2 * Math.PI * q)),
        going,
      ) - SEAT_HIP_Y,
      at(way.z, share) - Math.sin(yaw) * sway,
    );
    root.rotation.y = yaw;

    const step = Math.min(Math.floor(q) + 1, steps);
    const moving = (step & 1) === 1 ? first : 1 - first;
    // Both feet are down for a moment either side of a footfall.
    const u = Math.min(Math.max((q - step + 1 - TOUCHDOWN) / (1 - 2 * TOUCHDOWN), 0), 1);
    const from = prints[step - 1];
    const to = prints[step + 1];
    const held = prints[step];
    const k = smooth(u);
    const air = Math.sin(Math.PI * u);
    const offset = LEG_JOINTS.hip.z;
    const place = (i: number, x: number, up: number, z: number, footYaw: number, pitch: number) =>
      setLeg(
        i,
        x + Math.sin(footYaw) * offset,
        up,
        z + Math.cos(footYaw) * offset,
        footYaw,
        pitch,
      );
    place(1 - moving, held.x, 0, held.z, held.yaw, 0);
    place(
      moving,
      mix(from.x, to.x, k),
      LIFT * air,
      mix(from.z, to.z, k),
      mix(from.yaw, to.yaw, k),
      // Heel first off the floor, toes up as it lands.
      air * (-0.42 * (1 - u) + 0.2 * u),
    );

    // Arms swing against the legs, the elbow folding as each comes forward.
    const beat = Math.sin(Math.PI * (q - 0.5)) * going;
    for (let i = 0; i < 2; i++) {
      const swing = beat * SIDES[i] * (first === 1 ? 1 : -1);
      setArm(i, hang[i], bent[i], going * (0.3 + 0.3 * swing));
      arms[i].shoulder.quaternion.premultiply(
        turn.setFromAxisAngle(X, 0.42 * swing),
      );
      loosen(i, 1);
    }
    lean(-0.045 * going, 0.05 * beat * (first === 1 ? -1 : 1));
  };

  return {
    apply(stands, walks, leaves) {
      if (!way) {
        if (!propHandles.wayOut) return;
        prepare(propHandles.wayOut);
      }
      if (!way || !toDoor || !out || !lampReach) return;

      // The chair ends where standing up left it, however late we join.
      stand(stands);
      way.doorLeaf.rotation.y = DOOR_OPEN * ramp(leaves, 0.45, 1.35);
      root.visible = true;
      if (walks <= 0) return;

      const line = Math.min(walks / STEP_S, STEPS_TO_DOOR);
      if (leaves <= LEAVE_AT) {
        stride(toDoor, line);
        const arrived = STEPS_TO_DOOR * STEP_S;
        const lampward =
          ramp(walks, arrived - 0.25, arrived + 0.65) *
          (1 - ramp(leaves, 0.15, 0.8));
        easeArm(1, lampReach, lampward);
        loosen(1, 1 - 0.5 * lampward);
        easeArm(0, push[0], ramp(leaves, 0.2, 0.7));
        loosen(0, 1 - ramp(leaves, 0.2, 0.7));
        headOffset.yaw = mix(-1, 0, ramp(walks, 0, 0.7)) + 0.6 * lampward;
        headOffset.pitch = 0.1 * (1 - ramp(walks, 0, 0.7));
        return;
      }
      const gone = Math.min((leaves - LEAVE_AT) / STEP_S, STEPS_OUT);
      stride(out, gone);
      easeArm(0, push[0], 1 - ramp(gone, 0.1, 1));
      loosen(0, ramp(gone, 0.1, 1));
      const narrow = 0.85 * (1 - ramp(gone, 3, 4));
      easeArm(0, tucked[0], narrow * ramp(gone, 0.3, 1));
      easeArm(1, tucked[1], narrow * ramp(gone, 0, 0.7));
      headOffset.yaw = 0;
      headOffset.pitch = 0;
      if (gone >= STEPS_OUT) {
        // Behind the wall. Under the floor too, so the shadows that follow his
        // feet go with him.
        root.visible = false;
        root.position.y = -10;
      }
    },
    reset() {
      root.visible = true;
      root.position.set(0, 0, 0);
      root.rotation.set(0, 0, 0);
      torso.position.set(0, 0, 0);
      torso.rotation.set(0, 0, 0);
      for (const leg of legs) {
        leg.hip.quaternion.identity();
        leg.knee.quaternion.identity();
        leg.ankle.quaternion.identity();
      }
      for (const arm of arms) {
        arm.shoulder.quaternion.identity();
        arm.elbow.quaternion.identity();
        arm.wrist.quaternion.identity();
      }
      headOffset.yaw = 0;
      headOffset.pitch = 0;
      if (way) {
        way.chair.position.z = CHAIR_SEAT_Z;
        way.doorLeaf.rotation.y = 0;
      }
    },
  };
}
