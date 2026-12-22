"use client";

import { useState, type FormEvent } from "react";
import {
  RiLockPasswordLine,
  RiRobot2Fill,
  RiErrorWarningLine,
  RiEyeLine,
  RiEyeOffLine,
  RiShieldCheckLine,
} from "@remixicon/react";
import { Button } from "@/components/base/buttons/button";
import { Input } from "@/components/base/input/input";
import { ThemeToggle } from "@/components/application/theme/theme-toggle";
import { useI18n } from "@/i18n";
import { ApiError, apiFetch } from "@/lib/api";
import { LanguageSwitcher } from "./language-switcher";

export function LoginView({
  configured,
  onSuccess,
}: {
  configured: boolean;
  onSuccess: () => void;
}) {
  const { t } = useI18n();
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!password || pending) return;
    setPending(true);
    setError(null);
    try {
      await apiFetch("/auth/login", { method: "POST", body: { password } });
      setPassword("");
      onSuccess();
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.code === "invalid_password") setError(t("login.invalid"));
        else if (err.code === "too_many_attempts")
          setError(t("login.locked", { seconds: err.retryAfter ?? 60 }));
        else setError(t("login.errorGeneric"));
      } else {
        setError(t("login.errorGeneric"));
      }
    } finally {
      setPending(false);
    }
  };

  return (
    <div className="relative flex min-h-dvh flex-col overflow-hidden bg-background-full">
      <div
        aria-hidden
        className="pointer-events-none absolute -top-40 start-1/2 size-[520px] -translate-x-1/2 rounded-full bg-accent-500/10 blur-3xl"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute -bottom-48 end-[-120px] size-[440px] rounded-full bg-chart-1/10 blur-3xl"
      />

      <header className="relative z-10 flex items-center justify-between gap-3 px-4 py-4 sm:px-8">
        <span className="inline-flex items-center gap-2.5">
          <span className="flex size-9 items-center justify-center rounded-xl bg-gradient-to-br from-accent-400 to-accent-600 text-text-white shadow-xs">
            <RiRobot2Fill className="size-5" aria-hidden />
          </span>
          <span className="flex flex-col">
            <span className="text-body-semibold text-text-primary">{t("brand.name")}</span>
            <span className="text-caption-1-regular text-text-tertiary">{t("brand.subtitle")}</span>
          </span>
        </span>
        <div className="flex items-center gap-2">
          <LanguageSwitcher />
          <ThemeToggle appearance="segmented" size="small" />
        </div>
      </header>

      <main className="relative z-10 flex flex-1 items-center justify-center px-4 py-10">
        <div className="w-full max-w-[420px] rounded-3xl border border-border-button-default bg-background-primary-default p-6 shadow-card sm:p-8">
          {!configured ? (
            <div className="flex flex-col items-start gap-4">
              <span className="flex size-11 items-center justify-center rounded-2xl bg-status-yellow-background text-status-yellow-text">
                <RiErrorWarningLine className="size-5" aria-hidden />
              </span>
              <div className="flex flex-col gap-1.5">
                <h1 className="text-title-2-semibold text-text-primary">{t("login.notConfiguredTitle")}</h1>
                <p className="text-body-regular text-text-secondary">{t("login.notConfiguredBody")}</p>
              </div>
              <pre className="w-full overflow-x-auto rounded-xl border border-border-button-default bg-background-secondary-default px-3 py-2.5 text-caption-1-medium text-text-primary">
                <code>{"DASHBOARD_PASSWORD=your-strong-password\nDASHBOARD_SESSION_SECRET=random-string"}</code>
              </pre>
              <p className="text-body-2-regular text-text-tertiary">{t("login.notConfiguredHint")}</p>
            </div>
          ) : (
            <form onSubmit={submit} className="flex flex-col gap-6">
              <div className="flex flex-col items-start gap-3">
                <span className="flex size-12 items-center justify-center rounded-2xl bg-gradient-to-br from-accent-400 to-accent-600 text-text-white shadow-xs">
                  <RiRobot2Fill className="size-6" aria-hidden />
                </span>
                <div className="flex flex-col gap-1.5">
                  <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-background-secondary-default px-2.5 py-1 text-caption-1-medium text-text-secondary">
                    <RiShieldCheckLine className="size-3.5" aria-hidden />
                    {t("login.badge")}
                  </span>
                  <h1 className="text-title-1-semibold text-text-primary">{t("login.title")}</h1>
                  <p className="text-body-regular text-text-secondary">{t("login.subtitle")}</p>
                </div>
              </div>

              <div className="flex flex-col gap-3">
                <Input
                  label={t("login.passwordLabel")}
                  placeholder={t("login.passwordPlaceholder")}
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(value) => {
                    setPassword(value);
                    if (error) setError(null);
                  }}
                  leadingIcon={RiLockPasswordLine}
                  trailingAddon={
                    <button
                      type="button"
                      onClick={() => setShowPassword((value) => !value)}
                      aria-label={showPassword ? t("login.hidePassword") : t("login.showPassword")}
                      className="me-1 flex size-8 cursor-pointer items-center justify-center rounded-lg text-foreground-icon-secondary outline-none transition-colors hover:bg-background-secondary-hover hover:text-foreground-icon-primary focus-visible:ring-2 focus-visible:ring-border-focus-ring"
                    >
                      {showPassword ? (
                        <RiEyeOffLine className="size-4" aria-hidden />
                      ) : (
                        <RiEyeLine className="size-4" aria-hidden />
                      )}
                    </button>
                  }
                  autoComplete="current-password"
                  autoFocus
                  isInvalid={Boolean(error)}
                  isDisabled={pending}
                />
                {error ? (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-xl border border-border-error-default bg-background-tertiary-error px-3 py-2 text-body-2-medium text-text-error-primary"
                  >
                    <RiErrorWarningLine className="mt-0.5 size-4 shrink-0" aria-hidden />
                    <span>{error}</span>
                  </div>
                ) : null}
                <Button
                  type="submit"
                  size="medium"
                  className="mt-1 w-full"
                  disabled={!password || pending}
                  leadingIcon={pending ? undefined : RiLockPasswordLine}
                >
                  {pending ? t("login.signingIn") : t("login.submit")}
                </Button>
              </div>

              <p className="border-t border-separator-border pt-4 text-center text-caption-1-regular text-text-tertiary">
                {t("login.footer")}
              </p>
            </form>
          )}
        </div>
      </main>
    </div>
  );
}
