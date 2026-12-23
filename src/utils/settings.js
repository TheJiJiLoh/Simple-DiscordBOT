const store = require('./store');
const { notifyChange } = require('./notifier');

const VALID_STATUSES = ['online', 'idle', 'dnd', 'invisible'];
const VALID_ACTIVITY_TYPES = ['playing', 'listening', 'watching', 'competing'];
const ACTIVITY_TYPE_IDS = { playing: 0, listening: 2, watching: 3, competing: 5 };
const CUSTOM_STATUS_TYPE = 4; // Discord ActivityType.Custom
const CUSTOM_STATUS_MAX_LENGTH = 128;
const ACTIVITY_TEXT_MAX_LENGTH = 128;
const DEFAULT_PRESENCE = Object.freeze({
    status: 'online',
    customStatus: '',
    activityType: 'playing',
    activityText: '',
});
const MAX_TIMEOUT_MS = 2_147_483_647; // setTimeout 上限約 24.8 天

let settings = store.readJson('settings', {});
if (!settings || typeof settings !== 'object' || Array.isArray(settings)) {
    settings = {};
}

let clientRef = null;
let expiryTimer = null;

function normalizeExpiresAt(value) {
    if (value === null || value === undefined || value === '') return null;
    const ms = typeof value === 'number' ? value : Number(value);
    return Number.isFinite(ms) && ms > 0 ? Math.round(ms) : null;
}

function normalizePresence(value) {
    if (!value || typeof value !== 'object') return null;

    // 舊版（只有活動）的 activityType／activityText 會保留為活動；
    // 只含 customStatus 的中繼版本則保留自訂狀態、活動留空。
    const customStatus = typeof value.customStatus === 'string'
        ? value.customStatus.slice(0, CUSTOM_STATUS_MAX_LENGTH)
        : '';
    const activityText = typeof value.activityText === 'string'
        ? value.activityText.slice(0, ACTIVITY_TEXT_MAX_LENGTH)
        : '';

    return {
        status: VALID_STATUSES.includes(value.status) ? value.status : 'online',
        customStatus,
        activityType: VALID_ACTIVITY_TYPES.includes(value.activityType) ? value.activityType : 'playing',
        activityText,
        expiresAt: normalizeExpiresAt(value.expiresAt),
    };
}

function rawPresence() {
    return normalizePresence(settings.presence);
}

function getPresence() {
    const presence = rawPresence();
    if (!presence) return null;
    if (presence.expiresAt !== null && presence.expiresAt <= Date.now()) {
        clearStoredPresence();
        return null;
    }
    return presence;
}

function clearExpiryTimer() {
    if (expiryTimer) {
        clearTimeout(expiryTimer);
        expiryTimer = null;
    }
}

/**
 * 把狀態、自訂狀態與活動套用到 Discord Client 上。
 * Discord 的機器人一次只能顯示一個主要活動：
 * - 有一般活動（playing/listening/watching/competing）時，送出活動名稱與類型；
 *   若同時有自訂狀態，會放在 activity.state，Discord 會把它顯示為活動名稱下的附加文字。
 * - 只有自訂狀態時，送出 type 4 的 Custom Status，文字放在 state。
 * （若同時送出 type 4 與一般活動，Discord 會忽略一般活動，只顯示自訂狀態。）
 */
function applyPresence(client, presence) {
    if (client) clientRef = client;
    const target = client || clientRef;
    if (!target?.user || typeof target.user.setPresence !== 'function') return;
    const p = normalizePresence(presence);
    if (!p) return;

    const activities = [];
    if (p.activityText) {
        const activity = {
            name: p.activityText,
            type: ACTIVITY_TYPE_IDS[p.activityType] ?? 0,
        };
        if (p.customStatus) activity.state = p.customStatus;
        activities.push(activity);
    } else if (p.customStatus) {
        activities.push({ name: 'Custom Status', state: p.customStatus, type: CUSTOM_STATUS_TYPE });
    }

    target.user.setPresence({ status: p.status, activities });
}

/** 套用預設狀態（上線、無自訂狀態、無活動）。 */
function applyDefaultPresence(client = clientRef) {
    applyPresence(client, { ...DEFAULT_PRESENCE, expiresAt: null });
}

/** 移除自訂狀態與活動並恢復預設狀態。 */
function clearStoredPresence({ apply = true } = {}) {
    clearExpiryTimer();
    const hadPresence = Object.prototype.hasOwnProperty.call(settings, 'presence');
    if (hadPresence) {
        const next = { ...settings };
        delete next.presence;
        settings = next;
        store.writeJson('settings', settings);
    }
    if (apply && clientRef) applyDefaultPresence(clientRef);
    notifyChange('presence');
    return hadPresence;
}

/**
 * 設定狀態；若 expiresAt 有值，時間到會自動清除自訂狀態與活動並恢復預設狀態。
 */
function setPresence(presence) {
    const normalized = normalizePresence(presence);
    if (!normalized) return null;
    if (normalized.expiresAt !== null && normalized.expiresAt <= Date.now()) {
        clearStoredPresence();
        return null;
    }
    settings = { ...settings, presence: normalized };
    store.writeJson('settings', settings);
    notifyChange('presence');
    scheduleExpiry();
    return getPresence();
}

/** 立即清除自訂狀態與活動（恢復預設狀態）。 */
function clearPresence() {
    return clearStoredPresence();
}

function scheduleExpiry() {
    clearExpiryTimer();
    const arm = () => {
        const presence = rawPresence();
        if (!presence || presence.expiresAt === null) return;
        const delay = presence.expiresAt - Date.now();
        if (delay <= 0) {
            clearStoredPresence();
            return;
        }
        expiryTimer = setTimeout(() => {
            expiryTimer = null;
            const current = rawPresence();
            if (!current || current.expiresAt === null) return;
            if (current.expiresAt <= Date.now()) clearStoredPresence();
            else arm();
        }, Math.min(delay, MAX_TIMEOUT_MS));
        if (typeof expiryTimer.unref === 'function') expiryTimer.unref();
    };
    arm();
}

/**
 * 機器人啟動時初始化：套用已儲存的狀態（已過期則清除），並安排到期計時器。
 */
function init(client) {
    if (client) clientRef = client;
    clearExpiryTimer();
    const presence = getPresence();
    if (presence) {
        applyPresence(clientRef, presence);
        scheduleExpiry();
    } else {
        applyDefaultPresence(clientRef);
    }
}

function get(key, fallback = undefined) {
    return Object.prototype.hasOwnProperty.call(settings, key) ? settings[key] : fallback;
}

module.exports = {
    getPresence,
    setPresence,
    clearPresence,
    applyPresence,
    applyDefaultPresence,
    init,
    get,
    DEFAULT_PRESENCE,
    VALID_STATUSES,
    VALID_ACTIVITY_TYPES,
    ACTIVITY_TYPE_IDS,
    CUSTOM_STATUS_MAX_LENGTH,
    ACTIVITY_TEXT_MAX_LENGTH,
};
