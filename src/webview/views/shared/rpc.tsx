import type { ComponentChildren } from "preact";
import { useCallback, useEffect, useRef, useState } from "preact/hooks";

import type { IconName } from "../../icons";
import {
  Alert,
  Button,
  EmptyState,
  IconButton,
  PageHead,
  type SceneName,
  Skeleton,
  Toast,
} from "../../components";
import { t } from "../../l10n";
import {
  call,
  isRoleDenied,
  isSignedOut,
  needsReconnect,
  needsTwoFactor,
  RpcError,
} from "../../rpc";

// What every panel tab needs around its RPC calls: a load with its error,
// one action's feedback (in place, or as a toast), and the way a failure
// reads (a key without the scope offers "Reconnect", never the raw error).

export type Load<T> = {
  data?: T;
  error?: unknown;
  loading: boolean;
  reload(): void;
  /** Replaces the data (a write answered the new list). */
  set(data: T): void;
};

/** Calls `method` on mount, and again on `reload()` or when `key` changes. */
export function useRpc<T>(method: string, params?: unknown, key = ""): Load<T> {
  const [state, setState] = useState<{ data?: T; error?: unknown }>({});
  const [loading, setLoading] = useState(true);
  const [round, setRound] = useState(0);
  const latest = useRef(0);

  // `key` stands for `params`, which is a new object on every render.
  useEffect(() => {
    const ticket = ++latest.current;
    setLoading(true);
    call<T>(method, params).then(
      (data) => {
        if (ticket !== latest.current) return;
        setState({ data });
        setLoading(false);
      },
      (error: unknown) => {
        if (ticket !== latest.current) return;
        // A failed reload keeps what was on screen next to its error.
        setState((previous) => ({ data: previous.data, error }));
        setLoading(false);
      },
    );
  }, [method, key, round]);

  return {
    ...state,
    loading,
    reload: useCallback(() => setRound((n) => n + 1), []),
    set: useCallback((data: T) => setState({ data }), []),
  };
}

export type Task = {
  busy: boolean;
  /** Just finished well: for a moment, the button says so. */
  done: boolean;
  error?: unknown;
  run<T>(work: () => Promise<T>): Promise<T | undefined>;
  clear(): void;
};

/**
 * One action's feedback in place, never a notification: busy while it
 * runs, then "done" for two seconds, or its error until the next try.
 */
export function useTask(): Task {
  const [state, setState] = useState<{
    busy: boolean;
    done: boolean;
    error?: unknown;
  }>({ busy: false, done: false });
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const run = useCallback(async <T,>(work: () => Promise<T>) => {
    clearTimeout(timer.current);
    setState({ busy: true, done: false });
    try {
      const result = await work();
      setState({ busy: false, done: true });
      timer.current = setTimeout(
        () => setState({ busy: false, done: false }),
        2000,
      );
      return result;
    } catch (error) {
      setState({ busy: false, done: false, error });
      return undefined;
    }
  }, []);

  return {
    ...state,
    run,
    clear: useCallback(() => setState({ busy: false, done: false }), []),
  };
}

/** A dialog closed without a choice: a task's result, never reported. */
export class Canceled extends Error {}

const messageOf = (error: unknown) =>
  error instanceof Error ? error.message : t("panel.error.body");

/**
 * A database busy with its own work (moving to a new version, restoring a
 * snapshot) refuses changes until it ends: a wait, not a failure.
 */
const HELD = new Set(["UPGRADE_IN_PROGRESS", "RESTORE_IN_PROGRESS"]);

/**
 * A task as a toast (inside <Toasts>): `busy` while it runs, `done` for the
 * two seconds after, and its error until dismissed or the next try. Renders
 * nothing while the task is idle. Its host sends `panel.dismiss`.
 */
export function TaskToast({
  task,
  busy,
  done,
}: {
  task: Task;
  /** What is happening ("Restarting my-bot"); leave out when a button shows it. */
  busy?: string;
  /** What happened; leave out when the screen already shows it. */
  done?: string;
}) {
  if (task.busy) return busy ? <Toast busy title={busy} /> : null;
  if (task.error)
    return <FailureToast error={task.error} onDismiss={task.clear} />;
  return task.done && done ? <Toast intent="success" title={done} /> : null;
}

/** A failed action as a toast (inside <Toasts>), until it is dismissed. */
export function FailureToast({
  error,
  onDismiss,
}: {
  error: unknown;
  onDismiss: () => void;
}) {
  if (error instanceof Canceled) return null;
  return (
    <Toast
      dismiss={{ label: t("panel.dismiss"), onClick: onDismiss }}
      intent="danger"
      title={messageOf(error)}
    />
  );
}

/** How a failure reads, and what a read that failed draws. */
type Told = {
  intent: "info" | "warning" | "danger";
  icon?: IconName;
  title: string;
  body?: string;
  action?: ComponentChildren;
  scene: SceneName;
};

/**
 * Signed out gets "Connect account"; a key from before 6.0 without the
 * scope gets "Reconnect"; a rate limit (429) a calm note to wait; a
 * workspace role that doesn't allow it (403) its words without the red or a
 * retry; a workspace that requires two-step verification the page that turns
 * it on; anything else its message (already in words, from the host), with
 * "Try again" when the caller can retry.
 */
function tell(error: unknown, onRetry?: () => void, title?: string): Told {
  const reconnect = (label: string) => (
    <Button
      onClick={() => void call("reconnect")}
      size="xs"
      variant="secondary"
    >
      {label}
    </Button>
  );
  // Signed out: a calm way back; sign-in opens only from this button.
  if (isSignedOut(error))
    return {
      intent: "warning",
      title: t("sidebar.signIn.title"),
      action: reconnect(t("command.setApiKey")),
      scene: "key",
    };
  if (needsReconnect(error))
    return {
      intent: "warning",
      title: t("panel.reconnect.title"),
      body: t("panel.reconnect.body"),
      action: reconnect(t("panel.reconnect.action")),
      scene: "key",
    };
  // A workspace role that doesn't allow it: said calmly, with no retry.
  if (isRoleDenied(error))
    return {
      intent: "warning",
      icon: "lock-simple",
      title: messageOf(error),
      scene: "lock",
    };
  const retry = onRetry ? (
    <Button onClick={onRetry} size="xs" variant="secondary">
      {t("panel.retry")}
    </Button>
  ) : undefined;
  if (needsTwoFactor(error))
    return {
      intent: "warning",
      icon: "lock-simple",
      title: t("problem.twoFactor.title"),
      body: messageOf(error),
      action: (
        <>
          <Button
            onClick={() => void call("link", { key: "security" })}
            size="xs"
            variant="secondary"
          >
            {t("problem.twoFactor.action")}
          </Button>
          {retry}
        </>
      ),
      scene: "lock",
    };
  if (error instanceof RpcError && error.status === 429)
    return {
      intent: "warning",
      icon: "clock-counter-clockwise",
      title: t("problem.rateLimit.title"),
      body: messageOf(error),
      action: retry,
      scene: "cut",
    };
  if (error instanceof RpcError && HELD.has(error.code))
    return {
      intent: "info",
      icon: "clock-counter-clockwise",
      title: messageOf(error),
      action: retry,
      scene: "cut",
    };
  return {
    intent: "danger",
    title: title ?? messageOf(error),
    body: title ? messageOf(error) : undefined,
    action: retry,
    scene: "cut",
  };
}

/**
 * A failure in words. An action's (in a form, a dialog) is an alert. A read
 * that failed (`onRetry`) is drawn where its content would be: a row, or the
 * whole panel when it has a `title`; its cross is red for a failure and
 * amber when it is only a wait.
 */
export function Failure({
  error,
  onRetry,
  title,
}: {
  error: unknown;
  onRetry?: () => void;
  /** A heading over the message, for a panel that failed to load. */
  title?: string;
}) {
  if (error instanceof Canceled) return null;
  const told = tell(error, onRetry, title);
  if (!onRetry)
    return (
      <Alert
        action={told.action}
        icon={told.icon}
        intent={told.intent}
        title={told.title}
      >
        {told.body}
      </Alert>
    );
  return (
    <EmptyState
      action={told.action}
      description={told.body}
      role={told.intent === "info" ? "status" : "alert"}
      row={!title}
      scene={title && told.scene === "cut" ? "gone" : told.scene}
      title={told.title}
      tone={told.intent === "danger" ? "failed" : undefined}
    />
  );
}

/**
 * A value with a copy button that says it copied (the host's `copy`).
 * `line`: on one line, cut with an ellipsis, the whole value as its tooltip.
 */
export function Copyable({
  text,
  label,
  line,
}: {
  text: string;
  label: string;
  line?: boolean;
}) {
  const [copied, setCopied] = useState(false);
  return (
    <span class={line ? "copyable copyable--line" : "copyable"}>
      <span class="mono copyable__text" title={line ? text : undefined}>
        {text}
      </span>
      <IconButton
        icon={copied ? "check" : "copy"}
        label={copied ? t("app.copied") : label}
        onClick={() =>
          void call("copy", { text }).then(() => {
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
          })
        }
      />
    </span>
  );
}

/** An app or database panel before its first answer: header, tabs, four stats. */
export function PanelSkeleton() {
  return (
    <main aria-busy="true" class="page">
      <PageHead>
        <div class="page__identity" data-calm="">
          <Skeleton height={40} width={40} />
          <div class="page__names">
            <Skeleton height={20} width={180} />
            <Skeleton height={14} width={320} />
          </div>
        </div>
      </PageHead>
      <Skeleton height={40} />
      <div class="row row--fill">
        {[0, 1, 2, 3].map((col) => (
          <Skeleton col={col} height={104} key={col} />
        ))}
      </div>
    </main>
  );
}
