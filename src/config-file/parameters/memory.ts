import * as vscode from "vscode";

import type { ConfigFileParameter } from "@/types/config-file";
import { t } from "@/lib/l10n";
import { createDiagnostic } from "@/lib/utils/diagnostic";

export const memorySuggestions = [
  256, 512, 1024, 2048, 4096, 8192, 16384, 32768,
];

function legibleMemory(memory: number) {
  if (memory < 1024) return `${memory}MB`;
  if (memory < 1048576) return `${Math.floor(memory / 1024)}GB`;
  return memory.toString();
}

export const MEMORY = {
  required: true,
  docs: () => t("configFile.hover.memory"),
  /**
   * This function is used to autocomplete the memory value in the config file.
   */
  autocomplete(document, position) {
    const content = document.getText();
    const keys = new Set(
      content.split(/\r?\n/g).map((line) => {
        return line.split("=")[0]?.trim();
      }),
    );

    return memorySuggestions
      .filter((memory) => (keys.has("SUBDOMAIN") ? memory >= 512 : true))
      .map((memory, i) => {
        const completion = new vscode.CompletionItem(
          `${legibleMemory(memory)}`,
          vscode.CompletionItemKind.EnumMember,
        );

        completion.insertText = memory.toString();
        completion.sortText = String.fromCharCode(97 + i);
        completion.preselect = memory === 512;
        completion.range = document.getWordRangeAtPosition(
          position,
          /(?<=MEMORY=).*/,
        );

        return completion;
      });
  },
  // The range is the platform's rule (platform.ts); the plan's free memory
  // needs the account, which only the editor has.
  validation(_keys, value, line, diagnostics, document, extension) {
    const inserted = Number(Number(value).toFixed(0)); // as the platform reads it
    const available = extension.store.value.user?.plan.memory.available;

    if (
      typeof available === "number" &&
      !Number.isNaN(inserted) &&
      inserted > available
    ) {
      // Create diagnostic message
      const diagnostic = createDiagnostic(
        document,
        line,
        t("configFile.error.unavailable.memory.message"),
      );

      // Insert url to upgrade plan
      diagnostic.code = {
        value: t("configFile.error.unavailable.memory.code"), // Link text
        target: vscode.Uri.parse("https://squarecloud.app/pay?state=upgrade"), // Link to upgrade plan
      };

      diagnostics.push(diagnostic);
    }
  },
} satisfies ConfigFileParameter;
