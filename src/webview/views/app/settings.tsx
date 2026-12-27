import { useEffect, useState } from "preact/hooks";

import { Button, Card, Dialog, Toasts } from "../../components";
import { t } from "../../l10n";
import { call } from "../../rpc";
import { Canceled, Failure, TaskToast, useTask } from "../shared/rpc";

export function SettingsTab({ onDelete }: { onDelete(): void }) {
  const commit = useTask();
  const [restart, setRestart] = useState(true);
  const [kind, setKind] = useState<"file" | "folder">();

  const send = (picked: "file" | "folder") => {
    setKind(picked);
    void commit.run(async () => {
      if (!(await call<boolean>("commit", { kind: picked, restart })))
        throw new Canceled();
    });
  };

  return (
    <section class="stack settings">
      <Card title={t("app.settings.commit")}>
        <div class="stack stack--tight">
          <p class="muted">{t("app.settings.commitBody")}</p>
          <label class="check">
            <input
              checked={restart}
              onChange={(event) => setRestart(event.currentTarget.checked)}
              type="checkbox"
            />
            {t("app.settings.restart")}
          </label>
          <div class="row">
            <Button
              busy={commit.busy && kind === "file"}
              disabled={commit.busy}
              icon="file"
              onClick={() => send("file")}
              size="xs"
              variant="secondary"
            >
              {t("app.settings.files")}
            </Button>
            <Button
              busy={commit.busy && kind === "folder"}
              disabled={commit.busy}
              icon="folder"
              onClick={() => send("folder")}
              size="xs"
              variant="secondary"
            >
              {t("app.settings.folder")}
            </Button>
          </div>
        </div>
      </Card>

      <Card class="card--danger" title={t("app.settings.delete")}>
        <div class="stack stack--tight">
          <p class="muted">{t("app.settings.deleteBody")}</p>
          <div class="row">
            <Button icon="trash" onClick={onDelete} size="xs" variant="danger">
              {t("app.settings.deleteAction")}
            </Button>
          </div>
        </div>
      </Card>

      <Toasts>
        <TaskToast done={t("app.settings.committed")} task={commit} />
      </Toasts>
    </section>
  );
}

/**
 * The delete confirmation, for the header's menu and the Settings tab: the
 * app's name typed, then the host's recovery snapshot and delete. The panel
 * closes itself once the app is gone; `onPending` when the snapshot is still
 * being generated and nothing was deleted.
 */
export function DeleteDialog({
  name,
  open,
  onClose,
  onPending,
}: {
  name: string;
  open: boolean;
  onClose(): void;
  onPending(): void;
}) {
  const remove = useTask();
  // A failure from the last try doesn't greet the next one.
  useEffect(() => {
    if (open) remove.clear();
  }, [open, remove.clear]);

  return (
    <Dialog
      busy={remove.busy}
      cancelLabel={t("panel.cancel")}
      confirmLabel={t("app.settings.deleteAction")}
      confirmPrompt={t("app.settings.deletePrompt", { NAME: name })}
      confirmText={name}
      danger
      scene="lost-app"
      description={t("app.settings.deleteConfirm", { NAME: name })}
      onClose={onClose}
      onConfirm={() =>
        void remove.run(async () => {
          const result = await call<{ pending: boolean }>("delete");
          onClose();
          if (result.pending) onPending();
        })
      }
      open={open}
      title={t("app.settings.deleteTitle", { NAME: name })}
    >
      {remove.error ? <Failure error={remove.error} /> : null}
    </Dialog>
  );
}
