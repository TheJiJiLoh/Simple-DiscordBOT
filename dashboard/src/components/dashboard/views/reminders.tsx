"use client";

import { useState } from "react";
import {
  RiDeleteBinLine,
  RiNotification3Line,
  RiRefreshLine,
  RiTimeLine,
} from "@remixicon/react";
import { Button } from "@/components/base/buttons/button";
import { Chip } from "@/components/base/badges/chip";
import { Table, TableBody, TableCell, TableColumn, TableHeader, TableRow } from "@/components/base/table/table";
import { toast } from "@/components/base/toast/toast";
import { useI18n } from "@/i18n";
import { apiFetch } from "@/lib/api";
import { useApi, useNow } from "@/lib/hooks";
import { formatDuration } from "@/lib/format";
import type { ReminderEntry } from "@/lib/types";
import {
  Card,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  LoadingBlock,
  PageHeader,
} from "../ui";

export function RemindersView() {
  const { t, formatNumber, formatDate } = useI18n();
  const now = useNow(1000);
  const { data, error, loading, refreshing, refresh } = useApi<{ reminders: ReminderEntry[] }>("/reminders", {
    refreshInterval: 30_000,
  });
  const [target, setTarget] = useState<ReminderEntry | null>(null);
  const [pending, setPending] = useState(false);

  const cancelReminder = async () => {
    if (!target || pending) return;
    setPending(true);
    try {
      await apiFetch(`/reminders/${target.id}`, { method: "DELETE" });
      toast.success(t("rem.cancelled"));
      setTarget(null);
      refresh();
    } catch {
      toast.error(t("rem.errorGeneric"));
    } finally {
      setPending(false);
    }
  };

  return (
    <>
      <PageHeader
        title={t("rem.title")}
        subtitle={t("rem.subtitle")}
        actions={
          <Button variant="secondary" size="small" leadingIcon={RiRefreshLine} onClick={refresh} disabled={refreshing}>
            {t("common.refresh")}
          </Button>
        }
      />

      <div className="flex items-start gap-2 rounded-2xl border border-border-button-default bg-background-secondary-default px-4 py-3 text-body-2-regular text-text-secondary">
        <RiTimeLine className="mt-0.5 size-4 shrink-0 text-foreground-icon-secondary" aria-hidden />
        <span>{t("rem.note")}</span>
      </div>

      {loading && !data ? (
        <Card className="p-5">
          <LoadingBlock rows={4} />
        </Card>
      ) : error && !data ? (
        <ErrorState error={error} onRetry={refresh} />
      ) : data ? (
        <Card className="flex min-w-0 flex-col gap-4 p-5">
          <div className="flex items-center gap-2">
            <Chip variant="subtle" color="blue">
              {t("rem.pending", { count: formatNumber(data.reminders.length) })}
            </Chip>
          </div>
          {data.reminders.length === 0 ? (
            <EmptyState icon={RiNotification3Line} title={t("rem.empty")} className="py-12" />
          ) : (
            <div className="-mx-2 min-w-0">
              <Table aria-label={t("rem.title")} size="sm">
                <TableHeader>
                  <TableColumn isRowHeader>{t("rem.col.message")}</TableColumn>
                  <TableColumn>{t("rem.col.user")}</TableColumn>
                  <TableColumn>{t("rem.col.channel")}</TableColumn>
                  <TableColumn>{t("rem.col.server")}</TableColumn>
                  <TableColumn>{t("rem.col.due")}</TableColumn>
                  <TableColumn>{t("rem.col.actions")}</TableColumn>
                </TableHeader>
                <TableBody>
                  {data.reminders.map((reminder) => {
                    const diff = reminder.dueAt - now;
                    const overdue = diff <= 0;
                    return (
                      <TableRow key={reminder.id} id={reminder.id}>
                        <TableCell>
                          <span
                            className="block max-w-[340px] truncate text-body-2-medium text-text-primary"
                            title={reminder.message}
                          >
                            {reminder.message}
                          </span>
                        </TableCell>
                        <TableCell>
                          <span className="text-body-2-regular text-text-secondary">
                            {reminder.userName ?? t("rem.unknownUser")}
                          </span>
                        </TableCell>
                        <TableCell>
                          <span className="inline-flex items-center gap-1 text-body-2-regular text-text-secondary">
                            <span className="text-text-tertiary">#</span>
                            {reminder.channelName ?? t("common.unknown")}
                          </span>
                        </TableCell>
                        <TableCell>
                          <span className="text-body-2-regular text-text-secondary">
                            {reminder.guildId ? reminder.guildName ?? t("common.unknown") : t("rem.directMessage")}
                          </span>
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-col gap-1">
                            <span className="whitespace-nowrap text-body-2-medium text-text-primary">
                              {formatDate(reminder.dueAt, { dateStyle: "medium", timeStyle: "short" })}
                            </span>
                            <span>
                              <Chip variant="caption" color={overdue ? "rose" : "lime"}>
                                {overdue
                                  ? t("rem.overdue")
                                  : t("rem.dueIn", { time: formatDuration(diff) })}
                              </Chip>
                            </span>
                          </div>
                        </TableCell>
                        <TableCell>
                          <Button
                            variant="ghost"
                            size="small"
                            iconOnly
                            leadingIcon={RiDeleteBinLine}
                            aria-label={t("rem.cancel")}
                            className="text-text-error-primary hover:bg-background-tertiary-error"
                            onClick={() => setTarget(reminder)}
                          />
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </Card>
      ) : null}

      <ConfirmDialog
        isOpen={Boolean(target)}
        onOpenChange={(open) => {
          if (!open && !pending) setTarget(null);
        }}
        title={t("rem.cancelTitle")}
        description={
          target
            ? `${t("rem.cancelBody")} ${target.userName ?? t("rem.unknownUser")}: ${target.message}`
            : undefined
        }
        confirmLabel={t("rem.cancel")}
        cancelLabel={t("common.cancel")}
        onConfirm={cancelReminder}
        isPending={pending}
      />
    </>
  );
}
