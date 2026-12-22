require('dotenv').config({ quiet: true });

const fs = require('fs');
const path = require('path');
const express = require('express');
const { Client, GatewayIntentBits } = require('discord.js');
const { loadCommands } = require('./src/commands');
const { registerEvents } = require('./src/events');
const { createDashboardRouter } = require('./src/web/dashboard');
const stats = require('./src/utils/stats');

if (!process.env.DISCORD_TOKEN) {
    console.error('❌ 找不到 DISCORD_TOKEN，請複製 .env.example 為 .env 並填入 Token。');
    process.exit(1);
}

// === 建立 Discord Client ===
const client = new Client({
    intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildMessages,
        GatewayIntentBits.MessageContent,
    ],
});

// 載入指令與事件
client.commands = loadCommands();
registerEvents(client);

// === 網頁伺服器（健康檢查 + 儀表板 API + 靜態儀表板） ===
const app = express();
const port = process.env.PORT || 3000;

app.disable('x-powered-by');

// 儀表板 API（/api/*）
app.use('/api', createDashboardRouter(client));

// 靜態儀表板（dashboard 建置輸出）
const dashboardDir = path.join(__dirname, 'dashboard', 'out');
const dashboardIndex = path.join(dashboardDir, 'index.html');
if (fs.existsSync(dashboardIndex)) {
    app.use(express.static(dashboardDir, {
        index: 'index.html',
        maxAge: '1h',
        setHeaders(res, filePath) {
            if (filePath.endsWith('.html')) res.setHeader('Cache-Control', 'no-cache');
        },
    }));
} else {
    app.get('/', (req, res) => {
        res.send('Discord Bot is running!');
    });
}

// API 404 與其他未知路徑
app.use((req, res) => {
    if (req.path.startsWith('/api/')) {
        return res.status(404).json({ error: 'not_found' });
    }
    if (!fs.existsSync(dashboardIndex)) {
        return res.status(404).send('Not found');
    }
    res.sendFile(dashboardIndex);
});

const server = app.listen(port, () => {
    console.log(`Web server listening on port ${port}`);
});

// 登入機器人
client.login(process.env.DISCORD_TOKEN).catch(error => {
    console.error('❌ 機器人登入失敗，請檢查 DISCORD_TOKEN 是否正確:', error);
    process.exit(1);
});

// === 優雅關閉 ===
async function shutdown(signal) {
    console.log(`收到 ${signal}，正在關閉機器人...`);
    stats.flush();
    server.close();
    await client.destroy().catch(() => null);
    process.exit(0);
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

// 避免程式因未捕捉的錯誤而崩潰
process.on('unhandledRejection', error => {
    console.error('Unhandled promise rejection:', error);
});

process.on('uncaughtException', error => {
    console.error('Uncaught exception:', error);
});
