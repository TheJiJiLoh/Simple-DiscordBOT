export interface BotSystemInfo {
  node: string;
  platform: string;
  memoryRss: number;
  memoryHeapUsed: number;
  memoryHeapTotal: number;
  processUptime: number;
  pid: number;
  botVersion: string;
}

export interface BotSummary {
  ready: boolean;
  user: { id: string; tag: string; username: string | null; avatar: string | null } | null;
  uptimeMs: number | null;
  readyAt: number | null;
  createdAt: number | null;
  ping: number | null;
  status: string;
  guildCount: number;
  memberCount: number;
  channelCount: number;
  commandCount: number;
  system: BotSystemInfo;
}

export interface Presence {
  status: "online" | "idle" | "dnd" | "invisible";
  /** Discord custom status text shown under the bot's name. */
  customStatus: string;
  /** Regular Discord activity type (playing/listening/watching/competing). */
  activityType: "playing" | "listening" | "watching" | "competing";
  /** Regular Discord activity text; empty means no activity. */
  activityText: string;
  /** Epoch ms when the custom status and activity auto-clear; null means never. */
  expiresAt: number | null;
}

export interface CommandUsage {
  count: number;
  slash: number;
  text: number;
  errors: number;
  custom: boolean;
  lastUsedAt: number | null;
}

export interface SeriesPoint {
  date: string;
  commands: number;
  slash: number;
  text: number;
  errors: number;
  moderation: number;
}

export interface Totals {
  commands: number;
  slash: number;
  text: number;
  errors: number;
  moderation: number;
  errorsToday?: number;
}

export interface CommandStat {
  name: string;
  count: number;
  slash: number;
  text: number;
  errors: number;
  custom: boolean;
  lastUsedAt: number | null;
  periodCount?: number;
}

export interface ModerationAction {
  id: string;
  action: string;
  code: string;
  guildId: string | null;
  guildName: string | null;
  moderatorId: string | null;
  moderatorTag: string | null;
  target: string | null;
  targetId: string | null;
  reason: string | null;
  extra: string | null;
  createdAt: number;
}

export interface RecentCommand {
  name: string;
  type: "slash" | "text" | "error";
  guildId: string | null;
  userId: string | null;
  at: number;
  guildName?: string | null;
}

export interface CategoryCount {
  category: string;
  count: number;
}

export interface GuildSummary {
  id: string;
  name: string;
  icon: string | null;
  memberCount: number;
  channelCount: number;
  roleCount: number;
  ownerId: string | null;
  createdAt: number | null;
  joinedAt: number | null;
  description: string | null;
  premiumTier: number;
  commands: number;
  slash: number;
  text: number;
  errors: number;
  lastUsedAt: number | null;
}

export interface OverviewData {
  generatedAt: number;
  bot: BotSummary;
  presence: Presence;
  totals: Totals;
  today: { date: string; commands: number; slash: number; text: number; errors: number; moderation: number };
  period: Totals;
  previous: Totals;
  days: number;
  series: SeriesPoint[];
  hourly: { hour: number; commands: number }[];
  pingHistory: { at: number; value: number }[];
  topCommands: CommandStat[];
  topGuilds: GuildSummary[];
  categories: CategoryCount[];
  recentModeration: ModerationAction[];
  recentCommands: RecentCommand[];
  counts: {
    guilds: number;
    members: number;
    customCommands: number;
    warnings: number;
    reminders: number;
    commands: number;
    trackedCommands: number;
  };
}

export interface AnalyticsData {
  generatedAt: number;
  since: number;
  days: number;
  totals: Totals;
  today: { date: string; commands: number; slash: number; text: number; errors: number; moderation: number };
  period: Totals;
  previous: Totals;
  series: SeriesPoint[];
  hourly: { hour: number; commands: number }[];
  commands: CommandStat[];
  byGuild: {
    guildId: string;
    name: string | null;
    icon: string | null;
    memberCount: number | null;
    commands: number;
    slash: number;
    text: number;
    errors: number;
    lastUsedAt: number | null;
  }[];
  categories: CategoryCount[];
  pingHistory: { at: number; value: number }[];
  bot: BotSummary;
}

export interface CommandListEntry {
  name: string;
  description: string;
  category: string;
  type: "slash" | "custom";
  options: number;
  usage: CommandUsage;
}

export interface BotData {
  bot: BotSummary;
  presence: Presence;
  commands: CommandListEntry[];
  limits: { customStatusMax: number; activityTextMax: number };
}

export interface AuthState {
  authenticated: boolean;
  configured: boolean;
  botReady: boolean;
}

export interface CustomCommand {
  name: string;
  response: string;
  usage?: CommandUsage;
}

export interface WarningEntry {
  id: number;
  moderatorId: string;
  reason: string;
  createdAt: number;
  moderator?: { id: string; tag: string; avatar: string | null } | null;
}

export interface WarningGroup {
  guildId: string;
  guildName: string | null;
  guildIcon: string | null;
  userId: string;
  user: { id: string; tag: string; avatar: string | null } | null;
  entries: WarningEntry[];
}

export interface WarningsData {
  total: number;
  groups: WarningGroup[];
}

export interface ReminderEntry {
  id: number;
  message: string;
  dueAt: number;
  createdAt: number;
  userId: string;
  userName: string | null;
  channelId: string;
  channelName: string | null;
  guildId: string | null;
  guildName: string | null;
}

export interface ModerationData {
  total: number;
  actions: ModerationAction[];
}
