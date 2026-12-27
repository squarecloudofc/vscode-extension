// Stands in for VS Code in scripts/preview/index.html: the theme class on
// <body>, acquireVsCodeApi() and mock data for the gallery; with
// ?view=sidebar&state=..., for the sidebar; with ?view=app&tab=...&state=
// default|restoring|scope|week-plan|week-served|stopped|viewer|failing, for
// the app panel (viewer: a workspace role without deploys or outbound;
// failing: every action is refused, to see the toasts), whose RPC methods
// answer from APP_RPC below. The Files tab also takes
// state=empty; the Network tab (tab=network.<section>)
// state=empty|nonweb|nodomain|plan (saving a custom domain always asks for
// its TXT record first). ?view=database|workspace|blob open the
// other panels (workspace: state=member|locked; blob:
// state=uploading|noplan|scope);
// the sidebar's state=mcp offers the reconnect, state=clear has nothing that
// needs you, state=many has more rows than a section shows and state=locked
// is on a workspace that requires two-step verification.
// ?view=account draws the account overview from the same sidebar states.
// Loads the view's bundle at the end: dist/sidebar.js or dist/webview.js.

const THEMES = {
  dark: "vscode-dark",
  light: "vscode-light",
  hc: "vscode-high-contrast",
  "hc-light": "vscode-high-contrast-light",
};
const params = new URLSearchParams(location.search);
const theme = THEMES[params.get("theme")] ? params.get("theme") : "dark";
const sidebar = params.get("view") === "sidebar";
document.body.className = `${THEMES[theme]} ${sidebar ? "surface-sidebar" : "surface-editor"}`;
for (const link of document.querySelectorAll(".preview-bar a")) {
  const next = new URLSearchParams(params);
  next.set("theme", new URLSearchParams(link.search).get("theme"));
  if (next.get("theme") === theme) link.setAttribute("aria-current", "page");
  link.search = `?${next}`;
}
if (params.has("clean")) document.querySelector(".preview-bar")?.remove();

let persisted;
window.acquireVsCodeApi = () => ({
  // No host here: a panel's methods answer from PANEL_RPC; anything
  // else fails the way an unknown method does.
  postMessage(message) {
    if (message.type !== "rpc") return;
    const answer = PANEL_RPC[params.get("view")]?.[message.method]
      ? PANEL_RPC[params.get("view")][message.method](message.params ?? {})
      : {
          error: {
            status: 0,
            code: "PREVIEW",
            message: "No host in the preview",
          },
        };
    setTimeout(
      () =>
        window.postMessage({ type: "rpc-result", id: message.id, ...answer }),
      30,
    );
  },
  getState: () => persisted,
  setState: (state) => {
    persisted = state;
  },
});

// A deterministic wobble, so screenshots stay the same between runs.
const wave = (i, base, amp) =>
  base + amp * Math.sin(i / 3) + (amp / 2) * Math.sin(i / 1.3);

const now = Date.UTC(2026, 10, 15, 15, 0);
// The clock starts at the mock's "now", so "Updated at" agrees with the data.
const skew = now - Date.now();
const realNow = Date.now;
Date.now = () => realNow() + skew;
// A value in 0..1 per (i, k), the same on every run.
const noise = (i, k) => {
  const x = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453;
  return x - Math.floor(x);
};
// The same, easing to a new level every `hold` samples: a workload drifts
// from one to the next.
const level = (i, hold, k) => {
  const at = Math.floor(i / hold);
  const f = (i % hold) / hold;
  return noise(at, k) + (noise(at + 1, k) - noise(at, k)) * f * f * (3 - 2 * f);
};
// A workspace's id, as the API gives it.
const wsId = "5f3c9a1e7b2d4c8f6a0e1d2b3c4f5a6978e9d0c1";
const metrics = Array.from({ length: 49 }, (_, i) => ({
  t: now - (48 - i) * 30 * 60 * 1000,
  cpu: Math.max(0.1, wave(i, 0.9, 0.5) + (i > 30 && i < 36 ? 2.4 : 0)),
  ram: Math.round(wave(i, 122, 9)),
}));

const ESC = "\x1b";
const log = [
  ["15:02:11", `${ESC}[32m✓${ESC}[0m Connected to the database`],
  ["15:02:11", "Loaded 14 commands"],
  ["15:02:12", `${ESC}[1mmy-bot${ESC}[22m ready on ${ESC}[36mport 80${ESC}[0m`],
  ["15:04:37", `${ESC}[33mwarn${ESC}[0m  Slow query: guild_settings (812 ms)`],
  [
    "15:05:02",
    `${ESC}[31merror${ESC}[0m Unhandled rejection: fetch failed`,
    true,
  ],
  ["15:05:02", "    at async Client.login (src/index.js:41:5)", true],
  ["15:05:09", `${ESC}[90mRetrying in 5 s${ESC}[0m`],
  ["15:05:14", `${ESC}[32m✓${ESC}[0m Logged in as my-bot#2048`],
];

/** The app's variables: the panel gets the names, a value on request. */
const ENVS = {
  DISCORD_TOKEN: "MTA0Mj.k3Yp9Q.x7Vb2rTqL",
  DATABASE_URL: "postgres://bot@main-pg:5432/bot",
  NODE_ENV: "production",
  GREETING: "'hello world'",
};

const gallery = {
  view: "gallery",
  l10n: window.__PREVIEW_L10N ?? {},
  initial: {
    cpu: metrics.slice(-24).map((m) => Number(m.cpu.toFixed(2))),
    metrics,
    logs: log.map(([time, text, stderr], id) => ({ id, time, text, stderr })),
    envs: [
      { key: "DISCORD_TOKEN", value: "MTA0Mj.k3Yp9Q.x7Vb2rTqL" },
      { key: "DATABASE_URL", value: "postgres://bot@main-pg:5432/bot" },
      { key: "NODE_ENV", value: "production" },
    ],
    snapshots: [
      { id: "s1", created: "2026-11-15 03:00", size: 48_365_158 },
      { id: "s2", created: "2026-11-14 03:00", size: 47_931_442 },
      { id: "s3", created: "2026-11-13 03:00", size: 46_102_016 },
    ],
    apps: [
      {
        id: "a1",
        name: "my-bot",
        runtime: "js",
        tone: "green",
        status: "Online",
        usage: "0.4% · 120 MB",
      },
      { id: "a2", name: "site", runtime: "py", tone: "red", status: "Offline" },
      {
        id: "a3",
        name: "api-gateway",
        runtime: "go",
        tone: "green",
        status: "Online",
        usage: "1.8% · 64 MB",
      },
      {
        id: "a4",
        name: "worker",
        runtime: "rs",
        tone: "amber",
        status: "Starting",
      },
      {
        id: "a5",
        name: "dashboard",
        runtime: "js",
        tone: "green",
        status: "Online",
        usage: "0.2% · 210 MB",
      },
      {
        id: "a6",
        name: "cron-jobs",
        runtime: "py",
        tone: "muted",
        status: "Unknown",
      },
    ],
  },
};
// The sidebar in each state the extension can put it in.
const app = (id, name, type, status, cpu, ram, extra) => ({
  id,
  name,
  type,
  status,
  memory: 256,
  ...(cpu ? { cpu, ram } : {}),
  ...extra,
});
const account = {
  // In use: what the applications and databases below reserve, 6400 MB.
  account: { name: "Alex Rivera", plan: "pro", ramUsed: 6400, ramLimit: 12288 },
  workspaces: [
    { id: wsId, name: "Acme team", owner: true },
    { id: "w2", name: "Side projects", owner: false },
  ],
  workspace: null,
  apps: [
    app("a1", "my-bot", "javascript", "online", "0.4%", "120.4MB", {
      favorite: true,
      memory: 512,
    }),
    app("a9", "mailer", "elixir", "offline", "", "", { favorite: true }),
    app("a2", "api-gateway", "go", "online", "1.8%", "64.2MB"),
    app("a3", "billing", "java", "online", "2.6%", "412MB", { memory: 512 }),
    app("a4", "cron-jobs", "python", "unknown"),
    app("a5", "dashboard", "typescript", "online", "0.2%", "210MB", {
      memory: 512,
    }),
    app("a6", "docs", "static", "online", "0.0%", "18MB"),
    app("a7", "image-resizer", "rust", "offline"),
    app("a8", "invoices", "php", "online", "0.7%", "96MB"),
    app("a10", "metrics-agent", "csharp", "online", "0.3%", "88MB"),
    app("a11", "ruby-api", "ruby", "online", "1.1%", "154MB"),
    app("a12", "worker", "kotlin", "offline"),
  ],
  // No engine runs under its floor: 512 MB for Redis, 1 GB for the others.
  databases: [
    app("d1", "cache", "redis", "online", "0.1%", "24MB", { memory: 512 }),
    app("d2", "events", "mongo", "offline", "", "", { memory: 1024 }),
    app("d3", "main-pg", "postgres", "online", "0.3%", "180MB", {
      memory: 1024,
    }),
  ],
  // Decimal units: a plan includes 1 GB.
  blob: { storage: 640_000_000, objects: 1204, included: 1_000_000_000 },
  // A favorite that stopped, and a plan in its last days.
  needs: { stopped: [{ id: "a9", name: "mailer" }], planDays: 2 },
  service: { summary: "online", incidents: [] },
  updatedAt: now,
};
const SIDEBAR = {
  "signed-in": account,
  "signed-out": { signIn: { step: "choose", reconnecting: false } },
  waiting: {
    signIn: {
      step: "waiting",
      code: "A7F3C21B",
      expiresAt: now + 10 * 60_000,
      reconnecting: false,
    },
  },
  degraded: {
    ...account,
    service: {
      summary: "degraded",
      incidents: [
        { title: "Elevated API latency", status: "degraded" },
        {
          title: "Planned maintenance on example-cluster",
          status: "maintenance",
        },
      ],
    },
  },
  empty: {
    ...account,
    account: { name: "Alex Rivera", plan: "hobby", ramUsed: 0, ramLimit: 2048 },
    workspaces: [],
    apps: [],
    databases: [],
    blob: null,
    needs: { stopped: [] },
  },
  problem: {
    problem: { kind: "offline", at: now },
    service: { summary: "unknown", incidents: [] },
  },
  loading: {},
  locked: {
    ...account,
    workspaces: [
      account.workspaces[0],
      { id: "w2", name: "Side projects", owner: false, locked: true },
    ],
    workspace: "w2",
    apps: [],
    databases: [],
    blob: null,
  },
  mcp: { ...account, mcpReconnect: true },
  clear: { ...account, needs: { stopped: [] } },
  many: {
    ...account,
    apps: Array.from({ length: 26 }, (_, i) =>
      i % 9 === 4
        ? app(`m${i}`, `service-${i + 1}`, "go", "offline")
        : app(`m${i}`, `service-${i + 1}`, "go", "online", "0.3%", "88MB"),
    ),
  },
};
const empty = {
  workspaces: [],
  workspace: null,
  apps: [],
  databases: [],
  blob: null,
};

// The app panel. Hourly or 5-minute points, newest first, like the API.
const MB = 1024 * 1024;
const appState = params.get("state") ?? "default";
const appId = "a1b2c3d4e5f60718293a4b5c6d7e8f90";
function points(hours, stepMin, weekly) {
  const count = Math.floor((hours * 60) / stepMin);
  let net = [0, 0];
  let disk = [0, 0];
  const out = [];
  for (let i = 0; i <= count; i++) {
    const t = now - (count - i) * stepMin * 60_000;
    // A restart two thirds in: the counters start over.
    if (i === Math.floor(count * 0.66)) {
      net = [0, 0];
      disk = [0, 0];
    }
    net = [
      net[0] + Math.round((700 + 1100 * level(i, 9, 1)) * stepMin * 60),
      net[1] + Math.round((180 + 380 * level(i, 9, 2)) * stepMin * 60),
    ];
    disk = [
      disk[0] + Math.round(20_000 + 40_000 * level(i, 12, 3)),
      disk[1] + Math.round(50_000 + 80_000 * level(i, 12, 4)),
    ];
    // The last point is the live reading (0.4%, 120 MB).
    const cpu =
      i === count
        ? 0.4
        : 0.3 + 0.9 * level(i, 6, 5) + ((i + 20) % 37 < 2 ? 2.2 : 0);
    const ram = i === count ? 120 : Math.round(108 + 24 * level(i, 18, 6));
    out.push({
      date: new Date(t).toISOString(),
      cpu: Number(cpu.toFixed(2)),
      ram,
      net: [...net],
      disk: [...disk],
      storage: Math.round((80 + (i / count) * 4) * MB),
      ...(weekly
        ? { cpu_max: Number((cpu * 2.6).toFixed(2)), ram_max: ram + 30 }
        : {}),
    });
  }
  return out.reverse();
}
const ok = (result) => ({ result });
const fail = (status, code, message) => ({ error: { status, code, message } });
const snapshot = (when, size, version, origin) => ({
  name: `${appId}_javascript_${origin}`,
  size,
  modified: when,
  version_id: version,
  runtime: "javascript",
  origin,
});
const APP_RPC = {
  info: () =>
    ok({
      id: appId,
      name: "my-bot",
      desc: "Discord bot for the Acme community, with its web dashboard.",
      lang: "javascript",
      ram: 512,
      cluster: "example-cluster",
      domain:
        appState === "nonweb"
          ? null
          : appState === "nodomain"
            ? "my-bot.squareweb.app"
            : "bot.example.com",
      subdomain: appState === "nonweb" ? null : "my-bot.squareweb.app",
      custom:
        appState === "nonweb" || appState === "nodomain"
          ? null
          : "bot.example.com",
      createdAt: "2026-03-02T14:20:00Z",
      week: appState === "week-plan" ? "plan" : "on",
    }),
  "live.start": () => ok(undefined),
  logs: () => ok(log.map(([, text]) => text).join("\n")),
  metrics: ({ range }) =>
    ok(
      range === "7d" && appState !== "week-served"
        ? points(24 * 7, 60, true)
        : points(24, 5, false),
    ),
  snapshots: () =>
    ok([
      snapshot(
        "2026-11-15T13:42:00Z",
        48_365_158,
        "3HL4kqtJlcpXroDT",
        "manual",
      ),
      snapshot(
        "2026-11-15T03:00:00Z",
        47_931_442,
        "8sKd02LmQpWx7Zr1",
        "automatic",
      ),
      snapshot(
        "2026-11-14T03:00:00Z",
        46_102_016,
        "Qw3Er5Ty7Ui9Op1A",
        "automatic",
      ),
      snapshot(
        "2026-11-13T03:00:00Z",
        45_870_220,
        "Zx8Cv6Bn4Mm2Ll0K",
        "automatic",
      ),
    ]),
  "snapshots.restoreState": () =>
    ok(
      appState === "restoring"
        ? { state: "running", step: "unzip", started_at: now - 40_000 }
        : { state: "none" },
    ),
  // A new snapshot takes its two minutes; a restore ends at once.
  "snapshots.create": () => ok({ pending: true }),
  "snapshots.restore": () => ok({ pending: false }),
  envs: () =>
    appState === "scope"
      ? fail(
          403,
          "MISSING_SCOPE",
          window.__PREVIEW_L10N?.["apiError.MISSING_SCOPE"] ?? "MISSING_SCOPE",
        )
      : ok(Object.keys(ENVS)),
  "envs.reveal": ({ key }) => ok(ENVS[key] ?? null),
  "envs.copy": () => ok(undefined),
  deploys: () =>
    ok({
      current: {
        app: { id: 1, name: "acme/my-bot", branch: "main" },
        webhook: "https://api.squarecloud.app/v2/git/webhook/9f8e7d6c5b4a",
      },
      history: [
        [
          { id: "4f2a9c1e7b", state: "pending", date: "2026-11-15T12:10:00Z" },
          {
            id: "4f2a9c1e7b",
            state: "clone",
            date: "2026-11-15T12:10:04Z",
            branch: "main",
          },
          {
            id: "4f2a9c1e7b",
            state: "commit",
            date: "2026-11-15T12:10:09Z",
            files: {
              added: ["src/ping.js"],
              removed: [],
              modified: ["src/index.js", "package.json"],
            },
          },
          { id: "4f2a9c1e7b", state: "success", date: "2026-11-15T12:10:20Z" },
        ],
        [
          {
            id: "b71d03e5aa",
            state: "clone",
            date: "2026-11-14T18:31:00Z",
            branch: "main",
          },
          {
            id: "b71d03e5aa",
            state: "error",
            date: "2026-11-14T18:31:07Z",
            code: "CLONE_FAILED",
            message: "Branch main was not found",
          },
        ],
        [
          {
            id: "09cc5e12f4",
            state: "clone",
            date: "2026-11-12T09:02:00Z",
            branch: "main",
          },
          { id: "09cc5e12f4", state: "success", date: "2026-11-12T09:02:30Z" },
        ],
      ],
    }),
};
// The Files tab: a small tree, read a folder at a time.
const file = (name, size, minutesAgo) => ({
  name,
  type: "file",
  size,
  lastModified: now - minutesAgo * 60_000,
});
const dir = (name) => ({ name, type: "directory" });
const TREE = {
  "/": [
    dir("node_modules"),
    dir("public"),
    dir("src"),
    file(".gitignore", 64, 60 * 24 * 30),
    file("package-lock.json", 182_311, 60 * 26),
    file("package.json", 1_204, 60 * 26),
    file("README.md", 3_870, 60 * 24 * 9),
    file("squarecloud.app", 142, 60 * 24 * 9),
  ],
  "/src": [
    dir("commands"),
    dir("events"),
    file("config.json", 512, 95),
    file("index.js", 4_391, 12),
  ],
  "/src/commands": [
    file("help.js", 2_112, 60 * 50),
    file("ping.js", 830, 60 * 50),
  ],
  "/src/events": [],
  "/public": [file("banner.png", 14_680_064, 60 * 24 * 40)],
};

// The Network tab: a day of hourly edge data (24 h touch 25 clock hours), in
// the API's shapes.
const hourly = (n, fn) =>
  Array.from({ length: n }, (_, i) =>
    fn(i, new Date(now - (n - 1 - i) * 3600_000).toISOString()),
  );
const bucket = (type, requests, visits = Math.round(requests / 3)) => ({
  type,
  requests,
  visits,
  bytes: requests * 18_400,
});
const ANALYTICS = {
  visits: hourly(25, (i, date) => [
    // Desktop and mobile come as separate rows of the same hour.
    {
      date,
      visits: Math.round(wave(i, 120, 50) * (i > 8 && i < 20 ? 1.6 : 1)),
      requests: Math.round(wave(i, 900, 300) * (i > 8 && i < 20 ? 1.6 : 1)),
      bytes: Math.round(wave(i, 22e6, 8e6)),
      bytes_in: Math.round(wave(i, 1.4e6, 6e5)),
    },
    {
      date,
      visits: Math.round(wave(i + 3, 60, 25)),
      requests: Math.round(wave(i + 3, 380, 120)),
      bytes: Math.round(wave(i + 3, 9e6, 3e6)),
      bytes_in: Math.round(wave(i + 3, 4e5, 2e5)),
    },
  ]).flat(),
  countries: [
    bucket("BR", 14_210),
    bucket("US", 6_904),
    bucket("PT", 2_311),
    bucket("DE", 1_480),
    bucket("JP", 702),
    bucket("T1", 88),
    bucket("XX", 41),
  ],
  paths: [
    bucket("/", 9_820),
    bucket("/api/guilds", 6_112),
    bucket("/api/commands", 3_044),
    bucket("/assets/app.js", 2_960),
    bucket("/login", 1_204),
    bucket("/wp-login.php", 312),
  ],
  referers: [
    bucket("Direct", 15_023),
    bucket("google.com", 5_310),
    bucket("discord.com", 3_402),
    bucket("github.com", 960),
  ],
  providers: [
    bucket("CLARO S.A. (28573)", 8_120),
    bucket("GOOGLE (15169)", 2_340),
    bucket("COMCAST-7922 (7922)", 1_903),
  ],
  os: [
    bucket("Windows", 11_200),
    bucket("Android", 7_302),
    bucket("iOS", 3_120),
    bucket("macOS", 2_410),
    bucket("Linux", 704),
  ],
  browsers: [
    bucket("Chrome", 15_880),
    bucket("Safari", 3_904),
    bucket("Firefox", 2_140),
    bucket("Edge", 1_712),
  ],
  protocols: [
    bucket("HTTP/2", 17_420),
    bucket("HTTP/3", 5_940),
    bucket("HTTP/1.1", 2_376),
  ],
  status_codes: [
    bucket("200", 21_840),
    bucket("304", 2_410),
    bucket("301", 640),
    bucket("404", 1_102),
    bucket("403", 188),
    bucket("500", 64),
    bucket("502", 21),
  ],
  content_types: [
    bucket("html", 9_904),
    bucket("json", 9_216),
    bucket("js", 3_120),
    bucket("css", 1_740),
    bucket("image", 1_100),
  ],
  devices: [],
  methods: [],
  ips: [],
  bots: [],
};
const ERRORS = {
  summary: { total: 1_375, by_class: { "4xx": 1_290, "5xx": 85 } },
  by_status: [
    { status: 404, requests: 1_102 },
    { status: 403, requests: 188 },
    { status: 500, requests: 64 },
    { status: 502, requests: 21 },
  ],
  timeseries: hourly(25, (i, date) => ({
    date,
    buckets: {
      404: Math.round(wave(i, 46, 18)),
      403: Math.round(wave(i + 5, 8, 4)),
      500: i === 14 ? 31 : Math.max(0, Math.round(wave(i, 1.5, 1.5))),
      502: i === 15 ? 12 : 0,
    },
    total: 0,
  })),
  top_paths: [
    {
      path: "/wp-login.php",
      method: "GET",
      total: 612,
      by_status: { 404: 612 },
    },
    {
      path: "/api/guilds",
      method: "POST",
      total: 91,
      by_status: { 500: 64, 502: 21, 403: 6 },
    },
    { path: "/.env", method: "GET", total: 182, by_status: { 403: 182 } },
    {
      path: "/favicon.ico",
      method: "GET",
      total: 140,
      by_status: { 404: 140 },
    },
  ],
  by_method: [],
};
const ROUTES = [
  ["GET", "/", 200],
  ["GET", "/api/guilds", 200],
  ["POST", "/api/guilds", 201],
  ["GET", "/assets/app.js", 304],
  ["GET", "/wp-login.php", 404],
  ["GET", "/login", 301],
];
const LOGS = Array.from({ length: 36 }, (_, i) => {
  const [method, path, ok200] = ROUTES[i % ROUTES.length];
  const status = method === "POST" && i % 4 === 2 ? 500 : ok200;
  return {
    timestamp: new Date(now - i * 97_000).toISOString(),
    client: {
      ip: `203.0.113.${(i * 37) % 254}`,
      country: ["BR", "US", "PT", "DE", "BR", "JP"][i % 6],
      location: null,
      asn: "28573",
      agent: "Mozilla/5.0",
      category: null,
    },
    request: {
      mitigated: false,
      method,
      host: "bot.example.com",
      path,
      query: path === "/api/guilds" && method === "GET" ? "page=2" : null,
      protocol: "HTTP/2",
      referer: null,
    },
    response: {
      status,
      contentType: "html",
      cache: status === 304 ? "hit" : null,
    },
  };
});
const pct = (p50, p95, p99) => ({ p50, p95, p99 });
const PERFORMANCE = {
  summary: {
    edge: pct(38, 142, 388),
    origin: pct(61, 290, 812),
    requests: 25_736,
  },
  timeseries: hourly(25, (i, date) => ({
    date,
    requests: 1000,
    edge: pct(30, Math.round(wave(i, 140, 40)), 380),
    origin: pct(
      55,
      Math.round(wave(i + 2, 280, 90) + (i === 14 ? 420 : 0)),
      800,
    ),
  })),
  countries: [
    { type: "BR", p50: 32, p95: 120, requests: 14_210 },
    { type: "US", p50: 48, p95: 168, requests: 6_904 },
    { type: "PT", p50: 51, p95: 190, requests: 2_311 },
    { type: "JP", p50: 140, p95: 410, requests: 702 },
  ],
  colos: [],
  slowest_paths: [
    { path: "/api/guilds", p95: 1_240, p99: 2_870, requests: 6_112 },
    { path: "/api/commands", p95: 610, p99: 1_020, requests: 3_044 },
    { path: "/login", p95: 380, p99: 720, requests: 1_204 },
    { path: "/", p95: 190, p99: 412, requests: 9_820 },
  ],
};
const OUTBOUND = {
  window: {
    from: new Date(now - 15 * 60_000).toISOString(),
    to: new Date(now).toISOString(),
  },
  hosts: [
    {
      host: "gateway.discord.gg",
      platform: "discord",
      source: "sni",
      protocol: "tcp",
      connections: 3,
      requests_per_second: 0.42,
      bytes_out: 184_320,
      first_seen: new Date(now - 14 * 60_000).toISOString(),
      last_seen: new Date(now - 20_000).toISOString(),
      destinations: ["162.159.135.234:443", "162.159.136.234:443"],
      approx: false,
    },
    {
      host: "main-pg.example.com",
      platform: null,
      source: "dns",
      protocol: "tcp",
      connections: 12,
      requests_per_second: null,
      bytes_out: null,
      first_seen: new Date(now - 15 * 60_000).toISOString(),
      last_seen: new Date(now - 60_000).toISOString(),
      destinations: ["203.0.113.24:5432"],
      approx: false,
    },
    {
      host: "api.example.com",
      platform: null,
      source: "quic",
      protocol: "quic",
      connections: 1_840,
      requests_per_second: 2.04,
      bytes_out: 9_412_608,
      first_seen: new Date(now - 15 * 60_000).toISOString(),
      last_seen: new Date(now - 5_000).toISOString(),
      destinations: ["198.51.100.7:443"],
      approx: true,
    },
    {
      host: "192.0.2.61",
      platform: null,
      source: "ip",
      protocol: "tcp",
      connections: 2,
      requests_per_second: null,
      bytes_out: null,
      first_seen: new Date(now - 9 * 60_000).toISOString(),
      last_seen: new Date(now - 8 * 60_000).toISOString(),
      destinations: ["192.0.2.61:8080"],
      approx: false,
    },
  ],
  other: { hosts: 3, connections: 11 },
  connections_per_minute: Array.from({ length: 15 }, (_, i) => ({
    at: new Date(now - (14 - i) * 60_000).toISOString(),
    count: Math.round(wave(i, 120, 40) + (i === 9 ? 160 : 0)),
  })),
};
const DNS = [
  {
    type: "cname",
    name: "bot.example.com",
    value: "my-bot.squareweb.app",
    status: "active",
    proxied: true,
  },
  {
    type: "txt",
    name: "_cf-custom-hostname.bot.example.com",
    value: "7a1f3c2e-9b4d-4e1a-8c55-2f0d6b9e1a77",
    status: "pending",
    errors: ["custom hostname does not CNAME to this zone."],
    observed: "mismatch",
  },
  {
    type: "txt",
    name: "_acme-challenge.bot.example.com",
    value: "kX3nU0pQ9vW1yZ5aB7cD2eF4gH6iJ8lM0nO2pQ4rS6t",
    status: "pending",
    optional: true,
    observed: "absent",
  },
  {
    type: "cname",
    name: "_acme-challenge.bot.example.com",
    value: "bot.example.com.dcv.example-edge.net",
    status: "pending",
    fallback: true,
  },
];
const blank = appState === "empty";
// A workspace role that doesn't include it, or (state=failing) any refusal.
const denied = () =>
  fail(
    403,
    "PERMISSION_DENIED",
    window.__PREVIEW_L10N?.["apiError.PERMISSION_DENIED"] ??
      "PERMISSION_DENIED",
  );
const upgrade = () =>
  fail(
    403,
    "UPGRADE_REQUIRED",
    window.__PREVIEW_L10N?.["apiError.UPGRADE_REQUIRED"] ?? "UPGRADE_REQUIRED",
  );
Object.assign(APP_RPC, {
  "files.list": ({ path }) =>
    appState === "empty"
      ? ok([])
      : TREE[path]
        ? ok(TREE[path])
        : fail(404, "FILE_NOT_FOUND", "File not found."),
  "files.open": () => ok(undefined),
  "network.analytics": () => ok(blank ? null : ANALYTICS),
  "network.errors": ({ include4xx }) =>
    ok(
      blank
        ? null
        : include4xx
          ? ERRORS
          : {
              ...ERRORS,
              summary: { total: 85, by_class: { "4xx": 0, "5xx": 85 } },
              by_status: ERRORS.by_status.filter((s) => s.status >= 500),
              top_paths: ERRORS.top_paths.slice(1, 2),
            },
    ),
  "network.logs": () =>
    appState === "plan" ? upgrade() : ok(blank ? [] : LOGS),
  "network.performance": () =>
    appState === "plan" ? upgrade() : ok(blank ? null : PERFORMANCE),
  "network.dns": () => ok(blank ? [] : DNS),
  // A domain new to the account: the TXT record to create first.
  "network.domain": ({ domain }) =>
    ok(
      domain === "@"
        ? undefined
        : {
            name: `_squarecloud-verify.${domain}`,
            value: "0123456789abcdef0123456789abcdef",
          },
    ),
  "network.outbound": () =>
    appState === "viewer"
      ? denied()
      : appState === "plan"
        ? fail(
            409,
            "OUTBOUND_UNAVAILABLE",
            window.__PREVIEW_L10N?.["apiError.OUTBOUND_UNAVAILABLE"] ?? "",
          )
        : ok(
            blank || appState === "stopped"
              ? {
                  window: { from: null, to: null },
                  hosts: [],
                  other: { hosts: 0, connections: 0 },
                  connections_per_minute: [],
                }
              : OUTBOUND,
          ),
  copy: () => ok(undefined),
  "logs.save": () => ok(true),
});
if (appState === "viewer") APP_RPC.deploys = denied;
// state=empty: the other tabs' lists too, each with nothing in it.
if (blank) {
  APP_RPC.envs = () => ok([]);
  APP_RPC.snapshots = () => ok([]);
  APP_RPC.deploys = () => ok({ current: {}, history: [] });
}
if (appState === "failing")
  for (const method of [
    "action",
    "network.purge",
    "envs.import",
    "commit",
    "snapshots.create",
    "snapshots.restore",
  ])
    APP_RPC[method] = () =>
      fail(
        409,
        "CONTAINER_NOT_FOUND",
        "The application's container didn't answer. Try again in a moment.",
      );
const appBoot = {
  view: "app",
  l10n: window.__PREVIEW_L10N ?? {},
  initial: {
    id: appId,
    tab: params.get("tab") ?? "overview",
    stream: appState === "stopped" ? { state: "off" } : { state: "live" },
    live:
      appState === "stopped"
        ? { running: false, storage: 84 * MB, at: now }
        : {
            running: true,
            restoring: appState === "restoring",
            cpu: 0.4,
            ramUsed: 120,
            ramLimit: 512,
            netIn: 1228,
            netOut: 307,
            storage: 84 * MB,
            uptime: now - 3 * 3600_000,
            at: now,
          },
  },
  brand: "../../resources/brand",
};
if (params.get("view") === "app" && appBoot.initial.live.running)
  // Readings as the stream would send them, one a second, so the stat cells
  // draw their trend; the last one is the reading on screen.
  for (let i = 1; i <= 24; i++)
    setTimeout(
      () =>
        window.postMessage({
          type: "state",
          view: "app",
          state: {
            live: {
              ...appBoot.initial.live,
              ...(i < 24 && {
                cpu: 0.2 + 0.7 * noise(i, 7) + (i > 13 && i < 17 ? 2.6 : 0),
                netIn: Math.round(500 + 1900 * level(i, 3, 8)),
                netOut: Math.round(150 + 400 * level(i, 3, 9)),
              }),
              at: now + i * 1000,
            },
          },
        }),
      450 + i * 10,
    );
if (params.get("view") === "app")
  // A live batch after the history, as the stream would send it.
  setTimeout(
    () =>
      window.postMessage({
        type: "event",
        view: "app",
        name: "logs",
        data: {
          replay: false,
          lines: [
            {
              text: `${ESC}[36mGET${ESC}[0m /health 200 2ms`,
              at: now + 61_000,
            },
            { text: "Heartbeat ok (42 ms)", at: now + 62_000 },
          ],
        },
      }),
    400,
  );

// The database panel (?view=database&tab=...&state=default|stopped|
// restoring|viewer|maintain): a running Postgres. `viewer` and `maintain`
// open it as a workspace member with that role (a viewer gets no port).
const dbId = "0f1e2d3c4b5a69788796a5b4c3d2e1f0";
const dbRole = { viewer: "view", maintain: "maintain" }[appState];
const DATABASE_RPC = {
  info: () =>
    ok({
      id: dbRole ? `${dbId}-w1` : dbId,
      name: "main-pg",
      type: "postgres",
      ram: 1024,
      port: dbRole === "view" ? undefined : 7091,
      cluster: "example-cluster",
      createdAt: "2026-04-18T09:12:00Z",
      host: `square-cloud-db-${dbId}.squareweb.app`,
      user: "squarecloud",
      url: `postgresql://squarecloud:<password>@square-cloud-db-${dbId}.squareweb.app:7091`,
      week: "on",
      ramMin: 1024,
      ramMax: dbRole ? null : 3891,
      shared: dbRole && { workspace: "Acme team", role: dbRole },
    }),
  status: () =>
    ok({
      running: appState !== "stopped",
      restoring: appState === "restoring",
      cpu: 0.3,
      ram: 180,
      storage: 412 * MB,
      network: [2048, 5120],
      uptime: appState === "stopped" ? null : now - 26 * 3600_000,
    }),
  metrics: APP_RPC.metrics,
  snapshots: APP_RPC.snapshots,
  "snapshots.restoreState": APP_RPC["snapshots.restoreState"],
  "snapshots.create": APP_RPC["snapshots.create"],
  "snapshots.restore": APP_RPC["snapshots.restore"],
  certificate: () =>
    ok({ folder: "/home/dev/my-bot/certs", files: [".pem", ".crt", ".key"] }),
  "certificate.open": () => ok(undefined),
  copy: () => ok(undefined),
  reset: () => ok(undefined),
  action: () => ok(undefined),
  // The preview's made-up password; the host keeps the real one to itself.
  secret: ({ mode, what }) =>
    ok(
      mode !== "reveal"
        ? null
        : what === "url"
          ? `postgresql://squarecloud:Vq7mR2xK9pLt4sWz@square-cloud-db-${dbId}.squareweb.app:7091`
          : "Vq7mR2xK9pLt4sWz",
    ),
};

// The workspace panel (?view=workspace&tab=...&state=owner|member).
const wsOwner = appState !== "member";
const WORKSPACE = {
  id: wsId,
  name: "Acme team",
  createdAt: "2026-02-10T12:00:00Z",
  icon: { name: "rocket", color: "teal" },
  owner: wsOwner,
  you: wsOwner ? "u1" : "u3",
  members: [
    {
      id: "u1",
      name: "Alex Rivera",
      group: "owner",
      joinedAt: "2026-02-10T12:00:00Z",
    },
    {
      id: "u2",
      name: "Sam Okafor",
      group: "admin",
      joinedAt: "2026-02-14T16:40:00Z",
      alerts: wsOwner ? true : undefined,
    },
    {
      id: "u3",
      name: "Mia Chen",
      group: "maintain",
      joinedAt: "2026-05-03T08:15:00Z",
      expiresAt: "2027-03-31T23:59:59Z",
      alerts: true,
    },
    {
      id: "u4",
      name: "Jordan Lee",
      group: "view",
      joinedAt: "2026-09-21T19:02:00Z",
      alerts: wsOwner ? false : undefined,
    },
    {
      id: "u5",
      name: null,
      group: "manager",
      joinedAt: "2026-03-01T10:00:00Z",
      alerts: wsOwner ? false : undefined,
    },
  ],
  apps: [
    { id: "a1", name: "my-bot", lang: "javascript", ram: 512, mine: wsOwner },
    { id: "a2", name: "api-gateway", lang: "go", ram: 256, mine: wsOwner },
    { id: "a13", name: "landing", lang: "static", ram: 256, mine: false },
  ],
  yours: [
    { id: "a3", name: "billing", lang: "java" },
    { id: "a5", name: "dashboard", lang: "typescript" },
  ],
  databases: [
    {
      id: dbId,
      name: "main-pg",
      type: "postgres",
      ram: 1024,
      running: true,
      mine: wsOwner,
    },
    {
      id: "d1",
      name: "cache",
      type: "redis",
      ram: 512,
      running: true,
      mine: wsOwner,
    },
  ],
  yourDatabases: [{ id: "d2", name: "events", type: "mongo" }],
};
const WORKSPACE_RPC = {
  info: () =>
    params.get("state") === "locked"
      ? fail(
          403,
          "TWO_FACTOR_REQUIRED",
          window.__PREVIEW_L10N?.["apiError.TWO_FACTOR_REQUIRED"] ?? "",
        )
      : ok(WORKSPACE),
  invite: () => ok("SQ-7K2M-9QXA"),
  copy: () => ok(undefined),
};

// The Blob panel (?view=blob&state=default|uploading|noplan|scope|overage|
// full). Without a plan every call is refused, `stats` first.
const blobUrl = (name) => `https://public-blob.squarecloud.dev/u1/${name}`;
const object = (name, size, minutesAgo, extra) => ({
  id: `u1/${name}`,
  name: name.slice(name.lastIndexOf("/") + 1),
  size,
  createdAt: new Date(now - minutesAgo * 60_000).toISOString(),
  private: false,
  url: blobUrl(name),
  ...extra,
});
const BLOB_TREE = {
  "": {
    folders: ["avatars/", "exports/", "docs/"],
    objects: [
      object("logo.svg", 18_204, 35),
      object("hero.webp", 412_880, 220),
      object("invoice-2026-10.pdf", 96_512, 1_440, {
        private: true,
        url: null,
      }),
      object("export.csv", 2_481_920, 4_320, {
        expiresAt: new Date(now + 6 * 86_400_000).toISOString(),
      }),
    ],
  },
  "docs/": {
    folders: ["docs/2026/"],
    objects: [object("docs/handbook.pdf", 1_204_224, 9_000)],
  },
};
const BLOB_RPC = {
  stats: () =>
    appState === "scope"
      ? fail(403, "MISSING_SCOPE", "")
      : appState === "noplan"
        ? fail(401, "PERMISSION_DENIED", "")
        : ok({
            storage:
              appState === "full"
                ? 1_000_000_000
                : appState === "overage"
                  ? 3_200_000_000
                  : 640_000_000,
            objects: 1_204,
            // A plan includes 1 GB (decimal); with overage on, the limit
            // is past it.
            ceiling: appState === "overage" ? 6_000_000_000 : 1_000_000_000,
            overage: appState === "overage",
            // The daily limit is a multiple of what is stored (5x here);
            // it resets at the next 00:00 UTC.
            downloads: {
              bytes: 1_100_000_000,
              count: 212,
              limitBytes: 3_200_000_000,
              limitCount: 150_000,
              resetsAt: new Date(now + 9 * 3_600_000).toISOString(),
            },
          }),
  list: ({ prefix }) =>
    ok(
      (appState !== "empty" && BLOB_TREE[prefix]) || {
        folders: [],
        objects: [],
      },
    ),
  info: ({ id }) => {
    const found = Object.values(BLOB_TREE)
      .flatMap((page) => page.objects)
      .find((o) => o.id === id);
    return found
      ? ok({
          ...found,
          contentType: "image/svg+xml",
          expiresAt: found.expiresAt ?? null,
          originalName: "Acme logo (final).svg",
        })
      : fail(404, "OBJECT_NOT_FOUND", "Object not found.");
  },
  copy: () => ok(undefined),
  "link.temporary": ({ expires }) =>
    ok(new Date(now + expires * 1000).toISOString()),
};
if (params.get("view") === "blob" && appState === "uploading")
  // A finished file, a large one going up in parts, and one waiting.
  setTimeout(() => {
    for (const data of [
      {
        key: "1",
        name: "release-notes.md",
        sent: 8_204,
        total: 8_204,
        state: "done",
      },
      {
        key: "2",
        name: "export-2026-11-15.tar.gz",
        sent: 141 * MB,
        total: 312 * MB,
        state: "sending",
      },
      {
        key: "3",
        name: "screenshot.png",
        sent: 0,
        total: 640_118,
        state: "queued",
      },
      {
        key: "4",
        name: "tiny.txt",
        sent: 0,
        total: 120,
        state: "error",
        message:
          window.__PREVIEW_L10N?.["apiError.FILE_TOO_SMALL"] ??
          "FILE_TOO_SMALL",
      },
    ])
      window.postMessage({ type: "event", view: "blob", name: "upload", data });
  }, 300);

const PANEL_RPC = {
  app: APP_RPC,
  database: DATABASE_RPC,
  workspace: WORKSPACE_RPC,
  blob: BLOB_RPC,
  // The host answers `watch` with a state message; here it boots with one.
  account: { watch: () => ({}) },
};
const panelBoot = (view, id, tab) => ({
  view,
  l10n: window.__PREVIEW_L10N ?? {},
  initial: { id, tab },
  brand: "../../resources/brand",
});

// No strings in a file:// page: the screenshot script injects package.nls.json
// as window.__PREVIEW_L10N; opened by hand, the sidebar shows its keys.
const view = params.get("view");
const boot =
  view === "app"
    ? appBoot
    : view === "database"
      ? panelBoot(view, dbId, params.get("tab") ?? "overview")
      : view === "workspace"
        ? panelBoot(view, wsId, params.get("tab") ?? "members")
        : view === "blob"
          ? panelBoot(view, "account")
          : view === "account"
            ? {
                ...panelBoot(view, "account"),
                initial: {
                  id: "account",
                  overview: {
                    ...empty,
                    ...SIDEBAR[params.get("state") ?? "signed-in"],
                  },
                },
              }
            : sidebar
              ? {
                  view: "sidebar",
                  l10n: window.__PREVIEW_L10N ?? {},
                  initial: {
                    ...empty,
                    ...SIDEBAR[params.get("state") ?? "signed-in"],
                  },
                  brand: "../../resources/brand",
                }
              : gallery;
document.getElementById("sq-boot").textContent = JSON.stringify(boot);
const bundle = document.createElement("script");
bundle.src = `../../dist/${sidebar ? "sidebar" : "webview"}.js`;
document.body.append(bundle);
