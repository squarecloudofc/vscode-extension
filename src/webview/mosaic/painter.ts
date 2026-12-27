import type { Cell, Motion, Scene } from "./cells.ts";
import { bayer, noise } from "./cells.ts";

// Draws the mosaic's scenes, one <canvas> each, and keeps the ones on screen
// moving. One loop for the page: 30 fps at most, none while no scene in view
// has anything to move; a frame repaints only the cells that changed. Without motion (the
// system's setting or VS Code's own) nothing loops: a scene is drawn at rest
// and swaps to its lit state under the pointer. The colours are the theme's
// --sq-mosaic-1..6, read again when VS Code changes the theme or a tile its
// tone.

type State = { motion: Motion; level: number; step: number };

type Picture = {
  colors: string[];
  cols: number;
  pitch: number;
  rest: Uint8Array;
  states: Map<number, State[]>;
  /** What each cell shows now, so that only a change is painted. */
  shown: Uint16Array;
  /** Device pixels: a cell's square and where column x or row y starts. */
  size: number;
  left: (x: number) => number;
  top: (y: number) => number;
  /** From canvas pixels to cells, for the pointer. */
  toCell: (px: number, py: number) => [number, number];
  loops: boolean;
  /** Hover: where it ends, in ms. */
  end: number;
};

type Tile = {
  /** The element whose hover drives the scene. */
  root: HTMLElement;
  canvas: HTMLCanvasElement;
  scene: Scene;
  ctx: CanvasRenderingContext2D;
  /** None while the canvas has no size (a hidden tab, a closed dialog). */
  picture: Picture | null;
  /** When it first came into view. */
  start: number;
  visible: boolean;
  /** Hover: how far it has run, in ms. */
  phase: number;
  on: boolean;
  spot: { x: number; y: number; alpha: number } | null;
};

const STEP = 22;
const FADE = 220;
const WAKE_STEP = 45;
const WAKE = 750;
const SPOT_RADIUS = 90;
/** Cells kept clear around a drawing, so it never touches its box. */
const AIR = 5;
/** Around text: the pixels kept clear, the stretch the lattice fades in
 *  over, how close to an edge of the canvas (a page's padding) text leaves
 *  no lattice at all, and the narrowest gap between two texts it enters. */
const CLEAR = 20;
const REACH = 120;
const EDGE = 36;
const GAP = 2 * (CLEAR + REACH) + 120;
const INTERVAL = 1000 / 30;

const ramp = (v: number) => Math.min(1, Math.max(0, v));

/** Up from `a` to `b`, down from `c` to `d`, of a cycle in 0..1. */
const pulse = (t: number, a: number, b: number, c: number, d: number) =>
  Math.min(ramp((t - a) / (b - a)), ramp((d - t) / (d - c)));

function alphaOf({ motion, step }: State, tile: Tile, t: number) {
  switch (motion) {
    case "hover": {
      const hover = ramp((tile.phase - step * STEP) / FADE);
      const wake = (t - step * WAKE_STEP) / WAKE;
      return Math.max(hover, pulse(wake, 0, 0.35, 0.35, 1));
    }
    case "run":
      return t < step * 100
        ? 0
        : pulse(((t - step * 100) / 3200) % 1, 0, 0.05, 0.05, 0.14);
    case "twinkle":
      return 0.5 - 0.5 * Math.cos(2 * Math.PI * (t / 5000 + step * 0.34));
    default:
      return t % 1200 < 600 ? 1 : 0;
  }
}

/** The look without motion: at rest, lit under the pointer, the cursor on. */
const stillOf = ({ motion }: State, tile: Tile) =>
  motion === "hover" ? Number(tile.on) : Number(motion === "cursor");

const PALETTE = [1, 2, 3, 4, 5, 6];

const readColors = (el: Element) => {
  const style = getComputedStyle(el);
  return [
    "",
    ...PALETTE.map((level) =>
      style.getPropertyValue(`--sq-mosaic-${level}`).trim(),
    ),
  ];
};

// 1 where a bare cell may show. Around the text over it (every [data-calm]
// of the tile) the lattice keeps clear, then comes in a cell at a time over
// the next stretch, so it has no side to end on; text close to an edge of
// the canvas leaves none between them.
function calmAround(root: HTMLElement, canvas: HTMLCanvasElement) {
  const area = canvas.getBoundingClientRect();
  const boxes = [...root.querySelectorAll("[data-calm]")].flatMap((el) => {
    const box = el.getBoundingClientRect();
    const left = box.left - area.left;
    const right = box.right - area.left;
    const top = box.top - area.top;
    const bottom = box.bottom - area.top;
    if (top >= area.height || bottom <= 0 || !box.width) return [];
    return {
      left: left < EDGE ? 0 : left,
      right: area.width - right < EDGE ? area.width : right,
      top: top < EDGE ? 0 : top,
      bottom: area.height - bottom < EDGE ? area.height : bottom,
    };
  });
  // Between two texts too close for the lattice to come in and thin out
  // again, it would be a stray cloud: none there.
  boxes.sort((a, b) => a.left - b.left);
  for (const [n, box] of boxes.entries()) {
    const next = boxes[n + 1];
    if (next && next.left > box.right && next.left - box.right < GAP)
      box.right = next.left;
  }
  return (px: number, py: number, pitch: number, dither: number) => {
    for (const box of boxes) {
      const dx = Math.max(0, box.left - px - pitch, px - box.right);
      const dy = Math.max(0, box.top - py - pitch, py - box.bottom);
      if (Math.hypot(dx, dy) <= CLEAR + dither * REACH) return false;
    }
    return true;
  };
}

// A scene with a drawing of its own (`art`) is centred in the canvas, on a
// finer lattice where the canvas is smaller than the drawing and its air. The
// lattice dissolves at the bottom, where the text starts.
function build(
  canvas: HTMLCanvasElement,
  root: HTMLElement,
  scene: Scene,
): Picture | null {
  const width = canvas.offsetWidth;
  const height = canvas.offsetHeight;
  if (!(width && height)) return null;
  const [x0, y0, x1, y1] = scene.art ?? [0, 0, 0, 0];
  const [needX, needY] = scene.art
    ? [x1 - x0 + AIR, y1 - y0 + AIR]
    : (scene.least ?? [1, 1]);
  const pitch = Math.max(
    3,
    Math.min(
      scene.pitch,
      Math.floor(height / needY),
      Math.floor(width / needX),
    ),
  );
  const size = Math.max(1, Math.round((scene.size / scene.pitch) * pitch));
  const cols = Math.floor(width / pitch);
  const rows = Math.floor(height / pitch);
  const ox = (width - cols * pitch) >> 1;
  const oy = (height - rows * pitch) >> 1;

  // Whole device pixels at any zoom of the window.
  const scale = devicePixelRatio;
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const gap = (pitch - size) >> 1;

  const around = calmAround(root, canvas);
  const calm = (x: number, y: number) => {
    if ((rows - y) / 7 < bayer(x, y)) return 0;
    return around(ox + x * pitch, oy + y * pitch, pitch, bayer(x, y)) ? 1 : 0;
  };
  // Taller than its canvas: the top is what must show.
  const dx = scene.art ? ((cols - (x1 - x0)) >> 1) - x0 : 0;
  const dy = scene.art ? Math.max(1, (rows - (y1 - y0)) >> 1) - y0 : 0;
  const cellAt = scene.draw(cols, rows, (x, y) => calm(x + dx, y + dy));
  const colors = readColors(root);
  // High contrast has no lattice: nothing of it may blink either.
  const twinkles = colors[1] !== "transparent";
  const rest = new Uint8Array(cols * rows);
  const states = new Map<number, State[]>();
  let loops = false;
  let last = 0;
  for (let y = 0; y < rows; y++)
    for (let x = 0; x < cols; x++) {
      const i = y * cols + x;
      const cell: Cell = cellAt(x - dx, y - dy);
      const list: State[] = [];
      if (typeof cell === "number") {
        rest[i] = cell;
        if (cell === 1 && twinkles && noise(x, y) < 0.035)
          list.push({
            motion: "twinkle",
            level: 2,
            step: (noise(y, x) * 3) | 0,
          });
      } else {
        rest[i] = cell[0];
        for (let n = 1; n < cell.length; n += 3)
          list.push({
            motion: cell[n] as Motion,
            level: cell[n + 1] as number,
            step: Math.max(0, cell[n + 2] as number),
          });
      }
      if (!list.length) continue;
      states.set(i, list);
      for (const { motion, step } of list)
        if (motion === "hover") last = Math.max(last, step);
        else loops = true;
    }

  return {
    colors,
    cols,
    pitch,
    rest,
    states,
    shown: new Uint16Array(cols * rows),
    size: Math.max(1, Math.round(size * scale)),
    left: (x) => Math.round((ox + x * pitch + gap) * scale),
    top: (y) => Math.round((oy + y * pitch + gap) * scale),
    toCell: (px, py) => [(px - ox) / pitch - 0.5, (py - oy) / pitch - 0.5],
    loops,
    end: last * STEP + FADE,
  };
}

/** Paints cell `i` with `level` at `alpha` (in 31sts) over its rest. */
function put(
  ctx: CanvasRenderingContext2D,
  picture: Picture,
  i: number,
  level: number,
  alpha: number,
) {
  const { colors, cols, rest, size } = picture;
  const x = picture.left(i % cols);
  const y = picture.top((i / cols) | 0);
  ctx.clearRect(x, y, size, size);
  const ground = colors[rest[i] ?? 0];
  if (ground) {
    ctx.fillStyle = ground;
    ctx.fillRect(x, y, size, size);
  }
  if (!alpha) return;
  ctx.globalAlpha = alpha / 31;
  ctx.fillStyle = colors[level] ?? "";
  ctx.fillRect(x, y, size, size);
  ctx.globalAlpha = 1;
}

function paint({ canvas, ctx }: Tile, picture: Picture) {
  const { colors, cols, rest, size } = picture;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  for (const level of PALETTE) {
    ctx.fillStyle = colors[level] ?? "";
    for (let i = 0; i < rest.length; i++)
      if (rest[i] === level)
        ctx.fillRect(
          picture.left(i % cols),
          picture.top((i / cols) | 0),
          size,
          size,
        );
  }
}

function update(tile: Tile, picture: Picture, t: number, still: boolean) {
  const { spot } = tile;
  const { states, shown, rest, cols, pitch } = picture;
  const show = (i: number) => {
    let level = 0;
    let alpha = 0;
    for (const state of states.get(i) ?? []) {
      const a = still ? stillOf(state, tile) : alphaOf(state, tile, t);
      if (a > alpha) {
        alpha = a;
        level = state.level;
      }
    }
    if (spot && rest[i] === 1) {
      const [x, y] = picture.toCell(spot.x, spot.y);
      const far = Math.hypot((i % cols) - x, ((i / cols) | 0) - y) * pitch;
      const a = 0.6 * spot.alpha * ramp(1 - far / SPOT_RADIUS);
      if (a > alpha) {
        alpha = a;
        level = 3;
      }
    }
    const steps = Math.round(alpha * 31);
    const key = steps ? level * 32 + steps : 0;
    if (key === shown[i]) return;
    shown[i] = key;
    put(tile.ctx, picture, i, level, steps);
  };
  if (spot) for (let i = 0; i < rest.length; i++) show(i);
  else for (const i of states.keys()) show(i);
}

/* ------------------------------ the one loop ----------------------------- */

const tiles = new Set<Tile>();
let frame = 0;
let nap: ReturnType<typeof setTimeout> | undefined;
let before = 0;
let reduced: MediaQueryList | undefined;

/** The system's setting, or VS Code's own (a class on <body>). */
const isStill = () =>
  Boolean(reduced?.matches) ||
  document.body.classList.contains("vscode-reduce-motion");

function redraw(tile: Tile) {
  const picture = build(tile.canvas, tile.root, tile.scene);
  tile.picture = picture;
  if (!picture) return;
  paint(tile, picture);
  update(tile, picture, 0, true);
}

function tick(now: number) {
  const dt = now - before;
  if (dt < INTERVAL - 2) {
    frame = requestAnimationFrame(tick);
    return;
  }
  before = now;
  let live = false;
  for (const tile of tiles) {
    const { picture, on, spot } = tile;
    if (!(tile.visible && picture)) continue;
    const goal = on ? picture.end : 0;
    const moving = tile.phase !== goal;
    const step = Math.min(dt, 100);
    tile.phase = on
      ? Math.min(goal, tile.phase + step)
      : Math.max(goal, tile.phase - step * 1.5);
    if (spot) spot.alpha = ramp(spot.alpha + (step / 200) * (on ? 1 : -1));
    const t = now - tile.start;
    const waking = t < picture.end * 2.1 + WAKE;
    if (picture.loops || moving || waking || spot) {
      live = true;
      update(tile, picture, t, false);
    }
    if (spot && !on && !spot.alpha) tile.spot = null;
  }
  frame = 0;
  // Asleep through the frames it would skip, and for good once nothing in
  // view moves: a scene that comes back, or the pointer, wakes it.
  if (live)
    nap = setTimeout(() => {
      nap = undefined;
      frame = requestAnimationFrame(tick);
    }, INTERVAL * 0.75);
}

function kick() {
  if (frame || nap || isStill()) return;
  before = performance.now();
  frame = requestAnimationFrame(tick);
}

/** The theme and the motion preference changed: every scene again. */
function redrawAll() {
  cancelAnimationFrame(frame);
  clearTimeout(nap);
  nap = undefined;
  frame = 0;
  for (const tile of tiles) redraw(tile);
  kick();
}

function watch() {
  if (reduced) return;
  reduced = matchMedia("(prefers-reduced-motion: reduce)");
  reduced.addEventListener("change", redrawAll);
  new MutationObserver(redrawAll).observe(document.body, {
    attributeFilter: ["class"],
  });
}

/** Draws `scene` on a canvas and plays it while it is in view. Returns what
 *  stops it. The nearest `data-tile` element drives its hover and holds its
 *  colours; with `data-spot`, the bare cells light under the pointer. */
export function play(canvas: HTMLCanvasElement, scene: Scene) {
  const root = canvas.closest<HTMLElement>("[data-tile]");
  const ctx = canvas.getContext("2d");
  if (!(root && ctx)) return;
  watch();

  const tile: Tile = {
    root,
    canvas,
    scene,
    ctx,
    picture: null,
    start: performance.now(),
    visible: false,
    phase: 0,
    on: false,
    spot: null,
  };
  tiles.add(tile);
  redraw(tile);

  let seen = false;
  const sight = new IntersectionObserver(([entry]) => {
    tile.visible = Boolean(entry?.isIntersecting);
    if (!tile.visible) return;
    if (!seen) tile.start = performance.now();
    seen = true;
    kick();
  });
  sight.observe(canvas);

  // A scene is built for one size of its canvas, around the text over it
  // where that stood. Both change afterwards: a tab or a dialog opens (the
  // way out of no size at all), a name loads, the fonts arrive, a render
  // swaps the actions. Whatever says so, the scene is built again only when
  // the canvas or one of the [data-calm] boxes is not where it was.
  const where = () => {
    const area = canvas.getBoundingClientRect();
    return [canvas, ...root.querySelectorAll("[data-calm]")]
      .map((el) => {
        const box = el.getBoundingClientRect();
        return [box.x - area.x, box.y - area.y, box.width, box.height]
          .map(Math.round)
          .join();
      })
      .join(";");
  };
  let drawn = where();
  let asked = 0;
  const check = () => {
    asked ||= requestAnimationFrame(() => {
      asked = 0;
      const now = where();
      if (now === drawn) return;
      drawn = now;
      redraw(tile);
    });
  };
  const size = new ResizeObserver(check);
  const watchCalm = () => {
    for (const el of root.querySelectorAll("[data-calm]")) size.observe(el);
    check();
  };
  size.observe(canvas);
  const renders = new MutationObserver(watchCalm);
  renders.observe(root, { childList: true, subtree: true });
  watchCalm();
  void document.fonts.ready.then(check);
  // Its colours are read when it is drawn, and a tone is a class of the root.
  const tone = new MutationObserver(() => redraw(tile));
  tone.observe(root, { attributeFilter: ["class"] });

  const set = (on: boolean) => {
    if (tile.on === on) return;
    tile.on = on;
    if (isStill() && tile.picture) update(tile, tile.picture, 0, true);
    kick();
  };
  const enter = () => set(true);
  const leave = () => set(false);
  const move = (event: PointerEvent) => {
    if (isStill()) return;
    const box = canvas.getBoundingClientRect();
    tile.spot = {
      x: event.clientX - box.left,
      y: event.clientY - box.top,
      alpha: tile.spot?.alpha ?? 0,
    };
    kick();
  };
  root.addEventListener("pointerenter", enter);
  root.addEventListener("pointerleave", leave);
  if ("spot" in root.dataset) root.addEventListener("pointermove", move);

  return () => {
    tiles.delete(tile);
    cancelAnimationFrame(asked);
    sight.disconnect();
    size.disconnect();
    renders.disconnect();
    tone.disconnect();
    root.removeEventListener("pointerenter", enter);
    root.removeEventListener("pointerleave", leave);
    root.removeEventListener("pointermove", move);
  };
}
