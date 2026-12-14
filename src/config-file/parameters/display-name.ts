import type { ConfigFileParameter } from "@/types/config-file";
import { t } from "@/lib/l10n";

export const DISPLAY_NAME = {
  required: true,
  docs: () => t("configFile.hover.displayName"),
} satisfies ConfigFileParameter;
