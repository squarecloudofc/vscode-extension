import { readFileSync } from "node:fs";
import { readdir, readFile, stat } from "node:fs/promises";
import { join, posix, sep } from "node:path";
import ignore, { type Ignore } from "ignore";

/**
 * What a zip of `root` leaves out: the bundled defaults, then the folder's own
 * squarecloud.ignore. Nothing else, .gitignore included: git often leaves out
 * exactly what the app needs to run (.env, build output). The CLI does the same
 * with the same defaults; test/fixtures/ignore-match.json, shared with it,
 * checks both. Synchronous: the config file's diagnostics read it too.
 */
export function loadIgnore(root: string): Ignore {
  let own = "";
  try {
    own = readFileSync(join(root, "squarecloud.ignore"), "utf-8");
  } catch {} // none: the defaults alone
  return ignore()
    .add(
      readFileSync(
        join(__dirname, "..", "resources", "squarecloud.ignore"),
        "utf-8",
      ),
    )
    .add(own);
}

/**
 * Whether `rel` (POSIX, relative to the root) goes in the zip, as walkDir
 * decides it: no folder above it is left out, and neither is it.
 */
export function included(ig: Ignore, rel: string, isDirectory = false) {
  const parts = rel.split("/");
  return parts.every((_, i) => {
    const folder = i < parts.length - 1 || isDirectory;
    const path = parts.slice(0, i + 1).join("/");
    return !ig.ignores(folder ? `${path}/` : path);
  });
}

export interface WalkedFile {
  /** Path relative to the walk root, always using POSIX separators. */
  relPath: string;
  content: Buffer;
}

/**
 * Recursively yields files inside `root`, honoring an `ignore` instance.
 * - A symbolic link to a file is yielded as that file; links to folders and
 *   broken links are skipped. The Square Cloud CLI zips the same way.
 * - Directory checks pass a trailing slash to `ignore.ignores()` so that
 *   patterns like `node_modules/` prune the whole subtree.
 */
export async function* walkDir(
  root: string,
  ig: Ignore,
  prefix = "",
): AsyncGenerator<WalkedFile> {
  const entries = await readdir(root, { withFileTypes: true });
  for (const entry of entries) {
    const absolute = `${root}${sep}${entry.name}`;
    const isFile = entry.isSymbolicLink()
      ? await stat(absolute).then(
          (target) => target.isFile(),
          () => false,
        )
      : entry.isFile();
    const isDirectory = !entry.isSymbolicLink() && entry.isDirectory();
    if (!isFile && !isDirectory) continue;

    const rel = prefix ? posix.join(prefix, entry.name) : entry.name;
    if (ig.ignores(isDirectory ? `${rel}/` : rel)) continue;

    if (isDirectory) yield* walkDir(absolute, ig, rel);
    else yield { relPath: rel, content: await readFile(absolute) };
  }
}
