import type { BotSummary } from "./types";

type LiveListener = (topics: string[]) => void;
type MetricsListener = () => void;

const listeners = new Set<LiveListener>();
const metricsListeners = new Set<MetricsListener>();
let source: EventSource | null = null;
let reconnectTimer: ReturnType<typeof setTimeout> | undefined;
let hasConnected = false;
let latestBot: BotSummary | null = null;

function hasSubscribers() {
  return listeners.size > 0 || metricsListeners.size > 0;
}

function closeIfIdle() {
  if (hasSubscribers()) return;
  clearTimeout(reconnectTimer);
  hasConnected = false;
  latestBot = null;
  if (source) {
    source.close();
    source = null;
  }
}

function ensureConnected() {
  if (typeof window === "undefined" || typeof EventSource === "undefined") return;
  if (source) return;

  const next = new EventSource("/api/events", { withCredentials: true });
  source = next;

  next.addEventListener("change", (event) => {
    let topics: string[] = [];
    try {
      const payload = JSON.parse((event as MessageEvent).data) as { topics?: unknown };
      if (Array.isArray(payload?.topics)) topics = payload.topics.map(String);
    } catch {
      // Ignore malformed payloads and still refresh listeners.
    }
    listeners.forEach((listener) => listener(topics));
  });

  next.addEventListener("metrics", (event) => {
    try {
      const payload = JSON.parse((event as MessageEvent).data) as { bot?: BotSummary | null };
      if (!payload?.bot) return;
      latestBot = payload.bot;
      metricsListeners.forEach((listener) => listener());
    } catch {
      // Ignore malformed payloads.
    }
  });

  next.addEventListener("ready", () => {
    // The first "ready" fires on initial load; later ones mean the stream reconnected.
    if (hasConnected) {
      listeners.forEach((listener) => listener(["ready"]));
    }
    hasConnected = true;
  });

  next.onerror = () => {
    // EventSource reconnects on its own unless it has been closed permanently.
    if (next.readyState === EventSource.CLOSED) {
      if (source === next) source = null;
      hasConnected = false;
      if (hasSubscribers()) {
        clearTimeout(reconnectTimer);
        reconnectTimer = setTimeout(ensureConnected, 3000);
      }
    }
  };
}

/** Subscribe to server-pushed change events; returns an unsubscribe function. */
export function subscribeLive(listener: LiveListener): () => void {
  listeners.add(listener);
  ensureConnected();
  return () => {
    listeners.delete(listener);
    closeIfIdle();
  };
}

/** Subscribe to the live bot metrics store (for useSyncExternalStore). */
export function subscribeMetrics(listener: MetricsListener): () => void {
  metricsListeners.add(listener);
  ensureConnected();
  return () => {
    metricsListeners.delete(listener);
    closeIfIdle();
  };
}

export function getMetricsSnapshot(): BotSummary | null {
  return latestBot;
}
