"use client";

// Tier-2/3 texture audio (plan-0009 §6.2). One frame reader for every
// continuous or motion-coupled sound, mounted inside the journey Canvas.
//
// Everything here rides an existing rig's state rather than a clock of its
// own — the §6.2 acceptance is explicit that clack timing must come from
// the typing rig's events, and the same discipline applies to the rest:
// the drive chatter is paced by the boot sequencer (in `audio.ts`'s
// win98State observer), the hum tracks `screenLight`, the fan bed tracks
// `duskDeepen`, and the earbud leak is gated by real camera distance. A
// parallel timer would drift out of sync the moment a frame stalls.
//
// Cheap by construction: reads mutable singletons, allocates nothing per
// frame, and every audio write is epsilon-gated so a still frame costs
// nothing. With no AudioContext (no power press yet, or a harness scene)
// every call here is an early return inside `audio.ts`.

import { useFrame } from "@react-three/fiber";
import { useRef } from "react";
import {
  playClack,
  setBusShed,
  setDuskTone,
  setEarbudLeak,
  setHumBrightness,
  tickEarbudMusic,
} from "@/lib/audio";
import { stopProgress } from "@/lib/chapters";
import { experienceState } from "@/lib/experienceState";
import { typingState } from "./character/typing";
import { screenLight } from "./scene/screenLight";
import { effectsState } from "./scene/sheddable";
import { HEAD_FOCUS } from "./choreography/cameraPath";

/**
 * Leak falloff, in world units from the head. Measured against the reveal's
 * three stops, which sit 1.0, 0.85 and 0.74 from it: about 0.62 to 0.79 of
 * full level, present but plainly a leak, and rising as the camera pushes in.
 */
const LEAK_FAR = 2.0;
const LEAK_NEAR = 0.4;
/**
 * The leak belongs to the reveal, the one beat where the earbud is in shot.
 * Distance alone cannot say so: the monitor stop and the keyboard stop are
 * both closer to the head than the reveal is. So it fades in on the way to
 * the first reveal stop and out on the way to the keyboard.
 */
const LEAK_IN = [stopProgress("monitor"), stopProgress("reveal-1")] as const;
const LEAK_OUT = [stopProgress("reveal-3"), stopProgress("keyboard")] as const;
const ramp = (p: number, [a, b]: readonly [number, number]) =>
  Math.min(Math.max((p - a) / (b - a), 0), 1);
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

export function AudioTextures() {
  const seenTaps = useRef(typingState.taps);
  const lastClackAt = useRef(-1);
  const lastLum = useRef(-1);
  const lastDusk = useRef(-1);
  const lastLeak = useRef(-1);
  const shedTexture = useRef(!effectsState.audioTexture);
  const shedMusic = useRef(!effectsState.audioMusic);

  useFrame(({ camera, clock }) => {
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

    // --- Earbud leak: audible only through the reveal, by distance to
    //     HEAD_FOCUS — the point the reveal is framed on — so the sound and
    //     the shot resolve the head to the same place by construction.
    const p = experienceState.scrollProgress;
    let leak = ramp(p, LEAK_IN) * (1 - ramp(p, LEAK_OUT));
    if (leak > 0) {
      const d = camera.position.distanceTo(HEAD_FOCUS);
      leak *= Math.min(
        Math.max((LEAK_FAR - d) / (LEAK_FAR - LEAK_NEAR), 0),
        1,
      );
    }
    if (Math.abs(leak - lastLeak.current) > EPS) {
      setEarbudLeak(leak);
      lastLeak.current = leak;
    }
    tickEarbudMusic(leak > 0);

    // --- Mirror 7.2's shed flags onto the garnish buses. Edge-triggered:
    //     setBusShed ramps, so writing it every frame would never settle.
    const wantTexture = !effectsState.audioTexture;
    if (wantTexture !== shedTexture.current) {
      setBusShed("texture", wantTexture);
      shedTexture.current = wantTexture;
    }
    const wantMusic = !effectsState.audioMusic;
    if (wantMusic !== shedMusic.current) {
      setBusShed("music", wantMusic);
      shedMusic.current = wantMusic;
    }
  });

  return null;
}
