import type { AccountPanelState } from "@/webview/protocol";
import { SIDEBAR_STRINGS } from "@/views/sidebar/strings";

import type { Handlers, PanelContext } from "./panel-manager";

/**
 * The account overview's host side. The panel shows what the sidebar shows
 * for Personal, on a whole editor tab: it is sent that same state whenever
 * the sidebar's changes, and its actions are the sidebar's own handlers, so
 * nothing new is asked of the API.
 */
export function accountPanel({
  extension,
  panel,
  post,
}: PanelContext): Handlers {
  const { sidebar } = extension.views;
  panel.title = "Square Cloud";

  const send = () => {
    const state: Partial<AccountPanelState> = { overview: sidebar.overview() };
    post(state);
  };
  const subscription = sidebar.onDidChange(send);
  panel.onDidDispose(() => subscription.dispose());

  const { refresh, open, run, link } = sidebar.handlers;
  return {
    /** The page is up (first load, or again after a reload): its state. */
    watch: async () => send(),
    refresh,
    open,
    run,
    link,
  };
}

/** Every string the overview's webview reads: the sidebar's, and its own. */
export const ACCOUNT_STRINGS = [
  ...SIDEBAR_STRINGS,
  "account.allClear",
  "account.offline",
  "account.ofPlan",
  "account.online",
  "account.personal",
  "app.deploys.status",
  "app.files.name",
  "command.refresh",
  "panel.actions",
  "panel.metrics.cpu",
  "panel.metrics.updated",
];
