"use client";

import {
  RiCpuLine,
  RiDatabase2Line,
  RiInformationLine,
  RiRefreshLine,
  RiShieldCheckLine,
  RiSignalWifiLine,
} from "@remixicon/react";
import { Button } from "@/components/base/buttons/button";
import { Chip } from "@/components/base/badges/chip";
import { StatusDot } from "@/components/base/badges/status-dot";
import { useI18n } from "@/i18n";
import { useApi, useLiveBot } from "@/lib/hooks";
import { formatBytes, formatDuration, ratio } from "@/lib/format";
import type { AnalyticsData, BotData } from "@/lib/types";
import { Card, ErrorState, IconTile, LoadingBlock, PageHeader, SectionHeader } from "../ui";

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 py-2.5">
      <dt className="text-body-2-regular text-text-secondary">{label}</dt>
      <dd className="min-w-0 truncate text-end text-body-2-medium text-text-primary">{children}</dd>
    </div>
  );
}

function MemoryBar({
  label,
  value,
  total,
  percent,
  hint,
}: {
  label: string;
  value: number;
  total?: number;
  percent: number;
  hint?: string;
}) {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-body-2-medium text-text-primary">{label}</span>
        <span className="text-body-2-regular text-text-secondary tabular-nums">
          {hint ?? formatBytes(value)}
        </span>
      </div>
      <div
        className="h-2 w-full overflow-hidden rounded-full bg-background-tertiary-default"
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(percent)}
      >
        <div className="h-full rounded-full bg-chart-6" style={{ width: `${Math.max(2, percent)}%` }} />
      </div>
      <div className="flex items-baseline justify-between gap-3 text-caption-1-regular text-text-tertiary tabular-nums">
        <span>{formatBytes(value)}</span>
        {total !== undefined ? <span>{formatBytes(total)}</span> : null}
      </div>
    </div>
  );
}

export function SystemView() {
  const { t, formatNumber, formatDate } = useI18n();
  const botApi = useApi<BotData>("/bot", { refreshInterval: 30_000 });
  const liveBot = useLiveBot();
  const bot = liveBot ?? botApi.data?.bot ?? null;
  const analytics = useApi<AnalyticsData>("/analytics?days=7", { refreshInterval: 60_000 });

  const refreshAll = () => {
    botApi.refresh();
    analytics.refresh();
  };

  const loading = (botApi.loading && !botApi.data && !bot) || (analytics.loading && !analytics.data);
  const error = (botApi.error && !botApi.data && !bot ? botApi.error : null) ?? (analytics.error && !analytics.data ? analytics.error : null);

  return (
    <>
      <PageHeader
        title={t("system.title")}
        subtitle={t("system.subtitle")}
        actions={
          <Button variant="secondary" size="small" leadingIcon={RiRefreshLine} onClick={refreshAll}>
            {t("common.refresh")}
          </Button>
        }
      />

      {loading ? (
        <Card className="p-5">
          <LoadingBlock rows={6} />
        </Card>
      ) : error ? (
        <ErrorState error={error} onRetry={refreshAll} />
      ) : bot ? (
        <>
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            <Card className="flex min-w-0 flex-col gap-4 p-5">
              <SectionHeader title={t("system.runtimeTitle")} />
              <dl className="flex flex-col divide-y divide-separator-border">
                <Row label={t("system.node")}>{bot.system.node}</Row>
                <Row label={t("system.platform")}>{bot.system.platform}</Row>
                <Row label={t("system.pid")}>{formatNumber(bot.system.pid)}</Row>
                <Row label={t("system.botVersion")}>{bot.system.botVersion}</Row>
                <Row label={t("system.uptime")}>{formatDuration(bot.uptimeMs)}</Row>
                <Row label={t("system.processUptime")}>
                  {formatDuration(bot.system.processUptime * 1000)}
                </Row>
                <Row label={t("system.readyAt")}>
                  {bot.readyAt
                    ? formatDate(bot.readyAt, { dateStyle: "medium", timeStyle: "medium" })
                    : "—"}
                </Row>
              </dl>
            </Card>

            <Card className="flex min-w-0 flex-col gap-5 p-5">
              <SectionHeader title={t("system.memoryTitle")} />
              <MemoryBar
                label={t("system.rss")}
                value={bot.system.memoryRss}
                percent={Math.min(100, ratio(bot.system.memoryRss, Math.max(bot.system.memoryRss, bot.system.memoryHeapTotal)))}
              />
              <MemoryBar
                label={t("system.heapUsed")}
                value={bot.system.memoryHeapUsed}
                total={bot.system.memoryHeapTotal}
                percent={ratio(bot.system.memoryHeapUsed, bot.system.memoryHeapTotal)}
                hint={`${formatBytes(bot.system.memoryHeapUsed)} ${t("system.ofTotal", {
                  total: formatBytes(bot.system.memoryHeapTotal),
                })}`}
              />
              <div className="flex flex-wrap items-center gap-x-6 gap-y-2 rounded-2xl bg-background-secondary-default px-4 py-3 text-body-2-regular text-text-secondary">
                <span>
                  {t("system.heapTotal")}:{" "}
                  <span className="text-text-primary tabular-nums">
                    {formatBytes(bot.system.memoryHeapTotal)}
                  </span>
                </span>
                <span>
                  {t("system.rss")}:{" "}
                  <span className="text-text-primary tabular-nums">
                    {formatBytes(bot.system.memoryRss)}
                  </span>
                </span>
              </div>
            </Card>
          </div>

          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            <Card className="flex min-w-0 flex-col gap-4 p-5">
              <div className="flex items-center gap-3">
                <IconTile icon={RiSignalWifiLine} tone="success" className="size-9 rounded-xl" />
                <SectionHeader title={t("system.gatewayTitle")} />
              </div>
              <dl className="flex flex-col divide-y divide-separator-border">
                <Row label={t("system.gateway")}>
                  <span className="inline-flex items-center gap-2">
                    <StatusDot halo={false} color={bot.ready ? "green" : "yellow"} />
                    {bot.ready ? t("system.ready") : t("system.notReady")}
                  </span>
                </Row>
                <Row label={t("system.gatewayPing")}>
                  {bot.ping !== null ? `${bot.ping} ms` : "—"}
                </Row>
                <Row label={t("system.api")}>
                  <Chip variant="caption" color="lime">
                    {t("system.reachable")}
                  </Chip>
                </Row>
                <Row label={t("bot.servers")}>{formatNumber(bot.guildCount)}</Row>
                <Row label={t("bot.members")}>{formatNumber(bot.memberCount)}</Row>
                <Row label={t("bot.commands")}>{formatNumber(bot.commandCount)}</Row>
              </dl>
            </Card>

            <Card className="flex min-w-0 flex-col gap-4 p-5">
              <div className="flex items-center gap-3">
                <IconTile icon={RiDatabase2Line} tone="neutral" className="size-9 rounded-xl" />
                <SectionHeader title={t("system.dataTitle")} />
              </div>
              {analytics.data ? (
                <>
                  <dl className="flex flex-col divide-y divide-separator-border">
                    <Row label={t("system.trackingSince")}>
                      {formatDate(analytics.data.since, { dateStyle: "medium", timeStyle: "short" })}
                    </Row>
                    <Row label={t("system.generatedAt")}>
                      {formatDate(analytics.data.generatedAt, { dateStyle: "medium", timeStyle: "short" })}
                    </Row>
                  </dl>
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                    {(
                      [
                        ["analytics.allTime.commands", analytics.data.totals.commands],
                        ["analytics.allTime.slash", analytics.data.totals.slash],
                        ["analytics.allTime.text", analytics.data.totals.text],
                        ["analytics.allTime.errors", analytics.data.totals.errors],
                        ["analytics.allTime.moderation", analytics.data.totals.moderation],
                      ] as const
                    ).map(([key, value]) => (
                      <div
                        key={key}
                        className="flex flex-col gap-0.5 rounded-2xl bg-background-secondary-default px-3 py-2.5"
                      >
                        <span className="text-caption-1-regular text-text-tertiary">{t(key)}</span>
                        <span className="text-title-3-semibold text-text-primary tabular-nums">
                          {formatNumber(value)}
                        </span>
                      </div>
                    ))}
                  </div>
                </>
              ) : (
                <LoadingBlock rows={3} />
              )}
              <p className="text-body-2-regular text-text-tertiary">{t("system.dataNote")}</p>
            </Card>
          </div>

          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            <Card className="flex min-w-0 flex-col gap-4 p-5">
              <div className="flex items-center gap-3">
                <IconTile icon={RiShieldCheckLine} tone="success" className="size-9 rounded-xl" />
                <SectionHeader title={t("system.securityTitle")} />
              </div>
              <p className="text-body-regular text-text-secondary">{t("system.securityBody")}</p>
              <p className="flex items-start gap-2 rounded-2xl bg-background-secondary-default px-4 py-3 text-body-2-regular text-text-secondary">
                <RiInformationLine className="mt-0.5 size-4 shrink-0 text-foreground-icon-secondary" aria-hidden />
                {t("system.securityNote")}
              </p>
            </Card>

            <Card className="flex min-w-0 flex-col gap-4 p-5">
              <div className="flex items-center gap-3">
                <IconTile icon={RiCpuLine} tone="neutral" className="size-9 rounded-xl" />
                <SectionHeader title={t("system.aboutTitle")} />
              </div>
              <p className="text-body-regular text-text-secondary">{t("system.aboutBody")}</p>
              <div className="mt-auto flex flex-wrap items-center gap-2">
                <Chip variant="subtle" color="blue">
                  {t("system.builtWith")}
                </Chip>
                <Chip variant="subtle" color="soft">
                  {bot.system.botVersion
                    ? `Bot v${bot.system.botVersion}`
                    : t("system.botVersion")}
                </Chip>
              </div>
            </Card>
          </div>
        </>
      ) : null}
    </>
  );
}
