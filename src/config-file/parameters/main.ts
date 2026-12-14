import { dirname, isAbsolute, relative } from "node:path";
import * as vscode from "vscode";

import type { ConfigFileKeys, ConfigFileParameter } from "@/types/config-file";
import { AllowedExtensions } from "@/lib/constants";
import { t } from "@/lib/l10n";

// Suggestions only: what MAIN may be is the platform's rule (platform.ts).
const notAllowedFolders = ["/node_modules", "/__pycache__", "/."];

/** RUNTIME with a value (an empty one counts as none, as on the platform). */
const hasRuntime = (keys: ConfigFileKeys) =>
  Boolean(keys.get("RUNTIME")?.value);

export const MAIN = {
  // The platform needs MAIN unless RUNTIME is set: an upload with neither
  // is refused as MISSING_MAIN, as the docs say. START doesn't replace it.
  required: (keys) => !hasRuntime(keys),
  docs: () => t("configFile.hover.main"),
  autocomplete(document, position) {
    /**
     * This function maps all project files relative to the config file
     * and provides them as completion items.
     */
    if (document.uri.scheme !== "file") return [];
    const configFilePath = dirname(document.uri.fsPath);
    const files = vscode.workspace.findFiles(
      `**/*.{${AllowedExtensions}}`,
      "**/{node_modules,__pycache__}/**",
    );

    return files.then((uris) =>
      uris
        // Filtered on the path inside the project, like the validation above:
        // "/." also drops "../" siblings, and a parent folder named "dist"
        // or ".projects" no longer hides every file.
        .map((uri) =>
          relative(configFilePath, uri.fsPath).replaceAll("\\", "/"),
        )
        .filter(
          (relativePath) =>
            !isAbsolute(relativePath) &&
            !`/${relativePath}`.includes("/dist/") &&
            !notAllowedFolders.some((folder) =>
              `/${relativePath}`.includes(folder),
            ),
        )
        .map((relativePath) => {
          // Forward slashes in the label too, or typing "src/" filters every
          // Windows suggestion out.
          const item = new vscode.CompletionItem(
            relativePath,
            vscode.CompletionItemKind.File,
          );
          item.insertText = relativePath;
          item.range = document.getWordRangeAtPosition(
            position,
            /(?<=MAIN=).*/,
          );
          return item;
        }),
    );
  },
} satisfies ConfigFileParameter;
