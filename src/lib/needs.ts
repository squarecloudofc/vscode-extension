import type { ExtensionStore } from "@/lib/store";
import type { NeedsYou } from "@/webview/protocol";

// Type imports only: `node --test` loads this file as it is.

const DAY_MS = 86_400_000;

/**
 * How close to its end a plan is certainly due. The site's dashboard shows
 * its line 14 days out, but only to an account with no saved card, which it
 * reads from a call an API key doesn't get: `GET /v2/users/me` says when the
 * plan ends, not whether it renews on its own. What it does show is the
 * renewal itself: a saved card is charged 3 days before the end, and a plan
 * that renewed ends a period later. So a plan still under 3 days from its
 * end has no card, or had it refused, and anything earlier would nag the
 * accounts that renew by themselves. The hour is for the charge to land.
 */
export const PLAN_DUE_MS = 3 * DAY_MS - 3_600_000;

/**
 * What needs the user, as the site's dashboard counts it: your favorites
 * that stopped, and a plan about to end without renewing (`PLAN_DUE_MS`).
 * The activity bar's badge, the status bar and both "Needs you" strips read
 * this, so they always agree.
 */
export function needsYou(
  state: Pick<
    ExtensionStore,
    "favorited" | "applications" | "statuses" | "user"
  >,
  now = Date.now(),
): NeedsYou {
  const stopped: NeedsYou["stopped"] = [];
  for (const id of state.favorited) {
    const app = state.applications.get(id);
    // No status yet is not "stopped": only an answer that says so counts.
    if (app && state.statuses.get(id)?.running === false)
      stopped.push({ id, name: app.name });
  }
  stopped.sort((a, b) => a.name.localeCompare(b.name));

  const ends = state.user?.plan.duration;
  const left = ends ? ends - now : 0;
  return {
    stopped,
    planDays:
      left > 0 && left <= PLAN_DUE_MS ? Math.floor(left / DAY_MS) : undefined,
  };
}

export const needsCount = (needs: NeedsYou): number =>
  needs.stopped.length + (needs.planDays === undefined ? 0 : 1);
