import { type Disposable, type ExtensionContext, env, workspace } from "vscode";

import { offerWalkthroughOnce } from "@/commands/get-started";
import { Config } from "@/lib/constants";
import { loadStrings } from "@/lib/l10n";
import { $extensionStore, selectAndSubscribe } from "@/lib/store";
import { PanelManager } from "@/panels/panel-manager";
import { AppFileSystem } from "@/providers/files";
import { SquareCloudMcp } from "@/providers/mcp";
import { Logger } from "@/structures/logger";
import { FILES_SCHEME } from "@/webview/lib/files";

import { APIManager } from "./api";
import { CommandsManager } from "./commands";
import { ConfigManager } from "./config";
import { ConfigFileManager } from "./config-file";
import { StatusBarManager } from "./status-bar";
import { ViewsManager } from "./views";

export class SquareCloudExtension implements Disposable {
  private readonly logger = new Logger("Extension");

  public readonly config: ConfigManager;
  public readonly configFile: ConfigFileManager;
  public readonly views: ViewsManager;
  public readonly commands: CommandsManager;
  public readonly api: APIManager;
  public readonly statusBar: StatusBarManager;
  public readonly panels: PanelManager;
  /** Square Cloud's tools in agent mode, for a key with the `mcp` scope. */
  public readonly mcp: SquareCloudMcp;
  /** Apps' files as `squarecloud://app/<appId>/<path>`. */
  public readonly files = new AppFileSystem(() => this.api.getClient());

  public readonly store = $extensionStore;

  private readonly disposables: Disposable[] = [];

  constructor(public readonly context: ExtensionContext) {
    this.logger.log("Initializing extension...");

    // Before any manager that calls t() while it is built.
    loadStrings(context.extensionPath, env.language);

    this.config = new ConfigManager(context.secrets);
    this.mcp = new SquareCloudMcp(this.config.apiKey);
    this.configFile = new ConfigFileManager(this);
    this.views = new ViewsManager(this);
    this.commands = new CommandsManager(this);
    this.api = new APIManager(this);
    this.statusBar = new StatusBarManager(this);
    this.panels = new PanelManager(this);

    this.disposables.push(
      this.api,
      this.commands,
      this.configFile,
      this.views,
      this.statusBar,
      this.panels,
      this.mcp,
      workspace.registerFileSystemProvider(FILES_SCHEME, this.files, {
        isCaseSensitive: true,
      }),
    );

    this.initializeStores();

    // Connecting or disconnecting in one window applies to all of them.
    this.disposables.push(
      this.config.apiKey.onDidChangeElsewhere(() =>
        this.api
          .restartForNewKey()
          .catch((error) => this.logger.error("key change failed", error)),
      ),
    );

    // Sign-in or the account: the sidebar shows its skeleton until this has
    // read the stored key.
    this.views.sidebar
      .sync()
      .catch((error) => this.logger.error("sidebar not ready", error));
    void offerWalkthroughOnce(this);
  }

  private initializeStores() {
    const favoritedApps = this.config.root.get<string[]>(
      Config.FavoritedApps,
      [],
    );
    this.store.actions.setFavorited(favoritedApps);

    // Saved only when they change: not what was just read, which would
    // write an empty list into every user's settings.
    const loaded = this.store.value.favorited;
    this.disposables.push(
      selectAndSubscribe(
        (s) => s.favorited,
        (favorited) => {
          if (favorited === loaded) return;
          this.config.root
            .update(Config.FavoritedApps, Array.from(favorited), true)
            .then(undefined, (error) =>
              this.logger.error("favorites not saved", error),
            );
        },
      ),
    );

    this.logger.log("Stores initialized.");
  }

  dispose(): void {
    for (const d of this.disposables) d.dispose();
    Logger.dispose();
  }
}
