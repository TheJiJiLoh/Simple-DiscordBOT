"use client";

import type { ComponentType, ReactNode } from "react";
import { RiErrorWarningLine, RiRefreshLine } from "@remixicon/react";
import { Button } from "@/components/base/buttons/button";
import { Chip, type ChipColor } from "@/components/base/badges/chip";
import { StatusDot } from "@/components/base/badges/status-dot";
import { Modal, ModalBody, ModalFooter, ModalHeader } from "@/components/base/modal/modal";
import { Skeleton } from "@/components/base/skeleton/skeleton";
import { Spinner } from "@/components/base/spinner/spinner";
import { cx } from "@/utils/cx";
import { ApiError } from "@/lib/api";
import { useI18n } from "@/i18n";

type IconType = ComponentType<{ className?: string; "aria-hidden"?: boolean | "true" | "false" }>;

export function Card({
  children,
  className,
  ...props
}: { children: ReactNode; className?: string } & Omit<React.HTMLAttributes<HTMLElement>, "children" | "className">) {
  return (
    <section
      className={cx("rounded-3xl border border-border-button-default bg-background-primary-default", className)}
      {...props}
    >
      {children}
    </section>
  );
}

export function PageHeader({
  title,
  subtitle,
  actions,
}: {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
}) {
  return (
    <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="flex min-w-0 flex-col gap-1">
        <h1 className="text-title-1-semibold text-text-primary">{title}</h1>
        {subtitle ? <p className="text-body-regular text-text-secondary">{subtitle}</p> : null}
      </div>
      {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
    </header>
  );
}

export function SectionHeader({
  title,
  subtitle,
  action,
  className,
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cx("flex flex-wrap items-start justify-between gap-3", className)}>
      <div className="flex min-w-0 flex-col gap-0.5">
        <h2 className="text-title-3-semibold text-text-primary">{title}</h2>
        {subtitle ? <p className="text-body-2-regular text-text-secondary">{subtitle}</p> : null}
      </div>
      {action ? <div className="flex shrink-0 items-center gap-2">{action}</div> : null}
    </div>
  );
}

export function IconTile({
  icon: Icon,
  className,
  tone = "neutral",
}: {
  icon: IconType;
  className?: string;
  tone?: "neutral" | "accent" | "success" | "danger" | "warning";
}) {
  const tones: Record<string, string> = {
    neutral: "bg-background-secondary-default text-foreground-icon-primary",
    accent: "bg-accent-50 text-accent-600",
    success: "bg-notification-success-background text-notification-success-foreground",
    danger: "bg-notification-error-background text-notification-error-foreground",
    warning: "bg-status-yellow-background text-status-yellow-text",
  };
  return (
    <span
      className={cx(
        "flex size-10 shrink-0 items-center justify-center rounded-2xl",
        tones[tone],
        className,
      )}
    >
      <Icon className="size-5" aria-hidden />
    </span>
  );
}

export function TrendChip({ label, color }: { label: string; color: ChipColor }) {
  return (
    <Chip variant="bold" color={color} className="tabular-nums">
      {label}
    </Chip>
  );
}

export function MetricCard({
  label,
  value,
  icon,
  hint,
  delta,
  tone,
}: {
  label: string;
  value: ReactNode;
  icon: IconType;
  hint?: ReactNode;
  delta?: { label: string; color: ChipColor } | null;
  tone?: "neutral" | "accent" | "success" | "danger" | "warning";
}) {
  return (
    <Card className="flex flex-col gap-4 p-5">
      <div className="flex items-start justify-between gap-3">
        <p className="text-body-2-medium text-text-secondary">{label}</p>
        <IconTile icon={icon} tone={tone} className="size-9 rounded-xl" />
      </div>
      <div className="flex flex-col gap-1.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-title-1-semibold text-text-primary tabular-nums">{value}</span>
          {delta ? <TrendChip label={delta.label} color={delta.color} /> : null}
        </div>
        {hint ? <div className="text-body-2-regular text-text-tertiary">{hint}</div> : null}
      </div>
    </Card>
  );
}

export function EmptyState({
  icon: Icon,
  title,
  hint,
  className,
}: {
  icon?: IconType;
  title: string;
  hint?: string;
  className?: string;
}) {
  return (
    <div className={cx("flex flex-col items-center justify-center gap-2 px-6 py-10 text-center", className)}>
      {Icon ? (
        <span className="mb-1 flex size-11 items-center justify-center rounded-2xl bg-background-secondary-default text-foreground-icon-secondary">
          <Icon className="size-5" aria-hidden />
        </span>
      ) : null}
      <p className="text-body-medium text-text-secondary">{title}</p>
      {hint ? <p className="max-w-sm text-body-2-regular text-text-tertiary">{hint}</p> : null}
    </div>
  );
}

export function errorMessage(error: ApiError | null, t: ReturnType<typeof useI18n>["t"]): string {
  if (!error) return "";
  if (error.status === 0) return t("common.errorNetwork");
  if (error.status === 401) return t("common.errorUnauthorized");
  return t("common.errorGeneric");
}

export function ErrorState({ error, onRetry }: { error: ApiError; onRetry: () => void }) {
  const { t } = useI18n();
  return (
    <Card className="flex flex-col items-center justify-center gap-3 px-6 py-10 text-center">
      <span className="flex size-11 items-center justify-center rounded-2xl bg-notification-error-background text-notification-error-foreground">
        <RiErrorWarningLine className="size-5" aria-hidden />
      </span>
      <p className="text-body-medium text-text-primary">{errorMessage(error, t)}</p>
      <Button variant="secondary" size="small" leadingIcon={RiRefreshLine} onClick={onRetry}>
        {t("common.retry")}
      </Button>
    </Card>
  );
}

export function LoadingBlock({ rows = 3, className }: { rows?: number; className?: string }) {
  return (
    <div className={cx("flex flex-col gap-3", className)} aria-busy="true">
      {Array.from({ length: rows }, (_, index) => (
        <Skeleton key={index} shape="rect" className="h-10 w-full rounded-xl" />
      ))}
    </div>
  );
}

export function CardSkeleton({ className }: { className?: string }) {
  return (
    <Card className={cx("flex flex-col gap-3 p-5", className)} aria-busy="true">
      <Skeleton shape="text" className="h-3.5 w-24" />
      <Skeleton shape="rect" className="h-8 w-32 rounded-lg" />
      <Skeleton shape="text" className="h-3 w-40" />
    </Card>
  );
}

export function LoadingCards({ count = 4 }: { count?: number }) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {Array.from({ length: count }, (_, index) => (
        <CardSkeleton key={index} />
      ))}
    </div>
  );
}

export function StatusPill({ online, label }: { online: boolean; label: string }) {
  return (
    <span className="inline-flex items-center gap-2 rounded-full border border-border-button-default bg-background-primary-default px-3 py-1">
      <StatusDot color={online ? "green" : "yellow"} />
      <span className="text-body-2-medium text-text-secondary">{label}</span>
    </span>
  );
}

export function SpinnerBlock({ label }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-2 py-8 text-body-2-regular text-text-secondary">
      <Spinner size="sm" aria-hidden />
      {label ? <span>{label}</span> : null}
    </div>
  );
}

export function ConfirmDialog({
  isOpen,
  onOpenChange,
  title,
  description,
  children,
  confirmLabel,
  cancelLabel,
  onConfirm,
  isPending = false,
  tone = "danger",
}: {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  children?: ReactNode;
  confirmLabel: string;
  cancelLabel: string;
  onConfirm: () => void;
  isPending?: boolean;
  tone?: "danger" | "primary";
}) {
  return (
    <Modal isOpen={isOpen} onOpenChange={onOpenChange} size="sm">
      <ModalHeader title={title} description={description} />
      {children ? <ModalBody>{children}</ModalBody> : null}
      <ModalFooter>
        <Button variant="secondary" onClick={() => onOpenChange(false)} disabled={isPending}>
          {cancelLabel}
        </Button>
        <Button variant={tone === "danger" ? "danger" : "primary"} onClick={onConfirm} disabled={isPending}>
          {isPending ? <Spinner size="xs" aria-hidden className="me-1" /> : null}
          {confirmLabel}
        </Button>
      </ModalFooter>
    </Modal>
  );
}

export function InlineError({ message }: { message: string }) {
  return (
    <div
      role="alert"
      className="flex items-start gap-2 rounded-xl border border-border-error-default bg-background-tertiary-error px-3 py-2 text-body-2-medium text-text-error-primary"
    >
      <RiErrorWarningLine className="mt-0.5 size-4 shrink-0" aria-hidden />
      <span>{message}</span>
    </div>
  );
}
