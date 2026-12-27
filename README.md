<p align="center">
  <a href="https://marketplace.visualstudio.com/items?itemName=squarecloud.squarecloud"><img alt="Square Cloud for VS Code: your whole cloud in the editor" src="https://cdn.squarecloud.app/png/github/cover/vscode.png" width="100%"></a>
</p>

<h1 align="center">Square Cloud for VS Code</h1>

<p align="center">
  Deploy from VS Code to <a href="https://squarecloud.app/en">Square Cloud</a>, the all-in-one cloud hosting platform. Upload a Discord bot, a website or an API, follow its logs and metrics, edit its environment variables and files, and work with your databases and Blob storage without leaving the editor.
</p>

<p align="center">
  <a href="https://marketplace.visualstudio.com/items?itemName=squarecloud.squarecloud"><img alt="VS Marketplace" src="https://badgen.net/vs-marketplace/v/squarecloud.squarecloud?label=VS%20Marketplace&color=blue"></a>
  <a href="https://open-vsx.org/extension/squarecloud/squarecloud"><img alt="Open VSX" src="https://img.shields.io/open-vsx/v/squarecloud/squarecloud?label=Open%20VSX&color=purple"></a>
  <a href="https://github.com/squarecloudofc/vscode-extension/blob/main/LICENSE"><img alt="License" src="https://img.shields.io/badge/license-MIT-green"></a>
</p>

<p align="center">
  <b>Install:</b> search for <b>Square Cloud</b> in the Extensions view, or run <code>code --install-extension squarecloud.squarecloud</code><br>
  <a href="https://docs.squarecloud.app/en/vscode-extension/installation">Documentation</a> · <a href="https://squarecloud.app/en">Website</a> · <a href="https://squarecloud.app/dashboard/support">Support</a> · <a href="https://status.squarecloud.app/">Status</a>
</p>

<p align="center">
  <img alt="An application's panel in VS Code: its status with Restart, Stop and Open site in the header, the tabs, live CPU, RAM, network and storage, the application's details and its latest logs." src="resources/readme/overview.png" width="900">
</p>

**On this page:** [What it does](#what-it-does) · [Getting started](#getting-started) · [Sign-in and permissions](#sign-in-and-permissions) · [Deploy from VS Code](#deploy-from-vs-code-upload-and-commit) · [The sidebar](#the-sidebar) · [Account overview](#account-overview) · [Application panel](#application-panel-logs-metrics-variables-and-deploys) · [Remote files](#edit-your-applications-files) · [Databases, workspaces and Blob](#databases-workspaces-and-blob-storage) · [Agent mode](#agent-mode-square-cloud-tools-over-mcp) · [The squarecloud.app file](#intellisense-for-the-squarecloudapp-file) · [Commands](#commands) · [Security and privacy](#security-and-privacy) · [Troubleshooting](#troubleshooting) · [FAQ](#faq)

## What it does

<table>
<tr>
<td width="33%" valign="top"><picture><source media="(prefers-color-scheme: dark)" srcset="https://cdn.squarecloud.app/png/github/tile/cloud-dark.png"><img alt="A cloud that takes an upload" src="https://cdn.squarecloud.app/png/github/tile/cloud-light.png" width="100%"></picture><br><b>Upload and commit</b><br>Send the open folder without leaving the editor.</td>
<td width="33%" valign="top"><picture><source media="(prefers-color-scheme: dark)" srcset="https://cdn.squarecloud.app/png/github/tile/chart-dark.png"><img alt="A chart of usage" src="https://cdn.squarecloud.app/png/github/tile/chart-light.png" width="100%"></picture><br><b>Metrics and logs</b><br>CPU, memory, network and a live console.</td>
<td width="33%" valign="top"><picture><source media="(prefers-color-scheme: dark)" srcset="https://cdn.squarecloud.app/png/github/tile/editor-dark.png"><img alt="An editor with a file tree" src="https://cdn.squarecloud.app/png/github/tile/editor-light.png" width="100%"></picture><br><b>Remote files</b><br>Edit the application's files and save.</td>
</tr>
<tr>
<td width="33%" valign="top"><picture><source media="(prefers-color-scheme: dark)" srcset="https://cdn.squarecloud.app/png/github/tile/databases-dark.png"><img alt="A database cylinder" src="https://cdn.squarecloud.app/png/github/tile/databases-light.png" width="100%"></picture><br><b>Databases</b><br>Connection details and live usage.</td>
<td width="33%" valign="top"><picture><source media="(prefers-color-scheme: dark)" srcset="https://cdn.squarecloud.app/png/github/tile/blob-dark.png"><img alt="Stacks of stored files" src="https://cdn.squarecloud.app/png/github/tile/blob-light.png" width="100%"></picture><br><b>Blob Storage</b><br>Browse, upload and share.</td>
<td width="33%" valign="top"><picture><source media="(prefers-color-scheme: dark)" srcset="https://cdn.squarecloud.app/png/github/tile/mcp-dark.png"><img alt="A bot wired to four tools" src="https://cdn.squarecloud.app/png/github/tile/mcp-light.png" width="100%"></picture><br><b>Agent mode</b><br>Square Cloud tools for your AI agent.</td>
</tr>
</table>

It works with what you host on Square Cloud, from a Node.js or Python application to a PostgreSQL, MySQL, MongoDB or Redis database, and adds IntelliSense for the `squarecloud.app` config file and Square Cloud tools for agent mode through the MCP server.

## Getting started

<p align="center"><picture><source media="(prefers-color-scheme: dark)" srcset="https://cdn.squarecloud.app/png/github/band/extstart-dark.png"><img alt="Open the editor, connect the account and control the applications" src="https://cdn.squarecloud.app/png/github/band/extstart-light.png" width="100%"></picture></p>

1. Install the extension from the [Visual Studio Marketplace](https://marketplace.visualstudio.com/items?itemName=squarecloud.squarecloud) or [Open VSX](https://open-vsx.org/extension/squarecloud/squarecloud), and open the **Square Cloud** view in the activity bar.
2. Click **Connect account**. VS Code shows an 8-character code and opens the approval page in your browser: paste the code there and approve.
3. Your applications and databases show up in the sidebar. Click one to open its panel, or [upload a folder](#deploy-from-vs-code-upload-and-commit) to deploy a new application.

`Square Cloud: Get started` opens a six-step walkthrough on the Welcome page with a button for each step.

## Sign-in and permissions

<p align="center">
  <img alt="The Square Cloud sidebar before connecting: Connect account, Paste a key instead and the list of what VS Code can do. Beside it, the 8-character code to paste on the approval page while VS Code waits for approval." src="resources/readme/sign-in.png" width="656">
</p>

Connecting creates an authorization for VS Code only. It lasts 90 days, you can revoke it anytime in **My account › Security**, and VS Code never sees your password. It stays in VS Code's secret storage (your system keychain), and connecting or disconnecting in one window applies to all of them.

The authorization asks for these permissions:

| What VS Code can do | Scopes |
|---|---|
| See your account, applications and databases | `account:read`, `apps:read`, `databases:read`, `snapshots:read` |
| Start, stop, deploy and configure them when you ask | `apps:control`, `apps:write`, `apps:deploy`, `snapshots:write`, `databases:write`, `databases:credentials` |
| Read and edit app files, variables and Blob objects | `files:read`, `files:write`, `envs:read`, `envs:write`, `blob:read`, `blob:write` |
| Create workspaces and invite people to them | `workspaces:manage` |
| Let agent mode use Square Cloud tools for you | `mcp` |

**Connected with 5.x?** That authorization doesn't cover files, Blob or agent mode. The Files tab offers **Reconnect**, the sidebar offers it for agent mode, and Blob shows up once you reconnect. Everything else keeps working.

**Paste a key instead** accepts an API key created in the dashboard, for machines without a browser.

## Deploy from VS Code: upload and commit

<p align="center"><picture><source media="(prefers-color-scheme: dark)" srcset="https://cdn.squarecloud.app/png/github/band/upload-dark.png"><img alt="The zip goes up and the application is online" src="https://cdn.squarecloud.app/png/github/band/upload-light.png" width="100%"></picture></p>

**Upload** (`Square Cloud: Upload new application`, or the upload icon in the sidebar's toolbar) creates an application from a folder:

1. Pick one of your workspace folders, or **Browse...**. It needs a `squarecloud.app` or `squarecloud.config` file at its root, which tells Square Cloud how to run it.
2. Confirm, and the folder is zipped (up to 100 MB) without what the ignore rules leave out, then sent. You can cancel at any point.
3. The new application's panel opens.

**Commit** sends files or a folder to an application you already have, keeping its ID, address and settings, and can restart it afterwards. It's in the ⋯ menu of a sidebar row and of the panel's header, and in the command palette.

**Ignore rules.** `node_modules`, `.git`, `.github`, `.vscode` and the lockfiles `package-lock.json`, `pnpm-lock.yaml` and `yarn.lock` are left out by default. A [`squarecloud.ignore`](https://docs.squarecloud.app/en/getting-started/squarecloud-ignore) file at the folder's root adds rules with the `.gitignore` syntax, and a `!` rule brings a default back. `.gitignore` itself is not read: it often lists what the application needs, like `.env`. The Square Cloud CLI reads the same file the same way.

To deploy on every push instead, link a GitHub repository in the panel's **Deploys** tab.

## The sidebar

<p align="center">
  <img alt="The Square Cloud sidebar: the account with its plan and RAM, Needs you with an offline application and a plan about to end, the workspace picker, a filter, applications with their status and usage, databases, Blob storage and the platform status." src="resources/readme/sidebar.png" width="320">
</p>

- **Account:** your plan and the RAM in use.
- **Needs you:** a favorite application that's offline, or a plan that ends within 3 days, each with its next step. The activity bar's badge counts the same items.
- **Workspace picker:** your own applications, or a workspace's.
- **Applications and databases:** a status dot (green for Online, a red ring for Offline, amber while a start, stop or restart is on its way), CPU and RAM. Hover over a row to start, stop or restart it, click it to open its panel, and use ⋯ for the rest: logs, variables, commit, copy the ID, favorites, open in the dashboard, delete. Favorites stay at the top, a filter finds a row by name or ID, and a list longer than 20 has **Show all**.
- **Blob and status:** your storage use and object count, then the platform's status with any incident or maintenance.

The toolbar refreshes and uploads a new application, and its ⋯ menu creates a database or a workspace. The status bar shows your applications online, such as `8/12 online`, and how many need you.

## Account overview

<p align="center">
  <img alt="The account overview: Needs you, the plan's RAM, applications and databases online, Blob storage, and every application and database with its status, CPU and memory." src="resources/readme/account.png" width="900">
</p>

`Square Cloud: Open account overview`, the account's name in the sidebar or the status bar item opens the whole account in an editor tab. Start, restart or stop from a row, or click it to open its panel.

## Application panel: logs, metrics, variables and deploys

The header has the application's status and its next action: **Start** when it's stopped, **Restart** and **Stop** when it's running, and **Open site** for a website. On a narrow editor, the tabs that don't fit fold into **More**.

| Tab | What you can do |
|---|---|
| **Overview** | Live CPU, RAM, network and storage, the application's details and its latest logs. |
| **Logs** | The latest lines, then new ones as they arrive. Search, show errors only, pause, clear the view, reload or download, and jump back to the latest line after scrolling up. |
| **Metrics** | CPU, RAM, network, disk and storage charts for the last 24 hours, or 7 days on Pro and Enterprise from 512 MB. |
| **Variables** | Environment variables with hidden values: reveal, add, edit, delete, paste a whole `.env` or import one from a file. |
| **Files** | Browse, open, create, rename, upload and delete files. **Open as folder** adds the application to your workspace. |
| **Deploys** | Link a GitHub repository and branch so every push deploys, or set a deploy webhook. The deploy history. |
| **Snapshots** | Create, download as a `.zip` or restore a snapshot, and follow a restore step by step. |
| **Network** | The hosts the application connected to in the last 15 minutes. For websites, also traffic analytics with filters, a custom domain and its DNS records, access logs, errors, performance and cache purge. |
| **Settings** | Commit files or a folder, and delete the application (a recovery snapshot is taken first). |

<p align="center">
  <img alt="The Metrics tab: CPU, RAM, network, disk and storage charts over the last 24 hours." src="resources/readme/metrics.png" width="900">
</p>

<p align="center">
  <img alt="The Logs tab: a console with timestamps and colors, and a toolbar with search, errors only, pause, reload, clear and download." src="resources/readme/logs.png" width="900">
</p>

<p align="center">
  <img alt="The Network tab: requests, visits, bandwidth and countries, above the timeline and bandwidth charts." src="resources/readme/network.png" width="900">
</p>

A custom domain needs a Standard, Pro or Enterprise plan, and access logs and performance need Pro or Enterprise. The tab says so when yours doesn't include them.

## Edit your application's files

<p align="center">
  <img alt="The Files tab: the application's folders and files with their size and date, and buttons to upload, create a file or folder, and open as folder." src="resources/readme/files.png" width="900">
</p>

The Files tab and **Open as folder** use a file system of their own (`squarecloud://app/<application ID>/<path>`), so files open in regular editors with your theme, extensions and shortcuts, and **Save** writes them back to the application. A file can have up to 10 MB and a path up to 256 characters; send bigger files with a commit. Saving a file doesn't restart the application.

## Databases, workspaces and Blob storage

<p align="center">
  <img alt="A database panel: the connection URL with its copy button, live usage, the connection details, password reset and the TLS certificate." src="resources/readme/database.png" width="900">
</p>

- **Database panel:** the connection URL first, live usage, start and stop, the connection details, the TLS certificate (download or reset), a new password, metrics, snapshots, the name and memory, and delete. A database shared with you in a workspace shows what your role includes. `Square Cloud: Create database` asks for the name, the engine (MongoDB, MySQL, PostgreSQL or Redis), the memory and the version, and copies the connection URL once.
- **Workspace panel:** members with their role, an optional date their access ends and their email alerts, adding a member with their invite code, the shared applications and databases (share several at once), the workspace's name, icon and color, and leaving or deleting the workspace.
- **Blob panel:** browse by folder, upload as public or private with a picker or by dragging files in, copy a public link or a temporary one, delete, and see your storage use against your plan's limit and today's downloads against your daily limit.

<p align="center">
  <img alt="The Blob panel: storage use, the number of files, today's downloads against the daily limit, and folders and files with their visibility, size and date." src="resources/readme/blob.png" width="900">
</p>

<p align="center">
  <img alt="A workspace panel: the members with their role, access deadline and email alerts, and the form to add a member." src="resources/readme/workspace.png" width="900">
</p>

## Agent mode: Square Cloud tools over MCP

<p align="center"><picture><source media="(prefers-color-scheme: dark)" srcset="https://cdn.squarecloud.app/png/github/band/agent-dark.png"><img alt="You ask in the chat and the agent uses the tools" src="https://cdn.squarecloud.app/png/github/band/agent-light.png" width="100%"></picture></p>

With an account connected, the extension adds the [Square Cloud MCP server](https://docs.squarecloud.app/en/mcp/overview) (`https://mcp.squarecloud.app/mcp`) to VS Code. In agent mode you can ask in chat for an application's status or logs, or to restart it, and VS Code asks before each change. There's nothing to configure: the server uses your connected account. After a 5.x connection or a pasted key, the sidebar offers to reconnect to allow it.

## IntelliSense for the squarecloud.app file

<p align="center"><picture><source media="(prefers-color-scheme: dark)" srcset="https://cdn.squarecloud.app/png/github/band/config-dark.png"><img alt="The configuration file sets how the application runs" src="https://cdn.squarecloud.app/png/github/band/config-light.png" width="100%"></picture></p>

- **Completion** for every key (Ctrl+Space) and for the values of `MAIN`, `MEMORY`, `VERSION`, `AUTORESTART` and `RUNTIME`.
- **Validation** as you type, with the rules of an upload: required keys, lengths, a `MAIN` file that doesn't exist, a `MEMORY` below the minimum or above what your plan has available, and invalid `VERSION`, `RUNTIME`, `SUBDOMAIN` or `AUTORESTART` values, with quick fixes for the ones that have a fixed set of values.
- **Hover** over a key to see what it does, whether this file needs it, and a link to the [reference](https://docs.squarecloud.app/en/getting-started/config-file).
- Syntax highlighting for `squarecloud.app` and `squarecloud.config`, and file icons for those and `squarecloud.ignore`.

## Commands

Every command is under **Square Cloud:** in the command palette. The ones that end in `...` ask which application, database or workspace to use.

| Command | What it does |
|---|---|
| Connect account / Disconnect account | Sign in or out. |
| Get started | Opens the walkthrough. |
| Upload new application | Creates an application from a folder. |
| Open account overview | The whole account in an editor tab. |
| Refresh | Reloads the account now. |
| Start, Stop, Restart application... | Lifecycle. |
| Open application logs... / Follow application logs live... / Open application metrics... | Open the panel on that tab. |
| Commit files to application... | Sends files or a folder. |
| Download application snapshot... / Restore application snapshot... | Saves a new snapshot as a `.zip`, or opens the Snapshots tab. |
| Edit application environment variables... | Opens the panel on the Variables tab. |
| Link application to a GitHub repository... / Unlink application from its GitHub repository... | GitHub deploys. |
| Open website access logs... / errors... / performance... / Clear website cache... | The Network tab of a website. |
| Copy application ID... / Open application in the dashboard... / Delete application... | |
| Create database / Start database... / Stop database... / Delete database... | |
| Open database metrics... / Download database TLS certificate... | |
| Create workspace / Open workspace... / Copy my invite code | |
| Open Blob storage | The Blob panel. |
| Show service status | The platform's status. |

## Settings

| Setting | Default | Description |
|---|---|---|
| `squarecloud.favApps` | `[]` | IDs of your favorite applications, pinned to the top of the sidebar. **Add to favorites** in an application's ⋯ menu edits it for you. |

## Requirements

- VS Code 1.125 or newer.
- A Square Cloud account. Hosting needs an active [plan](https://squarecloud.app/pricing), and so do Blob and the agent mode tools. Some features depend on the plan, such as 7 days of metrics, custom domains, access logs and performance; the panel says so when yours doesn't include one.

## Languages

English, Português (Brasil), Español, Deutsch, Français, Italiano, 日本語 and 简体中文. VS Code picks one from its display language, and links to the docs open in the same language.

## Security and privacy

<p align="center"><picture><source media="(prefers-color-scheme: dark)" srcset="https://cdn.squarecloud.app/png/github/band/security-dark.png"><img alt="The key stays protected" src="https://cdn.squarecloud.app/png/github/band/security-light.png" width="100%"></picture></p>

- The sign-in code is shown in VS Code and typed on the approval page; it never travels in a URL. Never enter a code someone else sent you.
- A password reset in the database panel stays in memory until you reveal or copy it, and is gone once you close the panel. A downloaded certificate's private key is saved readable only by you.
- The extension talks only to Square Cloud, through the official [`@squarecloud/api`](https://github.com/squarecloudofc/sdk-api-js) and [`@squarecloud/blob`](https://github.com/squarecloudofc/sdk-blob-js) SDKs, plus a local loopback address during sign-in. No telemetry.

## Troubleshooting

- **The sidebar asks to connect again.** The authorization expired or was revoked. Run `Square Cloud: Connect account`.
- **A tab says "Reconnect to use this".** Your authorization is older than that feature. Reconnect from the tab or the sidebar.
- **Upload says the config file is missing.** Add `squarecloud.app` at the root of the folder you upload.
- **Upload says the zip is too large.** Add build output, caches and dependencies to `squarecloud.ignore`.
- **Logs say your account has 5 live streams open.** That's the most an account has at a time. Close another panel that is following logs.
- **Anything else.** `View → Output → Square Cloud` has the extension's log; include it when you [report a bug](https://github.com/squarecloudofc/vscode-extension/issues).

## FAQ

**How do I deploy a Discord bot from VS Code?** Open the bot's folder and add a `squarecloud.app` file at its root:

```ini
MAIN=index.js
MEMORY=256
VERSION=recommended
DISPLAY_NAME=My bot
```

Then run `Square Cloud: Upload new application`. The same steps deploy a website or an API: add `SUBDOMAIN` and give it at least 512 MB. The [config file reference](https://docs.squarecloud.app/en/getting-started/config-file) has every key.

**Which languages can I host?** The config file accepts these runtimes: Node.js, TypeScript, Python, Go, Java, Rust, PHP, Ruby, Elixir, .NET and static HTML. `MAIN`'s extension picks one, or `RUNTIME` sets it.

**Does it work in other editors built on VS Code?** The extension is also published on [Open VSX](https://open-vsx.org/extension/squarecloud/squarecloud). It needs an editor based on VS Code 1.125 or newer, and agent mode needs one that supports MCP servers from extensions.

## Related tools

- [Documentation](https://docs.squarecloud.app/en/vscode-extension/installation): the extension on the Square Cloud docs.
- [Square Cloud CLI](https://github.com/squarecloudofc/cli): the same account, in the terminal.
- [GitHub Action](https://github.com/squarecloudofc/github-action): deploys on every push or release.
- SDKs for [JavaScript and TypeScript](https://github.com/squarecloudofc/sdk-api-js), [Python](https://github.com/squarecloudofc/sdk-api-py) and [Go](https://github.com/squarecloudofc/sdk-api-go): the Square Cloud API from your own code.

## Contributing

Issues and pull requests are welcome in the [GitHub repository](https://github.com/squarecloudofc/vscode-extension). See [`CONTRIBUTING.md`](./CONTRIBUTING.md) to build, test and preview the extension.

## License

MIT. See [`LICENSE`](./LICENSE).

<p align="center">
  <a href="https://squarecloud.app/en/signup"><img alt="Square Cloud: all-in-one cloud hosting. Applications, databases, storage, network and AI in one place" src="https://cdn.squarecloud.app/png/github/cover/footer-en.png" width="100%"></a>
</p>
