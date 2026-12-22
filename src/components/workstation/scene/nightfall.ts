// Dusk becomes night as the visitor scrolls (ADR-016 §4). Pure: progress in,
// darkness out, so scrolling back brings the dusk back exactly and the sky,
// the moonlight and the light shafts cannot disagree about the hour.

import { stopProgress } from "@/lib/chapters";

/** Dusk behind his face at the first reveal, sinking through the next two, and
 *  full night at the cat, which is the last stop that looks out of the window. */
const FROM = stopProgress("reveal-1");
const UNTIL = stopProgress("cat");

/** 0 at dusk, 1 at night. */
export function nightAt(progress: number): number {
  const t = Math.min(Math.max((progress - FROM) / (UNTIL - FROM), 0), 1);
  return t * t * (3 - 2 * t);
}
