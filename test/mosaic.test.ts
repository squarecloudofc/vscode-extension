import assert from "node:assert/strict";
import { test } from "node:test";

import type { Cell } from "../src/webview/mosaic/cells.ts";
import { SCENES } from "../src/webview/mosaic/scenes.ts";

// A drawing is cells: a level from 0 to 6 at rest, then `motion, level, step`
// for each other state. The painter trusts them, so every scene is drawn
// here at the sizes it meets: a narrow sidebar's band, an empty place's box,
// a dialog's top and the head of a wide panel.
const SIZES = [
  [28, 20],
  [52, 25],
  [73, 22],
  [240, 18],
];
const MOTIONS = ["hover", "run", "twinkle", "cursor"];

const isLevel = (level: unknown) =>
  Number.isInteger(level) && (level as number) >= 0 && (level as number) <= 6;

/** The brightest the cell gets, or -1 when it is not a cell. */
function brightest(cell: Cell): number {
  if (typeof cell === "number") return isLevel(cell) ? cell : -1;
  if (cell.length % 3 !== 1 || !isLevel(cell[0])) return -1;
  let top = cell[0];
  for (let n = 1; n < cell.length; n += 3) {
    const [motion, level, step] = cell.slice(n, n + 3);
    if (!MOTIONS.includes(motion as string) || !isLevel(level)) return -1;
    if (!Number.isFinite(step)) return -1;
    top = Math.max(top, level as number);
  }
  return top;
}

for (const [name, scene] of Object.entries(SCENES))
  test(`${name}: valid cells, inside its box, with something lit`, () => {
    assert.ok(
      scene.size > 0 && scene.size < scene.pitch,
      "a gap between cells",
    );
    const [x0, y0, x1, y1] = scene.art ?? [0, 0, 0, 0];
    for (const [cols, rows] of SIZES) {
      // The lattice is 1 everywhere: outside its box a drawing leaves it be.
      const at = scene.draw(cols, rows, () => 1);
      let top = 0;
      for (let y = -4; y < rows + 4; y++)
        for (let x = -4; x < cols + 4; x++) {
          const cell = at(x, y);
          const level = brightest(cell);
          assert.ok(level >= 0, `(${x}, ${y}) at ${cols} x ${rows}: ${cell}`);
          if (scene.art && (x < x0 || y < y0 || x >= x1 || y >= y1))
            assert.equal(cell, 1, `(${x}, ${y}) is outside the drawing's box`);
          top = Math.max(top, level);
        }
      // The head of a panel is the bare lattice; everything else draws.
      assert.ok(top >= (name === "head" ? 1 : 4), `${cols} x ${rows} is lit`);
    }
  });
