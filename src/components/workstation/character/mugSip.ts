// The mug sip (plan-0010 §4.2, ADR-013 §6) — the only behaviour in which
// the figure moves something that is not part of it.
//
// 4.1 left this as a reach: the hand went to the handle, waited, and came
// back, and the mug never moved. Making it an actual drink needs three
// things the reach did not:
//
//  1. **Four legs, not one.** handle → mouth → handle → home. The pose
//     driver's envelope is one ease-in / hold / ease-out, so each leg is
//     its own `goTo` with `HOLD_UNTIL_RELEASED`, and this file is the
//     little machine that decides when each one is over. Legs are advanced
//     on the driver's own `contact` report rather than on a private timer,
//     for the reason 2.3 gives: the beat belongs to where the hand actually
//     is, not to a clock running beside it.
//  2. **A prop that follows the hand.** See below — the mug is *driven*,
//     never re-parented.
//  3. **A head tilt that does not fight the idle sway.** It sets
//     `headOffset` and `idle.ts` adds it, so `head.rotation` keeps one
//     writer (ADR-013 §6).
//
// **Why the mug is driven rather than re-parented.** `Object3D.attach()`
// would be one line and is the obvious way to carry a prop. It is wrong
// here because it moves *ownership*: for the length of the sip the mug
// would be a child of the figure, and both `Figure` and `RoomScene` dispose
// their subtrees by traversing their own root. A fidelity downgrade or a
// `detail` change mid-sip — both reachable at runtime, the ladder does the
// first one by itself — would then either dispose the mug's geometry twice
// or never, depending on which tree it happened to be sitting in. Writing
// the mug's transform each frame leaves it a child of the room for its
// whole life, so no unmount order can go wrong.
//
// The hand holds the mug level itself (`mugGrip.ts`): it has a wrist. The mug
// only swings a little in his fingers, about the handle's bar, so the handle
// never leaves them.
//
// Drift is impossible by construction rather than by care: the carried
// transform is recomputed every frame from the hand and the grip
// (it never integrates), and putting the mug down copies back the exact
// position/quaternion/scale captured when it was picked up. Ten sips or ten
// thousand, the mug lands bit-identical.

import { Euler, Matrix4, Quaternion, Vector3, type Group, type Object3D } from "three";
import type { Grip } from "../scene/grownModel";
import { propHandles } from "../scene/propHandles";
import {
  armPoseState,
  CARRY_S,
  EASE_IN_S,
  EASE_OUT_S,
  HOLD_UNTIL_RELEASED,
  type ArmPoseDriver,
} from "./armPose";
import { NECK_PIVOT } from "./buildBody";
import { headOffset } from "./idle";
import { CURL, HANDLE, heldAtMouth, knuckle } from "./mugGrip";

export interface MugSip {
  /** Advance one frame. Cheap enough to call unconditionally — it is one
   *  comparison while no sip is running. */
  (elapsed: number): void;
  /** Start a sip that holds the mug at the mouth for `sipHoldS` seconds.
   *  Returns the whole sequence's duration, so the scheduler can measure
   *  its next quiet gap from the end of the behaviour rather than from the
   *  start of it (4.1's pacing rule). */
  start(elapsed: number, sipHoldS: number): number;
  /** Put the mug back exactly where it was picked up, drop the head tilt,
   *  and abandon the sequence — now, without an envelope. Idempotent.
   *
   *  This is the teardown path, not a beat: `Figure` calls it on unmount so
   *  that a scene torn down mid-sip cannot leave a mug hanging in the air
   *  or a head tilted. It deliberately does **not** touch the arm — the
   *  caller owns that, and on unmount the rig is going away anyway. */
  release(): void;
}

/** Fingers closing on the handle before the lift, and opening after the set
 *  down. Short — this is the beat that stops the mug from appearing to be
 *  welded to a hand that merely arrived. */
const GRIP_S = 0.34;
const SET_DOWN_S = 0.32;

/** How long his fingers take to close on the handle, and to let it go. */
const CURL_S = 0.3;

/** How far the head dips toward the mug, radians. The head pivot is tilted
 *  -0.06 toward the screen at rest and the rim arrives below the mouth, so
 *  this is negative (down) and small: the sip is mostly the arm's move, and
 *  a head that swings to meet a cup reads as a puppet.
 *
 *  A touch of yaw goes with it — positive turns the face toward -X, which
 *  is the side the mug is on — so the beat reads as *looking at the cup*
 *  rather than as a nod that happens to coincide with one. */
const SIP_PITCH = -0.085;
const SIP_YAW = 0.045;

/** `lips`, given in the head's space, as they are when he drinks. */
export function lipsAtSip(lips: Vector3, headTilt: number): Vector3 {
  return lips
    .clone()
    .applyEuler(new Euler(headTilt + SIP_PITCH, SIP_YAW, 0))
    .add(NECK_PIVOT);
}

type SipPhase =
  /** Nothing running; the mug is on the desk and the head is level. */
  | "off"
  /** Empty hand on its way to the handle. */
  | "reach"
  /** Hand on the handle, fingers closing. The mug is already carried — it
   *  simply is not going anywhere yet. */
  | "grip"
  /** Carrying it up to the mouth. */
  | "lift"
  /** At the mouth, drinking. */
  | "sip"
  /** Carrying it back down to the desk. */
  | "lower"
  /** Mug released onto the desk, hand still on the handle. */
  | "setDown";

const smooth = (t: number) => t * t * (3 - 2 * t);

/**
 * @param armPose the driver whose left arm this sequences.
 * @param hand    `handL` — the frame the mug is carried in. It is a group at
 *                the elbow pivot's origin, carried by the wrist, and picks up
 *                `typing.ts`'s wrist bob for free.
 * @param fingers fingerL0–3, which close round the handle.
 */
export function createMugSip(
  armPose: ArmPoseDriver,
  hand: Object3D,
  fingers: readonly Object3D[],
  /** The model's own grip, in place of folding each finger whole. */
  model?: { grip: Grip; close: (held: number) => void },
): MugSip {
  const atMouth = heldAtMouth(model?.grip);
  // Everything the frame path touches, allocated once (the `idle.ts` rule).
  const carry = new Matrix4();
  const parentInv = new Matrix4();
  const target = new Matrix4();
  const homePosition = new Vector3();
  const homeQuaternion = new Quaternion();
  const homeScale = new Vector3();
  /** The mug in the hand's space at the grab: how it is turned, and where the
   *  bar of its handle is. The bar stays there until it is put down. */
  const gripTurn = new Quaternion();
  const gripBar = new Vector3();
  const turn = new Quaternion();
  const at = new Vector3();
  const scale = new Vector3();

  /** Each finger as it was built, and what it closes about. */
  const digits = fingers.map((finger, i) => ({
    finger,
    position: finger.position.clone(),
    quaternion: finger.quaternion.clone(),
    knuckle: knuckle(i),
    arm: finger.position.clone().sub(knuckle(i)),
    angle: CURL[i],
  }));
  const across = new Vector3(1, 0, 0);
  const curlTurn = new Quaternion();
  let curl = 0;
  let curlTo = 0;
  let lastElapsed = -1;

  function close(amount: number): void {
    if (model) {
      model.close(amount);
      return;
    }
    for (let i = 0; i < digits.length; i++) {
      const d = digits[i];
      if (amount === 0) {
        d.finger.position.copy(d.position);
        d.finger.quaternion.copy(d.quaternion);
        continue;
      }
      curlTurn.setFromAxisAngle(across, -d.angle * amount);
      d.finger.quaternion.multiplyQuaternions(curlTurn, d.quaternion);
      d.finger.position.copy(d.arm).applyQuaternion(curlTurn).add(d.knuckle);
    }
  }

  /** The mug we picked up, or null when nothing is in the hand. Held as a
   *  direct reference rather than re-read from `propHandles` each frame, so
   *  that a mug replaced mid-sip (a `detail` change rebuilds the room) is
   *  detectable rather than silently written to. */
  let carried: Group | null = null;
  let phase: SipPhase = "off";
  /** Start of the current timed phase — only `grip` and `setDown` are timed;
   *  every other leg ends when the hand arrives. */
  let phaseStart = 0;
  let sipHoldS = 0;
  /** The head tilt and the mug's swing in the hand share a ramp, which is the
   *  carry's own: both start with it and take as long. */
  let tiltStart = 0;
  let tiltUp = false;

  /** Has the arm arrived at `pose` and stopped there? The driver's own
   *  report, qualified by pose exactly as `TowerPower` qualifies the
   *  press's — an arm still easing has `contact` false, and an arm at some
   *  other pose is not the one we are waiting on. */
  function arrived(pose: "mug" | "sip"): boolean {
    return armPoseState.L.contact && armPoseState.L.pose === pose;
  }

  function grab(): void {
    const mug = propHandles.mug;
    // No mug in this scene (`?scene=character`) — the sequence still runs
    // and the figure still reaches, drinks from an empty hand and returns.
    // That is 4.1's behaviour exactly, which is the right thing to degrade
    // to and the reason the handle is allowed to be null.
    if (!mug?.parent) return;

    homePosition.copy(mug.position);
    homeQuaternion.copy(mug.quaternion);
    homeScale.copy(mug.scale);

    hand.updateWorldMatrix(true, false);
    mug.updateWorldMatrix(true, false);
    // The room root does not move, so its inverse is captured once per sip
    // rather than rebuilt per frame.
    parentInv.copy(mug.parent.matrixWorld).invert();
    // Where the mug sits in the hand's frame, frozen at the moment of the
    // grab: the hand has just arrived AT the handle, so this is "hold it
    // exactly where it already is" and the pick-up introduces no snap.
    carry.copy(hand.matrixWorld).invert().multiply(mug.matrixWorld);
    carry.decompose(at, gripTurn, scale);
    gripBar.copy(HANDLE).applyMatrix4(carry);
    carried = mug;
  }

  function putDown(): void {
    const mug = carried;
    carried = null;
    // Only ever restore onto the object we picked up. If the room remounted
    // mid-sip the mug we were carrying is disposed and a fresh one is
    // already sitting at home untouched — writing our stale transform onto
    // it would move a mug nobody lifted.
    if (mug && propHandles.mug === mug) {
      mug.position.copy(homePosition);
      mug.quaternion.copy(homeQuaternion);
      mug.scale.copy(homeScale);
    }
  }

  function carryFrame(lifted: number): void {
    if (!carried) return;
    if (propHandles.mug !== carried) {
      // The room went away underneath us. Drop it without restoring: the
      // group is being disposed, and whatever replaced it is already home.
      carried = null;
      return;
    }
    // Read the hand's world matrix ourselves rather than trusting the one
    // left over from last frame's render — the pose driver moved the pivots
    // a few lines ago, and a mug one frame behind the hand it is held in
    // reads as slip.
    hand.updateWorldMatrix(true, false);
    turn.slerpQuaternions(gripTurn, atMouth, lifted);
    at.copy(HANDLE).applyQuaternion(turn).negate().add(gripBar);
    carry.compose(at, turn, scale);
    target.multiplyMatrices(hand.matrixWorld, carry).premultiply(parentInv);
    target.decompose(carried.position, carried.quaternion, carried.scale);
  }

  function tiltTo(up: boolean, elapsed: number): void {
    tiltUp = up;
    tiltStart = elapsed;
  }

  const tick = (elapsed: number): void => {
    const dt = lastElapsed < 0 ? 0 : elapsed - lastElapsed;
    lastElapsed = elapsed;
    if (curl !== curlTo) {
      const step = dt / CURL_S;
      curl = curlTo > curl ? Math.min(curlTo, curl + step) : Math.max(curlTo, curl - step);
      close(smooth(curl));
    }
    if (phase === "off") return;

    switch (phase) {
      case "reach":
        if (arrived("mug")) {
          grab();
          curlTo = 1;
          phase = "grip";
          phaseStart = elapsed;
        }
        break;
      case "grip":
        if (elapsed - phaseStart >= GRIP_S) {
          armPose.goTo("L", "sip", HOLD_UNTIL_RELEASED);
          phase = "lift";
          tiltTo(true, elapsed);
        }
        break;
      case "lift":
        if (arrived("sip")) {
          phase = "sip";
          phaseStart = elapsed;
        }
        break;
      case "sip":
        if (elapsed - phaseStart >= sipHoldS) {
          armPose.goTo("L", "mug", HOLD_UNTIL_RELEASED);
          phase = "lower";
          tiltTo(false, elapsed);
        }
        break;
      case "lower":
        if (arrived("mug")) {
          putDown();
          curlTo = 0;
          phase = "setDown";
          phaseStart = elapsed;
        }
        break;
      case "setDown":
        if (elapsed - phaseStart >= SET_DOWN_S) {
          // The only leg that ends at rest, so the only one with a finite
          // hold: from here the driver's own ease-out brings the arm home.
          armPose.goTo("L", "typing", 0);
          phase = "off";
        }
        break;
    }

    // After the legs, so a phase change takes effect this frame.
    const ramp = smooth(Math.min(1, Math.max(0, (elapsed - tiltStart) / CARRY_S)));
    const amount = tiltUp ? ramp : 1 - ramp;
    carryFrame(amount);
    headOffset.pitch = SIP_PITCH * amount;
    headOffset.yaw = SIP_YAW * amount;
  };

  const start: MugSip["start"] = (elapsed, holdS) => {
    sipHoldS = holdS;
    phase = "reach";
    phaseStart = elapsed;
    armPose.goTo("L", "mug", HOLD_UNTIL_RELEASED);

    // What the scheduler is told the behaviour costs. The reach is one
    // ease-in, each way with the mug a carry; only the trip home is an ease-out. The
    // legs actually end on arrival rather than on this arithmetic, so this
    // is a prediction accurate to a frame per leg — which is all a
    // twenty-second quiet gap needs it to be.
    return (
      EASE_IN_S + GRIP_S + CARRY_S + holdS + CARRY_S + SET_DOWN_S + EASE_OUT_S
    );
  };

  const release: MugSip["release"] = () => {
    putDown();
    phase = "off";
    tiltUp = false;
    curl = 0;
    curlTo = 0;
    close(0);
    headOffset.pitch = 0;
    headOffset.yaw = 0;
  };

  return Object.assign(tick, { start, release });
}
