"use client";

import { useState } from "react";
import {
  RiBarChart2Line,
  RiCalendarLine,
  RiCommandLine,
  RiErrorWarningLine,
  RiPieChartLine,
  RiRefreshLine,
  RiServerLine,
  RiShieldCheckLine,
  RiTimeLine,
} from "@remixicon/react";
import { Button } from "@/components/base/buttons/button";
import { Chip } from "@/components/base/badges/chip";
import { SegmentedControl, SegmentedControlItem } from "@/components/base/segmented-control/segmented-control";
import { Avatar } from "@/components/base/avatar/avatar";
import { Table, TableBody, TableCell, TableColumn, TableHeader, TableRow } from "@/components/base/table/table";
import { useI18n } from "@/i18n";
import { useApi } from "@/lib/hooks";
import type { AnalyticsData } from "@/lib/types";
import { computeDelta, initials } from "@/lib/format";
import { ActivityAreaChart, CategoryDonut, HourlyBarChart } from "../charts";
import {
  Card,
  CardSkeleton,
  EmptyState,
  ErrorState,
  LoadingCards,
  MetricCard,
  PageHeader,
  SectionHeader,
} from "../ui";

const RANGES = [7, 14, 30, 90] as const;

export function AnalyticsView() {
  const { t, formatNumber, formatDate, formatRelative } = useI18n();
  const [days, setDays] = useState<number>(14);
  const { data, error, loading, refreshing, refresh } = useApi<AnalyticsData>(`/analytics?days=${days}`, {
    refreshInterval: 30_000,
  });

  const controls = (
    <div className="flex flex-wrap items-center gap-2">
      <SegmentedControl
        aria-label={t("analytics.title")}
        selectedKeys={[String(days)]}
        onSelectionChange={(keys) => {
          const [key] = [...keys];
          if (key) setDays(Number(key));
        }}
      >
        {RANGES.map((range) => (
          <SegmentedControlItem key={range} id={String(range)}>
            {t(`analytics.range.${range}` as "analytics.range.7")}
          </SegmentedControlItem>
        ))}
      </SegmentedControl>
      <Button variant="secondary" size="small" iconOnly leadingIcon={RiRefreshLine} aria-label={t("common.refresh")} onClick={refresh} disabled={refreshing} />
    </div>
  );

  if (loading && !data) {
    return (
      <>
        <PageHeader title={t("analytics.title")} subtitle={t("analytics.subtitle")} actions={controls} />
        <LoadingCards count={4} />
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
          <CardSkeleton className="min-h-[340px] xl:col-span-2" />
          <CardSkeleton className="min-h-[340px]" />
        </div>
        <CardSkeleton className="min-h-[280px]" />
      </>
    );
  }

  if (error && !data) {
    return (
      <>
        <PageHeader title={t("analytics.title")} subtitle={t("analytics.subtitle")} actions={controls} />
        <ErrorState error={error} onRetry={refresh} />
      </>
    );
  }

  if (!data) return null;

  const { period, previous, totals, series, hourly, commands, byGuild, categories, days: activeDays } = data;
  const average = activeDays > 0 ? period.commands / activeDays : 0;
  const errorRate = period.commands > 0 ? (period.errors / period.commands) * 100 : 0;
  const commandsDelta = computeDelta(period.commands, previous.commands);
  const errorsDelta = computeDelta(period.errors, previous.errors);
  const translateDelta = (delta: ReturnType<typeof computeDelta>) =>
    delta ? { label: delta.label === "NEW" ? t("overview.new") : delta.label, color: delta.color } : null;

  return (
    <>
      <PageHeader
        title={t("analytics.title")}
        subtitle={t("analytics.subtitle")}
        actions={controls}
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          label={t("analytics.kpi.commands")}
          value={formatNumber(period.commands)}
          icon={RiCommandLine}
          tone="accent"
          delta={translateDelta(commandsDelta)}
          hint={t("overview.vsPrevious")}
        />
        <MetricCard
          label={t("analytics.kpi.avg")}
          value={formatNumber(average, { maximumFractionDigits: 1 })}
          icon={RiCalendarLine}
          hint={t("analytics.perDay")}
        />
        <MetricCard
          label={t("analytics.kpi.slash")}
          value={formatNumber(period.slash)}
          icon={RiBarChart2Line}
        />
        <MetricCard
          label={t("analytics.kpi.text")}
          value={formatNumber(period.text)}
          icon={RiCommandLine}
        />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          label={t("analytics.kpi.errors")}
          value={formatNumber(period.errors)}
          icon={RiErrorWarningLine}
          tone={period.errors > 0 ? "danger" : "success"}
          delta={translateDelta(errorsDelta)}
        />
        <MetricCard
          label={t("analytics.kpi.errorRate")}
          value={`${formatNumber(errorRate, { maximumFractionDigits: 1 })}%`}
          icon={RiPieChartLine}
        />
        <MetricCard
          label={t("analytics.kpi.moderation")}
          value={formatNumber(period.moderation)}
          icon={RiShieldCheckLine}
          tone="warning"
          hint={`${t("common.all")}: ${formatNumber(totals.moderation)}`}
        />
        <MetricCard
          label={t("overview.stat.today")}
          value={formatNumber(data.today.commands)}
          icon={RiTimeLine}
          hint={formatDate(data.generatedAt, { dateStyle: "medium" })}
        />
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Card className="flex min-w-0 flex-col gap-5 p-5 xl:col-span-2">
          <SectionHeader
            title={t("analytics.chart.dailyTitle")}
            subtitle={t("analytics.chart.dailySubtitle")}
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

        <Card className="flex min-w-0 flex-col gap-5 p-5">
          <SectionHeader
            title={t("analytics.chart.categoryTitle")}
            subtitle={t("analytics.chart.categorySubtitle", { days: activeDays })}
          />
          <CategoryDonut data={categories} emptyLabel={t("overview.categoriesEmpty")} height={210} />
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Card className="flex min-w-0 flex-col gap-5 p-5 xl:col-span-2">
          <SectionHeader
            title={t("analytics.chart.hourlyTitle")}
            subtitle={t("analytics.chart.hourlySubtitle")}
          />
          <HourlyBarChart data={hourly} height={230} />
        </Card>

        <Card className="flex min-w-0 flex-col gap-5 p-5">
          <SectionHeader
            title={t("analytics.allTimeTitle")}
            subtitle={t("analytics.allTime.since", { date: formatDate(data.since, { dateStyle: "medium" }) })}
          />
          <dl className="grid grid-cols-2 gap-4">
            {(
              [
                ["analytics.allTime.commands", totals.commands],
                ["analytics.allTime.slash", totals.slash],
                ["analytics.allTime.text", totals.text],
                ["analytics.allTime.errors", totals.errors],
                ["analytics.allTime.moderation", totals.moderation],
              ] as const
            ).map(([key, value]) => (
              <div key={key} className="flex flex-col gap-0.5 rounded-2xl bg-background-secondary-default px-4 py-3">
                <dt className="text-caption-1-regular text-text-tertiary">{t(key)}</dt>
                <dd className="text-title-2-semibold text-text-primary tabular-nums">{formatNumber(value)}</dd>
              </div>
            ))}
          </dl>
        </Card>
      </div>

      <Card className="flex min-w-0 flex-col gap-5 overflow-hidden p-5">
        <SectionHeader title={t("analytics.commandsTitle")} subtitle={t("analytics.commandsSubtitle")} />
        {commands.length === 0 ? (
          <EmptyState icon={RiCommandLine} title={t("analytics.commandsEmpty")} className="py-6" />
        ) : (
          <div className="-mx-2 min-w-0">
            <Table aria-label={t("analytics.commandsTitle")} size="sm">
              <TableHeader>
                <TableColumn isRowHeader>{t("analytics.col.command")}</TableColumn>
                <TableColumn>{t("analytics.col.category")}</TableColumn>
                <TableColumn>{t("analytics.col.type")}</TableColumn>
                <TableColumn>{t("analytics.col.total")}</TableColumn>
                <TableColumn>{t("analytics.col.period", { days: activeDays })}</TableColumn>
                <TableColumn>{t("analytics.col.slash")}</TableColumn>
                <TableColumn>{t("analytics.col.text")}</TableColumn>
                <TableColumn>{t("analytics.col.errors")}</TableColumn>
                <TableColumn>{t("analytics.col.lastUsed")}</TableColumn>
              </TableHeader>
              <TableBody>
                {commands.map((command) => (
                  <TableRow key={command.name} id={command.name}>
                    <TableCell>
                      <span className="inline-flex items-center gap-2">
                        <span className="text-body-2-medium text-text-primary" dir="ltr">
                          {command.name}
                        </span>
                        {command.custom ? (
                          <Chip variant="caption" color="purple">
                            {t("analytics.type.custom")}
                          </Chip>
                        ) : null}
                      </span>
                    </TableCell>
                    <TableCell className="text-body-2-regular text-text-secondary">
                      {command.custom ? t("nav.customCommands") : "—"}
                    </TableCell>
                    <TableCell>
                      <Chip variant="caption" color={command.slash > command.text ? "blue" : "purple"}>
                        {command.slash > command.text ? t("analytics.type.slash") : t("analytics.type.text")}
                      </Chip>
                    </TableCell>
                    <TableCell className="tabular-nums">{formatNumber(command.count)}</TableCell>
                    <TableCell className="tabular-nums">{formatNumber(command.periodCount ?? 0)}</TableCell>
                    <TableCell className="tabular-nums">{formatNumber(command.slash)}</TableCell>
                    <TableCell className="tabular-nums">{formatNumber(command.text)}</TableCell>
                    <TableCell className={command.errors > 0 ? "tabular-nums text-text-error-primary" : "tabular-nums"}>
                      {formatNumber(command.errors)}
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-body-2-regular text-text-tertiary">
                      {command.lastUsedAt ? formatRelative(command.lastUsedAt) : t("common.never")}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </Card>

      <Card className="flex min-w-0 flex-col gap-5 overflow-hidden p-5">
        <SectionHeader title={t("analytics.guildsTitle")} subtitle={t("analytics.guildsSubtitle")} />
        {byGuild.length === 0 ? (
          <EmptyState icon={RiServerLine} title={t("analytics.guildsEmpty")} className="py-6" />
        ) : (
          <div className="-mx-2 min-w-0">
            <Table aria-label={t("analytics.guildsTitle")} size="sm">
              <TableHeader>
                <TableColumn isRowHeader>{t("analytics.col.server")}</TableColumn>
                <TableColumn>{t("analytics.col.members")}</TableColumn>
                <TableColumn>{t("analytics.col.total")}</TableColumn>
                <TableColumn>{t("analytics.col.slash")}</TableColumn>
                <TableColumn>{t("analytics.col.text")}</TableColumn>
                <TableColumn>{t("analytics.col.errors")}</TableColumn>
                <TableColumn>{t("analytics.col.lastUsed")}</TableColumn>
              </TableHeader>
              <TableBody>
                {byGuild.map((guild) => (
                  <TableRow key={guild.guildId} id={guild.guildId}>
                    <TableCell>
                      <span className="flex items-center gap-2.5">
                        <Avatar
                          size="sm"
                          color="blue"
                          src={guild.icon ?? undefined}
                          initials={initials(guild.name ?? guild.guildId)}
                        />
                        <span className="flex flex-col">
                          <span className="text-body-2-medium text-text-primary">
                            {guild.name ?? t("common.unknown")}
                          </span>
                          <span className="text-caption-1-regular text-text-tertiary" dir="ltr">
                            {guild.guildId}
                          </span>
                        </span>
                      </span>
                    </TableCell>
                    <TableCell className="tabular-nums">
                      {guild.memberCount !== null ? formatNumber(guild.memberCount) : "—"}
                    </TableCell>
                    <TableCell className="tabular-nums">{formatNumber(guild.commands)}</TableCell>
                    <TableCell className="tabular-nums">{formatNumber(guild.slash)}</TableCell>
                    <TableCell className="tabular-nums">{formatNumber(guild.text)}</TableCell>
                    <TableCell className={guild.errors > 0 ? "tabular-nums text-text-error-primary" : "tabular-nums"}>
                      {formatNumber(guild.errors)}
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-body-2-regular text-text-tertiary">
                      {guild.lastUsedAt ? formatRelative(guild.lastUsedAt) : t("common.never")}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </Card>
    </>
  );
}
