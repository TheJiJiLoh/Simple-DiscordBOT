"use client";

import { useMemo, useState } from "react";
import {
  RiDeleteBinLine,
  RiRefreshLine,
  RiShieldCheckLine,
  RiShieldStarLine,
  RiTimeLine,
} from "@remixicon/react";
import { Avatar } from "@/components/base/avatar/avatar";
import { Button } from "@/components/base/buttons/button";
import { Chip } from "@/components/base/badges/chip";
import { Select, SelectItem } from "@/components/base/select/select";
import { Tabs, TabList, Tab, TabPanel } from "@/components/base/tabs/tabs";
import { Table, TableBody, TableCell, TableColumn, TableHeader, TableRow } from "@/components/base/table/table";
import { toast } from "@/components/base/toast/toast";
import { useI18n } from "@/i18n";
import { apiFetch } from "@/lib/api";
import { useApi } from "@/lib/hooks";
import { actionColor, initials } from "@/lib/format";
import { actionLabelKey } from "@/lib/labels";
import type { ModerationData, WarningEntry, WarningGroup, WarningsData } from "@/lib/types";
import { cx } from "@/utils/cx";
import {
  Card,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  LoadingBlock,
  PageHeader,
} from "../ui";

const FILTER_CODES = ["clear", "warn", "rmwarn", "timeout", "untimeout", "kick", "ban", "unban"] as const;

export function ModerationView() {
  const { t, formatNumber, formatDate } = useI18n();
  const [tab, setTab] = useState<"log" | "warnings">("log");
  const [filter, setFilter] = useState<string>("all");
  const moderation = useApi<ModerationData>("/moderation?limit=200", { refreshInterval: 30_000 });
  const warnings = useApi<WarningsData>("/warnings", { refreshInterval: 30_000 });

  const [warningTarget, setWarningTarget] = useState<{ group: WarningGroup; entry: WarningEntry } | null>(null);
  const [groupTarget, setGroupTarget] = useState<WarningGroup | null>(null);
  const [pending, setPending] = useState(false);

  const actions = useMemo(() => {
    const list = moderation.data?.actions ?? [];
    if (filter === "all") return list;
    return list.filter((action) => action.code === filter);
  }, [moderation.data, filter]);

  const totalWarnings = warnings.data?.total ?? 0;

  const refreshAll = () => {
    moderation.refresh();
    warnings.refresh();
  };

  const removeWarning = async () => {
    if (!warningTarget || pending) return;
    setPending(true);
    const { group, entry } = warningTarget;
    try {
      await apiFetch(`/warnings/${encodeURIComponent(group.guildId)}/${encodeURIComponent(group.userId)}/${entry.id}`, {
        method: "DELETE",
      });
      toast.success(t("mod.warningRemoved"));
      setWarningTarget(null);
      warnings.refresh();
    } catch {
      toast.error(t("mod.actionError"));
    } finally {
      setPending(false);
    }
  };

  const clearGroup = async () => {
    if (!groupTarget || pending) return;
    setPending(true);
    try {
      await apiFetch(
        `/warnings/${encodeURIComponent(groupTarget.guildId)}/${encodeURIComponent(groupTarget.userId)}`,
        { method: "DELETE" },
      );
      toast.success(t("mod.cleared"));
      setGroupTarget(null);
      warnings.refresh();
    } catch {
      toast.error(t("mod.actionError"));
    } finally {
      setPending(false);
    }
  };

  return (
    <>
      <PageHeader
        title={t("mod.title")}
        subtitle={t("mod.subtitle")}
        actions={
          <Button variant="secondary" size="small" leadingIcon={RiRefreshLine} onClick={refreshAll}>
            {t("common.refresh")}
          </Button>
        }
      />

      <Tabs
        selectedKey={tab}
        onSelectionChange={(key) => setTab(key === "warnings" ? "warnings" : "log")}
        className="flex min-w-0 flex-col gap-4"
      >
        <TabList aria-label={t("mod.title")}>
          <Tab id="log">{t("mod.tab.log")}</Tab>
          <Tab id="warnings">{t("mod.tab.warnings", { count: formatNumber(totalWarnings) })}</Tab>
        </TabList>

        <TabPanel id="log" className="flex min-w-0 flex-col gap-4 outline-none">
          <Card className="flex min-w-0 flex-col gap-4 p-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-body-2-regular text-text-secondary">
                {t("mod.tab.log")}: <span className="text-text-primary tabular-nums">{formatNumber(actions.length)}</span>
                {moderation.data ? (
                  <span className="text-text-tertiary"> / {formatNumber(moderation.data.total)}</span>
                ) : null}
              </p>
              <Select
                aria-label={t("mod.filter.all")}
                selectedKey={filter}
                onSelectionChange={(key) => {
                  if (key) setFilter(String(key));
                }}
                size="sm"
                className="w-full sm:w-[200px]"
              >
                <SelectItem id="all" textValue={t("mod.filter.all")}>
                  {t("mod.filter.all")}
                </SelectItem>
                {FILTER_CODES.map((code) => (
                  <SelectItem key={code} id={code} textValue={t(actionLabelKey(code))}>
                    {t(actionLabelKey(code))}
                  </SelectItem>
                ))}
              </Select>
            </div>

            {moderation.loading && !moderation.data ? (
              <LoadingBlock rows={5} />
            ) : moderation.error && !moderation.data ? (
              <ErrorState error={moderation.error} onRetry={moderation.refresh} />
            ) : actions.length === 0 ? (
              <EmptyState icon={RiShieldCheckLine} title={t("mod.logEmpty")} className="py-10" />
            ) : (
              <div className="-mx-2 min-w-0">
                <Table aria-label={t("mod.tab.log")} size="sm">
                  <TableHeader>
                    <TableColumn isRowHeader>{t("mod.col.time")}</TableColumn>
                    <TableColumn>{t("mod.col.action")}</TableColumn>
                    <TableColumn>{t("mod.col.target")}</TableColumn>
                    <TableColumn>{t("mod.col.moderator")}</TableColumn>
                    <TableColumn>{t("mod.col.server")}</TableColumn>
                    <TableColumn>{t("mod.col.reason")}</TableColumn>
                    <TableColumn>{t("mod.col.details")}</TableColumn>
                  </TableHeader>
                  <TableBody>
                    {actions.map((action) => (
                      <TableRow key={action.id} id={action.id}>
                        <TableCell className="whitespace-nowrap text-body-2-regular text-text-tertiary">
                          {formatDate(action.createdAt, { dateStyle: "short", timeStyle: "short" })}
                        </TableCell>
                        <TableCell>
                          <Chip variant="caption" color={actionColor(action.code)}>
                            {t(actionLabelKey(action.code))}
                          </Chip>
                        </TableCell>
                        <TableCell>
                          <span className="text-body-2-medium text-text-primary" dir="ltr">
                            {action.target ?? t("common.unknown")}
                          </span>
                        </TableCell>
                        <TableCell>
                          <span className="text-body-2-regular text-text-secondary">
                            {action.moderatorTag ?? t("common.unknownUser")}
                          </span>
                        </TableCell>
                        <TableCell>
                          <span className="text-body-2-regular text-text-secondary">
                            {action.guildName ?? "—"}
                          </span>
                        </TableCell>
                        <TableCell>
                          <span
                            className="block max-w-[260px] truncate text-body-2-regular text-text-secondary"
                            title={action.reason ?? undefined}
                          >
                            {action.reason || "—"}
                          </span>
                        </TableCell>
                        <TableCell>
                          <span
                            className="block max-w-[200px] truncate text-body-2-regular text-text-tertiary"
                            title={action.extra ?? undefined}
                          >
                            {action.extra || "—"}
                          </span>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </Card>
        </TabPanel>

        <TabPanel id="warnings" className="flex min-w-0 flex-col gap-4 outline-none">
          {warnings.loading && !warnings.data ? (
            <Card className="p-5">
              <LoadingBlock rows={4} />
            </Card>
          ) : warnings.error && !warnings.data ? (
            <ErrorState error={warnings.error} onRetry={warnings.refresh} />
          ) : warnings.data && warnings.data.groups.length === 0 ? (
            <Card>
              <EmptyState icon={RiShieldStarLine} title={t("mod.warningsEmpty")} className="py-12" />
            </Card>
          ) : warnings.data ? (
            <div className="flex flex-col gap-4">
              {warnings.data.groups.map((group) => {
                const userName = group.user?.tag ?? t("common.unknownUser");
                const serverName = group.guildName ?? t("common.unknown");
                return (
                  <Card key={`${group.guildId}-${group.userId}`} className="flex min-w-0 flex-col gap-4 p-5">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-3">
                        <Avatar
                          size="lg"
                          color="blue"
                          src={group.user?.avatar ?? undefined}
                          alt={userName}
                          initials={initials(userName)}
                        />
                        <div className="flex min-w-0 flex-col gap-0.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="truncate text-body-semibold text-text-primary" dir="ltr">
                              {userName}
                            </span>
                            <Chip variant="caption" color="yellow">
                              {t("mod.warningCount", { count: group.entries.length })}
                            </Chip>
                          </div>
                          <span className="flex items-center gap-1.5 text-caption-1-regular text-text-tertiary">
                            <Avatar
                              size="xs"
                              color="neutral"
                              src={group.guildIcon ?? undefined}
                              initials={initials(serverName)}
                            />
                            {serverName}
                          </span>
                        </div>
                      </div>
                      <Button
                        variant="ghost"
                        size="small"
                        leadingIcon={RiDeleteBinLine}
                        className="text-text-error-primary hover:bg-background-tertiary-error"
                        onClick={() => setGroupTarget(group)}
                      >
                        {t("mod.clearAll")}
                      </Button>
                    </div>

                    <ul className="flex flex-col">
                      {group.entries.map((entry, index) => (
                        <li
                          key={entry.id}
                          className={cx(
                            "flex items-start gap-3 py-3",
                            index !== group.entries.length - 1 && "border-b border-separator-border",
                          )}
                        >
                          <span className="mt-0.5 inline-flex shrink-0 items-center rounded-md bg-background-secondary-default px-2 py-1 text-caption-1-medium text-text-secondary tabular-nums">
                            #{entry.id}
                          </span>
                          <div className="flex min-w-0 flex-1 flex-col gap-1">
                            <p className="text-body-2-medium text-text-primary">
                              {entry.reason || t("mod.warningNoReason")}
                            </p>
                            <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-caption-1-regular text-text-tertiary">
                              <span className="inline-flex items-center gap-1">
                                <RiTimeLine className="size-3.5" aria-hidden />
                                {formatDate(entry.createdAt, { dateStyle: "medium", timeStyle: "short" })}
                              </span>
                              <span>
                                {t("mod.warningBy", { name: entry.moderator?.tag ?? t("common.unknownUser") })}
                              </span>
                            </p>
                          </div>
                          <Button
                            variant="ghost"
                            size="small"
                            iconOnly
                            leadingIcon={RiDeleteBinLine}
                            aria-label={t("mod.removeWarning")}
                            className="shrink-0 text-text-error-primary hover:bg-background-tertiary-error"
                            onClick={() => setWarningTarget({ group, entry })}
                          />
                        </li>
                      ))}
                    </ul>
                  </Card>
                );
              })}
            </div>
          ) : null}
        </TabPanel>
      </Tabs>

      <ConfirmDialog
        isOpen={Boolean(warningTarget)}
        onOpenChange={(open) => {
          if (!open && !pending) setWarningTarget(null);
        }}
        title={t("mod.deleteWarningTitle")}
        description={
          warningTarget
            ? t("mod.deleteWarningBody", {
                id: warningTarget.entry.id,
                user: warningTarget.group.user?.tag ?? t("common.unknownUser"),
              })
            : undefined
        }
        confirmLabel={t("mod.removeWarning")}
        cancelLabel={t("common.cancel")}
        onConfirm={removeWarning}
        isPending={pending}
      />

      <ConfirmDialog
        isOpen={Boolean(groupTarget)}
        onOpenChange={(open) => {
          if (!open && !pending) setGroupTarget(null);
        }}
        title={t("mod.clearAllTitle")}
        description={
          groupTarget
            ? t("mod.clearAllBody", {
                count: groupTarget.entries.length,
                user: groupTarget.user?.tag ?? t("common.unknownUser"),
                server: groupTarget.guildName ?? t("common.unknown"),
              })
            : undefined
        }
        confirmLabel={t("mod.clearAll")}
        cancelLabel={t("common.cancel")}
        onConfirm={clearGroup}
        isPending={pending}
      />
    </>
  );
}
