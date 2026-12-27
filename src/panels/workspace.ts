import { env } from "vscode";

import { t } from "@/lib/l10n";
import {
  isWorkspaceIcon,
  isWorkspaceName,
  SHARE_MAX,
  sharedId,
  WORKSPACE_ICON_COLORS,
  WORKSPACE_ICON_NAMES,
} from "@/webview/lib/workspace";
import {
  WORKSPACE_GROUPS,
  type WorkspaceGroup,
  type WorkspaceInfo,
} from "@/webview/protocol";

import type { Handlers, PanelContext } from "./panel-manager";
import { field } from "./resource";

const text = (params: unknown, key: string): string => {
  const value = field(params, key);
  if (typeof value !== "string" || !value.trim())
    throw new Error(t("panel.error.body"));
  return value.trim();
};

const group = (params: unknown): WorkspaceGroup => {
  const value = field(params, "group");
  if (!WORKSPACE_GROUPS.includes(value as WorkspaceGroup))
    throw new Error(t("panel.error.body"));
  return value as WorkspaceGroup;
};

/** 1 to 20 ids, as one share request takes them. */
const ids = (params: unknown): string[] => {
  const value = field(params, "ids");
  if (
    !Array.isArray(value) ||
    !value.length ||
    value.length > SHARE_MAX ||
    !value.every((id) => typeof id === "string" && id)
  )
    throw new Error(t("panel.error.body"));
  return value;
};

/** A deadline as the API takes it: an ISO time, null for none, or not sent. */
const deadline = (params: unknown): string | null | undefined => {
  const value = field(params, "expiresAt");
  if (value === undefined || value === null) return value;
  if (typeof value !== "string" || Number.isNaN(Date.parse(value)))
    throw new Error(t("panel.error.body"));
  return value;
};

/**
 * The workspace panel's host side: its name and icon, members, the apps and
 * databases shared in it, leave or delete. The API decides who may do what
 * (only the owner manages it); a refusal comes back in words. Every change
 * answers the workspace read again.
 */
export function workspacePanel({
  extension,
  id,
  panel,
  client,
}: PanelContext): Handlers {
  const known = () => extension.store.value.workspaces.find((w) => w.id === id);
  panel.title = known()?.name ?? id;

  const info = async (): Promise<WorkspaceInfo> => {
    const api = await client();
    const workspace = await api.workspaces.get(id);
    const { user, applications, databases } = extension.store.value;
    const inside = new Set(workspace.applications.map((app) => app.id));
    const shared = workspace.databases ?? [];
    const insideDb = new Set(shared.map((db) => db.id));
    // Whether each runs; the list stands without it.
    const running = new Map(
      shared.length
        ? (
            await api.databases.statusAll({ workspaceId: id }).catch(() => [])
          ).map((status) => [sharedId(status.id).id, status.running])
        : [],
    );
    panel.title = workspace.name;
    return {
      id,
      name: workspace.name,
      createdAt: workspace.createdAt,
      icon: workspace.icon ?? null,
      owner: Boolean(user) && workspace.owner === user?.id,
      you: user?.id ?? null,
      members: workspace.members.map((m) => ({
        id: m.id,
        name: m.name,
        group: m.group,
        joinedAt: m.joinedAt,
        expiresAt: m.expires_at,
        alerts: m.alerts,
      })),
      apps: workspace.applications.map((app) => ({
        id: app.id,
        name: app.name,
        lang: app.lang,
        ram: app.ram,
        mine: applications.has(app.id),
      })),
      yours: Array.from(applications.values())
        .filter((app) => !inside.has(app.id))
        .map((app) => ({ id: app.id, name: app.name, lang: app.lang }))
        .sort((a, b) => a.name.localeCompare(b.name)),
      databases: shared.map((db) => ({
        id: db.id,
        name: db.name,
        type: db.type,
        ram: db.ram,
        running: running.get(db.id),
        mine: databases.has(db.id),
      })),
      yourDatabases: Array.from(databases.values())
        .filter((db) => !insideDb.has(db.id))
        .map((db) => ({ id: db.id, name: db.name, type: db.type }))
        .sort((a, b) => a.name.localeCompare(b.name)),
    };
  };

  /** A change, then the sidebar's list and this workspace read again. */
  const change = async (work: () => Promise<unknown>) => {
    await work();
    void extension.api.refresh();
    return info();
  };
  const gone = () => {
    void extension.api.refresh();
    // After this answer is sent.
    setTimeout(() => panel.dispose(), 0);
  };

  return {
    info,

    /** A new name, a new icon (null removes it), or both. */
    update: async (params) => {
      const name = field(params, "name");
      const icon = field(params, "icon");
      if (
        name !== undefined &&
        !(typeof name === "string" && isWorkspaceName(name.trim()))
      )
        throw new Error(t("database.panel.nameInvalid"));
      if (icon !== undefined && icon !== null && !isWorkspaceIcon(icon))
        throw new Error(t("panel.error.body"));
      const api = await client();
      return change(() =>
        api.workspaces.update(id, {
          name: typeof name === "string" ? name.trim() : undefined,
          icon:
            icon === undefined || icon === null
              ? icon
              : { name: icon.name, color: icon.color },
        }),
      );
    },

    "members.add": async (params) => {
      const api = await client();
      return change(() =>
        api.workspaces.members.add(id, text(params, "code"), group(params), {
          expiresAt: deadline(params) ?? undefined,
        }),
      );
    },

    /** Any of a member's role, deadline (null removes it) and alerts. */
    "members.update": async (params) => {
      const alerts = field(params, "alerts");
      const api = await client();
      return change(() =>
        api.workspaces.members.update(id, text(params, "member"), {
          group:
            field(params, "group") === undefined ? undefined : group(params),
          expiresAt: deadline(params),
          alerts: typeof alerts === "boolean" ? alerts : undefined,
        }),
      );
    },

    "members.remove": async (params) => {
      const api = await client();
      return change(() =>
        api.workspaces.members.remove(id, text(params, "member")),
      );
    },

    /** Your invite code (valid 5 minutes), copied as well. */
    invite: async () => {
      const code = await (await client()).workspaces.members.inviteCode();
      await env.clipboard.writeText(code);
      return code;
    },

    /** Several at once: all of them are shared, or none. */
    "apps.add": async (params) => {
      const api = await client();
      return change(() => api.workspaces.apps.add(id, ids(params)));
    },

    "apps.remove": async (params) => {
      const api = await client();
      return change(() => api.workspaces.apps.remove(id, text(params, "app")));
    },

    /** The app's panel; someone else's app is `<appId>-<workspaceId>` there. */
    "apps.open": async (params) => {
      const app = text(params, "app");
      extension.panels.openResource(
        "app",
        extension.store.value.applications.has(app) ? app : `${app}-${id}`,
      );
    },

    "databases.add": async (params) => {
      const api = await client();
      return change(() => api.workspaces.databases.add(id, ids(params)));
    },

    "databases.remove": async (params) => {
      const api = await client();
      return change(() =>
        api.workspaces.databases.remove(id, text(params, "database")),
      );
    },

    /** The database's panel; someone else's is `<databaseId>-<workspaceId>` there. */
    "databases.open": async (params) => {
      const database = text(params, "database");
      extension.panels.openResource(
        "database",
        extension.store.value.databases.has(database)
          ? database
          : `${database}-${id}`,
      );
    },

    leave: async () => {
      await (await client()).workspaces.leave(id);
      gone();
    },

    delete: async () => {
      await (await client()).workspaces.delete(id);
      gone();
    },
  };
}

/** Every string the workspace panel's webview reads. */
export const WORKSPACE_STRINGS = [
  "app.copied",
  "app.envs.save",
  "app.files.name",
  "app.info.memory",
  "app.info.runtime",
  "app.logs.saved",
  "app.network.domains.remove",
  "app.settings.deletePrompt",
  "app.settings.deleteTitle",
  "app.static",
  "command.copyId",
  "command.deleteWorkspace",
  "command.leaveWorkspace",
  "command.refresh",
  "command.setApiKey",
  "dashboard.more",
  "dashboard.offline",
  "dashboard.online",
  "dashboard.unknown",
  "database.panel.engine",
  "database.panel.nameInvalid",
  "generic.loading",
  "panel.actions",
  "panel.cancel",
  "panel.dismiss",
  "panel.error.body",
  "panel.reconnect.action",
  "panel.reconnect.body",
  "panel.reconnect.title",
  "panel.retry",
  "panel.tab.settings",
  "panel.tabs",
  "problem.rateLimit.title",
  "problem.twoFactor.action",
  "problem.twoFactor.title",
  "sidebar.signIn.title",
  "sidebar.workspace.invite",
  "workspace.panel.accessHint",
  "workspace.panel.accessUntil",
  "workspace.panel.add",
  "workspace.panel.addApp",
  "workspace.panel.addAppBody",
  "workspace.panel.addCount",
  "workspace.panel.addDatabase",
  "workspace.panel.addDatabaseBody",
  "workspace.panel.added",
  "workspace.panel.alerts",
  "workspace.panel.alertsBody",
  "workspace.panel.alertsFor",
  "workspace.panel.alertsOff",
  "workspace.panel.apps",
  "workspace.panel.appsEmpty",
  "workspace.panel.appsEmptyBody",
  "workspace.panel.can.admin",
  "workspace.panel.can.maintain",
  "workspace.panel.can.manager",
  "workspace.panel.can.owner",
  "workspace.panel.can.view",
  "workspace.panel.code",
  "workspace.panel.codePlaceholder",
  "workspace.panel.copied",
  "workspace.panel.databases",
  "workspace.panel.databasesBody",
  "workspace.panel.databasesEmpty",
  "workspace.panel.databasesEmptyBody",
  "workspace.panel.deadline",
  "workspace.panel.deadlineBody",
  "workspace.panel.deadlineEdit",
  "workspace.panel.deleteBody",
  "workspace.panel.deleteConfirm",
  "workspace.panel.group.admin",
  "workspace.panel.group.maintain",
  "workspace.panel.group.manager",
  "workspace.panel.group.view",
  "workspace.panel.icon",
  "workspace.panel.iconBody",
  "workspace.panel.iconColor",
  "workspace.panel.iconNone",
  "workspace.panel.inviteBody",
  "workspace.panel.joinedOn",
  "workspace.panel.leaveBody",
  "workspace.panel.leaveConfirm",
  "workspace.panel.leaveTitle",
  "workspace.panel.loadError",
  "workspace.panel.memberAdd",
  "workspace.panel.memberAddBody",
  "workspace.panel.members",
  "workspace.panel.membersBody",
  "workspace.panel.name",
  "workspace.panel.nameBody",
  "workspace.panel.noDeadline",
  "workspace.panel.noYourDatabases",
  "workspace.panel.noYours",
  "workspace.panel.ownerOnly",
  "workspace.panel.removeApp",
  "workspace.panel.removeMember",
  "workspace.panel.removeMemberBody",
  "workspace.panel.removedUser",
  "workspace.panel.role",
  "workspace.panel.roleOf",
  "workspace.panel.roles.admin",
  "workspace.panel.roles.maintain",
  "workspace.panel.roles.manager",
  "workspace.panel.roles.owner",
  "workspace.panel.roles.view",
  "workspace.panel.shareMax",
  "workspace.panel.status",
  "workspace.panel.you",
  // The icon picker names its picks by key: one per name the API takes.
  ...WORKSPACE_ICON_NAMES.map((name) => `workspace.panel.icons.${name}`),
  ...WORKSPACE_ICON_COLORS.map((color) => `workspace.panel.colors.${color}`),
];
