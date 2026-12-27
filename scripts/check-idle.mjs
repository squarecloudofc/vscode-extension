/**
 * What the extension asks and sends while nobody touches it. A sidebar on
 * screen gets each refresh once; a hidden one is sent nothing, and nothing
 * is read for it alone until it shows again; the status bar is written only
 * when what it shows changes; going to another window and back costs no
 * more than staying, and stops the database panel's poll meanwhile; the app
 * files' listings don't pile up.
 *
 *   node scripts/check-idle.mjs
 *
 * The whole host runs here on a stub `vscode`, a canned `fetch` (nothing
 * leaves this machine) and a mocked clock.
 */
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import Module, { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { mock } from "node:test";
import * as esbuild from "esbuild";

const dir = mkdtempSync(join(tmpdir(), "sq-idle-"));
// The key store's legacy migration deletes auth.json: point every place it
// looks at the temp folder, never the real one.
for (const name of ["APPDATA", "XDG_CONFIG_HOME", "HOME", "USERPROFILE"])
  process.env[name] = dir;
const bundle = join(dir, "extension.cjs");
await esbuild.build({
  entryPoints: ["src/extension.ts"],
  bundle: true,
  format: "cjs",
  platform: "node",
  outfile: bundle,
  external: ["vscode"],
  alias: { "@": "./src" },
  logLevel: "error",
});

// ---- vscode: what activation and the sidebar touch; the rest is inert ----

const disposable = () => ({ dispose() {} });
const inert = () =>
  new Proxy(function inert() {}, {
    get: (_, key) => (typeof key === "symbol" ? undefined : inert()),
    apply: inert,
    construct: inert,
  });
class EventEmitter {
  listeners = new Set();
  event = (listener) => {
    this.listeners.add(listener);
    return { dispose: () => this.listeners.delete(listener) };
  };
  fire(value) {
    for (const listener of [...this.listeners]) listener(value);
  }
  dispose() {}
}
class MarkdownString {
  constructor(value = "") {
    this.value = value;
  }
  appendText(text) {
    this.value += text;
    return this;
  }
  appendMarkdown(text) {
    this.value += text;
    return this;
  }
}
const or = (known) =>
  new Proxy(known, { get: (t, key) => (key in t ? t[key] : inert()) });

let sidebar;
let statusBarWrites = 0;
const windowState = { focused: true };
const windowChanged = new EventEmitter();
/** A webview that keeps what it is sent; `receive` is the page talking. */
const webviewOf = (owner, posts) => ({
  asWebviewUri: (uri) => uri,
  postMessage: async (message) => posts.push(JSON.stringify(message)),
  onDidReceiveMessage: (listener) => {
    owner.receive = listener;
    return disposable();
  },
});
const panelPosts = [];
const panel = { visible: true, onDidDispose: disposable };
panel.onDidChangeViewState = disposable;
panel.webview = webviewOf(panel, panelPosts);
const vscode = or({
  EventEmitter,
  MarkdownString,
  ThemeColor: class {},
  // Read while the bundle loads, through `import * as vscode`.
  CodeActionKind: { QuickFix: "quickfix" },
  Uri: {
    parse: (text) => text,
    joinPath: (...parts) => parts.join("/"),
    from: (parts) => JSON.stringify(parts),
  },
  env: or({ language: "en" }),
  window: or({
    state: windowState,
    onDidChangeWindowState: windowChanged.event,
    createWebviewPanel: () => panel,
    createOutputChannel: () => ({
      info() {},
      warn() {},
      error: (...args) => assert.fail(`the host logged an error: ${args}`),
      dispose() {},
    }),
    createStatusBarItem: () =>
      new Proxy(
        { show() {}, dispose() {} },
        {
          set(item, key, value) {
            item[key] = value;
            statusBarWrites++;
            return true;
          },
        },
      ),
    registerWebviewViewProvider: (_, provider) => {
      sidebar = provider;
      return disposable();
    },
    registerWebviewPanelSerializer: disposable,
  }),
  workspace: or({
    textDocuments: [],
    getConfiguration: () => ({ get: (_, fallback) => fallback }),
    onDidChangeTextDocument: disposable,
    onDidOpenTextDocument: disposable,
    onDidCloseTextDocument: disposable,
    registerFileSystemProvider: disposable,
  }),
  commands: { registerCommand: disposable, executeCommand: async () => {} },
  languages: or({
    createDiagnosticCollection: disposable,
    registerCompletionItemProvider: disposable,
    registerHoverProvider: disposable,
    registerCodeActionsProvider: disposable,
  }),
  lm: { registerMcpServerDefinitionProvider: disposable },
});
const load = Module._load;
Module._load = (request, ...rest) =>
  request === "vscode" ? vscode : load(request, ...rest);

// ---- The API: two apps that never change, and Blob ----

const ANSWERS = {
  "/v2/users/me": {
    user: {
      id: "u1",
      name: "idle",
      plan: { name: "pro-1", memory: { limit: 4096, used: 512 } },
    },
    applications: [
      { id: "a1", name: "one", ram: 256, lang: "javascript" },
      { id: "a2", name: "two", ram: 256, lang: "python" },
    ],
    databases: [],
  },
  "/v2/apps/status": [
    { id: "a1", running: true, cpu: "1%", ram: "50MB" },
    { id: "a2", running: false },
  ],
  "/v2/workspaces": [],
  "/v2/databases/status": [],
  "/v2/databases/d1/status": { running: true, network: { now: [0, 0] } },
  "/v2/apps/a1/files": [{ name: "index.js", type: "file", size: 1 }],
  "/v1/account/stats": { usage: { storage: 1, objects: 1 }, downloads: {} },
};
const requests = {};
globalThis.fetch = async (url) => {
  const { pathname } = new URL(url);
  requests[pathname] = (requests[pathname] ?? 0) + 1;
  // Each call answers after its own while, as over a network.
  await new Promise((done) =>
    setTimeout(done, 100 + 50 * Object.keys(requests).indexOf(pathname)),
  );
  return Response.json(
    pathname === "/v2/service/status"
      ? { status: "operational", services: [], incidents: [] }
      : { status: "success", response: ANSWERS[pathname] },
  );
};

// ---- The host, connected, with its sidebar on screen ----

const secrets = {
  "squarecloud.api-key": "not-a-key",
  "squarecloud.api-key.account": JSON.stringify({
    id: "u1",
    email: "idle@example.com",
    scopes: ["blob:read"],
  }),
};
const context = {
  extensionPath: process.cwd(),
  extensionUri: "extension:",
  subscriptions: [],
  secrets: { get: async (key) => secrets[key], onDidChange: disposable },
  // The walkthrough was offered already.
  globalState: { get: (key) => key === "walkthroughOffered" },
};
const posts = [];
const visibility = new EventEmitter();
const view = {
  visible: true,
  onDidDispose: disposable,
  onDidChangeVisibility: visibility.event,
};
view.webview = webviewOf(view, posts);

mock.timers.enable({ apis: ["setTimeout", "setInterval", "Date"], now: 1e12 });
const settle = async () => {
  for (let i = 0; i < 6; i++) await new Promise((done) => setImmediate(done));
};
const pass = async (ms) => {
  for (let at = 0; at < ms; at += 20) {
    mock.timers.tick(20);
    await settle();
  }
};
/** What was asked and sent while `ms` went by. */
const during = async (ms) => {
  const before = { ...requests };
  const [sent, written] = [posts.length, statusBarWrites];
  await pass(ms);
  const asked = (path) => requests[path] - (before[path] ?? 0);
  return {
    account: asked("/v2/users/me"),
    blob: asked("/v1/account/stats"),
    posts: posts.slice(sent),
    statusBar: statusBarWrites - written,
  };
};
const MINUTE = 60_000;

createRequire(import.meta.url)(bundle).activate(context);
sidebar.resolveWebviewView(view);
view.receive({ type: "ready" });
await pass(5_000);
assert.equal(requests["/v2/users/me"], 1, "one refresh at startup");

const seen = await during(3 * MINUTE);
assert.equal(seen.account, 3, "the account is read once a minute");
assert.equal(seen.blob, 3, "and so is Blob, for the sidebar on screen");
assert.equal(seen.posts.length, 3, "each refresh reaches the sidebar once");
assert.equal(new Set(seen.posts).size, 3, "and never as the same state twice");
assert.equal(seen.statusBar, 0, "the status bar isn't written when it's same");

view.visible = false;
visibility.fire();
const hidden = await during(3 * MINUTE);
assert.equal(hidden.account, 3, "hidden, the status bar still has its poll");
assert.equal(hidden.blob, 0, "but nothing is read for the sidebar alone");
assert.equal(hidden.posts.length, 0, "and the hidden webview is sent nothing");

view.visible = true;
const held = posts.length;
visibility.fire();
assert.equal(posts.length, held + 1, "shown again, it gets the state at once");
const shown = await during(2_000);
assert.equal(shown.blob, 1, "and what the hidden minutes skipped is read");
assert.equal(shown.posts.length, 0, "which changed nothing: nothing is sent");

// Ten seconds in another window, ten back, for three minutes: a return
// refreshes only what is 30 s old, so every other one, plus the poll.
const [{ files, panels, store }] = context.subscriptions;
const focus = (focused) => {
  windowState.focused = focused;
  windowChanged.fire(windowState);
};
let oldest = 0;
/** Away for a while, then back for a while: how old the screen got. */
const away = async (gone, back) => {
  focus(false);
  await pass(gone);
  focus(true);
  for (let at = 0; at < back; at += 500) {
    await pass(500);
    oldest = Math.max(oldest, Date.now() - store.value.lastUpdated);
  }
};
const reads = requests["/v2/users/me"];
for (let turn = 0; turn < 9; turn++) await away(10_000, 10_000);
const cost = requests["/v2/users/me"] - reads;
assert.ok(cost <= 6, `9 returns in 3 minutes cost ${cost} refreshes, over 6`);
// A return that refreshes, a second one 22 s later that doesn't, then
// staying: read again at a minute old, also when the poll's own minute
// fell in between, in the other window (each round moves it by 12 s).
for (let round = 0; round < 5; round++) {
  await away(40_000, 2_000);
  await away(20_000, 70_000);
}
assert.ok(oldest < 61_000, `what was on screen got ${oldest} ms old`);

// The database panel's webview polls while it is told "visible".
panels.openResource("database", "d1");
panel.receive({ type: "ready" });
const told = () => JSON.parse(panelPosts.at(-1)).state?.visible;
panel.receive({ type: "rpc", id: 1, method: "status" });
await pass(5_000);
focus(false);
assert.equal(told(), false, "the window left: the status poll stops");
await pass(4_000);
focus(true);
assert.equal(told(), false, "back 9 s after a read: the next one isn't due");
await pass(6_000);
assert.equal(told(), true, "it is at 15 s, as if the window never left");
focus(false);
await pass(20_000);
focus(true);
assert.equal(told(), true, "back after longer: it reads at once");

// A search across an app lists every folder once and never comes back.
for (let i = 0; i < 20; i++) void files.list("a1", `/folder-${i}`);
await pass(6_000);
void files.list("a1", "/");
assert.equal(files.listings.size, 1, "listings past their 5 seconds are gone");

console.log("check-idle: ok");
// The host's minute timer would keep this alive.
process.exit(0);
