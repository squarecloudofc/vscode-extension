import { useMemo } from "preact/hooks";

import {
  Badge,
  Card,
  Chart,
  type Column,
  EmptyState,
  IconButton,
  Skeleton,
  Stat,
  StatGrid,
  Table,
} from "../../components";
import { Icon } from "../../components/icon";
import { NAV_ICON } from "../../icons";
import { locale, t } from "../../l10n";
import { formatBytes, formatCount, formatTime } from "../../lib/format";
import { type Outbound, outboundTotals } from "../../lib/network";
import { isRoleDenied, RpcError } from "../../rpc";
import { ChartCell } from "../shared/metrics";
import { Failure, useRpc } from "../shared/rpc";

// Outbound: who the app connected to in the last 15 minutes, the other
// direction of the access logs. It works for every app, not only websites.
// The API takes 10 reads a minute for an app, so nothing here polls: the
// answer stays until Refresh.
// ponytail: each visit to the section reads again; keep the answer in
// NetworkTab if people run into the limit by switching sections.

type Host = Outbound["hosts"][number];

export function OutboundSection() {
  const lang = locale();
  const load = useRpc<Outbound>("network.outbound");
  const data = load.data;
  const totals = useMemo(() => data && outboundTotals(data), [data]);
  const minutes = useMemo(
    () =>
      (data?.connections_per_minute ?? [])
        .map((p) => ({ t: Date.parse(p.at), count: p.count }))
        .filter((r) => Number.isFinite(r.t))
        .sort((a, b) => a.t - b.t),
    [data],
  );

  if (load.error && !data) {
    // A workspace Viewer can't read it, and a node may not record it:
    // neither is a failure.
    if (isRoleDenied(load.error))
      return (
        <EmptyState
          description={t("app.network.outbound.role")}
          icon="lock-simple"
          title={t("app.role")}
        />
      );
    if (
      load.error instanceof RpcError &&
      load.error.code === "OUTBOUND_UNAVAILABLE"
    )
      return (
        <EmptyState
          description={t("app.network.outbound.unavailable.body")}
          icon={NAV_ICON.network}
          title={t("app.network.outbound.unavailable.title")}
        />
      );
    return <Failure error={load.error} onRetry={load.reload} />;
  }
  if (!data || !totals)
    return (
      <div aria-busy="true" class="stack">
        <Skeleton height={104} />
        <Skeleton height={240} />
      </div>
    );

  const count = (n: number) => formatCount(n, lang);
  const time = (iso: string | null) =>
    iso ? formatTime(Date.parse(iso), lang) : "—";
  const refresh = (
    <div class="row">
      {data.window.from && data.window.to ? (
        <span class="muted mono metrics-head__stamp">
          {time(data.window.from)} – {time(data.window.to)}
        </span>
      ) : null}
      <IconButton
        busy={load.loading}
        icon="arrow-clockwise"
        label={t("command.refresh")}
        onClick={load.reload}
      />
    </div>
  );

  const columns: Column<Host>[] = [
    {
      key: "host",
      label: t("app.network.outbound.host"),
      render: (h) => (
        <div class="dns-cell">
          <span class="row row--tight">
            <span class="mono net-path">{h.host}</span>
            {h.platform ? <Badge size="sm">{h.platform}</Badge> : null}
          </span>
          {h.destinations.length ? (
            <span class="dns-cell__role mono">{h.destinations.join(", ")}</span>
          ) : null}
        </div>
      ),
    },
    {
      key: "protocol",
      label: t("app.network.filter.protocol"),
      mono: true,
      width: "96px",
      render: (h) => h.protocol?.toUpperCase() ?? "—",
    },
    {
      key: "connections",
      label: t("app.network.outbound.connections"),
      align: "end",
      mono: true,
      render: (h) => `${h.approx ? "≈ " : ""}${count(h.connections)}`,
    },
    {
      key: "rate",
      label: t("app.network.outbound.rate"),
      align: "end",
      mono: true,
      render: (h) =>
        h.requests_per_second === null
          ? "—"
          : h.requests_per_second.toLocaleString(lang, {
              maximumFractionDigits: 2,
            }),
    },
    {
      key: "bytes",
      label: t("app.network.sent"),
      align: "end",
      mono: true,
      render: (h) =>
        h.bytes_out === null ? "—" : formatBytes(h.bytes_out, lang, 1),
    },
    {
      key: "last",
      label: t("app.network.outbound.lastSeen"),
      align: "end",
      mono: true,
      render: (h) => <span class="net-time">{time(h.last_seen)}</span>,
    },
  ];

  if (!data.hosts.length)
    return (
      <EmptyState
        action={refresh}
        description={t("app.network.outbound.empty.body")}
        icon={NAV_ICON.network}
        title={t("app.network.outbound.empty.title")}
      />
    );

  return (
    <div class="stack">
      <div class="section-head">
        <h3 class="label">{t("app.network.outbound.window")}</h3>
        {refresh}
      </div>
      {load.error ? <Failure error={load.error} /> : null}
      <StatGrid columns={3}>
        <Stat
          label={t("app.network.outbound.hosts")}
          value={count(totals.hosts)}
        />
        <Stat
          label={t("app.network.outbound.connections")}
          value={count(totals.connections)}
        />
        <Stat
          label={t("app.network.sent")}
          value={
            totals.bytes === null ? "—" : formatBytes(totals.bytes, lang, 1)
          }
        />
      </StatGrid>
      {minutes.length > 1 ? (
        <div class="metrics-grid">
          <ChartCell label={t("app.network.outbound.perMinute")}>
            <Chart
              data={minutes}
              height={160}
              label={t("app.network.outbound.perMinute")}
              series={[
                {
                  key: "count",
                  name: t("app.network.outbound.connections"),
                  color: "var(--sq-chart-1)",
                },
              ]}
              valueFormat={(v) => v.toLocaleString(lang)}
              x="t"
              xFormat={(v) => formatTime(v, lang)}
              yFormat={count}
            />
          </ChartCell>
        </div>
      ) : null}
      <Card flush title={t("app.network.outbound.hosts")}>
        <Table
          class="table-wrap--flush"
          columns={columns}
          label={t("app.network.outbound.hosts")}
          rowKey={(h) => `${h.host}:${h.protocol}`}
          rows={data.hosts}
        />
      </Card>
      {data.other.hosts || totals.approx ? (
        <p class="muted net-note">
          <Icon name="info" size={14} />
          {[
            data.other.hosts
              ? t("app.network.outbound.other", {
                  HOSTS: count(data.other.hosts),
                  CONNECTIONS: count(data.other.connections),
                })
              : "",
            totals.approx ? t("app.network.outbound.approx") : "",
          ]
            .filter(Boolean)
            .join(" ")}
        </p>
      ) : null}
    </div>
  );
}
