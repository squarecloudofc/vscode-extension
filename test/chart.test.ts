import assert from "node:assert/strict";
import { test } from "node:test";

import {
  niceByteTicks,
  niceTicks,
  sparkColumns,
  stepPath,
  timeTickCount,
  yAt,
} from "../src/webview/lib/chart.ts";

test("timeTickCount drops labels until they land on round times", () => {
  const HOUR = 3_600_000;
  assert.equal(timeTickCount(24 * HOUR, 10), 9); // every 3 h, not 2 h 40
  assert.equal(timeTickCount(24 * HOUR, 5), 5); // every 6 h already
  assert.equal(timeTickCount(23 * HOUR, 5), 5); // nothing fits: as asked
  assert.equal(timeTickCount(0, 2), 2);
});

test("niceTicks starts at 0 on a 1/2/5 step and covers the max", () => {
  assert.deepEqual(niceTicks(100), [0, 50, 100]);
  assert.deepEqual(niceTicks(7), [0, 2, 4, 6, 8]);
  assert.deepEqual(niceTicks(0.37), [0, 0.1, 0.2, 0.3, 0.4]);
  assert.deepEqual(niceTicks(3), [0, 1, 2, 3]);
  for (const max of [0.001, 1, 9.99, 512, 123456]) {
    const ticks = niceTicks(max);
    assert.equal(ticks[0], 0);
    assert.ok((ticks.at(-1) ?? 0) >= max, `covers ${max}`);
    assert.ok(ticks.length >= 2 && ticks.length <= 6, `count for ${max}`);
  }
});

test("niceTicks of nothing is a 0–1 axis", () => {
  assert.deepEqual(niceTicks(0), [0, 1]);
  assert.deepEqual(niceTicks(Number.NaN), [0, 1]);
  assert.deepEqual(niceTicks(-3), [0, 1]);
});

test("niceByteTicks steps in the display unit", () => {
  const MB = 1024 ** 2;
  assert.deepEqual(
    niceByteTicks(512 * MB),
    [0, 200, 400, 600].map((v) => v * MB),
  );
  assert.deepEqual(niceByteTicks(0), [0, 1]);
});

test("yAt maps 0 to the bottom and the top tick to 0, clamped", () => {
  assert.equal(yAt(0, 100, 200), 200);
  assert.equal(yAt(100, 100, 200), 0);
  assert.equal(yAt(25, 100, 200), 150);
  assert.equal(yAt(-10, 100, 200), 200);
  assert.equal(yAt(500, 100, 200), 0);
  assert.equal(yAt(5, 0, 200), 200);
});

test("stepPath holds each sample as a plateau and ends on the last one", () => {
  assert.equal(stepPath([]), "");
  assert.equal(stepPath([[4, 2]]), "M4,2");
  assert.equal(
    stepPath([
      [0, 10],
      [10, 4],
      [15, 8],
    ]),
    "M0,10H5V4H12.5V8H15",
  );
});

test("sparkColumns keeps a column's peak, lights at least one square and marks the top", () => {
  const { lit, peak } = sparkColumns([0, 0, 1, 9, 50, 2, 100, 3], 4, 5, 100);
  assert.deepEqual(lit, [0, 1, 3, 5]);
  assert.equal(peak, 3);
  // A flat line has no peak to mark, and nothing lights without a scale.
  assert.equal(sparkColumns([4, 4, 4], 3, 5, 8).peak, -1);
  assert.deepEqual(sparkColumns([4, 4], 2, 5, 0).lit, [0, 0]);
  assert.deepEqual(sparkColumns([], 4, 5, 10), { lit: [], peak: -1 });
});
