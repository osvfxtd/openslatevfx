/**
 * Adaptive quality guard for the WebGL background (pure logic, no DOM/three,
 * so it can be unit-tested with scripted frame timings).
 *
 * Feed it every animation-frame timestamp. After a warm-up (shader compile,
 * the preloader animation and embedded players loading are naturally slow),
 * it averages frame intervals over fixed windows and escalates in two stages:
 *
 *   1. HiDPI only: avg > dprFrameMs for 2 consecutive windows
 *      → "lower-dpr" (render at pixel ratio 1, never persisted). If frames
 *      then run at ≥ 50 fps for 5 consecutive windows — the slowdown was a
 *      busy moment, not the device — → "restore-dpr", once per page view so
 *      a borderline device can't oscillate.
 *   2. At pixel ratio 1: avg > giveUpFrameMs (< ~14 fps) for 3 consecutive
 *      windows → "give-up" (caller hands over to the CSS background).
 *
 * Stage 2 is deliberately strict: frame intervals include unrelated
 * main-thread work too, and a capable desktop must never lose the scene
 * because of a busy moment (e.g. a row of video players loading).
 *
 * Intervals longer than stallMs (a debugger pause, a one-off system stall)
 * are ignored. Tab switches never reach the guard: the render loop stops on
 * `visibilitychange`. The cutoff must stay well above a slow device's frame
 * time — at 2 fps every interval is ~500 ms, and discarding those would make
 * the weakest devices look perfectly healthy.
 */

export type FrameGuardVerdict = "ok" | "lower-dpr" | "restore-dpr" | "give-up";

export interface FrameGuardOptions {
  warmupMs: number;
  windowMs: number;
  dprFrameMs: number;
  giveUpFrameMs: number;
  restoreFrameMs: number;
  stallMs: number;
}

export const DEFAULT_FRAME_GUARD: FrameGuardOptions = {
  warmupMs: 4000,
  windowMs: 2000,
  dprFrameMs: 45, // ≈ below 22 fps
  giveUpFrameMs: 70, // ≈ below 14 fps
  restoreFrameMs: 20, // ≈ 50 fps or better
  stallMs: 1500,
};

export interface FrameGuard {
  /**
   * Record one frame. `now` is the rAF timestamp, `prev` the previous one.
   * `renderingHiDpi`: the scene currently renders above pixel ratio 1.
   * `deviceHiDpi`: the screen itself is HiDPI (so a lowered ratio can be
   * restored).
   */
  sample(now: number, prev: number, renderingHiDpi: boolean, deviceHiDpi: boolean): FrameGuardVerdict;
}

export function createFrameGuard(
  startedAt: number,
  opts: FrameGuardOptions = DEFAULT_FRAME_GUARD,
): FrameGuard {
  let winStart = startedAt;
  let winSum = 0;
  let winCount = 0;
  let slowWindows = 0;
  let verySlowWindows = 0;
  let fastWindows = 0;
  let restoredOnce = false;

  return {
    sample(now, prev, renderingHiDpi, deviceHiDpi) {
      const dt = now - prev;
      if (dt > 0 && dt < opts.stallMs) {
        winSum += dt;
        winCount++;
      }

      if (now - startedAt < opts.warmupMs) {
        winStart = now;
        winSum = 0;
        winCount = 0;
        return "ok";
      }
      if (now - winStart < opts.windowMs) return "ok";

      const avg = winCount > 0 ? winSum / winCount : 0;
      winStart = now;
      winSum = 0;
      winCount = 0;

      if (renderingHiDpi) {
        fastWindows = 0;
        slowWindows = avg > opts.dprFrameMs ? slowWindows + 1 : 0;
        if (slowWindows >= 2) {
          slowWindows = 0;
          return "lower-dpr";
        }
        return "ok";
      }

      verySlowWindows = avg > opts.giveUpFrameMs ? verySlowWindows + 1 : 0;
      if (verySlowWindows >= 3) {
        verySlowWindows = 0;
        return "give-up";
      }
      if (deviceHiDpi && !restoredOnce) {
        fastWindows = avg > 0 && avg < opts.restoreFrameMs ? fastWindows + 1 : 0;
        if (fastWindows >= 5) {
          fastWindows = 0;
          restoredOnce = true;
          return "restore-dpr";
        }
      }
      return "ok";
    },
  };
}
