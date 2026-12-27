import type { SquareCloudAPI } from "@squarecloud/api";

import { t } from "@/lib/l10n";
import { isApiError } from "@/lib/utils/errors";
import {
  cleanFilters,
  type DomainVerification,
  normalizeDomain,
  verificationRecord,
} from "@/webview/lib/network";

import type { Handlers } from "../panel-manager";
import { field } from "../resource";

/** The window the webview asked for: two ISO timestamps. */
function windowOf(params: unknown): [string, string] {
  const [start, end] = [field(params, "start"), field(params, "end")];
  if (
    typeof start !== "string" ||
    typeof end !== "string" ||
    Number.isNaN(Date.parse(start)) ||
    Number.isNaN(Date.parse(end))
  )
    throw new Error(t("app.network.range.invalid"));
  return [start, end];
}

/**
 * The Network tab's RPC methods (`network.*` in AppMethod). Analytics,
 * errors and performance answer null for a window without traffic. Only
 * `network.outbound` works for an app that isn't a website.
 */
export function networkHandlers(
  id: string,
  client: () => Promise<SquareCloudAPI>,
): Handlers {
  const network = async () => (await client()).apps.network;
  return {
    "network.analytics": async (params) =>
      (await network()).analytics(
        id,
        ...windowOf(params),
        cleanFilters(field(params, "filters")),
      ),

    "network.errors": async (params) =>
      (await network()).errors(id, ...windowOf(params), {
        include_4xx: field(params, "include4xx") === true,
      }),

    "network.logs": async (params) =>
      (await network()).logs(id, ...windowOf(params)),

    "network.performance": async (params) =>
      (await network()).performance(id, ...windowOf(params)),

    "network.dns": async () => (await network()).dns(id),

    /**
     * Sets a custom domain (checked as the site does), or `@` removes it. A
     * domain new to the account isn't a failure but a step: the answer is
     * the TXT record to create before asking again (DomainVerification).
     */
    "network.domain": async (params) => {
      const typed = field(params, "domain");
      if (typed === "@") return (await network()).setDomain(id, "@");
      const checked =
        typeof typed === "string" ? normalizeDomain(typed) : undefined;
      if (!checked || "error" in checked)
        throw new Error(t("app.network.domains.invalid"));
      try {
        await (await network()).setDomain(id, checked.domain);
      } catch (error) {
        if (!isApiError(error) || error.code !== "DOMAIN_NOT_VERIFIED")
          throw error;
        const step: DomainVerification = verificationRecord(error.message) ?? {
          message: error.message,
        };
        return step;
      }
    },

    "network.purge": async () => (await network()).purgeCache(id),

    /** The last 15 minutes of connections the app opened; 10 calls a minute. */
    "network.outbound": async () => (await network()).outbound(id),
  };
}
