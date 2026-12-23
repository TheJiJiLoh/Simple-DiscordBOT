"use client";

import {
  RiArrowRightLine,
  RiBarChart2Line,
  RiChatSmile2Line,
  RiCommandLine,
  RiErrorWarningLine,
  RiNotification3Line,
  RiRefreshLine,
  RiRobot2Line,
  RiServerLine,
  RiShieldCheckLine,
  RiTerminalBoxLine,
  RiTimeLine,
} from "@remixicon/react";
import { Avatar } from "@/components/base/avatar/avatar";
import { Button } from "@/components/base/buttons/button";
import { Chip } from "@/components/base/badges/chip";
import { StatusDot } from "@/components/base/badges/status-dot";
import { Table, TableBody, TableCell, TableColumn, TableHeader, TableRow } from "@/components/base/table/table";
import { useI18n, type TranslationKey } from "@/i18n";
import { useApi, useLiveBot } from "@/lib/hooks";
import type { OverviewData } from "@/lib/types";
import { actionColor, computeDelta, formatDuration, initials } from "@/lib/format";
import { actionLabelKey } from "@/lib/labels";
import { cx } from "@/utils/cx";
import { ActivityAreaChart, CategoryDonut, PingSparkline } from "../charts";
import type { ViewKey } from "../nav";
import {
  Card,
  CardSkeleton,
  EmptyState,
  ErrorState,
  IconTile,
  LoadingCards,
  MetricCard,
  PageHeader,
  SectionHeader,
} from "../ui";

export function OverviewView({ onNavigate }: { onNavigate: (view: ViewKey) => void }) {
  const { t, formatNumber, formatDate, formatRelative } = useI18n();
  const { data, error, loading, refreshing, refresh } = useApi<OverviewData>("/overview", {
    refreshInterval: 30_000,
  });
  const liveBot = useLiveBot();

  const refreshButton = (
    <Button variant="secondary" size="small" leadingIcon={RiRefreshLine} onClick={refresh} disabled={refreshing}>
      {t("common.refresh")}
    </Button>
  );

  if (loading && !data) {
    return (
      <>
        <PageHeader title={t("overview.title")} subtitle={t("overview.subtitle")} actions={refreshButton} />
        <LoadingCards />
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
          <CardSkeleton className="min-h-[340px] xl:col-span-2" />
          <CardSkeleton className="min-h-[340px]" />
        </div>
      </>
    );
  }

  if (error && !data) {
    return (
      <>
        <PageHeader title={t("overview.title")} subtitle={t("overview.subtitle")} />
        <ErrorState error={error} onRetry={refresh} />
      </>
    );
  }

  if (!data) return null;

  const { presence, period, previous, today, counts, series, topCommands, categories, topGuilds, recentCommands, recentModeration } = data;
  const bot = liveBot ?? data.bot;
  const commandsDelta = computeDelta(period.commands, previous.commands);
  const errorsDelta = computeDelta(period.errors, previous.errors);
  const translateDelta = (delta: ReturnType<typeof computeDelta>) =>
    delta ? { label: delta.label === "NEW" ? t("overview.new") : delta.label, color: delta.color } : null;

  const maxCommand = Math.max(1, ...topCommands.map((item) => item.periodCount ?? item.count));
  const customStatusLabel = presence.customStatus || t("overview.botCard.noCustomStatus");
  const activityLabel = presence.activityText
    ? `${t(`bot.activity.${presence.activityType}`)} ${presence.activityText}`
    : t("overview.botCard.noActivity");

  const quickActions: { view: ViewKey; labelKey: TranslationKey; icon: typeof RiRobot2Line; tone: "neutral" | "accent" | "success" | "warning" }[] = [
    { view: "bot", labelKey: "overview.quick.bot", icon: RiRobot2Line, tone: "accent" },
    { view: "analytics", labelKey: "overview.quick.analytics", icon: RiBarChart2Line, tone: "neutral" },
    { view: "custom", labelKey: "overview.quick.commands", icon: RiTerminalBoxLine, tone: "neutral" },
    { view: "moderation", labelKey: "overview.quick.moderation", icon: RiShieldCheckLine, tone: "warning" },
    { view: "system", labelKey: "overview.quick.system", icon: RiTimeLine, tone: "neutral" },
  ];

  return (
    <>
      <PageHeader
        title={t("overview.title")}
        subtitle={t("overview.subtitle")}
        actions={
          <>
            <span className="hidden text-caption-1-regular text-text-tertiary sm:inline">
              {t("common.updatedAt", { time: formatDate(data.generatedAt, { timeStyle: "medium" }) })}
            </span>
            {refreshButton}
          </>
        }
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          label={t("overview.stat.commandsPeriod", { days: data.days })}
          value={formatNumber(period.commands)}
          icon={RiCommandLine}
          tone="accent"
          delta={translateDelta(commandsDelta)}
          hint={`${t("overview.slash")} ${formatNumber(period.slash)} · ${t("overview.text")} ${formatNumber(period.text)}`}
        />
        <MetricCard
          label={t("overview.stat.today")}
          value={formatNumber(today.commands)}
          icon={RiChatSmile2Line}
          hint={`${t("overview.slash")} ${formatNumber(today.slash)} · ${t("overview.text")} ${formatNumber(today.text)}`}
        />
        <MetricCard
          label={t("overview.stat.guilds")}
          value={formatNumber(counts.guilds)}
          icon={RiServerLine}
          hint={`${t("overview.stat.members")}: ${formatNumber(counts.members)}`}
        />
        <MetricCard
          label={t("overview.stat.errorsPeriod", { days: data.days })}
          value={formatNumber(period.errors)}
          icon={RiErrorWarningLine}
          tone={period.errors > 0 ? "danger" : "success"}
          delta={translateDelta(errorsDelta)}
        />
      </div>

      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <MetricCard
          label={t("overview.stat.moderation")}
          value={formatNumber(counts.warnings > 0 || data.totals.moderation > 0 ? data.totals.moderation : period.moderation)}
          icon={RiShieldCheckLine}
          hint={t("overview.stat.warnings") + `: ${formatNumber(counts.warnings)}`}
        />
        <MetricCard
          label={t("overview.stat.customCommands")}
          value={formatNumber(counts.customCommands)}
          icon={RiTerminalBoxLine}
          hint={`${t("overview.botCard.commands")}: ${formatNumber(counts.commands)}`}
        />
        <MetricCard
          label={t("overview.stat.reminders")}
          value={formatNumber(counts.reminders)}
          icon={RiNotification3Line}
        />
        <MetricCard
          label={t("overview.botCard.tracked")}
          value={formatNumber(counts.trackedCommands)}
          icon={RiBarChart2Line}
          hint={`${t("overview.stat.today")}: ${formatNumber(today.commands)}`}
        />
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Card className="flex min-w-0 flex-col gap-5 p-5 xl:col-span-2">
          <SectionHeader
            title={t("overview.activityTitle")}
            subtitle={t("overview.activitySubtitle", { days: data.days })}
            action={
              <div className="flex items-center gap-3 text-body-2-medium text-text-secondary">
                <span className="inline-flex items-center gap-1.5">
                  <span className="size-2 rounded-full bg-chart-6" aria-hidden />
                  {t("overview.activityCommands")}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="size-2 rounded-full bg-chart-3" aria-hidden />
                  {t("overview.activityErrors")}
                </span>
              </div>
            }
          />
          <ActivityAreaChart data={series} height={280} />
        </Card>

        <Card className="flex min-w-0 flex-col gap-4 p-5">
          <SectionHeader title={t("overview.botCardTitle")} />
          <div className="flex items-center gap-3">
            <Avatar
              size="lg"
              color="blue"
              src={bot.user?.avatar ?? undefined}
              alt={bot.user?.tag ?? undefined}
              initials={initials(bot.user?.tag ?? "B")}
            />
            <div className="flex min-w-0 flex-1 flex-col">
              <p className="truncate text-body-semibold text-text-primary">{bot.user?.tag ?? t("common.unknown")}</p>
              <p className="flex items-center gap-1.5 text-body-2-regular text-text-secondary">
                <StatusDot halo={false} color={bot.ready ? "green" : "yellow"} />
                {bot.ready ? t("overview.botOnline") : t("overview.botOffline")}
              </p>
            </div>
            <Chip variant="caption" color={bot.ready ? "lime" : "yellow"}>
              {t(`bot.status.${presence.status}`)}
            </Chip>
          </div>

          <div className="flex flex-col gap-2.5 rounded-2xl bg-background-secondary-default px-4 py-3">
            <div className="flex flex-col gap-0.5">
              <p className="text-caption-1-medium text-text-tertiary">{t("overview.botCard.customStatus")}</p>
              <p className="truncate text-body-medium text-text-primary">{customStatusLabel}</p>
            </div>
            <div className="flex flex-col gap-0.5 border-t border-separator-border pt-2.5">
              <p className="text-caption-1-medium text-text-tertiary">{t("overview.botCard.activity")}</p>
              <p className="truncate text-body-medium text-text-primary">{activityLabel}</p>
            </div>
          </div>

          <dl className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-0.5">
              <dt className="text-caption-1-regular text-text-tertiary">{t("overview.botCard.ping")}</dt>
              <dd className="text-title-3-semibold text-text-primary tabular-nums">
                {bot.ping !== null ? `${bot.ping} ms` : t("common.dash")}
              </dd>
            </div>
            <div className="flex flex-col gap-0.5">
              <dt className="text-caption-1-regular text-text-tertiary">{t("overview.botCard.uptime")}</dt>
              <dd className="text-title-3-semibold text-text-primary tabular-nums">{formatDuration(bot.uptimeMs)}</dd>
            </div>
            <div className="flex flex-col gap-0.5">
              <dt className="text-caption-1-regular text-text-tertiary">{t("overview.botCard.commands")}</dt>
              <dd className="text-title-3-semibold text-text-primary tabular-nums">{formatNumber(counts.commands)}</dd>
            </div>
            <div className="flex flex-col gap-0.5">
              <dt className="text-caption-1-regular text-text-tertiary">{t("overview.botCard.tracked")}</dt>
              <dd className="text-title-3-semibold text-text-primary tabular-nums">{formatNumber(counts.trackedCommands)}</dd>
            </div>
          </dl>

          <PingSparkline data={data.pingHistory} height={40} />

          <Button variant="secondary" size="small" trailingIcon={RiArrowRightLine} onClick={() => onNavigate("bot")}>
            {t("overview.quick.bot")}
          </Button>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 xl:grid-cols-3">
        <Card className="flex min-w-0 flex-col gap-5 p-5">
          <SectionHeader
            title={t("overview.topCommandsTitle")}
            subtitle={t("overview.topCommandsSubtitle", { days: data.days })}
          />
          {topCommands.length === 0 ? (
            <EmptyState icon={RiCommandLine} title={t("overview.topCommandsEmpty")} className="py-6" />
          ) : (
            <ol className="flex flex-col gap-3.5">
              {topCommands.map((command, index) => {
                const count = command.periodCount ?? command.count;
                const width = Math.max(4, Math.round((count / maxCommand) * 100));
                return (
                  <li key={command.name} className="flex flex-col gap-1.5">
                    <div className="flex items-center justify-between gap-3">
                      <span className="flex min-w-0 items-center gap-2">
                        <span className="w-4 shrink-0 text-caption-1-medium text-text-tertiary tabular-nums">{index + 1}</span>
                        {command.custom ? (
                          <Chip variant="caption" color="purple">
                            {t("analytics.type.custom")}
                          </Chip>
                        ) : null}
                        <span className="truncate text-body-2-medium text-text-primary" dir="ltr">
                          {command.name}
                        </span>
                      </span>
                      <span className="shrink-0 text-body-2-regular text-text-secondary tabular-nums">
                        {formatNumber(count)}
                      </span>
                    </div>
                    <div className="ms-6 h-1.5 overflow-hidden rounded-full bg-background-tertiary-default">
                      <div className="h-full rounded-full bg-chart-6" style={{ width: `${width}%` }} />
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </Card>

        <Card className="flex min-w-0 flex-col gap-5 p-5">
          <SectionHeader title={t("overview.categoriesTitle")} />
          <CategoryDonut data={categories} emptyLabel={t("overview.categoriesEmpty")} height={200} />
        </Card>

        <Card className="flex min-w-0 flex-col gap-3 p-5">
          <SectionHeader title={t("overview.quickTitle")} />
          <div className="flex flex-col gap-1.5">
            {quickActions.map((action) => {
              const Icon = action.icon;
              return (
                <button
                  key={action.view}
                  type="button"
                  onClick={() => onNavigate(action.view)}
                  className={cx(
                    "group flex w-full cursor-pointer items-center gap-3 rounded-2xl border border-transparent px-2.5 py-2 text-start transition-colors duration-150",
                    "hover:border-border-button-default hover:bg-background-secondary-default",
                    "outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring",
                  )}
                >
                  <IconTile icon={Icon} tone={action.tone} className="size-9 rounded-xl" />
                  <span className="flex-1 truncate text-body-medium text-text-primary">{t(action.labelKey)}</span>
                  <RiArrowRightLine
                    className="size-4 shrink-0 text-foreground-icon-tertiary transition-colors group-hover:text-foreground-icon-primary rtl:rotate-180"
                    aria-hidden
                  />
                </button>
              );
            })}
          </div>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <Card className="flex min-w-0 flex-col gap-5 p-5">
          <SectionHeader
            title={t("overview.recentCommandsTitle")}
            action={
              <Button variant="ghost" size="small" trailingIcon={RiArrowRightLine} onClick={() => onNavigate("analytics")}>
                {t("common.viewAll")}
              </Button>
            }
          />
          {recentCommands.length === 0 ? (
            <EmptyState icon={RiCommandLine} title={t("overview.recentCommandsEmpty")} className="py-6" />
          ) : (
            <div className="-mx-2 min-w-0">
              <Table aria-label={t("overview.recentCommandsTitle")} size="sm">
                <TableHeader>
                  <TableColumn isRowHeader>{t("overview.col.command")}</TableColumn>
                  <TableColumn>{t("overview.col.type")}</TableColumn>
                  <TableColumn>{t("overview.col.server")}</TableColumn>
                  <TableColumn>{t("overview.col.when")}</TableColumn>
                </TableHeader>
                <TableBody>
                  {recentCommands.map((entry, index) => {
                    const isError = entry.type === "error";
                    const displayName = isError ? entry.name.replace(/^!error:/, "") : `/${entry.name}`;
                    return (
                      <TableRow key={`${entry.at}-${entry.name}-${index}`} id={`${entry.at}-${entry.name}-${index}`}>
                        <TableCell>
                          <span
                            className={cx(
                              "inline-flex items-center gap-1.5 text-body-2-medium",
                              isError ? "text-text-error-primary" : "text-text-primary",
                            )}
                            dir="ltr"
                          >
                            {isError ? displayName : `${entry.type === "slash" ? "/" : "!"}${entry.name}`}
                          </span>
                        </TableCell>
                        <TableCell>
                          <Chip
                            variant="caption"
                            color={isError ? "rose" : entry.type === "slash" ? "blue" : "purple"}
                          >
                            {isError
                              ? t("overview.activityErrors")
                              : entry.type === "slash"
                                ? t("analytics.type.slash")
                                : t("analytics.type.text")}
                          </Chip>
                        </TableCell>
                        <TableCell>
                          <span className="text-body-2-regular text-text-secondary">
                            {entry.guildId ? entry.guildName ?? entry.guildId : t("overview.directMessage")}
                          </span>
                        </TableCell>
                        <TableCell className="whitespace-nowrap">
                          <span className="text-body-2-regular text-text-tertiary">{formatRelative(entry.at)}</span>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </Card>

        <Card className="flex min-w-0 flex-col gap-5 p-5">
          <SectionHeader
            title={t("overview.recentModerationTitle")}
            action={
              <Button variant="ghost" size="small" trailingIcon={RiArrowRightLine} onClick={() => onNavigate("moderation")}>
                {t("common.viewAll")}
              </Button>
            }
          />
          {recentModeration.length === 0 ? (
            <EmptyState icon={RiShieldCheckLine} title={t("overview.recentModerationEmpty")} className="py-6" />
          ) : (
            <ul className="flex flex-col">
              {recentModeration.map((entry, index) => (
                <li
                  key={entry.id}
                  className={cx(
                    "flex items-center gap-3 py-3",
                    index !== recentModeration.length - 1 && "border-b border-separator-border",
                  )}
                >
                  <Chip variant="caption" color={actionColor(entry.code)} className="shrink-0">
                    {t(actionLabelKey(entry.code))}
                  </Chip>
                  <div className="flex min-w-0 flex-1 flex-col">
                    <p className="truncate text-body-2-medium text-text-primary" dir="ltr">
                      {entry.target ?? t("common.unknown")}
                    </p>
                    <p className="truncate text-caption-1-regular text-text-tertiary">
                      {entry.guildName ?? t("overview.directMessage")} · {entry.moderatorTag ?? t("common.unknownUser")}
                    </p>
                  </div>
                  <span className="shrink-0 text-caption-1-regular text-text-tertiary">
                    {formatRelative(entry.createdAt)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <Card className="flex min-w-0 flex-col gap-4 p-5">
        <SectionHeader
          title={t("overview.guildsTitle")}
          action={
            <Button variant="ghost" size="small" trailingIcon={RiArrowRightLine} onClick={() => onNavigate("guilds")}>
              {t("common.viewAll")}
            </Button>
          }
        />
        {topGuilds.length === 0 ? (
          <EmptyState icon={RiServerLine} title={t("overview.guildsEmpty")} className="py-6" />
        ) : (
          <Table aria-label={t("overview.guildsTitle")} size="sm">
            <TableHeader>
              <TableColumn isRowHeader>{t("overview.col.server")}</TableColumn>
              <TableColumn>{t("overview.stat.members")}</TableColumn>
              <TableColumn>{t("overview.stat.commandsPeriod", { days: data.days })}</TableColumn>
              <TableColumn>{t("overview.activityTitle")}</TableColumn>
            </TableHeader>
            <TableBody>
              {topGuilds.map((guild) => (
                <TableRow key={guild.id} id={guild.id}>
                  <TableCell>
                    <span className="flex items-center gap-2.5">
                      <Avatar size="sm" color="blue" src={guild.icon ?? undefined} initials={initials(guild.name)} />
                      <span className="truncate text-body-2-medium text-text-primary">{guild.name}</span>
                    </span>
                  </TableCell>
                  <TableCell className="tabular-nums">{formatNumber(guild.memberCount)}</TableCell>
                  <TableCell className="tabular-nums">{formatNumber(guild.commands)}</TableCell>
                  <TableCell className="text-body-2-regular text-text-tertiary">
                    {guild.lastUsedAt ? formatRelative(guild.lastUsedAt) : t("common.never")}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>
    </>
  );
}
