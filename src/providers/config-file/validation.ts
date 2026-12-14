import type * as vscode from "vscode";
import { dirname } from "node:path";

import type { SquareCloudExtension } from "@/managers/extension";
import type {
  ConfigFileAllowedParams,
  ConfigFileParameter,
} from "@/types/config-file";
import { ConfigFileParameters } from "@/config-file/parameters";
import {
  type Problem,
  parseConfig,
  platformProblems,
  RUNTIMES,
} from "@/config-file/platform";
import { t } from "@/lib/l10n";
import { createDiagnostic } from "@/lib/utils/diagnostic";
import { included, loadIgnore } from "@/lib/utils/walk-dir";

/** Each refusal of the platform, as the editor words it. */
const MESSAGES: Record<string, (problem: Problem) => string> = {
  missing: ({ key }) => t("configFile.error.missingKey", { key }),
  missing_main: () => t("configFile.error.missing.main"),
  main_name: () => t("configFile.error.invalid.mainName"),
  main_file: ({ data }) => t("configFile.error.invalid.mainFile", data),
  main_type: ({ data }) => t("configFile.error.invalid.mainType", data),
  start: () => t("configFile.error.long.start"),
  memory: ({ data }) => t("configFile.error.invalid.memory", data),
  display_name: () => t("configFile.error.invalid.displayName"),
  description: () => t("configFile.error.long.description"),
  runtime: () =>
    t("configFile.error.invalid.runtime", { VALUES: RUNTIMES.join(", ") }),
  version: () => t("configFile.error.invalid.version"),
  dependency: ({ data }) => t("configFile.error.invalid.dependency", data),
  subdomain: () => t("configFile.error.invalid.subdomain"),
};

/**
 * Sets the document's problems: what the platform would refuse on upload
 * (the same rules the CLI checks before one), then each key's own hints.
 */
export function validateConfigFile(
  extension: SquareCloudExtension,
  document: vscode.TextDocument,
  diagnosticCollection: vscode.DiagnosticCollection,
): void {
  const diagnostics: vscode.Diagnostic[] = [];
  const keys = parseConfig(document.getText(), (key, line) =>
    diagnostics.push(
      createDiagnostic(
        document,
        line,
        t("configFile.error.duplicateKey", { key }),
      ),
    ),
  );

  // An application's own file (squarecloud:) has no folder on this disk.
  const root =
    document.uri.scheme === "file" ? dirname(document.uri.fsPath) : undefined;
  const ig = root === undefined ? undefined : loadIgnore(root);
  const zipped = (rel: string) => !ig || included(ig, rel);
  for (const problem of platformProblems(keys, root, zipped)) {
    const line = keys.get(problem.key)?.line ?? document.lineCount - 1;
    diagnostics.push(
      createDiagnostic(document, line, MESSAGES[problem.code](problem)),
    );
  }

  for (const [key, { line, value }] of keys) {
    const parameter: ConfigFileParameter | undefined =
      ConfigFileParameters[key as ConfigFileAllowedParams];
    parameter?.validation?.(
      keys,
      value,
      line,
      diagnostics,
      document,
      extension,
    );
  }

  diagnosticCollection.set(document.uri, diagnostics);
}
