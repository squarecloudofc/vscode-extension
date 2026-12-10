import { readFileSync } from "node:fs";
import { join } from "node:path";

import { setStrings, t } from "@/webview/l10n";

/** The host's strings, read the same way the webview reads the ones it gets. */
export { t };

type Table = { [key: string]: string | Table };

function flatten(
  table: Table,
  prefix = "",
  out: Record<string, string> = {},
): Record<string, string> {
  for (const [key, value] of Object.entries(table)) {
    if (typeof value === "string") out[prefix + key] = value;
    else flatten(value, `${prefix}${key}.`, out);
  }
  return out;
}

/**
 * Loads `package.nls.<language>.json`, or the English `package.nls.json` when
 * the display language has no file. Before this runs, `t()` returns its key.
 */
export function loadStrings(extensionPath: string, language: string): void {
  const read = (file: string): Table =>
    JSON.parse(readFileSync(join(extensionPath, file), "utf-8"));
  let table: Table;
  try {
    table = read(`package.nls.${language.toLowerCase()}.json`);
  } catch {
    table = read("package.nls.json");
  }
  setStrings(flatten(table));
}
