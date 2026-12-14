import type { ConfigFileParameter } from "@/types/config-file";
import { t } from "@/lib/l10n";
import { createDiagnostic } from "@/lib/utils/diagnostic";

export const SUBDOMAIN = {
  required: false,
  docs: () => t("configFile.hover.subdomain"),
  validation(_keys, value, line, diagnostics, document) {
    // Validate if exists some value on SUBDOMAIN
    if (!value) {
      diagnostics.push(
        createDiagnostic(
          document,
          line,
          t("configFile.error.missing.subdomain"),
        ),
      );
    }
  },
} satisfies ConfigFileParameter;
