import { stat } from "node:fs/promises";
import { join } from "node:path";
import {
  env,
  type MessageItem,
  ProgressLocation,
  type QuickPickItem,
  QuickPickItemKind,
  Uri,
  window,
  workspace,
} from "vscode";

import { t } from "@/lib/l10n";
import { confirm } from "@/lib/utils/dialogs";
import { getLocale } from "@/lib/utils/locale";
import { loadIgnore, walkDir } from "@/lib/utils/walk-dir";
import { ZipWriter } from "@/lib/utils/zip";
import { Command } from "@/structures/command";

const CONFIG_FILENAMES = ["squarecloud.app", "squarecloud.config"];

/**
 * Uploads a new application to Square Cloud. Unlike `commitEntry`, which
 * patches an existing application, this calls `apps.create()` with a
 * freshly built zip of the chosen folder.
 *
 * Validation runs entirely client-side so we don't waste an upload round-trip
 * on a missing `squarecloud.app` / `squarecloud.config`.
 */
export const uploadApplication = new Command(
  "uploadApplication",
  async (extension) => {
    const api = await extension.api.getClient();
    // Reachable from the walkthrough before anyone has connected.
    if (!api) return extension.views.sidebar.signIn();

    const rootUri = await pickSourceFolder();
    if (!rootUri) return;
    const rootPath = rootUri.fsPath;

    // Validate the config file before doing anything expensive.
    const configPath = await findConfigFile(rootPath);
    if (!configPath) {
      type DocsItem = MessageItem & { id: "docs" };
      const docsItem: DocsItem = {
        title: t("upload.openDocs"),
        id: "docs",
      };
      const choice = await window.showErrorMessage<DocsItem>(
        t("upload.missingConfig"),
        docsItem,
      );
      if (choice?.id === "docs") {
        // The docs only answer under a locale prefix; the bare path is a 404.
        env.openExternal(
          Uri.parse(
            `https://docs.squarecloud.app/${getLocale()}/getting-started/config-file`,
          ),
        );
      }
      return;
    }

    const ig = loadIgnore(rootPath);

    const proceed = await confirm(t("upload.confirm", { PATH: rootPath }), {
      modal: true,
    });
    if (!proceed) return;

    const result = await window.withProgress(
      {
        location: ProgressLocation.Notification,
        title: t("upload.zipping"),
        cancellable: true,
      },
      async (progress, token) => {
        const zip = new ZipWriter();

        let fileCount = 0;
        for await (const entry of walkDir(rootPath, ig)) {
          // Cancel is the user's choice, not a failure: no error toast (a
          // thrown CancellationError surfaced as "Canceled").
          if (token.isCancellationRequested) return undefined;
          await zip.file(entry.relPath, entry.content);
          // Over 100 MB the API refuses it: stop before zipping the rest.
          if (!zip.fits) throw new Error(t("upload.tooLarge"));
          fileCount++;
          if (fileCount % 25 === 0) {
            // Steps of 25, so never singular in any language.
            progress.report({
              message: t("upload.fileCount", { COUNT: String(fileCount) }),
            });
          }
        }

        if (fileCount === 0) throw new Error(t("upload.emptyFolder"));

        const buffer = zip.end();

        progress.report({ message: t("upload.uploading") });
        if (token.isCancellationRequested) return undefined;
        // The SDK gives uploads no timeout; Cancel is how one ends early.
        const upload = new AbortController();
        token.onCancellationRequested(() => upload.abort());
        return api.apps
          .create(buffer, { signal: upload.signal })
          .catch((error) => {
            if (token.isCancellationRequested) return undefined;
            throw error;
          });
      },
    );
    if (!result) return;

    // The new app's panel is the confirmation: no toast after the progress.
    await extension.api.refresh();
    extension.panels.openResource("app", result.id);
  },
);

/**
 * Lets the user pick the folder to upload. Open workspace folders are offered
 * first (the common case — upload the project you're editing); "Browse..."
 * falls back to the OS folder dialog.
 */
async function pickSourceFolder(): Promise<Uri | undefined> {
  // Virtual/remote folders (vscode-vfs:// etc.) have no readable fsPath for
  // the node:fs walk — only offer real local folders.
  const folders = (workspace.workspaceFolders ?? []).filter(
    (folder) => folder.uri.scheme === "file",
  );

  if (folders.length > 0) {
    type FolderPick = QuickPickItem & { uri?: Uri };
    const items: FolderPick[] = folders.map((folder) => ({
      label: folder.name,
      description: folder.uri.fsPath,
      uri: folder.uri,
    }));
    items.push(
      { label: "", kind: QuickPickItemKind.Separator },
      { label: t("upload.browse") },
    );

    const picked = await window.showQuickPick(items, {
      title: t("upload.title"),
      placeHolder: t("upload.select"),
    });
    if (!picked) return undefined;
    if (picked.uri) return picked.uri;
    // fall through to the OS dialog
  }

  const dialog = await window.showOpenDialog({
    canSelectFolders: true,
    canSelectFiles: false,
    canSelectMany: false,
    openLabel: t("upload.select"),
    title: t("upload.title"),
  });
  return dialog?.[0];
}

/**
 * The config file the platform reads from the upload: squarecloud.app, or
 * squarecloud.config when the first is missing or empty (an empty one is
 * refused as MISSING_CONFIG). The CLI picks the same way.
 */
async function findConfigFile(rootPath: string): Promise<string | null> {
  for (const filename of CONFIG_FILENAMES) {
    const candidate = join(rootPath, filename);
    const exists = await stat(candidate)
      .then((s) => s.isFile() && s.size > 0)
      .catch(() => false);
    if (exists) return candidate;
  }
  return null;
}
