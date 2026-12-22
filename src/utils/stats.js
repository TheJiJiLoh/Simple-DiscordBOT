const store = require('./store');
const { notifyChange } = require('./notifier');

const MAX_MODERATION_ENTRIES = 200;
const MAX_RECENT_COMMANDS = 100;
const MAX_PING_SAMPLES = 120;
const RETAIN_DAYS = 180;

function createEmptyState() {
    return {
        since: Date.now(),
        totals: { commands: 0, slash: 0, text: 0, errors: 0, moderation: 0 },
        daily: {},
        commands: {},
        guilds: {},
        hourly: Array.from({ length: 24 }, () => 0),
        moderation: [],
        recent: [],
    };
}

function normalizeState(raw) {
    const base = createEmptyState();
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return base;

    const state = { ...base, ...raw };
    state.totals = { ...base.totals, ...(raw.totals && typeof raw.totals === 'object' ? raw.totals : {}) };
    state.daily = raw.daily && typeof raw.daily === 'object' && !Array.isArray(raw.daily) ? raw.daily : {};
    state.commands = raw.commands && typeof raw.commands === 'object' && !Array.isArray(raw.commands) ? raw.commands : {};
    state.guilds = raw.guilds && typeof raw.guilds === 'object' && !Array.isArray(raw.guilds) ? raw.guilds : {};
    state.moderation = Array.isArray(raw.moderation) ? raw.moderation.slice(-MAX_MODERATION_ENTRIES) : [];
    state.recent = Array.isArray(raw.recent) ? raw.recent.slice(-MAX_RECENT_COMMANDS) : [];
    state.hourly = Array.isArray(raw.hourly) && raw.hourly.length === 24
        ? raw.hourly.map(value => Number(value) || 0)
        : base.hourly;
    if (!Number.isFinite(state.since)) state.since = Date.now();
    return state;
}

let state = normalizeState(store.readJson('stats', null));
let pingHistory = [];
let saveTimer = null;

function dayKey(date = new Date()) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
}

function emptyDay() {
    return { commands: 0, slash: 0, text: 0, errors: 0, moderation: 0, byCommand: {}, byGuild: {} };
}

function ensureDay(key = dayKey()) {
    if (!state.daily[key]) state.daily[key] = emptyDay();
    const day = state.daily[key];
    // Older or hand-edited data may miss fields.
    if (!day.byCommand) day.byCommand = {};
    if (!day.byGuild) day.byGuild = {};
    for (const field of ['commands', 'slash', 'text', 'errors', 'moderation']) {
        if (!Number.isFinite(day[field])) day[field] = 0;
    }
    return day;
}

function pruneDaily() {
    const cutoff = new Date();
    cutoff.setHours(12, 0, 0, 0);
    cutoff.setDate(cutoff.getDate() - RETAIN_DAYS);
    const cutoffKey = dayKey(cutoff);
    for (const key of Object.keys(state.daily)) {
        if (key < cutoffKey) delete state.daily[key];
    }
}

function scheduleSave() {
    if (saveTimer) return;
    saveTimer = setTimeout(() => {
        saveTimer = null;
        flush();
    }, 1500);
    if (typeof saveTimer.unref === 'function') saveTimer.unref();
}

function flush() {
    if (saveTimer) {
        clearTimeout(saveTimer);
        saveTimer = null;
    }
    try {
        store.writeJson('stats', state);
    } catch (error) {
        console.error('寫入統計資料失敗:', error);
    }
}

/**
 * 記錄一次指令使用（斜線指令或文字指令）。
 */
function recordCommand({ name, type = 'slash', guildId = null, userId = null, custom = false } = {}) {
    const commandName = String(name || 'unknown').slice(0, 64);
    const isText = type === 'text';
    const now = Date.now();
    const today = ensureDay(dayKey(new Date(now)));
    const hour = new Date(now).getHours();

    state.totals.commands += 1;
    if (isText) state.totals.text += 1;
    else state.totals.slash += 1;

    today.commands += 1;
    if (isText) today.text += 1;
    else today.slash += 1;
    today.byCommand[commandName] = (today.byCommand[commandName] ?? 0) + 1;

    const command = state.commands[commandName] ?? {
        name: commandName,
        count: 0,
        slash: 0,
        text: 0,
        errors: 0,
        custom: Boolean(custom),
        lastUsedAt: null,
    };
    command.count += 1;
    if (isText) command.text += 1;
    else command.slash += 1;
    if (custom) command.custom = true;
    command.lastUsedAt = now;
    state.commands[commandName] = command;

    const guildKey = guildId ? String(guildId) : 'dm';
    today.byGuild[guildKey] = (today.byGuild[guildKey] ?? 0) + 1;

    if (guildId) {
        const guild = state.guilds[guildKey] ?? {
            commands: 0,
            slash: 0,
            text: 0,
            errors: 0,
            lastUsedAt: null,
        };
        guild.commands += 1;
        if (isText) guild.text += 1;
        else guild.slash += 1;
        guild.lastUsedAt = now;
        state.guilds[guildKey] = guild;
    }

    state.hourly[hour] = (state.hourly[hour] ?? 0) + 1;

    state.recent.push({
        name: commandName,
        type: isText ? 'text' : 'slash',
        guildId: guildId ? String(guildId) : null,
        userId: userId ? String(userId) : null,
        at: now,
    });
    if (state.recent.length > MAX_RECENT_COMMANDS) {
        state.recent = state.recent.slice(-MAX_RECENT_COMMANDS);
    }

    pruneDaily();
    scheduleSave();
    notifyChange('stats');
}

/**
 * 記錄一次指令或事件錯誤（只增加錯誤計數，不重複計算指令使用次數）。
 */
function recordError({ source = 'command', name = null, guildId = null } = {}) {
    const now = Date.now();
    const today = ensureDay(dayKey(new Date(now)));
    state.totals.errors += 1;
    today.errors += 1;

    if (name && state.commands[name]) {
        state.commands[name].errors += 1;
    }
    if (guildId && state.guilds[String(guildId)]) {
        state.guilds[String(guildId)].errors += 1;
    }
    state.recent.push({
        name: name ? `!error:${source}:${name}` : `!error:${source}`,
        type: 'error',
        guildId: guildId ? String(guildId) : null,
        userId: null,
        at: now,
    });
    if (state.recent.length > MAX_RECENT_COMMANDS) {
        state.recent = state.recent.slice(-MAX_RECENT_COMMANDS);
    }

    scheduleSave();
    notifyChange('stats');
}

function parseTarget(target) {
    const text = String(target ?? '');
    const match = /^(.*?)\s*\((\d{15,25})\)$/.exec(text);
    if (match) return { targetTag: match[1], targetId: match[2] };
    return { targetTag: text, targetId: null };
}

/**
 * 記錄一次管理操作（警告、禁言、踢出、封鎖等）。
 */
function recordModeration({ action, code = 'other', guildId = null, guildName = null, moderatorId = null, moderatorTag = null, target = '', reason = null, extra = null } = {}) {
    const now = Date.now();
    const today = ensureDay(dayKey(new Date(now)));
    const { targetTag, targetId } = parseTarget(target);

    state.totals.moderation += 1;
    today.moderation += 1;

    state.moderation.push({
        id: `${now}-${Math.random().toString(36).slice(2, 8)}`,
        action: String(action ?? code),
        code,
        guildId: guildId ? String(guildId) : null,
        guildName: guildName || null,
        moderatorId: moderatorId ? String(moderatorId) : null,
        moderatorTag: moderatorTag || null,
        target: targetTag || null,
        targetId,
        reason: reason ? String(reason).slice(0, 500) : null,
        extra: extra ? String(extra).slice(0, 300) : null,
        createdAt: now,
    });
    if (state.moderation.length > MAX_MODERATION_ENTRIES) {
        state.moderation = state.moderation.slice(-MAX_MODERATION_ENTRIES);
    }

    scheduleSave();
    notifyChange('stats');
}

function recordPing(value) {
    const ping = Number(value);
    if (!Number.isFinite(ping) || ping < 0) return;
    pingHistory.push({ at: Date.now(), value: Math.round(ping) });
    if (pingHistory.length > MAX_PING_SAMPLES) pingHistory.shift();
}

function collectDay(date) {
    const row = state.daily[dayKey(date)];
    return {
        commands: row?.commands ?? 0,
        slash: row?.slash ?? 0,
        text: row?.text ?? 0,
        errors: row?.errors ?? 0,
        moderation: row?.moderation ?? 0,
    };
}

function sumWindow(days, offset = 0) {
    const totals = { commands: 0, slash: 0, text: 0, errors: 0, moderation: 0 };
    for (let i = offset; i < offset + days; i++) {
        const date = new Date();
        date.setHours(12, 0, 0, 0);
        date.setDate(date.getDate() - i);
        const row = collectDay(date);
        for (const key of Object.keys(totals)) totals[key] += row[key];
    }
    return totals;
}

function commandStats() {
    return Object.values(state.commands)
        .map(command => ({
            name: command.name,
            count: command.count,
            slash: command.slash ?? 0,
            text: command.text ?? 0,
            errors: command.errors ?? 0,
            custom: Boolean(command.custom),
            lastUsedAt: command.lastUsedAt ?? null,
        }))
        .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

function getGuildStats() {
    return { ...state.guilds };
}

function getModeration(limit = 100) {
    const size = Math.min(MAX_MODERATION_ENTRIES, Math.max(1, Number(limit) || 100));
    return {
        total: state.moderation.length,
        actions: state.moderation.slice(-size).reverse(),
    };
}

/**
 * 產生給儀表板使用的統計快照。
 */
function snapshot(days = 14) {
    const span = Math.min(90, Math.max(1, Math.floor(Number(days) || 14)));
    const series = [];
    for (let i = span - 1; i >= 0; i--) {
        const date = new Date();
        date.setHours(12, 0, 0, 0);
        date.setDate(date.getDate() - i);
        const key = dayKey(date);
        const row = state.daily[key];
        series.push({
            date: key,
            commands: row?.commands ?? 0,
            slash: row?.slash ?? 0,
            text: row?.text ?? 0,
            errors: row?.errors ?? 0,
            moderation: row?.moderation ?? 0,
        });
    }

    const period = sumWindow(span);
    const previous = sumWindow(span, span);
    const todayRow = collectDay(new Date());

    const hourly = state.hourly.map((value, hour) => ({ hour, commands: value }));
    const byCommandPeriod = {};
    for (let i = 0; i < span; i++) {
        const date = new Date();
        date.setHours(12, 0, 0, 0);
        date.setDate(date.getDate() - i);
        const row = state.daily[dayKey(date)];
        if (!row?.byCommand) continue;
        for (const [name, count] of Object.entries(row.byCommand)) {
            byCommandPeriod[name] = (byCommandPeriod[name] ?? 0) + count;
        }
    }

    return {
        since: state.since,
        generatedAt: Date.now(),
        days: span,
        totals: { ...state.totals, errorsToday: todayRow.errors },
        today: {
            date: dayKey(),
            ...todayRow,
            byCommand: { ...todayRow.byCommand },
            byGuild: { ...todayRow.byGuild },
        },
        period,
        previous,
        series,
        hourly,
        commands: commandStats().map(command => ({
            ...command,
            periodCount: byCommandPeriod[command.name] ?? 0,
        })),
        guilds: getGuildStats(),
        moderation: state.moderation.slice(-50).reverse(),
        recentCommands: state.recent.slice(-50).reverse(),
        pingHistory: [...pingHistory],
    };
}

module.exports = {
    recordCommand,
    recordError,
    recordModeration,
    recordPing,
    snapshot,
    commandStats,
    getGuildStats,
    getModeration,
    flush,
};
