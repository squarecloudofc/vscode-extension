import type { AppSummary, StatusListItem, Workspace } from "@squarecloud/api";
import { SquareCloudBlob, SquareCloudBlobError } from "@squarecloud/blob";
import {
  commands,
  type Disposable,
  EventEmitter,
  env,
  Uri,
  type WebviewView,
  type WebviewViewProvider,
} from "vscode";

import type { AppStatus, ExtensionStore } from "@/lib/store";
import type { SquareCloudExtension } from "@/managers/extension";
import type {
  SidebarItem,
  SidebarMethod,
  SidebarState,
} from "@/webview/protocol";
import { docsUrl, ExtensionID, LINKS } from "@/lib/constants";
import { t } from "@/lib/l10n";
import { needsCount, needsYou } from "@/lib/needs";
import { selectAndSubscribe } from "@/lib/store";
import { needsLabel } from "@/lib/utils/locale";
import { serviceSummary } from "@/lib/utils/service-status";
import { renderShell, shellOptions } from "@/panels/html";
import { bindWebview } from "@/panels/panel-manager";
import { usageCeiling } from "@/webview/lib/blob";

import { SignIn } from "./sign-in";
import { SIDEBAR_STRINGS } from "./strings";

/** True while a key is stored: the palette and the view's title bar read it. */
const CONNECTED = "squarecloud.connected";
/** The workspace the sidebar shows, kept across reloads (null: Personal). */
const WORKSPACE_KEY = "sidebar.workspace";

/**
 * The commands `run` may execute, and the target each one takes: an app, a
 * database, a workspace, or nothing. The webview names a command and an id;
 * the host finds the object, so nothing else crosses the boundary.
 */
const RUNNABLE: Record<string, "app" | "database" | "workspace" | null> = {
  startEntry: "app",
  stopEntry: "app",
  restartEntry: "app",
  commitEntry: "app",
  openEntry: "app",
  copyIdEntry: "app",
  favoriteEntry: "app",
  unfavoriteEntry: "app",
  deleteEntry: "app",
  startDatabase: "database",
  stopDatabase: "database",
  databaseMetrics: "database",
  downloadDatabaseCertificate: "database",
  deleteDatabase: "database",
  leaveWorkspace: "workspace",
  deleteWorkspace: "workspace",
  uploadApplication: null,
  createDatabase: null,
  createWorkspace: null,
  generateInviteCode: null,
  getStarted: null,
  setApiKey: null,
  showServiceStatus: null,
};

/**
 * The one sidebar view: sign-in while no key is stored (or while
 * reconnecting), otherwise the account's index. Its webview is the shared
 * Preact bundle (`renderShell`); it gets the whole `SidebarState` on every
 * change and calls back through the `SidebarMethod` handlers below.
 */
export class SidebarViewProvider implements WebviewViewProvider, Disposable {
  public static readonly viewId = "squarecloud.sidebar";

  private view?: WebviewView;
  private binding?: { post(state: unknown): void; dispose(): void };
  /** Undefined until the stored key has been read. */
  private connected?: boolean;
  /** A key is stored, and the user asked to connect again. */
  private reconnecting = false;
  /** `apps.statusAll({ workspaceId })` of the workspace on screen. */
  private workspaceStatuses = new Map<string, StatusListItem>();
  private blob: SidebarState["blob"] = null;
  /** The stored key has the `mcp` scope (read on every key change). */
  private mcpReady = false;
  /** The key and plan Blob refused: not asked again until either changes. */
  private blobRefused?: string;
  private pushQueued = false;
  /** The state the webview has, as JSON: the same one isn't sent twice. */
  private posted?: string;
  /** `refreshExtras` has answered once for this account. */
  private extrasRead = false;
  /** A `refreshExtras` was skipped since: nothing on screen showed it. */
  private extrasDue = false;
  private readonly disposables: Disposable[] = [];
  private readonly changed = new EventEmitter<void>();
  /** Fires after each state the sidebar is sent: the overview panel follows it. */
  public readonly onDidChange = this.changed.event;

  private readonly signInFlow = new SignIn(
    this.extension,
    () => this.push(),
    () => void this.finishSignIn(),
  );

  /** The account overview panel answers `refresh`, `open`, `run` and `link` with these. */
  public readonly handlers: Record<
    SidebarMethod,
    (params: unknown) => Promise<unknown>
  > = {
    "signIn.connect": () => this.signInFlow.connect(),
    "signIn.paste": () => this.signInFlow.paste(),
    "signIn.cancel": async () => this.signInFlow.cancel(),
    "signIn.copy": () => this.signInFlow.copy(),
    "signIn.open": () => this.signInFlow.open(),
    "signIn.security": async () => this.signInFlow.security(),
    refresh: () =>
      Promise.all([
        this.extension.api.refresh(),
        this.extension.api.refreshServiceStatus(),
      ]),
    open: async (params) => {
      const { kind, id, tab } = (params ?? {}) as {
        kind?: unknown;
        id?: unknown;
        tab?: unknown;
      };
      if (typeof id !== "string" || !id) return;
      // The panel checks the tab; an unknown one is its first.
      if (
        kind === "app" ||
        kind === "database" ||
        kind === "workspace" ||
        kind === "blob" ||
        kind === "account"
      )
        this.extension.panels.openResource(
          kind,
          id,
          typeof tab === "string" ? tab : undefined,
        );
    },
    run: (params) => this.run(params),
    workspace: async (params) => {
      const { id } = (params ?? {}) as { id?: unknown };
      const workspace = this.extension.store.value.workspaces.find(
        (w) => w.id === id,
      );
      await this.extension.context.globalState.update(
        WORKSPACE_KEY,
        workspace?.id,
      );
      this.workspaceStatuses = new Map();
      this.push();
      await this.refreshExtras();
    },
    link: async (params) => {
      const { key } = (params ?? {}) as { key?: unknown };
      // The webview names a page; the URL never comes from it.
      if (key === "docs")
        await env.openExternal(Uri.parse(docsUrl(env.language)));
      else if (typeof key === "string" && Object.hasOwn(LINKS, key))
        await env.openExternal(Uri.parse(LINKS[key as keyof typeof LINKS]));
    },
  };

  constructor(private readonly extension: SquareCloudExtension) {
    const push = () => this.push();
    const slices: Array<(state: ExtensionStore) => unknown> = [
      (s) => s.applications,
      (s) => s.statuses,
      (s) => s.user,
      (s) => s.databases,
      (s) => s.databaseStatuses,
      (s) => s.workspaces,
      (s) => s.appsLoaded,
      (s) => s.favorited,
      (s) => s.serviceStatus,
      (s) => s.problem,
    ];
    for (const select of slices)
      this.disposables.push(selectAndSubscribe(select, push));
    // Each refresh that works also re-reads what the account call lacks.
    this.disposables.push(
      selectAndSubscribe(
        (s) => s.lastUpdated,
        (at) => {
          if (at) void this.refreshExtras();
          push();
        },
      ),
    );
  }

  resolveWebviewView(view: WebviewView): void {
    this.view = view;
    const { extensionUri } = this.extension.context;
    view.webview.options = shellOptions(extensionUri);
    this.binding?.dispose();
    this.binding = bindWebview(view.webview, "sidebar", this.handlers);
    const initial = this.state();
    this.posted = JSON.stringify(initial);
    view.webview.html = renderShell(
      view.webview,
      extensionUri,
      "sidebar",
      Object.fromEntries(SIDEBAR_STRINGS.map((key) => [key, t(key)])),
      initial,
    );
    view.onDidChangeVisibility(() => {
      if (view.visible) this.shown();
    });
    this.shown();
    view.onDidDispose(() => {
      if (this.view !== view) return;
      this.view = undefined;
      this.binding?.dispose();
      this.binding = undefined;
      // Someone who opened this to switch accounts and walked away must not
      // come back to a sidebar stuck on sign-in.
      if (this.reconnecting) void this.finishSignIn();
    });
  }

  /**
   * Re-reads the stored key: sign-in or the account. Called on startup and
   * whenever the key appears or disappears.
   */
  async sync(): Promise<void> {
    const connected = Boolean(await this.extension.config.apiKey.get());
    if (connected !== this.connected) {
      this.blob = null;
      this.blobRefused = undefined;
    }
    this.connected = connected;
    // Every sign-in, sign-out and key change comes through here.
    this.extrasRead = false;
    this.mcpReady = await this.extension.mcp.ready();
    this.extension.mcp.refresh();
    await commands.executeCommand("setContext", CONNECTED, connected);
    this.push();
  }

  /** Shows sign-in, even when a key is already stored (to reconnect). */
  async signIn(): Promise<void> {
    this.reconnecting = Boolean(await this.extension.config.apiKey.get());
    this.signInFlow.reset(this.reconnecting);
    await this.sync();
    await commands.executeCommand(`${SidebarViewProvider.viewId}.focus`);
  }

  /** Hands the sidebar back to the account. */
  private async finishSignIn(): Promise<void> {
    this.reconnecting = false;
    this.signInFlow.finish();
    await this.sync();
  }

  private async run(params: unknown): Promise<void> {
    const { command, id } = (params ?? {}) as {
      command?: unknown;
      id?: unknown;
    };
    if (typeof command !== "string" || !Object.hasOwn(RUNNABLE, command))
      return;
    const kind = RUNNABLE[command];
    const target = kind ? this.target(kind, id) : undefined;
    if (kind && !target) return;
    // Every command takes one named field, which is what a tree item gave.
    await commands.executeCommand(`${ExtensionID}.${command}`, target);
  }

  private target(
    kind: "app" | "database" | "workspace",
    id: unknown,
  ): object | undefined {
    if (typeof id !== "string") return undefined;
    const state = this.extension.store.value;
    if (kind === "database") {
      const database = state.databases.get(id);
      return database && { database };
    }
    if (kind === "workspace") {
      const workspace = state.workspaces.find((w) => w.id === id);
      return workspace && { workspace };
    }
    const application = state.applications.get(id) ?? sharedApp(state, id);
    return application && { application };
  }

  private selectedWorkspace(): Workspace | undefined {
    const id = this.extension.context.globalState.get<string>(WORKSPACE_KEY);
    return id
      ? this.extension.store.value.workspaces.find((w) => w.id === id)
      : undefined;
  }

  /** What the account call lacks: a workspace's statuses and Blob usage. */
  private async refreshExtras(): Promise<void> {
    // Read once, then only while the sidebar or the overview panel is on
    // screen: `shown` reads what a hidden minute skipped.
    this.extrasDue =
      this.extrasRead &&
      !this.view?.visible &&
      !this.extension.panels.showing("account");
    if (this.extrasDue) return;
    const api = await this.extension.api.getClient();
    if (!api) return;
    const workspace = this.selectedWorkspace();
    const [statuses, blob] = await Promise.allSettled([
      // A locked workspace lists nothing, and refuses the question.
      workspace && !workspace.locked
        ? api.apps.statusAll({ workspaceId: workspace.id })
        : Promise.resolve([]),
      this.blobUsage(),
    ]);
    if (statuses.status === "fulfilled")
      this.workspaceStatuses = new Map(statuses.value.map((s) => [s.id, s]));
    // A failed read (network, 429) keeps what was on screen.
    if (blob.status === "fulfilled") this.blob = blob.value;
    this.extrasRead = true;
    this.push();
  }

  /** The sidebar or the overview panel is on screen again: it catches up. */
  shown(): void {
    if (this.extrasDue) void this.refreshExtras();
    this.send();
  }

  /**
   * Blob usage, or null when this key can't have it: a key from the
   * authorize flow lists its scopes (one from 5.x has no `blob:*`), and a
   * refusal (no scope, no plan) is remembered instead of asked again every
   * minute. It is remembered for the key on the plan it had, so Blob is
   * asked again, and shows up, as soon as the account's plan changes.
   */
  private async blobUsage(): Promise<SidebarState["blob"]> {
    const [key, account] = await Promise.all([
      this.extension.config.apiKey.get(),
      this.extension.config.apiKey.getAccount(),
    ]);
    if (!key) return null;
    const refusal = `${key}\n${this.extension.store.value.user?.plan.name}`;
    if (refusal === this.blobRefused) return null;
    if (account?.scopes && !account.scopes.includes("blob:read")) return null;
    try {
      const stats = await new SquareCloudBlob(key).stats();
      return {
        storage: stats.usage.storage,
        objects: stats.usage.objects,
        included: usageCeiling(stats),
      };
    } catch (error) {
      const status = error instanceof SquareCloudBlobError ? error.status : 0;
      if (status >= 400 && status < 500 && status !== 429) {
        this.blobRefused = refusal;
        return null;
      }
      throw error;
    }
  }

  /** One refresh writes many slices; they go out as one message. */
  private push(): void {
    if (this.pushQueued) return;
    this.pushQueued = true;
    setTimeout(() => {
      this.pushQueued = false;
      this.send();
    }, 16);
  }

  /**
   * A hidden webview is sent nothing (`shown` sends it then), and a refresh
   * that changed nothing on screen isn't sent at all.
   */
  private send(): void {
    if (this.view?.visible) {
      const state = this.state();
      const json = JSON.stringify(state);
      if (json !== this.posted) {
        this.posted = json;
        this.binding?.post(state);
      }
    }
    this.setBadge();
    this.changed.fire();
  }

  /** On the activity bar: how many things need the user, or nothing. */
  private setBadge(): void {
    if (!this.view) return;
    const count = this.connected
      ? needsCount(needsYou(this.extension.store.value))
      : 0;
    this.view.badge = count
      ? { value: count, tooltip: needsLabel(count) }
      : undefined;
  }

  /** The Personal account whatever the sidebar shows, for the overview panel. */
  overview(): SidebarState {
    return this.state(true);
  }

  private state(personal = false): SidebarState {
    const empty: SidebarState = {
      workspaces: [],
      workspace: null,
      apps: [],
      databases: [],
      blob: null,
    };
    if (this.connected === undefined) return empty;
    if (!this.connected || (this.reconnecting && !personal))
      return { ...empty, signIn: this.signInFlow.state };

    const s = this.extension.store.value;
    const { user } = s;
    const workspace = personal ? undefined : this.selectedWorkspace();
    const item = (
      id: string,
      name: string,
      type: string,
      memory: number,
      status: StatusListItem | AppStatus | undefined,
    ): SidebarItem => ({
      id,
      name,
      type,
      status: !status ? "unknown" : status.running ? "online" : "offline",
      cpu: status?.running ? status.cpu : undefined,
      ram: status?.running ? status.ram : undefined,
      memory,
      favorite: s.favorited.has(id) || undefined,
    });

    const apps = workspace
      ? workspace.applications.map((app) => {
          const id = s.applications.has(app.id)
            ? app.id
            : `${app.id}-${workspace.id}`;
          return item(
            id,
            app.name,
            app.lang,
            app.ram,
            s.statuses.get(id) ?? this.workspaceStatuses.get(app.id),
          );
        })
      : Array.from(s.applications.values(), (app) =>
          item(app.id, app.name, app.lang, app.ram, s.statuses.get(app.id)),
        );
    apps.sort(
      (a, b) =>
        Number(Boolean(b.favorite)) - Number(Boolean(a.favorite)) ||
        a.name.localeCompare(b.name),
    );

    const databases = workspace
      ? []
      : Array.from(s.databases.values(), (db) =>
          item(db.id, db.name, db.type, db.ram, s.databaseStatuses.get(db.id)),
        ).sort((a, b) => a.name.localeCompare(b.name));

    // A refresh that ended with no account and no reason is still a failure.
    const problem =
      s.problem ??
      (s.appsLoaded && !user ? { kind: "error", at: 0 } : undefined);

    return {
      account: user && {
        name: user.name,
        plan: user.plan.name === "free" ? null : user.plan.name.split("-")[0],
        ramUsed: user.plan.memory.used,
        ramLimit: user.plan.memory.limit,
      },
      workspaces: s.workspaces.map((w) => ({
        id: w.id,
        name: w.name,
        owner: w.owner === user?.id,
        locked: Boolean(w.locked) || undefined,
      })),
      workspace: workspace?.id ?? null,
      apps,
      databases,
      blob: workspace ? null : this.blob,
      needs: needsYou(s),
      // MCP needs a plan: without one, reconnecting wouldn't help.
      mcpReconnect:
        !this.mcpReady && Boolean(user && user.plan.name !== "free"),
      service: {
        summary: serviceSummary(s.serviceStatus),
        incidents: (s.serviceStatus?.incidents ?? []).map((incident) => ({
          title: incident.title,
          status: incident.status,
        })),
      },
      problem: problem && {
        kind: problem.kind,
        at: problem.at,
        retryAt: "retryAt" in problem ? problem.retryAt : undefined,
      },
      updatedAt: s.lastUpdated,
    };
  }

  dispose(): void {
    this.signInFlow.dispose();
    this.binding?.dispose();
    this.changed.dispose();
    for (const d of this.disposables) d.dispose();
  }
}

/**
 * An app shared through a workspace, addressed as `<appId>-<workspaceId>`
 * (what the API takes for it). The commands read its id, name and domain.
 */
function sharedApp(state: ExtensionStore, id: string): AppSummary | undefined {
  for (const workspace of state.workspaces) {
    const app = workspace.applications.find(
      (a) => `${a.id}-${workspace.id}` === id,
    );
    if (app)
      return {
        ...app,
        id,
        desc: app.desc ?? undefined,
        cluster: "",
        created_at: workspace.createdAt,
      };
  }
  return undefined;
}
