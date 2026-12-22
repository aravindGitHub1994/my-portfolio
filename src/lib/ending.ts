// The ending (ADR-016 §5): what Shut Down plays. Pure, like `powerPress.ts`: no
// DOM, no three.js, no timer of its own. `Ending.tsx` ticks it; the camera, the
// lights and the contact card read it.
//
// It runs on a clock and not on scroll, for the reason the boot does: a man
// walking out backwards because somebody scrolled up would be absurd.

export type EndingPhase =
  | "idle"
  /** The desktop says goodnight, then the tube goes black. */
  | "screenDies"
  /** Back to the opening wide, which the camera holds from here on. */
  | "cameraReturns"
  | "stands"
  | "walks"
  | "lampOff"
  | "catOne"
  | "catTwo"
  /** Nobody. Moonlight. */
  | "empty"
  /** The contact card, until Power on. */
  | "card";

const ORDER: EndingPhase[] = [
  "idle",
  "screenDies",
  "cameraReturns",
  "stands",
  "walks",
  "lampOff",
  "catOne",
  "catTwo",
  "empty",
  "card",
];

/** Seconds per beat; `character/walk.ts` performs `stands` to `lampOff` to these
 *  lengths, and `builders/catLeave.ts` the two after it. Zero would pass
 *  straight through. `card` lasts until the visitor acts. */
const LENGTH: Record<EndingPhase, number> = {
  idle: Infinity,
  screenDies: 1.7,
  cameraReturns: 3.4,
  stands: 6.4,
  walks: 4.5,
  // He goes out through it in the dark.
  lampOff: 4.2,
  // Both cats are already on the move by now; this is only what is left of it.
  // It ends with Ivy out of SIGHT; she covers the last of the hall in `empty`.
  catOne: 0.4,
  catTwo: 1,
  // A breath of the empty room, then the card. It was a second longer; the owner
  // asked for the card sooner (2026-12-23).
  empty: 0.4,
  card: Infinity,
};

/** Into `screenDies`: when the farewell text gives way to a dead screen. */
export const SCREEN_OFF_AT_S = 1.05;

/** Where the visitor was when they shut down, which decides the camera's way
 *  back: from the glass it has to go round him. */
export type EndingOrigin = "dock" | "wide";

export const endingState = {
  phase: "idle" as EndingPhase,
  /** Seconds into the phase. */
  t: 0,
  origin: "wide" as EndingOrigin,
  /** Set by the figure while a hand is still busy: he puts the mug down before
   *  he gets up, so the camera waits on the wide until he has. */
  handsBusy: false,
};
/** …but not for ever. Longer than any sip. */
const WAIT_MAX_S = 9;

const listeners = new Set<() => void>();

/** Called on phase changes only, never per frame. */
export function subscribeEnding(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export const getEndingPhase = (): EndingPhase => endingState.phase;

function enter(phase: EndingPhase): void {
  endingState.phase = phase;
  endingState.t = 0;
  for (const listener of listeners) listener();
}

export function endingActive(): boolean {
  return endingState.phase !== "idle";
}

/** 0 before a phase, 1 after it, and the way through it in between. Readers
 *  ask this instead of keeping state, so a skip lands them all at the end. */
export function endingProgress(phase: EndingPhase): number {
  const at = ORDER.indexOf(endingState.phase);
  const wanted = ORDER.indexOf(phase);
  if (at < wanted) return 0;
  if (at > wanted) return 1;
  const length = LENGTH[phase];
  return length > 0 && Number.isFinite(length)
    ? Math.min(endingState.t / length, 1)
    : 1;
}

/** Seconds of a phase that have been played: 0 before it, all of it after. */
export function endingSeconds(phase: EndingPhase): number {
  const length = LENGTH[phase];
  return Number.isFinite(length) ? endingProgress(phase) * length : 0;
}

/** Into `walks`: the first cat stirs as he is about to reach the lamp. They
 *  have seen him going. Waiting until he was out made the scene drag (the
 *  owner's note, 2026-12-23). */
const CATS_STIR_AT_S = 2.9;

/** Seconds since the first cat stirred, across the beats that spans. */
export function catsLeavingSeconds(): number {
  // On the card everybody is long gone, however it was reached.
  if (endingState.phase === "card") return Infinity;
  return Math.max(
    endingSeconds("walks") -
      CATS_STIR_AT_S +
      endingSeconds("lampOff") +
      endingSeconds("catOne") +
      endingSeconds("catTwo") +
      endingSeconds("empty"),
    0,
  );
}

export function tickEnding(delta: number): void {
  if (endingState.phase === "idle" || endingState.phase === "card") return;
  endingState.t += delta;
  if (
    endingState.phase === "cameraReturns" &&
    endingState.handsBusy &&
    endingState.t < LENGTH.cameraReturns + WAIT_MAX_S
  )
    return;
  while (endingState.t >= LENGTH[endingState.phase]) {
    // A wait on the mug is not owed back to the next beat.
    const over = Math.min(endingState.t - LENGTH[endingState.phase], 0.05);
    enter(ORDER[ORDER.indexOf(endingState.phase) + 1]);
    endingState.t = over;
  }
}

/** Straight to the contact card. Safe at any beat, and does nothing outside. */
export function skipEnding(): void {
  if (endingState.phase !== "idle" && endingState.phase !== "card")
    enter("card");
}

/** The film is about to start again. */
export function resetEnding(): void {
  if (endingState.phase !== "idle") enter("idle");
}

// --- Who can play it ---------------------------------------------------------

let host: ((origin: EndingOrigin) => void) | null = null;

/** The journey mounts: Shut Down plays the ending from now on. */
export function attachEnding(start: (origin: EndingOrigin) => void): () => void {
  host = start;
  return () => {
    if (host === start) host = null;
  };
}

/**
 * Shut Down was chosen. False when there is no room to leave, on the static
 * floor and in the `?scene=shell` harness: the caller then shows the plain
 * shutdown screen, as it always did.
 */
export function requestEnding(origin: EndingOrigin): boolean {
  if (!host) return false;
  if (endingState.phase === "idle") {
    endingState.origin = origin;
    host(origin);
    enter("screenDies");
  }
  return true;
}
