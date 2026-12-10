import type { TargetedKeyboardEvent } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";

import type { IconName } from "../icons";
import { cx } from "../lib/cx";
import { Icon } from "./icon";
import { Menu } from "./overlay";

export type TabItem = {
  id: string;
  label: string;
  /** A nav icon: regular, filled while the tab is active. */
  icon?: IconName;
  disabled?: boolean;
  /** Shown on hover, e.g. why a range is unavailable. */
  title?: string;
};

/**
 * A row of tabs (`line`, a panel's sections) or a segmented control (`pill`,
 * e.g. 24 h / 7 d). Arrow keys move between tabs; the caller renders the
 * content for `value`.
 *
 * With `moreLabel`, a `line` row never scrolls out of sight: the tabs that
 * don't fit fold, in order, into a menu under that name, in any language
 * (they are measured, not guessed), and the icons go first in a narrow
 * panel. Without it the row scrolls sideways, as before.
 */
export function Tabs({
  items,
  value,
  onChange,
  label,
  variant = "line",
  moreLabel,
  class: className,
}: {
  items: readonly TabItem[];
  value: string;
  onChange: (id: string) => void;
  /** Accessible name of the tab list. */
  label: string;
  variant?: "line" | "pill";
  /** The overflow menu's name ("More"); turns folding on. */
  moreLabel?: string;
  class?: string;
}) {
  const fold = variant === "line" && moreLabel !== undefined;
  const list = useRef<HTMLDivElement>(null);
  // How many tabs fit, from the first. Everything, until measured.
  const [fit, setFit] = useState(items.length);
  const shown = fold ? Math.min(fit, items.length) : items.length;
  const widthKey = items.map((item) => item.label).join("\n");

  // `widthKey` stands for the labels: a new language or list is measured again.
  useEffect(() => {
    const el = list.current;
    if (!fold || !el) return;
    const measure = () => {
      const gap = Number.parseFloat(getComputedStyle(el).columnGap) || 0;
      let used = 0;
      let count = 0;
      // A folded tab is out of the flow but keeps its own width.
      for (const tab of el.querySelectorAll<HTMLElement>('[role="tab"]')) {
        used += tab.offsetWidth + (count ? gap : 0);
        if (used > el.clientWidth + 0.5) break;
        count++;
      }
      setFit(count);
    };
    // "More" takes its room from the list only once something is folded, and
    // gives it back only when everything fits without that room: the count
    // settles instead of flipping.
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    void document.fonts?.ready.then(measure);
    return () => observer.disconnect();
  }, [fold, widthKey]);

  const onKeyDown = (event: TargetedKeyboardEvent<HTMLDivElement>) => {
    const enabled = items.filter(
      (item, index) => !item.disabled && index < shown,
    );
    const at = enabled.findIndex((item) => item.id === value);
    const next =
      event.key === "ArrowRight"
        ? enabled[(at + 1) % enabled.length]
        : event.key === "ArrowLeft"
          ? enabled[(Math.max(at, 0) - 1 + enabled.length) % enabled.length]
          : event.key === "Home"
            ? enabled[0]
            : event.key === "End"
              ? enabled.at(-1)
              : undefined;
    if (!next) return;
    event.preventDefault();
    onChange(next.id);
    event.currentTarget
      .querySelector<HTMLElement>(`[data-tab="${CSS.escape(next.id)}"]`)
      ?.focus();
  };

  const folded = items.slice(shown);
  const foldedActive = folded.some((item) => item.id === value);

  const tabs = (
    <div
      aria-label={label}
      class={cx("tabs", variant === "pill" && "tabs--pill", !fold && className)}
      onKeyDown={onKeyDown}
      ref={list}
      role="tablist"
    >
      {items.map((item, index) => {
        const active = item.id === value;
        return (
          <button
            aria-selected={active}
            class={cx("tab", index >= shown && "tab--over")}
            data-tab={item.id}
            disabled={item.disabled}
            key={item.id}
            onClick={() => onChange(item.id)}
            role="tab"
            // One stop for Tab: the active tab, or the first while the
            // active one is folded into "More".
            tabIndex={active || (foldedActive && index === 0) ? 0 : -1}
            title={item.title}
            type="button"
          >
            {item.icon ? <Icon fill={active} name={item.icon} /> : null}
            {item.label}
          </button>
        );
      })}
    </div>
  );
  if (!fold) return tabs;

  return (
    <div class={cx("tabs-bar", className)}>
      {tabs}
      {folded.length ? (
        <Menu
          active={foldedActive}
          items={folded.map((item) => ({
            label: item.label,
            icon: item.icon,
            disabled: item.disabled,
            current: item.id === value,
            onSelect: () => onChange(item.id),
          }))}
          label={moreLabel}
          text={moreLabel}
        />
      ) : null}
    </div>
  );
}
