import type { useI18n } from "@/i18n";
import type { TranslationKey } from "@/i18n";

const KNOWN_ACTIONS = ["clear", "warn", "rmwarn", "timeout", "untimeout", "kick", "ban", "unban"] as const;

export function actionLabelKey(code: string): TranslationKey {
  if ((KNOWN_ACTIONS as readonly string[]).includes(code)) {
    return `mod.filter.${code}` as TranslationKey;
  }
  return "mod.filter.other";
}

export function errorLabel(error: unknown, t: ReturnType<typeof useI18n>["t"], fallbackKey: TranslationKey): string {
  const code = (error as { code?: string } | null)?.code;
  const map: Record<string, TranslationKey> = {
    invalid_name: "custom.errorInvalidName",
    empty_response: "custom.errorEmpty",
    response_too_long: "custom.errorTooLong",
    network_error: "common.errorNetwork",
    unauthorized: "common.errorUnauthorized",
  };
  if (code && map[code]) return t(map[code]);
  return t(fallbackKey);
}
