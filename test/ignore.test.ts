import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import ignore from "ignore";

import { included } from "../src/lib/utils/walk-dir.ts";

const read = (path: string) =>
  readFileSync(new URL(path, import.meta.url), "utf-8");

/** Shared byte for byte with the CLI (pkg/squareignore/testdata). */
const fixture: {
  defaults: string[];
  cases: { name: string; rules: string[]; paths: Record<string, boolean> }[];
} = JSON.parse(read("./fixtures/ignore-match.json"));
const defaults = read("../resources/squarecloud.ignore");

test("the bundled defaults are the CLI's", () => {
  assert.deepEqual(defaults.split(/\r?\n/).filter(Boolean), fixture.defaults);
});

for (const { name, rules, paths } of fixture.cases) {
  test(`ignore: ${name}`, () => {
    // As loadIgnore builds it: the defaults, then the project's file.
    const ig = ignore().add(defaults).add(rules.join("\n"));
    for (const [path, want] of Object.entries(paths)) {
      const folder = path.endsWith("/");
      const rel = folder ? path.slice(0, -1) : path;
      assert.equal(
        included(ig, rel, folder),
        want,
        `rules ${JSON.stringify(rules)}: ${path}`,
      );
    }
  });
}
