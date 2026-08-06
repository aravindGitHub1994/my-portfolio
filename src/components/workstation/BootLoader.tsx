"use client";

import { useEffect, useRef } from "react";
import { loadProgress, dismissLoad } from "@/lib/loadProgress";
import { SITE } from "@/lib/nav";

/**
 * The loading screen (ADR-015). A near-black field carrying the owner's name,
 * one line of copy, and a segmented progress bar, covering the static floor
 * from the first paint until the scene draws its first frame.
 *
 * Why it lives here and not inside the experience: it has to be in the
 * PRERENDERED HTML to do its job at all. `WorkstationRoot` renders it outside
 * the `ssr:false` dynamic import, so it ships in `out/index.html` above
 * `[data-floor]` — the flash it replaces happens precisely in the window
 * before that chunk exists.
 *
 * ## Visibility is opt-in, not opt-out
 *
 * The panel is `display: none` in the stylesheet. It becomes visible only
 * when the synchronous script in `layout.tsx` puts `data-loader` on <html>,
 * which it does before the parser has even reached this markup.
 *
 * The plan specified a `<noscript><style>` rule for the JS-disabled case.
 * Opt-in covers that and more, from one mechanism instead of two: JS
 * disabled, JS enabled but the inline script threw, and a bundle that never
 * arrives all leave the attribute unset, and an unset attribute is a hidden
 * panel over a working floor. An opt-OUT default fails open — a stuck black
 * rectangle over the whole site — which is far worse than the cosmetic flash
 * this exists to fix.
 *
 * ## Nothing here renders from React state
 *
 * The bar is eased in a rAF loop that writes `style.width` on a ref, matching
 * the house rule that frame loops read mutable module state and never React
 * state. React renders this markup exactly once, at build time, and never
 * touches it again — teardown is `data-loader` coming back off <html>, which
 * returns the panel to `display: none`. The element is deliberately NOT
 * removed from the DOM: it is React's node, and tearing it out from under
 * React is how an unmount turns into a removeChild error.
 */

/** A deliberate beat. Below this a fast machine gets a flicker, which reads
 *  as a glitch rather than as the machine starting up. */
const MIN_VISIBLE_MS = 700;

/** Backstop for a milestone that never arrives — a chunk that 404s, a build
 *  that changed shape, a device that stalls. The floor is always usable, so
 *  the worst case must be "the visitor gets the floor", never "the visitor
 *  gets a black rectangle". */
const HARD_TIMEOUT_MS = 8000;

/** Kept in sync with --boot-fade-ms in globals.css. */
const FADE_MS = 420;

/** Once complete, leave even if the eased bar has not quite landed. */
const SETTLE_CAP_MS = 900;

/** Exponential approach rate, per second. Chosen so the 0.75 → 1.00 step
 *  reads as travel (~300 ms) rather than a jump, without ever snapping. */
const EASE_K = 7;

export function BootLoader() {
  const panel = useRef<HTMLDivElement>(null);
  const fill = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = document.documentElement;
    // The inline script decided this already, before first paint. If it did
    // not opt us in, there is nothing to run down — no timers, no rAF, no
    // loop for a panel nobody can see.
    if (!root.hasAttribute("data-loader")) return;

    const bar = fill.current;
    const startedAt = performance.now();
    let raf = 0;
    let last = startedAt;
    let shown = 0;
    let completeAt = 0;
    let fadeTimer = 0;

    const timeout = window.setTimeout(dismissLoad, HARD_TIMEOUT_MS);

    const leave = () => {
      if (bar) bar.style.width = "100%";
      panel.current?.classList.add("is-leaving");
      fadeTimer = window.setTimeout(
        () => root.removeAttribute("data-loader"),
        FADE_MS,
      );
    };

    const tick = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.1);
      last = now;

      if (loadProgress.complete && completeAt === 0) completeAt = now;

      // Frame-rate independent approach — a 144 Hz display must not race a
      // 60 Hz one to the end of the bar.
      shown += (loadProgress.target - shown) * (1 - Math.exp(-EASE_K * dt));
      if (bar) bar.style.width = `${(shown * 100).toFixed(2)}%`;

      const settled = shown > 0.995 || now - completeAt > SETTLE_CAP_MS;
      if (
        loadProgress.complete &&
        settled &&
        now - startedAt >= MIN_VISIBLE_MS
      ) {
        leave();
        return;
      }
      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(timeout);
      clearTimeout(fadeTimer);
    };
  }, []);

  return (
    // aria-hidden with nothing focusable inside: this is decoration over
    // content that already exists in the DOM (ADR-012 §9). A screen reader
    // reads the floor beneath it, which is the real page.
    <div className="boot-loader" aria-hidden="true" ref={panel}>
      <div className="boot-loader__inner">
        <p className="boot-loader__name">{SITE.name}</p>
        <p className="boot-loader__copy">Starting the workstation…</p>
        <div className="boot-loader__bar">
          <div className="boot-loader__fill" ref={fill} />
        </div>
      </div>
    </div>
  );
}
