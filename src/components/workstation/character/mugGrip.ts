// How he holds the mug (ADR-013 §1 as amended by ADR-018): where the handle sits
// in his closed fingers, and the arm that puts the mug where it has to be.
//
// The mug leads. At the desk it is standing where the room put it, and at the
// mouth its rim is on his lips; the hand goes to whatever holds it there, and the
// arm to whatever puts the hand there. Asking the fingertips for a point, as the
// other poses do, leaves the hand's own angle to chance, and the handle with it.
//
// Everything here is worked out once, when the driver is made.

import { Euler, Matrix4, Quaternion, Vector3 } from "three";
import type { Grip } from "../scene/grownModel";
import { ARM_JOINTS, armPointLocal } from "./buildBody";

/** The middle of the handle's bar, in the mug's space (`buildMug`). */
export const HANDLE = new Vector3(0.0725, 0.05, 0);
const RIM_Y = 0.098;
const RIM_R = 0.041;

const standing = (x: number, y: number, z: number) =>
  new Matrix4()
    .makeRotationFromEuler(new Euler(0, -0.5, 0))
    .setPosition(x, y, z);

/** Where `RoomScene` stands the mug. The hand has to arrive at it exactly. */
const MUG_AT_DESK = standing(-0.62, 0.72, -0.46);
/** What the lift bends toward, on its way: up and back toward him. Straight from
 *  the desk to his mouth goes through the monitor. */
const MUG_ON_THE_WAY = standing(-0.5, 1, -0.1);

const mirror = (v: Vector3) => new Vector3(-v.x, v.y, v.z);
const SHOULDER = mirror(ARM_JOINTS.shoulder);
const UPPER = mirror(ARM_JOINTS.elbow).sub(SHOULDER);
/** Elbow to wrist. */
const FORE = mirror(ARM_JOINTS.wrist).sub(mirror(ARM_JOINTS.elbow));

/** The bar from the wrist, in the hand's space: under the first joints of the
 *  first two fingers, which are the two that go through the handle. */
const BAR = armPointLocal(-1, "palm")
  .sub(FORE)
  .add(new Vector3(0.0205, -0.0168, -0.031));

/** Thumb up: the mug's up is across the hand, and its handle points back at the
 *  palm. `slope` tips the bar in the fingers, wrist above it when positive. */
function heldTurn(slope: number): Quaternion {
  return new Quaternion()
    .setFromRotationMatrix(
      new Matrix4().makeBasis(
        new Vector3(0, 0, 1),
        new Vector3(1, 0, 0),
        new Vector3(0, 1, 0),
      ),
    )
    .multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), -slope));
}

/** How the mug sits in the hand: how it is turned, and where the bar of its handle
 *  is from the wrist. */
interface Hold {
  turn: Quaternion;
  bar: Vector3;
}

/** One of the three places the mug is held at, and the elbow's swing there. */
interface Reach {
  desk: { hold: Hold; swivel: number };
  way: { hold: Hold; swivel: number };
  mouth: { hold: Hold; swivel: number };
  /** How far the cup is tipped toward him, and how far round the handle is from
   *  facing him, to his left. */
  tip: number;
  round: number;
}

/** The plain figure's fingers only fold at the knuckle, so the mug swings in them. */
const PLAIN: Reach = {
  desk: { hold: { turn: heldTurn(0.5), bar: BAR }, swivel: -1.2 },
  way: { hold: { turn: heldTurn(0.5), bar: BAR }, swivel: 0 },
  mouth: { hold: { turn: heldTurn(-0.3), bar: BAR }, swivel: 0.3 },
  tip: 0.42,
  round: -1.2,
};

/** Fingers that go through the handle hold it one way, all the way. */
function reachFor(grip?: Grip): Reach {
  if (!grip) return PLAIN;
  const turn = new Quaternion(...grip.hand).invert();
  const bar = HANDLE.clone().sub(new Vector3(...grip.wrist)).applyQuaternion(turn);
  const hold = { turn, bar };
  return {
    desk: { hold, swivel: MODEL_SWIVEL.desk },
    way: { hold, swivel: MODEL_SWIVEL.way },
    mouth: { hold, swivel: MODEL_SWIVEL.mouth },
    tip: 0.42,
    round: MODEL_SWIVEL.round,
  };
}
/** Swept offline for the least bent wrist that keeps the mug off the monitor. */
export const MODEL_SWIVEL = {
  desk: -1.5,
  way: -0.4,
  mouth: 0.6,
  round: -1,
};

export interface HeldPose {
  shoulder: Quaternion;
  elbow: Quaternion;
  wrist: Quaternion;
}

/** The arm that holds the mug at `mug`, in the figure's space. */
function solveHeld(mug: Matrix4, { hold, swivel }: { hold: Hold; swivel: number }): HeldPose {
  const turn = new Quaternion().setFromRotationMatrix(mug);
  const hand = turn.clone().multiply(hold.turn.clone().invert());
  const wristAt = HANDLE.clone()
    .applyMatrix4(mug)
    .sub(hold.bar.clone().applyQuaternion(hand));

  const l1 = UPPER.length();
  const l2 = FORE.length();
  const reach = wristAt.sub(SHOULDER);
  const d = Math.min(reach.length(), l1 + l2 - 0.002);
  const bend = Math.acos(
    Math.max(-1, Math.min(1, (d * d - l1 * l1 - l2 * l2) / (2 * l1 * l2))),
  );
  const hinge = new Vector3().crossVectors(UPPER, FORE).normalize();
  const elbow = new Quaternion().setFromAxisAngle(hinge, bend - UPPER.angleTo(FORE));
  const tip = FORE.clone().applyQuaternion(elbow).add(UPPER).normalize();
  reach.normalize();
  const shoulder = new Quaternion()
    .setFromUnitVectors(tip, reach)
    .premultiply(new Quaternion().setFromAxisAngle(reach, swivel));

  return {
    shoulder,
    elbow,
    // What is left for the hand to turn. `figureModel.ts` shares the part of it
    // about the forearm's own length out along the forearm.
    wrist: shoulder.clone().multiply(elbow).invert().multiply(hand),
  };
}

/** The mug with its rim on `lips`, both in the figure's space. */
function mugAtMouth(lips: Vector3, { tip, round }: Reach): Matrix4 {
  const up = new Vector3(0, Math.cos(tip), Math.sin(tip));
  /** From the cup's middle to the part of the rim he drinks from. */
  const near = new Vector3(0, -Math.sin(tip), Math.cos(tip));
  const x = near.clone().applyAxisAngle(up, round);
  const z = new Vector3().crossVectors(x, up);
  return new Matrix4()
    .makeBasis(x, up, z)
    .setPosition(
      lips.clone().addScaledVector(up, -RIM_Y).addScaledVector(near, -RIM_R),
    );
}

/** Both ends of the lift, and what it bends toward between them. `lips` is where
 *  his lips are when he drinks. */
export function solveMug(
  lips: Vector3,
  grip?: Grip,
): Record<"mug" | "via" | "sip", HeldPose> {
  const reach = reachFor(grip);
  return {
    via: solveHeld(MUG_ON_THE_WAY, reach.way),
    mug: solveHeld(MUG_AT_DESK, reach.desk),
    sip: solveHeld(mugAtMouth(lips, reach), reach.mouth),
  };
}

/** How the mug is turned in the hand when it is at his mouth. */
export const heldAtMouth = (grip?: Grip): Quaternion =>
  reachFor(grip).mouth.hold.turn.clone();

// --- The fingers ----------------------------------------------------------

/** How far each finger closes about its knuckle, radians, first finger first. */
export const CURL = [0.92, 0.96, 1.08, 1.14] as const;

/** The knuckles of the left hand, in the hand's space. The model's fingers are
 *  built on the same ones (`owner_body.py`). */
export function knuckle(finger: number): Vector3 {
  return armPointLocal(-1, "palm").add(
    new Vector3(
      (1.5 - finger) * 0.0205,
      [0.006, 0.0085, 0.007, 0.003][finger],
      -0.0205 - [0.004, 0.007, 0.004, -0.004][finger],
    ),
  );
}
