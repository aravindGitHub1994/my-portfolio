"use client";

// Plays the ending (ADR-016 §5). `src/lib/ending.ts` is the order of events;
// this is what only a component can do: tick it, take the page and the dock,
// switch the machine off, listen for a skip, and start the film again.

import { useCallback, useEffect } from "react";
import { useLenisRef } from "@/components/LenisProvider";
import { releaseDock } from "@/lib/dockRelease";
import {
  attachEnding,
  endingState,
  resetEnding,
  SCREEN_OFF_AT_S,
  skipEnding,
  subscribeEnding,
  tickEnding,
} from "@/lib/ending";
import { experienceState } from "@/lib/experienceState";
import { armPowerPress, resetPowerPress } from "@/lib/powerPress";
import { attachRestart } from "@/lib/restart";
import { resetWin98, setBootPhase, win98State } from "@/lib/win98State";
import { playLampSwitch, unlockAudio } from "@/lib/audio";

/** Longest step one frame may take. A tab that was hidden resumes where it
 *  left off instead of jumping to the card. */
const MAX_STEP_S = 0.25;

export function Ending({ onRestart }: { onRestart: () => void }) {
  const lenisRef = useLenisRef();

  useEffect(
    () =>
      attachEnding(() => {
        // Shut Down is a gesture too, and may be the first one with sound.
        unlockAudio();
        lenisRef?.current?.stop();
        releaseDock();
        setBootPhase("shutdown");
        // The machine is off: hands still, nobody types on a dead keyboard.
        resetPowerPress();
        armPowerPress();
      }),
    [lenisRef],
  );

  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      const delta = Math.min((now - last) / 1000, MAX_STEP_S);
      last = now;
      tickEnding(delta);
      if (
        endingState.phase === "screenDies" &&
        endingState.t >= SCREEN_OFF_AT_S
      )
        setBootPhase("off");
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  // Skipping, and the few things that happen once on entering a beat.
  useEffect(() => {
    let detach: (() => void) | null = null;
    let timer = 0;

    const listen = () => {
      const onKey = (e: KeyboardEvent) => {
        if (e.repeat || e.key === "Tab") return;
        if (e.altKey || e.ctrlKey || e.metaKey) return;
        if (["Shift", "Control", "Alt", "Meta"].includes(e.key)) return;
        if (/^F\d{1,2}$/.test(e.key)) return;
        const target = e.target as Element | null;
        if (
          (e.key === "Enter" || e.key === " ") &&
          target?.closest?.("button, a")
        )
          return;
        e.preventDefault();
        skipEnding();
      };
      const onClick = (e: MouseEvent) => {
        // The mute toggle stays the mute toggle.
        if ((e.target as Element | null)?.closest?.("button, a")) return;
        skipEnding();
      };
      window.addEventListener("keydown", onKey);
      window.addEventListener("click", onClick);
      detach = () => {
        window.removeEventListener("keydown", onKey);
        window.removeEventListener("click", onClick);
      };
    };

    const onPhase = () => {
      const { phase } = endingState;
      if (phase === "screenDies") {
        // After the click that started it has finished travelling.
        timer = window.setTimeout(listen, 0);
        return;
      }
      if (phase === "idle" || phase === "card") {
        window.clearTimeout(timer);
        detach?.();
        detach = null;
      }
      if (phase === "idle") return;
      // However it got here, a skip included, the machine is off by now.
      if (win98State.phase !== "off") setBootPhase("off");
      if (phase === "lampOff") playLampSwitch();
    };
    const unsubscribe = subscribeEnding(onPhase);
    return () => {
      unsubscribe();
      window.clearTimeout(timer);
      detach?.();
      resetEnding();
    };
  }, []);

  const restart = useCallback(() => {
    resetEnding(); // first, so the scroll below is allowed to move the film
    resetWin98();
    const lenis = lenisRef?.current;
    if (lenis) lenis.scrollTo(0, { immediate: true, force: true });
    else window.scrollTo({ top: 0 });
    // Said here rather than left to the scroll's own event, which may be a
    // frame away: everything that reads these must see the start at once.
    experienceState.scrollProgress = 0;
    experienceState.chapterIndex = 0;
    experienceState.duskDeepen = 0;
    onRestart();
  }, [lenisRef, onRestart]);

  useEffect(() => attachRestart(restart), [restart]);

  return null;
}
