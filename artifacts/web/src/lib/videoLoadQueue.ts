/**
 * Global video-load queue.
 *
 * Why this exists:
 *   On a grid page (e.g. /work) we may have 20+ video cards all wanting to
 *   mount their iframes/videos at the same moment. Even with intersection-
 *   observers, a fast scroll can spawn many simultaneous players which kills
 *   bandwidth and CPU.
 *
 * What this does:
 *   Cards request a "slot" to mount their video. The queue grants up to
 *   MAX_CONCURRENT slots at a time, prioritizing cards currently in the
 *   viewport over cards that are merely in the preload buffer. When a video
 *   reports it has finished loading (onLoad / canplay), it releases its slot
 *   so the next waiting card can mount.
 */

const MAX_CONCURRENT = 4;
// Hard safety net: if a video never reports loaded (broken url, blocked
// iframe), release its slot after this many ms so the queue doesn't stall.
const SLOT_TIMEOUT_MS = 6000;

type Waiter = {
  priority: number;
  resolve: () => void;
};

let active = 0;
const waiters: Waiter[] = [];

function pump() {
  while (active < MAX_CONCURRENT && waiters.length > 0) {
    // Highest priority first; ties resolved FIFO.
    waiters.sort((a, b) => b.priority - a.priority);
    const next = waiters.shift()!;
    active += 1;
    next.resolve();
  }
}

/**
 * Request a slot to mount a video.
 * @param priority Higher number = served first. Use 100 for "in viewport now",
 *                 1 for "in preload buffer".
 * @returns A `release` function. The caller MUST call it when the video has
 *          loaded (or errored), so the next waiter can be served.
 */
export function requestVideoSlot(priority: number): Promise<() => void> {
  return new Promise<() => void>((resolveSlot) => {
    let released = false;
    let timeoutId: ReturnType<typeof setTimeout> | null = null;

    const release = () => {
      if (released) return;
      released = true;
      if (timeoutId) clearTimeout(timeoutId);
      active = Math.max(0, active - 1);
      pump();
    };

    waiters.push({
      priority,
      resolve: () => {
        timeoutId = setTimeout(release, SLOT_TIMEOUT_MS);
        resolveSlot(release);
      },
    });
    pump();
  });
}
