// The mosaic, as on the site: drawings on a lattice of small squares (4 px
// every 6 px), each at one of five brightness levels. A scene says how lit
// every cell is (./scenes.ts); ./painter.ts draws and moves them. No DOM
// here, in ./sketch.ts or in ./scenes.ts: `node --test` loads them.

/** What makes a cell's second state show: the pointer on the tile (`hover`),
 *  a pulse that travels (`run`), a rare blink (`twinkle`) or a text cursor
 *  (`cursor`). */
export type Motion = "hover" | "run" | "twinkle" | "cursor";

/** How lit a cell is: 0 nothing, 1 (an unlit cell) to 5, 6 the accent. Or
 *  that level at rest plus its other states, each `motion, level, step`: the
 *  step orders the cells in time. */
export type Cell = number | [number, ...(number | Motion)[]];

export type Scene = {
  /** Pixels from one cell to the next, and of its square. */
  pitch: number;
  size: number;
  /** The box of the drawing itself (x0, y0, x1, y1), which the painter
   *  centres. None: the scene fills any size, and centres itself. */
  art?: [number, number, number, number];
  /** For a scene that fills any size: the cells its subject needs. A canvas
   *  with fewer takes a finer lattice (a narrow sidebar). */
  least?: [number, number];
  /** Prepares the scene for a canvas of cols x rows cells. `calm` is 1 where
   *  the bare lattice may show and 0 around the text over it. */
  draw: (
    cols: number,
    rows: number,
    calm: (x: number, y: number) => number,
  ) => (x: number, y: number) => Cell;
};

export const noise = (x: number, y = 0) => {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
};

/** 8 x 8 ordered dither, 0 to 1. */
export const bayer = (x: number, y: number) => {
  let v = 0;
  for (let i = 0; i < 3; i++)
    v = v * 4 + ((((x >> i) ^ (y >> i)) & 1) * 2 + ((y >> i) & 1));
  return (v + 0.5) / 64;
};

/** Brightness 0..1 to a dithered level. */
export const tone = (v: number, x: number, y: number) =>
  Math.max(1, Math.min(5, Math.floor(v * 5 + bayer(x, y))));
