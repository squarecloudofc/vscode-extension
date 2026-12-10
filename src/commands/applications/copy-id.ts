import { env, window } from "vscode";

import { t } from "@/lib/l10n";
import { ApplicationCommand } from "@/structures/application/command";

export const copyIdEntry = new ApplicationCommand(
  "copyIdEntry",
  async (_extension, { application }) => {
    await env.clipboard.writeText(application.id);
    // A copy needs no notification: the status bar says it for two seconds.
    window.setStatusBarMessage(t("copy.copiedId"), 2000);
  },
);
