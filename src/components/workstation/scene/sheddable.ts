// Sheddable-effect registry (plan-0009 §2.2): garnish the 7.2 watchdog
// can drop, cheapest-first, before ever touching core fidelity. Mutable
// singleton (lensState pattern) — atmosphere/lighting loops read the
// flags per frame; 7.2 will flip them in SHED_ORDER.

export const effectsState = {
  shafts: true,
  /** Screen-light flicker cast into the room (off = smoothed intensity). */
  castFlicker: true,
  /** Full-richness bloom (off = cheaper, dimmer bloom). Mount-time read —
   *  7.2 remounts postprocessing when it sheds this tier. */
  bloomRich: true,
  /** Full-rate idle animation (off = the figure's breath/sway/blink driver
   *  runs at half rate). Last visual rung before the resolution knobs —
   *  a stiller figure is the first thing that reads as "the scene broke",
   *  so it sheds after every atmosphere tier. */
  idleDensity: true,
};

// Cheapest-first. **No sound is on it** (ADR-017 §5a): sound is mixed off the
// frame loop, so silence buys no frames, and the music used to go first, for the
// whole visit, seconds after it had started.
// Nor is the mug's steam, which is one draw of 56 points (§5a).
// `fidelity.ts` is the consumer — it walks this array and then continues
// past it to the two rungs that are not flags (DRS floor, static offer).
export const SHED_ORDER = [
  "shafts",
  "castFlicker",
  "bloomRich",
  "idleDensity",
] as const;

export type SheddableEffect = (typeof SHED_ORDER)[number];
