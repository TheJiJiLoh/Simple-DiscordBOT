const store = require('./store');
const { notifyChange } = require('./notifier');

let settings = store.readJson('settings', {});
if (!settings || typeof settings !== 'object' || Array.isArray(settings)) {
    settings = {};
}

const VALID_STATUSES = ['online', 'idle', 'dnd', 'invisible'];
const VALID_ACTIVITY_TYPES = ['playing', 'listening', 'watching', 'competing'];
const ACTIVITY_TYPE_IDS = { playing: 0, listening: 2, watching: 3, competing: 5 };

function normalizePresence(value) {
    if (!value || typeof value !== 'object') return null;
    return {
        status: VALID_STATUSES.includes(value.status) ? value.status : 'online',
        activityType: VALID_ACTIVITY_TYPES.includes(value.activityType) ? value.activityType : 'playing',
        activityText: typeof value.activityText === 'string' ? value.activityText.slice(0, 128) : '',
    };
}

function getPresence() {
    return normalizePresence(settings.presence);
}

function setPresence(presence) {
    const normalized = normalizePresence(presence);
    settings = { ...settings, presence: normalized };
    store.writeJson('settings', settings);
    notifyChange('presence');
    return getPresence();
}

function get(key, fallback = undefined) {
    return Object.prototype.hasOwnProperty.call(settings, key) ? settings[key] : fallback;
}

/**
 * 把狀態與活動套用到 Discord Client 上。
 */
function applyPresence(client, presence) {
    if (!client?.user || typeof client.user.setPresence !== 'function') return;
    const p = normalizePresence(presence);
    if (!p) return;
    client.user.setPresence({
        status: p.status,
        activities: p.activityText
            ? [{ name: p.activityText, type: ACTIVITY_TYPE_IDS[p.activityType] ?? 0 }]
            : [],
    });
}

module.exports = {
    getPresence,
    setPresence,
    applyPresence,
    get,
    VALID_STATUSES,
    VALID_ACTIVITY_TYPES,
    ACTIVITY_TYPE_IDS,
};
