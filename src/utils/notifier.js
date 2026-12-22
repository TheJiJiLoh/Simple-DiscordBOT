const { EventEmitter } = require('events');

const bus = new EventEmitter();
bus.setMaxListeners(200);

const pendingTopics = new Set();
let timer = null;

/**
 * 通知儀表板有資料變更（會合併短時間內的事件，避免重複推送）。
 * @param {...string} topics 變更的主題，例如 'stats'、'warnings'
 */
function notifyChange(...topics) {
    for (const topic of topics) {
        if (topic) pendingTopics.add(topic);
    }
    if (timer) return;

    timer = setTimeout(() => {
        timer = null;
        const list = [...pendingTopics];
        pendingTopics.clear();
        bus.emit('change', list);
    }, 120);
    if (typeof timer.unref === 'function') timer.unref();
}

module.exports = { bus, notifyChange };
