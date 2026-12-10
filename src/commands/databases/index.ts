import type {
  DatabaseSummary,
  DatabaseType,
  SquareCloudAPI,
} from "@squarecloud/api";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import {
  commands,
  env,
  type InputBox,
  ProgressLocation,
  QuickInputButtons,
  type QuickPick,
  type QuickPickItem,
  Uri,
  window,
} from "vscode";

import type { SquareCloudExtension } from "@/managers/extension";
import { ExtensionID } from "@/lib/constants";
import { t } from "@/lib/l10n";
import { showMessageWithActions } from "@/lib/utils/dialogs";
import { getLocale } from "@/lib/utils/locale";
import { Command } from "@/structures/command";
import { engineName, memoryChoices } from "@/webview/lib/database";
import { formatBytes } from "@/webview/lib/format";

const DATABASE_TYPES: DatabaseType[] = ["mongo", "mysql", "redis", "postgres"];

/** Major version keys currently accepted by the API per engine. */
const DATABASE_VERSIONS: Record<DatabaseType, string[]> = {
  postgres: ["17"],
  mysql: ["9"],
  mongo: ["8"],
  redis: ["7"],
};

interface DatabaseTarget {
  database: DatabaseSummary;
}

/**
 * A database action gets its database from the ⋯ menu; from the palette or a
 * walkthrough link it gets nothing and asks. Like `ApplicationCommand`, it
 * opens sign-in when no account is connected.
 */
function databaseCommand(
  name: string,
  handler: (
    extension: SquareCloudExtension,
    item: DatabaseTarget,
    api: SquareCloudAPI,
  ) => unknown,
): Command {
  return new Command(name, async (extension, item?: DatabaseTarget) => {
    const api = await extension.api.getClient();
    if (!api) return extension.views.sidebar.signIn();
    const database = item?.database ?? (await pickDatabase(extension));
    if (database) await handler(extension, { database }, api);
  });
}

async function pickDatabase(
  extension: SquareCloudExtension,
): Promise<DatabaseSummary | undefined> {
  const { databases } = extension.store.value;
  if (!databases.size) {
    const choice = await showMessageWithActions(t("database.empty"), [
      { id: "create", title: t("command.createDatabase") },
    ]);
    if (choice === "create") {
      void commands.executeCommand(`${ExtensionID}.createDatabase`);
    }
    return undefined;
  }
  const picked = await window.showQuickPick(
    Array.from(databases.values(), (database) => ({
      label: database.name,
      // The store has no database status, only what the listing carries.
      description: `${database.type} · ${formatBytes(database.ram * 1024 ** 2, getLocale(), 1)}`,
      database,
    })),
    { placeHolder: t("database.pick") },
  );
  return picked?.database;
}

const BACK = Symbol("back");
/** A step's answer, Back, or `undefined` when the input was dismissed. */
type Answer<T> = T | typeof BACK | undefined;

const megabytes = (mb: number) => formatBytes(mb * 1024 ** 2, getLocale(), 1);

/**
 * Shows one step of "Create database" (VS Code writes "2/4" beside the
 * title) with Back from the second on, and settles once: with what `read`
 * makes of an accept (`undefined` keeps the input open), Back, or nothing.
 */
function ask<T>(
  input: QuickPick<QuickPickItem> | InputBox,
  step: number,
  read: () => T | undefined,
): Promise<Answer<T>> {
  input.title = t("database.createTitle");
  input.step = step;
  input.totalSteps = 4;
  input.buttons = step > 1 ? [QuickInputButtons.Back] : [];
  return new Promise((resolve) => {
    const settle = (answer: Answer<T>) => {
      resolve(answer);
      input.hide();
    };
    input.onDidAccept(() => {
      const value = read();
      if (value !== undefined) settle(value);
    });
    input.onDidTriggerButton(() => settle(BACK));
    input.onDidHide(() => {
      resolve(undefined);
      input.dispose();
    });
    input.show();
  });
}

/** A step that picks one of `choices`, with the earlier answer selected. */
function pickStep<T>(
  step: number,
  placeholder: string,
  choices: { label: string; value: T }[],
  current?: T,
): Promise<Answer<T>> {
  const input = window.createQuickPick<QuickPickItem & { value: T }>();
  input.placeholder = placeholder;
  input.items = choices;
  input.activeItems = choices.filter((choice) => choice.value === current);
  return ask(
    input as QuickPick<QuickPickItem>,
    step,
    () => input.selectedItems[0]?.value,
  );
}

/** A step that types a value; `problem` says why it can't be taken yet. */
function textStep(
  step: number,
  placeholder: string,
  current = "",
  problem: (text: string) => string | undefined = () => undefined,
): Promise<Answer<string>> {
  const input = window.createInputBox();
  input.placeholder = placeholder;
  input.value = current;
  input.onDidChangeValue((text) => {
    input.validationMessage = text ? problem(text) : undefined;
  });
  return ask(input, step, () => {
    const text = input.value.trim();
    input.validationMessage = problem(text);
    return text && !input.validationMessage ? text : undefined;
  });
}

interface DatabaseDraft {
  name?: string;
  type?: DatabaseType;
  memory?: number;
  version?: string;
}

/**
 * The four questions, in order. Each one writes its answer to the draft, so
 * Back finds the earlier answers where they were left.
 */
const CREATE_STEPS: ((
  draft: DatabaseDraft,
) => Promise<typeof BACK | boolean>)[] = [
  async (draft) => {
    const name = await textStep(
      1,
      t("database.namePrompt"),
      draft.name,
      (text) =>
        text.length >= 1 && text.length <= 32
          ? undefined
          : t("database.invalidName"),
    );
    if (name === BACK || name === undefined) return name ?? false;
    draft.name = name;
    return true;
  },
  async (draft) => {
    const type = await pickStep(
      2,
      t("database.typePrompt"),
      DATABASE_TYPES.map((value) => ({ label: engineName(value), value })),
      draft.type,
    );
    if (type === BACK || type === undefined) return type ?? false;
    draft.type = type;
    return true;
  },
  async (draft) => {
    // Only what the engine takes, so there is nothing to type wrong.
    // ponytail: sizes over what the plan has left are offered too; the API
    // refuses one with its own message. Filter by plan.memory.available if
    // that turns out to confuse.
    const memory = await pickStep(
      3,
      t("database.memoryPrompt"),
      memoryChoices(draft.type ?? "").map((value) => ({
        label: megabytes(value),
        value,
      })),
      draft.memory,
    );
    if (memory === BACK || memory === undefined) return memory ?? false;
    draft.memory = memory;
    return true;
  },
  async (draft) => {
    const versions = DATABASE_VERSIONS[draft.type ?? "postgres"];
    // "Other..." keeps the command usable when the platform rotates versions
    // faster than the extension ships updates to the hardcoded list. The
    // pencil sets it apart from the real versions above it.
    const other = "";
    for (;;) {
      const picked = await pickStep(
        4,
        t("database.versionPrompt"),
        [
          ...versions.map((value) => ({ label: value, value })),
          { label: `$(edit) ${t("database.customVersion")}`, value: other },
        ],
        draft.version,
      );
      if (picked === BACK || picked === undefined) return picked ?? false;
      // Back from the typed version returns to the list, still step 4.
      const version =
        picked === other
          ? await textStep(4, versions[0], draft.version)
          : picked;
      if (version === undefined) return false;
      if (version === BACK) continue;
      draft.version = version;
      return true;
    }
  },
];

export const createDatabase = new Command(
  "createDatabase",
  async (extension) => {
    const api = await extension.api.getClient();
    if (!api) return extension.views.sidebar.signIn();

    const draft: DatabaseDraft = {};
    for (let step = 0; step < CREATE_STEPS.length; ) {
      const answer = await CREATE_STEPS[step](draft);
      if (answer === false) return;
      step += answer === BACK ? -1 : 1;
    }
    const { name, type, memory, version } = draft;
    if (!name || !type || !memory || !version) return;

    // Progress in the status bar: the one notification is the toast after
    // it, which says the URL was copied and offers the password.
    const created = await window.withProgress(
      {
        location: ProgressLocation.Window,
        title: t("database.creating"),
      },
      async () => {
        const result = await api.databases.create({
          name,
          memory,
          type,
          version,
        });
        // connection_url embeds the password and is only returned at
        // creation — copy it immediately, it cannot be fetched again.
        await env.clipboard.writeText(result.connection_url);
        await extension.api.refresh();
        return result;
      },
    );

    const choice = await showMessageWithActions(t("database.createdWithUrl"), [
      { id: "copy-password", title: t("database.copyPassword") },
    ]);
    if (choice === "copy-password") {
      await env.clipboard.writeText(created.password);
      window.showInformationMessage(t("database.passwordCopied"));
    }
  },
);

export const startDatabase = databaseCommand(
  "startDatabase",
  async (extension, item, api) => {
    await runDatabaseAction(api, item, "start");
    extension.api.refresh();
  },
);

export const stopDatabase = databaseCommand(
  "stopDatabase",
  async (extension, item, api) => {
    await runDatabaseAction(api, item, "stop");
    extension.api.refresh();
  },
);

export const deleteDatabase = databaseCommand(
  "deleteDatabase",
  async (extension, item, api) => {
    const typed = await window.showInputBox({
      title: t("database.deleteConfirm", { NAME: item.database.name }),
      placeHolder: item.database.name,
    });
    if (typed !== item.database.name) return;

    await window.withProgress(
      {
        location: ProgressLocation.Notification,
        title: t("database.deleting"),
      },
      async () => {
        await api.databases.delete(item.database.id);
        await extension.api.refresh();
      },
    );
  },
);

export const databaseMetrics = databaseCommand(
  "databaseMetrics",
  (extension, { database }) =>
    extension.panels.openResource("database", database.id, "metrics"),
);

export const downloadDatabaseCertificate = databaseCommand(
  "downloadDatabaseCertificate",
  async (_extension, item, api) => {
    const dialog = await window.showOpenDialog({
      // Files default to selectable too, and macOS then lets one be picked.
      canSelectFiles: false,
      canSelectFolders: true,
      openLabel: t("database.certSave"),
      title: `${t("database.certDownload")} - ${item.database.name}`,
    });
    if (!dialog) return;

    const [{ fsPath }] = dialog;

    // Progress in the status bar: the one notification is the toast after
    // it, which names the files and opens their folder.
    const written = await window.withProgress(
      {
        location: ProgressLocation.Window,
        title: t("database.certDownloading"),
      },
      async () =>
        writeCertificate(
          fsPath,
          item.database.id,
          await api.databases.certificate(item.database.id),
        ),
    );

    const choice = await showMessageWithActions(
      t("database.certDownloaded", { FILES: written.join(", ") }),
      [{ id: "open-folder", title: t("database.openFolder") }],
    );
    if (choice === "open-folder") {
      env.openExternal(Uri.file(fsPath));
    }
  },
);

/**
 * Writes the database's TLS bundle (base64 PEM, as the API sends it) into
 * `fsPath` as `database-<id>.pem`, plus `.crt` and `.key` when it holds
 * them. The extensions written. The database panel saves it the same way.
 */
export async function writeCertificate(
  fsPath: string,
  id: string,
  encoded: string,
): Promise<string[]> {
  const pem = Buffer.from(encoded, "base64").toString("utf-8");

  const certificates =
    pem.match(
      /-----BEGIN CERTIFICATE-----[\s\S]*?-----END CERTIFICATE-----/g,
    ) ?? [];
  const privateKeys =
    pem.match(
      /-----BEGIN (?:[A-Z0-9 ]+ )?PRIVATE KEY-----[\s\S]*?-----END (?:[A-Z0-9 ]+ )?PRIVATE KEY-----/g,
    ) ?? [];

  const base = join(fsPath, `database-${id}`);
  const out: string[] = [];
  // The bundle and the .key hold the private key: owner-only, which
  // libpq also insists on. Applies to new files only: one written by an
  // older version keeps its mode.
  const secret = { encoding: "utf-8", mode: 0o600 } as const;

  // .pem mirrors the raw bundle exactly as Square Cloud returned it.
  await writeFile(`${base}.pem`, pem, secret);
  out.push(".pem");

  if (certificates.length > 0) {
    await writeFile(`${base}.crt`, `${certificates.join("\n")}\n`, "utf-8");
    out.push(".crt");
  }

  if (privateKeys.length > 0) {
    await writeFile(`${base}.key`, `${privateKeys.join("\n")}\n`, secret);
    out.push(".key");
  }
  return out;
}

async function runDatabaseAction(
  api: SquareCloudAPI,
  item: DatabaseTarget,
  action: "start" | "stop",
) {
  await window.withProgress(
    {
      location: ProgressLocation.Notification,
      // Spelled out: `${action}ing` made "stoping", a key that does not
      // exist, and literal keys are what check-strings can verify.
      title:
        action === "start" ? t("database.starting") : t("database.stopping"),
    },
    () => api.databases[action](item.database.id),
  );
}
