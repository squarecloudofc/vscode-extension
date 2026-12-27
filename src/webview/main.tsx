import "./styles/tokens.css";
import "./styles/base.css";
import "./icons-panels";

import { start } from "./boot";
import { AccountPanel } from "./views/account";
import { AppPanel } from "./views/app";
import { BlobPanel } from "./views/blob";
import { DatabasePanel } from "./views/database";
import { Gallery } from "./views/gallery";
import { WorkspacePanel } from "./views/workspace";

// The panels' bundle: `dist/webview.js`, and the one stylesheet of every
// view, `dist/webview.css`. The gallery is scripts/preview's alone: a
// production build drops it (and the code only it uses).
start({
  app: AppPanel,
  database: DatabasePanel,
  workspace: WorkspacePanel,
  blob: BlobPanel,
  account: AccountPanel,
  ...(__PREVIEW__ ? { gallery: Gallery } : {}),
});
