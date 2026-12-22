"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { ApiError, apiFetch } from "./api";
import { getMetricsSnapshot, subscribeLive, subscribeMetrics } from "./live";
import type { BotSummary } from "./types";

interface UseApiOptions {
  /** Poll interval in ms. Omit to disable polling. */
  refreshInterval?: number;
  /** Refresh automatically when the server pushes a change event (default true). */
  live?: boolean;
}

interface UseApiResult<T> {
  data: T | null;
  error: ApiError | null;
  loading: boolean;
  refreshing: boolean;
  refresh: () => void;
  setData: (updater: T | ((current: T | null) => T | null)) => void;
}

export function useApi<T>(path: string | null, options: UseApiOptions = {}): UseApiResult<T> {
  const { refreshInterval, live = true } = options;
  const [data, setDataState] = useState<T | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [loading, setLoading] = useState<boolean>(Boolean(path));
  const [refreshing, setRefreshing] = useState(false);
  const [nonce, setNonce] = useState(0);
  const [trackedPath, setTrackedPath] = useState<string | null>(path);
  const loadedPathRef = useRef<string | null>(null);

  // Reset to the loading state when the endpoint changes (adjusting state during render).
  if (trackedPath !== path) {
    setTrackedPath(path);
    setDataState(null);
    setError(null);
    setLoading(Boolean(path));
  }

  useEffect(() => {
    if (!path) return;
    const controller = new AbortController();
    let active = true;
    const isFirstForPath = loadedPathRef.current !== path;

    const load = async () => {
      if (!isFirstForPath) setRefreshing(true);
      try {
        const result = await apiFetch<T>(path, { signal: controller.signal });
        if (!active) return;
        loadedPathRef.current = path;
        setDataState(result);
        setError(null);
      } catch (err) {
        if (!active) return;
        if ((err as Error)?.name === "AbortError") return;
        const apiError = err instanceof ApiError ? err : new ApiError(0, "network_error");
        setError(apiError);
      } finally {
        if (active) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    };

    void load();

    let timer: ReturnType<typeof setInterval> | undefined;
    if (refreshInterval && refreshInterval > 0) {
      timer = setInterval(() => {
        if (document.visibilityState === "visible") void load();
      }, refreshInterval);
    }

    return () => {
      active = false;
      controller.abort();
      if (timer) clearInterval(timer);
    };
  }, [path, refreshInterval, nonce]);

  const refresh = useCallback(() => setNonce((value) => value + 1), []);
  const setData = useCallback((updater: T | ((current: T | null) => T | null)) => {
    setDataState((current) => (typeof updater === "function" ? (updater as (c: T | null) => T | null)(current) : updater));
  }, []);

  useEffect(() => {
    if (!live || !path) return;
    let pendingWhileHidden = false;

    const unsubscribe = subscribeLive(() => {
      if (document.visibilityState === "visible") {
        refresh();
      } else {
        pendingWhileHidden = true;
      }
    });

    const onVisibilityChange = () => {
      if (document.visibilityState === "visible" && pendingWhileHidden) {
        pendingWhileHidden = false;
        refresh();
      }
    };
    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      unsubscribe();
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [live, path, refresh]);

  return { data, error, loading, refreshing, refresh, setData };
}

/** Live bot/system metrics pushed every second (uptime, memory, ping, connection state). */
export function useLiveBot(): BotSummary | null {
  return useSyncExternalStore(subscribeMetrics, getMetricsSnapshot, () => null);
}

/** Re-renders on an interval so relative times stay fresh. */
export function useNow(intervalMs = 30_000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(timer);
  }, [intervalMs]);
  return now;
}
