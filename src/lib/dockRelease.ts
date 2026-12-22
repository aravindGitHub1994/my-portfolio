// Lets the ending open the dock it cannot reach (ADR-016 §5). `DockSwap` owns
// everything about being docked, so it supplies the way out; same shape as
// `attachPowerArm`.

let release: (() => void) | null = null;

export function attachDockRelease(fn: () => void): () => void {
  release = fn;
  return () => {
    if (release === fn) release = null;
  };
}

/** Undock now. Does nothing when not docked. */
export function releaseDock(): void {
  release?.();
}
