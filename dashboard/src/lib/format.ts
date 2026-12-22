import type { ChipColor } from "@/components/base/badges/chip";

/** "2d 4h 12m 30s", "4h 12m 30s", "12m 30s", "30s" */
export function formatDuration(ms: number | null | undefined): string {
  if (ms === null || ms === undefined || !Number.isFinite(ms) || ms < 0) return "—";
  const totalSeconds = Math.floor(ms / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const parts: string[] = [];
  if (days) parts.push(`${days}d`);
  if (hours || days) parts.push(`${hours}h`);
  if (minutes || hours || days) parts.push(`${minutes}m`);
  parts.push(`${seconds}s`);
  return parts.join(" ");
}

export function formatBytes(bytes: number | null | undefined): string {
  if (bytes === null || bytes === undefined || !Number.isFinite(bytes)) return "—";
  const units = ["B", "KB", "MB", "GB"];
  let value = Math.abs(bytes);
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${value.toFixed(value >= 100 || unit === 0 ? 0 : 1)} ${units[unit]}`;
}

export function formatShortDate(dateKey: string): string {
  // dateKey is YYYY-MM-DD (local host date)
  const [, month, day] = dateKey.split("-");
  return `${Number(month)}/${Number(day)}`;
}

export function formatHour(hour: number): string {
  return `${String(hour).padStart(2, "0")}:00`;
}

export function computeDelta(current: number, previous: number): { label: string; color: ChipColor } | null {
  if (previous === 0 && current === 0) return null;
  if (previous === 0) return { label: "NEW", color: "neutral" };
  const change = ((current - previous) / previous) * 100;
  const rounded = Math.round(change * 10) / 10;
  if (rounded === 0) return { label: "0%", color: "neutral" };
  return { label: `${rounded > 0 ? "+" : ""}${rounded}%`, color: rounded > 0 ? "lime" : "rose" };
}

export function initials(name: string | null | undefined): string {
  if (!name) return "?";
  const clean = name.replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  if (!clean) return "?";
  return clean.slice(0, 2).toUpperCase();
}

export function actionColor(code: string): ChipColor {
  switch (code) {
    case "warn":
      return "yellow";
    case "timeout":
      return "orange";
    case "kick":
    case "ban":
      return "rose";
    case "untimeout":
    case "unban":
    case "rmwarn":
      return "lime";
    case "clear":
      return "blue";
    default:
      return "neutral";
  }
}

/** Formats a byte usage ratio for progress bars. */
export function ratio(value: number, total: number): number {
  if (!Number.isFinite(value) || !Number.isFinite(total) || total <= 0) return 0;
  return Math.max(0, Math.min(100, (value / total) * 100));
}
