const fs = require("node:fs");
const path = require("node:path");
const esbuild = require("esbuild");

const production = process.argv.includes("--production");
const watch = process.argv.includes("--watch");

/**
 * The webview's fonts, copied next to its style sheet, which loads them by
 * relative URL (`./fonts/...`). Inter is the cut made by scripts/fonts/subset.py,
 * a third of the size: Latin, and the Latin Extended letters of the European
 * languages. Japanese and Chinese fall back to the system font.
 */
const FONTS = [
  "scripts/fonts/inter-latin-wght-normal.woff2",
  "scripts/fonts/inter-latin-ext-wght-normal.woff2",
  "node_modules/@fontsource/fira-mono/files/fira-mono-latin-400-normal.woff2",
  "node_modules/@fontsource/fira-mono/files/fira-mono-latin-500-normal.woff2",
  "node_modules/@fontsource/fira-mono/files/fira-mono-latin-ext-400-normal.woff2",
  "node_modules/@fontsource/fira-mono/files/fira-mono-latin-ext-500-normal.woff2",
];

function copyFonts() {
  const out = path.join(__dirname, "dist", "fonts");
  fs.mkdirSync(out, { recursive: true });
  for (const font of FONTS) {
    fs.copyFileSync(
      path.join(__dirname, font),
      path.join(out, path.basename(font)),
    );
  }
}

/** @type {import('esbuild').BuildOptions} */
const extension = {
  entryPoints: ["src/extension.ts"],
  bundle: true,
  format: "cjs",
  minify: production,
  sourcemap: !production,
  sourcesContent: false,
  platform: "node",
  outfile: "dist/extension.js",
  external: ["vscode"],
  logLevel: "warning",
  alias: {
    "@": "./src",
  },
};

/**
 * The webview screens, in Preact: the panels in `dist/webview.js`, with the
 * `dist/webview.css` its CSS imports produce (every view's styles), and the
 * sidebar alone in `dist/sidebar.js`, since it is always open. Two plain
 * bundles: shared chunks would be ES modules, which the CSP's nonce does
 * not cover.
 */
/** @type {import('esbuild').BuildOptions} */
const webview = {
  entryPoints: {
    webview: "src/webview/main.tsx",
    sidebar: "src/webview/sidebar.tsx",
  },
  bundle: true,
  format: "iife",
  platform: "browser",
  target: "chrome120",
  minify: production,
  sourcemap: !production,
  sourcesContent: false,
  outdir: "dist",
  jsx: "automatic",
  jsxImportSource: "preact",
  // Copied by copyFonts(), not bundled.
  external: ["./fonts/*"],
  // The component gallery is for scripts/preview: only a dev build has it.
  define: { __PREVIEW__: String(!production) },
  logLevel: "warning",
};

async function main() {
  copyFonts();
  const contexts = await Promise.all(
    [extension, webview].map((options) =>
      esbuild.context({
        ...options,
        plugins: [iconPathPlugin, esbuildProblemMatcherPlugin],
      }),
    ),
  );
  if (watch) {
    await Promise.all(contexts.map((ctx) => ctx.watch()));
  } else {
    await Promise.all(contexts.map((ctx) => ctx.rebuild()));
    await Promise.all(contexts.map((ctx) => ctx.dispose()));
  }
}

/**
 * A Phosphor icon is one <path>: `import icon from "….svg"` gives its `d`
 * alone (src/webview/icons.ts), not the markup around it.
 *
 * @type {import('esbuild').Plugin}
 */
const iconPathPlugin = {
  name: "icon-path",

  setup(build) {
    build.onLoad({ filter: /\.svg$/ }, async ({ path: file }) => {
      const svg = await fs.promises.readFile(file, "utf-8");
      const d = / d="([^"]+)"/.exec(svg)?.[1];
      if (!d) return { errors: [{ text: "No <path d> in this icon" }] };
      return { contents: JSON.stringify(d), loader: "json" };
    });
  },
};

/**
 * @type {import('esbuild').Plugin}
 */
const esbuildProblemMatcherPlugin = {
  name: "esbuild-problem-matcher",

  setup(build) {
    build.onStart(() => {
      console.log("[watch] build started");
    });
    build.onEnd((result) => {
      for (const { text, location } of result.errors) {
        console.error(`✘ [ERROR] ${text}`);
        if (location == null) return;
        console.error(
          `    ${location.file}:${location.line}:${location.column}:`,
        );
      }
      console.log("[watch] build finished");
    });
  },
};

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
