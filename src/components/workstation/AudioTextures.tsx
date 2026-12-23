"use client";

// Tier-2/3 texture audio (plan-0009 §6.2). One frame reader for every
// continuous or motion-coupled sound, mounted inside the journey Canvas.
//
// Everything here rides an existing rig's state rather than a clock of its
// own — the §6.2 acceptance is explicit that clack timing must come from
// the typing rig's events, and the same discipline applies to the rest:
// the drive chatter is paced by the boot sequencer (in `audio.ts`'s
// win98State observer), the hum tracks `screenLight`, the fan bed tracks
// `duskDeepen`, the footsteps count the walk's own footfalls, and the track is as near as the shot is. A
// parallel timer would drift out of sync the moment a frame stalls.
//
// Cheap by construction: reads mutable singletons, allocates nothing per
// frame, and every audio write is epsilon-gated so a still frame costs
// nothing. With no AudioContext (no power press yet, or a harness scene)
// every call here is an early return inside `audio.ts`.

import { useFrame } from "@react-three/fiber";
import { useRef } from "react";
import {
  playChair,
  playClack,
  playHisClick,
  playHisRelease,
  playDoor,
  playFootstep,
  setDuskTone,
  setHumBrightness,
  stopEndingSounds,
  setTrackLevel,
} from "@/lib/audio";
import { stopProgress, vhToProgress } from "@/lib/chapters";
import { endingSeconds, endingState } from "@/lib/ending";
import { experienceState } from "@/lib/experienceState";
import { typingState } from "./character/typing";
import {
  DOOR_SOUND_AT_S,
  FOOTFALLS_IN_ROOM,
  footfalls,
  PUSH_BACK_AT_S,
} from "./character/walk";
import { screenLight } from "./scene/screenLight";

/**
 * The track belongs first to the reveal, where his headphones are the subject: it comes up on the way to the first reveal stop, a little further as the
 * camera pushes in, and goes on the way to the keyboard. Read off the film
 * rather than the camera's distance, because the monitor and keyboard stops are
 * both nearer his head than the reveal is, and an upright screen's film stands
 * further back at the same moment.
 */
const TRACK_IN = [stopProgress("monitor"), stopProgress("reveal-1")] as const;
const TRACK_PUSH = [stopProgress("reveal-1"), stopProgress("reveal-3")] as const;
const TRACK_OUT = [stopProgress("reveal-3"), stopProgress("keyboard")] as const;
/** Level at the first reveal stop; the last one has all of it. */
const TRACK_FIRST = 0.8;
/**
 * …and once more past his other ear (the owner's request, 2026-12-23): from the
 * camera swinging round from the cats, up to where it passes closest to the
 * right cup, and gone by the time it reaches the desktop.
 */
const along = (a: number, b: number, share: number) => a + (b - a) * share;
const SHOULDER_P = stopProgress("shoulder");
const DOCK_P = stopProgress("dock");
const CLOSEST_P = along(SHOULDER_P, DOCK_P, 0.6);
const RETURN_IN = [
  along(stopProgress("cat"), SHOULDER_P, 0.45),
  SHOULDER_P,
] as const;
const RETURN_PUSH = [SHOULDER_P, CLOSEST_P] as const;
const RETURN_OUT = [CLOSEST_P, DOCK_P - vhToProgress(4)] as const;
const ramp = (p: number, [a, b]: readonly [number, number]) =>
  Math.min(Math.max((p - a) / (b - a), 0), 1);
const pass = (
  p: number,
  rise: readonly [number, number],
  push: readonly [number, number],
  fall: readonly [number, number],
) =>
  ramp(p, rise) *
  (TRACK_FIRST + (1 - TRACK_FIRST) * ramp(p, push)) *
  (1 - ramp(p, fall));
/**
 * Minimum spacing between clacks, in seconds.
 *
 * A backstop, not the rhythm. The rhythm is the rig's: session 23 slowed
 * the eight fingers to a ~0.97 s mean interval (~8 taps/s) and gave the
 * keyboard bursts and pauses, because thinning a continuous stream *here*
 * can only ever produce a continuous stream — and heavy thinning makes it a
 * metronome, since a gate this side of the taps voices them at exactly its
 * own period. Fix the typing, and the sound follows for free; that is the
 * whole point of §6.2's "clacks come from tap events".
 *
 * What it catches now is fingers landing together, which eight independent
 * fingers do often: simulated over two minutes it drops 42 % of taps, and
 * the stream that survives is ~5 clacks/s inside a burst, ~3.1/s across the
 * ride, 39 % of it silence — against ~11/s of unbroken typing before.
 *
 * It does NOT reintroduce a timer: no clack ever fires without a real tap
 * event, so the sound cannot drift from the motion — some taps just go
 * unvoiced, exactly as a real keyboard's quieter presses do. 0 restores
 * 1:1; to change the *pace*, change `KEYS_BURST`/`KEYS_PAUSE`/`tapGap` in
 * `character/typing.ts`.
 */
const MIN_CLACK_GAP_S = 0.09;
/** Don't rewrite an audio param for changes under this. */
const EPS = 0.01;
/** Each step down the hall, against the one before it. */
const HALL_FADE = 0.74;

export function AudioTextures() {
  const seenTaps = useRef(typingState.taps);
  const seenClicks = useRef(typingState.clicks);
  const seenReleases = useRef(typingState.releases);
  const lastClackAt = useRef(-1);
  const lastLum = useRef(-1);
  const lastDusk = useRef(-1);
  const seenFalls = useRef(0);
  const chairPushed = useRef(false);
  const doorOpened = useRef(false);
  const inEnding = useRef(false);

  useFrame(({ clock }) => {
    // --- Key clacks, driven by the typing rig's tap counter (not a timer):
    //     a clack is only ever emitted in response to an observed tap.
    const taps = typingState.taps;
    if (taps !== seenTaps.current) {
      const elapsed = clock.elapsedTime;
      if (elapsed - lastClackAt.current >= MIN_CLACK_GAP_S) {
        playClack();
        lastClackAt.current = elapsed;
      }
      seenTaps.current = taps;
    }

    // --- His mouse, the same way: heard when his finger moves.
    if (typingState.clicks !== seenClicks.current) {
      seenClicks.current = typingState.clicks;
      playHisClick();
    }
    if (typingState.releases !== seenReleases.current) {
      seenReleases.current = typingState.releases;
      playHisRelease();
    }

    // --- The walk out: the chair as he pushes off, a step when a foot lands, the door as he opens it.
    //     The card means it is over, or was skipped, and every clock reads as
    //     finished; none of that is played.
    const { phase } = endingState;
    if (phase === "idle" || phase === "card") {
      if (inEnding.current) stopEndingSounds();
      inEnding.current = false;
      seenFalls.current = 0;
      chairPushed.current = false;
      doorOpened.current = false;
    } else {
      inEnding.current = true;
      if (!chairPushed.current && endingSeconds("stands") >= PUSH_BACK_AT_S) {
        chairPushed.current = true;
        playChair();
      }
      const leaves = endingSeconds("lampOff");
      const falls = footfalls(endingSeconds("walks"), leaves);
      if (falls > seenFalls.current) {
        playFootstep(HALL_FADE ** Math.max(falls - FOOTFALLS_IN_ROOM, 0));
        seenFalls.current = falls;
      }
      if (!doorOpened.current && leaves >= DOOR_SOUND_AT_S) {
        doorOpened.current = true;
        playDoor();
      }
    }

    // --- Hum brightness tracks the screen's own luminance.
    const lum = screenLight.luminance;
    if (Math.abs(lum - lastLum.current) > EPS) {
      setHumBrightness(lum);
      lastLum.current = lum;
    }

    // --- Fan bed / room tone deepens with the dusk cue.
    const dusk = experienceState.duskDeepen;
    if (Math.abs(dusk - lastDusk.current) > EPS) {
      setDuskTone(dusk);
      lastDusk.current = dusk;
    }

    // --- What his headphones are playing. Every frame: it also starts and
    //     rests the player, and does nothing when nothing has changed.
    const p = experienceState.scrollProgress;
    setTrackLevel(
      phase === "idle"
        ? Math.max(
            pass(p, TRACK_IN, TRACK_PUSH, TRACK_OUT),
            pass(p, RETURN_IN, RETURN_PUSH, RETURN_OUT),
          )
        : 0,
    );
  });

  return null;
}
