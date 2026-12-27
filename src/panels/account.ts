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

  /** The overview the page has, as JSON: the same one isn't sent twice. */
  let sent: string | undefined;
  const send = () => {
    const state: Partial<AccountPanelState> = { overview: sidebar.overview() };
    const json = JSON.stringify(state);
    if (json === sent) return;
    sent = json;
    post(state);
  };
  // A hidden tab is sent nothing: it catches up when it shows again.
  const subscription = sidebar.onDidChange(() => {
    if (panel.visible) send();
  });
  const viewState = panel.onDidChangeViewState(() => {
    if (!panel.visible) return;
    send();
    sidebar.shown();
  });
  panel.onDidDispose(() => {
    subscription.dispose();
    viewState.dispose();
  });

  const { refresh, open, run, link } = sidebar.handlers;
  return {
    /** The page is up (first load, or again after a reload): its state. */
    watch: async () => {
      sent = undefined;
      send();
      sidebar.shown();
    },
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
