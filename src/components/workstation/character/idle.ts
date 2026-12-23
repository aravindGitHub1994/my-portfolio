// Idle-animation driver (plan-0009 §1.1): breathing, blinks, head sway —
// sine/noise driven, written to object refs from useFrame. Everything is
// allocated here, once; update() allocates nothing.

import type { Object3D } from "three";
import { mulberry32 } from "@/lib/prng";

export interface IdleTargets {
  /** Torso group — breathing scales it slightly. */
  chest: Object3D;
  /** Head group at the neck pivot — sway rotates it. */
  head: Object3D;
  /** Eyelid plane — blinks scale it open/shut. */
  eyelids: Object3D;
}

export type IdleUpdate = (elapsed: number, delta: number) => void;

/** Additive head rotation, in radians, owned by whoever is making the head
 *  do something deliberate — today only 4.2's sip (ADR-013 §6).
 *
 *  It exists because `head.rotation` must keep exactly **one writer**. The
 *  sip wants the head to dip toward the mug; the sway wants to keep
 *  breathing underneath it. Two writers would fight for the property and
 *  whichever ran second would win, which is how you get a head that jitters
 *  between two poses at frame rate. So the sip states an *offset* and this
 *  driver adds it to the sway it was going to write anyway — the tilt
 *  composes with the sway instead of replacing it, and letting go is just
 *  easing the offset back to zero.
 *
 *  **The setter owns the easing.** Nothing here smooths it, so a writer
 *  that snaps this from 0 to its full value snaps the head. */
export const headOffset = { pitch: 0, yaw: 0 };

/** Set by `nod()`, consumed on the driver's next tick: only the frame loop
 *  has the clock the nod runs on. */
let nodRequested = false;

/** One small nod, for the start of a spoken line (ADR-016 §1). A request
 *  rather than an offset, so the driver owns its easing and it can be added
 *  to the sway and to a sip already in progress. */
export function nod(): void {
  nodRequested = true;
}

const NOD_DURATION = 0.7;
/** Radians, chin down. */
const NOD_DEPTH = 0.085;

const BREATH_PERIOD = 4.2;
const BLINK_DURATION = 0.14;
/** Resting eyelid scale — a hairline crease, not a closed lid. */
export const LID_REST = 0.15;

export function createIdle(targets: IdleTargets, seed: number): IdleUpdate {
  const rnd = mulberry32(seed ^ 0x49444c45);
  const { chest, head, eyelids } = targets;
  const baseRotX = head.rotation.x;
  const baseRotY = head.rotation.y;
  let nextBlinkAt = 1.5 + rnd() * 3;
  let blinkStart = -1;
  let nodStart = -1;
  // A request left over from before this figure existed is not its nod.
  nodRequested = false;

  return (elapsed) => {
    if (nodRequested) {
      nodRequested = false;
      nodStart = elapsed;
    }
    let nodPitch = 0;
    if (nodStart >= 0) {
      const t = (elapsed - nodStart) / NOD_DURATION;
      // sin² leaves and returns with no jolt at either end.
      if (t >= 1) nodStart = -1;
      else nodPitch = -NOD_DEPTH * Math.sin(t * Math.PI) ** 2;
    }

    // Breathing — chest scale, ~4 s period, subtler in x than y/z.
    const breath = Math.sin((elapsed / BREATH_PERIOD) * Math.PI * 2);
    const lift = 1 + breath * 0.013;
    chest.scale.set(1 + breath * 0.006, lift, lift);

    // Head sway — two incommensurate sines so it never visibly loops.
    // `headOffset` and the nod ride on top: both are added here rather than
    // written elsewhere, so this stays the only writer of head.rotation.
    head.rotation.y = baseRotY + Math.sin(elapsed * 0.31) * 0.045 +
      Math.sin(elapsed * 0.83) * 0.02 + headOffset.yaw;
    head.rotation.x = baseRotX + Math.sin(elapsed * 0.47) * 0.02 +
      headOffset.pitch + nodPitch;

    // Blinks — randomized 2–6 s apart (seeded), ~140 ms each.
    if (blinkStart < 0 && elapsed >= nextBlinkAt) {
      blinkStart = elapsed;
      nextBlinkAt = elapsed + 2 + rnd() * 4;
    }
    if (blinkStart >= 0) {
      const t = (elapsed - blinkStart) / BLINK_DURATION;
      if (t >= 1) {
        blinkStart = -1;
        eyelids.scale.y = LID_REST;
      } else {
        // Bell curve: closed at t=0.5.
        const bell = Math.sin(t * Math.PI);
        eyelids.scale.y = LID_REST + bell * (1 - LID_REST);
      }
    }
  };
}
