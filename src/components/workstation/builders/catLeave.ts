// The cats follow him out (ADR-016 §5, plan-0013 slice 13). Nimbus first, then
// Ivy, who stops at the door for one look back.
//
// Built like `character/walk.ts`: a pure function of the seconds played, with
// footprints fixed on the route and each leg solved down to its own, so paws do
// not slide. `catPlay.ts` runs before it every frame and still breathes for them;
// this has the last word on whatever it moves.
//
// **A loaf is the wrong shape to walk in.** Sitting, the body is a capsule lying
// ACROSS the cat. `rise` narrows and lengthens it, spreads the hips along it and
// lifts it onto its legs, and at 0 leaves everything exactly as built.

import { CatmullRomCurve3, Quaternion, Vector3, type Object3D } from "three";
import { CAT_LOWER, CAT_UPPER, type CatLegs } from "./cat";
import { aimLimb, limbRest, twoBoneElbow, type LimbRest } from "./limb";

export interface CatWalk {
  up: number;
  across: number;
  along: number;
  /** Where the tail's root goes. */
  tail: Vector3;
}

export interface CatLeaveRig {
  root: Object3D;
  neck: Object3D;
  body: Object3D;
  chest: Object3D;
  tail: Object3D;
  stance: CatLegs;
  /** How this cat's body turns from sitting to walking. */
  walk: CatWalk;
  /** Shown only while it sits. */
  sitting: Object3D[];
  /** Front right, front left, back right, back left. */
  legs: { hip: Object3D; knee: Object3D; paw: Object3D }[];
  /** Limbs and back paws: hidden in the loaf. */
  hidden: Object3D[];
}

export interface CatLeave {
  apply(seconds: number): void;
  reset(): void;
}

const smooth = (t: number) => {
  const k = Math.min(Math.max(t, 0), 1);
  return k * k * (3 - 2 * k);
};
const ramp = (t: number, from: number, to: number) =>
  smooth((t - from) / (to - from));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

// --- Shape, in the cat's own unscaled space -----------------------------------

/** Paw centre above whatever it stands on. */
const PAW_Y = 0.019;
const STAND_HIP = { F: { x: 0.04, y: 0.134, z: -0.1 }, B: { x: 0.04, y: 0.134, z: 0.105 } };
const BODY_UP = 0.055;
const CHEST_SHIFT = new Vector3(0, 0.02, -0.055);
const NECK_SHIFT = new Vector3(0, 0.03, -0.088);
export const LOAF_WALK: CatWalk = {
  up: 0.8,
  across: 0.5,
  along: 1.72,
  tail: new Vector3(0, 0.085, 0.05),
};
const TAIL_UP = -0.55;
const ELBOW_BACK = new Vector3(0, 0, 1);
const KNEE_FORWARD = new Vector3(0, 0, -1);

// --- Timing --------------------------------------------------------------------

/** Ground covered per second, and per full cycle of the trot (unscaled). */
const SPEED = 1.12;
const CYCLE = 0.26;
/** Share of the cycle a paw is down. */
const DUTY = 0.6;
const PAW_LIFT = 0.035;
const EASE_S = 0.35;

interface Plan {
  startAt: number;
  /** Seconds from starting to stir to leaving the platform, and in the air. */
  crouchS: number;
  airS: number;
  /** Upward kick, metres over the whole jump. */
  kick: number;
  /** Stop here for a look back, or null. */
  pauseZ: number | null;
}
const PLANS: Record<"nimbus" | "ivy", Plan> = {
  nimbus: { startAt: 0, crouchS: 0.85, airS: 0.42, kick: 0.5, pauseZ: null },
  // She stops well SHORT of the door, in the last of the moonlight: from there on
  // the desk's shadow and then the desk itself hide her from the shot, and the
  // look back is the point.
  ivy: { startAt: 1.2, crouchS: 0.95, airS: 0.52, kick: 1, pauseZ: -0.07 },
};
const PAUSE_S = 1.6;
const LAND_S = 0.22;
/** Both jump out into the room, past the end of the desk. */
const JUMP_X = -0.8;
const JUMP_Z = 0.6;
/** To the platform's edge before the jump, then out. */
const EDGE = 0.17;
const JUMP = 0.66;

/** One stretch of trotting, begun and ended with all four paws down. */
interface Trot {
  from: number;
  /** The beat it starts on. One count runs through both stretches, so the
   *  second sets off from the very paws the first stopped on. */
  beat: number;
  length: number;
  cycles: number;
  seconds: number;
}

/** Distance covered `t` seconds into a trot, eased at whichever ends are real. */
function covered(trot: Trot, t: number): number {
  const { length, seconds } = trot;
  if (t <= 0) return 0;
  if (t >= seconds) return length;
  // Trapezoid speed: up over EASE_S, level, down over EASE_S.
  const top = length / (seconds - EASE_S);
  if (t < EASE_S) return (top * t * t) / (2 * EASE_S);
  if (t > seconds - EASE_S) {
    const left = seconds - t;
    return length - (top * left * left) / (2 * EASE_S);
  }
  return top * (t - EASE_S / 2);
}

function planTrot(
  from: number,
  beat: number,
  length: number,
  scale: number,
): Trot {
  // Half-cycles only, so it starts and stops on the beat with every paw down.
  const cycles = Math.max(Math.round((length / (CYCLE * scale)) * 2), 1) / 2;
  return { from, beat, length, cycles, seconds: length / SPEED + EASE_S };
}

export function createCatLeave(
  rig: CatLeaveRig,
  who: "nimbus" | "ivy",
  door: { x: number; z: number },
  flickEar: () => void,
): CatLeave {
  const { root, neck, body, chest, tail, legs, hidden, stance, walk, sitting } = rig;
  const plan = PLANS[who];
  const scale = root.scale.x;
  const rest = {
    at: root.position.clone(),
    yaw: root.rotation.y,
    neck: neck.position.clone(),
    body: body.position.clone(),
    bodyAcross: body.scale.y,
    chest: chest.position.clone(),
    tail: tail.position.clone(),
    hips: legs.map((leg) => leg.hip.position.clone()),
    paws: legs.map((leg) => leg.paw.quaternion.clone()),
  };

  // Each leg as built, for the solve.
  const limbs: LimbRest[] = [];
  const pawRest: Vector3[] = [];
  const homes: { x: number; z: number; hipX: number; hipY: number; hipZ: number }[] = [];
  for (const end of ["F", "B"] as const) {
    for (const side of [1, -1]) {
      const v = (p: Vector3) => new Vector3(p.x * side, p.y, p.z);
      const { hip, paw, bend } = stance[end];
      const h = v(hip);
      const p = v(paw);
      limbs.push(
        limbRest(h, twoBoneElbow(h, p, CAT_UPPER, CAT_LOWER, bend), p),
      );
      pawRest.push(p);
      const s = STAND_HIP[end];
      homes.push({ x: s.x * side, z: s.z, hipX: s.x * side, hipY: s.y, hipZ: s.z });
    }
  }
  /** Diagonal pairs move together. */
  const OFFSET = [0, 0.5, 0.5, 0];

  // --- The way out -----------------------------------------------------------
  const floor = 0;
  const edge = rest.at.clone();
  edge.x += JUMP_X * EDGE;
  edge.z += JUMP_Z * EDGE;
  const land = new Vector3(edge.x + JUMP_X * JUMP, floor, edge.z + JUMP_Z * JUMP);
  const jumpYaw = Math.atan2(-JUMP_X, -JUMP_Z);

  const route = new CatmullRomCurve3(
    [
      land,
      new Vector3(land.x - 0.45, 0, 0.36),
      new Vector3(-0.45, 0, 0.27),
      new Vector3(-1.12, 0, 0.0),
      new Vector3(door.x, 0, door.z + 0.42),
      new Vector3(door.x + 0.01, 0, door.z - 0.3),
      new Vector3(door.x + 0.3, 0, door.z - 0.7),
      new Vector3(door.x + 0.68, 0, door.z - 0.76),
    ],
    false,
    "centripetal",
  );
  const SAMPLES = 160;
  const xs: number[] = [];
  const zs: number[] = [];
  const yaws: number[] = [];
  const p = new Vector3();
  const d = new Vector3();
  let pauseShare = -1;
  for (let i = 0; i <= SAMPLES; i++) {
    route.getPointAt(i / SAMPLES, p);
    route.getTangentAt(i / SAMPLES, d);
    xs.push(p.x);
    zs.push(p.z);
    let yaw = Math.atan2(-d.x, -d.z);
    const last = yaws[i - 1] ?? jumpYaw;
    while (yaw - last > Math.PI) yaw -= Math.PI * 2;
    while (yaw - last < -Math.PI) yaw += Math.PI * 2;
    yaws.push(yaw);
    if (plan.pauseZ !== null && pauseShare < 0 && p.z <= plan.pauseZ)
      pauseShare = i / SAMPLES;
  }
  const total = route.getLength();
  const sample = (list: number[], s: number) => {
    const f = Math.min(Math.max(s / total, 0), 1) * SAMPLES;
    const i = Math.min(Math.floor(f), SAMPLES - 1);
    return mix(list[i], list[i + 1], f - i);
  };
  const stop = pauseShare > 0 ? pauseShare * total : total;
  // Quarter of a cycle in, both diagonals are down: the beat it starts on.
  const trots = [planTrot(0, 0.25, stop, scale)];
  if (stop < total)
    trots.push(
      planTrot(stop, 0.25 + trots[0].cycles, total - stop, scale),
    );
  /** Where on the route the body is at a beat: where that beat's paws land. */
  const reachedAt = (beat: number) => {
    const trot = trots[1] && beat > trots[1].beat ? trots[1] : trots[0];
    const s = trot.from + ((beat - trot.beat) / trot.cycles) * trot.length;
    return Math.min(Math.max(s, 0), total);
  };

  // --- Per-frame scratch -------------------------------------------------------
  const paws = legs.map(() => new Vector3());
  const reach = new Vector3();
  const level = new Quaternion();
  let flicked = false;

  /** 0 is the loaf as built, 1 is standing. */
  const rise = (amount: number, crouch: number) => {
    const lift = -0.032 * crouch;
    for (const mesh of hidden) mesh.visible = amount > 0;
    for (const mesh of sitting) mesh.visible = amount <= 0;
    body.position.copy(rest.body);
    body.position.y += (BODY_UP + lift) * amount;
    // Its local X is the room's up, Y across, Z along; `catPlay` has just
    // written the breath into X and Z, and that is kept.
    body.scale.x *= mix(1, walk.up, amount);
    body.scale.y = rest.bodyAcross * mix(1, walk.across, amount);
    body.scale.z *= mix(1, walk.along, amount);
    chest.position.copy(rest.chest).addScaledVector(CHEST_SHIFT, amount);
    neck.position.copy(rest.neck).addScaledVector(NECK_SHIFT, amount);
    tail.position.copy(rest.tail).addScaledVector(walk.tail, amount);
    chest.position.y += lift * amount;
    neck.position.y += lift * amount;
    tail.position.y += lift * amount;
    tail.rotation.x += TAIL_UP * amount;
    root.userData.walking = amount;
    for (let i = 0; i < legs.length; i++) {
      const home = homes[i];
      const hip = legs[i].hip.position;
      hip.set(
        mix(rest.hips[i].x, home.hipX, amount),
        mix(rest.hips[i].y, home.hipY + lift, amount),
        mix(rest.hips[i].z, home.hipZ, amount),
      );
    }
  };

  /** Solve the legs down to `paws`, which are in the cat's own space. */
  const setLegs = () => {
    for (let i = 0; i < legs.length; i++) {
      reach.subVectors(paws[i], legs[i].hip.position);
      aimLimb(
        limbs[i],
        reach,
        i < 2 ? ELBOW_BACK : KNEE_FORWARD,
        legs[i].hip.quaternion,
        legs[i].knee.quaternion,
      );
      // There is no wrist joint: the paw itself is turned back level.
      legs[i].paw.quaternion
        .copy(level.copy(legs[i].hip.quaternion).multiply(legs[i].knee.quaternion).invert())
        .multiply(rest.paws[i]);
    }
  };

  /** Paws on the ground under him, from the loaf's to a stance. */
  const standPaws = (amount: number) => {
    for (let i = 0; i < paws.length; i++) {
      paws[i].set(
        mix(pawRest[i].x, homes[i].x, amount),
        mix(pawRest[i].y, PAW_Y, amount),
        mix(pawRest[i].z, homes[i].z, amount),
      );
    }
  };

  const trotPaws = (trot: Trot, s: number) => {
    const c = Math.cos(root.rotation.y);
    const n = Math.sin(root.rotation.y);
    const beat = trot.beat + (s / trot.length) * trot.cycles;
    for (let i = 0; i < paws.length; i++) {
      const phase = beat + OFFSET[i];
      // Footfall k is centred on phase k: down either side of it, then over.
      const k = Math.floor(phase + 1 - DUTY / 2);
      const since = phase - (k - 1 + DUTY / 2);
      const air = since > 0 && since < 1 - DUTY ? since / (1 - DUTY) : -1;
      const now = air >= 0 ? k - 1 : Math.round(phase);
      const a = reachedAt(now - OFFSET[i]);
      const b = air >= 0 ? reachedAt(now + 1 - OFFSET[i]) : a;
      const t = air >= 0 ? smooth(air) : 0;
      const home = homes[i];
      const place = (at: number) => {
        const yaw = sample(yaws, at);
        const cy = Math.cos(yaw);
        const sy = Math.sin(yaw);
        const hx = home.x * scale;
        const hz = home.z * scale;
        p.set(
          sample(xs, at) + hx * cy + hz * sy,
          0,
          sample(zs, at) - hx * sy + hz * cy,
        );
      };
      place(a);
      const ax = p.x;
      const az = p.z;
      place(b);
      const dx = mix(ax, p.x, t) - root.position.x;
      const dz = mix(az, p.z, t) - root.position.z;
      paws[i].set(
        (dx * c - dz * n) / scale,
        PAW_Y + (air >= 0 ? Math.sin(air * Math.PI) * PAW_LIFT : 0),
        (dx * n + dz * c) / scale,
      );
    }
  };

  const turnHead = (yaw: number, pitch: number, amount: number) => {
    neck.rotation.y = mix(neck.rotation.y, yaw, amount);
    neck.rotation.x = mix(neck.rotation.x, pitch, amount);
  };

  return {
    apply(seconds) {
      let t = seconds - plan.startAt;
      root.visible = true;
      if (t <= 0) return;

      const { crouchS, airS, kick } = plan;
      if (t < crouchS) {
        // Up on four feet, round to face the room, and to the edge.
        const up = ramp(t, 0, 0.4);
        const move = ramp(t, 0.12, crouchS - 0.12);
        root.position.set(
          mix(rest.at.x, edge.x, move),
          rest.at.y,
          mix(rest.at.z, edge.z, move),
        );
        let turn = jumpYaw - rest.yaw;
        if (turn > Math.PI) turn -= Math.PI * 2;
        if (turn < -Math.PI) turn += Math.PI * 2;
        root.rotation.y = rest.yaw + turn * move;
        rise(up, ramp(t, crouchS - 0.3, crouchS));
        standPaws(up);
        // Small steps, so he does not glide round on fixed feet.
        for (let i = 0; i < paws.length; i++) {
          const step = Math.sin((t / (crouchS - 0.12)) * Math.PI * 4 + OFFSET[i] * Math.PI * 2);
          paws[i].y += Math.max(step, 0) * 0.02 * up * (move < 1 ? 1 : 0);
        }
        setLegs();
        turnHead(0, -0.25, up);
        root.userData.surfaceY = rest.at.y;
        return;
      }
      t -= crouchS;

      if (t < airS) {
        const u = t / airS;
        const height = rest.at.y;
        root.position.set(
          mix(edge.x, land.x, u),
          height + kick * u - (kick + height) * u * u,
          mix(edge.z, land.z, u),
        );
        root.rotation.y = jumpYaw;
        // Nose up off the edge, nose down to land.
        root.rotation.x = mix(0.22, -0.5, smooth(u)) * Math.sin(u * Math.PI);
        rise(1, 1 - ramp(u, 0, 0.25));
        standPaws(1);
        const out = Math.sin(u * Math.PI);
        for (let i = 0; i < paws.length; i++) {
          paws[i].z += (i < 2 ? -0.05 : 0.045) * out;
          paws[i].y += 0.03 * out;
        }
        setLegs();
        turnHead(0, -0.2, 1);
        root.userData.surfaceY = floor;
        return;
      }
      t -= airS;
      root.rotation.x = 0;
      root.userData.surfaceY = floor;

      // The landing sinks and springs into the first steps.
      const sink = t < LAND_S ? Math.cos((t / LAND_S) * Math.PI * 0.5) : 0;
      t = Math.max(t - LAND_S * 0.6, 0);
      let trot = trots[0];
      let glance = 0;
      if (trots[1] && t > trot.seconds) {
        const waited = t - trot.seconds;
        // One look over the shoulder at the empty room, then gone.
        glance = ramp(waited, 0.3, 0.75) * (1 - ramp(waited, 1.2, 1.65));
        if (waited > 0.12 && !flicked) {
          flicked = true;
          flickEar();
        }
        if (waited > PAUSE_S) {
          trot = trots[1];
          t = waited - PAUSE_S;
        } else {
          t = trot.seconds;
        }
      }
      const s = covered(trot, t);
      const at = trot.from + s;
      root.position.set(sample(xs, at), floor, sample(zs, at));
      root.rotation.y = sample(yaws, at);
      rise(1, sink);
      trotPaws(trot, s);
      // Four paws come down together, then find the beat.
      if (sink > 0) {
        for (let i = 0; i < paws.length; i++) {
          paws[i].x = mix(paws[i].x, homes[i].x, sink);
          paws[i].y = mix(paws[i].y, PAW_Y, sink);
          paws[i].z = mix(paws[i].z, homes[i].z, sink);
        }
      }
      setLegs();
      // The head rides level and dips a little on the beat.
      turnHead(
        -1.3 * glance,
        -0.1 + 0.18 * glance,
        1,
      );
      if (at >= total - 1e-4) {
        root.visible = false;
        root.position.y = -10;
        root.userData.surfaceY = -10;
      }
    },
    reset() {
      flicked = false;
      root.visible = true;
      root.position.copy(rest.at);
      root.rotation.set(0, rest.yaw, 0);
      delete root.userData.surfaceY;
      delete root.userData.walking;
      for (const mesh of hidden) mesh.visible = false;
      for (const mesh of sitting) mesh.visible = true;
      neck.position.copy(rest.neck);
      body.position.copy(rest.body);
      body.scale.y = rest.bodyAcross;
      chest.position.copy(rest.chest);
      tail.position.copy(rest.tail);
      for (let i = 0; i < legs.length; i++) {
        legs[i].hip.position.copy(rest.hips[i]);
        legs[i].hip.quaternion.identity();
        legs[i].knee.quaternion.identity();
        legs[i].paw.quaternion.copy(rest.paws[i]);
      }
    },
  };
}
