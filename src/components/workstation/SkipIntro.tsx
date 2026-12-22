"use client";

// Skip intro (ADR-016 §7): from the opening to the over-the-shoulder shot, one
// visible button that goes straight to the docked desktop. Any key does the
// same, except Tab, modifiers and function keys, and except the scroll keys
// once the boot is over, which step between stops.
//
// It is the same button for a mouse and a finger. The old tap-anywhere skip is
// gone: it made a stray tap on the opening throw the film away.

import { useCallback, useEffect, useState } from "react";
import { useLenisRef } from "@/components/LenisProvider";
import { DOCK_REST_INDEX, REST_POINTS, stopProgress } from "@/lib/chapters";
import { endingActive } from "@/lib/ending";
import { experienceState } from "@/lib/experienceState";
import { skipOpening, openingActive } from "@/lib/openingSkip";
import { win98State } from "@/lib/win98State";
import { unlockAudio } from "@/lib/audio";

/** Just past the last stop that offers it. */
const LAST_P = stopProgress("shoulder") + 0.002;

const SCROLL_KEYS = [
  "ArrowDown",
  "ArrowRight",
  "ArrowUp",
  "ArrowLeft",
  "PageDown",
  "PageUp",
  "Home",
  "End",
  " ",
];

const available = () =>
  !endingActive() &&
  !experienceState.docked &&
  experienceState.scrollProgress <= LAST_P &&
  (openingActive() || win98State.phase === "desktop");

export function SkipIntro() {
  const lenisRef = useLenisRef();
  const [shown, setShown] = useState(true);

  const skip = useCallback(() => {
    const { runwayStart, runwaySpan } = experienceState;
    if (runwaySpan <= 0) return;
    // First, and inside the visitor's own gesture, or the browser refuses.
    unlockAudio();
    skipOpening();
    // Only the page is moved. `DockSwap` sees it arrive and docks exactly as
    // it would for a scroll, so there is one way into the desktop, not two.
    const px = runwayStart + REST_POINTS[DOCK_REST_INDEX] * runwaySpan;
    const lenis = lenisRef?.current;
    if (lenis) lenis.scrollTo(px, { immediate: true, force: true });
    else window.scrollTo({ top: px });
  }, [lenisRef]);

  // State changes only when the button comes or goes.
  useEffect(() => {
    let raf = 0;
    let last = true;
    const tick = () => {
      raf = requestAnimationFrame(tick);
      const next = available();
      if (next === last) return;
      last = next;
      setShown(next);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || !available()) return;
      // Navigation, not intent: skipping on Tab would punish a keyboard
      // visitor for finding their way around. F-keys belong to the browser.
      if (e.key === "Tab" || e.altKey || e.ctrlKey || e.metaKey) return;
      if (["Shift", "Control", "Alt", "Meta"].includes(e.key)) return;
      if (/^F\d{1,2}$/.test(e.key)) return;
      // Enter and Space on a focused control are that control's. The power
      // button takes focus on load, so those two press power.
      const target = e.target as Element | null;
      if (
        (e.key === "Enter" || e.key === " ") &&
        target?.closest?.("button, a")
      )
        return;
      if (!openingActive() && SCROLL_KEYS.includes(e.key)) return;
      e.preventDefault();
      skip();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [skip]);

  if (!shown) return null;
  return (
    <button
      type="button"
      onClick={skip}
      className="fixed top-4 right-4 z-50 flex min-h-11 items-center rounded-sm border border-line-strong bg-bg/60 px-4 font-w98-mono text-base text-ink hover:border-accent-bright focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent-bright"
    >
      Skip intro
    </button>
  );
}
