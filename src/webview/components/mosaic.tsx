import type { ComponentChildren } from "preact";
import { useEffect, useRef } from "preact/hooks";

import { cx } from "../lib/cx";
import { play } from "../mosaic/painter";
import { SCENES, type SceneName } from "../mosaic/scenes";

export type { SceneName };

/** What can't be undone, what needs a look first, the brand's solid blue
 *  field (one per screen), and a read that failed (only its cross is red).
 *  None: the theme's own blue cells. */
export type SceneTone = "danger" | "warning" | "full" | "failed";

/**
 * One of the mosaic's drawings (mosaic/scenes.ts) on a canvas that fills its
 * box. Decoration: the text beside it says what it means. The nearest
 * `data-tile` element holds its colours and drives its hover.
 */
export function Scene({
  name,
  class: className,
}: {
  name: SceneName;
  class?: string;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (ref.current) return play(ref.current, SCENES[name]);
  }, [name]);
  return (
    // biome-ignore lint/a11y/noAriaHiddenOnFocusable: a canvas takes no focus
    <canvas
      aria-hidden="true"
      class={cx("mosaic__canvas", className)}
      ref={ref}
    />
  );
}

/** The box a drawing stands in: an empty or failed place, a dialog's top. */
export function Drawing({
  scene,
  tone,
  class: className,
}: {
  scene: SceneName;
  tone?: SceneTone | false;
  class?: string;
}) {
  return (
    <div
      aria-hidden="true"
      class={cx("mosaic", tone && `mosaic--${tone}`, className)}
      data-tile=""
    >
      <Scene name={scene} />
    </div>
  );
}

/**
 * The head of a panel: the mosaic's bare lattice behind the identity and the
 * actions, which clears around them (`data-calm`) and lights under the
 * pointer.
 */
export function PageHead({ children }: { children: ComponentChildren }) {
  return (
    <header class="page__head" data-spot="" data-tile="">
      <Scene class="page__lattice" name="head" />
      {children}
    </header>
  );
}
