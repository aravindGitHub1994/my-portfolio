import type { PointerEvent } from "react";
import { playClick, playClickRelease, playDoubleClick } from "@/lib/audio";

/** Put on anything a double click acts on: `<button {...DOUBLE_CLICKS}>`. */
export const DOUBLE_CLICKS = { "data-double-clicks": "" };

/** Two presses on the same thing within this are a double click, as the browser
 *  counts them by default. */
const DOUBLE_MS = 500;
let last: { on: Element; at: number } | null = null;

/**
 * The mouse button, heard on every press inside the desktop and again as it
 * comes back up. Bind it to `onPointerDownCapture`: the title-bar buttons stop
 * the event from bubbling so that they do not start a drag.
 *
 * The second press of a double click has a recording of its own, but only where
 * a double click does something: quick single clicks in Minesweeper are not one.
 *
 * A finger has no button to hear, and most touches are scrolls, so touch only
 * sounds on something that can be pressed.
 */
export function mouseSound(e: PointerEvent): void {
  const on = e.target instanceof Element ? e.target : null;
  if (e.pointerType !== "mouse") {
    if (on?.closest("button")) playClick();
    return;
  }
  const opens =
    e.button === 0 ? (on?.closest("[data-double-clicks]") ?? null) : null;
  if (opens && last?.on === opens && e.timeStamp - last.at < DOUBLE_MS) {
    last = null;
    playDoubleClick();
  } else {
    last = opens && { on: opens, at: e.timeStamp };
    playClick();
  }
  // On the window, because a drag can end anywhere.
  window.addEventListener("pointerup", playClickRelease, { once: true });
}
