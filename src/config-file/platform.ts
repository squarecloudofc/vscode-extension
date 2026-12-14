import { statSync } from "node:fs";
import { join, posix } from "node:path";

import type { ConfigFileKeys } from "@/types/config-file";

/*
 * What the platform refuses when an application is uploaded: the cluster's
 * controllers/apps/upload.js and resources/configs (cluster.js, limits.js,
 * docker.js); the api relays its codes. The CLI checks the same rules before
 * an upload (internal/cmdutil/check.go), and test/fixtures/config-check.json,
 * shared with it, runs both.
 */

export const MIN_MEMORY = 256;
/** With SUBDOMAIN, even an empty one. */
export const MIN_SITE_MEMORY = 512;
export const MAX_MEMORY = 32 * 1024;

const SAFE_MAIN = /^[a-zA-Z0-9_./-]{1,32}$/;
const APP_NAME = /^(?=.*\w)[\w\- ]{1,32}$/;
/** SUBDOMAIN_REGEX on "<label>.squareweb.app" comes down to the label. */
const SUBDOMAIN_LABEL = /^[a-zA-Z0-9]([-a-zA-Z0-9]{0,61}[a-zA-Z0-9])?$/;

/**
 * docker.js: the RUNTIME names (the first is the canonical one), MAIN's
 * extensions (or whole names) and the files one of which the app must bring.
 */
export const LANGUAGES: {
  runtimes: string[];
  extensions: string[];
  deps?: string[];
}[] = [
  {
    runtimes: ["nodejs", "javascript"],
    extensions: ["js", "jsx", "mjsx", "cjsx", "mjs", "cjs"],
    deps: ["package.json"],
  },
  {
    runtimes: ["typescript"],
    extensions: ["ts", "tsx", "mtsx", "ctsx", "mts", "cts"],
    deps: ["package.json"],
  },
  {
    runtimes: ["python"],
    extensions: ["py"],
    deps: ["requirements.txt", "pyproject.toml"],
  },
  {
    runtimes: ["dotnet", "csharp", "c#"],
    extensions: ["cs", "csproj", "sln", "dll"],
  },
  { runtimes: ["elixir"], extensions: ["ex", "exs"], deps: ["mix.exs"] },
  {
    runtimes: ["java"],
    extensions: ["jar", "pom.xml", "build.gradle", "build.gradle.kts"],
  },
  { runtimes: ["rust"], extensions: ["rs"], deps: ["Cargo.toml"] },
  { runtimes: ["ruby"], extensions: ["rb"], deps: ["Gemfile"] },
  { runtimes: ["php"], extensions: ["php"] },
  {
    runtimes: ["go", "golang"],
    extensions: ["go"],
    deps: ["go.mod", "go.work"],
  },
  { runtimes: ["static", "html"], extensions: ["html"] },
];
export const RUNTIMES = LANGUAGES.flatMap((language) => language.runtimes);

/**
 * A config file as the platform reads it: each line trimmed and split at its
 * first "=", a repeated key keeping its last value. `repeated` hears of each
 * repetition, with its line.
 */
export function parseConfig(
  text: string,
  repeated?: (key: string, line: number) => void,
): ConfigFileKeys {
  const keys: ConfigFileKeys = new Map();
  text.split(/\r?\n/).forEach((raw, line) => {
    const [key, ...rest] = raw.trim().split("=");
    if (!key) return;
    if (keys.has(key)) repeated?.(key, line);
    keys.set(key, { line, value: rest.join("=") });
  });
  return keys;
}

/** A refusal: `code` is the CLI's message name, `key` the line it is about. */
export type Problem = {
  code: string;
  key: string;
  data?: Record<string, string | number>;
};

/**
 * Every rule `keys` breaks, in the platform's order. `root` is the project
 * folder (the config file's), undefined when the file has no folder on this
 * disk: then the files it names go unchecked. `zipped` says whether a path
 * the zip would take (walk-dir's `included`).
 */
export function platformProblems(
  keys: ConfigFileKeys,
  root?: string,
  zipped: (rel: string) => boolean = () => true,
): Problem[] {
  const get = (key: string) => keys.get(key)?.value ?? "";
  const problems: Problem[] = [];
  const add = (code: string, key: string, data?: Problem["data"]) =>
    problems.push({ code, key, data });
  const inZip = (path: string) => {
    const rel = posix.normalize(path);
    if (rel === "." || rel === ".." || rel.startsWith("../")) return false;
    if (posix.isAbsolute(rel) || !zipped(rel)) return false;
    try {
      const stats = statSync(join(root ?? "", rel));
      return stats.isFile() && stats.size > 0;
    } catch {
      return false;
    }
  };

  for (const key of ["MEMORY", "DISPLAY_NAME", "VERSION"])
    if (!get(key)) add("missing", key);
  const main = get("MAIN");
  const runtime = get("RUNTIME");
  if (!main && !runtime) add("missing_main", "MAIN");
  if (main && !SAFE_MAIN.test(main)) add("main_name", "MAIN");
  if (get("START").length > 256) add("start", "START");

  if (get("MEMORY")) {
    const min = keys.has("SUBDOMAIN") ? MIN_SITE_MEMORY : MIN_MEMORY;
    const memory = Number(Number(get("MEMORY")).toFixed(0));
    if (!Number.isInteger(memory) || memory < min || memory > MAX_MEMORY)
      add("memory", "MEMORY", { memory: min, max: MAX_MEMORY });
  }
  const name = get("DISPLAY_NAME").trim();
  if (name && !APP_NAME.test(name)) add("display_name", "DISPLAY_NAME");
  if (get("DESCRIPTION").length > 280) add("description", "DESCRIPTION");

  // The language: RUNTIME, else MAIN's extension; then the file it needs.
  let language: (typeof LANGUAGES)[number] | undefined;
  if (runtime) {
    const wanted = runtime.toLowerCase();
    language = LANGUAGES.find((l) => l.runtimes.includes(wanted));
    if (!language) add("runtime", "RUNTIME");
  } else if (main && SAFE_MAIN.test(main)) {
    if (root !== undefined && !inZip(main))
      add("main_file", "MAIN", { file: main });
    const extension = main.split(".").at(-1) ?? "";
    language = main.includes(".")
      ? LANGUAGES.find(
          (l) =>
            l.extensions.includes(extension) || l.extensions.includes(main),
        )
      : undefined;
    if (!language) add("main_type", "MAIN", { file: main });
  }
  const version = get("VERSION").toLowerCase();
  if (version && version !== "recommended" && version !== "latest")
    add("version", "VERSION");
  if (root !== undefined && language?.deps && !language.deps.some(inZip))
    add("dependency", runtime ? "RUNTIME" : "MAIN", {
      files: language.deps.join(", "),
    });

  // The platform also refuses a reserved or taken subdomain: only it knows.
  const subdomain = get("SUBDOMAIN");
  if (subdomain && !SUBDOMAIN_LABEL.test(subdomain.split(".")[0]))
    add("subdomain", "SUBDOMAIN");
  return problems;
}
