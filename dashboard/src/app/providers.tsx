"use client";

import type { ReactNode } from "react";
import { DirectionProvider } from "@/components/foundations/direction/direction";
import { Toaster } from "@/components/base/toast/toast";
import { LanguageProvider, useI18n } from "@/i18n";

function LocaleBoundary({ children }: { children: ReactNode }) {
  const { locale, t } = useI18n();
  return (
    <DirectionProvider locale={locale}>
      {children}
      <Toaster position="bottom-end" aria-label={t("common.notifications")} closeLabel={t("common.close")} />
    </DirectionProvider>
  );
}

export function Providers({ children }: { children: ReactNode }) {
  return (
    <LanguageProvider>
      <LocaleBoundary>{children}</LocaleBoundary>
    </LanguageProvider>
  );
}
