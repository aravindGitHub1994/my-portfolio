// Which stop the page comes to rest on (ADR-016 §2). Pure: progress in, stop
// index out, so the rule can be tested without a browser.
//
// Lenis's own `mandatory` snap was the first candidate and was not enough. It
// picks the NEAREST stop, so a visitor has to scroll more than half of a long
// move before it counts, and is pulled back otherwise. It also hears only
// wheel and touch-end events, so a dragged scrollbar or a phone's leftover
// momentum could still rest between two frames.

import { DOCK_REST_INDEX, STOPS } from "@/lib/chapters";

/** Share of the way to the next stop that counts as meaning to go there. One
 *  mouse-wheel notch (100 px) clears it on the longest move at 1080p. */
const COMMIT = 0.08;
/** Closer than this is "on the stop"; under a pixel on any real viewport. */
const ON_STOP_EPS = 0.0002;

export const DOCK_STOP = STOPS.findIndex((s) => s.chapter === DOCK_REST_INDEX);

/** Index of the stop `progress` is resting on, or -1. */
export function stopAt(progress: number): number {
  return STOPS.findIndex((s) => Math.abs(s.p - progress) < ON_STOP_EPS);
}

/**
 * The stop to settle on from `progress`, given the last direction of travel.
 * Going forward commits to the next stop almost at once; a nudge falls back.
 *
 * Leaving the dock commits at once in either direction. Falling back to it
 * would rest the camera on the glass with the desktop released, which is a
 * picture of a desktop that does not answer.
 */
export function settleStop(progress: number, direction: 1 | -1): number {
  const on = stopAt(progress);
  if (on >= 0) return on;
  const next = STOPS.findIndex((s) => s.p > progress);
  if (next < 0) return STOPS.length - 1;
  if (next === 0) return 0;
  const previous = next - 1;
  const t =
    (progress - STOPS[previous].p) / (STOPS[next].p - STOPS[previous].p);
  if (direction > 0) return previous === DOCK_STOP || t > COMMIT ? next : previous;
  return next === DOCK_STOP || t < 1 - COMMIT ? previous : next;
}

/** The stop nearest to `progress`. */
function nearestStop(progress: number): number {
  let best = 0;
  for (let i = 1; i < STOPS.length; i++) {
    if (Math.abs(STOPS[i].p - progress) < Math.abs(STOPS[best].p - progress))
      best = i;
  }
  return best;
}

/**
 * The furthest stop one scroll gesture may reach. Every stop has a line, so a
 * gesture goes one stop at most, however hard it was: a flick that carried the
 * page through three of them hid three lines.
 *
 * Measured from where the page last RESTED, so a second flick while the first
 * is still travelling cannot stack up and pass the stop it was heading for.
 */
export function gestureLimit(
  progress: number,
  rested: number,
  direction: 1 | -1,
): number {
  // Something else moved the page (Home, a scrollbar): count from here.
  const low = STOPS[stepStop(rested, -1)].p - ON_STOP_EPS;
  const high = STOPS[stepStop(rested, 1)].p + ON_STOP_EPS;
  const from =
    progress < low || progress > high ? nearestStop(progress) : rested;
  // Already past it and turning round: the way back ends there.
  const past = (progress - STOPS[from].p) * direction;
  return past < -ON_STOP_EPS ? from : stepStop(from, direction);
}

/** The neighbouring stop, for a key press. Clamped to the journey's ends. */
export function stepStop(from: number, direction: 1 | -1): number {
  return Math.min(Math.max(from + direction, 0), STOPS.length - 1);
}
