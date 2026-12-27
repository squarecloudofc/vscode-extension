import type { ComponentChildren } from "preact";
import { useEffect } from "preact/hooks";

import type { AccountPanelState, SidebarItem, SidebarState } from "../protocol";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  IconButton,
  Menu,
  Skeleton,
  Stat,
  StatGrid,
  StatusDot,
  UsageBar,
} from "../components";
import { Icon, Logo, LogoMark } from "../components/icon";
import { PageHead } from "../components/mosaic";
import { locale, t } from "../l10n";
import { formatBytes } from "../lib/format";
import { call } from "../rpc";
import {
  clock,
  Empty,
  INCIDENT_STATUS,
  type Kind,
  Needs,
  Problem,
  RowActions,
  ramOf,
  run,
  STATUS,
  Stale,
  SUMMARY,
  shortRam,
  useLifecycle,
} from "./sidebar";

// The account overview: what the sidebar shows for Personal, on a whole
// editor tab. The status bar item opens it. The host (src/panels/account.ts)
// sends the sidebar's own state as `overview`, and the actions are the
// sidebar's, so the two can't disagree.

type Blob = NonNullable<SidebarState["blob"]>;

const open = (kind: Kind | "blob", id: string) => call("open", { kind, id });
const count = (n: number) => new Intl.NumberFormat(locale()).format(n);

export function AccountPanel({
  state,
}: {
  state: AccountPanelState | undefined;
}) {
  // The page is up: the host answers with the first state, then follows.
  useEffect(() => void call("watch").catch(() => undefined), []);

  const overview = state?.overview;
  if (overview?.signIn)
    return (
      <main class="page">
        <EmptyState
          action={
            <Button onClick={() => run("setApiKey")}>
              {t("command.setApiKey")}
            </Button>
          }
          scene="connect"
          title={t("sidebar.signIn.title")}
        />
      </main>
    );
  const account = overview?.account;
  if (!overview || !account)
    return overview?.problem ? (
      <main class="page">
        <Problem problem={overview.problem} />
      </main>
    ) : (
      <PanelSkeleton />
    );

  const { apps, databases, blob, service } = overview;
  const [serviceTone, serviceLabel] = (
    SUMMARY[service?.summary ?? "unknown"] ?? SUMMARY.unknown
  )();
  const needs =
    (overview.needs?.stopped.length ?? 0) +
    (overview.needs?.planDays === undefined ? 0 : 1);
  const [ramUsed, ramLimit] = ramOf(account.ramUsed, account.ramLimit).split(
    " / ",
  );
  // Nothing deployed: the empty state below has the one button to press.
  const empty = !apps.length && !databases.length;

  return (
    <main class="page">
      <PageHead>
        <div class="page__identity" data-calm="">
          <span class="page__logo">
            <LogoMark size={24} />
          </span>
          <div class="page__names">
            <div class="row">
              <h1 class="page__title">{account.name}</h1>
              {account.plan ? (
                <Badge class="side__plan" tier={account.plan}>
                  {account.plan}
                </Badge>
              ) : null}
            </div>
            <p class="page__meta">
              <span>{t("account.personal")}</span>
              {overview.updatedAt ? (
                <span>
                  {t("panel.metrics.updated", {
                    TIME: clock(overview.updatedAt),
                  })}
                </span>
              ) : null}
            </p>
          </div>
        </div>
        <div class="page__actions" data-calm="">
          {empty ? null : account.ramLimit ? (
            <>
              <Button
                icon="database"
                onClick={() => run("createDatabase")}
                size="xs"
                variant="secondary"
              >
                {t("command.createDatabase")}
              </Button>
              <Button
                icon="upload-simple"
                onClick={() => run("uploadApplication")}
                size="xs"
              >
                {t("command.uploadApplication")}
              </Button>
            </>
          ) : (
            <Button onClick={() => call("link", { key: "pricing" })} size="xs">
              {t("problem.plan.action")}
            </Button>
          )}
          <Menu
            items={[
              {
                label: t("command.refresh"),
                icon: "arrow-clockwise",
                onSelect: () => void call("refresh"),
              },
              "separator",
              ...(["dashboard", "docs", "support"] as const).map((key) => ({
                label: LINK_LABEL[key](),
                icon: "arrow-square-out" as const,
                onSelect: () => void call("link", { key }),
              })),
            ]}
            label={t("dashboard.more")}
          />
        </div>
      </PageHead>

      {overview.problem ? (
        <Stale at={overview.updatedAt} class="" kind={overview.problem.kind} />
      ) : null}

      {needs ? (
        <Needs needs={overview.needs} />
      ) : empty ? null : (
        <p class="account__line">
          <StatusDot label={t("account.allClear")} pulse={false} tone="green" />
        </p>
      )}

      <StatGrid columns={blob ? 4 : 3}>
        <Stat
          hint={
            account.ramLimit
              ? t("account.ofPlan", {
                  PERCENT: new Intl.NumberFormat(locale(), {
                    style: "percent",
                  }).format(account.ramUsed / account.ramLimit),
                })
              : undefined
          }
          label={t("dashboard.ramUsed")}
          unit={account.ramLimit ? `/ ${ramLimit}` : undefined}
          value={account.ramLimit ? ramUsed : t("dashboard.ramUnavailable")}
        >
          {account.ramLimit ? (
            <UsageBar percent={(account.ramUsed / account.ramLimit) * 100} />
          ) : null}
        </Stat>
        <FleetStat items={apps} kind="app" label={t("view.apps.title")} />
        <FleetStat
          items={databases}
          kind="database"
          label={t("view.databases.title")}
        />
        {blob ? <BlobStat blob={blob} /> : null}
      </StatGrid>

      {empty ? (
        <Empty account={account} personal />
      ) : (
        <>
          <Resources
            add={{
              command: "uploadApplication",
              label: t("command.uploadApplication"),
            }}
            items={apps}
            kind="app"
            title={t("view.apps.title")}
          />
          <Resources
            add={{
              command: "createDatabase",
              label: t("command.createDatabase"),
            }}
            items={databases}
            kind="database"
            title={t("view.databases.title")}
          />
        </>
      )}

      <footer class="account__line account__service">
        <StatusDot label={serviceLabel} pulse={false} tone={serviceTone} />
        {service?.incidents.length ? (
          <ul>
            {service.incidents.map((incident) => (
              <li key={incident.title}>
                {incident.title}
                <span class="muted">
                  {(
                    INCIDENT_STATUS[incident.status] ?? (() => incident.status)
                  )()}
                </span>
              </li>
            ))}
          </ul>
        ) : null}
        <button
          class="link-button"
          onClick={() => call("link", { key: "status" })}
          type="button"
        >
          {t("serviceStatus.openPage")}
        </button>
      </footer>
    </main>
  );
}

const LINK_LABEL = {
  dashboard: () => t("sidebar.links.dashboard"),
  docs: () => t("sidebar.links.docs"),
  support: () => t("sidebar.links.support"),
};

/** How many run, and one square for each: its shape is its status, and it opens it. */
function FleetStat({
  items,
  kind,
  label,
}: {
  items: SidebarItem[];
  kind: Kind;
  label: string;
}) {
  const online = items.filter((item) => item.status === "online").length;
  const offline = items.filter((item) => item.status === "offline").length;
  return (
    <Stat
      hint={
        offline ? t("account.offline", { COUNT: count(offline) }) : undefined
      }
      label={label}
      unit={t("account.online", { TOTAL: count(items.length) })}
      value={count(online)}
    >
      {items.length ? (
        <ul aria-label={label} class="fleet">
          {items.map((item) => {
            const [tone, word] = STATUS[item.status]();
            return (
              <li key={item.id}>
                <button
                  aria-label={`${item.name}, ${word}`}
                  class={`fleet__cell status--${tone}`}
                  onClick={() => open(kind, item.id)}
                  title={`${item.name} · ${word}`}
                  type="button"
                />
              </li>
            );
          })}
        </ul>
      ) : null}
    </Stat>
  );
}

function BlobStat({ blob }: { blob: Blob }) {
  const objects = count(blob.objects);
  return (
    <Stat
      hint={
        <button
          class="link-button"
          onClick={() => open("blob", "account")}
          type="button"
        >
          {new Intl.PluralRules(locale()).select(blob.objects) === "one"
            ? t("sidebar.blob.object", { COUNT: objects })
            : t("sidebar.blob.objects", { COUNT: objects })}
        </button>
      }
      label="Blob"
      unit={
        blob.included
          ? `/ ${formatBytes(blob.included, locale(), 1, 1000)}`
          : undefined
      }
      value={formatBytes(blob.storage, locale(), 1, 1000)}
    >
      {blob.included ? (
        <UsageBar percent={(blob.storage / blob.included) * 100} />
      ) : null}
    </Stat>
  );
}

/** Applications or databases as a table: status, name, CPU, memory, actions. */
function Resources({
  kind,
  title,
  items,
  add,
}: {
  kind: Kind;
  title: string;
  items: SidebarItem[];
  add: { command: string; label: string };
}) {
  if (!items.length) return null;
  return (
    <Card
      actions={
        <IconButton
          icon="plus"
          label={add.label}
          onClick={() => run(add.command)}
        />
      }
      flush
      title={
        <>
          {title}
          <span class="side__count mono">{items.length}</span>
        </>
      }
    >
      <div class="table-wrap table-wrap--flush">
        <table aria-label={title} class="table account__table">
          <thead>
            <tr>
              <Th>{t("app.deploys.status")}</Th>
              <Th>{t("app.files.name")}</Th>
              <Th>{t("panel.metrics.cpu")}</Th>
              <Th>{t("dashboard.ramUsed")}</Th>
              <Th>
                <span class="visually-hidden">{t("panel.actions")}</span>
              </Th>
            </tr>
          </thead>
          <tbody>
            {items.map((item) => (
              <ResourceRow item={item} key={item.id} kind={kind} />
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

const Th = ({ children }: { children: ComponentChildren }) => (
  <th scope="col">{children}</th>
);

function ResourceRow({ item, kind }: { item: SidebarItem; kind: Kind }) {
  const row = useLifecycle(item, kind);
  const running = !row.pending && item.status === "online";
  // "120.4MB" from the API: megabytes in use, against what it was given.
  const used = running ? Number.parseFloat(item.ram ?? "") : Number.NaN;
  const limit = item.memory
    ? formatBytes(item.memory * 1024 ** 2, locale(), 1)
    : undefined;
  return (
    <tr>
      <td>
        <StatusDot label={row.label} tone={row.tone} />
      </td>
      <td>
        <span class="account__name">
          <Logo kind={kind} value={item.type} />
          <button
            class="link-button"
            onClick={() => open(kind, item.id)}
            title={item.name}
            type="button"
          >
            {item.name}
          </button>
          {item.favorite ? (
            <Icon class="side-row__star" fill name="star" size={12} />
          ) : null}
        </span>
      </td>
      <td class="mono">{(running && item.cpu) || "—"}</td>
      <td>
        <span class="account__ram">
          {item.memory && Number.isFinite(used) ? (
            <UsageBar percent={(used / item.memory) * 100} />
          ) : null}
          <span class="mono">
            {Number.isFinite(used) ? shortRam(item.ram) : "—"}
            {limit ? ` / ${limit}` : null}
          </span>
        </span>
      </td>
      <td class="end">
        <span class="account__actions">
          <RowActions item={item} kind={kind} row={row} />
        </span>
      </td>
    </tr>
  );
}

function PanelSkeleton() {
  return (
    <main aria-busy="true" aria-label={t("generic.loading")} class="page">
      <PageHead>
        <div class="page__identity" data-calm="">
          <Skeleton height={40} width={40} />
          <div class="page__names">
            <Skeleton height={20} width={180} />
            <Skeleton height={14} width={260} />
          </div>
        </div>
      </PageHead>
      <div class="row row--fill">
        {[0, 1, 2, 3].map((col) => (
          <Skeleton col={col} height={104} key={col} />
        ))}
      </div>
      <Skeleton height={240} />
    </main>
  );
}
