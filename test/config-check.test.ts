import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import ignore from "ignore";

import { parseConfig, platformProblems } from "../src/config-file/platform.ts";
import { included } from "../src/lib/utils/walk-dir.ts";

const read = (path: string) =>
  readFileSync(new URL(path, import.meta.url), "utf-8");

/** Shared byte for byte with the CLI (internal/cmdutil/testdata). */
const fixture: {
  cases: { name: string; files: Record<string, string>; problems: string[] }[];
} = JSON.parse(read("./fixtures/config-check.json"));
const defaults = read("../resources/squarecloud.ignore");

for (const { name, files, problems } of fixture.cases) {
  test(`config check: ${name}`, () => {
    const root = mkdtempSync(join(tmpdir(), "sq-config-"));
    for (const [path, content] of Object.entries(files)) {
      mkdirSync(dirname(join(root, path)), { recursive: true });
      writeFileSync(join(root, path), content);
    }
    // As loadIgnore builds it: the defaults, then the project's file.
    const ig = ignore()
      .add(defaults)
      .add(files["squarecloud.ignore"] ?? "");

    const got = platformProblems(
      parseConfig(files["squarecloud.app"]),
      root,
      (rel) => included(ig, rel),
    ).map(({ code, key }) => (code === "missing" ? `missing:${key}` : code));
    assert.deepEqual(got, problems);
  });
}
