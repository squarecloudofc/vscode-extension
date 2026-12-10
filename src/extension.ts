import type { ExtensionContext } from "vscode";

import { SquareCloudExtension } from "@/managers/extension";
import { stopAllStreams } from "@/panels/app";

export function activate(context: ExtensionContext): void {
  context.subscriptions.push(new SquareCloudExtension(context));
}

/**
 * VS Code calls this, then disposes `context.subscriptions`. Panels outlive
 * both (they are restored on the next start), so their streams end here.
 */
export function deactivate(): void {
  stopAllStreams(true);
}
