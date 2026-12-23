"use client";

import { useMemo, useState } from "react";
import {
  RiBarChart2Line,
  RiCommandLine,
  RiDeleteBinLine,
  RiErrorWarningLine,
  RiRefreshLine,
  RiSaveLine,
  RiServerLine,
  RiTimeLine,
} from "@remixicon/react";
import { Avatar } from "@/components/base/avatar/avatar";
import { Button } from "@/components/base/buttons/button";
import { Chip } from "@/components/base/badges/chip";
import { Input } from "@/components/base/input/input";
import { Select, SelectItem } from "@/components/base/select/select";
import { SearchField } from "@/components/base/search-field/search-field";
import { StatusDot } from "@/components/base/badges/status-dot";
import { Table, TableBody, TableCell, TableColumn, TableHeader, TableRow } from "@/components/base/table/table";
import { toast } from "@/components/base/toast/toast";
import { useI18n } from "@/i18n";
import { ApiError, apiFetch } from "@/lib/api";
import { useApi, useLiveBot, useNow } from "@/lib/hooks";
import { formatBytes, formatDuration, initials } from "@/lib/format";
import type { BotData, BotSummary, Presence } from "@/lib/types";
import {
  Card,
  CardSkeleton,
  EmptyState,
  ErrorState,
  InlineError,
  PageHeader,
  SectionHeader,
} from "../ui";

const STATUSES: Presence["status"][] = ["online", "idle", "dnd", "invisible"];
const ACTIVITY_TYPES: Presence["activityType"][] = ["playing", "listening", "watching", "competing"];
const MAX_EXPIRY_MS = 365 * 24 * 60 * 60 * 1000;
const EXPIRY_PRESETS = [
  { key: "bot.preset.30m", ms: 30 * 60_000 },
  { key: "bot.preset.1h", ms: 60 * 60_000 },
  { key: "bot.preset.6h", ms: 6 * 60 * 60_000 },
  { key: "bot.preset.1d", ms: 24 * 60 * 60_000 },
  { key: "bot.preset.7d", ms: 7 * 24 * 60 * 60_000 },
] as const;

/** Format an epoch timestamp as a local datetime-local input value. */
function toDateTimeLocal(ms: number | null | undefined): string {
  if (!ms || !Number.isFinite(ms)) return "";
  const date = new Date(ms);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function fromDateTimeLocal(value: string): number | null {
  if (!value) return null;
  const ms = new Date(value).getTime();
  return Number.isFinite(ms) ? ms : null;
}

/** Epoch timestamp for "from now + duration". */
function expiresIn(durationMs: number): number {
  return Date.now() + durationMs;
}

function validateExpiry(expiresAt: number | null): "past" | "too_far" | null {
  if (expiresAt === null) return null;
  const current = Date.now();
  if (expiresAt <= current) return "past";
  if (expiresAt > current + MAX_EXPIRY_MS) return "too_far";
  return null;
}

export function BotView() {
  const { t, formatNumber, formatDate } = useI18n();
  const { data, error, loading, refresh, setData } = useApi<BotData>("/bot", { refreshInterval: 30_000 });
  const liveBot = useLiveBot();
  const now = useNow(1000);
  // Unsaved edits layered over the last server snapshot; cleared on save or reset.
  const [patch, setPatch] = useState<Partial<Presence>>({});
  const [dirty, setDirty] = useState(false);
  // Local override for the datetime input; null falls back to the server value.
  const [expiryDraft, setExpiryDraft] = useState<string | null>(null);
  const [savingPresence, setSavingPresence] = useState(false);
  const [clearingPresence, setClearingPresence] = useState(false);
  const [presenceError, setPresenceError] = useState<string | null>(null);
  const [reloading, setReloading] = useState(false);
  const [query, setQuery] = useState("");

  const updateDraft = (next: Partial<Presence>) => {
    setDirty(true);
    setPresenceError(null);
    setPatch((prev) => ({ ...prev, ...next }));
  };

  const applyExpiry = (ms: number | null) => {
    setExpiryDraft(toDateTimeLocal(ms));
    updateDraft({ expiresAt: ms });
  };

  const filteredCommands = useMemo(() => {
    if (!data) return [];
    const needle = query.trim().toLowerCase();
    if (!needle) return data.commands;
    return data.commands.filter((command) =>
      [command.name, command.description, command.category, command.type].some((value) =>
        value.toLowerCase().includes(needle),
      ),
    );
  }, [data, query]);

  const savePresence = async () => {
    if (!data || savingPresence) return;
    const expiresAt = presence.expiresAt ?? null;
    const expiryIssue = validateExpiry(expiresAt);
    if (expiryIssue === "past") {
      setPresenceError(t("bot.clearAtPast"));
      return;
    }
    if (expiryIssue === "too_far") {
      setPresenceError(t("bot.clearAtTooFar"));
      return;
    }
    setSavingPresence(true);
    setPresenceError(null);
    try {
      const result = await apiFetch<{ ok: true; presence: Presence; bot: BotSummary }>("/bot/presence", {
        method: "POST",
        body: { ...presence, expiresAt },
      });
      setDirty(false);
      setPatch({});
      setExpiryDraft(null);
      setData((prev) => (prev ? { ...prev, presence: result.presence, bot: result.bot } : prev));
      toast.success(t("bot.presenceSaved"));
    } catch (err) {
      setPresenceError(t("bot.presenceError"));
      if (err instanceof ApiError) {
        if (err.code === "bot_not_ready") setPresenceError(t("bot.presenceNotReady"));
        else if (err.code === "expires_at_in_past") setPresenceError(t("bot.clearAtPast"));
        else if (err.code === "expires_at_too_far") setPresenceError(t("bot.clearAtTooFar"));
      }
    } finally {
      setSavingPresence(false);
    }
  };

  const clearPresenceNow = async () => {
    if (clearingPresence) return;
    setClearingPresence(true);
    setPresenceError(null);
    try {
      const result = await apiFetch<{ ok: true; presence: Presence; bot: BotSummary }>("/bot/presence/clear", {
        method: "POST",
      });
      setDirty(false);
      setPatch({});
      setExpiryDraft(null);
      setData((prev) => (prev ? { ...prev, presence: result.presence, bot: result.bot } : prev));
      toast.success(t("bot.presenceCleared"));
    } catch (err) {
      setPresenceError(t("bot.presenceError"));
      if (err instanceof ApiError && err.code === "bot_not_ready") setPresenceError(t("bot.presenceNotReady"));
    } finally {
      setClearingPresence(false);
    }
  };

  const reloadCommands = async () => {
    if (reloading) return;
    setReloading(true);
    try {
      const result = await apiFetch<{ ok: true; count: number; commands: BotData["commands"] }>("/bot/reload-commands", {
        method: "POST",
      });
      setData((prev) => (prev ? { ...prev, commands: result.commands } : prev));
      toast.success(t("bot.reloaded", { count: result.count }));
      refresh();
    } catch {
      toast.error(t("bot.reloadError"));
    } finally {
      setReloading(false);
    }
  };

  if (loading && !data) {
    return (
      <>
        <PageHeader title={t("bot.title")} subtitle={t("bot.subtitle")} />
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          <CardSkeleton className="min-h-[240px]" />
          <CardSkeleton className="min-h-[240px]" />
        </div>
        <CardSkeleton className="min-h-[320px]" />
      </>
    );
  }

  if (error && !data) {
    return (
      <>
        <PageHeader title={t("bot.title")} subtitle={t("bot.subtitle")} />
        <ErrorState error={error} onRetry={refresh} />
      </>
    );
  }

  if (!data) return null;

  const { commands } = data;
  const bot = liveBot ?? data.bot;
  const presence: Presence = { ...data.presence, ...patch };
  const expiryText = expiryDraft ?? toDateTimeLocal(data.presence.expiresAt);

  const profileItems: { label: string; value: string }[] = [
    { label: t("bot.id"), value: bot.user?.id ?? "—" },
    { label: t("bot.created"), value: bot.createdAt ? formatDate(bot.createdAt, { dateStyle: "medium" }) : "—" },
    { label: t("bot.ping"), value: bot.ping !== null ? `${bot.ping} ms` : "—" },
    { label: t("bot.uptime"), value: formatDuration(bot.uptimeMs) },
    { label: t("bot.servers"), value: formatNumber(bot.guildCount) },
    { label: t("bot.members"), value: formatNumber(bot.memberCount) },
    { label: t("bot.channels"), value: formatNumber(bot.channelCount) },
    { label: t("bot.commands"), value: formatNumber(bot.commandCount) },
  ];

  return (
    <>
      <PageHeader
        title={t("bot.title")}
        subtitle={t("bot.subtitle")}
        actions={
          <Button variant="secondary" size="small" leadingIcon={RiRefreshLine} onClick={refresh}>
            {t("common.refresh")}
          </Button>
        }
      />

      {!bot.ready ? (
        <div className="flex items-start gap-2 rounded-2xl border border-border-button-default bg-status-yellow-background px-4 py-3 text-body-2-medium text-status-yellow-text">
          <RiErrorWarningLine className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span>{t("bot.notReady")}</span>
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-5">
        <Card className="flex min-w-0 flex-col gap-5 p-5 xl:col-span-2">
          <SectionHeader title={t("bot.profileTitle")} />
          <div className="flex items-center gap-3">
            <Avatar
              size="lg"
              color="blue"
              src={bot.user?.avatar ?? undefined}
              alt={bot.user?.tag ?? undefined}
              initials={initials(bot.user?.tag ?? "B")}
              className="size-14 text-title-2-semibold"
            />
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <p className="truncate text-title-3-semibold text-text-primary">{bot.user?.tag ?? t("common.unknown")}</p>
              <p className="flex items-center gap-1.5 text-body-2-regular text-text-secondary">
                <StatusDot halo={false} color={bot.ready ? "green" : "yellow"} />
                {bot.ready ? t("overview.botOnline") : t("overview.botOffline")}
                <span className="text-text-tertiary">·</span>
                <span>{t(`bot.status.${presence.status}`)}</span>
              </p>
            </div>
          </div>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
            {profileItems.map((item) => (
              <div key={item.label} className="flex min-w-0 flex-col gap-0.5">
                <dt className="text-caption-1-regular text-text-tertiary">{item.label}</dt>
                <dd className="truncate text-body-2-medium text-text-primary tabular-nums" title={item.value}>
                  {item.value}
                </dd>
              </div>
            ))}
          </dl>
          <div className="flex items-center gap-2 rounded-2xl bg-background-secondary-default px-3 py-2.5 text-body-2-regular text-text-secondary">
            <RiServerLine className="size-4 shrink-0 text-foreground-icon-secondary" aria-hidden />
            {t("system.rss")}: <span className="text-text-primary tabular-nums">{formatBytes(bot.system.memoryRss)}</span>
          </div>
        </Card>

        <Card className="flex min-w-0 flex-col gap-5 p-5 xl:col-span-3">
          <SectionHeader title={t("bot.presenceTitle")} subtitle={t("bot.presenceSubtitle")} />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Select
              label={t("bot.field.status")}
              selectedKey={presence.status}
              onSelectionChange={(key) => {
                if (key) updateDraft({ status: String(key) as Presence["status"] });
              }}
              className="w-full"
            >
              {STATUSES.map((status) => (
                <SelectItem key={status} id={status} textValue={t(`bot.status.${status}`)}>
                  <span className="flex items-center gap-2">
                    <StatusDot
                      halo={false}
                      color={status === "online" ? "green" : status === "idle" ? "yellow" : "indigo"}
                    />
                    {t(`bot.status.${status}`)}
                  </span>
                </SelectItem>
              ))}
            </Select>
            <div className="min-w-0 sm:col-span-2">
              <Input
                label={t("bot.field.customStatus")}
                placeholder={t("bot.customStatusPlaceholder")}
                value={presence.customStatus}
                maxLength={data.limits.customStatusMax}
                hint={t("bot.customStatusHint")}
                onChange={(value) => updateDraft({ customStatus: value })}
                isDisabled={!bot.ready}
              />
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <Select
                label={t("bot.field.activityType")}
                selectedKey={presence.activityType}
                onSelectionChange={(key) => {
                  if (key) updateDraft({ activityType: String(key) as Presence["activityType"] });
                }}
                className="w-full"
              >
                {ACTIVITY_TYPES.map((type) => (
                  <SelectItem key={type} id={type} textValue={t(`bot.activity.${type}`)}>
                    {t(`bot.activity.${type}`)}
                  </SelectItem>
                ))}
              </Select>
              <div className="min-w-0 sm:col-span-2">
                <Input
                  label={t("bot.field.activityText")}
                  placeholder={t("bot.activityPlaceholder")}
                  value={presence.activityText}
                  maxLength={data.limits.activityTextMax}
                  hint={t("bot.activityHint")}
                  onChange={(value) => updateDraft({ activityText: value })}
                  isDisabled={!bot.ready}
                />
              </div>
            </div>
            <p className="text-caption-1-regular text-text-tertiary">{t("bot.combinedHint")}</p>
          </div>

          <div className="flex flex-col gap-3">
            <Input
              label={t("bot.field.clearAt")}
              type="datetime-local"
              value={expiryText}
              hint={t("bot.clearAtHint")}
              onChange={(value) => {
                setExpiryDraft(value);
                updateDraft({ expiresAt: fromDateTimeLocal(value) });
              }}
              isDisabled={!bot.ready}
            />
            <div className="flex flex-wrap items-center gap-1.5">
              {EXPIRY_PRESETS.map((preset) => (
                <Button
                  key={preset.key}
                  variant="secondary"
                  size="small"
                  disabled={!bot.ready}
                  onClick={() => applyExpiry(expiresIn(preset.ms))}
                >
                  +{t(preset.key)}
                </Button>
              ))}
              <Button
                variant="secondary"
                size="small"
                disabled={!bot.ready || presence.expiresAt === null}
                onClick={() => applyExpiry(null)}
              >
                {t("bot.clearAtNever")}
              </Button>
            </div>
          </div>

          {presence.expiresAt ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border-button-default bg-background-secondary-default px-4 py-3">
              <div className="flex min-w-0 items-center gap-2.5">
                <RiTimeLine className="size-4 shrink-0 text-foreground-icon-secondary" aria-hidden />
                <div className="flex min-w-0 flex-col">
                  <span className="text-caption-1-regular text-text-tertiary">{t("bot.clearAtCurrent")}</span>
                  <span className="truncate text-body-2-medium text-text-primary tabular-nums">
                    {formatDate(presence.expiresAt)} ·{" "}
                    {presence.expiresAt > now
                      ? t("bot.clearIn", { time: formatDuration(presence.expiresAt - now) })
                      : t("bot.clearDue")}
                  </span>
                </div>
              </div>
              <Button
                variant="secondary"
                size="small"
                leadingIcon={RiDeleteBinLine}
                disabled={clearingPresence || !bot.ready}
                onClick={clearPresenceNow}
              >
                {clearingPresence ? t("bot.clearing") : t("bot.clearNow")}
              </Button>
            </div>
          ) : null}

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border-button-default bg-background-secondary-default px-4 py-3">
            <div className="flex min-w-0 items-center gap-2.5">
              <StatusDot color={presence.status === "online" ? "green" : presence.status === "idle" ? "yellow" : "indigo"} />
              <div className="flex min-w-0 flex-col">
                <span className="text-caption-1-regular text-text-tertiary">{t("bot.customStatusPreview")}</span>
                <span className="truncate text-body-medium text-text-primary">
                  {t(`bot.status.${presence.status}`)}
                  {" · "}
                  {presence.activityText
                    ? `${t(`bot.activity.${presence.activityType}`)} ${presence.activityText}`
                    : presence.customStatus || t("bot.noCustomStatus")}
                </span>
                {presence.activityText ? (
                  presence.customStatus ? (
                    <span className="truncate text-body-2-regular text-text-secondary">{presence.customStatus}</span>
                  ) : null
                ) : (
                  <span className="truncate text-body-2-regular text-text-secondary">{t("bot.noActivity")}</span>
                )}
              </div>
            </div>
            <Button
              size="small"
              leadingIcon={RiSaveLine}
              onClick={savePresence}
              disabled={!dirty || savingPresence || !bot.ready}
            >
              {savingPresence ? t("bot.presenceSaving") : t("bot.presenceSave")}
            </Button>
          </div>

          {presenceError ? <InlineError message={presenceError} /> : null}
        </Card>
      </div>

      <Card className="flex min-w-0 flex-col gap-5 p-5">
        <SectionHeader
          title={t("bot.commandsTitle")}
          subtitle={t("bot.commandsSubtitle")}
          action={
            <Button
              variant="secondary"
              size="small"
              leadingIcon={RiRefreshLine}
              onClick={reloadCommands}
              disabled={reloading}
            >
              {reloading ? t("bot.reloading") : t("bot.reload")}
            </Button>
          }
        />

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <Chip variant="subtle" color="blue">
              {t("analytics.type.slash")}: {formatNumber(commands.filter((command) => command.type === "slash").length)}
            </Chip>
            <Chip variant="subtle" color="purple">
              {t("analytics.type.custom")}: {formatNumber(commands.filter((command) => command.type === "custom").length)}
            </Chip>
          </div>
          <SearchField
            aria-label={t("bot.searchPlaceholder")}
            placeholder={t("bot.searchPlaceholder")}
            value={query}
            onChange={setQuery}
            size="small"
            className="w-full sm:w-64"
          />
        </div>

        {filteredCommands.length === 0 ? (
          <EmptyState icon={RiCommandLine} title={t("bot.commandsEmpty")} className="py-6" />
        ) : (
          <div className="-mx-2 min-w-0">
            <Table aria-label={t("bot.commandsTitle")} size="sm">
              <TableHeader>
                <TableColumn isRowHeader>{t("bot.col.command")}</TableColumn>
                <TableColumn>{t("bot.col.category")}</TableColumn>
                <TableColumn>{t("bot.col.type")}</TableColumn>
                <TableColumn>{t("bot.col.usage")}</TableColumn>
                <TableColumn>{t("bot.col.description")}</TableColumn>
              </TableHeader>
              <TableBody>
                {filteredCommands.map((command) => (
                  <TableRow key={`${command.type}-${command.name}`} id={`${command.type}-${command.name}`}>
                    <TableCell>
                      <span className="inline-flex items-center gap-1.5 text-body-2-medium text-text-primary" dir="ltr">
                        <span className="text-text-tertiary">{command.type === "custom" ? "!" : "/"}</span>
                        {command.name}
                      </span>
                    </TableCell>
                    <TableCell className="text-body-2-regular text-text-secondary">
                      {command.type === "custom" ? t("nav.customCommands") : command.category}
                    </TableCell>
                    <TableCell>
                      <Chip variant="caption" color={command.type === "custom" ? "purple" : "blue"}>
                        {command.type === "custom" ? t("analytics.type.custom") : t("analytics.type.slash")}
                      </Chip>
                    </TableCell>
                    <TableCell>
                      <span className="inline-flex items-center gap-1.5 tabular-nums">
                        <RiBarChart2Line className="size-3.5 text-foreground-icon-tertiary" aria-hidden />
                        {formatNumber(command.usage.count)}
                        {command.usage.errors > 0 ? (
                          <span className="text-caption-1-medium text-text-error-primary">({command.usage.errors})</span>
                        ) : null}
                      </span>
                    </TableCell>
                    <TableCell>
                      <span className="block max-w-[440px] truncate text-body-2-regular text-text-secondary" title={command.description}>
                        {command.description || "—"}
                      </span>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
        <p className="text-caption-1-regular text-text-tertiary">{t("bot.reloadHint")}</p>
      </Card>
    </>
  );
}
