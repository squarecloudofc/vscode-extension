// The icons only a panel draws, added to the table of ./icons.ts when the
// panels' bundle starts (main.tsx). The sidebar's bundle never loads them.

import caretRight from "@phosphor-icons/core/bold/caret-right-bold.svg";
import bracketsCurlyFill from "@phosphor-icons/core/fill/brackets-curly-fill.svg";
import cellTowerFill from "@phosphor-icons/core/fill/cell-tower-fill.svg";
import chartLineFill from "@phosphor-icons/core/fill/chart-line-fill.svg";
import clockCounterClockwiseFill from "@phosphor-icons/core/fill/clock-counter-clockwise-fill.svg";
import databaseFill from "@phosphor-icons/core/fill/database-fill.svg";
import folderFill from "@phosphor-icons/core/fill/folder-fill.svg";
import gaugeFill from "@phosphor-icons/core/fill/gauge-fill.svg";
import gearFill from "@phosphor-icons/core/fill/gear-fill.svg";
import globeFill from "@phosphor-icons/core/fill/globe-fill.svg";
import pause from "@phosphor-icons/core/fill/pause-fill.svg";
import rocketFill from "@phosphor-icons/core/fill/rocket-fill.svg";
import squaresFourFill from "@phosphor-icons/core/fill/squares-four-fill.svg";
import terminalWindowFill from "@phosphor-icons/core/fill/terminal-window-fill.svg";
import usersThreeFill from "@phosphor-icons/core/fill/users-three-fill.svg";
import warningOctagonFill from "@phosphor-icons/core/fill/warning-octagon-fill.svg";
import arrowRight from "@phosphor-icons/core/regular/arrow-right.svg";
import briefcase from "@phosphor-icons/core/regular/briefcase.svg";
import broom from "@phosphor-icons/core/regular/broom.svg";
import buildings from "@phosphor-icons/core/regular/buildings.svg";
import camera from "@phosphor-icons/core/regular/camera.svg";
import cellTower from "@phosphor-icons/core/regular/cell-tower.svg";
import certificate from "@phosphor-icons/core/regular/certificate.svg";
import chatCircle from "@phosphor-icons/core/regular/chat-circle.svg";
import clockCounterClockwise from "@phosphor-icons/core/regular/clock-counter-clockwise.svg";
import code from "@phosphor-icons/core/regular/code.svg";
import cpu from "@phosphor-icons/core/regular/cpu.svg";
import eye from "@phosphor-icons/core/regular/eye.svg";
import eyeSlash from "@phosphor-icons/core/regular/eye-slash.svg";
import file from "@phosphor-icons/core/regular/file.svg";
import filePlus from "@phosphor-icons/core/regular/file-plus.svg";
import flask from "@phosphor-icons/core/regular/flask.svg";
import folderOpen from "@phosphor-icons/core/regular/folder-open.svg";
import folderPlus from "@phosphor-icons/core/regular/folder-plus.svg";
import gameController from "@phosphor-icons/core/regular/game-controller.svg";
import gauge from "@phosphor-icons/core/regular/gauge.svg";
import gear from "@phosphor-icons/core/regular/gear.svg";
import gitBranch from "@phosphor-icons/core/regular/git-branch.svg";
import githubLogo from "@phosphor-icons/core/regular/github-logo.svg";
import globe from "@phosphor-icons/core/regular/globe.svg";
import graduationCap from "@phosphor-icons/core/regular/graduation-cap.svg";
import heart from "@phosphor-icons/core/regular/heart.svg";
import key from "@phosphor-icons/core/regular/key.svg";
import leaf from "@phosphor-icons/core/regular/leaf.svg";
import lightning from "@phosphor-icons/core/regular/lightning.svg";
import link from "@phosphor-icons/core/regular/link.svg";
import musicNote from "@phosphor-icons/core/regular/music-note.svg";
import palette from "@phosphor-icons/core/regular/palette.svg";
import pencilSimple from "@phosphor-icons/core/regular/pencil-simple.svg";
import robot from "@phosphor-icons/core/regular/robot.svg";
import rocket from "@phosphor-icons/core/regular/rocket.svg";
import shieldCheck from "@phosphor-icons/core/regular/shield-check.svg";
import shoppingCart from "@phosphor-icons/core/regular/shopping-cart.svg";
import storefront from "@phosphor-icons/core/regular/storefront.svg";
import terminal from "@phosphor-icons/core/regular/terminal.svg";
import userPlus from "@phosphor-icons/core/regular/user-plus.svg";
import webhooksLogo from "@phosphor-icons/core/regular/webhooks-logo.svg";

import { addIcons } from "./icons";

const REGULAR = {
  globe: globe,
  "clock-counter-clockwise": clockCounterClockwise,
  rocket: rocket,
  "cell-tower": cellTower,
  gear: gear,
  gauge: gauge,
  eye: eye,
  "eye-slash": eyeSlash,
  "caret-right": caretRight,
  "folder-open": folderOpen,
  file: file,
  "pencil-simple": pencilSimple,
  "github-logo": githubLogo,
  link: link,
  "arrow-right": arrowRight,
  broom: broom,
  "git-branch": gitBranch,
  pause: pause,
  "webhooks-logo": webhooksLogo,
  "file-plus": filePlus,
  "folder-plus": folderPlus,
  certificate: certificate,
  key: key,
  "user-plus": userPlus,
  // A workspace's icon, from the API's list (lib/workspace.ts).
  briefcase: briefcase,
  buildings: buildings,
  code: code,
  terminal: terminal,
  robot: robot,
  "game-controller": gameController,
  storefront: storefront,
  "shopping-cart": shoppingCart,
  lightning: lightning,
  flask: flask,
  "graduation-cap": graduationCap,
  heart: heart,
  "music-note": musicNote,
  camera: camera,
  palette: palette,
  "chat-circle": chatCircle,
  "shield-check": shieldCheck,
  cpu: cpu,
  leaf: leaf,
};

// The active tab's icon, filled.
const FILL = {
  "squares-four": squaresFourFill,
  database: databaseFill,
  "chart-line": chartLineFill,
  globe: globeFill,
  "clock-counter-clockwise": clockCounterClockwiseFill,
  "users-three": usersThreeFill,
  "terminal-window": terminalWindowFill,
  folder: folderFill,
  rocket: rocketFill,
  "brackets-curly": bracketsCurlyFill,
  "cell-tower": cellTowerFill,
  gear: gearFill,
  "warning-octagon": warningOctagonFill,
  gauge: gaugeFill,
};

export type PanelRegular = typeof REGULAR;
export type PanelFill = typeof FILL;

addIcons(REGULAR, FILL);
