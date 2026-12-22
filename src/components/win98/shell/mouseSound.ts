import type { PointerEvent } from "react";
import { playClick, playClickRelease } from "@/lib/audio";

/**
 * The mouse button, heard on every press inside the desktop and again as it
 * comes back up. Bind it to `onPointerDownCapture`: the title-bar buttons stop
 * the event from bubbling so that they do not start a drag.
 *
 * A finger has no button to hear, and most touches are scrolls, so touch only
 * sounds on something that can be pressed.
 */
export function mouseSound(e: PointerEvent): void {
  if (e.pointerType !== "mouse") {
    if (e.target instanceof Element && e.target.closest("button")) playClick();
    return;
  }
  playClick();
  // On the window, because a drag can end anywhere.
  window.addEventListener("pointerup", playClickRelease, { once: true });
}
