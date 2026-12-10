// The pure half of workspaces: the id a member reaches a shared resource
// by, what each role may do with a shared database, the icon lists and a
// member's deadline. The hosts (src/panels/workspace.ts, database.ts) and
// the webview share it. No imports: `node --test` loads this file.

export type Role = "owner" | "admin" | "maintain" | "manager" | "view";

/** `<resourceId>-<workspaceId>` in its halves; a plain id has no workspace. */
export function sharedId(id: string): { id: string; workspace?: string } {
  const at = id.indexOf("-");
  return at < 0 ? { id } : { id: id.slice(0, at), workspace: id.slice(at + 1) };
}

const RANK: Record<Role, number> = {
  view: 0,
  manager: 1,
  maintain: 2,
  admin: 3,
  owner: 4,
};

/**
 * What a role may do with a database, as the API enforces it. Every member
 * reads it (status, metrics). `power`: start and stop. `data`: the port, the
 * certificate, listing and creating snapshots. `admin`: resetting the
 * credentials and restoring a snapshot. `owner`: rename, memory, delete.
 * A role this doesn't know reads only.
 */
export function databaseReach(role: string) {
  const rank = Object.hasOwn(RANK, role) ? RANK[role as Role] : 0;
  return {
    power: rank >= 1,
    data: rank >= 2,
    admin: rank >= 3,
    owner: rank >= 4,
  };
}

/** The API's icon names, in its order; any other is INVALID_ICON. */
export const WORKSPACE_ICON_NAMES = [
  "briefcase",
  "buildings",
  "code",
  "terminal",
  "rocket",
  "robot",
  "game-controller",
  "storefront",
  "shopping-cart",
  "globe",
  "lightning",
  "flask",
  "graduation-cap",
  "heart",
  "music-note",
  "camera",
  "palette",
  "chat-circle",
  "users-three",
  "shield-check",
  "database",
  "cpu",
  "leaf",
  "star",
] as const;
export type WorkspaceIconName = (typeof WORKSPACE_ICON_NAMES)[number];

/** The API's icon colours, each as the oklch hue the site draws it in. */
export const WORKSPACE_ICON_HUES = {
  blue: 250,
  violet: 290,
  pink: 350,
  red: 25,
  orange: 55,
  amber: 80,
  green: 150,
  teal: 190,
} as const;
export type WorkspaceIconColor = keyof typeof WORKSPACE_ICON_HUES;
export const WORKSPACE_ICON_COLORS = Object.keys(
  WORKSPACE_ICON_HUES,
) as WorkspaceIconColor[];

/** An icon the API takes: both halves from its lists. */
export const isWorkspaceIcon = (
  icon: unknown,
): icon is { name: WorkspaceIconName; color: WorkspaceIconColor } => {
  const { name, color } = (icon ?? {}) as Record<string, unknown>;
  return (
    WORKSPACE_ICON_NAMES.includes(name as WorkspaceIconName) &&
    WORKSPACE_ICON_COLORS.includes(color as WorkspaceIconColor)
  );
};

/**
 * A workspace's name, as the API takes it: 1 to 32 letters (accents too),
 * numbers, spaces, hyphens or underscores, with a letter or number in it.
 */
export const isWorkspaceName = (name: string) =>
  /^(?=.*[\p{L}\p{N}])[\p{L}\p{N}_\- ]{1,32}$/u.test(name);

/** One request shares at most this many applications or databases. */
export const SHARE_MAX = 20;

/**
 * The last day a deadline can name. The API takes up to 365 days ahead,
 * and the end of the 365th local day would pass that.
 */
export const MEMBER_MAX_DAYS = 364;

const pad = (n: number) => String(n).padStart(2, "0");

/** Local `YYYY-MM-DD` of today plus `days`: what `<input type="date">` holds. */
export function addDaysYmd(days: number, now = new Date()): string {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + days);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** The local day (`YYYY-MM-DD`) an ISO time falls on. */
export const ymdOf = (iso: string): string => addDaysYmd(0, new Date(iso));

/**
 * The end of that local day, as ISO. The bare date would be midnight UTC,
 * which west of Greenwich is the evening before. Not a date: undefined.
 */
export function endOfLocalDay(ymd: string): string | undefined {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd);
  if (!match) return undefined;
  const [, y, m, d] = match.map(Number);
  const end = new Date(y, m - 1, d, 23, 59, 59);
  // `2026-02-31` rolls into March: not the day that was typed.
  return end.getDate() === d ? end.toISOString() : undefined;
}
