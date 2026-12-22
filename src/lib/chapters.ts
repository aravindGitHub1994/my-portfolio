// Chapter, stop and scroll data for the Workstation journey (ADR-012 §5 as
// amended by ADR-016 §2) — data, not JSX. The runway div is sized from
// RUNWAY_LENGTH_VH, the choreography settles on STOPS, and the camera path
// composes one frame per stop.
//
// A CHAPTER is a stretch of scroll. A STOP is a composed frame where the page
// may rest, with at most one line of dialogue. A chapter may hold several.

export interface Chapter {
  slug: string;
  title: string;
  /** Scroll span in viewport-heights: the sum of its stops' approaches. */
  lengthVh: number;
}

export type StopId =
  | "opening"
  | "monitor"
  | "reveal-1"
  | "reveal-2"
  | "reveal-3"
  | "keyboard"
  | "mug"
  | "cat"
  | "shoulder"
  | "dock"
  | "sign-off";

interface StopDef {
  id: StopId;
  /** Index into CHAPTERS. */
  chapter: number;
  /** Scroll distance from the previous stop, in viewport-heights. Long
   *  camera moves get more of it, so the ride keeps an even pace. */
  approachVh: number;
}

const CHAPTER_NAMES = [
  { slug: "power-on", title: "Power On" },
  { slug: "the-reveal", title: "The Reveal" },
  { slug: "the-details", title: "The Details" },
  { slug: "over-the-shoulder", title: "Over the Shoulder" },
  { slug: "the-dock", title: "The Dock" },
  { slug: "sign-off", title: "Sign-off" },
];

// The boot never scrubs: `PowerOn` stops Lenis for its whole duration and
// drives the page to "monitor" itself, so the first span is only ever
// scrubbed after the boot. That keeps ADR-012 §5's "scrubbing a boot
// backwards feels wrong" true.
const STOP_DEFS: StopDef[] = [
  { id: "opening", chapter: 0, approachVh: 0 },
  { id: "monitor", chapter: 0, approachVh: 90 },
  { id: "reveal-1", chapter: 1, approachVh: 110 },
  { id: "reveal-2", chapter: 1, approachVh: 60 },
  { id: "reveal-3", chapter: 1, approachVh: 60 },
  { id: "keyboard", chapter: 2, approachVh: 70 },
  { id: "mug", chapter: 2, approachVh: 70 },
  { id: "cat", chapter: 2, approachVh: 120 },
  { id: "shoulder", chapter: 3, approachVh: 90 },
  { id: "dock", chapter: 4, approachVh: 110 },
  { id: "sign-off", chapter: 5, approachVh: 140 },
];

export const CHAPTERS: Chapter[] = CHAPTER_NAMES.map((name, index) => ({
  ...name,
  lengthVh: STOP_DEFS.reduce(
    (sum, stop) => (stop.chapter === index ? sum + stop.approachVh : sum),
    0,
  ),
}));

/** Total runway length in vh. The sticky viewport is not scrolled past, so
 *  the scrollable span is one viewport shorter — see `vhToProgress`. */
export const RUNWAY_LENGTH_VH = STOP_DEFS.reduce(
  (sum, stop) => sum + stop.approachVh,
  0,
);

export interface Stop {
  id: StopId;
  chapter: number;
  /** Normalized [0..1] scrub progress. */
  p: number;
}

/** Every frame the page may rest on, in scroll order. */
export const STOPS: Stop[] = (() => {
  let acc = 0;
  return STOP_DEFS.map(({ id, chapter, approachVh }) => {
    acc += approachVh;
    return { id, chapter, p: acc / RUNWAY_LENGTH_VH };
  });
})();

/** Progress of a named stop. For module constants, not for frame loops. */
export function stopProgress(id: StopId): number {
  const stop = STOPS.find((s) => s.id === id);
  if (!stop) throw new Error(`[chapters] unknown stop ${id}`);
  return stop.p;
}

/** Progress where each chapter ends: its final stop. */
export const REST_POINTS: number[] = CHAPTERS.map((_, index) =>
  Math.max(...STOPS.filter((s) => s.chapter === index).map((s) => s.p)),
);

/**
 * Index into CHAPTERS/REST_POINTS of the dock chapter. Named because three
 * modules measure against that one rest point — the camera path keyframes
 * the square-on pose there, CrtScreen flattens the glass toward it, and
 * DockSwap latches on it — and a bare `4` in three files is a rename away
 * from silently disagreeing.
 */
export const DOCK_REST_INDEX = 4;

/**
 * A scroll distance in viewport-heights, as progress.
 *
 * Bands around a rest point are felt in pixels, so they are written in vh and
 * converted here. Typed as fractions of the runway they changed size every
 * time a chapter was added (ADR-013 §2 and ADR-016 both hit that).
 */
export function vhToProgress(vh: number): number {
  return vh / (RUNWAY_LENGTH_VH - 100);
}

/** Index of the chapter whose scrub span contains `progress` (0..1). */
export function chapterAtProgress(progress: number): number {
  for (let i = 0; i < REST_POINTS.length; i++) {
    if (progress <= REST_POINTS[i]) return i;
  }
  return CHAPTERS.length - 1;
}
