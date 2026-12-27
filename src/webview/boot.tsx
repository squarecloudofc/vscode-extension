import { type ComponentType, render } from "preact";
import { useEffect, useState } from "preact/hooks";

import type { Boot, ViewName } from "./protocol";
import { setStrings } from "./l10n";
import { setLogoBase } from "./lib/logos";
import { RESOURCE_KINDS } from "./protocol";
import { onHostMessage, persist, persisted, post } from "./rpc";

type ViewProps = { view: ViewName; state: any };
export type Views = Partial<Record<ViewName, ComponentType<ViewProps>>>;

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/**
 * A panel's host state is merged shallowly (it can be sent `{tab}` alone);
 * the sidebar's comes whole and replaces it, since JSON drops the fields
 * that went undefined.
 */
const merge = (previous: unknown, next: unknown) =>
  isObject(previous) && isObject(next) ? { ...previous, ...next } : next;

/**
 * Draws the view the host asked for (`renderShell`'s boot JSON), out of the
 * ones this bundle has: the sidebar has a bundle of its own (sidebar.tsx),
 * so that it never loads the panels' code.
 */
export function start(views: Views) {
  const boot = JSON.parse(
    document.getElementById("sq-boot")?.textContent ?? "{}",
  ) as Boot;
  setStrings(boot.l10n ?? {});
  setLogoBase(boot.brand ?? "");

  // A panel remembers its resource and tab across reloads: that is also what
  // the panel serializer gets back to reopen it after VS Code restarts.
  const isPanel = (RESOURCE_KINDS as readonly string[]).includes(boot.view);
  const initial = isPanel ? merge(boot.initial, persisted()) : boot.initial;
  if (isPanel && isObject(initial)) persist(initial);

  function App() {
    const [state, setState] = useState<unknown>(initial);

    useEffect(() => {
      const off = onHostMessage((message) => {
        if (message.type !== "state" || message.view !== boot.view) return;
        setState((previous: unknown) =>
          isPanel ? merge(previous, message.state) : message.state,
        );
        if (isPanel && isObject(message.state) && "tab" in message.state)
          persist({ tab: message.state.tab });
      });
      post({ type: "ready" });
      return off;
    }, []);

    const View = views[boot.view];
    return View ? <View state={state} view={boot.view} /> : null;
  }

  const root = document.getElementById("root");
  if (root) render(<App />, root);
}
