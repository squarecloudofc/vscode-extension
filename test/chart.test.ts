import assert from "node:assert/strict";
import { test } from "node:test";

import {
  curvePath,
  niceByteTicks,
  niceTicks,
  sparkColumns,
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

/** The numbers of a path, command by command: `C` has two control points
 *  and then the point it ends on. */
const commands = (d: string) =>
  [...d.matchAll(/([MLC])([^MLC]+)/g)].map((m) => ({
    type: m[1],
    values: (m[2] ?? "").split(",").map(Number),
  }));

test("curvePath is nothing, a point or a straight line below three samples", () => {
  assert.equal(curvePath([]), "");
  assert.equal(curvePath([[4, 2]]), "M4,2");
  assert.equal(
    curvePath([
      [0, 10],
      [10, 4],
    ]),
    "M0,10L10,4",
  );
});

test("curvePath goes through every sample and never past one", () => {
  // y grows downward: 100 is the axis (a reading of zero), 0 the top tick.
  const points: [number, number][] = [
    [0, 100],
    [10, 100],
    [20, 0],
    [30, 100],
    [40, 100],
    [55, 40],
    [60, 90],
  ];
  const path = commands(curvePath(points));
  assert.deepEqual(path[0], { type: "M", values: [0, 100] });
  assert.equal(path.length, points.length);
  path.slice(1).forEach(({ type, values }, j) => {
    const [ax, ay] = points[j] ?? [0, 0];
    const [bx, by] = points[j + 1] ?? [0, 0];
    assert.equal(type, "C");
    assert.deepEqual(values.slice(4), [bx, by], `ends on sample ${j + 1}`);
    // Both control points between the two samples: no dip under the axis,
    // no peak over the highest reading, no loop back in time.
    for (const k of [0, 2]) {
      const [x = 0, y = 0] = values.slice(k, k + 2);
      assert.ok(x >= ax && x <= bx, `x of segment ${j}`);
      assert.ok(y >= Math.min(ay, by) && y <= Math.max(ay, by), `y of ${j}`);
    }
  });
});

test("curvePath holds two samples at the same x without a NaN", () => {
  const d = curvePath([
    [0, 5],
    [10, 5],
    [10, 9],
    [20, 9],
  ]);
  assert.ok(!d.includes("NaN"), d);
  assert.ok(d.endsWith("20,9"), d);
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
