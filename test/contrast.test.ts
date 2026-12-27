import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

// Square's dark and light themes hold every text pair to 4.5:1 and every
// graphic that carries meaning (a status dot, a lit cell, a control's
// outline, the focus ring) to 3:1 (WCAG 2.x AA). High contrast is VS Code's
// own palette and is not checked here.
const css = readFileSync(
  new URL("../src/webview/styles/tokens.css", import.meta.url),
  "utf-8",
).replace(/\/\*[\s\S]*?\*\//g, "");

type Rgba = [number, number, number, number];

const declarations = (selector: string) => {
  const escaped = selector.replace(/[.,]/g, "\\$&").replace(/ /g, "\\s+");
  const body = css.match(
    new RegExp(`(?:^|\\})\\s*${escaped}\\s*\\{([^}]*)\\}`),
  );
  assert.ok(body, `tokens.css has a "${selector}" block`);
  return Object.fromEntries(
    [...(body[1] ?? "").matchAll(/(--sq-[\w-]+)\s*:\s*([^;]+);/g)].map((m) => [
      m[1],
      (m[2] ?? "").replace(/\s+/g, " ").trim(),
    ]),
  );
};

const shared = declarations("body.vscode-dark, body.vscode-light");
const THEMES = {
  dark: { ...shared, ...declarations("body.vscode-dark") },
  light: { ...shared, ...declarations("body.vscode-light") },
};
// The sidebar keeps VS Code's own background: Dark Modern and Light Modern.
const SIDEBAR = { dark: "#181818", light: "#f8f8f8" };

const encode = (c: number) =>
  c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055;
const decode = (c: number) =>
  c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;

function oklch(l: number, c: number, h: number): Rgba {
  const a = c * Math.cos((h * Math.PI) / 180);
  const b = c * Math.sin((h * Math.PI) / 180);
  const L = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const M = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const S = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const linear = [
    4.0767416621 * L - 3.3077115913 * M + 0.2309699292 * S,
    -1.2684380046 * L + 2.6097574011 * M - 0.3413193965 * S,
    -0.0041960863 * L - 0.7034186147 * M + 1.707614701 * S,
  ];
  const [r, g, bl] = linear.map((v) => encode(Math.min(1, Math.max(0, v))));
  return [r ?? 0, g ?? 0, bl ?? 0, 1];
}

function parse(value: string, tokens: Record<string, string>): Rgba {
  const ref = value.match(/^var\((--sq-[\w-]+)\)$/);
  if (ref) return parse(tokens[ref[1] ?? ""] ?? "", tokens);
  const hex = value.match(/^#([0-9a-f]{6})$/i);
  if (hex) {
    const n = Number.parseInt(hex[1] ?? "", 16);
    return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255, 1];
  }
  const ok = value.match(/^oklch\(([\d.]+) ([\d.]+) ([\d.]+)\)$/);
  if (ok) return oklch(Number(ok[1]), Number(ok[2]), Number(ok[3]));
  const mix = value.match(
    /^color-mix\(in srgb, (.+) ([\d.]+)%, transparent\)$/,
  );
  if (mix) {
    const [r, g, b, a] = parse(mix[1] ?? "", tokens);
    return [r, g, b, (a * Number(mix[2])) / 100];
  }
  throw new Error(`contrast.test.ts cannot read "${value}"`);
}

/** `top` at `share` over an opaque `ground`. */
const over = (top: Rgba, ground: Rgba, share = top[3]): Rgba => [
  top[0] * share + ground[0] * (1 - share),
  top[1] * share + ground[1] * (1 - share),
  top[2] * share + ground[2] * (1 - share),
  1,
];
const luminance = ([r, g, b]: Rgba) =>
  0.2126 * decode(r) + 0.7152 * decode(g) + 0.0722 * decode(b);
function ratio(color: Rgba, ground: Rgba) {
  const [hi, lo] = [luminance(over(color, ground)), luminance(ground)].sort(
    (a, b) => b - a,
  );
  return ((hi ?? 0) + 0.05) / ((lo ?? 0) + 0.05);
}

const TEXT = [
  "--sq-foreground",
  "--sq-text-primary",
  "--sq-text-secondary",
  "--sq-text-muted",
  "--sq-text-link",
];
// Status words and tier names also sit in the sidebar.
const TONES = [
  "--sq-green-text",
  "--sq-amber-text",
  "--sq-red-text",
  "--sq-blue-text",
  "--sq-purple-text",
];
const GRAPHICS = [
  "--sq-brand",
  "--sq-green",
  "--sq-amber",
  "--sq-red",
  "--sq-blue",
  "--sq-ring",
  "--sq-control-line",
  "--sq-tier-standard",
  "--sq-tier-pro",
  "--sq-tier-enterprise",
];
// A meter or a progress bar: its lit cells, which also stand off the unlit
// ones (--sq-off) beside them.
const METERS = ["--sq-brand", "--sq-amber-text", "--sq-red-text"];
// A badge or alert: the word over its own fill at the tint's strength.
// ponytail: the wash is mixed in sRGB here and in oklab in base.css; at 6 to
// 18% the two differ by a few hundredths of a ratio.
const WASHES: [string, string, string, string][] = [
  ["--sq-green-text", "--sq-green", "--sq-tint-strong", "--sq-card"],
  ["--sq-amber-text", "--sq-amber", "--sq-tint-strong", "--sq-card"],
  ["--sq-red-text", "--sq-red", "--sq-tint-strong", "--sq-card"],
  ["--sq-purple-text", "--sq-purple-text", "--sq-tint-strong", "--sq-card"],
  ["--sq-info-text", "--sq-info-edge", "--sq-tint", "--sq-background"],
  ["--sq-success-text", "--sq-success-edge", "--sq-tint", "--sq-background"],
  ["--sq-warning-text", "--sq-warning-edge", "--sq-tint", "--sq-background"],
  ["--sq-danger-text", "--sq-danger-edge", "--sq-tint", "--sq-background"],
  ["--sq-text-secondary", "--sq-warning-edge", "--sq-tint", "--sq-background"],
];

for (const [name, tokens] of Object.entries(THEMES)) {
  test(`${name}: every pair meets AA`, () => {
    const color = (token: string) => parse(tokens[token] ?? "", tokens);
    const sidebar = parse(SIDEBAR[name as keyof typeof SIDEBAR], tokens);
    const grounds: [string, Rgba][] = [
      ["--sq-background", color("--sq-background")],
      ["--sq-card", color("--sq-card")],
    ];
    const failures: string[] = [];
    const check = (label: string, fg: Rgba, bg: Rgba, min: number) => {
      const r = ratio(fg, bg);
      if (r < min) failures.push(`${label}: ${r.toFixed(2)} < ${min}`);
    };

    for (const token of [...TEXT, ...TONES])
      for (const [ground, bg] of grounds)
        check(`${token} on ${ground}`, color(token), bg, 4.5);
    // The active tab and a hovered row.
    for (const ground of ["--sq-muted", "--sq-accent"])
      check(
        `--sq-text-primary on ${ground}`,
        color("--sq-text-primary"),
        color(ground),
        4.5,
      );
    for (const token of TONES)
      check(`${token} on the sidebar`, color(token), sidebar, 4.5);
    for (const ground of ["--sq-primary", "--sq-primary-hover"])
      check(
        `--sq-primary-foreground on ${ground}`,
        color("--sq-primary-foreground"),
        color(ground),
        4.5,
      );
    for (const [text, fill, strength, ground] of WASHES) {
      const share = Number.parseFloat(tokens[strength] ?? "") / 100;
      const wash = over(color(fill), color(ground), share);
      check(`${text} on a ${fill} wash`, color(text), wash, 4.5);
    }

    for (const token of GRAPHICS) {
      for (const [ground, bg] of grounds)
        check(`${token} on ${ground}`, color(token), bg, 3);
      check(`${token} on the sidebar`, color(token), sidebar, 3);
    }
    for (const token of METERS)
      for (const [ground, bg] of [
        ...grounds,
        ["the sidebar", sidebar],
      ] as const)
        check(
          `${token} beside the unlit cells on ${ground}`,
          color(token),
          over(color("--sq-off"), bg),
          3,
        );
    assert.deepEqual(failures, []);
  });
}
