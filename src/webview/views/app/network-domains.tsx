import { useEffect, useState } from "preact/hooks";

import type { AppInfo } from "../../protocol";
import {
  Alert,
  Badge,
  Button,
  Card,
  type Column,
  Dialog,
  IconButton,
  Input,
  StatusDot,
  Table,
  Toast,
  Toasts,
  type Tone,
} from "../../components";
import { Icon } from "../../components/icon";
import { t } from "../../l10n";
import {
  type DomainVerification,
  dnsPending,
  dnsRole,
  normalizeDomain,
} from "../../lib/network";
import { call } from "../../rpc";
import { Copyable, Failure, TaskToast, useRpc, useTask } from "../shared/rpc";

// Domains: the default address, the custom domain (and the TXT record a
// domain new to the account has to hold before it is saved), the DNS records
// it needs (with what each one is for, why it isn't active yet, what public
// DNS holds for it, and the alternative SSL record) and the edge cache. The
// site's Settings → Network.

/** `DNSRecord` in the SDK. */
type Record_ = {
  type: "txt" | "cname";
  name: string;
  value: string;
  status: string;
  errors?: string[];
  fallback?: boolean;
  /** The domain goes through the customer's own proxy, which serves HTTPS. */
  proxied?: boolean;
  /** An SSL record of a proxied domain: only needed with the proxy off. */
  optional?: boolean;
  /** What public DNS holds for a TXT record that isn't active yet. */
  observed?: "match" | "mismatch" | "absent";
};

/** Pending records are checked again this often, as the site does. */
const DNS_POLL_MS = 60_000;

const ROLE = {
  traffic: () => t("app.network.dns.role.traffic"),
  ownership: () => t("app.network.dns.role.ownership"),
  certificate: () => t("app.network.dns.role.certificate"),
} as const;

/** What public DNS holds, in words: the next step for a pending record. */
const OBSERVED = {
  match: () => t("app.network.dns.observed.match"),
  mismatch: () => t("app.network.dns.observed.mismatch"),
  absent: () => t("app.network.dns.observed.absent"),
} as const;

function recordStatus(record: Record_): readonly [Tone, string] {
  const { status } = record;
  if (status === "active") return ["green", t("app.network.dns.active")];
  if (/issu|deploy/.test(status)) return ["blue", t("app.network.dns.issuing")];
  // An optional record may stay pending for good: nothing waits on it.
  return [record.optional ? "muted" : "amber", t("app.network.dns.pending")];
}

/**
 * The TXT record that proves a domain is the account's, each part to copy.
 * Not a table: side by side when there is room, one under the other in a
 * narrow editor.
 */
function VerifyRecord({ record }: { record: { name: string; value: string } }) {
  const parts = [
    [t("app.network.dns.type"), "TXT"],
    [t("app.network.dns.name"), record.name],
    [t("app.network.dns.value"), record.value],
  ];
  return (
    <div class="row row--wide">
      {parts.map(([label, text]) => (
        <div class="dns-cell" key={label}>
          <span class="dns-cell__role">{label}</span>
          <Copyable label={t("app.network.copy")} text={text} />
        </div>
      ))}
    </div>
  );
}

export function DomainsSection({
  info,
  onChanged,
}: {
  info: AppInfo;
  onChanged(): void;
}) {
  const [typed, setTyped] = useState("");
  const [removing, setRemoving] = useState(false);
  /** What just went well (a domain saved, the cache cleared), as a toast. */
  const [note, setNote] = useState<string>();
  /**
   * A domain new to the account, waiting on its TXT record. `again`: a new
   * try got the same answer, so the record isn't seen yet.
   */
  const [verify, setVerify] = useState<{
    domain: string;
    step: DomainVerification;
    again: boolean;
  }>();
  const save = useTask();
  const remove = useTask();
  const purge = useTask();

  const checked = typed.trim() ? normalizeDomain(typed) : undefined;
  const error =
    checked && "error" in checked
      ? checked.error === "reserved"
        ? t("app.network.domains.reserved")
        : t("app.network.domains.invalid")
      : undefined;
  const domain = checked && "domain" in checked ? checked.domain : undefined;

  const submit = () => {
    if (!domain) return;
    void save.run(async () => {
      const step = await call<DomainVerification | undefined>(
        "network.domain",
        { domain },
      );
      // Not saved yet, so the field keeps the domain for the next try.
      if (step)
        return setVerify((last) => ({
          domain,
          step,
          again: last?.domain === domain,
        }));
      setVerify(undefined);
      setNote(t("app.network.domains.saved", { DOMAIN: domain }));
      setTyped("");
      onChanged();
    });
  };

  return (
    <div class="stack">
      <div class="grid-2">
        <Card title={t("app.network.domains.default")}>
          <div class="stack stack--tight">
            <p class="muted">{t("app.network.domains.defaultBody")}</p>
            {info.subdomain ? (
              <div class="row row--between">
                <Copyable label={t("app.network.copy")} text={info.subdomain} />
                <Button
                  icon="arrow-square-out"
                  onClick={() =>
                    void call("open", { target: "site", host: info.subdomain })
                  }
                  size="xs"
                  variant="ghost"
                >
                  {t("app.open")}
                </Button>
              </div>
            ) : (
              <p class="muted">{t("app.network.domains.noDefault")}</p>
            )}
          </div>
        </Card>

        <Card title={t("app.network.purge.title")}>
          <div class="stack stack--tight">
            <p class="muted">{t("app.network.purge.body")}</p>
            <div class="row">
              <Button
                busy={purge.busy}
                icon={purge.done ? "check" : "broom"}
                onClick={() =>
                  void purge.run(async () => {
                    await call("network.purge");
                    setNote(t("app.network.purge.done"));
                  })
                }
                size="xs"
                variant="secondary"
              >
                {t("app.network.purge.action")}
              </Button>
            </div>
          </div>
        </Card>
      </div>

      <Card title={t("app.network.domains.custom")}>
        <form
          class="stack stack--tight"
          onSubmit={(event) => {
            event.preventDefault();
            submit();
          }}
        >
          <p class="muted">{t("app.network.domains.customBody")}</p>
          {info.custom ? (
            <div class="row row--between net-domain">
              <span class="row">
                <Icon name="globe" />
                <Copyable label={t("app.network.copy")} text={info.custom} />
              </span>
              <Button
                icon="trash"
                onClick={() => {
                  remove.clear();
                  setRemoving(true);
                }}
                size="xs"
                variant="ghost"
              >
                {t("app.network.domains.remove")}
              </Button>
            </div>
          ) : null}
          <div class="net-form">
            <Input
              aria-label={t("app.network.domains.custom")}
              autoComplete="off"
              class="mono"
              invalid={Boolean(error)}
              onInput={(event) => {
                setTyped(event.currentTarget.value);
                // The step is about the domain that was in the field.
                setVerify(undefined);
              }}
              placeholder={t("app.network.domains.placeholder")}
              spellcheck={false}
              value={typed}
            />
            <Button busy={save.busy} disabled={!domain} size="sm" type="submit">
              {t("app.network.domains.save")}
            </Button>
          </div>
          {error ? <p class="field-error">{error}</p> : null}
          {domain && domain !== typed.trim().toLowerCase() ? (
            <p class="muted">
              {t("app.network.domains.savedAs")}{" "}
              <span class="mono">{domain}</span>
            </p>
          ) : null}
          {verify ? (
            <Alert
              action={
                <Button
                  busy={save.busy}
                  onClick={submit}
                  size="xs"
                  variant="secondary"
                >
                  {t("panel.retry")}
                </Button>
              }
              intent="info"
            >
              <div class="stack stack--tight">
                <p>
                  {t("app.network.domains.verify.body", {
                    DOMAIN: verify.domain,
                  })}
                </p>
                {"name" in verify.step ? (
                  <VerifyRecord record={verify.step} />
                ) : (
                  <p>{verify.step.message}</p>
                )}
                {verify.again ? (
                  <p>{t("app.network.domains.verify.waiting")}</p>
                ) : null}
              </div>
            </Alert>
          ) : null}
        </form>
      </Card>

      {info.custom ? <DnsRecords domain={info.custom} /> : null}

      <Dialog
        busy={remove.busy}
        cancelLabel={t("panel.cancel")}
        confirmLabel={t("app.network.domains.remove")}
        danger
        scene="lost-domain"
        description={t("app.network.domains.removeBody", {
          DOMAIN: info.custom ?? "",
        })}
        onClose={() => setRemoving(false)}
        onConfirm={() =>
          void remove.run(async () => {
            await call("network.domain", { domain: "@" });
            setRemoving(false);
            onChanged();
          })
        }
        open={removing}
        title={t("app.network.domains.removeTitle")}
      >
        {remove.error ? <Failure error={remove.error} /> : null}
      </Dialog>
      <Toasts>
        <TaskToast task={purge} />
        <TaskToast task={save} />
        {note ? (
          <Toast
            dismiss={{
              label: t("panel.dismiss"),
              onClick: () => setNote(undefined),
            }}
            intent="success"
            title={note}
          />
        ) : null}
      </Toasts>
    </div>
  );
}

function DnsRecords({ domain }: { domain: string }) {
  const dns = useRpc<Record_[]>("network.dns", undefined, domain);
  const records = dns.data ?? [];
  const pending = dnsPending(dns.data, dns.error);

  // Records appear and validate on the edge's schedule: look again.
  useEffect(() => {
    if (!pending) return;
    const timer = setInterval(dns.reload, DNS_POLL_MS);
    return () => clearInterval(timer);
  }, [pending, dns.reload]);

  const columns: Column<Record_>[] = [
    {
      key: "type",
      label: t("app.network.dns.type"),
      width: "84px",
      render: (r) => (
        <Badge class="mono" size="sm">
          {r.type.toUpperCase()}
        </Badge>
      ),
    },
    {
      key: "name",
      label: t("app.network.dns.name"),
      render: (r) => (
        <div class="dns-cell">
          <Copyable label={t("app.network.copy")} text={r.name} />
          <span class="dns-cell__role">
            {ROLE[dnsRole(r)]()}
            {r.fallback ? (
              <Badge size="sm" tone="primary">
                {t("app.network.dns.alternative")}
              </Badge>
            ) : null}
            {r.optional ? (
              <Badge size="sm">{t("app.network.dns.optional")}</Badge>
            ) : null}
          </span>
        </div>
      ),
    },
    {
      key: "value",
      label: t("app.network.dns.value"),
      render: (r) => <Copyable label={t("app.network.copy")} text={r.value} />,
    },
    {
      key: "status",
      label: t("app.network.dns.status"),
      width: "30%",
      render: (r) => {
        const [tone, word] = recordStatus(r);
        return (
          <div class="dns-cell">
            <StatusDot label={word} tone={tone} />
            {r.observed && r.status !== "active" ? (
              <span class="dns-cell__role">{OBSERVED[r.observed]()}</span>
            ) : null}
            {r.errors?.length ? (
              <div class="dns-cell__errors">
                <span>{t("app.network.dns.reason")}</span>
                <ul>
                  {r.errors.map((e) => (
                    <li key={e}>{e}</li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>
        );
      },
    },
  ];

  return (
    <Card
      actions={
        <IconButton
          busy={dns.loading}
          icon="arrow-clockwise"
          label={t("command.refresh")}
          onClick={dns.reload}
        />
      }
      title={t("app.network.dns.title")}
    >
      <div class="stack stack--tight">
        <p class="muted">{t("app.network.dns.body")}</p>
        {dns.error ? <Failure error={dns.error} onRetry={dns.reload} /> : null}
        {dns.error && !dns.data ? null : dns.data && !records.length ? (
          <Alert intent="info" title={t("app.network.dns.empty.title")}>
            {t("app.network.dns.empty.body")}
          </Alert>
        ) : (
          <Table
            columns={columns}
            empty={t("generic.loading")}
            label={t("app.network.dns.title")}
            rowKey={(r) => `${r.type}:${r.name}:${r.value}`}
            rows={records}
          />
        )}
        {records.some((r) => r.proxied) ? (
          <Alert intent="info">{t("app.network.dns.proxied")}</Alert>
        ) : null}
        {records.some((r) => r.fallback) ? (
          <Alert intent="info" title={t("app.network.dns.fallback.title")}>
            {t("app.network.dns.fallback.body")}
          </Alert>
        ) : null}
      </div>
    </Card>
  );
}
