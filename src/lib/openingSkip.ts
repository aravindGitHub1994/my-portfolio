// How the Skip button ends an opening it cannot see (ADR-016 §7). `PowerOn`
// owns the boot and the press, `SkipIntro` owns the button and the keys, and
// the button outlives the opening. Same shape as `attachPowerArm`.

let opening: (() => void) | null = null;

/** `PowerOn` mounts: this is how to end the press and the boot at once. */
export function attachOpeningSkip(fn: () => void): () => void {
  opening = fn;
  return () => {
    if (opening === fn) opening = null;
  };
}

/** Is the opening still running, from the first frame to the desktop? */
export function openingActive(): boolean {
  return opening !== null;
}

/** End the opening. Does nothing once it is over. */
export function skipOpening(): void {
  opening?.();
}
