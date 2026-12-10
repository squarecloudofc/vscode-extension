import assert from "node:assert/strict";
import { test } from "node:test";

import { GLYPHS, PIXEL_ICONS, pixelPath } from "../src/webview/lib/pixels.ts";

test("every pixel icon is an 8 x 8 grid of 0 and 1", () => {
  for (const [name, rows] of Object.entries(PIXEL_ICONS)) {
    assert.equal(rows.length, 8, name);
    for (const row of rows) assert.match(row, /^[01]{8}$/, name);
  }
});

test("every glyph is a rectangle of 0 and 1 with something lit", () => {
  for (const [name, rows] of Object.entries(GLYPHS)) {
    const width = rows[0]?.length ?? 0;
    assert.ok(width > 0, name);
    for (const row of rows)
      assert.match(row, new RegExp(`^[01]{${width}}$`), name);
    assert.ok(rows.join("").includes("1"), name);
  }
});

test("pixelPath joins a run when there is no gap and keeps squares apart otherwise", () => {
  assert.equal(pixelPath(["110", "001"], 2), "M0,0h4v2h-4zM4,2h2v2h-2z");
  assert.equal(pixelPath(["11"], 3, 2), "M0,0h2v2h-2zM3,0h2v2h-2z");
  assert.equal(pixelPath(["00"], 2), "");
});
