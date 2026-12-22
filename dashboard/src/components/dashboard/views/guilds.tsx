"use client";

import { useMemo, useState } from "react";
import {
  RiErrorWarningLine,
  RiHashtag,
  RiRefreshLine,
  RiServerLine,
  RiShieldUserLine,
  RiTimeLine,
  RiUserLine,
} from "@remixicon/react";
import { Avatar } from "@/components/base/avatar/avatar";
import { Button } from "@/components/base/buttons/button";
import { Chip } from "@/components/base/badges/chip";
import { SearchField } from "@/components/base/search-field/search-field";
import { useI18n } from "@/i18n";
import { useApi } from "@/lib/hooks";
import { initials } from "@/lib/format";
import type { GuildSummary } from "@/lib/types";
import { Card, CardSkeleton, EmptyState, ErrorState, PageHeader } from "../ui";

interface GuildsResponse {
  guilds: GuildSummary[];
  botReady: boolean;
}

export function GuildsView() {
  const { t, formatNumber, formatDate, formatRelative } = useI18n();
  const { data, error, loading, refreshing, refresh } = useApi<GuildsResponse>("/guilds", {
    refreshInterval: 30_000,
  });
  const [query, setQuery] = useState("");

  const guilds = useMemo(() => {
    if (!data) return [];
    const needle = query.trim().toLowerCase();
    if (!needle) return data.guilds;
    return data.guilds.filter(
      (guild) => guild.name.toLowerCase().includes(needle) || guild.id.includes(needle),
    );
  }, [data, query]);

  const refreshButton = (
    <Button variant="secondary" size="small" leadingIcon={RiRefreshLine} onClick={refresh} disabled={refreshing}>
      {t("common.refresh")}
    </Button>
  );

  return (
    <>
      <PageHeader title={t("guilds.title")} subtitle={t("guilds.subtitle")} actions={refreshButton} />

      {loading && !data ? (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          <CardSkeleton className="min-h-[220px]" />
          <CardSkeleton className="min-h-[220px]" />
        </div>
      ) : error && !data ? (
        <ErrorState error={error} onRetry={refresh} />
      ) : data ? (
        <>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-body-2-regular text-text-secondary">
              {t("overview.stat.guilds")}: <span className="text-text-primary tabular-nums">{formatNumber(data.guilds.length)}</span>
              {" · "}
              {t("overview.stat.members")}:{" "}
              <span className="text-text-primary tabular-nums">
                {formatNumber(data.guilds.reduce((sum, guild) => sum + guild.memberCount, 0))}
              </span>
            </p>
            <SearchField
              aria-label={t("guilds.searchPlaceholder")}
              placeholder={t("guilds.searchPlaceholder")}
              value={query}
              onChange={setQuery}
              size="small"
              className="w-full sm:w-64"
            />
          </div>

          {data.guilds.length === 0 ? (
            <Card>
              <EmptyState icon={RiServerLine} title={t("guilds.empty")} className="py-12" />
            </Card>
          ) : guilds.length === 0 ? (
            <Card>
              <EmptyState icon={RiServerLine} title={t("common.noResults")} className="py-12" />
            </Card>
          ) : (
            <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
              {guilds.map((guild) => (
                <Card key={guild.id} className="flex min-w-0 flex-col gap-5 p-5">
                  <div className="flex items-start gap-3">
                    <Avatar
                      size="lg"
                      color="blue"
                      src={guild.icon ?? undefined}
                      alt={guild.name}
                      initials={initials(guild.name)}
                      className="size-12"
                    />
                    <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="truncate text-title-3-semibold text-text-primary">{guild.name}</h2>
                        {guild.premiumTier > 0 ? (
                          <Chip variant="caption" color="purple">
                            {t("guilds.premium", { level: guild.premiumTier })}
                          </Chip>
                        ) : null}
                      </div>
                      <p className="truncate text-caption-1-regular text-text-tertiary" dir="ltr">
                        {guild.id}
                      </p>
                    </div>
                    <Chip variant="caption" color={guild.commands > 0 ? "lime" : "neutral"}>
                      {t("guilds.commands")}: {formatNumber(guild.commands)}
                    </Chip>
                  </div>

                  {guild.description ? (
                    <p className="line-clamp-2 text-body-2-regular text-text-secondary">{guild.description}</p>
                  ) : null}

                  <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    <div className="flex flex-col gap-1 rounded-2xl bg-background-secondary-default px-3 py-2.5">
                      <dt className="flex items-center gap-1.5 text-caption-1-regular text-text-tertiary">
                        <RiUserLine className="size-3.5" aria-hidden />
                        {t("guilds.members")}
                      </dt>
                      <dd className="text-title-3-semibold text-text-primary tabular-nums">
                        {formatNumber(guild.memberCount)}
                      </dd>
                    </div>
                    <div className="flex flex-col gap-1 rounded-2xl bg-background-secondary-default px-3 py-2.5">
                      <dt className="flex items-center gap-1.5 text-caption-1-regular text-text-tertiary">
                        <RiHashtag className="size-3.5" aria-hidden />
                        {t("guilds.channels")}
                      </dt>
                      <dd className="text-title-3-semibold text-text-primary tabular-nums">
                        {formatNumber(guild.channelCount)}
                      </dd>
                    </div>
                    <div className="flex flex-col gap-1 rounded-2xl bg-background-secondary-default px-3 py-2.5">
                      <dt className="flex items-center gap-1.5 text-caption-1-regular text-text-tertiary">
                        <RiShieldUserLine className="size-3.5" aria-hidden />
                        {t("guilds.roles")}
                      </dt>
                      <dd className="text-title-3-semibold text-text-primary tabular-nums">
                        {formatNumber(guild.roleCount)}
                      </dd>
                    </div>
                    <div className="flex flex-col gap-1 rounded-2xl bg-background-secondary-default px-3 py-2.5">
                      <dt className="flex items-center gap-1.5 text-caption-1-regular text-text-tertiary">
                        <RiErrorWarningLine className="size-3.5" aria-hidden />
                        {t("guilds.errors")}
                      </dt>
                      <dd className="text-title-3-semibold text-text-primary tabular-nums">
                        {formatNumber(guild.errors)}
                      </dd>
                    </div>
                  </dl>

                  <div className="flex flex-col gap-2">
                    <p className="text-caption-1-semibold tracking-wide text-text-tertiary uppercase">
                      {t("guilds.usageTitle")}
                    </p>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-body-2-regular text-text-secondary">
                      <span>
                        {t("overview.slash")}: <span className="text-text-primary tabular-nums">{formatNumber(guild.slash)}</span>
                      </span>
                      <span>
                        {t("overview.text")}: <span className="text-text-primary tabular-nums">{formatNumber(guild.text)}</span>
                      </span>
                      <span>
                        {t("guilds.lastUsed")}:{" "}
                        <span className="text-text-primary">{guild.lastUsedAt ? formatRelative(guild.lastUsedAt) : t("common.never")}</span>
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-5 gap-y-1 border-t border-separator-border pt-3 text-caption-1-regular text-text-tertiary">
                    <span className="inline-flex items-center gap-1.5">
                      <RiTimeLine className="size-3.5" aria-hidden />
                      {t("guilds.joined")}: {guild.joinedAt ? formatDate(guild.joinedAt, { dateStyle: "medium" }) : "—"}
                    </span>
                    <span>
                      {t("guilds.created")}: {guild.createdAt ? formatDate(guild.createdAt, { dateStyle: "medium" }) : "—"}
                    </span>
                    {guild.ownerId ? (
                      <span className="tabular-nums" dir="ltr">
                        {t("guilds.owner")}: {guild.ownerId}
                      </span>
                    ) : null}
                  </div>
                </Card>
              ))}
            </div>
          )}
        </>
      ) : null}
    </>
  );
}
