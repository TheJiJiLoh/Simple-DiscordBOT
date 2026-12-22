"use client";

import {
  RiDashboardLine,
  RiLineChartLine,
  RiRobot2Line,
  RiServerLine,
  RiTerminalBoxLine,
  RiShieldCheckLine,
  RiNotification3Line,
  RiCpuLine,
  RiMenuLine,
  RiLogoutBoxRLine,
  RiCloseLine,
} from "@remixicon/react";
import type { ComponentType } from "react";
import type { TranslationKey } from "@/i18n";

export type ViewKey =
  | "overview"
  | "analytics"
  | "bot"
  | "guilds"
  | "custom"
  | "moderation"
  | "reminders"
  | "system";

interface NavItem {
  key: ViewKey;
  labelKey: TranslationKey;
  icon: ComponentType<{ className?: string; "aria-hidden"?: boolean | "true" | "false" }>;
}

export interface NavGroup {
  titleKey: TranslationKey;
  items: NavItem[];
}

export const NAV_GROUPS: NavGroup[] = [
  {
    titleKey: "nav.monitor",
    items: [
      { key: "overview", labelKey: "nav.overview", icon: RiDashboardLine },
      { key: "analytics", labelKey: "nav.analytics", icon: RiLineChartLine },
    ],
  },
  {
    titleKey: "nav.manage",
    items: [
      { key: "bot", labelKey: "nav.bot", icon: RiRobot2Line },
      { key: "guilds", labelKey: "nav.guilds", icon: RiServerLine },
      { key: "custom", labelKey: "nav.customCommands", icon: RiTerminalBoxLine },
    ],
  },
  {
    titleKey: "nav.community",
    items: [
      { key: "moderation", labelKey: "nav.moderation", icon: RiShieldCheckLine },
      { key: "reminders", labelKey: "nav.reminders", icon: RiNotification3Line },
    ],
  },
  {
    titleKey: "nav.systemGroup",
    items: [{ key: "system", labelKey: "nav.system", icon: RiCpuLine }],
  },
];

export function isViewKey(value: string): value is ViewKey {
  return NAV_GROUPS.some((group) => group.items.some((item) => item.key === value));
}

export function viewLabelKey(view: ViewKey): TranslationKey {
  for (const group of NAV_GROUPS) {
    const match = group.items.find((item) => item.key === view);
    if (match) return match.labelKey;
  }
  return "nav.overview";
}

export const NAV_ICONS = {
  menu: RiMenuLine,
  close: RiCloseLine,
  logout: RiLogoutBoxRLine,
};
