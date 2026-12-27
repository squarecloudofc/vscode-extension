import type { Cell, Scene } from "./cells.ts";
import { tone } from "./cells.ts";

// What a small drawing is sketched with, cell by cell on a grid of its own.

export type Grid = {
  /** A rectangle of one level. */
  fill: (x: number, y: number, w: number, h: number, cell: Cell) => void;
  /** An outline over a cleared ground. */
  box: (x: number, y: number, w: number, h: number, cell: Cell) => void;
  /** A connector through the points, with a pulse that starts at `step`. */
  wire: (step: number, ...points: [number, number][]) => void;
  /** Every cell of a rectangle, by function (undefined leaves it alone). */
  map: (
    x: number,
    y: number,
    w: number,
    h: number,
    cell: (x: number, y: number) => Cell | undefined,
  ) => void;
};

export type Shape = (x: number, y: number) => boolean;

export const sketch = (
  w: number,
  h: number,
  paint: (grid: Grid) => void,
): Scene => ({
  pitch: 6,
  size: 4,
  art: [0, 0, w, h],
  draw: (_cols, _rows, calm) => {
    const cells: Cell[] = [];
    const map: Grid["map"] = (x, y, wide, high, cell) => {
      for (let j = y; j < y + high; j++)
        for (let i = x; i < x + wide; i++) {
          const c = cell(i, j);
          if (c !== undefined) cells[j * w + i] = c;
        }
    };
    const fill: Grid["fill"] = (x, y, wide, high, cell) =>
      map(x, y, wide, high, () => cell);
    paint({
      map,
      fill,
      box: (x, y, wide, high, cell) => {
        fill(x, y, wide, high, cell);
        fill(x + 1, y + 1, wide - 2, high - 2, 0);
      },
      wire: (step, ...points) => {
        let n = step;
        let [x, y] = points[0] ?? [0, 0];
        for (const [tx, ty] of points.slice(1)) {
          while (x !== tx || y !== ty) {
            cells[y * w + x] = [2, "run", 5, n >> 1];
            x += Math.sign(tx - x);
            y += Math.sign(ty - y);
            n++;
          }
          cells[y * w + x] = [2, "run", 5, n >> 1];
        }
      },
    });
    return (x, y) => {
      const cell =
        x < 0 || y < 0 || x >= w || y >= h ? undefined : cells[y * w + x];
      if (cell === undefined) return calm(x, y);
      // Everything drawn brightens a step under the pointer.
      return typeof cell === "number" && cell > 0 && cell < 5
        ? [cell, "hover", cell + 1, (x + y) >> 2]
        : cell;
    };
  },
});

/** A window: its frame, its bar and the three marks. */
export const windowBar = (
  { fill, box }: Grid,
  w: number,
  h: number,
  x = 0,
  y = 0,
  cell: Cell = 3,
) => {
  box(x, y, w, h, cell);
  fill(x, y, w, 3, cell);
  for (const dx of [2, 4, 6]) fill(x + dx, y + 1, 1, 1, 5);
};

const CHECK = [3, 4, 5, 4, 3, 2, 1, 0];

export const check = (grid: Grid, x: number, y: number, cell: Cell) => {
  for (const [dx, dy] of CHECK.entries()) grid.fill(x + dx, y + dy, 1, 2, cell);
};

/** A solid shape: a bright edge, and a body lit from the left. */
export const lit = (
  inside: Shape,
  x: number,
  y: number,
  w: number,
): Cell | undefined => {
  if (!inside(x, y)) return undefined;
  const edge =
    !inside(x - 1, y) ||
    !inside(x + 1, y) ||
    !inside(x, y - 1) ||
    !inside(x, y + 1);
  if (edge) return 5;
  const v = 0.72 - (x / w) * 0.4 - y / 90;
  return [tone(v, x, y), "hover", tone(v + 0.3, x, y), (x + y) >> 3];
};
