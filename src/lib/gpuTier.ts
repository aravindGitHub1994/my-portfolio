// Fidelity tier selection (ADR-012 §8, carrying ADR-009 §3's high-by-default
// principle forward from the retired Lens). The old device-class heuristic
// (mobile GPU, coarse pointer, low deviceMemory, integrated Intel) guessed
// wrong on real hardware, including the owner's. Only *correctness* gates
// stay pre-emptive; *performance* is handled at runtime by an FPS watchdog
// (slice 7.2 rewires it for the Workstation) that asks before downgrading:
//   high   — full effect stack (the default)
//   low    — reduced garnish, capped DPR; also the pre-emptive floor for
//            software rasterizers (SwiftShader/llvmpipe), which render
//            correctly but never fast
//   static — no motion: the 2D floor (prefers-reduced-motion)
//   none   — WebGL unavailable; no canvas at all (floor again)
//
// Deliberately dependency-free: detect-gpu et al. fetch benchmark data from a
// CDN at runtime, which the CSP (connect-src 'self') forbids. Calibration
// knob: append ?tier=high|low|static to the URL — an explicit override also
// marks the choice non-auto, which disables the watchdog.

export type FidelityTier = "high" | "low" | "static" | "none";

/** `?view=3d`: the visitor pressed "View in 3D" (ADR-017 §1). It skips only
 *  the reduced-motion check. Unlike `?tier=high` it does not claim to know what
 *  the device can do, so the watchdog keeps running. In the URL rather than in
 *  storage: nothing about the floor is remembered between visits. */
const VIEW_PARAM = "view";
const VIEW_3D = "3d";

const reducedMotion = () =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Reload into the scene from the static floor. A reload rather than a remount,
 *  so the shed ladder, the desktop and the film all start clean and the loading
 *  screen covers the build. */
export function enter3D(): void {
  const url = new URL(window.location.href);
  url.searchParams.delete("tier");
  if (reducedMotion()) url.searchParams.set(VIEW_PARAM, VIEW_3D);
  url.hash = "";
  window.history.replaceState(null, "", url);
  // The browser restores the scroll position on a reload, which would open
  // the film part of the way through.
  window.scrollTo(0, 0);
  window.location.reload();
}

export type TierDetection = {
  tier: FidelityTier;
  /** False when ?tier= forced the choice — the FPS watchdog runs only on
   *  auto-selected tiers. */
  auto: boolean;
  /** Whether the scene could be drawn here at all. The floor offers "View in
   *  3D" only when it could. */
  webgl: boolean;
};

/** The renderer's name, or null without WebGL. */
function probeWebGL(): string | null {
  const probe = document.createElement("canvas");
  const gl =
    probe.getContext("webgl2") ??
    (probe.getContext("webgl") as WebGLRenderingContext | null);
  if (!gl) return null;
  const info = gl.getExtension("WEBGL_debug_renderer_info");
  const renderer = String(
    gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER),
  );
  gl.getExtension("WEBGL_lose_context")?.loseContext();
  return renderer;
}

/** Client-only — call from an effect or a client-only (ssr:false) component. */
export function detectTier(): TierDetection {
  if (typeof window === "undefined") {
    return { tier: "none", auto: true, webgl: false };
  }

  const params = new URLSearchParams(window.location.search);
  const renderer = probeWebGL();
  const webgl = renderer !== null;

  const override = params.get("tier");
  if (override === "high" || override === "low" || override === "static") {
    return { tier: override, auto: false, webgl };
  }

  if (params.get(VIEW_PARAM) !== VIEW_3D && reducedMotion()) {
    return { tier: "static", auto: true, webgl };
  }

  if (renderer === null) return { tier: "none", auto: true, webgl };

  // The one pre-emptive performance floor: a software rasterizer will draw
  // the high tier correctly but never fast — don't make the watchdog spend
  // two janky seconds discovering that.
  if (/swiftshader|llvmpipe|software/i.test(renderer)) {
    return { tier: "low", auto: true, webgl };
  }

  return { tier: "high", auto: true, webgl };
}
