"use client";

import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useI18n } from "@/i18n";
import { formatShortDate } from "@/lib/format";
import type { CategoryCount, SeriesPoint } from "@/lib/types";
import { EmptyState } from "./ui";
import { RiPieChartLine } from "@remixicon/react";

const CHART_COLORS = [
  "var(--color-chart-1)",
  "var(--color-chart-2)",
  "var(--color-chart-3)",
  "var(--color-chart-4)",
  "var(--color-chart-5)",
  "var(--color-chart-6)",
  "var(--color-chart-7)",
  "var(--color-chart-8)",
  "var(--color-chart-9)",
];

const axisTick = { fontSize: 12, fill: "var(--color-text-tertiary)" };
const tooltipStyle = {
  borderRadius: 12,
  border: "1px solid var(--color-border-button-default)",
  backgroundColor: "var(--color-background-primary-default)",
  color: "var(--color-text-primary)",
  fontSize: 12,
  boxShadow: "var(--shadow-dropdown, 0 8px 24px rgba(0,0,0,0.12))",
};
const tooltipLabelStyle = { color: "var(--color-text-primary)", fontWeight: 600, marginBottom: 4 };
const tooltipItemStyle = { color: "var(--color-text-secondary)", padding: 0 };

export function ActivityAreaChart({ data, height = 260 }: { data: SeriesPoint[]; height?: number }) {
  const { t } = useI18n();
  const chartData = data.map((point) => ({
    ...point,
    label: formatShortDate(point.date),
  }));

  return (
    <div style={{ height }} className="w-full min-w-0">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={chartData} margin={{ top: 8, right: 8, bottom: 0, left: -18 }}>
          <defs>
            <linearGradient id="commandsFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--color-chart-6)" stopOpacity={0.32} />
              <stop offset="100%" stopColor="var(--color-chart-6)" stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke="var(--color-separator-border)" strokeDasharray="3 3" vertical={false} />
          <XAxis
            dataKey="label"
            tickLine={false}
            axisLine={false}
            tickMargin={10}
            minTickGap={18}
            tick={axisTick}
          />
          <YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={axisTick} width={46} />
          <Tooltip
            contentStyle={tooltipStyle}
            labelStyle={tooltipLabelStyle}
            itemStyle={tooltipItemStyle}
            cursor={{ stroke: "var(--color-chart-track)", strokeWidth: 1 }}
            formatter={(value, name) => [
              Number(value).toLocaleString(),
              name === "commands" ? t("overview.activityCommands") : t("overview.activityErrors"),
            ]}
          />
          <Area
            type="monotone"
            dataKey="commands"
            stroke="var(--color-chart-6)"
            strokeWidth={2}
            fill="url(#commandsFill)"
            activeDot={{ r: 4, strokeWidth: 2, stroke: "var(--color-background-primary-default)" }}
            animationDuration={500}
          />
          <Area
            type="monotone"
            dataKey="errors"
            stroke="var(--color-chart-3)"
            strokeWidth={2}
            fill="transparent"
            strokeDasharray="4 4"
            dot={false}
            animationDuration={500}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

export function HourlyBarChart({
  data,
  height = 220,
}: {
  data: { hour: number; commands: number }[];
  height?: number;
}) {
  const { formatNumber } = useI18n();
  const chartData = data.map((point) => ({
    ...point,
    label: `${String(point.hour).padStart(2, "0")}:00`,
  }));
  const max = Math.max(1, ...data.map((point) => point.commands));

  return (
    <div style={{ height }} className="w-full min-w-0">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={chartData} margin={{ top: 8, right: 8, bottom: 0, left: -18 }} barCategoryGap="20%">
          <CartesianGrid stroke="var(--color-separator-border)" strokeDasharray="3 3" vertical={false} />
          <XAxis
            dataKey="label"
            tickLine={false}
            axisLine={false}
            tickMargin={10}
            interval={3}
            tick={axisTick}
          />
          <YAxis allowDecimals={false} domain={[0, Math.ceil(max * 1.15)]} tickLine={false} axisLine={false} tick={axisTick} width={46} />
          <Tooltip
            contentStyle={tooltipStyle}
            labelStyle={tooltipLabelStyle}
            itemStyle={tooltipItemStyle}
            cursor={{ fill: "var(--color-chart-track)", opacity: 0.45 }}
            formatter={(value) => [formatNumber(Number(value)), ""]}
          />
          <Bar dataKey="commands" radius={[4, 4, 0, 0]} animationDuration={450}>
            {chartData.map((point) => (
              <Cell
                key={point.hour}
                fill={point.commands === max && max > 0 ? "var(--color-chart-6)" : "var(--color-chart-4)"}
              />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function CategoryDonut({
  data,
  emptyLabel,
  height = 220,
}: {
  data: CategoryCount[];
  emptyLabel: string;
  height?: number;
}) {
  const { formatNumber } = useI18n();
  if (!data.length) {
    return <EmptyState icon={RiPieChartLine} title={emptyLabel} className="py-8" />;
  }
  const total = data.reduce((sum, item) => sum + item.count, 0);

  return (
    <div className="flex flex-col items-center gap-4 sm:flex-row">
      <div style={{ height, width: 200 }} className="relative shrink-0">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={data}
              dataKey="count"
              nameKey="category"
              innerRadius="62%"
              outerRadius="92%"
              paddingAngle={2}
              stroke="none"
              animationDuration={450}
            >
              {data.map((item, index) => (
                <Cell key={item.category} fill={CHART_COLORS[index % CHART_COLORS.length]} />
              ))}
            </Pie>
            <Tooltip
              contentStyle={tooltipStyle}
              labelStyle={tooltipLabelStyle}
              itemStyle={tooltipItemStyle}
              formatter={(value, name) => [formatNumber(Number(value)), name]}
            />
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-title-2-semibold text-text-primary tabular-nums">{formatNumber(total)}</span>
        </div>
      </div>
      <ul className="flex min-w-0 flex-1 flex-col gap-2 self-stretch justify-center">
        {data.map((item, index) => (
          <li key={item.category} className="flex items-center justify-between gap-3">
            <span className="flex min-w-0 items-center gap-2">
              <span
                className="size-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: CHART_COLORS[index % CHART_COLORS.length] }}
                aria-hidden
              />
              <span className="truncate text-body-2-medium text-text-secondary">{item.category}</span>
            </span>
            <span className="shrink-0 text-body-2-medium text-text-primary tabular-nums">
              {formatNumber(item.count)}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function PingSparkline({ data, height = 44 }: { data: { at: number; value: number }[]; height?: number }) {
  if (data.length < 2) return <div style={{ height }} />;
  return (
    <div style={{ height }} className="w-full min-w-0">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 2, right: 0, bottom: 0, left: 0 }}>
          <defs>
            <linearGradient id="pingFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--color-chart-1)" stopOpacity={0.3} />
              <stop offset="100%" stopColor="var(--color-chart-1)" stopOpacity={0} />
            </linearGradient>
          </defs>
          <Area
            type="monotone"
            dataKey="value"
            stroke="var(--color-chart-1)"
            strokeWidth={2}
            fill="url(#pingFill)"
            dot={false}
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
