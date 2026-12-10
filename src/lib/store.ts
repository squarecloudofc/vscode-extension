import type {
  AppSummary,
  DatabaseSummary,
  RuntimeStats,
  ServiceStatus,
  StatusListItem,
  User,
  Workspace,
} from "@squarecloud/api";
import type { Disposable } from "vscode";

import type { ProblemKind } from "@/lib/utils/errors";

/**
 * What the extension knows about an app's state: the list endpoint gives
 * `running` (plus `cpu`/`ram` while running); opening a row adds the full
 * stats (`uptime`, `storage`, `network`).
 */
export type AppStatus = StatusListItem & Partial<RuntimeStats>;

/** Why the last account refresh failed; cleared by the next one that works. */
export interface Problem {
  kind: ProblemKind;
  code: string;
  at: number;
  /** When background polling resumes after a rate limit, if it is paused. */
  retryAt?: number;
}

export interface ExtensionStore {
  applications: Map<string, AppSummary>;
  statuses: Map<string, AppStatus>;
  favorited: Set<string>;
  workspaces: Workspace[];
  databases: Map<string, DatabaseSummary>;
  /** Running state of each database (`databases.statusAll`). */
  databaseStatuses: Map<string, StatusListItem>;
  serviceStatus?: ServiceStatus;
  user?: User;
  appsLoaded: boolean;
  problem?: Problem;
  /** When the account last refreshed successfully. */
  lastUpdated?: number;
}

let state: ExtensionStore = {
  applications: new Map(),
  statuses: new Map(),
  favorited: new Set(),
  workspaces: [],
  databases: new Map(),
  databaseStatuses: new Map(),
  appsLoaded: false,
};
const listeners = new Set<(state: ExtensionStore) => void>();

/**
 * Every write replaces the slice it touches (a new Map, Set or array), since
 * `selectAndSubscribe` compares slices with `===`.
 */
function update(patch: Partial<ExtensionStore>): void {
  state = { ...state, ...patch };
  for (const listener of listeners) listener(state);
}

const byId = <T extends { id: string }>(items: T[]) =>
  new Map(items.map((item) => [item.id, item]));

export const $extensionStore = {
  get value(): ExtensionStore {
    return state;
  },
  actions: {
    setApplications: (applications: AppSummary[]) =>
      update({ applications: byId(applications) }),
    setStatus: (status: AppStatus) =>
      update({ statuses: new Map(state.statuses).set(status.id, status) }),
    setStatuses: (statuses: AppStatus[]) => {
      // The list carries running, CPU and RAM only. An opened row's full
      // status (uptime, storage, network) survives the poll while the app
      // keeps running; the poll then re-reads opened rows, which catches a
      // restart made somewhere else.
      const previous = state.statuses;
      update({
        statuses: byId(
          statuses.map((status) => {
            const full = previous.get(status.id);
            return full?.running && status.running
              ? { ...full, ...status }
              : status;
          }),
        ),
      });
    },

    setFavorited: (ids: string[]) => update({ favorited: new Set(ids) }),
    toggleFavorite: (applicationId: string, value?: boolean) => {
      const favorited = new Set(state.favorited);
      const toFavorite = value ?? !favorited.has(applicationId);
      favorited[toFavorite ? "add" : "delete"](applicationId);
      update({ favorited });
    },

    setWorkspaces: (workspaces: Workspace[]) => update({ workspaces }),
    setDatabases: (databases: DatabaseSummary[]) =>
      update({ databases: byId(databases) }),
    setDatabaseStatuses: (statuses: StatusListItem[]) =>
      update({ databaseStatuses: byId(statuses) }),
    setServiceStatus: (serviceStatus?: ServiceStatus) =>
      update({ serviceStatus }),

    getStatus: (applicationId: string) => state.statuses.get(applicationId),

    setUser: (user?: User) => update({ user }),
    setAppsLoaded: (appsLoaded: boolean) => update({ appsLoaded }),
    setProblem: (problem?: Problem) => update({ problem }),
    setLastUpdated: (lastUpdated?: number) => update({ lastUpdated }),
  },
};

/**
 * Subscribes only to the selected slice of the store. The listener fires once
 * with the initial value and then only when the projected value changes by
 * reference equality. Returns a `Disposable` so it can be pushed straight onto
 * `context.subscriptions` or a manager's bag without an extra wrapper.
 */
export function selectAndSubscribe<T>(
  selector: (state: ExtensionStore) => T,
  listener: (value: T) => void,
): Disposable {
  let previous = selector(state);
  listener(previous);
  const onChange = (next: ExtensionStore) => {
    const value = selector(next);
    if (value === previous) return;
    previous = value;
    listener(value);
  };
  listeners.add(onChange);
  return { dispose: () => listeners.delete(onChange) };
}
