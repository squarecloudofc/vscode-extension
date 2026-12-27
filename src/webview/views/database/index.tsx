import { useCallback, useEffect, useState } from "preact/hooks";

import {
  Button,
  Menu,
  type MenuEntry,
  StatusDot,
  Tabs,
  Toast,
  Toasts,
  type Tone,
} from "../../components";
import { Logo } from "../../components/icon";
import { PageHead } from "../../components/mosaic";
import { NAV_ICON, type NavIconName } from "../../icons";
import { locale, t } from "../../l10n";
import { engineName } from "../../lib/database";
import { formatBytes } from "../../lib/format";
import { isFinal } from "../../lib/restore";
import { databaseReach } from "../../lib/workspace";
import {
  DATABASE_TABS,
  type DatabaseInfo,
  type DatabaseStatus,
  type DatabaseTab,
  type PanelInit,
} from "../../protocol";
import { call, onHostMessage, persist, RpcError } from "../../rpc";
import { MetricsPanel } from "../shared/metrics";
import {
  Failure,
  PanelSkeleton,
  TaskToast,
  useRpc,
  useTask,
} from "../shared/rpc";
import { RestoreLine, SnapshotsPanel, useRestore } from "../shared/snapshots";
import { OverviewTab } from "./overview";
import { SettingsTab } from "./settings";

// The database panel: identity and start/stop on top, the sections as
// tabs, like the app panel. The host side is src/panels/database.ts. A
// workspace's database shows only what the member's role reaches.

type Action = "start" | "stop";

/** The status is read again this often while the panel is on screen. */
const STATUS_POLL_MS = 15_000;
const MB = 1024 * 1024;

const validTab = (tab: unknown): DatabaseTab =>
  DATABASE_TABS.includes(tab as DatabaseTab)
    ? (tab as DatabaseTab)
    : "overview";

const TABS: Record<DatabaseTab, { icon: NavIconName; label: () => string }> = {
  overview: {
    icon: NAV_ICON.databases,
    label: () => t("panel.tab.overview"),
  },
  metrics: { icon: NAV_ICON.metrics, label: () => t("panel.tab.metrics") },
  snapshots: {
    icon: NAV_ICON.snapshots,
    label: () => t("panel.tab.snapshots"),
  },
  settings: { icon: NAV_ICON.settings, label: () => t("panel.tab.settings") },
};

const ROLE: Record<string, () => string> = {
  owner: () => t("workspace.panel.roles.owner"),
  admin: () => t("workspace.panel.roles.admin"),
  maintain: () => t("workspace.panel.roles.maintain"),
  manager: () => t("workspace.panel.roles.manager"),
  view: () => t("workspace.panel.roles.view"),
};

/**
 * A refused start or stop, said calmly: already so, a restore holding it,
 * or a node that didn't answer in time. Anything else is a Failure.
 */
const CALM: Record<string, () => string> = {
  CONTAINER_ALREADY_STARTED: () => t("database.panel.alreadyStarted"),
  CONTAINER_ALREADY_STOPPED: () => t("database.panel.alreadyStopped"),
  RESTORE_IN_PROGRESS: () => t("database.panel.restoring"),
  ACTION_FAILED: () => t("database.panel.actionFailed"),
};

/**
 * `status`, read now and every 15 s while the panel is visible: the host
 * sends `{visible}` as it changes (a hidden webview keeps running). Read
 * again as soon as it's back on screen.
 */
function useStatus() {
  const [status, setStatus] = useState<DatabaseStatus>();
  const [visible, setVisible] = useState(true);
  const read = useCallback(
    () =>
      call<DatabaseStatus>("status").then(setStatus, () => {
        // The last reading stays on screen; the next one tries again.
      }),
    [],
  );
  useEffect(
    () =>
      onHostMessage((message) => {
        const next = (message as { state?: { visible?: unknown } }).state
          ?.visible;
        if (message.type === "state" && typeof next === "boolean")
          setVisible(next);
      }),
    [],
  );
  useEffect(() => {
    if (!visible) return;
    void read();
    const timer = setInterval(() => void read(), STATUS_POLL_MS);
    return () => clearInterval(timer);
  }, [read, visible]);
  return { status, read };
}

export function DatabasePanel({ state }: { state: PanelInit | undefined }) {
  const [tab, setTabState] = useState<DatabaseTab>(validTab(state?.tab));
  const info = useRpc<DatabaseInfo>("info");
  const { status, read } = useStatus();
  const restore = useRestore(status?.restoring);
  const action = useTask();
  const [pending, setPending] = useState<Action>();
  const [copied, setCopied] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const setTab = (next: DatabaseTab) => {
    setTabState(next);
    persist({ tab: next });
  };

  // `openResource("database", id, tab)` on an open panel sends the tab.
  useEffect(
    () =>
      onHostMessage((message) => {
        const next = (message as { state?: { tab?: unknown } }).state?.tab;
        if (message.type === "state" && typeof next === "string")
          setTabState(validTab(next));
      }),
    [],
  );

  if (info.error && !info.data)
    return (
      <main class="page">
        <Failure
          error={info.error}
          onRetry={info.reload}
          title={t("database.panel.loadError")}
        />
      </main>
    );
  if (!info.data) return <PanelSkeleton />;

  const db = info.data;
  const lang = locale();
  // Snapshots need the data's role, the settings are the owner's alone.
  const reach = databaseReach(db.shared?.role ?? "owner");
  const tabs = DATABASE_TABS.filter((id) =>
    id === "snapshots" ? reach.data : id === "settings" ? reach.owner : true,
  );
  const shown = tabs.includes(tab) ? tab : "overview";
  const running = status?.running;
  const restoring =
    Boolean(status?.restoring) ||
    Boolean(restore.follow && !isFinal(restore.follow.phase));
  const [tone, word]: readonly [Tone, string] = pending
    ? [
        "amber",
        pending === "start"
          ? t("dashboard.pending.start")
          : t("dashboard.pending.stop"),
      ]
    : restoring
      ? ["amber", t("panel.snapshots.restoring")]
      : running === true
        ? ["green", t("dashboard.online")]
        : running === false
          ? ["red", t("dashboard.offline")]
          : ["muted", t("dashboard.unknown")];
  const busy = Boolean(pending) || restoring;

  const act = (next: Action) => {
    setPending(next);
    void action
      .run(() => call("action", { action: next }))
      // Also after a refusal ("already running"): the screen was stale.
      .finally(() => read().finally(() => setPending(undefined)));
  };
  const copyId = () =>
    void call("copy", { text: db.id }).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  const calm =
    action.error instanceof RpcError && Object.hasOwn(CALM, action.error.code)
      ? CALM[action.error.code]
      : undefined;
  const menu: MenuEntry[] = [
    { label: t("command.copyId"), icon: "copy", onSelect: copyId },
    {
      label: t("command.refresh"),
      icon: "arrow-clockwise",
      onSelect: () => {
        info.reload();
        void read();
      },
    },
  ];
  if (reach.owner)
    menu.push("separator", {
      label: t("command.delete"),
      icon: "trash",
      danger: true,
      // Straight to the confirmation, which lives with the settings.
      onSelect: () => {
        setTab("settings");
        setDeleting(true);
      },
    });

  return (
    <main class="page">
      <PageHead>
        <div class="page__identity" data-calm="">
          <span class="page__logo">
            <Logo kind="database" size={24} value={db.type} />
          </span>
          <div class="page__names">
            <div class="row">
              <h1 class="page__title">{db.name}</h1>
              <StatusDot label={word} tone={tone} />
              <RestoreLine restore={restore} />
            </div>
            <p class="page__meta">
              <button
                class="page__id mono"
                onClick={copyId}
                title={t("command.copyId")}
                type="button"
              >
                {copied ? t("app.copied") : db.id}
              </button>
              <span>{engineName(db.type)}</span>
              <span class="mono">{formatBytes(db.ram * MB, lang, 1)}</span>
              {db.shared ? (
                <span>
                  {t("database.panel.sharedIn", {
                    WORKSPACE: db.shared.workspace,
                    ROLE: ROLE[db.shared.role]?.() ?? db.shared.role,
                  })}
                </span>
              ) : null}
            </p>
          </div>
        </div>
        <div class="page__actions" data-calm="">
          {/* One labelled action: Start when it's stopped, else Stop. */}
          {!reach.power ? null : running === false ? (
            <Button
              busy={pending === "start"}
              disabled={busy}
              icon="play"
              onClick={() => act("start")}
              size="xs"
            >
              {t("command.start")}
            </Button>
          ) : (
            <Button
              busy={pending === "stop"}
              disabled={busy || running === undefined}
              icon="square"
              onClick={() => act("stop")}
              size="xs"
              variant="secondary"
            >
              {t("command.stop")}
            </Button>
          )}
          <Menu items={menu} label={t("dashboard.more")} />
        </div>
      </PageHead>

      <Tabs
        items={tabs.map((id) => ({
          id,
          icon: TABS[id].icon,
          label: TABS[id].label(),
        }))}
        label={t("panel.tabs")}
        onChange={(id) => setTab(validTab(id))}
        value={shown}
      />

      {shown === "overview" ? (
        <OverviewTab
          busy={busy}
          held={restoring}
          info={db}
          reach={reach}
          status={status}
        />
      ) : shown === "metrics" ? (
        <MetricsPanel week={db.week} />
      ) : shown === "snapshots" ? (
        <SnapshotsPanel
          canRestore={reach.admin}
          name={db.name}
          restore={restore}
        />
      ) : (
        <SettingsTab
          deleting={deleting}
          held={restoring}
          info={db}
          onDeleting={setDeleting}
          onSaved={info.reload}
        />
      )}
      {/* In the corner, like the app panel's: nothing pushes the tabs down. */}
      <Toasts>
        {calm ? (
          <Toast
            dismiss={{ label: t("panel.dismiss"), onClick: action.clear }}
            title={calm()}
          />
        ) : (
          <TaskToast task={action} />
        )}
      </Toasts>
    </main>
  );
}
