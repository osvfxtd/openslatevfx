/**
 * Unit tests for the WebGL background's adaptive quality guard.
 * Run: pnpm --filter @workspace/web test   (Node ≥ 22.6, no extra deps)
 *
 * The guard must never take the 3D scene away from a capable machine because
 * of a busy moment, and must reliably hand weak devices the CSS background.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { createFrameGuard } from "../src/lib/frameGuard.ts";

interface Result {
  lowerDprAt: number | null;
  restoreAt: number | null;
  giveUpAt: number | null;
  transitions: number;
}

/** Drive the guard through `seconds` of virtual time; dtAt gives each frame interval in ms. */
function run(seconds: number, deviceHiDpi: boolean, dtAt: (t: number, hiDpi: boolean) => number): Result {
  const guard = createFrameGuard(0);
  let t = 0;
  let prev = 0;
  let hiDpi = deviceHiDpi;
  const r: Result = { lowerDprAt: null, restoreAt: null, giveUpAt: null, transitions: 0 };
  while (t < seconds * 1000) {
    t += dtAt(t, hiDpi);
    const verdict = guard.sample(t, prev, hiDpi, deviceHiDpi);
    prev = t;
    if (verdict === "lower-dpr") {
      hiDpi = false;
      r.transitions++;
      r.lowerDprAt ??= t / 1000;
    } else if (verdict === "restore-dpr") {
      hiDpi = true;
      r.transitions++;
      r.restoreAt ??= t / 1000;
    } else if (verdict === "give-up") {
      r.giveUpAt = t / 1000;
      break;
    }
  }
  return r;
}
const fps = (f: number) => () => 1000 / f;

test("healthy devices are never downgraded", () => {
  for (const [label, r] of [
    ["60 fps HiDPI", run(300, true, fps(60))],
    ["144 Hz", run(300, false, fps(144))],
    ["30 fps (battery saver) HiDPI", run(300, true, fps(30))],
    ["60 fps with a 400 ms stall every 2 s", run(300, true, (t) => (Math.floor(t / 2000) !== Math.floor((t + 16.7) / 2000) ? 400 : 16.7))],
    ["3 s debugger pauses every 10 s", run(120, false, (t) => (t % 10000 < 17 ? 3000 : 16.7))],
    ["slow warm-up then 60 fps", run(120, false, (t) => (t < 4000 ? 200 : 16.7))],
  ] as const) {
    assert.equal(r.lowerDprAt, null, `${label}: pixel ratio lowered`);
    assert.equal(r.giveUpAt, null, `${label}: gave up`);
  }
});

test("a busy moment never removes the scene, and full resolution comes back", () => {
  const normal = run(120, false, (t) => (t < 15000 ? 66 : 16.7));
  assert.equal(normal.giveUpAt, null);

  const hiDpi = run(120, true, (t) => (t < 15000 ? 66 : 16.7));
  assert.equal(hiDpi.giveUpAt, null);
  assert.notEqual(hiDpi.lowerDprAt, null);
  assert.notEqual(hiDpi.restoreAt, null, "pixel ratio must be restored once the page settles");
});

test("a borderline HiDPI device does not oscillate", () => {
  const r = run(600, true, (_t, hi) => (hi ? 55 : 16.7));
  assert.equal(r.giveUpAt, null);
  assert.ok(r.transitions <= 3, `expected ≤ 3 resolution changes, got ${r.transitions}`);
});

test("a weak GPU on a HiDPI screen only loses resolution, not the scene", () => {
  const r = run(120, true, fps(18));
  assert.notEqual(r.lowerDprAt, null);
  assert.equal(r.giveUpAt, null);
});

test("genuinely weak devices hand over to the CSS background", () => {
  for (const [label, r, limit] of [
    ["12 fps", run(120, false, fps(12)), 12],
    ["2 fps (every interval ~500 ms)", run(120, false, fps(2)), 12],
    ["10 fps HiDPI", run(120, true, fps(10)), 16],
  ] as const) {
    assert.ok(r.giveUpAt !== null && r.giveUpAt <= limit, `${label}: gave up at ${r.giveUpAt}`);
  }
});
