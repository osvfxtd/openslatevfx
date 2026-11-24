/**
 * Tiny shared signal: "the intro preloader is currently covering the page".
 *
 * While the preloader's opaque wrapper covers the viewport, anything rendered
 * behind it is invisible. The WebGL background uses this to paint its first
 * frame under the cover (so the cubes are already there at the reveal, as the
 * preloader's timeline intends) and then pause its render loop until the
 * reveal starts — instead of competing with the intro animation for the main
 * thread and GPU, which made the intro stutter on mid-range machines and
 * stall completely on weak GPUs.
 *
 * Module-level state on purpose: both components are singletons, and this
 * avoids a React context/provider just to pass one boolean.
 */

let covering = false;
const waiters = new Set<() => void>();

export function isPreloaderCovering(): boolean {
  return covering;
}

/** Called by <Preloader>: true when the intro starts, false when the reveal begins. */
export function setPreloaderCovering(value: boolean): void {
  covering = value;
  if (!value) {
    const pending = [...waiters];
    waiters.clear();
    for (const fn of pending) fn();
  }
}

/**
 * Runs `fn` as soon as the preloader stops covering the page (immediately if
 * it isn't). Returns an unsubscribe function.
 */
export function whenPreloaderReveals(fn: () => void): () => void {
  if (!covering) {
    fn();
    return () => {};
  }
  waiters.add(fn);
  return () => {
    waiters.delete(fn);
  };
}
