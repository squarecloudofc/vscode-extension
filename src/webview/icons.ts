// Phosphor icons (@phosphor-icons/core), each imported as its path data at
// build time (esbuild.js) and drawn by <Icon> as one path in currentColor.
// The site's grammar: 16 px, regular weight; bold for the small glyphs that
// would thin out (close, carets, check, more); fill on the active nav item
// (the NAV names have both) and always for play, pause and stop, whose
// outlines read as a checkbox.
// Codicons stay where VS Code draws (title bar, status bar, QuickPick).
//
// Two tables. This one is in both bundles: what the sidebar (views/sidebar,
// views/sign-in) and components/ draw. A panel's own icons are in
// ./icons-panels.ts, which only the panels' bundle loads: an icon the sidebar
// starts to draw moves here (test/icons.test.ts).

import caretDown from "@phosphor-icons/core/bold/caret-down-bold.svg";
import check from "@phosphor-icons/core/bold/check-bold.svg";
import dotsThree from "@phosphor-icons/core/bold/dots-three-bold.svg";
import x from "@phosphor-icons/core/bold/x-bold.svg";
import play from "@phosphor-icons/core/fill/play-fill.svg";
import starFill from "@phosphor-icons/core/fill/star-fill.svg";
import stop from "@phosphor-icons/core/fill/stop-fill.svg";
import arrowClockwise from "@phosphor-icons/core/regular/arrow-clockwise.svg";
import arrowSquareOut from "@phosphor-icons/core/regular/arrow-square-out.svg";
import bracketsCurly from "@phosphor-icons/core/regular/brackets-curly.svg";
import chartLine from "@phosphor-icons/core/regular/chart-line.svg";
import checkCircle from "@phosphor-icons/core/regular/check-circle.svg";
import cloudArrowUp from "@phosphor-icons/core/regular/cloud-arrow-up.svg";
import copy from "@phosphor-icons/core/regular/copy.svg";
import database from "@phosphor-icons/core/regular/database.svg";
import downloadSimple from "@phosphor-icons/core/regular/download-simple.svg";
import folder from "@phosphor-icons/core/regular/folder.svg";
import info from "@phosphor-icons/core/regular/info.svg";
import lockSimple from "@phosphor-icons/core/regular/lock-simple.svg";
import magnifyingGlass from "@phosphor-icons/core/regular/magnifying-glass.svg";
import plus from "@phosphor-icons/core/regular/plus.svg";
import signOut from "@phosphor-icons/core/regular/sign-out.svg";
import squaresFour from "@phosphor-icons/core/regular/squares-four.svg";
import star from "@phosphor-icons/core/regular/star.svg";
import terminalWindow from "@phosphor-icons/core/regular/terminal-window.svg";
import trash from "@phosphor-icons/core/regular/trash.svg";
import uploadSimple from "@phosphor-icons/core/regular/upload-simple.svg";
import usersThree from "@phosphor-icons/core/regular/users-three.svg";
import warningCircle from "@phosphor-icons/core/regular/warning-circle.svg";
import warningOctagon from "@phosphor-icons/core/regular/warning-octagon.svg";

import type { PanelFill, PanelRegular } from "./icons-panels";

// Every icon is a single <path> on a 256 × 256 grid (test/icons.test.ts).

const REGULAR = {
  "squares-four": squaresFour,
  database: database,
  "chart-line": chartLine,
  "cloud-arrow-up": cloudArrowUp,
  "users-three": usersThree,
  "terminal-window": terminalWindow,
  folder: folder,
  "brackets-curly": bracketsCurly,
  "warning-octagon": warningOctagon,
  play: play,
  "arrow-clockwise": arrowClockwise,
  // Stop.
  square: stop,
  "dots-three": dotsThree,
  copy: copy,
  trash: trash,
  plus: plus,
  "magnifying-glass": magnifyingGlass,
  "download-simple": downloadSimple,
  "upload-simple": uploadSimple,
  "arrow-square-out": arrowSquareOut,
  x: x,
  check: check,
  "caret-down": caretDown,
  "warning-circle": warningCircle,
  "check-circle": checkCircle,
  info: info,
  star: star,
  "sign-out": signOut,
  "lock-simple": lockSimple,
};

const FILL = {
  // Not a nav item: the filled star marks a favorite.
  star: starFill,
};

const regular: Record<string, string> = REGULAR;
const filled: Record<string, string> = FILL;

/** The panels' bundle adds its icons (./icons-panels.ts). */
export function addIcons(more: PanelRegular, moreFilled: PanelFill): void {
  Object.assign(regular, more);
  Object.assign(filled, moreFilled);
}

export type IconName = keyof typeof REGULAR | keyof PanelRegular;
/** The nav icons, which have a fill weight for the active item. */
export type NavIconName = keyof typeof FILL | keyof PanelFill;

/** Which icon stands for which section, as on the site. */
export const NAV_ICON = {
  applications: "squares-four",
  databases: "database",
  metrics: "chart-line",
  blob: "cloud-arrow-up",
  domains: "globe",
  snapshots: "clock-counter-clockwise",
  workspaces: "users-three",
  logs: "terminal-window",
  files: "folder",
  deploys: "rocket",
  env: "brackets-curly",
  network: "cell-tower",
  settings: "gear",
  errors: "warning-octagon",
  performance: "gauge",
} as const satisfies Record<string, IconName>;

/** The path data of `name`, filled when asked and available. */
export function iconPath(name: IconName, fill = false): string {
  const path = (fill && filled[name]) || regular[name];
  // The preview says so, in the console that scripts/preview's tools print.
  if (__PREVIEW__ && !path) console.error(`No "${name}" icon in this bundle`);
  return path ?? "";
}
