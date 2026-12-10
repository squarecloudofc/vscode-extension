import { Command } from "@/structures/command";

/** The account overview panel: where the status bar item leads. */
export const openAccount = new Command("openAccount", async (extension) => {
  if (!(await extension.api.getClient()))
    return extension.views.sidebar.signIn();
  extension.panels.openResource("account", "account");
});
