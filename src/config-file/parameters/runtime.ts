import * as vscode from "vscode";

import type { ConfigFileParameter } from "@/types/config-file";
import { RUNTIMES } from "@/config-file/platform";
import { t } from "@/lib/l10n";

export const RUNTIME = {
  required: false,
  docs: () => t("configFile.hover.runtime", { VALUES: RUNTIMES.join(", ") }),
  autocomplete(document, position) {
    return RUNTIMES.map((value, i) => {
      const item = new vscode.CompletionItem(
        value,
        vscode.CompletionItemKind.EnumMember,
      );
      item.range = document.getWordRangeAtPosition(position, /(?<=RUNTIME=).*/);
      item.sortText = String.fromCharCode(97 + i);
      return item;
    });
  },
} satisfies ConfigFileParameter;
