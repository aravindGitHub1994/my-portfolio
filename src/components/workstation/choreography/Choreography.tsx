"use client";

import { useEffect, type RefObject } from "react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { attachScrollGate, useLenisRef } from "@/components/LenisProvider";
import {
  DOCK_REST_INDEX,
  REST_POINTS,
  STOPS,
  chapterAtProgress,
} from "@/lib/chapters";
import { endingActive } from "@/lib/ending";
import { experienceState } from "@/lib/experienceState";
import {
  DOCK_STOP,
  gestureLimit,
  settleStop,
  stepStop,
  stopAt,
} from "./settle";

/** How long scrolling must have been quiet before the page settles. Longer
 *  than the gap between two wheel notches or two frames of a trackpad's
 *  momentum, short enough that the settle reads as the same movement. */
const QUIET_MS = 160;
/** Settle time in seconds: a floor, plus a share of the distance. */
const SETTLE_MIN_S = 0.7;
const SETTLE_PER_VH_S = 0.006;
/** Key steps cross a whole move, so they get longer. */
const STEP_MIN_S = 1.1;
const STEP_PER_VH_S = 0.01;
/** How long a scroll that is still arriving is held at the stop it reached.
 *  Long enough to outlast a hard flick's momentum; past it, a visitor who
 *  simply never pauses is taken at their word (DockSwap's MOMENTUM_MAX_MS
 *  records what happens without that). */
const HOLD_MS = 1000;
/** Ease at both ends. The path eases into each stop already; Lenis's default
 *  would add a lurch at the start of every settle. */
const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2);
/** For taking over a scroll already at speed: starting from rest would brake. */
const easeOut = (t: number) => 1 - (1 - t) ** 3;

/**
 * Sole owner of the journey's scroll inputs (ADR-012 Architecture): one
 * ScrollTrigger over the runway writes normalized progress + chapter index
 * into experienceState — frame loops read the singleton, never React state.
 *
 * The page always settles on a stop (ADR-016 §2). Once scrolling has been
 * quiet for a moment, `settle.ts` names the stop and Lenis eases there. It
 * goes through Lenis because anything else that moves the window is
 * overwritten by Lenis every frame. Without Lenis (reduced motion under a
 * forced `?tier=`) the page moves there directly.
 *
 * One scroll reaches one stop at most, however hard it is, because every stop
 * has a line to be read. Keys, the scrollbar and Skip intro are unaffected.
 */
export function Choreography({
  runway,
}: {
  runway: RefObject<HTMLDivElement | null>;
}) {
  const lenisRef = useLenisRef();

  useEffect(() => {
    const el = runway.current;
    if (!el) return;
    gsap.registerPlugin(ScrollTrigger);

    /** While a finger, or the momentum it left, is moving the page: the
     *  progress it may cover. Touch scrolling is the browser's own and cannot
     *  be refused in advance like a wheel, so the film is held to this range
     *  and the page is brought back to it. */
    let touchRange: [number, number] | null = null;

    const trigger = ScrollTrigger.create({
      trigger: el,
      start: "top top",
      end: "bottom bottom",
      onUpdate: (self) => {
        // The ending runs on a clock; a dragged scrollbar must not change the
        // hour or dock the camera underneath it.
        if (endingActive()) return;
        const progress = touchRange
          ? Math.min(Math.max(self.progress, touchRange[0]), touchRange[1])
          : self.progress;
        experienceState.scrollProgress = progress;
        experienceState.chapterIndex = chapterAtProgress(progress);
        // Dusk deepens across chapter 5 (4.1 lighting cue) — rides the
        // same scrub, so it reverses cleanly too.
        const signOffStart = REST_POINTS[DOCK_REST_INDEX];
        experienceState.duskDeepen = Math.min(
          Math.max((progress - signOffStart) / (1 - signOffStart), 0),
          1,
        );
      },
    });

    const lenis = lenisRef?.current;

    /** The stop a settle or a key press is heading for, or -1. */
    let heading = -1;
    /** The stop the page last rested on. */
    let rested = Math.max(stopAt(trigger.progress), 0);
    let restedAt = performance.now();

    // Where the runway sits in page pixels, so the dock can convert its rest
    // point back to a scroll target (4.2) without re-deriving the layout.
    const publishRunway = () => {
      experienceState.runwayStart = trigger.start;
      experienceState.runwaySpan = trigger.end - trigger.start;
    };
    publishRunway();
    // Recomputed whenever ScrollTrigger refreshes (resize, font load, etc.).
    //
    // The runway is measured in viewport-heights, so a resize or a rotated
    // tablet leaves the same pixel at a different point of the film; making a
    // window shorter could even carry a visitor into the dock. Put them back
    // on their stop before any frame loop reads the new progress.
    const onRefresh = () => {
      const before = experienceState.runwaySpan;
      publishRunway();
      if (before <= 0 || experienceState.runwaySpan === before) return;
      const parked = lenis?.isStopped && !experienceState.docked;
      if (parked && stopAt(lastProgress) < 0) return; // the boot's own pan
      const index = experienceState.docked
        ? DOCK_STOP
        : heading >= 0
          ? heading
          : rested;
      heading = -1;
      const { p } = STOPS[index];
      const px = trigger.start + p * experienceState.runwaySpan;
      if (lenis) {
        lenis.resize();
        lenis.scrollTo(px, { immediate: true, force: true });
      } else {
        window.scrollTo({ top: px });
      }
      experienceState.scrollProgress = p;
      experienceState.chapterIndex = STOPS[index].chapter;
      lastProgress = p;
    };
    ScrollTrigger.addEventListener("refresh", onRefresh);

    let lastInput = performance.now();
    let lastProgress = trigger.progress;
    let direction: 1 | -1 = 1;
    let touching = false;

    const goTo = (
      index: number,
      minS: number,
      perVhS: number,
      easing = ease,
    ) => {
      const px = trigger.start + STOPS[index].p * (trigger.end - trigger.start);
      const distanceVh =
        (Math.abs(px - window.scrollY) / window.innerHeight) * 100;
      heading = index;
      if (!lenis) {
        window.scrollTo({ top: px });
        return;
      }
      lenis.scrollTo(px, {
        duration: minS + distanceVh * perVhS,
        easing,
        onComplete: () => {
          heading = -1;
        },
      });
    };

    // Any sign of the visitor's hand takes the page back from a settle.
    // Lenis already lets a wheel or a touch interrupt its own animation.
    const onInput = () => {
      lastInput = performance.now();
      heading = -1;
    };
    // --- One gesture, one stop. Lenis asks this before it acts on a wheel
    // event, and `false` refuses it.
    let lastWheel = -Infinity;
    let wheelDirection = 0;
    let limit = -1;
    /** This event was refused, so it is not the visitor taking over. */
    let refused = false;
    const onVirtualScroll = ({
      deltaY,
      event,
    }: {
      deltaY: number;
      event: WheelEvent | TouchEvent;
    }): boolean => {
      refused = false;
      if (!lenis || !event.type.includes("wheel") || event.ctrlKey) return true;
      if (deltaY === 0) return true;
      const now = performance.now();
      const toward = deltaY > 0 ? 1 : -1;
      let fresh = now - lastWheel > QUIET_MS || toward !== wheelDirection;
      lastWheel = now;
      wheelDirection = toward;
      if (experienceState.docked || lenis.isStopped) return true;
      const refuse = () => {
        refused = true;
        // Lenis would have done this; left alone the browser scrolls instead.
        if (event.cancelable) event.preventDefault();
        return false;
      };
      if (!fresh && limit === rested) {
        // The same scroll, still arriving after the stop it was given.
        if (now - restedAt < HOLD_MS) return refuse();
        fresh = true;
      }
      const next = gestureLimit(trigger.progress, rested, toward);
      if (fresh || limit < 0) limit = next;
      // Already gliding there: nothing this scroll adds can change that.
      if (heading === limit) return refuse();
      const px =
        trigger.start + STOPS[limit].p * (trigger.end - trigger.start);
      // Rounded in the visitor's favour: within a pixel is there.
      if ((lenis.targetScroll + deltaY - px) * toward < -1) return true;
      goTo(limit, SETTLE_MIN_S, SETTLE_PER_VH_S, easeOut);
      return refuse();
    };
    const detachGate = attachScrollGate(onVirtualScroll);

    const onWheel = (e: WheelEvent) => {
      if (e.deltaY !== 0) direction = e.deltaY > 0 ? 1 : -1;
      if (refused) lastInput = performance.now();
      else onInput();
    };
    const onTouchStart = () => {
      touching = true;
      onInput();
    };
    const onTouchMove = () => {
      if (touchRange || experienceState.docked || lenis?.isStopped) return;
      const { progress } = trigger;
      touchRange = [
        STOPS[gestureLimit(progress, rested, -1)].p,
        STOPS[gestureLimit(progress, rested, 1)].p,
      ];
    };
    // A tap or a key can send the page anywhere (Skip intro does).
    const releaseTouch = () => {
      touchRange = null;
    };
    const onTouchEnd = (e: TouchEvent) => {
      touching = e.touches.length > 0;
      onInput();
    };

    let raf = 0;
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      const progress = trigger.progress;
      const moved = progress - lastProgress;
      lastProgress = progress;
      const resting = stopAt(progress);
      if (resting >= 0 && moved === 0) {
        if (rested !== resting) restedAt = now;
        rested = resting;
        if (!touching) touchRange = null;
      }
      if (experienceState.docked) {
        rested = DOCK_STOP;
        touchRange = null;
      }
      // Movement nobody here asked for: a phone's momentum, a dragged
      // scrollbar, Home and End. It counts as input until it stops.
      if (moved !== 0 && heading < 0) {
        direction = moved > 0 ? 1 : -1;
        if (lenis?.isScrolling !== "smooth") lastInput = now;
      }
      // Parked during the opening and while docked; both own the page.
      if (experienceState.docked || endingActive() || lenis?.isStopped) {
        heading = -1;
        lastInput = now;
        return;
      }
      if (touchRange && !touching && lenis) {
        const [low, high] = touchRange;
        if (progress < low || progress > high) {
          // The finger is gone and the page is coasting past the stop. A
          // moment without overflow is what ends a phone's own momentum.
          const root = document.documentElement;
          root.style.overflow = "hidden";
          const held = Math.min(Math.max(progress, low), high);
          lenis.scrollTo(
            trigger.start + held * (trigger.end - trigger.start),
            { immediate: true },
          );
          requestAnimationFrame(() => {
            root.style.overflow = "";
          });
          return;
        }
      }
      if (touching || heading >= 0 || now - lastInput < QUIET_MS) return;
      // Where a wheel gesture is still coasting to, not where it has got to,
      // so the settle joins the movement instead of cutting it short.
      const span = trigger.end - trigger.start;
      if (span <= 0) return;
      const bound =
        lenis?.isScrolling === "smooth"
          ? (lenis.targetScroll - trigger.start) / span
          : progress;
      const target = settleStop(Math.min(Math.max(bound, 0), 1), direction);
      if (resting === target) return;
      // Within a pixel is home. Fractional scroll positions round, and
      // chasing the remainder would restart the settle for ever.
      if (Math.abs(STOPS[target].p - progress) * span < 1.5) return;
      goTo(target, SETTLE_MIN_S, SETTLE_PER_VH_S);
      if (!lenis) lastInput = now;
    };
    raf = requestAnimationFrame(tick);

    // Keyboard stepping (ADR-012 §5/§9): arrows, space and page keys go stop
    // to stop. A second press during a step moves on from where the first
    // was heading.
    const onKeyDown = (e: KeyboardEvent) => {
      if (experienceState.docked || endingActive()) return; // they own input
      if (e.defaultPrevented) return; // a skip already used this press
      const forward = ["ArrowDown", "ArrowRight", "PageDown", " "].includes(
        e.key,
      );
      const back = ["ArrowUp", "ArrowLeft", "PageUp"].includes(e.key);
      if (!forward && !back) return;
      // Space on a focused control is that control's.
      const target = e.target as Element | null;
      if (e.key === " " && target?.closest?.("button, a")) return;
      e.preventDefault();
      if (lenis?.isStopped || e.repeat) return;
      direction = forward ? 1 : -1;
      // Between stops the nearest one behind the direction of travel is the
      // starting point, so a press always reaches the next frame.
      const resting = stopAt(trigger.progress);
      const from =
        heading >= 0
          ? heading
          : resting >= 0
            ? resting
            : STOPS.findIndex((s) => s.p > trigger.progress) -
              (forward ? 1 : 0);
      goTo(stepStop(from, direction), STEP_MIN_S, STEP_PER_VH_S);
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("wheel", onWheel, { passive: true });
    window.addEventListener("touchstart", onTouchStart, { passive: true });
    window.addEventListener("touchmove", onTouchMove, { passive: true });
    window.addEventListener("click", releaseTouch, true);
    window.addEventListener("keydown", releaseTouch, true);
    window.addEventListener("touchend", onTouchEnd, { passive: true });
    window.addEventListener("touchcancel", onTouchEnd, { passive: true });

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("wheel", onWheel);
      window.removeEventListener("touchstart", onTouchStart);
      window.removeEventListener("touchmove", onTouchMove);
      window.removeEventListener("click", releaseTouch, true);
      window.removeEventListener("keydown", releaseTouch, true);
      detachGate();
      document.documentElement.style.overflow = "";
      window.removeEventListener("touchend", onTouchEnd);
      window.removeEventListener("touchcancel", onTouchEnd);
      ScrollTrigger.removeEventListener("refresh", onRefresh);
      trigger.kill();
      experienceState.scrollProgress = 0;
      experienceState.chapterIndex = 0;
      experienceState.runwayStart = 0;
      experienceState.runwaySpan = 0;
    };
  }, [runway, lenisRef]);

  return null;
}
