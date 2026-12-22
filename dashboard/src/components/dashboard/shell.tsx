"use client";

import { useEffect, useState, type ReactNode } from "react";
import { RiCloseLine, RiLogoutBoxRLine, RiMenuLine, RiRobot2Fill } from "@remixicon/react";
import { Avatar } from "@/components/base/avatar/avatar";
import { Button } from "@/components/base/buttons/button";
import { StatusDot } from "@/components/base/badges/status-dot";
import { ThemeToggle } from "@/components/application/theme/theme-toggle";
import { useI18n } from "@/i18n";
import { useApi, useLiveBot } from "@/lib/hooks";
import { initials } from "@/lib/format";
import type { BotData } from "@/lib/types";
import { cx } from "@/utils/cx";
import { LanguageSwitcher } from "./language-switcher";
import { NAV_GROUPS, viewLabelKey, type ViewKey } from "./nav";
import { StatusPill } from "./ui";

export function AppShell({
  view,
  onNavigate,
  onLogout,
  children,
}: {
  view: ViewKey;
  onNavigate: (view: ViewKey) => void;
  onLogout: () => void;
  children: ReactNode;
}) {
  const { t } = useI18n();
  const [mobileOpen, setMobileOpen] = useState(false);
  const { data } = useApi<BotData>("/bot", { refreshInterval: 60_000 });
  const liveBot = useLiveBot();
  const bot = liveBot ?? data?.bot ?? null;
  const ready = Boolean(bot?.ready);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMobileOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileOpen]);

  return (
    <div className="flex min-h-dvh bg-background-full">
      {mobileOpen ? (
        <div
          aria-hidden
          className="fixed inset-0 z-40 bg-black/50 lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      ) : null}

      <aside
        aria-label={t("brand.name")}
        className={cx(
          "fixed inset-y-0 start-0 z-50 flex h-dvh w-[260px] shrink-0 flex-col gap-4 border-e border-separator-border bg-background-secondary-default p-4",
          "transition-transform duration-200 ease lg:sticky lg:top-0 lg:translate-x-0",
          mobileOpen ? "translate-x-0" : "-translate-x-full",
        )}
      >
        <div className="flex items-center justify-between gap-2 px-1 pt-1">
          <span className="flex min-w-0 items-center gap-2.5">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-accent-400 to-accent-600 text-text-white shadow-xs">
              <RiRobot2Fill className="size-5" aria-hidden />
            </span>
            <span className="flex min-w-0 flex-col">
              <span className="truncate text-body-semibold text-text-primary">{t("brand.name")}</span>
              <span className="truncate text-caption-1-regular text-text-tertiary">{t("brand.subtitle")}</span>
            </span>
          </span>
          <Button
            variant="ghost"
            size="small"
            iconOnly
            leadingIcon={RiCloseLine}
            aria-label={t("nav.closeMenu")}
            className="lg:hidden"
            onClick={() => setMobileOpen(false)}
          />
        </div>

        <nav className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto py-1">
          {NAV_GROUPS.map((group) => (
            <div key={group.titleKey} className="flex flex-col gap-1">
              <p className="px-3 pb-1 text-caption-1-semibold tracking-wide text-text-tertiary uppercase">
                {t(group.titleKey)}
              </p>
              {group.items.map((item) => {
                const active = item.key === view;
                const Icon = item.icon;
                return (
                  <button
                    key={item.key}
                    type="button"
                    aria-current={active ? "page" : undefined}
                    onClick={() => {
                      setMobileOpen(false);
                      onNavigate(item.key);
                    }}
                    className={cx(
                      "flex w-full cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2 text-start text-body-medium transition-colors duration-150",
                      "outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring",
                      active
                        ? "border-border-button-default bg-background-primary-default text-text-primary shadow-xs"
                        : "border-transparent text-text-secondary hover:bg-background-secondary-hover hover:text-text-primary",
                    )}
                  >
                    <Icon
                      className={cx(
                        "size-[18px] shrink-0",
                        active ? "text-foreground-icon-primary" : "text-foreground-icon-secondary",
                      )}
                      aria-hidden
                    />
                    <span className="truncate">{t(item.labelKey)}</span>
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="flex flex-col gap-2">
          <div className="rounded-2xl border border-border-button-default bg-background-primary-default p-3">
            <div className="flex items-center gap-2.5">
              <Avatar
                size="md"
                color="blue"
                src={bot?.user?.avatar ?? undefined}
                alt={bot?.user?.tag ?? undefined}
                initials={initials(bot?.user?.tag ?? "B")}
              />
              <div className="flex min-w-0 flex-1 flex-col">
                <p className="truncate text-body-2-semibold text-text-primary">
                  {bot?.user?.tag ?? t("common.loading")}
                </p>
                <p className="flex items-center gap-1.5 text-caption-1-regular text-text-secondary">
                  <StatusDot halo={false} color={ready ? "green" : "yellow"} />
                  {ready ? t("nav.connected") : t("nav.disconnected")}
                </p>
              </div>
            </div>
          </div>
          <Button
            variant="ghost"
            size="small"
            leadingIcon={RiLogoutBoxRLine}
            className="w-full justify-start"
            onClick={onLogout}
          >
            {t("nav.logout")}
          </Button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center gap-2 border-b border-separator-border bg-background-full/85 px-4 backdrop-blur sm:gap-3 lg:px-8">
          <Button
            variant="ghost"
            size="small"
            iconOnly
            leadingIcon={RiMenuLine}
            aria-label={t("nav.openMenu")}
            className="lg:hidden"
            onClick={() => setMobileOpen(true)}
          />
          <div className="flex min-w-0 flex-1 flex-col">
            <p className="truncate text-body-medium text-text-primary">{t(viewLabelKey(view))}</p>
            <p className="hidden text-caption-1-regular text-text-tertiary sm:block">
              {t("common.autoRefresh")}
            </p>
          </div>
          <div className="hidden md:block">
            <StatusPill online={ready} label={ready ? t("overview.botOnline") : t("overview.botOffline")} />
          </div>
          <LanguageSwitcher />
          <ThemeToggle appearance="segmented" size="small" />
          <Button
            variant="ghost"
            size="small"
            iconOnly
            leadingIcon={RiLogoutBoxRLine}
            aria-label={t("nav.logout")}
            onClick={onLogout}
          />
        </header>

        <main className="min-w-0 flex-1">
          <div className="mx-auto flex w-full max-w-[1440px] flex-col gap-6 px-4 py-6 lg:px-8 lg:py-8">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
