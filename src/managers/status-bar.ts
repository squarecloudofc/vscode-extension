import {
  type Disposable,
  env,
  MarkdownString,
  StatusBarAlignment,
  type StatusBarItem,
  ThemeColor,
  window,
} from "vscode";

import { ExtensionID, LINKS } from "@/lib/constants";
import { t } from "@/lib/l10n";
import { needsCount, needsYou } from "@/lib/needs";
import { type ExtensionStore, selectAndSubscribe } from "@/lib/store";
import { describeCode } from "@/lib/utils/errors";
import { needsLabel } from "@/lib/utils/locale";
import { serviceSummary } from "@/lib/utils/service-status";

import type { SquareCloudExtension } from "./extension";

const OVERVIEW = `${ExtensionID}.openAccount`;
const REFRESH = `${ExtensionID}.refreshCache`;
const SERVICE = `${ExtensionID}.showServiceStatus`;
const CONNECT = `${ExtensionID}.setApiKey`;

/**
 * Lightweight status bar item that surfaces extension state at a glance —
 * loading, sign in, offline, rate-limited, or how many apps are online
 * ("8/12 online") — with the detail and the next step in its tooltip. It
 * takes the warning look only when something needs the user ("· 1 needs
 * you", as the sidebar's strip and the activity bar's badge count it) or the
 * platform is in maintenance or degraded; an unknown service status is
 * "couldn't check" in the tooltip, never an error look. With an account,
 * clicking it opens the account overview.
 *
 * Subscribes per slice so the render only runs when something it actually
 * displays changed.
 */
export class StatusBarManager implements Disposable {
  private readonly item: StatusBarItem;
  private readonly disposables: Disposable[] = [];
  /** What the item shows: a refresh that changes none of it writes nothing. */
  private shown = "";

  constructor(private readonly extension: SquareCloudExtension) {
    this.item = window.createStatusBarItem(StatusBarAlignment.Right, 100);
    this.item.name = "Square Cloud";
    this.item.show();
    this.disposables.push(this.item);

    const onChange = () => this.render();
    this.disposables.push(
      selectAndSubscribe((s) => s.applications, onChange),
      selectAndSubscribe((s) => s.statuses, onChange),
      selectAndSubscribe((s) => s.favorited, onChange),
      selectAndSubscribe((s) => s.user, onChange),
      selectAndSubscribe((s) => s.appsLoaded, onChange),
      selectAndSubscribe((s) => s.serviceStatus, onChange),
      selectAndSubscribe((s) => s.problem, onChange),
    );
  }

  private render(): void {
    const state = this.extension.store.value;
    const { appsLoaded, serviceStatus, user, problem } = state;
    const summary = serviceSummary(serviceStatus);

    let command = user ? OVERVIEW : REFRESH;
    let warning = false;
    let text: string;

    if (!user && !appsLoaded) {
      text = "$(sync~spin) Square Cloud";
    } else if (problem?.kind === "offline") {
      text = "$(debug-disconnect) Square Cloud";
    } else if (problem?.kind === "rateLimit") {
      text = "$(watch) Square Cloud";
    } else if (!user && !problem) {
      // An invitation, not a warning: no background.
      text = `$(key) ${t("statusBar.signIn")}`;
      command = CONNECT;
    } else if (!user) {
      text = "$(warning) Square Cloud";
    } else {
      const needs = needsCount(needsYou(state));
      warning =
        needs > 0 || summary === "maintenance" || summary === "degraded";
      const total = state.applications.size;
      const parts = [
        total
          ? t("statusBar.count", {
              ONLINE: String(online(state)),
              TOTAL: String(total),
            })
          : "Square Cloud",
      ];
      // The tooltip lists what needs the user and what the status page says.
      if (needs) parts.push(needsLabel(needs));
      text = `$(${warning ? "warning" : "cloud"}) ${parts.join(" · ")}`;
    }

    // Every write goes to the window, also one that changes nothing.
    const tooltip = this.tooltip(state);
    const shown = [text, command, warning, tooltip.value].join("\n");
    if (shown === this.shown) return;
    this.shown = shown;
    this.item.text = text;
    this.item.command = command;
    this.item.tooltip = tooltip;
    this.item.backgroundColor = warning
      ? new ThemeColor("statusBarItem.warningBackground")
      : undefined;
  }

  /** Who is connected, what runs, how the platform is, and what to do next. */
  private tooltip(state: ExtensionStore): MarkdownString {
    const { appsLoaded, serviceStatus, user, problem } = state;
    const md = new MarkdownString("**Square Cloud**\n\n", true);
    md.isTrusted = { enabledCommands: [OVERVIEW, REFRESH, SERVICE, CONNECT] };

    if (!user && !appsLoaded) return md.appendText(t("generic.loading"));
    if (!user && !problem) return md.appendMarkdown(t("view.welcome"));

    const line = (icon: string, text: string) =>
      md.appendMarkdown(`$(${icon}) `).appendText(text).appendMarkdown("  \n");

    if (user) {
      line("account", `${user.name} · ${user.plan.name}`);
      line(
        "vm-running",
        t("statusBar.online", {
          ONLINE: String(online(state)),
          TOTAL: String(state.applications.size),
        }),
      );
      const needs = needsYou(state);
      for (const app of needs.stopped)
        line("star-full", `${app.name} · ${t("dashboard.offline")}`);
      if (needs.planDays !== undefined)
        line(
          "calendar",
          t("needs.plan", {
            WHEN: new Intl.RelativeTimeFormat(env.language, {
              numeric: "auto",
            }).format(needs.planDays, "day"),
          }),
        );
    }
    const summary = serviceSummary(serviceStatus);
    line(SUMMARY_ICON[summary], SUMMARY[summary]());
    for (const incident of serviceStatus?.incidents ?? []) {
      line("dash", `${incident.title} · ${incidentStatus(incident.status)}`);
    }
    if (problem) {
      const icon =
        problem.kind === "offline"
          ? "debug-disconnect"
          : problem.kind === "rateLimit"
            ? "watch"
            : "error";
      line(icon, describeCode(problem.code));
    }

    return md
      .appendMarkdown("\n")
      .appendMarkdown(
        [
          ...(user
            ? [
                `[$(dashboard) ${t("command.openAccount")}](command:${OVERVIEW})`,
              ]
            : []),
          `[$(refresh) ${t("command.refresh")}](command:${REFRESH})`,
          `[$(pulse) ${t("serviceStatus.title")}](command:${SERVICE})`,
          `[$(link-external) ${t("upload.openDashboard")}](${LINKS.dashboard})`,
        ].join(" · "),
      );
  }

  dispose(): void {
    for (const d of this.disposables) d.dispose();
  }
}

const SUMMARY = {
  online: () => t("serviceStatus.summary.online"),
  maintenance: () => t("serviceStatus.summary.maintenance"),
  degraded: () => t("serviceStatus.summary.degraded"),
  unknown: () => t("serviceStatus.summary.unknown"),
};

const SUMMARY_ICON = {
  online: "pass",
  maintenance: "warning",
  degraded: "warning",
  unknown: "question",
};

function incidentStatus(status: string): string {
  switch (status) {
    case "maintenance":
      return t("serviceStatus.maintenance");
    case "degraded":
      return t("serviceStatus.degraded");
    case "outage":
      return t("serviceStatus.outage");
    case "operational":
      return t("serviceStatus.online");
    default:
      return t("serviceStatus.unknown");
  }
}

/** Own apps only: a workspace app's status can sit in the store too. */
function online(state: ExtensionStore): number {
  return Array.from(state.applications.keys()).filter(
    (id) => state.statuses.get(id)?.running,
  ).length;
}
