// Boot-loader progress (ADR-015).
//
// Pure by contract, like experienceState — no DOM, no three.js, no timers.
// This module records only WHICH milestones have been reached, and therefore
// what the bar's *target* is. The easing toward that target, the
// minimum-visible beat, the hard timeout and every DOM escape hatch live in
// BootLoader.tsx, which is allowed to touch the document.
//
// ADR-015 rejected a timed bar of fixed duration because it is a lie that
// parks at 100 % while a slow device is still working. So every number below
// is earned by something that actually happened:
//
//   chunk   0.35  WorkstationExperience mounted — the client chunk arrived
//   room    0.55  RoomScene finished its useMemo build
//   figure  0.75  Figure finished its useMemo build
//   frame   1.00  first useFrame tick after onCreated
//
// The plan's table names three milestones and puts "scene" at 0.75. Scene is
// two independent builds that can finish in either order, so it is split into
// two marks here: crediting both halves to one 0.75 mark would either jump
// the bar on whichever landed first, or stall it on whichever landed second.
// Splitting keeps the 0.35/0.75/1.00 shape the plan specifies while staying
// honest about what has actually been built.
//
// The plan also specified a subscribe/notify pair, mirroring win98State.
// There is deliberately none: the only consumer is a rAF loop, which reads
// this module every frame — the same "frame loops read mutable module state"
// rule the rest of the experience follows. A notify path with no subscriber
// reads as load-bearing and is not.

export type LoadMark = "chunk" | "room" | "figure" | "frame";

const WEIGHTS: Record<LoadMark, number> = {
  chunk: 0.35,
  room: 0.55,
  figure: 0.75,
  frame: 1,
};

export const loadProgress = {
  /** Bar target 0..1 — the highest weight reached so far. Monotonic. */
  target: 0,
  /** True once the scene has drawn, or once we know it is not coming. */
  complete: false,
  reached: {
    chunk: false,
    room: false,
    figure: false,
    frame: false,
  } as Record<LoadMark, boolean>,
};

/**
 * Record a milestone. Idempotent and monotonic — React 19 StrictMode
 * double-invokes effects in development, and a bar that walked backwards on
 * the second pass would be a dev-only mystery with no production symptom.
 */
export function markLoad(mark: LoadMark): void {
  if (loadProgress.reached[mark]) return;
  loadProgress.reached[mark] = true;
  if (WEIGHTS[mark] > loadProgress.target) loadProgress.target = WEIGHTS[mark];
  if (mark === "frame") loadProgress.complete = true;
}

/**
 * Give the screen back without waiting for the remaining milestones. Used by
 * every escape hatch that only becomes knowable after hydration: the tier
 * router declining to mount (static/none/failed), a `?scene=` harness, and
 * the hard timeout.
 *
 * The synchronous pre-paint checks — `?tier=static`, reduced motion, a
 * remembered floor choice — do NOT come through here. They run in the inline
 * script in layout.tsx, before this module has even been fetched, because a
 * loader that appears and then vanishes is worse than the flash it replaces.
 */
export function dismissLoad(): void {
  loadProgress.complete = true;
  loadProgress.target = 1;
}
