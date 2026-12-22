"use client";

// Chapter 0 entry (plan-0009 §4.1, ADR-012 §5; recomposed by ADR-013 §3
// and again by ADR-014 §1). The film opens high and wide from behind the
// figure's right, on a dark room with the machine still off — the button
// is a small thing across the room, not a macro, and the button below is
// what makes it findable.
// Pressing it is the visitor's one deliberate gesture — it unlocks audio
// (6.1) and starts the boot sequencer. Scroll stays parked (Lenis stopped)
// until the desktop settles; the boot auto-plays and never scrubs.
// Skipping is `SkipIntro`'s job (ADR-016 §7); this file only knows how to end
// its own press and boot when that asks.
//
// The affordance is a DOM `<button>` pinned over the projected 3D button
// rather than a raycast on the mesh: `unlockAudio()` has to run
// synchronously inside a real user gesture or the autoplay policy refuses
// the AudioContext, and the canvas sits at `-z-10` so clicks never reach
// it anyway. Keeping it in the DOM also keeps the accessible name, the
// focus ring and Enter/Space activation for free.
//
// There is no scrim any more. "A dark room and one glowing button" is the
// shot; covering it with 95 % opaque page background was the old
// composition, from when the camera opened on the glass instead.
//
// As of 2.3 the click no longer boots the machine. It starts a reach; the
// figure's right hand crosses into frame, and the boot — with it the
// degauss thunk, the POST and the LED — starts when the fingertip lands.
// `src/lib/powerPress.ts` owns that ordering; this component keeps only
// what it is uniquely able to own: the real user gesture (`unlockAudio`
// must run synchronously inside one) and the boot controller's lifetime.

import { useEffect, useRef, useState } from "react";
import { useLenisRef } from "@/components/LenisProvider";
import { startBoot, type BootController } from "@/lib/bootSequencer";
import { BOOT_TOTAL_MIN_MS, SPLASH_MIN_MS } from "@/lib/bootScript";
import { unlockAudio } from "@/lib/audio";
import { experienceState } from "@/lib/experienceState";
import { REST_POINTS } from "@/lib/chapters";
import { HOW_I_BUILT_LINK, RESUME_LINK, SITE } from "@/lib/nav";
import { attachOpeningSkip } from "@/lib/openingSkip";
import {
  armPowerPress,
  attachPowerContact,
  forcePowerContact,
  notePowerPressBooted,
  requestPowerPress,
  resetPowerPress,
  skipPowerPress,
} from "@/lib/powerPress";

/** Marks that a visitor has been through the opening. **Write-only as of
 *  ADR-014 §6** — the returning visitor's `skip intro` link was the only
 *  thing that ever branched on it, and the owner asked for that link gone
 *  (gate 10.1 §1). Kept because it is the page's only record that the
 *  intro has been seen, and because every QA checklist in `docs/qa/` opens
 *  by clearing it; clearing it now changes nothing, which 7.1 records. */
const SEEN_KEY = "w98-intro-seen";

/** Liveness net. The press machine is ticked from inside the Canvas, so a
 *  scene that failed to mount its room would leave a click doing nothing
 *  at all — the worst failure this page has, since the visitor is looking
 *  at a dark room with no other affordance. Far past the arm's own 1.4 s
 *  reach timeout, so it only ever fires if nothing is ticking. */
const PRESS_WATCHDOG_MS = 3000;

// --- The boot pan -----------------------------------------------------
//
// Owner's call (session 18), overriding ADR-013 §2's "chapter 0 never
// scrubs during the boot": held literally, the camera stayed on the button
// for the whole boot and the POST, the drive chatter and the splash all
// played off-camera. §2 was written before there was anything on the glass
// worth seeing. So the camera now holds a beat on the lit LED and then
// pans off the button onto phosphor, and the lines are read rather than
// merely heard.
//
// It is an auto-play, not a scrub: it moves the *page*, through Lenis,
// with `force` (Lenis is stopped, so the visitor still cannot drive it).
// That means no new mechanism at all — ScrollTrigger sees the scroll,
// publishes progress, and the existing camera path does the rest. It also
// leaves the visitor genuinely parked at REST_POINTS[0] when scroll is
// handed back, rather than at a position the camera has been faking away
// from.
//
// Both numbers are fractions of the POST phase rather than absolute
// seconds, so the shot keeps its proportions if `bootScript` ever grows a
// line. The camera is on the glass by ~55 % of the POST, leaving the rest
// of the lines and the whole splash in frame.
//
// **Both numbers are settled.** They are a shot, and no agent can judge a
// shot, so they were put to the owner twice: implicitly at gate 2.4 and by
// name at gate 3.3 §4.2, where the answer was "the current config is good".
// They are chosen values now, not placeholders — do not retune them without
// a fresh ask.
const POST_MS = BOOT_TOTAL_MIN_MS - SPLASH_MIN_MS;
/** Beat on the lit LED before the camera moves — the payoff of the press
 *  wants a moment to land before the frame changes. ~300 ms. */
const PAN_HOLD_MS = POST_MS * 0.11;
/** Travel time, seconds. ~1.2 s. */
const PAN_DURATION_S = (POST_MS * 0.44) / 1000;

// --- The title card ---------------------------------------------------
//
// ADR-014 §9 moved the name and role off chapter 1 (where `TitleBeats`
// played them across a scrub) onto the entry frame, and made the name
// outlive the controls: the button and the links go with the overlay's
// existing 700 ms fade, the card holds a beat and dissolves over the first
// POST lines.
//
// **The dwell is bounded by the splash, not by taste.** §3a's objection was
// to text sitting on top of the POST *and the splash*; what makes this a
// narrowing rather than a reversal is that the splash stays uncovered. So
// the hard constraint is `TITLE_HOLD_MS + TITLE_FADE_MS <= POST_MS` —
// stated against the POST phase alone, deliberately ignoring the ~0.55 s
// of arm reach between the press and the boot actually starting. That
// makes the guarantee independent of how long the reach takes, including
// the `PRESS_WATCHDOG_MS` path where contact is forced 3 s late.
//
// Measured from the press, at POST_MS = 2740 ms: controls gone at 0.70 s,
// contact ~0.55 s, pan 0.85 → 2.06 s, card gone at 2.11 s, splash 3.29 s.
// That leaves 1.18 s of headroom. If the owner wants the name to hold
// longer at gate 2.4, that headroom is the honest lever — plan-0011 risk 6
// says covering the splash is not.
//
// Fractions of POST_MS, matching PAN_HOLD_MS and PAN_DURATION_S, so the
// card keeps its proportions if `bootScript` ever grows a line.
const TITLE_HOLD_MS = POST_MS * 0.22;
const TITLE_FADE_MS = POST_MS * 0.55;

export function PowerOn() {
  const lenisRef = useLenisRef();
  const [stage, setStage] = useState<"idle" | "booting" | "done">("idle");
  const boot = useRef<BootController | null>(null);
  const button = useRef<HTMLButtonElement>(null);
  const watchdog = useRef(0);
  const pan = useRef(0);

  // Park scroll at the top while the entry owns the frame. Lenis stays
  // stopped for the whole boot — the visitor cannot drive — but the reset
  // to 0 happens only BEFORE the press: once the boot pan is running,
  // snapping back to the top would fight it every render.
  useEffect(() => {
    if (stage === "done") return;
    const lenis = lenisRef?.current;
    if (stage === "idle") lenis?.scrollTo(0, { immediate: true });
    lenis?.stop();
    // A skip lands on the dock, which stops Lenis for itself.
    return () => {
      if (!experienceState.docked) lenis?.start();
    };
  }, [lenisRef, stage]);

  // Focused from the start, so Enter works at once. The pulse already says
  // where to press, so the keyboard's outline waits until a key has been used.
  // A browser that does not know the option shows it straight away.
  useEffect(() => {
    // Newer than TypeScript's own list of options.
    const options: FocusOptions & { focusVisible: boolean } = {
      focusVisible: false,
      preventScroll: true,
    };
    button.current?.focus(options);
  }, []);

  // Follow the projected button. A rAF writing `transform` straight to the
  // element, the TitleBeats/ScrollHint pattern — the anchor changes every
  // frame the camera moves, and re-rendering to place a button would be
  // sixty renders a second for one CSS property.
  useEffect(() => {
    if (stage === "done") return;
    let raf = 0;
    const tick = () => {
      const node = button.current;
      if (node) {
        const anchor = experienceState.powerAnchor;
        node.style.transform = `translate(${anchor.x * window.innerWidth}px, ${
          anchor.y * window.innerHeight
        }px) translate(-50%, -50%)`;
        // Scroll is parked, so the button cannot leave the frame before it
        // is pressed; this is a guard, not a behaviour.
        node.style.opacity = anchor.onScreen ? "1" : "0";
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [stage]);

  // Tell the figure the machine is off: hands on the keys, no taps, no
  // behaviours, until the desktop settles (2.3). Also what stops a mouse
  // reach firing a second before the click and stealing the arm the press
  // needs. Reset on unmount, so a `?scene=` harness is never held.
  useEffect(() => {
    armPowerPress();
    return resetPowerPress;
  }, []);

  /** Where chapter 0 comes to rest, in page pixels — the monitor medium the
   *  boot pan is heading for (ADR-014 §2). Read from the runway geometry
   *  `Choreography` publishes (the DockSwap pattern) rather than re-derived,
   *  so the two can never disagree about the mapping. */
  const chapterZeroPx = () => {
    const { runwayStart, runwaySpan } = experienceState;
    return runwaySpan > 0 ? runwayStart + REST_POINTS[0] * runwaySpan : -1;
  };

  // The boot starts on CONTACT, not on the click — the press machine calls
  // this the frame the fingertip lands. The controller stays here because
  // its lifetime is this component's: cancel on unmount, skip on skip.
  useEffect(() => {
    return attachPowerContact(() => {
      boot.current = startBoot();
      void boot.current.done.then(() => {
        notePowerPressBooted();
        setStage("done");
      });
      // …and the shot: hold on the lit LED, then pan onto the glass so the
      // POST is read. `force` because Lenis is stopped and must stay
      // stopped — this moves the page, the visitor still cannot.
      pan.current = window.setTimeout(() => {
        const px = chapterZeroPx();
        const lenis = lenisRef?.current;
        // No Lenis, or the runway has not published yet: skip the move
        // rather than jump-cut. The boot still plays; only the shot is
        // lost, which is the right way round.
        if (!lenis || px < 0) return;
        lenis.scrollTo(px, { duration: PAN_DURATION_S, force: true });
      }, PAN_HOLD_MS);
    });
  }, [lenisRef]);

  useEffect(() => {
    return () => {
      boot.current?.cancel();
      window.clearTimeout(watchdog.current);
      window.clearTimeout(pan.current);
    };
  }, []);


  const press = () => {
    if (stage !== "idle") return;
    window.localStorage.setItem(SEEN_KEY, "1");
    // Unlock FIRST, and synchronously: this is the only real user gesture
    // the page gets, and an await ahead of it makes the gesture stale and
    // the autoplay policy refuse the context. It has to happen here rather
    // than at contact for exactly that reason — the boot's own cues fire
    // ~0.55 s later, by which time the context is long since running.
    unlockAudio();
    setStage("booting");
    requestPowerPress();
    // Nothing else. The arm swings in; contact does the rest.
    watchdog.current = window.setTimeout(forcePowerContact, PRESS_WATCHDOG_MS);
  };

  // The Skip button and the keys live in `SkipIntro`, which outlasts this
  // component. What is only possible here is ending the press and the boot.
  useEffect(() => {
    if (stage === "done") return;
    return attachOpeningSkip(() => {
      window.localStorage.setItem(SEEN_KEY, "1");
      window.clearTimeout(watchdog.current);
      window.clearTimeout(pan.current);
      // Brings the arm home rather than freezing it mid-reach, and releases
      // the figure: a skip must not strand a hand over the tower.
      skipPowerPress();
      if (boot.current) boot.current.skip();
      else startBoot().skip();
      setStage("done");
    });
  }, [stage]);

  if (stage === "done") return null;

  const fading = stage === "booting";

  return (
    // **The root carries no transition of its own (ADR-014 §9).** It used
    // to, and one `transition-opacity` on a common ancestor cannot give two
    // children different durations — which is exactly what the title card
    // needs. Anything reading this element's computed opacity to decide
    // whether the entry is up is now wrong; read `stage` or the children.
    <div className="pointer-events-none fixed inset-0 z-40">
      {/* The title card. Top of frame because the button does NOT sit still:
          it tracks the projected 3D button, which after ADR-014 §1's
          recomposition lands mid-frame (NDC y -0.085 landscape, -0.052
          portrait — i.e. 53-54 % down). Top is the one band no framing puts
          it in. `aria-hidden`, following `TitleBeats`' precedent and
          ADR-012 §9: the canvas is cinematic, the content surface is the
          DOM floor. */}
      <div
        aria-hidden="true"
        className="absolute inset-x-0 top-[10vh] px-6 text-center text-balance"
        style={{
          opacity: fading ? 0 : 1,
          transitionProperty: "opacity",
          // Linear, not an ease: this is a film dissolve, and an ease-out
          // would spend most of the budget near-invisible.
          transitionTimingFunction: "linear",
          transitionDuration: `${TITLE_FADE_MS}ms`,
          transitionDelay: fading ? `${TITLE_HOLD_MS}ms` : "0ms",
        }}
      >
        <p className="font-w98-mono text-3xl text-ink [text-shadow:0_1px_3px_rgba(0,0,0,0.9)] md:text-5xl">
          {SITE.name}
        </p>
        {/* The `text-[11px]` step-down that used to live here is gone with
            the face (slice 2). It existed because Geist Mono advances
            0.60 em: 39 characters at `tracking-widest` came to 328 px
            against the 312 px a 360 px viewport leaves after `px-6`.
            VT323 advances **0.40 em**, measured off the shipped TTF, so the
            same line is 273 px at 14 px — the overflow the hack solved
            cannot occur. 14 px is also the size that *reads* like the old
            11 px: VT323's cap-height is 0.56 em against Geist Mono's ~0.70,
            and this line is uppercase, so cap-height is the ratio that
            matters, not x-height. `text-balance` stays as the net. */}
        <p className="mt-2 font-w98-mono text-sm tracking-widest text-ink uppercase [text-shadow:0_1px_3px_rgba(0,0,0,0.9)] sm:text-lg">
          {SITE.role}
        </p>
      </div>

      {/* The controls keep the overlay's original 700 ms fade. */}
      <div
        // 700 ms in all, the first 250 with the button down and green.
        className={`absolute inset-0 transition-opacity delay-250 duration-450 ${
          fading ? "opacity-0" : "opacity-100"
        }`}
      >
      <button
        ref={button}
        type="button"
        onClick={press}
        aria-label="Press power"
        disabled={fading}
        // `left-0 top-0` + a transform is what lets the rAF place it
        // without touching layout.
        data-on={fading ? "" : undefined}
        className="power-button pointer-events-auto absolute top-0 left-0 h-20 w-20 rounded-full"
      >
        <span aria-hidden="true" className="power-button__spill" />
        <span aria-hidden="true" className="power-button__rim" />
        <span aria-hidden="true" className="power-button__well" />
        <span aria-hidden="true" className="power-button__dome">
          <svg viewBox="0 0 24 24" width="24" height="24">
            <path
              d="M12 3.5v8M7.2 6.6a7.6 7.6 0 1 0 9.6 0"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.6"
              strokeLinecap="round"
            />
          </svg>
        </span>
      </button>

      {/* The links stay parked at the bottom of the frame. The invitation
          and the skip copy that used to sit above them are gone (ADR-016 §7):
          the figure says the first, and `SkipIntro` is the second. */}
      <div className="absolute inset-x-0 bottom-[12vh] flex flex-col items-center gap-5 px-6">
        {/* Item 3: the way out for a recruiter who is not going to ride a
            six-chapter camera move to find the PDF. After the controls in
            the DOM, so tab order stays power button → résumé and `autoFocus`
            still lands on the button.

            `pointer-events-auto` because the overlay root is
            `pointer-events-none`. */}
        {/* Slice 10 adds the essay beside it, on ONE row rather than a
            fifth stacked line. Measured against the same 360 px budget the
            note above uses: "Resume" 38 px + separator + "How I built this"
            ~128 px is well inside the 312 px `px-6` leaves. */}
        <div className="flex items-center gap-3">
          <a
            href={RESUME_LINK.href}
            download
            className="pointer-events-auto font-w98-mono text-base text-ink underline underline-offset-4 [text-shadow:0_1px_3px_rgba(0,0,0,0.9)] hover:text-ink-muted focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent-bright"
          >
            {RESUME_LINK.label}
          </a>
          <span
            aria-hidden="true"
            className="font-w98-mono text-base text-ink-subtle [text-shadow:0_1px_3px_rgba(0,0,0,0.9)]"
          >
            ·
          </span>
          <a
            href={HOW_I_BUILT_LINK.href}
            className="pointer-events-auto font-w98-mono text-base text-ink underline underline-offset-4 [text-shadow:0_1px_3px_rgba(0,0,0,0.9)] hover:text-ink-muted focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent-bright"
          >
            {HOW_I_BUILT_LINK.label}
          </a>
        </div>
      </div>
      </div>
    </div>
  );
}
