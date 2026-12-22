const { EmbedBuilder } = require('discord.js');
const stats = require('./stats');

const COLORS = {
    '清除訊息': 0x5865f2,
    '警告': 0xfee75c,
    '移除警告': 0x57f287,
    '禁言': 0xfaa61a,
    '解除禁言': 0x57f287,
    '踢出': 0xed4245,
    '封鎖': 0xed4245,
    '解除封鎖': 0x57f287,
};

const ACTION_CODES = {
    '清除訊息': 'clear',
    '警告': 'warn',
    '移除警告': 'rmwarn',
    '禁言': 'timeout',
    '解除禁言': 'untimeout',
    '踢出': 'kick',
    '封鎖': 'ban',
    '解除封鎖': 'unban',
};

/**
 * 若設定了 MOD_LOG_CHANNEL_ID，就把管理操作紀錄送到該頻道。
 * 同時一律寫入本機統計，讓網頁後台可以顯示管理紀錄。
 */
async function logModAction(guild, { action, moderator, target, reason, extra }) {
    try {
        const parsed = typeof target === 'string'
            ? /^(.*?)\s*\((\d{15,25})\)$/.exec(target) ?? []
            : [];
        stats.recordModeration({
            action,
            code: ACTION_CODES[action] ?? 'other',
            guildId: guild?.id ?? null,
            guildName: guild?.name ?? null,
            moderatorId: moderator?.id ?? null,
            moderatorTag: moderator?.globalName || moderator?.username || moderator?.tag || null,
            target: parsed.length ? parsed[1] : (typeof target === 'string' ? target : (target?.tag ?? '')),
            reason,
            extra,
        });
    } catch (error) {
        console.error('寫入管理統計失敗:', error);
    }

    const channelId = process.env.MOD_LOG_CHANNEL_ID;
    if (!guild || !channelId) return;

    try {
        const channel = await guild.channels.fetch(channelId).catch(() => null);
        if (!channel || !channel.isTextBased()) {
            console.warn(`找不到管理紀錄頻道 (${channelId})，或該頻道不支援傳送訊息。`);
            return;
        }

        const embed = new EmbedBuilder()
            .setTitle(`🛡️ ${action}`)
            .setColor(COLORS[action] ?? 0x99aab5)
            .setTimestamp()
            .addFields(
                { name: '管理員', value: `${moderator.tag} (${moderator.id})`, inline: true },
                { name: '對象', value: target, inline: true },
                { name: '原因', value: reason || '未提供原因' },
            );

        if (extra) embed.addFields({ name: '補充', value: extra });

        await channel.send({ embeds: [embed] });
    } catch (error) {
        console.error('寫入管理紀錄失敗:', error);
    }
}

module.exports = { logModAction };
