"use client";

import { Select, SelectItem } from "@/components/base/select/select";
import { LANGUAGES, useI18n, type Language } from "@/i18n";
import { cx } from "@/utils/cx";

export function LanguageSwitcher({ className }: { className?: string }) {
  const { lang, setLang, t } = useI18n();
  return (
    <Select
      aria-label={t("common.language")}
      selectedKey={lang}
      onSelectionChange={(key) => {
        if (key) setLang(String(key) as Language);
      }}
      size="sm"
      className={cx("w-[124px]", className)}
    >
      {LANGUAGES.map((item) => (
        <SelectItem key={item.id} id={item.id} textValue={item.label}>
          {item.label}
        </SelectItem>
      ))}
    </Select>
  );
}
