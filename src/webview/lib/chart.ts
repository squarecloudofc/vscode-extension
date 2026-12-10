// The pure half of <Chart> and <Sparkline>: y scale, ticks and SVG paths,
// ported from the site (packages/ui data-display/chart-parts.tsx). No
// imports: `node --test` loads this file directly.

export const round = (v: number) => Math.round(v * 10) / 10;

/** 0-based ticks on a 1/2/5 step, the last one at or above `max`. */
export function niceTicks(max: number): number[] {
  if (!(max > 0)) return [0, 1];
  const raw = max / 4;
  const p = 10 ** Math.floor(Math.log10(raw));
  const f = raw / p;
  const step = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * p;
  const out: number[] = [];
  for (let k = 0; ; k++) {
    const v = Number((k * step).toPrecision(12));
    out.push(v);
    if (v >= max) return out;
  }
}

/**
 * `niceTicks` for bytes: the 1/2/5 step in the unit the largest value is
 * shown in (512 MB → 0, 200, 400, 600 MB), returned in bytes.
 */
export function niceByteTicks(max: number): number[] {
  if (!(max > 0)) return [0, 1];
  const unit = 1024 ** Math.floor(Math.log(max) / Math.log(1024));
  return niceTicks(max / unit).map((v) => v * unit);
}

// Steps a time axis reads well in: 5 minutes to a day.
const TIME_STEPS = [5, 10, 15, 30, 60, 120, 180, 240, 360, 720, 1440].map(
  (minutes) => minutes * 60_000,
);

/**
 * How many x labels to draw across `span` ms, `most` fitting: fewer when
 * that lands them on round times (24 h in 3 h steps, not 2 h 40), `most`
 * when no count does.
 */
export function timeTickCount(span: number, most: number): number {
  for (let count = most; count > 2; count--)
    if (TIME_STEPS.includes(span / (count - 1))) return count;
  return most;
}

/**
 * Pixel y of `value` on an axis from 0 to `top`, `height` px tall (0 at the
 * bottom edge, so y grows downward). Clamped to the axis.
 */
export function yAt(value: number, top: number, height: number): number {
  if (!(top > 0)) return height;
  const v = Math.min(Math.max(value, 0), top);
  return round(height - (v / top) * height);
}

/**
 * A trend as columns of squares: at most `count` columns (each one the
 * peak of its share of the samples, so a spike survives), each lit
 * `0..rows` squares against `top`. Any reading above zero lights one square.
 * `peak` is the tallest column, or -1 when they are all the same height.
 */
export function sparkColumns(
  data: readonly number[],
  count: number,
  rows: number,
  top: number,
): { lit: number[]; peak: number } {
  const size = Math.max(1, Math.ceil(data.length / count));
  const values: number[] = [];
  for (let i = 0; i < data.length; i += size)
    values.push(Math.max(...data.slice(i, i + size)));
  const lit = values.map((v) =>
    v > 0 && top > 0
      ? Math.max(1, Math.round((Math.min(v, top) / top) * rows))
      : 0,
  );
  const tallest = Math.max(0, ...lit);
  const flat = lit.every((n) => n === tallest);
  return { lit, peak: flat ? -1 : values.indexOf(Math.max(...values)) };
}

type Point = readonly [number, number];

/**
 * SVG path through the points in steps: each sample is a plateau at its own
 * height, centred on its x, and the line climbs halfway to the next one.
 */
export function stepPath(p: readonly Point[]): string {
  const first = p[0];
  if (!first) return "";
  let out = `M${first[0]},${first[1]}`;
  let x = first[0];
  for (const [bx, by] of p.slice(1)) {
    out += `H${round((x + bx) / 2)}V${by}`;
    x = bx;
  }
  return p.length > 1 ? `${out}H${x}` : out;
}
