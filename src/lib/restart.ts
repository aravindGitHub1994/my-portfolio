// Power on, from the contact card: start the film again (ADR-016 §5). The card
// has the button and `Ending` knows how; this is the wire between them.

let restart: (() => void) | null = null;

export function attachRestart(fn: () => void): () => void {
  restart = fn;
  return () => {
    if (restart === fn) restart = null;
  };
}

export function restartFilm(): void {
  restart?.();
}
