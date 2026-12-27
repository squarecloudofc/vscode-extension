import type { ComponentChildren } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";

import type { NeedsYou, SidebarItem, SidebarState } from "../protocol";
import {
  Alert,
  Badge,
  Button,
  EmptyState,
  IconButton,
  Input,
  Menu,
  type MenuEntry,
  type SceneName,
  Skeleton,
  StatusDot,
  type Tone,
  UsageBar,
} from "../components";
import { Icon, Logo } from "../components/icon";
import { type IconName, NAV_ICON } from "../icons";
import { locale, t } from "../l10n";
import { cx } from "../lib/cx";
import { formatBytes, formatBytesParts, formatTime } from "../lib/format";
import { call, persist, persisted } from "../rpc";
import { SignIn } from "./sign-in";

// The sidebar: the index of the account. Each row opens its panel; the
// lifecycle actions sit on the row, the rest in its ⋯ menu. Every action is
// one of the extension's commands, run by name on the host (src/views/sidebar).
// The account overview panel (views/account.tsx) draws the same state on a
// whole tab, with the pieces this file exports.

export type Kind = "app" | "database";
type Action = "start" | "stop" | "restart";
type Account = NonNullable<SidebarState["account"]>;

/**
 * A section lists this many rows, then "Show all". It never pages: a
 * stopped application on a second page was one nobody saw.
 */
const SHOWN = 20;

const LIFECYCLE: Record<Kind, Partial<Record<Action, string>>> = {
  app: { start: "startEntry", stop: "stopEntry", restart: "restartEntry" },
  database: { start: "startDatabase", stop: "stopDatabase" },
};

export const run = (command: string, id?: string) =>
  call("run", { command, id });
/** "1.2 / 4 GB": the unit once when both share it, as on the site. */
export function ramOf(used: number, limit: number): string {
  const [a, b] = [used, limit].map((mb) =>
    formatBytesParts(mb * 1024 ** 2, locale(), 1),
  );
  return !used || a.unit === b.unit
    ? `${used ? a.value : 0} / ${b.value} ${b.unit}`
    : `${a.value} ${a.unit} / ${b.value} ${b.unit}`;
}
export const clock = (ms: number) => formatTime(ms, locale());

export function Sidebar({ state }: { state: SidebarState | undefined }) {
  if (state?.signIn) return <SignIn state={state.signIn} />;
  if (state?.account) return <Overview account={state.account} state={state} />;
  if (!state?.problem) return <Loading />;
  return (
    <main class="side">
      <Problem problem={state.problem} />
      <Footer service={state.service} />
    </main>
  );
}

function Overview({
  state,
  account,
}: {
  state: SidebarState;
  account: Account;
}) {
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();
  const match = (item: SidebarItem) =>
    !q || item.name.toLowerCase().includes(q) || item.id.includes(q);
  const apps = state.apps.filter(match);
  const databases = state.databases.filter(match);
  const personal = state.workspace === null;
  const empty = !state.apps.length && !state.databases.length;
  const locked = state.workspaces.find((w) => w.id === state.workspace)?.locked;

  return (
    <main class="side">
      {state.problem ? (
        <Stale at={state.updatedAt} kind={state.problem.kind} />
      ) : null}
      <AccountHeader account={account} />
      <Needs needs={state.needs} />
      {state.mcpReconnect ? <McpHint /> : null}
      <div class="side__tools">
        <Workspaces state={state} />
        {empty ? null : (
          <Input
            aria-label={t("sidebar.filter")}
            icon="magnifying-glass"
            onInput={(event) => setQuery(event.currentTarget.value)}
            placeholder={t("sidebar.filter")}
            spellcheck={false}
            type="search"
            value={query}
          />
        )}
      </div>

      {empty ? (
        <Empty account={account} locked={locked} personal={personal} />
      ) : q && !apps.length && !databases.length ? (
        <p class="side__note">
          {t("sidebar.noMatch", { QUERY: query.trim() })}
        </p>
      ) : (
        <>
          {apps.length || !q ? (
            <Section
              add={
                personal
                  ? {
                      command: "uploadApplication",
                      label: t("command.uploadApplication"),
                    }
                  : undefined
              }
              icon={NAV_ICON.applications}
              items={apps}
              key={`apps:${q}`}
              kind="app"
              title={t("view.apps.title")}
            >
              <p class="side__note">
                {t("sidebar.noApps")}{" "}
                <button
                  class="link-button"
                  onClick={() => run("uploadApplication")}
                  type="button"
                >
                  {t("dashboard.empty.upload")}
                </button>
              </p>
            </Section>
          ) : null}
          {personal && (databases.length || !q) ? (
            <Section
              add={{
                command: "createDatabase",
                label: t("command.createDatabase"),
              }}
              icon={NAV_ICON.databases}
              items={databases}
              key={`databases:${q}`}
              kind="database"
              title={t("view.databases.title")}
            >
              <p class="side__note">
                {t("dashboard.noDatabases")}{" "}
                <button
                  class="link-button"
                  onClick={() => run("createDatabase")}
                  type="button"
                >
                  {t("command.createDatabase")}
                </button>
              </p>
            </Section>
          ) : null}
        </>
      )}

      {personal && state.blob ? <Blob blob={state.blob} /> : null}
      <Footer service={state.service} />
    </main>
  );
}

function AccountHeader({ account }: { account: Account }) {
  const { ramUsed: used, ramLimit: limit } = account;
  return (
    <section class="side__account">
      <div class="side__who">
        {/* The name opens the account overview, as the status bar does. */}
        <button
          aria-label={`${account.name}. ${t("command.openAccount")}`}
          class="side__user"
          onClick={() => call("open", { kind: "account", id: "account" })}
          title={t("command.openAccount")}
          type="button"
        >
          {account.name}
        </button>
        {account.plan ? (
          <Badge class="side__plan" size="sm" tier={account.plan}>
            {account.plan}
          </Badge>
        ) : null}
      </div>
      <div class="side__ram">
        <span class="label">{t("dashboard.ramUsed")}</span>
        <span class="mono">
          {limit ? ramOf(used, limit) : t("dashboard.ramUnavailable")}
        </span>
      </div>
      {limit ? <UsageBar percent={(used / limit) * 100} /> : null}
    </section>
  );
}

/**
 * "Needs you": there only when something does. Your favorites that stopped,
 * each with Start in place, then a plan about to end. The host counts them
 * (src/lib/needs.ts), so the activity bar's badge and the status bar say
 * the same number.
 */
export function Needs({ needs }: { needs: NeedsYou | undefined }) {
  const plan = needs?.planDays;
  const count = (needs?.stopped.length ?? 0) + (plan === undefined ? 0 : 1);
  if (!needs || !count) return null;
  return (
    <section aria-label={t("needs.title")} class="needs">
      <h2 class="label needs__title">
        {t("needs.title")}
        <span class="mono">{count}</span>
      </h2>
      <ul>
        {needs.stopped.map((app) => (
          <NeedsApp app={app} key={app.id} />
        ))}
        {plan === undefined ? null : (
          <li>
            <StatusDot label={null} pulse={false} tone="amber" />
            <span class="needs__text">
              {t("needs.plan", {
                // "in 5 days", "tomorrow", "today".
                WHEN: new Intl.RelativeTimeFormat(locale(), {
                  numeric: "auto",
                }).format(plan, "day"),
              })}
            </span>
            <Button
              onClick={() => call("link", { key: "dashboard" })}
              size="xs"
              variant="secondary"
            >
              {t("needs.renew")}
              <Icon name="arrow-square-out" size={12} />
            </Button>
          </li>
        )}
      </ul>
    </section>
  );
}

function NeedsApp({ app }: { app: NeedsYou["stopped"][number] }) {
  const row = useLifecycle({ ...app, type: "", status: "offline" }, "app");
  return (
    <li>
      <StatusDot label={null} tone={row.tone} />
      <button
        class="link-button needs__name"
        onClick={() => call("open", { kind: "app", id: app.id })}
        title={app.name}
        type="button"
      >
        {app.name}
      </button>
      <span class="needs__text">{row.label}</span>
      <Button
        busy={row.pending}
        icon="play"
        onClick={row.act("start")}
        size="xs"
        variant="secondary"
      >
        {t("command.start")}
      </Button>
    </li>
  );
}

/**
 * The key can't reach Square Cloud's tools in agent mode: one line that
 * says how to get them, until it's dismissed (remembered by this view).
 */
function McpHint() {
  const [hidden, setHidden] = useState(
    () => persisted<{ mcpHint?: boolean }>().mcpHint === false,
  );
  if (hidden) return null;
  return (
    <div class="side__hint">
      <Icon name="terminal-window" size={14} />
      <button
        class="link-button side__hint-text"
        onClick={() => run("setApiKey")}
        type="button"
      >
        {t("sidebar.mcp.action")}
      </button>
      <IconButton
        icon="x"
        label={t("panel.dismiss")}
        onClick={() => {
          persist({ mcpHint: false });
          setHidden(true);
        }}
      />
    </div>
  );
}

/** Personal, then each workspace; the choice filters the lists and persists. */
function Workspaces({ state }: { state: SidebarState }) {
  const selected = state.workspaces.find((w) => w.id === state.workspace);
  const pick = (id: string | null) => () => void call("workspace", { id });
  const items: MenuEntry[] = [
    {
      label: t("sidebar.workspace.personal"),
      icon: selected ? undefined : "check",
      onSelect: pick(null),
    },
    ...state.workspaces.map((workspace) => ({
      label: workspace.name,
      icon:
        workspace === selected
          ? ("check" as const)
          : workspace.locked
            ? ("lock-simple" as const)
            : undefined,
      onSelect: pick(workspace.id),
    })),
    "separator",
    ...(selected
      ? [
          {
            label: t("sidebar.workspace.open"),
            icon: "arrow-square-out" as const,
            onSelect: () =>
              void call("open", { kind: "workspace", id: selected.id }),
          },
        ]
      : []),
    {
      label: t("command.createWorkspace"),
      icon: "plus",
      onSelect: () => run("createWorkspace"),
    },
    {
      label: t("sidebar.workspace.invite"),
      icon: "copy",
      onSelect: () => run("generateInviteCode"),
    },
    ...(selected
      ? [
          selected.owner
            ? {
                label: t("command.deleteWorkspace"),
                icon: "trash" as const,
                danger: true,
                onSelect: () => run("deleteWorkspace", selected.id),
              }
            : {
                label: t("command.leaveWorkspace"),
                icon: "sign-out" as const,
                danger: true,
                onSelect: () => run("leaveWorkspace", selected.id),
              },
        ]
      : []),
  ];
  return (
    <Menu
      align="start"
      items={items}
      label={t("sidebar.workspace.label")}
      text={
        <>
          <Icon name={NAV_ICON.workspaces} />
          <span class="side__workspace">
            {selected?.name ?? t("sidebar.workspace.personal")}
          </span>
        </>
      }
    />
  );
}

function Section({
  kind,
  title,
  icon,
  items,
  add,
  children,
}: {
  kind: Kind;
  title: string;
  icon: IconName;
  items: SidebarItem[];
  /** The "+" beside the title: the command that makes one more. */
  add?: { command: string; label: string };
  /** What an empty section says instead. */
  children: ComponentChildren;
}) {
  const [all, setAll] = useState(false);
  const list = useRef<HTMLUListElement>(null);
  const shown = all ? items : items.slice(0, SHOWN);
  // "Show all" is gone once pressed: focus goes on to the first new row.
  useEffect(() => {
    if (all)
      list.current
        ?.querySelectorAll<HTMLElement>(".side-row__open")
        [SHOWN]?.focus();
  }, [all]);
  return (
    <section class="side__section">
      <div class="side__head">
        <h2 class="label side__heading">
          <Icon name={icon} size={14} />
          {title}
          <span class="side__count mono">{items.length}</span>
        </h2>
        {add ? (
          <IconButton
            icon="plus"
            label={add.label}
            onClick={() => run(add.command)}
          />
        ) : null}
      </div>
      {items.length ? (
        <ul class="side__list" ref={list}>
          {shown.map((item) => (
            <Row item={item} key={item.id} kind={kind} />
          ))}
        </ul>
      ) : (
        children
      )}
      {shown.length < items.length ? (
        <button
          class="link-button side__all"
          onClick={() => setAll(true)}
          type="button"
        >
          {t("sidebar.showAll", { COUNT: items.length })}
        </button>
      ) : null}
    </section>
  );
}

/**
 * A row's status in words and colour, the action it is waiting on, and the
 * actions it offers now. The overview's tables and "Needs you" share it.
 */
export function useLifecycle(item: SidebarItem, kind: Kind) {
  // Clicked and not yet reflected by the status: amber, in words. It holds
  // until the status flips, or 3 s after the action answered (a restart
  // never flips; a refused start is reported by the host).
  const [pending, setPending] = useState<{ action: Action; from: string }>();
  useEffect(() => {
    if (pending && item.status !== pending.from) setPending(undefined);
  }, [item.status, pending]);

  const act = (action: Action) => () => {
    const command = LIFECYCLE[kind][action];
    if (!command) return;
    const mine = { action, from: item.status };
    setPending(mine);
    void run(command, item.id).finally(() =>
      // Only its own: a second action clicked meanwhile keeps its state.
      setTimeout(
        () => setPending((now) => (now === mine ? undefined : now)),
        action === "restart" ? 0 : 3000,
      ),
    );
  };

  const [tone, label] = pending
    ? (["amber", PENDING[pending.action]()] as const)
    : STATUS[item.status]();

  const quick: { action: Action; icon: IconName; label: string }[] =
    item.status === "online"
      ? [
          ...(kind === "app"
            ? [
                {
                  action: "restart" as const,
                  icon: "arrow-clockwise" as const,
                  label: t("command.restart"),
                },
              ]
            : []),
          { action: "stop", icon: "square", label: t("command.stop") },
        ]
      : item.status === "offline"
        ? [{ action: "start", icon: "play", label: t("command.start") }]
        : [
            { action: "start", icon: "play", label: t("command.start") },
            { action: "stop", icon: "square", label: t("command.stop") },
          ];

  return { pending: Boolean(pending), act, tone, label, quick };
}

/** A row's quick actions and its ⋯ menu, as the sidebar and the overview draw them. */
export function RowActions({
  item,
  kind,
  row,
}: {
  item: SidebarItem;
  kind: Kind;
  row: ReturnType<typeof useLifecycle>;
}) {
  return (
    <>
      {row.quick.map((entry) => (
        <IconButton
          disabled={row.pending}
          icon={entry.icon}
          key={entry.action}
          label={entry.label}
          onClick={row.act(entry.action)}
        />
      ))}
      <Menu
        items={kind === "app" ? appMenu(item, row.act) : databaseMenu(item)}
        label={t("dashboard.more")}
      />
    </>
  );
}

function Row({ item, kind }: { item: SidebarItem; kind: Kind }) {
  const row = useLifecycle(item, kind);
  const usage =
    !row.pending && item.status === "online" && item.cpu
      ? `${item.cpu} · ${shortRam(item.ram)}`
      : undefined;
  return (
    <li class="side-row">
      <button
        class="side-row__open"
        onClick={() => call("open", { kind, id: item.id })}
        title={item.name}
        type="button"
      >
        {/* The square leads the row and never moves, so it reads while the
            pointer is on the row. Its word is said once: hidden beside the
            usage numbers, or in their place when there are none. */}
        <StatusDot
          label={
            usage ? <span class="visually-hidden">{row.label}</span> : null
          }
          tone={row.tone}
        />
        <Logo kind={kind} value={item.type} />
        <span class="side-row__name">
          <span class="side-row__label">{item.name}</span>
          {item.favorite ? (
            <Icon class="side-row__star" fill name="star" size={12} />
          ) : null}
        </span>
        {usage ? (
          <span class="side-row__meta mono">{usage}</span>
        ) : (
          <span class={cx("side-row__meta", "status", `status--${row.tone}`)}>
            {row.label}
          </span>
        )}
      </button>
      <div class="side-row__actions">
        <RowActions item={item} kind={kind} row={row} />
      </div>
    </li>
  );
}

/** "120.4MB" from the API as "120 MB" ("120 Mo" in fr): whole megabytes fit the row. */
export const shortRam = (ram = "") =>
  ram.replace(/^([\d.]+)\s*MB$/i, (_, mb: string) =>
    formatBytes(Math.round(Number(mb)) * 1024 ** 2, locale(), 1),
  );

export const STATUS: Record<
  SidebarItem["status"],
  () => readonly [Tone, string]
> = {
  online: () => ["green", t("dashboard.online")],
  offline: () => ["red", t("dashboard.offline")],
  unknown: () => ["muted", t("serviceStatus.unknown")],
};

const PENDING: Record<Action, () => string> = {
  start: () => t("dashboard.pending.start"),
  stop: () => t("dashboard.pending.stop"),
  restart: () => t("dashboard.pending.restart"),
};

/**
 * What a row's ⋯ offers: the lifecycle, the two tabs people open most,
 * Commit (the file picker, without opening the panel first), and the few
 * account-side actions, with the way to the application in the dashboard.
 * Everything else lives in the panel, which a click on the row opens.
 */
function appMenu(
  item: SidebarItem,
  act: (action: Action) => () => void,
): MenuEntry[] {
  const entry = (
    command: string,
    label: string,
    icon?: IconName,
    danger?: boolean,
  ): MenuEntry => ({
    label,
    icon,
    danger,
    onSelect: () => run(command, item.id),
  });
  const tab = (id: string, label: string, icon: IconName): MenuEntry => ({
    label,
    icon,
    onSelect: () => call("open", { kind: "app", id: item.id, tab: id }),
  });
  // As the row's own buttons: start what isn't running, restart and stop
  // what is; an unknown status gets start and stop.
  const lifecycle: MenuEntry[] = [];
  if (item.status !== "online")
    lifecycle.push({
      label: t("command.start"),
      icon: "play",
      onSelect: act("start"),
    });
  if (item.status === "online")
    lifecycle.push({
      label: t("command.restart"),
      icon: "arrow-clockwise",
      onSelect: act("restart"),
    });
  if (item.status !== "offline")
    lifecycle.push({
      label: t("command.stop"),
      icon: "square",
      onSelect: act("stop"),
    });
  return [
    ...lifecycle,
    "separator",
    tab("logs", t("panel.tab.logs"), NAV_ICON.logs),
    tab("variables", t("panel.tab.variables"), NAV_ICON.env),
    entry("commitEntry", t("command.commit"), "upload-simple"),
    "separator",
    entry("copyIdEntry", t("command.copyId"), "copy"),
    item.favorite
      ? entry("unfavoriteEntry", t("command.unfavoriteEntry"), "star")
      : entry("favoriteEntry", t("command.favoriteEntry"), "star"),
    entry("openEntry", t("command.open"), "arrow-square-out"),
    "separator",
    entry("deleteEntry", t("command.delete"), "trash", true),
  ];
}

function databaseMenu(item: SidebarItem): MenuEntry[] {
  return [
    {
      label: t("panel.tab.metrics"),
      icon: NAV_ICON.metrics,
      onSelect: () => run("databaseMetrics", item.id),
    },
    {
      label: t("database.certDownload"),
      icon: "download-simple",
      onSelect: () => run("downloadDatabaseCertificate", item.id),
    },
    "separator",
    {
      label: t("database.delete"),
      icon: "trash",
      danger: true,
      onSelect: () => run("deleteDatabase", item.id),
    },
  ];
}

function Blob({ blob }: { blob: NonNullable<SidebarState["blob"]> }) {
  const objects = new Intl.NumberFormat(locale()).format(blob.objects);
  return (
    <section class="side__section">
      <h2 class="label side__heading">
        <Icon name={NAV_ICON.blob} size={14} />
        Blob
      </h2>
      {/* A row like the ones above: the count where the name goes, the size
          where the usage does. */}
      <ul class="side__list">
        <li class="side-row">
          <button
            class="side-row__open"
            onClick={() => call("open", { kind: "blob", id: "account" })}
            type="button"
          >
            <span class="side-row__blank" />
            <Icon name="folder" size={16} />
            <span class="side-row__name">
              <span class="side-row__label">
                {new Intl.PluralRules(locale()).select(blob.objects) === "one"
                  ? t("sidebar.blob.object", { COUNT: objects })
                  : t("sidebar.blob.objects", { COUNT: objects })}
              </span>
            </span>
            <span class="side-row__meta mono">
              {formatBytes(blob.storage, locale(), 1, 1000)}
            </span>
          </button>
        </li>
      </ul>
    </section>
  );
}

/** Nothing to list yet: the one step that fixes it. */
export function Empty({
  account,
  personal,
  locked,
}: {
  account: Account;
  personal: boolean;
  /** The workspace on screen requires two-step verification first. */
  locked?: boolean;
}) {
  if (locked)
    return (
      <EmptyState
        action={
          <Button onClick={() => call("link", { key: "security" })}>
            {t("problem.twoFactor.action")}
          </Button>
        }
        class="side__empty"
        description={t("apiError.TWO_FACTOR_REQUIRED")}
        scene="lock"
        title={t("problem.twoFactor.title")}
      />
    );
  if (!personal)
    return (
      <EmptyState
        class="side__empty"
        description={t("sidebar.workspaceEmpty.body")}
        scene="apps"
        title={t("sidebar.workspaceEmpty.title")}
      />
    );
  if (!account.ramLimit)
    return (
      <EmptyState
        action={
          <Button onClick={() => call("link", { key: "pricing" })}>
            {t("problem.plan.action")}
          </Button>
        }
        class="side__empty"
        description={t("sidebar.plan.body")}
        scene="plan"
        title={t("dashboard.plan.title")}
      />
    );
  return (
    <EmptyState
      action={
        <div class="side__empty-actions">
          <Button icon="upload-simple" onClick={() => run("uploadApplication")}>
            {t("dashboard.empty.upload")}
          </Button>
          <button
            class="link-button"
            onClick={() => run("createDatabase")}
            type="button"
          >
            {t("command.createDatabase")}
          </button>
        </div>
      }
      class="side__empty"
      description={t("sidebar.empty.body")}
      scene="apps"
      title={t("sidebar.empty.title")}
    />
  );
}

/** Ticks once a second while `until` is ahead. */
function useCountdown(until: number | undefined): number {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!until || until <= Date.now()) return;
    const timer = setInterval(() => {
      setNow(Date.now());
      if (Date.now() >= until) clearInterval(timer);
    }, 1000);
    return () => clearInterval(timer);
  }, [until]);
  return until ? Math.max(0, until - now) : 0;
}

const PROBLEMS: Record<string, () => [string, string]> = {
  offline: () => [t("problem.offline.title"), t("problem.offline.body")],
  rateLimit: () => [t("problem.rateLimit.title"), t("problem.rateLimit.body")],
  outage: () => [t("problem.outage.title"), t("problem.outage.body")],
  session: () => [t("problem.session.title"), t("problem.session.body")],
  error: () => [t("problem.error.title"), t("problem.error.body")],
};

/** What each one draws: a weak signal, a dial for the wait, the key to
 *  connect again. Anything else is the cut way to the data, in red. */
const PROBLEM_SCENE: Record<string, [SceneName, ("warning" | "failed")?]> = {
  offline: ["signal"],
  rateLimit: ["waiting", "warning"],
  session: ["key"],
};

/** The account never loaded: why, and what happens next. */
export function Problem({
  problem,
}: {
  problem: NonNullable<SidebarState["problem"]>;
}) {
  const [title, body] = (PROBLEMS[problem.kind] ?? PROBLEMS.error)();
  const [scene, tone] = PROBLEM_SCENE[problem.kind] ?? ["gone", "failed"];
  const left = useCountdown(problem.retryAt);
  const seconds = Math.ceil(left / 1000);
  return (
    <EmptyState
      action={
        <div class="side__empty-actions">
          {problem.kind === "session" ? (
            <Button onClick={() => run("setApiKey")}>
              {t("command.setApiKey")}
            </Button>
          ) : (
            <Button onClick={() => call("refresh")} variant="secondary">
              {t("setApiKey.panel.retry")}
            </Button>
          )}
          <button
            class="link-button"
            onClick={() => run("showServiceStatus")}
            type="button"
          >
            {t("serviceStatus.title")}
          </button>
        </div>
      }
      class="side__empty"
      description={
        <>
          {body}
          {seconds > 0 ? (
            <span class="side__retry mono" role="timer">
              {t("problem.rateLimit.retryIn", {
                TIME: `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`,
              })}
            </span>
          ) : null}
        </>
      }
      scene={scene}
      title={title}
      tone={tone}
    />
  );
}

/** Loaded before, but the last refresh did not: what's on screen is old. */
export function Stale({
  at,
  kind,
  class: className = "side__stale",
}: {
  at?: number;
  kind: string;
  class?: string;
}) {
  return (
    <Alert
      action={
        <button
          class="link-button"
          onClick={() => call("refresh")}
          type="button"
        >
          {t("setApiKey.panel.retry")}
        </button>
      }
      class={className}
      intent={kind === "offline" ? "info" : "warning"}
    >
      {t("dashboard.stale", { TIME: at ? clock(at) : "—" })}
    </Alert>
  );
}

export const SUMMARY: Record<string, () => [Tone, string]> = {
  online: () => ["green", t("serviceStatus.summary.online")],
  maintenance: () => ["amber", t("serviceStatus.summary.maintenance")],
  degraded: () => ["amber", t("serviceStatus.summary.degraded")],
  unknown: () => ["muted", t("serviceStatus.summary.unknown")],
};

export const INCIDENT_STATUS: Record<string, () => string> = {
  maintenance: () => t("serviceStatus.maintenance"),
  degraded: () => t("serviceStatus.degraded"),
  outage: () => t("serviceStatus.outage"),
  operational: () => t("serviceStatus.online"),
  unknown: () => t("serviceStatus.unknown"),
};

/** The links at the foot of the dashboard's sidebar on the site. */
const FOOTER_LINKS: {
  key: "dashboard" | "docs" | "support";
  label: () => string;
}[] = [
  { key: "dashboard", label: () => t("sidebar.links.dashboard") },
  { key: "docs", label: () => t("sidebar.links.docs") },
  { key: "support", label: () => t("sidebar.links.support") },
];

/** The site's links, then the platform's status with what it lists as open. */
function Footer({ service }: { service: SidebarState["service"] }) {
  const [tone, label] = (
    SUMMARY[service?.summary ?? "unknown"] ?? SUMMARY.unknown
  )();
  return (
    <footer class="side__footer">
      <nav aria-label={t("sidebar.links.label")} class="side__links">
        {FOOTER_LINKS.map((link) => (
          <button
            class="side__link"
            key={link.key}
            onClick={() => call("link", { key: link.key })}
            type="button"
          >
            {link.label()}
          </button>
        ))}
      </nav>
      <button
        aria-label={`${label}. ${t("serviceStatus.openPage")}`}
        class="side__service"
        onClick={() => call("link", { key: "status" })}
        type="button"
      >
        <StatusDot label={label} pulse={false} tone={tone} />
        <Icon name="arrow-square-out" size={12} />
      </button>
      {service?.incidents.length ? (
        <ul class="side__incidents">
          {service.incidents.map((incident) => (
            <li key={incident.title}>
              <span class="side__incident">{incident.title}</span>
              <span class="muted">
                {(
                  INCIDENT_STATUS[incident.status] ?? (() => incident.status)
                )()}
              </span>
            </li>
          ))}
        </ul>
      ) : null}
    </footer>
  );
}

/** The first paint: the account's shape, pulsing for as long as it takes. */
function Loading() {
  return (
    <main aria-busy="true" aria-label={t("generic.loading")} class="side">
      <div class="side__account">
        <Skeleton height={14} width="55%" />
        <Skeleton col={1} height={12} width="80%" />
        <Skeleton col={2} height={8} />
      </div>
      <div class="side__tools">
        <Skeleton height={28} width={120} />
        <Skeleton col={1} height={28} />
      </div>
      <div class="side__skeleton">
        {[0, 1, 2, 3, 4].map((i) => (
          <Skeleton col={i} height={18} key={i} />
        ))}
      </div>
    </main>
  );
}
