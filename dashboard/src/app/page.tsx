"use client";

import { useCallback, useEffect, useState } from "react";
import { Spinner } from "@/components/base/spinner/spinner";
import { LoginView } from "@/components/dashboard/login";
import { isViewKey, type ViewKey } from "@/components/dashboard/nav";
import { AppShell } from "@/components/dashboard/shell";
import { ErrorState } from "@/components/dashboard/ui";
import { AnalyticsView } from "@/components/dashboard/views/analytics";
import { BotView } from "@/components/dashboard/views/bot";
import { CustomCommandsView } from "@/components/dashboard/views/custom-commands";
import { GuildsView } from "@/components/dashboard/views/guilds";
import { ModerationView } from "@/components/dashboard/views/moderation";
import { OverviewView } from "@/components/dashboard/views/overview";
import { RemindersView } from "@/components/dashboard/views/reminders";
import { SystemView } from "@/components/dashboard/views/system";
import { apiFetch } from "@/lib/api";
import { useApi } from "@/lib/hooks";
import type { AuthState } from "@/lib/types";

function readHashView(): ViewKey {
  if (typeof window === "undefined") return "overview";
  const raw = window.location.hash.replace(/^#\/?/, "").split(/[/?]/)[0];
  return isViewKey(raw) ? raw : "overview";
}

export default function Page() {
  const { data: auth, error, refresh } = useApi<AuthState>("/auth/me", { live: false });
  // Manual overrides let login/logout update the UI immediately while /auth/me refreshes.
  const [authOverride, setAuthOverride] = useState<boolean | null>(null);
  const [view, setView] = useState<ViewKey>("overview");
  const authed = authOverride ?? (auth ? auth.authenticated : null);

  useEffect(() => {
    const sync = () => setView(readHashView());
    sync();
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, []);

  useEffect(() => {
    const onUnauthorized = () => {
      setAuthOverride(false);
      refresh();
    };
    window.addEventListener("botdash:unauthorized", onUnauthorized);
    return () => window.removeEventListener("botdash:unauthorized", onUnauthorized);
  }, [refresh]);

  const navigate = useCallback((next: ViewKey) => {
    setView(next);
    if (window.location.hash !== `#/${next}`) window.location.hash = `/${next}`;
    window.scrollTo({ top: 0 });
  }, []);

  const handleLogout = useCallback(async () => {
    try {
      await apiFetch("/auth/logout", { method: "POST" });
    } catch {
      // Clear the UI regardless; the cookie may already be gone.
    }
    setAuthOverride(false);
    refresh();
  }, [refresh]);

  if (authed === null) {
    if (error) {
      return (
        <div className="flex min-h-dvh items-center justify-center bg-background-full px-4">
          <div className="w-full max-w-md">
            <ErrorState error={error} onRetry={refresh} />
          </div>
        </div>
      );
    }
    return (
      <div className="flex min-h-dvh items-center justify-center bg-background-full">
        <Spinner size="md" aria-label="Loading" />
      </div>
    );
  }

  if (!authed) {
    return (
      <LoginView
        configured={auth?.configured ?? false}
        onSuccess={() => {
          setAuthOverride(true);
          refresh();
        }}
      />
    );
  }

  return (
    <AppShell view={view} onNavigate={navigate} onLogout={handleLogout}>
      {view === "overview" ? <OverviewView onNavigate={navigate} /> : null}
      {view === "analytics" ? <AnalyticsView /> : null}
      {view === "bot" ? <BotView /> : null}
      {view === "guilds" ? <GuildsView /> : null}
      {view === "custom" ? <CustomCommandsView /> : null}
      {view === "moderation" ? <ModerationView /> : null}
      {view === "reminders" ? <RemindersView /> : null}
      {view === "system" ? <SystemView /> : null}
    </AppShell>
  );
}
