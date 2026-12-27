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
 * A trend as columns of cells: at most `count` columns (each one the
 * peak of its share of the samples, so a spike survives), each lit
 * `0..rows` cells against `top`. Any reading above zero lights one cell.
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
 * SVG path through the points as the site draws a series: a monotone cubic
 * (d3's curveMonotoneX), smooth and never past a sample, so a line that
 * touches zero doesn't dip under the axis. A missing sample is no point:
 * the curve bridges it, from the one before to the one after.
 */
export function curvePath(p: readonly Point[]): string {
  const at = (j: number) => p[j] ?? ([0, 0] as const);
  if (!p.length) return "";
  let out = `M${at(0)[0]},${at(0)[1]}`;
  if (p.length < 3) {
    for (const [x, y] of p.slice(1)) out += `L${x},${y}`;
    return out;
  }
  // Two samples at the same x have no slope, so it is 0: a NaN in the path
  // would drop everything after it.
  const slope = p.slice(1).map((q, j) => {
    const dx = q[0] - at(j)[0];
    return dx ? (q[1] - at(j)[1]) / dx : 0;
  });
  const tangent: number[] = [];
  for (let j = 1; j < p.length - 1; j++) {
    const s0 = slope[j - 1] ?? 0;
    const s1 = slope[j] ?? 0;
    const h0 = at(j)[0] - at(j - 1)[0];
    const h1 = at(j + 1)[0] - at(j)[0];
    const mean = h0 + h1 ? (s0 * h1 + s1 * h0) / (h0 + h1) : 0;
    tangent[j] =
      (Math.sign(s0) + Math.sign(s1)) *
      Math.min(Math.abs(s0), Math.abs(s1), 0.5 * Math.abs(mean));
  }
  const last = p.length - 1;
  tangent[0] = (3 * (slope[0] ?? 0) - (tangent[1] ?? 0)) / 2;
  tangent[last] = (3 * (slope[last - 1] ?? 0) - (tangent[last - 1] ?? 0)) / 2;
  for (let j = 1; j < p.length; j++) {
    const [ax, ay] = at(j - 1);
    const [bx, by] = at(j);
    const dx = (bx - ax) / 3;
    out += `C${round(ax + dx)},${round(ay + dx * (tangent[j - 1] ?? 0))},${round(bx - dx)},${round(by - dx * (tangent[j] ?? 0))},${bx},${by}`;
  }
  return out;
}
