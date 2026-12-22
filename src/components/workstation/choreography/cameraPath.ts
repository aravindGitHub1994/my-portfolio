// Camera path (plan-0009 §4.1, ADR-012 §5, ADR-016 §3): one composed frame
// per stop, sampled by normalized scrub progress. A pure function of
// progress, so scrubbing backwards is exact.
//
// Between two stops the camera follows one curve, eased only at its ends.
// Steering round the figure is done by bending that curve, never by adding a
// key to pass through: the old path eased at every key, so it came to a halt
// in the middle of a move wherever it had to go round something.

import { Vector3 } from "three";
import { DESK_TOP_Y } from "../builders/desk";
import { TOWER_SIZE, POWER_BUTTON_LOCAL } from "../builders/tower";
import { STOPS, type StopId } from "@/lib/chapters";
import { dockDistance, REF_ASPECT } from "./viewport";

/** CRT screen centre in world space (RoomScene layout + crt.ts locals). */
export const SCREEN_WORLD = new Vector3(
  -0.22,
  DESK_TOP_Y + TOWER_SIZE.height + 0.008 + 0.217,
  -0.7 + 0.131,
);

/** Tower power button in world space — the film's first frame (ADR-013
 *  §2). Derived from the room's tower placement rather than typed, so the
 *  opening shot, the DOM hotspot and the press all move together if the
 *  desk is ever rearranged. */
export const POWER_WORLD = new Vector3(
  -0.22 + POWER_BUTTON_LOCAL.x,
  DESK_TOP_Y + POWER_BUTTON_LOCAL.y,
  -0.72 + POWER_BUTTON_LOCAL.z,
);

interface Shot {
  position: Vector3;
  target: Vector3;
}

/** The dock pose, square-on at `dockDistance(aspect)` from the glass. Held as
 *  its own binding because it is the ONE shot that is not frozen at module
 *  load: `setViewportAspect` rewrites its z on resize (ADR-014 §3), so the
 *  analytic dock rect and the camera pose cannot drift apart. It starts at the
 *  reference aspect's solution, so a render before the first resize read is
 *  exactly the desktop framing. */
const DOCK_SHOT: Shot = {
  position: new Vector3(
    SCREEN_WORLD.x,
    SCREEN_WORLD.y,
    SCREEN_WORLD.z + dockDistance(REF_ASPECT),
  ),
  target: SCREEN_WORLD,
};

/**
 * Re-solve the dock shot for a viewport aspect. Called from the journey
 * camera's resize effect, never from a frame loop — `sampleCameraPath` stays
 * a pure function of progress and this is the only write into the path in the
 * module's life.
 */
export function setViewportAspect(aspect: number): void {
  DOCK_SHOT.position.z = SCREEN_WORLD.z + dockDistance(aspect);
}

/** The figure's head centre — the reveal's subject, and the point 6.2
 *  measures camera distance to for the earbud leak. Shared so the shot and
 *  the sound can never disagree about where the head is. */
export const HEAD_FOCUS = new Vector3(0, 1.22, -0.06);

const v = (x: number, y: number, z: number) => new Vector3(x, y, z);

/** The composed frame at each stop. */
const SHOTS: Record<StopId, Shot> = {
  // High and wide from BEHIND AND TO THE RIGHT of the figure (ADR-014 §1):
  // the whole seated figure small in frame with the desk, the tower, the CRT
  // and the room around it, the machine still off.
  //
  // **The constraint that does not show in these numbers is occlusion.**
  // `PowerButtonAnchor` is projection-only, with no depth test, so an occluded
  // button leaves `PowerOn`'s glowing ring floating over the figure with
  // nothing behind it, and the ring is the visitor's only affordance. From
  // directly behind, the torso and the right shoulder hide the tower: 438 of
  // 972 swept positions were blocked. That is why the shot is behind-RIGHT and
  // high. Any change here must re-check that the sight line to POWER_WORLD
  // still lands on the `towerPower` mesh first. The ending is held from this
  // frame too (ADR-016 §5), so the door, lamp, cats and figure must all read.
  opening: { position: v(1.6, 2.15, 1.8), target: v(0, 0.95, -0.45) },

  // A medium on the monitor, where the boot is read (ADR-014 §2). The figure
  // sits square-on in front of the CRT, so the camera can only clear them by
  // going wide, and the left is the near side: 10° of obliquity on the glass
  // against 46° from the right. The distance answers to POST legibility.
  monitor: { position: v(-0.48, 1.1, 0.05), target: SCREEN_WORLD },

  // The reveal: three quarters on his face, lit by the screen, with the window
  // and the cats behind. Three stops on one slow push so three lines can be
  // read without the shot changing under them. Further round to the front the
  // CRT's own case covers his chest.
  "reveal-1": { position: v(-0.8, 1.38, -0.66), target: v(0.02, 1.2, -0.1) },
  "reveal-2": { position: v(-0.64, 1.36, -0.6), target: v(0, 1.22, -0.08) },
  "reveal-3": { position: v(-0.6, 1.27, -0.5), target: v(0.04, 1.21, -0.09) },

  // The details: both hands on the keys, the mug, then the cats at the window.
  //
  // **The keyboard is shot from above, on the monitor's side, because he
  // moves.** From over his left shoulder it was a better-looking frame until he
  // reached for the mug: the sleeve swept through the lens. Check any change
  // here against the recorded sip and mouse reach, not only the seated pose.
  keyboard: { position: v(-0.5, 1.3, -0.45), target: v(0.04, 0.76, -0.42) },
  mug: { position: v(-0.86, 0.96, -0.14), target: v(-0.52, 0.84, -0.5) },
  // Both cats, taken from their side: from behind, Ivy's own body hides the
  // swipe, and any closer Nimbus is out of the bottom of the frame.
  cat: { position: v(0.95, 1.2, 0.62), target: v(1.62, 0.93, -0.18) },

  // Over his right shoulder: head in the left third, the whole screen clear of
  // hair. The right is the only side that gives both, because the CRT sits to
  // the left of him.
  shoulder: { position: v(0.72, 1.48, 0.34), target: v(0.02, 1.04, -0.57) },

  dock: DOCK_SHOT,

  // The closing wide; the sky and the room have gone to night.
  "sign-off": { position: v(1.9, 2.05, 2.1), target: v(-0.1, 0.9, -0.4) },
};

/**
 * Curve handles for the move INTO a stop, where a straight line would pass
 * through somebody. They pull the curve; the camera never visits them. A stop
 * with no entry is approached in a straight line.
 */
const STEER: Partial<Record<StopId, [Vector3, Vector3]>> = {
  // Behind the chair, then in on his left.
  monitor: [v(-0.1, 1.95, 1.9), v(-0.8, 1.25, 0.75)],
  // Out past the desk's edge, then round to his face.
  "reveal-1": [v(-0.8, 1.15, 0.05), v(-1.0, 1.35, -0.35)],
  mug: [v(-0.72, 1.28, -0.34), v(-0.92, 1.1, -0.2)],
  // The long one: back out, behind the chair and across to the window.
  cat: [v(-1.35, 1.35, 1.0), v(0.1, 1.75, 1.75)],
  // Round the front of his right shoulder, not through his head.
  dock: [v(0.75, 1.45, -0.1), v(0.3, 1.12, -0.36)],
  "sign-off": [v(0.35, 1.2, -0.42), v(1.35, 1.6, 0.4)],
};

interface Leg {
  from: number;
  to: number;
  a: Shot;
  b: Shot;
  steer: [Vector3, Vector3] | null;
}

const LEGS: Leg[] = STOPS.slice(1).map((stop, i) => ({
  from: STOPS[i].p,
  to: stop.p,
  a: SHOTS[STOPS[i].id],
  b: SHOTS[stop.id],
  steer: STEER[stop.id] ?? null,
}));

const smooth = (t: number) => t * t * (3 - 2 * t);

/** From the glass to the opening wide, round his right side. */
const RETURN_STEER: [Vector3, Vector3] = [
  v(0.75, 1.24, -0.5),
  v(1.35, 1.75, 0.3),
];

function bezier(
  a: Vector3,
  c1: Vector3,
  c2: Vector3,
  b: Vector3,
  t: number,
  out: Vector3,
): void {
  const u = 1 - t;
  out
    .copy(a)
    .multiplyScalar(u * u * u)
    .addScaledVector(c1, 3 * u * u * t)
    .addScaledVector(c2, 3 * u * t * t)
    .addScaledVector(b, t * t * t);
}

/**
 * The ending's one camera move (ADR-016 §5): from wherever the visitor shut
 * down to the opening wide, which it then holds. `t` is 0..1 and unmoving at
 * both ends. It finishes exactly on the opening shot, so restarting the film
 * from there needs no cut.
 */
export function sampleReturnPath(
  fromDock: boolean,
  t: number,
  outPosition: Vector3,
  outTarget: Vector3,
): void {
  const from = fromDock ? SHOTS.dock : SHOTS["sign-off"];
  const to = SHOTS.opening;
  const k = smooth(Math.min(Math.max(t, 0), 1));
  if (fromDock) {
    bezier(
      from.position,
      RETURN_STEER[0],
      RETURN_STEER[1],
      to.position,
      k,
      outPosition,
    );
  } else {
    outPosition.lerpVectors(from.position, to.position, k);
  }
  outTarget.lerpVectors(from.target, to.target, k);
}

/**
 * Sample the path at `progress`, writing into the provided vectors
 * (allocation-free — called from the frame loop).
 */
export function sampleCameraPath(
  progress: number,
  outPosition: Vector3,
  outTarget: Vector3,
): void {
  const p = Math.min(Math.max(progress, 0), 1);
  let i = 0;
  while (i < LEGS.length - 1 && p > LEGS[i].to) i++;
  const { from, to, a, b, steer } = LEGS[i];
  const t = smooth((p - from) / (to - from));
  if (steer) {
    // Cubic Bézier: through both stops, bent by the two handles.
    bezier(a.position, steer[0], steer[1], b.position, t, outPosition);
  } else {
    outPosition.lerpVectors(a.position, b.position, t);
  }
  outTarget.lerpVectors(a.target, b.target, t);
}
