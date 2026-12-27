import type { ComponentChildren } from "preact";
import { useEffect, useState } from "preact/hooks";

import {
  Button,
  Card,
  type Column,
  Dialog,
  EmptyState,
  IconButton,
  Input,
  Menu,
  Select,
  Skeleton,
  StatusDot,
  Table,
  Tabs,
  Toast,
  Toasts,
} from "../components";
import { Icon, Logo } from "../components/icon";
import { PageHead } from "../components/mosaic";
import { NAV_ICON, type NavIconName } from "../icons";
import { locale, t } from "../l10n";
import { engineName } from "../lib/database";
import { formatBytes, formatDateTime } from "../lib/format";
import {
  addDaysYmd,
  endOfLocalDay,
  isWorkspaceIcon,
  isWorkspaceName,
  MEMBER_MAX_DAYS,
  SHARE_MAX,
  WORKSPACE_ICON_COLORS,
  WORKSPACE_ICON_HUES,
  WORKSPACE_ICON_NAMES,
  ymdOf,
} from "../lib/workspace";
import {
  type PanelInit,
  WORKSPACE_GROUPS,
  WORKSPACE_TABS,
  type WorkspaceGroup,
  type WorkspaceInfo,
  type WorkspaceTab,
} from "../protocol";
import { call, onHostMessage, persist, RpcError } from "../rpc";
import { runtimeName } from "./app/runtime";
import { Failure, TaskToast, useRpc, useTask } from "./shared/rpc";

// The workspace panel: who is in it, with which role, until when; the apps
// and databases shared in it; its name and icon; leaving or deleting it.
// The API decides who may change what (only the owner manages it); the
// screen offers only what applies. The host side is src/panels/workspace.ts.

type Member = WorkspaceInfo["members"][number];
type App = WorkspaceInfo["apps"][number];
type Database = WorkspaceInfo["databases"][number];

const validTab = (tab: unknown): WorkspaceTab =>
  WORKSPACE_TABS.includes(tab as WorkspaceTab)
    ? (tab as WorkspaceTab)
    : "members";

const TABS: Record<WorkspaceTab, { icon: NavIconName; label: () => string }> = {
  members: {
    icon: NAV_ICON.workspaces,
    label: () => t("workspace.panel.members"),
  },
  applications: {
    icon: NAV_ICON.applications,
    label: () => t("workspace.panel.apps"),
  },
  databases: {
    icon: NAV_ICON.databases,
    label: () => t("workspace.panel.databases"),
  },
  settings: { icon: NAV_ICON.settings, label: () => t("panel.tab.settings") },
};

const ROLES: Record<WorkspaceGroup | "owner", () => string> = {
  owner: () => t("workspace.panel.roles.owner"),
  admin: () => t("workspace.panel.roles.admin"),
  maintain: () => t("workspace.panel.roles.maintain"),
  manager: () => t("workspace.panel.roles.manager"),
  view: () => t("workspace.panel.roles.view"),
};
const role = (group: WorkspaceGroup | "owner") => ROLES[group]();

/** What each role can do, as the site words it. */
const REACH: Record<WorkspaceGroup, () => string> = {
  admin: () => t("workspace.panel.group.admin"),
  maintain: () => t("workspace.panel.group.maintain"),
  manager: () => t("workspace.panel.group.manager"),
  view: () => t("workspace.panel.group.view"),
};

/** The same in a few words, under each member's role. */
const CAN: Record<WorkspaceGroup | "owner", () => string> = {
  owner: () => t("workspace.panel.can.owner"),
  admin: () => t("workspace.panel.can.admin"),
  maintain: () => t("workspace.panel.can.maintain"),
  manager: () => t("workspace.panel.can.manager"),
  view: () => t("workspace.panel.can.view"),
};

/** A day with its year: a deadline can be a year away, a member years old. */
const day = (iso: string, lang: string) =>
  new Intl.DateTimeFormat(lang, { dateStyle: "medium" }).format(
    Date.parse(iso),
  );

/** A refusal for want of the owner's rights, said as such. */
const refusal = (error: unknown) =>
  error instanceof RpcError && error.code === "RESOURCE_NOT_ALLOWED"
    ? new Error(t("workspace.panel.ownerOnly"))
    : error;

/** A change that answers the workspace read again. */
const change = async (
  method: string,
  params: object,
  onChange: (next: WorkspaceInfo) => void,
) => {
  try {
    onChange(await call<WorkspaceInfo>(method, params));
  } catch (error) {
    throw refusal(error);
  }
};

/**
 * The workspace's face: the owner's icon in white on its colour, as the
 * site draws it. Without one (or with one newer than this), the section's.
 */
function Avatar({ icon }: { icon: WorkspaceInfo["icon"] }) {
  return isWorkspaceIcon(icon) ? (
    <span
      class="ws-avatar"
      style={{ "--hue": String(WORKSPACE_ICON_HUES[icon.color]) }}
    >
      <Icon name={icon.name} size={20} />
    </span>
  ) : (
    <Icon name={NAV_ICON.workspaces} size={20} />
  );
}

export function WorkspacePanel({ state }: { state: PanelInit | undefined }) {
  const [tab, setTabState] = useState<WorkspaceTab>(validTab(state?.tab));
  const info = useRpc<WorkspaceInfo>("info");
  const invite = useTask();
  const [code, setCode] = useState<string>();
  const [copied, setCopied] = useState(false);
  const [leaving, setLeaving] = useState(false);

  const setTab = (next: WorkspaceTab) => {
    setTabState(next);
    persist({ tab: next });
  };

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
          title={t("workspace.panel.loadError")}
        />
      </main>
    );
  if (!info.data)
    return (
      <main aria-busy="true" class="page">
        <Skeleton height={40} width={320} />
        <Skeleton col={1} height={40} />
        <Skeleton col={2} height={200} />
      </main>
    );

  const workspace = info.data;
  const lang = locale();
  const copyId = () =>
    void call("copy", { text: workspace.id }).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });

  return (
    <main class="page">
      <PageHead>
        <div class="page__identity" data-calm="">
          <span class="page__logo">
            <Avatar icon={workspace.icon} />
          </span>
          <div class="page__names">
            <h1 class="page__title">{workspace.name}</h1>
            <p class="page__meta">
              <button
                class="page__id mono"
                onClick={copyId}
                title={t("command.copyId")}
                type="button"
              >
                {copied ? t("app.copied") : workspace.id}
              </button>
              <span>
                {formatDateTime(Date.parse(workspace.createdAt), lang, true)}
              </span>
              <span>
                {role(workspace.owner ? "owner" : ownGroup(workspace))}
              </span>
            </p>
          </div>
        </div>
        <div class="page__actions" data-calm="">
          <Button
            busy={invite.busy}
            icon={invite.done ? "check" : "copy"}
            onClick={() =>
              void invite.run(async () => setCode(await call<string>("invite")))
            }
            size="xs"
            variant="secondary"
          >
            {t("sidebar.workspace.invite")}
          </Button>
          <Menu
            items={[
              { label: t("command.copyId"), icon: "copy", onSelect: copyId },
              {
                label: t("command.refresh"),
                icon: "arrow-clockwise",
                onSelect: info.reload,
              },
              "separator",
              {
                label: workspace.owner
                  ? t("command.deleteWorkspace")
                  : t("command.leaveWorkspace"),
                icon: workspace.owner ? "trash" : "sign-out",
                danger: true,
                // Straight to the confirmation, which lives with the settings.
                onSelect: () => {
                  setTab("settings");
                  setLeaving(true);
                },
              },
            ]}
            label={t("dashboard.more")}
          />
        </div>
      </PageHead>

      <Tabs
        items={WORKSPACE_TABS.map((id) => ({
          id,
          icon: TABS[id].icon,
          label: TABS[id].label(),
        }))}
        label={t("panel.tabs")}
        onChange={(id) => setTab(validTab(id))}
        value={tab}
      />

      {tab === "members" ? (
        <MembersTab info={workspace} lang={lang} onChange={info.set} />
      ) : tab === "applications" ? (
        <AppsTab info={workspace} lang={lang} onChange={info.set} />
      ) : tab === "databases" ? (
        <DatabasesTab info={workspace} lang={lang} onChange={info.set} />
      ) : (
        <SettingsTab
          info={workspace}
          leaving={leaving}
          onChange={info.set}
          onLeaving={setLeaving}
        />
      )}
      {/* In the corner, like the app panel's: nothing pushes the tabs down. */}
      <Toasts>
        <TaskToast task={invite} />
        {code ? (
          <Toast
            dismiss={{
              label: t("panel.dismiss"),
              onClick: () => setCode(undefined),
            }}
            intent="success"
            title={t("workspace.panel.copied", { CODE: code })}
          >
            {t("workspace.panel.inviteBody")}
          </Toast>
        ) : null}
      </Toasts>
    </main>
  );
}

/** The signed-in user's role here (`view` if their row isn't found). */
const ownGroup = (info: WorkspaceInfo): WorkspaceGroup | "owner" =>
  info.members.find((m) => m.id === info.you)?.group ?? "view";

const GROUP_OPTIONS = () =>
  WORKSPACE_GROUPS.map((group) => ({ value: group, label: role(group) }));

/** A deadline's field: a day from today to the last one the API takes. */
function DeadlineInput({
  value,
  onInput,
}: {
  value: string;
  onInput(ymd: string): void;
}) {
  return (
    <Input
      aria-label={t("workspace.panel.accessUntil")}
      max={addDaysYmd(MEMBER_MAX_DAYS)}
      min={addDaysYmd(0)}
      onInput={(event) => onInput(event.currentTarget.value)}
      type="date"
      value={value}
    />
  );
}

function MembersTab({
  info,
  lang,
  onChange,
}: {
  info: WorkspaceInfo;
  lang: string;
  onChange(next: WorkspaceInfo): void;
}) {
  const edit = useTask();
  const add = useTask();
  const [busy, setBusy] = useState<string>();
  const [removing, setRemoving] = useState<Member>();
  const [dating, setDating] = useState<Member>();
  const [until, setUntil] = useState("");
  const [code, setCode] = useState("");
  const [group, setGroup] = useState<WorkspaceGroup>("view");
  const [expires, setExpires] = useState("");
  const [added, setAdded] = useState<string>();
  const name = (m: Member) => m.name ?? t("workspace.panel.removedUser");
  /** The owner manages everyone but themselves. */
  const editable = (m: Member) =>
    info.owner && m.group !== "owner" && m.id !== info.you;

  const run = (member: string, method: string, params: object) => {
    setBusy(member);
    return edit
      .run(() => change(method, params, onChange))
      .finally(() => setBusy(undefined));
  };

  const columns: Column<Member>[] = [
    {
      key: "name",
      label: t("app.files.name"),
      render: (m) => (
        <span class="member">
          <span class={m.name ? undefined : "muted"}>
            {name(m)}
            {m.id === info.you ? (
              <span class="muted"> {t("workspace.panel.you")}</span>
            ) : null}
          </span>
          <span class="muted member__note">
            {t("workspace.panel.joinedOn", {
              DATE: day(m.joinedAt, lang),
            })}
          </span>
        </span>
      ),
    },
    {
      key: "group",
      label: t("workspace.panel.role"),
      width: "240px",
      render: (m) => (
        <span class="member">
          {editable(m) ? (
            <Select
              aria-label={t("workspace.panel.roleOf", { NAME: name(m) })}
              disabled={busy === m.id}
              onChange={(event) => {
                const next = event.currentTarget.value as WorkspaceGroup;
                if (next !== m.group)
                  void run(m.id, "members.update", {
                    member: m.id,
                    group: next,
                  });
              }}
              options={GROUP_OPTIONS()}
              value={m.group}
            />
          ) : (
            <span>{role(m.group)}</span>
          )}
          <span class="muted member__note">{CAN[m.group]()}</span>
        </span>
      ),
    },
    {
      key: "access",
      label: t("workspace.panel.accessUntil"),
      width: "150px",
      render: (m) =>
        m.group === "owner" ? null : m.expiresAt ? (
          day(m.expiresAt, lang)
        ) : (
          <span class="muted">{t("workspace.panel.noDeadline")}</span>
        ),
    },
    {
      key: "alerts",
      label: t("workspace.panel.alerts"),
      width: "96px",
      // The API tells a member's alerts to the owner, and each their own. The
      // owner turns anyone's on or off; a member can only turn their own off.
      render: (m) =>
        m.alerts === undefined || m.group === "owner" ? null : (
          <input
            aria-label={t("workspace.panel.alertsFor", { NAME: name(m) })}
            checked={m.alerts}
            class="check-box"
            disabled={busy === m.id || (!info.owner && !m.alerts)}
            onChange={(event) =>
              void run(m.id, "members.update", {
                member: m.id,
                alerts: event.currentTarget.checked,
              })
            }
            title={
              !info.owner && !m.alerts
                ? t("workspace.panel.alertsOff")
                : undefined
            }
            type="checkbox"
          />
        ),
    },
    {
      key: "actions",
      label: <span class="visually-hidden">{t("panel.actions")}</span>,
      align: "end",
      width: "96px",
      render: (m) =>
        editable(m) ? (
          <span class="row row--end">
            <IconButton
              disabled={busy === m.id}
              icon="pencil-simple"
              label={t("workspace.panel.deadlineEdit", { NAME: name(m) })}
              onClick={() => {
                setUntil(m.expiresAt ? ymdOf(m.expiresAt) : "");
                setDating(m);
              }}
            />
            <IconButton
              busy={busy === m.id}
              icon="trash"
              label={t("workspace.panel.removeMember", { NAME: name(m) })}
              onClick={() => setRemoving(m)}
            />
          </span>
        ) : null,
    },
  ];

  return (
    <section class="stack">
      <p class="muted section-lede">{t("workspace.panel.membersBody")}</p>
      <Toasts>
        <TaskToast task={edit} />
      </Toasts>
      <Table
        columns={columns}
        label={t("workspace.panel.members")}
        rowKey={(m) => m.id}
        rows={info.members}
      />
      <p class="role-hint muted">
        <Icon name="info" size={14} />
        <span>{t("workspace.panel.alertsBody")}</span>
      </p>

      {info.owner ? (
        <Card title={t("workspace.panel.memberAdd")}>
          <form
            class="stack stack--tight"
            onSubmit={(event) => {
              event.preventDefault();
              if (!code.trim()) return;
              setAdded(undefined);
              void add.run(async () => {
                await change(
                  "members.add",
                  {
                    code: code.trim(),
                    group,
                    expiresAt: endOfLocalDay(expires),
                  },
                  onChange,
                );
                setAdded(role(group));
                setCode("");
                setExpires("");
              });
            }}
          >
            <p class="muted">{t("workspace.panel.memberAddBody")}</p>
            <div class="form-row">
              <div class="field-label form-row__grow">
                {t("workspace.panel.code")}
                <Input
                  aria-label={t("workspace.panel.code")}
                  autoComplete="off"
                  class="mono"
                  onInput={(event) => setCode(event.currentTarget.value)}
                  placeholder={t("workspace.panel.codePlaceholder")}
                  spellcheck={false}
                  value={code}
                />
              </div>
              <div class="field-label">
                {t("workspace.panel.role")}
                <Select
                  aria-label={t("workspace.panel.role")}
                  onChange={(event) =>
                    setGroup(event.currentTarget.value as WorkspaceGroup)
                  }
                  options={GROUP_OPTIONS()}
                  value={group}
                />
              </div>
              <div class="field-label">
                {t("workspace.panel.accessUntil")}
                <DeadlineInput onInput={setExpires} value={expires} />
              </div>
            </div>
            <p class="muted role-hint">
              <Icon name="info" size={14} />
              <span>
                {REACH[group]()} {t("workspace.panel.accessHint")}
              </span>
            </p>
            <div class="row">
              <Button
                busy={add.busy}
                disabled={!code.trim()}
                icon="user-plus"
                size="xs"
                type="submit"
              >
                {t("workspace.panel.add")}
              </Button>
              {added ? (
                <span class="muted" role="status">
                  {t("workspace.panel.added", { ROLE: added })}
                </span>
              ) : null}
            </div>
            {add.error ? <Failure error={add.error} /> : null}
          </form>
        </Card>
      ) : (
        <p class="role-hint muted">
          <Icon name="info" size={14} />
          {t("workspace.panel.ownerOnly")}
        </p>
      )}

      <Dialog
        busy={edit.busy}
        cancelLabel={t("panel.cancel")}
        confirmLabel={t("app.network.domains.remove")}
        danger
        scene="lost-person"
        description={
          removing
            ? t("workspace.panel.removeMemberBody", { NAME: name(removing) })
            : undefined
        }
        onClose={() => setRemoving(undefined)}
        onConfirm={() => {
          const member = removing;
          setRemoving(undefined);
          if (member)
            void run(member.id, "members.remove", { member: member.id });
        }}
        open={Boolean(removing)}
        title={t("workspace.panel.removeMember", {
          NAME: removing ? name(removing) : "",
        })}
      />
      <Dialog
        busy={edit.busy}
        cancelLabel={t("panel.cancel")}
        confirmLabel={t("app.envs.save")}
        description={
          dating
            ? t("workspace.panel.deadlineBody", { NAME: name(dating) })
            : undefined
        }
        onClose={() => setDating(undefined)}
        onConfirm={() => {
          const member = dating;
          setDating(undefined);
          // An empty field is no deadline.
          if (member)
            void run(member.id, "members.update", {
              member: member.id,
              expiresAt: endOfLocalDay(until) ?? null,
            });
        }}
        open={Boolean(dating)}
        title={t("workspace.panel.deadline")}
      >
        <div class="field-label">
          {t("workspace.panel.accessUntil")}
          <DeadlineInput onInput={setUntil} value={until} />
        </div>
      </Dialog>
    </section>
  );
}

/**
 * Yours that aren't in the workspace yet, to tick and share in one go: the
 * API takes up to 20 a request, all or none. Only the owner shares.
 */
function Share<T extends { id: string; name: string }>({
  title,
  body,
  none,
  items,
  logo,
  onAdd,
}: {
  title: string;
  body: string;
  /** Said when there is nothing left to share. */
  none: string;
  items: readonly T[];
  logo(item: T): ComponentChildren;
  /** Shares the ticked ids; rejects with what the API refused. */
  onAdd(ids: string[]): Promise<void>;
}) {
  const task = useTask();
  const [picked, setPicked] = useState<readonly string[]>([]);
  // What was ticked and is still there to share.
  const ids = picked.filter((id) => items.some((item) => item.id === id));
  const full = ids.length >= SHARE_MAX;

  return (
    <Card title={title}>
      <form
        class="stack stack--tight"
        onSubmit={(event) => {
          event.preventDefault();
          if (ids.length)
            void task.run(async () => {
              await onAdd(ids);
              setPicked([]);
            });
        }}
      >
        <p class="muted">{body}</p>
        {items.length ? (
          <>
            <fieldset class="share-list">
              <legend class="visually-hidden">{title}</legend>
              {items.map((item) => {
                const on = ids.includes(item.id);
                return (
                  <label class="check" key={item.id}>
                    <input
                      checked={on}
                      disabled={task.busy || (full && !on)}
                      onChange={() =>
                        setPicked(
                          on
                            ? ids.filter((id) => id !== item.id)
                            : [...ids, item.id],
                        )
                      }
                      type="checkbox"
                    />
                    {logo(item)}
                    <span class="share-list__name">{item.name}</span>
                  </label>
                );
              })}
            </fieldset>
            <div class="row">
              <Button
                busy={task.busy}
                disabled={!ids.length}
                icon="plus"
                size="xs"
                type="submit"
                variant="secondary"
              >
                {ids.length
                  ? t("workspace.panel.addCount", { COUNT: ids.length })
                  : t("workspace.panel.add")}
              </Button>
              {items.length > SHARE_MAX ? (
                <span class="muted">
                  {t("workspace.panel.shareMax", { MAX: SHARE_MAX })}
                </span>
              ) : null}
            </div>
          </>
        ) : (
          <p class="muted">{none}</p>
        )}
        {task.error ? <Failure error={task.error} /> : null}
      </form>
    </Card>
  );
}

/** A shared resource's name, which opens its panel (the keyboard's way too). */
function OpenName({
  logo,
  name,
  onOpen,
}: {
  logo: ComponentChildren;
  name: string;
  onOpen(): void;
}) {
  return (
    <button class="blob-name" onClick={onOpen} title={name} type="button">
      {logo}
      <span class="blob-name__text">{name}</span>
    </button>
  );
}

function AppsTab({
  info,
  lang,
  onChange,
}: {
  info: WorkspaceInfo;
  lang: string;
  onChange(next: WorkspaceInfo): void;
}) {
  const remove = useTask();
  const [busy, setBusy] = useState<string>();

  const columns: Column<App>[] = [
    {
      key: "name",
      label: t("app.files.name"),
      render: (app) => (
        <OpenName
          logo={<Logo kind="app" value={app.lang} />}
          name={app.name}
          onOpen={() => void call("apps.open", { app: app.id })}
        />
      ),
    },
    {
      key: "lang",
      label: t("app.info.runtime"),
      render: (app) => runtimeName(app.lang),
    },
    {
      key: "ram",
      label: t("app.info.memory"),
      align: "end",
      mono: true,
      render: (app) => formatBytes(app.ram * 1024 ** 2, lang, 1),
    },
    {
      key: "actions",
      label: <span class="visually-hidden">{t("panel.actions")}</span>,
      align: "end",
      width: "56px",
      // Only the workspace's owner takes an application out.
      render: (app) =>
        info.owner ? (
          <IconButton
            busy={busy === app.id}
            icon="x"
            label={t("workspace.panel.removeApp", { NAME: app.name })}
            onClick={() => {
              setBusy(app.id);
              void remove
                .run(() => change("apps.remove", { app: app.id }, onChange))
                .finally(() => setBusy(undefined));
            }}
          />
        ) : null,
    },
  ];

  return (
    <section class="stack">
      <Toasts>
        <TaskToast task={remove} />
      </Toasts>
      {info.apps.length ? (
        <Table
          columns={columns}
          label={t("workspace.panel.apps")}
          rowKey={(app) => app.id}
          rows={info.apps}
        />
      ) : (
        <EmptyState
          description={
            info.owner ? t("workspace.panel.appsEmptyBody") : undefined
          }
          scene="apps"
          title={t("workspace.panel.appsEmpty")}
        />
      )}

      {info.owner ? (
        <Share
          body={t("workspace.panel.addAppBody")}
          items={info.yours}
          logo={(app) => <Logo kind="app" value={app.lang} />}
          none={t("workspace.panel.noYours")}
          onAdd={(ids) => change("apps.add", { ids }, onChange)}
          title={t("workspace.panel.addApp")}
        />
      ) : null}
    </section>
  );
}

function DatabasesTab({
  info,
  lang,
  onChange,
}: {
  info: WorkspaceInfo;
  lang: string;
  onChange(next: WorkspaceInfo): void;
}) {
  const remove = useTask();
  const [busy, setBusy] = useState<string>();

  const columns: Column<Database>[] = [
    {
      key: "name",
      label: t("app.files.name"),
      render: (db) => (
        <OpenName
          logo={<Logo kind="database" value={db.type} />}
          name={db.name}
          onOpen={() => void call("databases.open", { database: db.id })}
        />
      ),
    },
    {
      key: "status",
      label: t("workspace.panel.status"),
      render: (db) =>
        db.running === undefined ? (
          <StatusDot label={t("dashboard.unknown")} tone="muted" />
        ) : db.running ? (
          <StatusDot label={t("dashboard.online")} tone="green" />
        ) : (
          <StatusDot label={t("dashboard.offline")} tone="red" />
        ),
    },
    {
      key: "type",
      label: t("database.panel.engine"),
      render: (db) => engineName(db.type),
    },
    {
      key: "ram",
      label: t("app.info.memory"),
      align: "end",
      mono: true,
      render: (db) => formatBytes(db.ram * 1024 ** 2, lang, 1),
    },
    {
      key: "actions",
      label: <span class="visually-hidden">{t("panel.actions")}</span>,
      align: "end",
      width: "56px",
      // Only the workspace's owner stops sharing a database.
      render: (db) =>
        info.owner ? (
          <IconButton
            busy={busy === db.id}
            icon="x"
            label={t("workspace.panel.removeApp", { NAME: db.name })}
            onClick={() => {
              setBusy(db.id);
              void remove
                .run(() =>
                  change("databases.remove", { database: db.id }, onChange),
                )
                .finally(() => setBusy(undefined));
            }}
          />
        ) : null,
    },
  ];

  return (
    <section class="stack">
      <p class="muted section-lede">{t("workspace.panel.databasesBody")}</p>
      <Toasts>
        <TaskToast task={remove} />
      </Toasts>
      {info.databases.length ? (
        <Table
          columns={columns}
          label={t("workspace.panel.databases")}
          rowKey={(db) => db.id}
          rows={info.databases}
        />
      ) : (
        <EmptyState
          description={
            info.owner ? t("workspace.panel.databasesEmptyBody") : undefined
          }
          scene="databases"
          title={t("workspace.panel.databasesEmpty")}
        />
      )}

      {info.owner ? (
        <Share
          body={t("workspace.panel.addDatabaseBody")}
          items={info.yourDatabases}
          logo={(db) => <Logo kind="database" value={db.type} />}
          none={t("workspace.panel.noYourDatabases")}
          onAdd={(ids) => change("databases.add", { ids }, onChange)}
          title={t("workspace.panel.addDatabase")}
        />
      ) : null}
    </section>
  );
}

/** The owner's: the workspace's name, and the icon its tile shows. */
function Identity({
  info,
  onChange,
}: {
  info: WorkspaceInfo;
  onChange(next: WorkspaceInfo): void;
}) {
  const rename = useTask();
  const paint = useTask();
  const [name, setName] = useState(info.name);
  const [icon, setIcon] = useState(info.icon);
  const nameInvalid = !isWorkspaceName(name.trim());
  const same =
    icon?.name === info.icon?.name && icon?.color === info.icon?.color;

  return (
    <>
      <Card title={t("workspace.panel.name")}>
        <form
          class="stack stack--tight"
          onSubmit={(event) => {
            event.preventDefault();
            if (!nameInvalid && name.trim() !== info.name)
              void rename.run(() => change("update", { name }, onChange));
          }}
        >
          <p class="muted">{t("workspace.panel.nameBody")}</p>
          <div class="form-row">
            <Input
              aria-label={t("workspace.panel.name")}
              autoComplete="off"
              class="form-row__grow"
              invalid={nameInvalid}
              maxLength={32}
              onInput={(event) => setName(event.currentTarget.value)}
              spellcheck={false}
              value={name}
            />
            <Button
              busy={rename.busy}
              disabled={nameInvalid || name.trim() === info.name}
              icon={rename.done ? "check" : undefined}
              type="submit"
              variant="secondary"
            >
              {rename.done ? t("app.logs.saved") : t("app.envs.save")}
            </Button>
          </div>
          {nameInvalid ? (
            <p class="field-error">{t("database.panel.nameInvalid")}</p>
          ) : null}
          {rename.error ? <Failure error={rename.error} /> : null}
        </form>
      </Card>

      <Card title={t("workspace.panel.icon")}>
        <form
          class="stack stack--tight"
          onSubmit={(event) => {
            event.preventDefault();
            if (!same)
              void paint.run(() => change("update", { icon }, onChange));
          }}
        >
          <p class="muted">{t("workspace.panel.iconBody")}</p>
          {/* Named as the site's dashboard names them. */}
          <fieldset class="icon-picker">
            <legend class="visually-hidden">{t("workspace.panel.icon")}</legend>
            {WORKSPACE_ICON_NAMES.map((pick) => (
              <IconButton
                aria-pressed={icon?.name === pick}
                icon={pick}
                key={pick}
                label={t(`workspace.panel.icons.${pick}`)}
                onClick={() =>
                  setIcon({ name: pick, color: icon?.color ?? "blue" })
                }
                variant={icon?.name === pick ? "secondary" : "ghost"}
              />
            ))}
          </fieldset>
          <fieldset class="icon-picker" disabled={!icon}>
            <legend class="visually-hidden">
              {t("workspace.panel.iconColor")}
            </legend>
            {WORKSPACE_ICON_COLORS.map((color) => (
              <button
                aria-label={t(`workspace.panel.colors.${color}`)}
                aria-pressed={icon?.color === color}
                class="swatch"
                key={color}
                onClick={() => icon && setIcon({ name: icon.name, color })}
                style={{ "--hue": String(WORKSPACE_ICON_HUES[color]) }}
                title={t(`workspace.panel.colors.${color}`)}
                type="button"
              >
                {icon?.color === color ? <Icon name="check" /> : null}
              </button>
            ))}
          </fieldset>
          <div class="row">
            <Button
              busy={paint.busy}
              disabled={same}
              icon={paint.done ? "check" : undefined}
              size="xs"
              type="submit"
              variant="secondary"
            >
              {paint.done ? t("app.logs.saved") : t("app.envs.save")}
            </Button>
            <Button
              disabled={!icon}
              onClick={() => setIcon(null)}
              size="xs"
              variant="ghost"
            >
              {t("workspace.panel.iconNone")}
            </Button>
          </div>
          {paint.error ? <Failure error={paint.error} /> : null}
        </form>
      </Card>
    </>
  );
}

function SettingsTab({
  info,
  onChange,
  leaving,
  onLeaving,
}: {
  info: WorkspaceInfo;
  onChange(next: WorkspaceInfo): void;
  /** The leave or delete confirmation is open (the header's menu opens it too). */
  leaving: boolean;
  onLeaving(open: boolean): void;
}) {
  const task = useTask();
  const owner = info.owner;
  return (
    <section class="stack settings">
      {owner ? <Identity info={info} onChange={onChange} /> : null}
      <Card
        class="card--danger"
        title={
          owner ? t("command.deleteWorkspace") : t("command.leaveWorkspace")
        }
      >
        <div class="stack stack--tight">
          <p class="muted">
            {owner
              ? t("workspace.panel.deleteBody")
              : t("workspace.panel.leaveBody")}
          </p>
          <div class="row">
            <Button
              busy={task.busy}
              icon={owner ? "trash" : "sign-out"}
              onClick={() => {
                task.clear();
                onLeaving(true);
              }}
              size="xs"
              variant="danger"
            >
              {owner
                ? t("command.deleteWorkspace")
                : t("command.leaveWorkspace")}
            </Button>
          </div>
        </div>
      </Card>
      <Dialog
        busy={task.busy}
        cancelLabel={t("panel.cancel")}
        confirmLabel={
          owner ? t("command.deleteWorkspace") : t("command.leaveWorkspace")
        }
        confirmPrompt={
          owner
            ? t("app.settings.deletePrompt", { NAME: info.name })
            : undefined
        }
        confirmText={owner ? info.name : undefined}
        danger
        scene={owner ? "lost-team" : "lost-person"}
        description={
          owner
            ? t("workspace.panel.deleteConfirm", { NAME: info.name })
            : t("workspace.panel.leaveConfirm", { NAME: info.name })
        }
        onClose={() => onLeaving(false)}
        onConfirm={() =>
          void task.run(async () => {
            await call(owner ? "delete" : "leave");
            onLeaving(false);
          })
        }
        open={leaving}
        title={
          owner
            ? t("app.settings.deleteTitle", { NAME: info.name })
            : t("workspace.panel.leaveTitle", { NAME: info.name })
        }
      >
        {/* In the dialog: behind it, a refusal would go unseen. */}
        {task.error ? <Failure error={task.error} /> : null}
      </Dialog>
    </section>
  );
}
