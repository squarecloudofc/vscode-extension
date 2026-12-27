import type { ComponentChildren } from "preact";

import { cx } from "../lib/cx";

/** status-tone.ts: green Online, red Offline, amber in transition, muted unknown. */
export type Tone = "green" | "amber" | "red" | "blue" | "muted";

/**
 * The one way to show a status: an 8 px dot and its word, never a pill. The
 * dot's shape says the state as well as its colour: full (green, running),
 * hollow (red, stopped), half (muted, unknown), and amber breathes while
 * something is in transition.
 */
export function StatusDot({
  tone,
  label,
  pulse = tone === "amber",
  class: className,
}: {
  tone: Tone;
  label: ComponentChildren;
  pulse?: boolean;
  class?: string;
}) {
  return (
    <span class={cx("status", `status--${tone}`, className)}>
      <span
        aria-hidden="true"
        class={cx("status__dot", pulse && "status__dot--pulse")}
      />
      {label}
    </span>
  );
}

/**
 * A short tag (plan, engine, "Pending"). Status itself is a StatusDot. A
 * plan is `tier`: its name in plain text after a dot in the tier's colour
 * (standard, pro, enterprise; any other plan gets a neutral dot).
 */
export function Badge({
  tone = "outline",
  tier,
  size = "md",
  children,
  class: className,
}: {
  tone?: "primary" | "success" | "warning" | "danger" | "purple" | "outline";
  /** The plan's name as the API gives it; replaces `tone`. */
  tier?: string;
  size?: "md" | "sm";
  children: ComponentChildren;
  class?: string;
}) {
  return (
    <span
      class={cx(
        "badge",
        tier === undefined ? `badge--${tone}` : "badge--tier",
        size === "sm" && "badge--sm",
        className,
      )}
      data-tier={tier?.toLowerCase()}
    >
      {children}
    </span>
  );
}

/** Row by row, each cell's turn as the light goes round (the middle has none). */
const ROUND = [0, 1, 2, 7, 8, 3, 6, 5, 4];

/**
 * Loading: the mosaic's spinner, eight cells around a square in an icon's
 * 16 px box, the light running along them for as long as the wait lasts.
 * With a `label` it is a status that screen readers announce; without one it
 * is decoration next to text that already says so.
 */
export function Loader({
  label,
  class: className,
}: {
  label?: string;
  class?: string;
}) {
  return (
    <span
      aria-hidden={label ? undefined : "true"}
      class={cx("loader", className)}
      role={label ? "status" : undefined}
    >
      {ROUND.map((n) => (
        <i key={n} style={{ "--n": String(n) }} />
      ))}
      {label ? <span class="visually-hidden">{label}</span> : null}
    </span>
  );
}
