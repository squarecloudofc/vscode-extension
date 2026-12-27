import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";

// <Icon> draws each Phosphor SVG as its single <path>: an asset with any
// other shape would render blank, so every imported one is checked here.
const read = (file: string) =>
  readFileSync(new URL(`../src/webview/${file}`, import.meta.url), "utf-8");
// The table of both bundles, and the one only the panels' bundle has.
const shared = read("icons.ts");
const panels = read("icons-panels.ts");
const imports = [
  ...(shared + panels).matchAll(
    /from "@phosphor-icons\/core\/(\w+)\/([\w-]+)\.svg"/g,
  ),
];

test("every imported icon is one path in a 256 grid", () => {
  assert.ok(imports.length > 40, "icons found");
  for (const [, weight, name] of imports) {
    const svg = readFileSync(
      new URL(
        `../node_modules/@phosphor-icons/core/assets/${weight}/${name}.svg`,
        import.meta.url,
      ),
      "utf-8",
    );
    assert.match(svg, /viewBox="0 0 256 256"/, name);
    assert.deepEqual(
      [...svg.matchAll(/<(\w+)/g)].map((m) => m[1]),
      ["svg", "path"],
      `${weight}/${name} is a single path`,
    );
    assert.equal([...svg.matchAll(/ d="/g)].length, 1, name);
  }
});

// The sidebar's bundle has the shared table alone. What it draws, as far as
// a name is spelled next to its `name` or `icon`, as a ternary's branch or
// `as const` (the preview's console reports any other at run time).
test("the sidebar and the components draw only shared icons", () => {
  const names = (source: string) =>
    new Set(
      [...source.matchAll(/^ {2}"?([\w-]+)"?: \w+,$/gm)].map((m) => m[1]),
    );
  const only = names(panels).difference(names(shared));
  assert.ok(only.has("pause") && !only.has("play"), "tables read");
  const files = [
    "views/sidebar.tsx",
    "views/sign-in.tsx",
    ...readdirSync(new URL("../src/webview/components", import.meta.url))
      .filter((file) => file.endsWith(".tsx"))
      .map((file) => `components/${file}`),
  ];
  for (const file of files) {
    const source = read(file);
    const drawn = [
      ...source.matchAll(
        /(?:\b(?:name|icon)(?:=|: )|[?:] \(?)"([\w-]+)"|"([\w-]+)" as const/g,
      ),
    ].map((m) => m[1] ?? m[2]);
    for (const [, nav] of source.matchAll(/NAV_ICON\.(\w+)/g))
      drawn.push(
        new RegExp(`^  ${nav}: "([\\w-]+)"`, "m").exec(shared)?.[1] ?? nav,
      );
    for (const name of drawn)
      assert.ok(!only.has(name as string), `${file} draws "${name}"`);
  }
});
