import type { Cell, Scene } from "./cells.ts";
import type { Grid, Shape } from "./sketch.ts";
import { bayer, noise, tone } from "./cells.ts";
import { check, lit, sketch, windowBar } from "./sketch.ts";

// The drawings the extension places, each one saying what its place is: the
// site's own where it has one (its dashboard's empty places, its dialogs),
// and a few sketched here with the same helpers. The wide ones fill whatever
// band they get: the list that isn't there yet, unlit, with its first item
// on. The small ones are sketched on a grid of their own, about 46 x 18.

/* ---------------------------- the wide drawings --------------------------- */

type Wide = {
  set: (x: number, y: number, cell: Cell) => void;
  fill: (x: number, y: number, w: number, h: number, cell: Cell) => void;
  /** An outline with its corners off, over a cleared ground. */
  box: (x: number, y: number, w: number, h: number, cell: Cell) => void;
  /** Whether an unlit thing still shows here: they fade out of the middle. */
  seen: (x: number, y: number) => boolean;
  cols: number;
  cx: number;
  cy: number;
};

type Area = [x: number, y: number, w: number, h: number];

const wide = (
  least: [number, number],
  paint: (grid: Wide) => void,
  pitch = 6,
  size = 4,
): Scene => ({
  pitch,
  size,
  least,
  draw: (cols, rows, calm) => {
    const cells = new Map<number, Cell>();
    const [cx, cy] = [cols >> 1, rows >> 1];
    const far = Math.min(96, cols * 0.58);
    const set: Wide["set"] = (x, y, cell) => {
      if (x >= 0 && y >= 0 && x < cols && y < rows)
        cells.set(y * cols + x, cell);
    };
    const fill: Wide["fill"] = (x, y, w, h, cell) => {
      for (let j = y; j < y + h; j++)
        for (let i = x; i < x + w; i++) set(i, j, cell);
    };
    paint({
      set,
      fill,
      box: (x, y, w, h, cell) => {
        fill(x + 1, y, w - 2, h, cell);
        fill(x, y + 1, w, h - 2, cell);
        fill(x + 1, y + 1, w - 2, h - 2, 0);
      },
      seen: (x, y) =>
        Math.hypot((x - cx) / far, (y - cy) / (far * 0.62)) <=
        0.45 + bayer(x, y) * 0.75,
      cols,
      cx,
      cy,
    });
    return (x, y) => cells.get(y * cols + x) ?? calm(x, y);
  },
});

const isEdge = (inside: Shape, x: number, y: number) =>
  !inside(x - 1, y) ||
  !inside(x + 1, y) ||
  !inside(x, y - 1) ||
  !inside(x, y + 1);

/** A shape's outline, unlit. */
const ghost = ({ set, seen }: Wide, inside: Shape, [x0, y0, w, h]: Area) => {
  for (let y = y0; y < y0 + h; y++)
    for (let x = x0; x < x0 + w; x++)
      if (inside(x, y) && isEdge(inside, x, y) && seen(x, y)) set(x, y, 2);
};

/** An application's card as a list draws it, 36 x 21. */
const emptyCard = (grid: Wide, x0: number, y0: number, name: number) => {
  const inside: Shape = (x, y) => {
    const [i, j] = [x - x0, y - y0];
    if (j === 3 && i >= 9 && i < 9 + name) return true;
    if (j === 16 && i > 0 && i < 35) return true;
    if (i >= 3 && i < 7 && j >= 3 && j < 7) return true;
    const across = i > 0 && i < 35 && (j === 0 || j === 20);
    return across || (j > 0 && j < 20 && (i === 0 || i === 35));
  };
  for (let y = y0; y < y0 + 21; y++)
    for (let x = x0; x < x0 + 36; x++)
      if (inside(x, y) && grid.seen(x, y)) grid.set(x, y, 2);
};

const WAVE = "334455443345667766554445567887766777";

/** The first application, running, among the places of the next ones. */
const apps = wide([38, 23], (grid) => {
  const { set, fill, box, cx, cy } = grid;
  const [x, y] = [cx - 18, cy - 10];
  for (let r = -1; r <= 1; r++)
    for (let c = -3; c <= 3; c++)
      if (r || c)
        emptyCard(grid, x + c * 39, y + r * 24, 9 + ((c * c * 3 + r + 1) % 6));
  box(x, y, 36, 21, 4);
  fill(x + 3, y + 3, 4, 4, 5);
  fill(x + 9, y + 3, 11, 1, 5);
  fill(x + 9, y + 6, 16, 1, 3);
  fill(x + 29, y + 4, 1, 1, 3);
  fill(x + 31, y + 4, 1, 1, 3);
  for (let i = 1; i < 35; i++) {
    const h = Number(WAVE[i]);
    for (let d = 0; d < h; d++)
      set(
        x + i,
        y + 15 - d,
        d === h - 1
          ? [5, "run", 5, i >> 1]
          : [tone(0.14 + (d / h) * 0.42, x + i, y - d), "hover", 4, i >> 2],
      );
  }
  fill(x + 1, y + 16, 34, 1, 2);
  fill(x + 3, y + 18, 4, 1, 4);
  fill(x + 9, y + 18, 9, 1, 4);
  fill(x + 30, y + 18, 3, 1, [5, "cursor", 5, 0]);
});

/** A cylinder of three discs, `a` to each side of `cx`. */
const drum = (cx: number, top: number, a: number, disc: number) => {
  const bend = (x: number) =>
    a * 0.24 * (1 - Math.min(1, Math.abs(x - cx) / a) ** 2.6) ** 0.4;
  const inside: Shape = (x, y) =>
    Math.abs(x - cx) <= a &&
    y >= top - bend(x) &&
    y <= top + 3 * disc + bend(x);
  const lid: Shape = (x, y) =>
    Math.abs(x - cx) <= a && Math.abs(y - top) <= bend(x);
  const ring = (x: number, y: number) =>
    [0, 1, 2, 3].find((k) => Math.round(top + k * disc + bend(x)) === y);
  const low = Math.ceil(a * 0.24) + 1;
  const area: Area = [cx - a - 1, top - low, 2 * a + 3, disc * 3 + low * 2 + 1];
  return { inside, lid, ring, area };
};

const litDrum = (
  { set }: Wide,
  ...[cx, top, a, disc]: Parameters<typeof drum>
) => {
  const { inside, lid, ring, area } = drum(cx, top, a, disc);
  const cell = (x: number, y: number): Cell => {
    if (lid(x, y))
      return isEdge(lid, x, y) ? 5 : [2, "hover", 4, (x - cx + a) >> 3];
    const k = ring(x, y);
    if (k !== undefined) return k === 3 ? 4 : 0;
    const v = Math.max(0.3, 0.95 - Math.abs((x - cx) / a + 0.42) * 0.62);
    return [tone(v, x, y), "hover", tone(v + 0.35, x, y), (y - top) >> 1];
  };
  const [x0, y0, w, h] = area;
  for (let y = y0; y < y0 + h; y++)
    for (let x = x0; x < x0 + w; x++) if (inside(x, y)) set(x, y, cell(x, y));
};

/** The first database, lit from the left, and the places of the next. */
const databases = wide([28, 23], (grid) => {
  const top = grid.cy - 8;
  for (const c of [-3, -2, -1, 1, 2, 3]) {
    const { inside, ring, area } = drum(grid.cx + c * 30, top + 1, 9, 4);
    ghost(grid, inside, area);
    const [x0, y0, w, h] = area;
    for (let y = y0; y < y0 + h; y++)
      for (let x = x0; x < x0 + w; x++)
        if (inside(x, y) && ring(x, y) !== undefined && grid.seen(x, y))
          grid.set(x, y, 2);
  }
  litDrum(grid, grid.cx, top, 12, 5);
});

/** A snapshot kept, and the days to come beside it. */
const snapshots = wide([24, 23], (grid) => {
  const { set, fill, box, seen, cols, cx, cy } = grid;
  const top = cy - 11;
  const y = top + 19;
  for (let x = 0; x < cols; x++)
    if (seen(x, cy) || Math.abs(x - cx) < 12) set(x, y, [2, "run", 5, x >> 2]);
  for (let c = -5; c <= 5; c++) {
    const x0 = cx + c * 24 - 8;
    if (!c) continue;
    ghost(
      grid,
      (px, py) => px >= x0 && px < x0 + 17 && py >= top + 3 && py < top + 15,
      [x0, top + 3, 17, 12],
    );
    if (seen(x0 + 8, y)) fill(x0 + 7, y - 1, 3, 3, 3);
  }
  box(cx - 10, top, 21, 16, 5);
  for (let py = top + 3; py < top + 13; py++)
    for (let px = cx - 7; px < cx + 8; px++)
      set(px, py, [
        tone(0.35 + noise(px >> 1, py >> 1) * 0.5, px, py),
        "hover",
        5,
        (px - cx + 8) >> 1,
      ]);
  fill(cx - 1, top + 16, 2, 2, 4);
  fill(cx - 2, y - 1, 4, 3, 5);
});

/** The data is there; the way from it to this screen is cut. */
const gone = wide(
  [58, 24],
  (grid) => {
    const { set, fill, box, cx, cy } = grid;
    litDrum(grid, cx - 16, cy - 7, 10, 5);
    const x = cx + 9;
    box(x, cy - 10, 19, 21, 2);
    fill(x, cy - 7, 19, 1, 2);
    for (const i of [2, 4, 6]) set(x + i, cy - 9, 3);
    for (const [y, w] of [
      [-3, 12],
      [1, 8],
      [5, 10],
    ] as const)
      for (let i = 0; i < w; i += 2) set(x + 3 + i, cy + y, 2);
    for (let i = 0; i < 2; i++) set(cx - 4 + i, cy, [4, "run", 5, i]);
    for (let i = 0; i < 7; i++)
      for (const d of [0, 1]) {
        set(cx - 1 + i + d, cy - 3 + i, 6);
        set(cx + 5 - i + d, cy - 3 + i, 6);
      }
  },
  5,
  3,
);

/** The head of a panel: the bare lattice, gone before the content starts.
 *  Its cells are `[1]`, not 1: the painter makes a plain 1 blink now and
 *  then, and a panel stays open for hours. They still light under the
 *  pointer. */
const head: Scene = {
  pitch: 6,
  size: 4,
  draw: (_cols, rows, calm) => (x, y) =>
    // A band of sixteen rows at most: a head that wraps stays clear below.
    calm(x, y) && (Math.min(rows, 16) - y) / 11 > bayer(x, y) ? [1] : 0,
};

/* --------------------------- the small drawings --------------------------- */

/** A cross, 6 x 5: what cuts a way, or says no. */
const x = ({ fill }: Grid, x0: number, y0: number, cell: Cell) => {
  for (let n = 0; n < 5; n++) {
    fill(x0 + n, y0 + n, 2, 1, cell);
    fill(x0 + 4 - n, y0 + n, 2, 1, cell);
  }
};

/** `gone` in a row: the panel that didn't fill. */
const cut = sketch(18, 13, (grid) => {
  grid.box(0, 0, 18, 13, 4);
  grid.fill(0, 0, 18, 3, 4);
  grid.fill(2, 1, 1, 1, 5);
  grid.fill(4, 1, 1, 1, 5);
  x(grid, 6, 5, 6);
});

/** A search that matched nothing. */
const search = sketch(42, 18, ({ box, fill, map }) => {
  for (const y of [0, 7, 14]) {
    box(0, y, 42, 5, 2);
    fill(2, y + 2, 2, 1, 2);
    fill(6, y + 2, 9, 1, 2);
    fill(34, y + 2, 5, 1, 2);
  }
  map(13, 1, 17, 17, (x, y) => {
    const [dx, dy] = [x - 19, y - 7];
    const r = Math.hypot(dx, dy);
    const along = (dx + dy) / 2;
    if (r <= 4) return 0;
    if (r <= 5.8) return 5;
    return along > 4 && along < 9.5 && Math.abs(dx - dy) <= 1.6 ? 5 : undefined;
  });
});

/** A chart whose line stays on the floor: stopped, or nothing in the period. */
const flat = sketch(46, 17, ({ fill, map }) => {
  fill(0, 0, 1, 17, 2);
  for (const y of [2, 7, 12]) map(2, y, 44, 1, (x) => (x % 2 ? undefined : 2));
  map(1, 15, 45, 1, (x) => [4, "run", 5, x >> 1]);
  fill(0, 16, 46, 1, 2);
});

/** A chart about to start: its first point, and the curve still to come. */
const chart = sketch(46, 17, ({ fill, map }) => {
  fill(0, 0, 1, 17, 2);
  fill(0, 16, 46, 1, 2);
  map(3, 0, 43, 16, (x, y) =>
    y === Math.round(12 - 10 * (x / 46) ** 1.4 - Math.sin(x / 4) * 1.3) &&
    x % 3 !== 2
      ? [3, "run", 5, x >> 1]
      : undefined,
  );
  fill(1, 11, 3, 3, 5);
});

const KEY: Shape = (x, y) => {
  const r = Math.hypot(x - 7, y - 7.5);
  if (r <= 7.4) return r > 2.8;
  return (
    (x >= 14 && x < 40 && y >= 6 && y < 10) ||
    (x >= 31 && x < 34 && y >= 10 && y < 14) ||
    (x >= 36 && x < 39 && y >= 10 && y < 15)
  );
};

/** The authorization this place needs. */
const key = sketch(40, 16, ({ map }) =>
  map(0, 0, 40, 16, (x, y) => lit(KEY, x, y, 60)),
);

/** A project's tree, and the place of what isn't in it. */
const files = sketch(34, 18, (grid) => {
  windowBar(grid, 34, 18);
  for (const [n, w] of [9, 13].entries()) {
    grid.fill(3 + n * 3, 5 + n * 3, 2, 2, 4);
    grid.fill(7 + n * 3, 5 + n * 3, w, 1, 3);
  }
  grid.map(6, 11, 25, 4, (x, y) =>
    (y === 11 || y === 14 || x === 6 || x === 30) && (x + y) % 2
      ? [5, "run", 3, x >> 2]
      : undefined,
  );
});

/** Give it a while: a dial that fills up. */
const dial = ({ fill, map }: Grid, cx: number, cy: number, r: number) => {
  map(cx - r, cy - r, r * 2, r * 2, (x, y): Cell | undefined => {
    const [dx, dy] = [x - cx + 0.5, y - cy + 0.5];
    const far = Math.hypot(dx, dy);
    if (far > r - 0.2) return undefined;
    if (far < r - 2.6) return 0;
    const turn = (Math.atan2(dx, -dy) / (2 * Math.PI) + 1) % 1;
    return [turn < 0.6 ? 4 : 2, "run", 5, (turn * 30) | 0];
  });
  fill(cx - 1, cy - r + 4, 2, r - 4, 5);
  fill(cx + 1, cy - 1, r - 6, 2, 4);
};

const waiting = sketch(20, 20, (grid) => dial(grid, 10, 10, 10));

/** Look before going on. */
const alert = sketch(26, 19, ({ fill, map }) => {
  const inside: Shape = (x, y) =>
    y >= 0 && y < 19 && Math.abs(x - 12.5) <= 0.9 + y * 0.66;
  map(0, 0, 26, 19, (x, y) => lit(inside, x, y, 26));
  // Drawn over the sheet: cut out of its dim body, the mark was not there.
  fill(12, 6, 2, 6, 5);
  fill(12, 14, 2, 2, 5);
});

/** Nothing wrong: a full disc with the check cut out of it. */
const done = sketch(46, 20, (grid) => {
  for (let ring = 0; ring < 3; ring++)
    grid.map(0, 0, 46, 20, (x, y) => {
      const r = Math.hypot(x - 22.5, y - 9.5);
      return Math.abs(r - 13 - ring * 3.4) < 0.5
        ? [ring ? 1 : 2, "run", 4, ring * 4 + (Math.abs(x - 22) >> 3)]
        : undefined;
    });
  grid.map(13, 0, 20, 20, (x, y) =>
    Math.hypot(x - 22.5, y - 9.5) <= 9.6 ? 5 : undefined,
  );
  check(grid, 19, 6, 0);
});

/** An application's window, 14 x 13. */
const appWindow = ({ box, fill }: Grid, x: number, on: boolean) => {
  const [edge, text] = on ? [4, 3] : [2, 2];
  box(x, 1, 14, 13, edge);
  fill(x, 1, 14, 3, edge);
  for (const i of [2, 4]) fill(x + i, 2, 1, 1, on ? 5 : 3);
  fill(x + 3, 6, 5, 1, on ? 5 : 2);
  fill(x + 3, 8, 8, 1, text);
  fill(x + 3, 10, 4, 1, text);
};

const commit = ({ fill }: Grid, x: number, y: number, cell: Cell) => {
  fill(x - 2, y - 1, 5, 3, cell);
  fill(x - 1, y - 2, 3, 5, cell);
  fill(x, y, 1, 1, 0);
};

/** The branch and the application its commits go to; `cut`, it no longer
 *  reaches it. */
const branch = (isCut: boolean) =>
  sketch(46, 15, (grid) => {
    grid.fill(0, 7, 21, 1, 3);
    for (const x of [3, 11, 19]) commit(grid, x, 7, x === 19 ? 5 : 4);
    if (isCut) {
      for (let x = 22; x < 32; x++)
        if (noise(x, 3) > (x - 20) / 13)
          grid.fill(x, 7 + Math.round((noise(x, 9) - 0.5) * 7), 1, 1, 3);
    } else grid.wire(0, [22, 7], [31, 7]);
    appWindow(grid, 32, !isCut);
  });

/** Names, and their values masked. */
const variables = sketch(40, 17, ({ box, fill }) => {
  for (const [n, [name, value]] of [
    [9, 13],
    [6, 19],
    [11, 9],
  ].entries()) {
    const y = n * 6;
    box(0, y, 40, 5, n ? 2 : 4);
    fill(2, y + 2, name, 1, n ? 3 : 5);
    for (const row of [1, 3]) fill(name + 4, y + row, 2, 1, n ? 2 : 4);
    for (let x = name + 9; x < name + 9 + value; x += 2)
      fill(x, y + 2, 1, 1, n ? 2 : [4, "run", 5, x >> 1]);
  }
});

/** Lanes with nothing on them yet, on their way to the site. */
const requests = sketch(52, 19, (grid) => {
  const { fill } = grid;
  for (const [n, y] of [3, 7, 11, 15].entries())
    for (let x = [2, 0, 4, 1][n]; x < 27; x++)
      if ((x + n * 5) % 9 < 6) fill(x, y, 1, 1, n % 2 ? 3 : 2);
  windowBar(grid, 23, 19, 29, 0, 4);
  fill(32, 6, 9, 1, 5);
  fill(32, 8, 13, 1, 3);
  for (const x of [32, 38, 44]) fill(x, 11, 5, 5, 2);
});

/** The application, and three destinations still unlit. */
const outbound = sketch(52, 21, (grid) => {
  const { box, fill } = grid;
  windowBar(grid, 19, 13, 0, 4, 4);
  fill(3, 9, 7, 1, 5);
  fill(3, 11, 11, 1, 3);
  fill(3, 13, 5, 1, 3);
  for (let x = 20; x < 28; x += 2) fill(x, 10, 1, 1, 3);
  for (let y = 2; y < 20; y += 2) fill(28, y, 1, 1, 3);
  for (const y of [0, 8, 16]) {
    for (let x = 30; x < 35; x += 2) fill(x, y + 2, 1, 1, 3);
    box(36, y, 16, 5, 2);
    fill(39, y + 2, 8, 1, 2);
  }
});

/** A window with no public address: its bar, and the page that isn't. */
const address = sketch(40, 17, ({ box, fill, map }) => {
  map(0, 0, 40, 17, (x, y) =>
    (x === 0 || x === 39 || y === 0 || y === 16) && (x + y) % 2 ? 3 : undefined,
  );
  box(3, 2, 34, 5, 4);
  fill(5, 4, 2, 1, 5);
  for (let x = 9; x < 27; x += 2) fill(x, 4, 1, 1, [3, "run", 5, x >> 1]);
  for (const [y, w] of [
    [9, 16],
    [11, 24],
    [13, 11],
  ] as const)
    for (let x = 3; x < 3 + w; x += 2) fill(x, y, 1, 1, 2);
});

/** The network is what is slow: five bars of signal, only the first one in. */
const signal = sketch(34, 18, ({ map }) => {
  for (let bar = 0; bar < 5; bar++) {
    const h = 4 + Math.round(bar * 3.5);
    const x0 = bar * 7;
    map(x0, 18 - h, 5, h, (x, y): Cell | undefined => {
      const inside: Shape = (i, j) => i >= 0 && j >= 0 && i < 5 && j < h;
      if (bar === 0) return lit(inside, x - x0, y - (18 - h), 5);
      const edge = x === x0 || x === x0 + 4 || y === 18 - h || y === 17;
      return edge ? [3, "run", 5, bar * 4 + ((17 - y) >> 2)] : 0;
    });
  }
});

/** A memory module waiting for its chips: what a plan brings. */
const plan = sketch(46, 16, ({ box, fill, map }) => {
  box(0, 0, 46, 12, 3);
  for (let n = 0; n < 6; n++)
    map(3 + n * 7, 3, 5, 6, (x, y) =>
      (x + y) % 2 ? [2, "run", 5, n * 3 + ((y - 3) >> 1)] : undefined,
    );
  for (let x = 2; x < 44; x += 2) if (x !== 18) fill(x, 13, 1, 3, 4);
});

const inBox = (x: number, y: number, w: number, h: number) =>
  x >= 0 && y >= 0 && x < w && y < h;

/** Files on their shelf, unlit: storage that a plan turns on. */
const stored = sketch(46, 16, ({ fill, map }) => {
  for (let n = 0; n < 4; n++) {
    const x0 = 2 + n * 11;
    const sheet: Shape = (x, y) =>
      inBox(x - x0, y - 1, 9, 12) && x - x0 - (y - 1) < 6;
    map(x0, 1, 9, 12, (x, y) =>
      sheet(x, y) && isEdge(sheet, x, y)
        ? [3, "run", 5, n * 5 + ((x - x0 + y) >> 1)]
        : undefined,
    );
    for (const [row, width] of [3, 5, 4].entries())
      for (let x = 0; x < width; x += 2) fill(x0 + 2 + x, 6 + row * 2, 1, 1, 2);
  }
  fill(0, 14, 46, 1, 4);
});

/** A padlock: a place that needs something first. */
const lock = sketch(18, 17, ({ fill, map }) => {
  map(0, 0, 18, 8, (x, y) => {
    const side = Math.abs(x - 8.5);
    const r = Math.hypot(side, y - 5.5);
    return (y < 6 ? r <= 5.6 && r > 3.6 : side > 3.6 && side < 5.6)
      ? 4
      : undefined;
  });
  map(0, 8, 18, 9, (x, y) => lit((i, j) => inBox(i, j - 8, 18, 9), x, y, 18));
  fill(8, 11, 2, 3, 5);
});

const PUFFS = [
  [8, 10, 5],
  [15.5, 7, 6.6],
  [23.5, 9.5, 5.6],
] as const;
const cloud: Shape = (x, y) =>
  y >= 0 &&
  y < 15 &&
  (PUFFS.some(([cx, cy, r]) => Math.hypot(x - cx, y - cy) <= r) ||
    (x >= 8 && x <= 23 && y >= 9));
const arrow: Shape = (x, y) => {
  const dx = Math.abs(x - 15.5);
  return (
    (y > 4 && y < 9 && dx <= y - 4.5 && dx > y - 6.5) ||
    (dx < 1 && y > 5 && y < 18)
  );
};

/** The first file on its way up. */
const upload = sketch(31, 22, ({ fill, map }) => {
  map(0, 0, 31, 15, (x, y) => {
    if (!cloud(x, y)) return undefined;
    return isEdge(cloud, x, y) ? 5 : [y < 8 ? 3 : 2, "hover", 4, y >> 1];
  });
  map(10, 4, 12, 14, (x, y) => (arrow(x, y) ? 5 : undefined));
  for (const y of [19, 21]) fill(15, y, 2, 1, [2, "run", 5, 22 - y]);
});

/** What a dialog is about, as a solid shape of 18 x 16 cells. */
const SHAPES = {
  /** An application: a window with its bar. */
  app: (x, y) => inBox(x, y, 18, 16) && !(y === 3 && x > 0 && x < 17),
  database: (x, y) => {
    const dx = (x - 8.5) / 9;
    const edge = 2.6 * Math.sqrt(Math.max(0, 1 - dx * dx));
    if (Math.abs(dx) > 1 || y < 2.6 - edge || y > 13 + edge) return false;
    return ![5, 9].some((ring) => Math.round(ring + edge) === y);
  },
  file: (x, y) => inBox(x - 2, y, 14, 16) && x - 2 - y < 9,
  folder: (x, y) => (y < 3 ? inBox(x, y, 8, 3) : inBox(x, y - 3, 18, 12)),
  key: (x, y) => {
    const r = Math.hypot(x - 4, y - 7.5);
    if (r <= 4.6) return r > 1.6;
    return (inBox(x - 8, y - 6, 10, 3) || inBox(x - 14, y - 9, 3, 3)) && x < 18;
  },
  person: (x, y) =>
    Math.hypot(x - 8.5, y - 4) <= 4 ||
    (y > 8 && y < 16 && Math.abs(x - 8.5) <= 3 + (y - 8) * 0.9),
  /** A domain: the globe, its equator and its meridian. */
  globe: (x, y) => {
    const r = Math.hypot(x - 8.5, y - 7.5);
    const lines = x === 8 || x === 9 || y === 7 || y === 8;
    return r <= 8 && (r > 6.2 || lines || Math.abs(r - 3.6) < 0.7);
  },
  /** Variables: three lines of a name and its value. */
  lines: (x, y) =>
    inBox(x, y, 18, 16) && y % 6 < 4 && x !== 7 && x < 18 - ((y / 6) | 0) * 3,
} satisfies Record<string, Shape>;

/** A folder with room for its first file. */
const folder = sketch(18, 23, ({ map }) => {
  map(4, 0, 10, 10, (x, y) =>
    (x === 4 || x === 13 || y === 0) && (x + y) % 2
      ? [5, "run", 3, (x + y) >> 2]
      : undefined,
  );
  map(0, 8, 18, 15, (x, y) => lit(SHAPES.folder, x, y - 8, 18));
});

/** The thing comes apart: solid on the left, its cells blown to the right.
 *  Deleting, leaving, revoking. A shape of the caller's own brings its size. */
const dissolve = (what: keyof typeof SHAPES | Shape, w = 18, h = 16) => {
  const shape: Shape = typeof what === "string" ? SHAPES[what] : what;
  const isLoose = (x: number, y: number) =>
    noise(x + 9, y + 1) < (x / w - 0.48) * 1.7;
  return sketch(w + 28, h + 2, ({ fill, map }) => {
    map(9, 1, w, h, (x, y) =>
      isLoose(x - 9, y - 1) ? undefined : lit(shape, x - 9, y - 1, w),
    );
    // The writing goes over the sheet: cut out of it, it reads as an E.
    if (what === "file")
      for (const [n, width] of [4, 6, 6, 5, 6, 3].entries())
        fill(13, 4 + n * 2, width, 1, 5);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        if (!shape(x, y) || !isLoose(x, y)) continue;
        const far = noise(y, x);
        const at = x + 10 + Math.round(far * far * 24 * (x / w));
        const up = y + 1 + Math.round((noise(x, y + 40) - 0.5) * 7 * far);
        if (at < w + 28 && up >= 0 && up < h + 2)
          fill(at, up, 1, 1, [far > 0.6 ? 2 : 3, "run", 5, (at - 9) >> 1]);
      }
  });
};

/** Square Cloud's mark, 13 x 13: one square over the other. */
const mark = ({ box, fill }: Grid, x: number, y: number, cell: Cell) => {
  fill(x + 4, y, 9, 1, cell);
  fill(x + 12, y, 1, 9, cell);
  fill(x + 10, y + 8, 3, 1, cell);
  fill(x + 4, y, 1, 3, cell);
  box(x, y + 4, 9, 9, 5);
};

/** The editor's window, 19 x 15, with someone typing in it. */
const editor = (grid: Grid) => {
  windowBar(grid, 19, 15);
  for (const [n, [start, ...words]] of [
    [3, 5, 5, 6, 3],
    [5, 4, 4, 5, 2],
    [5, 7, 3],
    [3, 3, 4],
  ].entries()) {
    let x = start;
    for (let k = 0; k < words.length; k += 2) {
      grid.fill(x, 5 + n * 2, words[k], 1, words[k + 1]);
      x += words[k] + 1;
    }
    if (n === 3) grid.fill(x, 10, 1, 3, [5, "cursor", 5, 0]);
  }
};

/** VS Code and Square Cloud, joined by the account; `cut`, the way between
 *  them failed. */
const connect = (isCut: boolean) =>
  sketch(44, 15, (grid) => {
    editor(grid);
    if (isCut) x(grid, 22, 5, 6);
    else grid.wire(0, [19, 7], [29, 7]);
    mark(grid, 31, 1, isCut ? 2 : 4);
  });

/** An action that went through, and one that didn't: a toast's own. */
const tick = sketch(8, 7, (grid) => check(grid, 0, 0, 5));
const cross = sketch(6, 5, (grid) => x(grid, 0, 0, 5));

/** The code on its page, and the approval it waits for. */
const approval = sketch(44, 15, (grid) => {
  windowBar(grid, 23, 15);
  for (let n = 0; n < 8; n++)
    grid.fill(3 + n * 2 + (n > 3 ? 2 : 0), 6, 1, 3, [4, "run", 5, n * 2]);
  grid.fill(3, 11, 9, 1, 2);
  grid.wire(16, [23, 7], [28, 7]);
  dial(grid, 37, 7, 7);
});

export const SCENES = {
  address,
  alert,
  approval,
  apps,
  chart,
  connect: connect(false),
  cross,
  cut,
  databases,
  deploys: branch(false),
  disconnected: connect(true),
  done,
  files,
  flat,
  folder,
  gone,
  head,
  key,
  lock,
  "lost-app": dissolve("app"),
  "lost-database": dissolve("database"),
  "lost-domain": dissolve("globe", 17),
  "lost-file": dissolve("file"),
  "lost-folder": dissolve("folder"),
  "lost-key": dissolve("key"),
  "lost-person": dissolve("person"),
  // Everyone loses the room at once: the team, blown away to the right.
  "lost-team": dissolve(
    (x, y) =>
      SHAPES.person(x - 15, y) ||
      [0, 34].some((left) => SHAPES.person((x - left) * 1.3, (y - 3) * 1.3)),
    48,
  ),
  "lost-variable": dissolve("lines"),
  outbound,
  plan,
  requests,
  search,
  signal,
  snapshots,
  stored,
  tick,
  unlinked: branch(true),
  upload,
  variables,
  waiting,
} satisfies Record<string, Scene>;

export type SceneName = keyof typeof SCENES;
