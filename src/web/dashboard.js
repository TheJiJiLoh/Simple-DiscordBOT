const crypto = require('crypto');
const express = require('express');

const stats = require('../utils/stats');
const warnings = require('../utils/warnings');
const customCommands = require('../utils/customCommands');
const reminders = require('../utils/reminders');
const settings = require('../utils/settings');
const { bus, notifyChange } = require('../utils/notifier');
const { loadCommands } = require('../commands');
const packageJson = require('../../package.json');

const COOKIE_NAME = 'botdash_session';
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const LOGIN_WINDOW_MS = 10 * 60 * 1000;
const LOGIN_MAX_FAILURES = 10;
const MAX_PRESENCE_EXPIRY_MS = 365 * 24 * 60 * 60 * 1000;
const DEFAULT_PRESENCE = settings.DEFAULT_PRESENCE;
const ACTIVITY_TYPE_BY_ID = Object.fromEntries(
    Object.entries(settings.ACTIVITY_TYPE_IDS).map(([type, id]) => [id, type]),
);

/* -------------------------------------------------------------------------- */
/*  Authentication helpers                                                    */
/* -------------------------------------------------------------------------- */

function isConfigured() {
    return Boolean(process.env.DASHBOARD_PASSWORD);
}

function sessionSecret() {
    if (process.env.DASHBOARD_SESSION_SECRET) return process.env.DASHBOARD_SESSION_SECRET;
    return `botdash:${crypto.createHash('sha256').update(process.env.DASHBOARD_PASSWORD || 'unconfigured').digest('hex')}`;
}

function signPayload(payload) {
    return crypto.createHmac('sha256', sessionSecret()).update(payload).digest('base64url');
}

function createSessionToken() {
    const now = Date.now();
    const payload = Buffer.from(JSON.stringify({ iat: now, exp: now + SESSION_TTL_MS })).toString('base64url');
    return `${payload}.${signPayload(payload)}`;
}

function verifySessionToken(token) {
    if (typeof token !== 'string') return false;
    const separator = token.indexOf('.');
    if (separator <= 0) return false;

    const payload = token.slice(0, separator);
    const signature = token.slice(separator + 1);
    const expected = signPayload(payload);
    const a = Buffer.from(signature);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return false;

    try {
        const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
        return Number.isFinite(data.exp) && data.exp > Date.now();
    } catch {
        return false;
    }
}

function passwordsMatch(input) {
    const configured = process.env.DASHBOARD_PASSWORD || '';
    const a = crypto.createHash('sha256').update(String(input ?? '')).digest();
    const b = crypto.createHash('sha256').update(configured).digest();
    return crypto.timingSafeEqual(a, b);
}

function parseCookies(header) {
    const cookies = {};
    if (!header) return cookies;
    for (const part of header.split(';')) {
        const index = part.indexOf('=');
        if (index === -1) continue;
        const key = part.slice(0, index).trim();
        const value = part.slice(index + 1).trim();
        if (!key) continue;
        try {
            cookies[key] = decodeURIComponent(value);
        } catch {
            cookies[key] = value;
        }
    }
    return cookies;
}

function isAuthenticated(req) {
    if (!isConfigured()) return false;
    const token = parseCookies(req.headers.cookie)[COOKIE_NAME];
    return token ? verifySessionToken(token) : false;
}

function isSecureRequest(req) {
    return req.secure || req.headers['x-forwarded-proto'] === 'https';
}

function setSessionCookie(req, res) {
    const parts = [
        `${COOKIE_NAME}=${encodeURIComponent(createSessionToken())}`,
        'Path=/',
        'HttpOnly',
        'SameSite=Strict',
        `Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}`,
    ];
    if (isSecureRequest(req)) parts.push('Secure');
    res.setHeader('Set-Cookie', parts.join('; '));
}

function clearSessionCookie(res) {
    res.setHeader('Set-Cookie', `${COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0`);
}

// Simple in-memory brute-force protection for the login endpoint.
const loginFailures = new Map();

function rateLimitState(ip) {
    const now = Date.now();
    const entry = loginFailures.get(ip);
    if (!entry || entry.resetAt <= now) {
        loginFailures.delete(ip);
        return { count: 0, resetAt: now + LOGIN_WINDOW_MS, blocked: false };
    }
    return { ...entry, blocked: entry.count >= LOGIN_MAX_FAILURES };
}

function registerLoginFailure(ip) {
    const state = rateLimitState(ip);
    loginFailures.set(ip, {
        count: state.count + 1,
        resetAt: state.resetAt,
    });
}

function requireAuth(req, res, next) {
    if (!isConfigured()) {
        return res.status(503).json({ error: 'not_configured' });
    }
    if (!isAuthenticated(req)) {
        return res.status(401).json({ error: 'unauthorized' });
    }

    // CSRF protection for state-changing requests: when a browser sends an
    // Origin header it must match this host, and JSON requests must be JSON.
    if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
        const origin = req.headers.origin;
        if (origin) {
            try {
                if (new URL(origin).host !== req.headers.host) {
                    return res.status(403).json({ error: 'forbidden_origin' });
                }
            } catch {
                return res.status(403).json({ error: 'forbidden_origin' });
            }
        }
    }
    next();
}

/* -------------------------------------------------------------------------- */
/*  Discord data helpers                                                      */
/* -------------------------------------------------------------------------- */

function guildEntries(client) {
    return [...(client.guilds?.cache?.values?.() ?? [])];
}

/* -------------------------------------------------------------------------- */
/*  Name resolution (show user / channel names instead of raw IDs)            */
/* -------------------------------------------------------------------------- */

const FETCH_TIMEOUT_MS = 4000;
const MISSING_USER_TTL_MS = 60 * 1000;
const missingUsers = new Map();
const CHANNEL_MENTION_RE = /^<#(\d{15,25})>$/;
const SNOWFLAKE_RE = /^\d{15,25}$/;

function withTimeout(promise, ms) {
    return Promise.race([
        promise,
        new Promise(resolve => setTimeout(() => resolve(null), ms)),
    ]);
}

function displayNameOf(user) {
    if (!user) return null;
    const name = user.globalName || user.username || user.tag || null;
    return name ? String(name).slice(0, 100) : null;
}

function toUserInfo(user, member = null) {
    if (!user) return null;
    let avatar = null;
    try {
        avatar = typeof user.displayAvatarURL === 'function'
            ? user.displayAvatarURL({ extension: 'png', size: 64 })
            : null;
    } catch {
        avatar = null;
    }
    return {
        id: String(user.id),
        tag: (member && member.displayName) || displayNameOf(user) || String(user.id),
        avatar,
    };
}

async function resolveUser(client, userId, guildId = null) {
    if (!userId) return null;
    const id = String(userId);
    const guild = guildId ? client.guilds?.cache?.get(String(guildId)) : null;
    const member = guild?.members?.cache?.get(id) ?? null;
    const cached = client.users?.cache?.get(id) ?? member?.user ?? null;
    if (cached) return toUserInfo(cached, member);

    const missingUntil = missingUsers.get(id) ?? 0;
    if (missingUntil > Date.now()) return null;

    let fetched = null;
    try {
        fetched = await withTimeout(
            Promise.resolve(client.users?.fetch?.(id)).catch(() => null),
            FETCH_TIMEOUT_MS,
        );
    } catch {
        fetched = null;
    }
    if (!fetched) {
        if (missingUsers.size > 500) missingUsers.clear();
        missingUsers.set(id, Date.now() + MISSING_USER_TTL_MS);
        return null;
    }
    missingUsers.delete(id);
    return toUserInfo(fetched, guild?.members?.cache?.get(id) ?? member);
}

async function resolveChannel(client, channelId) {
    if (!channelId) return null;
    const id = String(channelId);
    const cached = client.channels?.cache?.get(id);
    if (cached) return cached;
    try {
        return await withTimeout(
            Promise.resolve(client.channels?.fetch?.(id)).catch(() => null),
            FETCH_TIMEOUT_MS,
        );
    } catch {
        return null;
    }
}

function channelLabel(channel) {
    return channel?.name ? `#${channel.name}` : null;
}

/**
 * Fill in missing moderator / target names for stored moderation log entries.
 * Newer entries already carry names; older ones only have IDs.
 */
async function enrichModerationActions(client, actions) {
    return Promise.all(actions.map(async action => {
        const next = { ...action };

        const needsModerator = !next.moderatorTag
            || SNOWFLAKE_RE.test(String(next.moderatorTag).trim());
        if (needsModerator && next.moderatorId) {
            const moderator = await resolveUser(client, next.moderatorId, next.guildId);
            next.moderatorTag = moderator?.tag ?? null;
        }

        const targetText = next.target != null ? String(next.target).trim() : '';
        const mention = CHANNEL_MENTION_RE.exec(targetText);
        const targetIsId = Boolean(next.targetId)
            ? targetText === String(next.targetId)
            : SNOWFLAKE_RE.test(targetText);

        if (mention) {
            const channel = await resolveChannel(client, mention[1]);
            next.target = channelLabel(channel);
        } else if (targetIsId && next.targetId) {
            const targetUser = await resolveUser(client, next.targetId, next.guildId);
            next.target = targetUser?.tag ?? null;
        } else if (!targetText && next.targetId) {
            const targetUser = await resolveUser(client, next.targetId, next.guildId);
            next.target = targetUser?.tag ?? null;
        }

        if (!next.guildName && next.guildId) {
            next.guildName = client.guilds?.cache?.get(String(next.guildId))?.name ?? null;
        }

        return next;
    }));
}

function resolvePresence(client) {
    const saved = settings.getPresence();
    if (saved) return saved;
    const presence = client.user?.presence;
    const activities = presence?.activities ?? [];
    const customActivity = activities.find(item => item.type === 4);
    const activity = activities.find(item => item.type !== 4);
    // 一般活動的 state 是本專案用來承載自訂狀態文字的位置（Discord 會顯示在活動名稱下方）。
    const customStatus = customActivity
        ? (customActivity.state ?? '')
        : (activity?.state ?? DEFAULT_PRESENCE.customStatus);
    return {
        status: presence?.status ?? DEFAULT_PRESENCE.status,
        customStatus,
        activityType: activity
            ? (ACTIVITY_TYPE_BY_ID[activity.type] ?? DEFAULT_PRESENCE.activityType)
            : DEFAULT_PRESENCE.activityType,
        activityText: activity?.name ?? DEFAULT_PRESENCE.activityText,
        expiresAt: null,
    };
}

function botSummary(client) {
    const user = client.user ?? null;
    let memberCount = 0;
    let channelCount = 0;
    for (const guild of guildEntries(client)) {
        memberCount += guild.memberCount ?? 0;
        channelCount += guild.channels?.cache?.size ?? 0;
    }
    const memory = process.memoryUsage();
    const rawPing = client.ws?.ping;
    const ping = Number.isFinite(rawPing) && rawPing >= 0 ? Math.round(rawPing) : null;

    return {
        ready: Boolean(client.isReady?.()),
        user: user ? {
            id: user.id,
            tag: user.tag ?? user.username ?? 'Bot',
            username: user.username ?? null,
            avatar: typeof user.displayAvatarURL === 'function'
                ? user.displayAvatarURL({ extension: 'png', size: 256 })
                : null,
        } : null,
        uptimeMs: Number.isFinite(client.uptime) ? client.uptime : null,
        readyAt: client.readyAt ? client.readyAt.getTime() : null,
        createdAt: user?.createdTimestamp ?? null,
        ping,
        status: client.user?.presence?.status ?? (client.isReady?.() ? 'online' : 'offline'),
        guildCount: client.guilds?.cache?.size ?? 0,
        memberCount,
        channelCount,
        commandCount: client.commands?.size ?? 0,
        system: {
            node: process.version,
            platform: `${process.platform} ${process.arch}`,
            memoryRss: memory.rss,
            memoryHeapUsed: memory.heapUsed,
            memoryHeapTotal: memory.heapTotal,
            processUptime: process.uptime(),
            pid: process.pid,
            botVersion: packageJson.version,
        },
    };
}

function guildSummaries(client) {
    const guildStats = stats.getGuildStats();
    return guildEntries(client)
        .map(guild => {
            const usage = guildStats[guild.id] ?? {};
            let icon = null;
            try {
                icon = typeof guild.iconURL === 'function'
                    ? guild.iconURL({ extension: 'png', size: 128 })
                    : null;
            } catch {
                icon = null;
            }
            return {
                id: guild.id,
                name: guild.name,
                icon,
                memberCount: guild.memberCount ?? 0,
                channelCount: guild.channels?.cache?.size ?? 0,
                roleCount: guild.roles?.cache?.size ?? 0,
                ownerId: guild.ownerId ?? null,
                createdAt: guild.createdTimestamp ?? null,
                joinedAt: guild.joinedTimestamp ?? null,
                description: guild.description ?? null,
                premiumTier: guild.premiumTier ?? 0,
                commands: usage.commands ?? 0,
                slash: usage.slash ?? 0,
                text: usage.text ?? 0,
                errors: usage.errors ?? 0,
                lastUsedAt: usage.lastUsedAt ?? null,
            };
        })
        .sort((a, b) => b.commands - a.commands || b.memberCount - a.memberCount);
}

function commandUsageMap() {
    return Object.fromEntries(stats.commandStats().map(item => [item.name, item]));
}

function emptyUsage() {
    return { count: 0, slash: 0, text: 0, errors: 0, custom: false, lastUsedAt: null };
}

function commandList(client) {
    const usage = commandUsageMap();
    const custom = customCommands.getAll();

    const slashCommands = [...(client.commands?.values?.() ?? [])].map(command => {
        const name = command.data?.name ?? 'unknown';
        return {
            name,
            description: command.data?.description ?? '',
            category: command.category ?? 'Other',
            type: 'slash',
            options: Array.isArray(command.data?.options) ? command.data.options.length : 0,
            usage: usage[name] ?? emptyUsage(),
        };
    });

    const customList = Object.entries(custom).map(([name, response]) => ({
        name,
        description: response,
        category: '自訂指令',
        type: 'custom',
        options: 0,
        usage: usage[name] ?? emptyUsage(),
    }));

    return [...slashCommands, ...customList];
}

function categoryBreakdown(client, snapshot) {
    const categoryByCommand = new Map();
    for (const command of client.commands?.values?.() ?? []) {
        categoryByCommand.set(command.data?.name, command.category ?? 'Other');
    }
    for (const name of Object.keys(customCommands.getAll())) {
        categoryByCommand.set(name, '自訂指令');
    }

    const totals = new Map();
    for (const command of snapshot.commands) {
        const category = categoryByCommand.get(command.name) ?? 'Other';
        totals.set(category, (totals.get(category) ?? 0) + command.periodCount);
    }
    return [...totals.entries()]
        .map(([category, count]) => ({ category, count }))
        .filter(item => item.count > 0)
        .sort((a, b) => b.count - a.count);
}

/* -------------------------------------------------------------------------- */
/*  Router                                                                    */
/* -------------------------------------------------------------------------- */

function createDashboardRouter(client) {
    const router = express.Router();
    router.use(express.json({ limit: '32kb' }));
    router.use((req, res, next) => {
        res.setHeader('Cache-Control', 'no-store');
        next();
    });

    /* ------------------------------- auth ---------------------------------- */

    router.get('/auth/me', (req, res) => {
        res.json({
            authenticated: isAuthenticated(req),
            configured: isConfigured(),
            botReady: Boolean(client.isReady?.()),
        });
    });

    router.post('/auth/login', (req, res) => {
        if (!isConfigured()) {
            return res.status(503).json({ error: 'not_configured' });
        }

        const ip = req.ip || req.socket?.remoteAddress || 'unknown';
        const limit = rateLimitState(ip);
        if (limit.blocked) {
            const retryAfter = Math.max(1, Math.ceil((limit.resetAt - Date.now()) / 1000));
            res.setHeader('Retry-After', String(retryAfter));
            return res.status(429).json({ error: 'too_many_attempts', retryAfter });
        }

        const password = typeof req.body?.password === 'string' ? req.body.password : '';
        if (!password || !passwordsMatch(password)) {
            registerLoginFailure(ip);
            return res.status(401).json({ error: 'invalid_password' });
        }

        loginFailures.delete(ip);
        setSessionCookie(req, res);
        res.json({ ok: true });
    });

    router.post('/auth/logout', (req, res) => {
        clearSessionCookie(res);
        res.json({ ok: true });
    });

    router.use(requireAuth);

    /* --------------------------- live updates (SSE) ------------------------- */

    router.get('/events', (req, res) => {
        res.status(200);
        res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
        res.setHeader('Connection', 'keep-alive');
        res.setHeader('X-Accel-Buffering', 'no');
        if (typeof res.flushHeaders === 'function') res.flushHeaders();

        let closed = false;
        const write = chunk => {
            if (!closed) res.write(chunk);
        };
        const send = (event, data) => {
            write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
        };

        write('retry: 3000\n\n');
        send('ready', { at: Date.now() });

        const onChange = topics => send('change', { topics, at: Date.now() });
        bus.on('change', onChange);

        const sendMetrics = () => {
            if (closed) return;
            send('metrics', { bot: botSummary(client), at: Date.now() });
        };
        sendMetrics();
        const metricsTimer = setInterval(sendMetrics, 1000);
        if (typeof metricsTimer.unref === 'function') metricsTimer.unref();

        const heartbeat = setInterval(() => {
            write(`: heartbeat ${Date.now()}\n\n`);
        }, 25_000);
        if (typeof heartbeat.unref === 'function') heartbeat.unref();

        const cleanup = () => {
            if (closed) return;
            closed = true;
            clearInterval(metricsTimer);
            clearInterval(heartbeat);
            bus.off('change', onChange);
        };
        req.on('close', cleanup);
        req.on('error', cleanup);
        res.on('error', cleanup);
    });

    /* ----------------------------- overview -------------------------------- */

    router.get('/overview', async (req, res, next) => {
        try {
            const snapshot = stats.snapshot(14);
            const guilds = guildSummaries(client);
            const custom = customCommands.getAll();
            const warningGroups = warnings.listAll();
            const usage = commandUsageMap();

            const topCommands = snapshot.commands.slice(0, 8).map(command => ({
                ...command,
                custom: Boolean(command.custom || Object.prototype.hasOwnProperty.call(custom, command.name)),
            }));

            const recentCommands = snapshot.recentCommands.slice(0, 12).map(entry => ({
                ...entry,
                guildName: entry.guildId
                    ? guildEntries(client).find(guild => guild.id === entry.guildId)?.name ?? null
                    : null,
            }));

            const recentModeration = await enrichModerationActions(client, snapshot.moderation.slice(0, 8));

            res.json({
                generatedAt: Date.now(),
                bot: botSummary(client),
                presence: resolvePresence(client),
                totals: snapshot.totals,
                today: snapshot.today,
                period: snapshot.period,
                previous: snapshot.previous,
                days: snapshot.days,
                series: snapshot.series,
                hourly: snapshot.hourly,
                pingHistory: snapshot.pingHistory,
                topCommands,
                topGuilds: guilds.slice(0, 5),
                categories: categoryBreakdown(client, snapshot),
                recentModeration,
                recentCommands,
                counts: {
                    guilds: guilds.length,
                    members: guilds.reduce((sum, guild) => sum + guild.memberCount, 0),
                    customCommands: Object.keys(custom).length,
                    warnings: warningGroups.reduce((sum, group) => sum + group.entries.length, 0),
                    reminders: reminders.list().length,
                    commands: client.commands?.size ?? 0,
                    trackedCommands: Object.keys(usage).length,
                },
            });
        } catch (error) {
            next(error);
        }
    });

    /* ----------------------------- analytics ------------------------------- */

    router.get('/analytics', (req, res) => {
        const requested = Number.parseInt(req.query.days, 10);
        const days = Number.isFinite(requested) ? Math.min(90, Math.max(7, requested)) : 14;
        const snapshot = stats.snapshot(days);
        const guilds = guildSummaries(client);
        const guildInfo = new Map(guilds.map(guild => [guild.id, guild]));
        const custom = customCommands.getAll();

        const byGuild = Object.entries(snapshot.guilds)
            .map(([guildId, usage]) => {
                const info = guildInfo.get(guildId);
                return {
                    guildId,
                    name: info?.name ?? null,
                    icon: info?.icon ?? null,
                    memberCount: info?.memberCount ?? null,
                    commands: usage.commands ?? 0,
                    slash: usage.slash ?? 0,
                    text: usage.text ?? 0,
                    errors: usage.errors ?? 0,
                    lastUsedAt: usage.lastUsedAt ?? null,
                };
            })
            .sort((a, b) => b.commands - a.commands);

        const commands = snapshot.commands.map(command => ({
            ...command,
            custom: Boolean(command.custom || Object.prototype.hasOwnProperty.call(custom, command.name)),
        }));

        res.json({
            generatedAt: snapshot.generatedAt,
            since: snapshot.since,
            days,
            totals: snapshot.totals,
            today: snapshot.today,
            period: snapshot.period,
            previous: snapshot.previous,
            series: snapshot.series,
            hourly: snapshot.hourly,
            commands,
            byGuild,
            categories: categoryBreakdown(client, snapshot),
            pingHistory: snapshot.pingHistory,
            bot: botSummary(client),
        });
    });

    /* -------------------------------- bot ---------------------------------- */

    router.get('/bot', (req, res) => {
        res.json({
            bot: botSummary(client),
            presence: resolvePresence(client),
            commands: commandList(client),
            limits: {
                customStatusMax: settings.CUSTOM_STATUS_MAX_LENGTH,
                activityTextMax: settings.ACTIVITY_TEXT_MAX_LENGTH,
            },
        });
    });

    router.post('/bot/presence', (req, res) => {
        if (!client.isReady?.()) {
            return res.status(409).json({ error: 'bot_not_ready' });
        }

        const status = req.body?.status;
        const customStatus = typeof req.body?.customStatus === 'string' ? req.body.customStatus.trim() : '';
        const activityType = req.body?.activityType;
        const activityText = typeof req.body?.activityText === 'string' ? req.body.activityText.trim() : '';
        const rawExpiresAt = req.body?.expiresAt;

        if (!settings.VALID_STATUSES.includes(status)) {
            return res.status(400).json({ error: 'invalid_status' });
        }
        if (customStatus.length > settings.CUSTOM_STATUS_MAX_LENGTH) {
            return res.status(400).json({ error: 'custom_status_too_long' });
        }
        if (!settings.VALID_ACTIVITY_TYPES.includes(activityType)) {
            return res.status(400).json({ error: 'invalid_activity_type' });
        }
        if (activityText.length > settings.ACTIVITY_TEXT_MAX_LENGTH) {
            return res.status(400).json({ error: 'activity_text_too_long' });
        }

        let expiresAt = null;
        if (rawExpiresAt !== null && rawExpiresAt !== undefined && rawExpiresAt !== '') {
            if (typeof rawExpiresAt !== 'number' || !Number.isFinite(rawExpiresAt)) {
                return res.status(400).json({ error: 'invalid_expires_at' });
            }
            expiresAt = Math.round(rawExpiresAt);
            if (expiresAt <= Date.now()) {
                return res.status(400).json({ error: 'expires_at_in_past' });
            }
            if (expiresAt > Date.now() + MAX_PRESENCE_EXPIRY_MS) {
                return res.status(400).json({ error: 'expires_at_too_far' });
            }
        }

        const presence = settings.setPresence({ status, customStatus, activityType, activityText, expiresAt });
        if (!presence) {
            return res.status(400).json({ error: 'expires_at_in_past' });
        }
        settings.applyPresence(client, presence);
        res.json({ ok: true, presence, bot: botSummary(client) });
    });

    router.post('/bot/presence/clear', (req, res) => {
        settings.clearPresence();
        res.json({ ok: true, presence: resolvePresence(client), bot: botSummary(client) });
    });

    router.post('/bot/reload-commands', (req, res) => {
        client.commands = loadCommands();
        notifyChange('commands');
        res.json({ ok: true, count: client.commands.size, commands: commandList(client) });
    });

    /* ------------------------------- guilds -------------------------------- */

    router.get('/guilds', (req, res) => {
        res.json({ guilds: guildSummaries(client), botReady: Boolean(client.isReady?.()) });
    });

    /* --------------------------- custom commands --------------------------- */

    router.get('/custom-commands', (req, res) => {
        const usage = commandUsageMap();
        const commands = Object.entries(customCommands.getAll()).map(([name, response]) => ({
            name,
            response,
            usage: usage[name] ?? emptyUsage(),
        }));
        res.json({ commands });
    });

    router.post('/custom-commands', (req, res) => {
        const name = String(req.body?.name ?? '').trim().toLowerCase();
        const response = String(req.body?.response ?? '').trim();

        if (!customCommands.isValidName(name)) {
            return res.status(400).json({ error: 'invalid_name' });
        }
        if (!response) {
            return res.status(400).json({ error: 'empty_response' });
        }
        if (response.length > 1900) {
            return res.status(400).json({ error: 'response_too_long' });
        }

        customCommands.set(name, response);
        res.status(201).json({ ok: true, command: { name, response } });
    });

    router.put('/custom-commands/:name', (req, res) => {
        const name = String(req.params.name ?? '').toLowerCase();
        const response = String(req.body?.response ?? '').trim();

        if (!customCommands.has(name)) {
            return res.status(404).json({ error: 'not_found' });
        }
        if (!response) {
            return res.status(400).json({ error: 'empty_response' });
        }
        if (response.length > 1900) {
            return res.status(400).json({ error: 'response_too_long' });
        }

        customCommands.set(name, response);
        res.json({ ok: true, command: { name, response } });
    });

    router.delete('/custom-commands/:name', (req, res) => {
        const name = String(req.params.name ?? '').toLowerCase();
        if (!customCommands.remove(name)) {
            return res.status(404).json({ error: 'not_found' });
        }
        res.json({ ok: true });
    });

    /* ------------------------------ warnings ------------------------------- */

    router.get('/warnings', async (req, res, next) => {
        try {
            const guilds = new Map(guildEntries(client).map(guild => [guild.id, guild]));

            const groups = await Promise.all(warnings.listAll().map(async group => {
                const guild = guilds.get(group.guildId);
                let guildIcon = null;
                try {
                    guildIcon = guild && typeof guild.iconURL === 'function'
                        ? guild.iconURL({ extension: 'png', size: 64 })
                        : null;
                } catch {
                    guildIcon = null;
                }

                const [user, entries] = await Promise.all([
                    resolveUser(client, group.userId, group.guildId),
                    Promise.all([...group.entries]
                        .sort((a, b) => b.createdAt - a.createdAt)
                        .map(async entry => ({
                            ...entry,
                            moderator: await resolveUser(client, entry.moderatorId, group.guildId),
                        }))),
                ]);

                return {
                    guildId: group.guildId,
                    guildName: guild?.name ?? null,
                    guildIcon,
                    userId: group.userId,
                    user,
                    entries,
                };
            })).then(list => list.sort((a, b) => b.entries.length - a.entries.length));

            const total = groups.reduce((sum, group) => sum + group.entries.length, 0);
            res.json({ total, groups });
        } catch (error) {
            next(error);
        }
    });

    router.delete('/warnings/:guildId/:userId/:warningId', (req, res) => {
        const warningId = Number.parseInt(req.params.warningId, 10);
        if (!Number.isFinite(warningId)) {
            return res.status(400).json({ error: 'invalid_warning_id' });
        }
        if (!warnings.remove(req.params.guildId, req.params.userId, warningId)) {
            return res.status(404).json({ error: 'not_found' });
        }
        res.json({ ok: true });
    });

    router.delete('/warnings/:guildId/:userId', (req, res) => {
        if (!warnings.clear(req.params.guildId, req.params.userId)) {
            return res.status(404).json({ error: 'not_found' });
        }
        res.json({ ok: true });
    });

    /* ------------------------------ reminders ------------------------------ */

    router.get('/reminders', async (req, res, next) => {
        try {
            const guilds = new Map(guildEntries(client).map(guild => [guild.id, guild]));
            const list = await Promise.all(reminders.list().map(async reminder => {
                const guild = guilds.get(reminder.guildId);
                const channel = await resolveChannel(client, reminder.channelId);
                const user = await resolveUser(client, reminder.userId, reminder.guildId);
                return {
                    id: reminder.id,
                    message: reminder.message,
                    dueAt: reminder.dueAt,
                    createdAt: reminder.createdAt,
                    userId: reminder.userId,
                    userName: user?.tag ?? null,
                    channelId: reminder.channelId,
                    channelName: channel?.name ?? null,
                    guildId: reminder.guildId ?? null,
                    guildName: guild?.name ?? null,
                };
            }));
            res.json({ reminders: list });
        } catch (error) {
            next(error);
        }
    });

    router.delete('/reminders/:id', (req, res) => {
        if (!reminders.cancel(req.params.id)) {
            return res.status(404).json({ error: 'not_found' });
        }
        res.json({ ok: true });
    });

    /* ----------------------------- moderation ------------------------------ */

    router.get('/moderation', async (req, res, next) => {
        try {
            const limit = Number.parseInt(req.query.limit, 10);
            const result = stats.getModeration(Number.isFinite(limit) ? Math.min(200, Math.max(1, limit)) : 100);
            const actions = await enrichModerationActions(client, result.actions);
            res.json({ total: result.total, actions });
        } catch (error) {
            next(error);
        }
    });

    /* ------------------------------- fallback ------------------------------ */

    router.use((req, res) => {
        res.status(404).json({ error: 'not_found' });
    });

    // eslint-disable-next-line no-unused-vars
    router.use((error, req, res, next) => {
        console.error('Dashboard API error:', error);
        if (res.headersSent) return next(error);
        if (error?.type === 'entity.parse.failed') {
            return res.status(400).json({ error: 'invalid_json' });
        }
        res.status(500).json({ error: 'internal_error' });
    });

    return router;
}

module.exports = { createDashboardRouter };
