"use client";

// Post stack (plan-0009 §2.2): bloom thresholded so only the screen and
// its hotspots glow, plus vignette. ACES tone mapping comes from R3F's
// default renderer toneMapping (ACESFilmic) — no extra pass needed.
//
// bloomRich cannot be a per-frame read the way dust/shafts are: `mipmapBlur`
// selects which passes the composer builds, so it is fixed at construction.
// §7.2's ladder therefore drives it by *remount* — the fidelity version
// subscription re-renders this component, and keying the composer on the
// flag makes the effect chain rebuild rather than quietly keeping the
// expensive one it already has.

import { useSyncExternalStore } from "react";
import {
  Bloom,
  EffectComposer,
  FXAA,
  Vignette,
} from "@react-three/postprocessing";
import type { FXAAEffect } from "postprocessing";
import { effectsState } from "./sheddable";
import { getFidelityVersion, subscribeFidelity } from "../fidelity";

// Edges are smoothed by FXAA, not by the composer's multisampling, whose default
// of 8 samples was the dearest thing in the frame: 25 ms against 18 at
// 1920x1200 on integrated graphics, for the same picture. FXAA looks for
// contrast, and its stock thresholds are for daylight; in this room they find
// almost no edges at all.
const tuneForDark = (effect: FXAAEffect | null) => {
  if (!effect) return;
  effect.minEdgeThreshold = 0.001;
  effect.maxEdgeThreshold = 0.06;
  effect.subpixelQuality = 0.6;
};

export function Postprocessing() {
  // Server snapshot is the un-shed value: the ladder only ever runs on the
  // client, and this whole tree is behind an ssr:false import anyway.
  useSyncExternalStore(subscribeFidelity, getFidelityVersion, () => 0);
  const rich = effectsState.bloomRich;
  return (
    <EffectComposer key={rich ? "rich" : "lean"} multisampling={0}>
      <Bloom
        luminanceThreshold={0.68}
        luminanceSmoothing={0.18}
        intensity={rich ? 0.85 : 0.4}
        mipmapBlur={rich}
      />
      <Vignette eskil={false} offset={0.24} darkness={0.72} />
      <FXAA ref={tuneForDark} />
    </EffectComposer>
  );
}
