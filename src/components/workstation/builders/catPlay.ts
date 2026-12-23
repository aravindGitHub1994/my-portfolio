// What the cats do besides sit (ADR-016 §6): breathe and look about; Ivy bats at
// the feather and Nimbus grooms a front paw and washes his face with it. `catIdle.ts` still owns the tails and the rare ear
// flick, and this never writes to them.
//
// Same rules as the other drivers here: poses are solved once at creation, the
// update allocates nothing, and all randomness is seeded. Its own random stream,
// so the tails' rhythm is untouched by anything that happens here.
//
// **They never stare at the camera.** The glances are chosen, not aimed: the
// lens is always behind them or on their +X-local side, so a turn that way
// stops short of it (`YAW_LENS_SIDE`), and the long look is over the other
// shoulder, toward the desk and him.

import { Quaternion, Vector3, type Object3D } from "three";
import { mulberry32 } from "@/lib/prng";
import { CAT_LOWER, CAT_UPPER, type CatLegs } from "./cat";
import { solveLimb, twoBoneElbow } from "./limb";
import { TOY_STRING } from "./catToy";

export interface FrontLeg {
  hip: Object3D;
  knee: Object3D;
  /** The hidden limb meshes, shown only while the cat is sitting up. */
  limbs: Object3D[];
}

export interface CatBody {
  neck: Object3D;
  body: Object3D;
  chest: Object3D;
  /** Right works, left stays planted and takes the weight. */
  right: FrontLeg;
  left: FrontLeg;
  legs: CatLegs;
  /** How far the chest, head and shoulders lift when it sits up. */
  rise: Vector3;
}

export interface CatPlay {
  update(elapsed: number): void;
  /** The visitor is on the way to look: save the next swipe for them. Say so
   *  every frame it is true. */
  wait(): void;
  /** They have arrived: bat soon. */
  cue(): void;
}

type Look = readonly [yaw: number, pitch: number, weight: number];

/** Furthest a head turns toward the side the cameras are on, radians. */
const YAW_LENS_SIDE = -0.5;
/** Per cat: out of the window, over the shoulder at him, and at the feather
 *  (for Nimbus: ahead, out of the window, and up at his sister). */
const LOOKS: Look[][] = [
  [
    [0, 0, 3],
    [1.15, -0.05, 2],
    [-0.32, -0.12, 3],
  ],
  [
    [0, 0, 3],
    [0.8, 0.05, 2],
    [1.15, 0.45, 2],
  ],
];
const FEATHER_LOOK = LOOKS[0][2];
const LOOK_GAP = [5, 11] as const;
/** The ear goes first, then the head. */
const EAR_LEAD_S = 0.2;
const TURN_S = 1;

const SWIPE_GAP = [4, 8] as const;
/** From arriving at the cat's stop to the paw: time to see her first. */
const CUE_DELAY_S = 1.1;

/** The swipe, in seconds from its start: look, wind up, strike, come home. */
const LOOK_AT = 0;
const RISE_AT = 0.2;
const WIND_AT = 0.75;
const STRIKE_AT = 1.05;
const HIT_AT = 1.14;
const HOME_AT = 1.24;
const DONE_AT = 2.1;

/** Sitting up: how far the chest, the head and the shoulders lift out of the
 *  loaf. It is what makes the front legs read as front legs, with the chest
 *  above them and one paw still on the platform. */
export const RISE = new Vector3(0, 0.032, -0.01);

/** Paw targets in the cat's space. The strike ends beside the feathers and
 *  short of the sill. */
const WIND_UP = new Vector3(0.066, 0.2, -0.128);
const STRIKE = new Vector3(0.05, 0.168, -0.17);
/** At the mouth, and up at the brow for the wash. */
const LICK = new Vector3(0.022, 0.196, -0.143);
const BROW = new Vector3(0.064, 0.25, -0.122);
/** With the paw up the elbow hangs down. */
const RAISED_BEND = new Vector3(0.25, -1, 0.25);

/** Nimbus's wash, in seconds from its start. */
const GROOM_GAP = [3.5, 7] as const;
const PAW_UP_AT = 0.3;
const LICK_AT = 0.9;
const WASH_AT = 4.1;
const PAW_DOWN_AT = 6.5;
const GROOMED_AT = 7.2;
/** Head while licking: down to the paw, bobbing at an unhurried lick. */
const GROOM_PITCH = -0.34;
const GROOM_YAW = -0.12;
const LICK_HZ = 2.1;
const LICK_DEPTH = 0.075;
const WASH_HZ = 0.85;

const BREATH_S = [3.1, 2.6] as const;

const smooth = (t: number) => {
  const k = Math.min(Math.max(t, 0), 1);
  return k * k * (3 - 2 * k);
};

export function createCatPlay(
  cats: CatBody[],
  toy: Object3D | null,
  flickEar: (cat: number, ear: 0 | 1) => void,
  seed: number,
): CatPlay {
  const rnd = mulberry32(seed ^ 0x504c4159);
  const between = ([a, b]: readonly [number, number]) => a + rnd() * (b - a);

  const heads = cats.map((cat, i) => ({
    cat,
    looks: LOOKS[i],
    restX: cat.neck.rotation.x,
    restY: cat.neck.rotation.y,
    bodyScale: cat.body.scale.clone(),
    chestScale: cat.chest.scale.clone(),
    neckAt: cat.neck.position.clone(),
    chestAt: cat.chest.position.clone(),
    rightAt: cat.right.hip.position.clone(),
    leftAt: cat.left.hip.position.clone(),
    phase: rnd() * Math.PI * 2,
    from: { yaw: 0, pitch: 0 },
    to: { yaw: 0, pitch: 0 },
    /** Where the look has got to, before any nod is added. */
    yaw: 0,
    pitch: 0,
    turnAt: -1,
    nextAt: 2 + rnd() * 5,
  }));

  /** Start a turn, the ear on that side twitching ahead of it. */
  const look = (i: number, yaw: number, pitch: number, now: number) => {
    const head = heads[i];
    if (!head) return;
    head.from.yaw = head.yaw;
    head.from.pitch = head.pitch;
    head.to.yaw = Math.max(yaw, YAW_LENS_SIDE);
    head.to.pitch = pitch;
    head.turnAt = now;
    flickEar(i, yaw > head.from.yaw ? 1 : 0);
  };

  // Front-leg poses, solved once. The shoulders ride the rise, so a target in
  // the cat's space is solved from where the shoulder will be by then.
  const flip = (v: Vector3) => new Vector3(-v.x, v.y, v.z);
  const solve = ({ legs, rise }: CatBody) => {
    const { hip, paw, bend } = legs.F;
    const elbow = twoBoneElbow(hip, paw, CAT_UPPER, CAT_LOWER, bend);
    return {
      raised: (target: Vector3) =>
        solveLimb(hip, elbow, paw, target.clone().sub(rise), RAISED_BEND),
      // The left leg is the right one's mirror, joints and all.
      planted: solveLimb(
        flip(hip),
        flip(elbow),
        flip(paw),
        flip(paw).sub(rise),
        flip(bend),
      ),
    };
  };
  const poses = cats.map(solve);
  const rest = { hip: new Quaternion(), knee: new Quaternion() };
  const wind = poses[0].raised(WIND_UP);
  const strike = poses[0].raised(STRIKE);
  const lick = poses[1].raised(LICK);
  const brow = poses[1].raised(BROW);

  const pose = (
    leg: FrontLeg,
    a: typeof rest,
    b: typeof rest,
    t: number,
  ) => {
    leg.hip.quaternion.slerpQuaternions(a.hip, b.hip, t);
    leg.knee.quaternion.slerpQuaternions(a.knee, b.knee, t);
  };
  /** 0 is the loaf, 1 is sitting up on the left paw. */
  const sitUp = (i: number, amount: number) => {
    const head = heads[i];
    const { neck, chest, right, left, rise } = head.cat;
    neck.position.copy(head.neckAt).addScaledVector(rise, amount);
    chest.position.copy(head.chestAt).addScaledVector(rise, amount);
    right.hip.position.copy(head.rightAt).addScaledVector(rise, amount);
    left.hip.position.copy(head.leftAt).addScaledVector(rise, amount);
    pose(left, rest, poses[i].planted, amount);
    const out = amount > 0;
    for (const limb of right.limbs) limb.visible = out;
    for (const limb of left.limbs) limb.visible = out;
  };

  let swipeStart = -1;
  let hit = false;
  let looked = false;
  let nextSwipeAt = 3 + rnd() * 3;
  let lastSwipeAt = -Infinity;
  let cued = false;
  let waiting = false;

  let groomStart = -1;
  let nextGroomAt = 1 + rnd() * 2;

  // The feather is a damped pendulum, two angles and their speeds.
  const swing = { x: 0, z: 0, vx: 0, vz: 0 };
  const PULL = 9.81 / TOY_STRING;
  const DRAG = 1.15;
  let last = -1;

  return {
    wait() {
      waiting = true;
    },
    cue() {
      cued = true;
    },
    update(elapsed) {
      // Clamped: after a hidden tab the feather must not be flung.
      const dt = last < 0 ? 0 : Math.min(elapsed - last, 0.05);
      last = elapsed;

      if (cued && groomStart < 0) nextGroomAt = elapsed;
      // A swipe already going is finished first; the cue waits for it.
      if (cued && swipeStart < 0) {
        cued = false;
        nextSwipeAt = Math.max(
          elapsed + CUE_DELAY_S - WIND_AT,
          lastSwipeAt + SWIPE_GAP[0],
        );
      }
      if (waiting) {
        nextSwipeAt = Math.max(nextSwipeAt, elapsed + 1);
        nextGroomAt = Math.max(nextGroomAt, elapsed + 0.2);
      }
      waiting = false;

      // --- the swipe -------------------------------------------------------
      if (swipeStart < 0 && elapsed >= nextSwipeAt) {
        swipeStart = elapsed;
        lastSwipeAt = elapsed;
        hit = false;
        looked = false;
      }
      if (swipeStart >= 0) {
        const t = elapsed - swipeStart;
        if (!looked && t >= LOOK_AT) {
          looked = true;
          look(0, FEATHER_LOOK[0], FEATHER_LOOK[1], elapsed);
          heads[0].nextAt = elapsed + DONE_AT + between(LOOK_GAP) * 0.5;
        }
        const { right } = heads[0].cat;
        if (t >= DONE_AT) {
          swipeStart = -1;
          sitUp(0, 0);
          pose(right, rest, rest, 0);
          nextSwipeAt = lastSwipeAt + between(SWIPE_GAP);
        } else {
          sitUp(
            0,
            smooth((t - RISE_AT) / (WIND_AT - RISE_AT)) *
              (1 - smooth((t - HOME_AT - 0.15) / (DONE_AT - HOME_AT - 0.15))),
          );
          if (t < STRIKE_AT) {
            pose(right, rest, wind, smooth((t - 0.5) / (STRIKE_AT - 0.5)));
          } else if (t < HOME_AT) {
            pose(
              right,
              wind,
              strike,
              smooth((t - STRIKE_AT) / (HIT_AT - STRIKE_AT)),
            );
          } else {
            pose(
              right,
              strike,
              rest,
              smooth((t - HOME_AT) / (DONE_AT - HOME_AT)),
            );
          }
          if (!hit && t >= HIT_AT) {
            hit = true;
            // Mostly along the glass, only a little toward it.
            swing.vx -= 1.15 + rnd() * 0.5;
            swing.vz += 0.3 + rnd() * 0.25;
          }
        }
      }

      // --- Nimbus's wash ---------------------------------------------------
      if (groomStart < 0 && elapsed >= nextGroomAt) {
        groomStart = elapsed;
        look(1, GROOM_YAW, GROOM_PITCH, elapsed);
        heads[1].nextAt = elapsed + GROOMED_AT + 0.4;
      }
      let nod = 0;
      if (groomStart >= 0) {
        const t = elapsed - groomStart;
        const { right } = heads[1].cat;
        if (t >= GROOMED_AT) {
          groomStart = -1;
          sitUp(1, 0);
          pose(right, rest, rest, 0);
          nextGroomAt = elapsed + between(GROOM_GAP);
        } else {
          sitUp(
            1,
            smooth((t - 0.1) / 0.6) *
              (1 - smooth((t - PAW_DOWN_AT) / (GROOMED_AT - PAW_DOWN_AT))),
          );
          if (t < LICK_AT) {
            pose(right, rest, lick, smooth((t - PAW_UP_AT) / (LICK_AT - PAW_UP_AT)));
          } else if (t < WASH_AT) {
            pose(right, lick, lick, 0);
            // A lick is a dip and a drag, eased in so it starts from still.
            nod =
              -Math.abs(Math.sin((t - LICK_AT) * Math.PI * LICK_HZ)) *
              LICK_DEPTH *
              smooth((t - LICK_AT) / 0.4) *
              (1 - smooth((t - WASH_AT + 0.3) / 0.3));
          } else if (t < PAW_DOWN_AT) {
            // Two strokes from the mouth over the brow and back.
            const stroke =
              (1 - Math.cos((t - WASH_AT) * Math.PI * 2 * WASH_HZ)) / 2;
            pose(right, lick, brow, stroke);
            nod = -stroke * 0.12;
          } else {
            pose(
              right,
              lick,
              rest,
              smooth((t - PAW_DOWN_AT) / (GROOMED_AT - PAW_DOWN_AT)),
            );
          }
        }
      }

      // --- the feather -----------------------------------------------------
      if (toy) {
        swing.vx += (-PULL * swing.x - DRAG * swing.vx) * dt;
        swing.vz += (-PULL * swing.z - DRAG * swing.vz) * dt;
        swing.x += swing.vx * dt;
        swing.z += swing.vz * dt;
        toy.rotation.x = swing.x;
        toy.rotation.z = swing.z;
      }

      for (let i = 0; i < heads.length; i++) {
        const head = heads[i];
        const { neck, body, chest } = head.cat;

        // --- looking about -------------------------------------------------
        if (elapsed >= head.nextAt && (i === 0 ? swipeStart : groomStart) < 0) {
          let roll = rnd() * 8;
          let choice = head.looks[0];
          for (const option of head.looks) {
            choice = option;
            roll -= option[2];
            if (roll <= 0) break;
          }
          look(i, choice[0], choice[1], elapsed);
          head.nextAt = elapsed + between(LOOK_GAP);
        }
        const k =
          head.turnAt < 0
            ? 1
            : smooth((elapsed - head.turnAt - EAR_LEAD_S) / TURN_S);
        head.yaw = head.from.yaw + (head.to.yaw - head.from.yaw) * k;
        head.pitch = head.from.pitch + (head.to.pitch - head.from.pitch) * k;
        neck.rotation.y = head.restY + head.yaw;
        neck.rotation.x = head.restX + head.pitch + (i === 1 ? nod : 0);

        // --- breathing, always ---------------------------------------------
        const breath = Math.sin(
          (elapsed / BREATH_S[i]) * Math.PI * 2 + head.phase,
        );
        // The body lies on its side, so its local X is the room's up.
        body.scale.x = head.bodyScale.x * (1 + breath * 0.008);
        body.scale.z = head.bodyScale.z * (1 + breath * 0.02);
        chest.scale.y = head.chestScale.y * (1 + breath * 0.02);
      }
    },
  };
}
