import { type IconName, iconPath, pixelIconPath } from "../icons";
import { cx } from "../lib/cx";
import { LOGO_MARK, logoUrl } from "../lib/logos";
import { GLYPHS, type GlyphName, pixelPath } from "../lib/pixels";

/**
 * An icon in currentColor: Phosphor's, or the pixel drawing for the dozen
 * actions that have one. `fill` for the active nav item.
 */
export function Icon({
  name,
  fill = false,
  size = 16,
  class: className,
}: {
  name: IconName;
  fill?: boolean;
  size?: number;
  class?: string;
}) {
  const pixels = pixelIconPath(name, size);
  return (
    <svg
      aria-hidden="true"
      class={cx("icon", className)}
      fill="currentColor"
      focusable="false"
      height={size}
      shape-rendering={pixels ? "crispEdges" : undefined}
      viewBox="0 0 256 256"
      width={size}
    >
      <path d={pixels ?? iconPath(name, fill)} />
    </svg>
  );
}

/**
 * Pixel art for an empty state or a drop area: squares with a gap between
 * them, in the brand's blue (`muted` for a quiet one). Decoration: the text
 * next to it says what it means.
 */
export function PixelGlyph({
  name,
  size = 8,
  muted = false,
  class: className,
}: {
  name: GlyphName;
  /** Pixels from one square to the next (three quarters square, one gap). */
  size?: number;
  muted?: boolean;
  class?: string;
}) {
  const rows = GLYPHS[name];
  const width = (rows[0]?.length ?? 1) * 4 - 1;
  const height = rows.length * 4 - 1;
  return (
    <svg
      aria-hidden="true"
      class={cx("glyph", muted && "glyph--muted", className)}
      fill="currentColor"
      focusable="false"
      height={(height * size) / 4}
      shape-rendering="crispEdges"
      viewBox={`0 0 ${width} ${height}`}
      width={(width * size) / 4}
    >
      <path d={pixelPath(rows, 4, 3)} />
    </svg>
  );
}

/**
 * An app's runtime or a database's engine, as the site's logo. An unknown
 * value gets a neutral square with the section's icon instead of a hole.
 */
export function Logo({
  kind,
  value,
  size = 16,
  class: className,
}: {
  kind: "app" | "database";
  value: string | null | undefined;
  size?: number;
  class?: string;
}) {
  const src = logoUrl(kind, value);
  if (src)
    return (
      <img
        alt=""
        class={cx("logo", className)}
        height={size}
        src={src}
        width={size}
      />
    );
  return (
    <span
      aria-hidden="true"
      class={cx("logo", "logo--fallback", className)}
      style={{ width: `${size}px`, height: `${size}px` }}
    >
      <Icon
        name={kind === "app" ? "squares-four" : "database"}
        size={Math.round(size * 0.75)}
      />
    </span>
  );
}

/** The Square Cloud mark (the site's logo-mark.tsx), one path in currentColor. */
export function LogoMark({
  size = 16,
  class: className,
}: {
  size?: number;
  class?: string;
}) {
  return (
    <svg
      aria-hidden="true"
      class={cx("icon", className)}
      focusable="false"
      height={size}
      viewBox="0 0 512 512"
      width={size}
    >
      <path d={LOGO_MARK} fill="currentColor" />
    </svg>
  );
}
