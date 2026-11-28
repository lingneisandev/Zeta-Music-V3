'use strict';

require('dotenv').config();
const { log } = require('./utils/logger');

const required = ['DISCORD_TOKEN', 'CLIENT_ID', 'MONGO_URI', 'OWNER_IDS'];

for (const key of required) {
  if (!process.env[key]) {
    log.error(`Missing required environment variable: ${key}`);
    process.exit(1);
  }
}

// Bangun daftar hingga 13 node Lavalink otomatis dari .env
const buildLavalinkNodes = () => {
  const nodes = [];

  // Node 1 (Utama): mendukung format lama LAVALINK_HOST maupun LAVALINK_1_HOST
  const mainHost = process.env.LAVALINK_1_HOST || process.env.LAVALINK_HOST;
  if (mainHost && mainHost !== 'YOUR_LAVA_HOST') {
    nodes.push({
      name: process.env.LAVALINK_1_NAME || process.env.LAVALINK_NAME || 'Node-1',
      host: mainHost,
      port: parseInt(process.env.LAVALINK_1_PORT || process.env.LAVALINK_PORT, 10) || 443,
      password: process.env.LAVALINK_1_PASSWORD || process.env.LAVALINK_PASSWORD || 'youshallnotpass',
      secure: (process.env.LAVALINK_1_SECURE || process.env.LAVALINK_SECURE) === 'true',
    });
  }

  // Node 2 sampai Node 13
  for (let i = 2; i <= 13; i++) {
    const host = process.env[`LAVALINK_${i}_HOST`];
    if (!host || host.trim() === '') continue; // Lewati otomatis jika belum diisi di .env

    nodes.push({
      name: process.env[`LAVALINK_${i}_NAME`] || `Node-${i}`,
      host: host.trim(),
      port: parseInt(process.env[`LAVALINK_${i}_PORT`], 10) || 443,
      password: process.env[`LAVALINK_${i}_PASSWORD`] || 'youshallnotpass',
      secure: process.env[`LAVALINK_${i}_SECURE`] === 'true',
    });
  }

  return nodes;
};

const lavalinkNodes = buildLavalinkNodes();

const config = {
  token: process.env.DISCORD_TOKEN,
  clientId: process.env.CLIENT_ID,
  ownerIds: process.env.OWNER_IDS.split(',').map((id) => id.trim()),
  mongoUri: process.env.MONGO_URI,
  defaultPrefix: process.env.DEFAULT_PREFIX || 'z+',
  defaultVolume: parseInt(process.env.DEFAULT_VOLUME, 10) || 50,
  maxQueueSize: parseInt(process.env.MAX_QUEUE_SIZE, 10) || 1000,
  maintenanceMode: process.env.MAINTENANCE_MODE === 'true',
  devLogWebhook: process.env.DEV_LOG_WEBHOOK || '',
  spotifyClientId: process.env.SPOTIFY_CLIENT_ID || '',
  spotifyClientSecret: process.env.SPOTIFY_CLIENT_SECRET || '',
  supportServerUrl: process.env.SUPPORT_SERVER_URL || '',
  // Tetap dipertahankan untuk kompatibilitas mundur dengan file lain jika ada yang membaca config.lavalink
  lavalink: {
    host: lavalinkNodes[0]?.host || process.env.LAVALINK_HOST || 'YOUR_LAVA_HOST',
    port: lavalinkNodes[0]?.port || parseInt(process.env.LAVALINK_PORT, 10) || 443,
    password: lavalinkNodes[0]?.password || process.env.LAVALINK_PASSWORD || 'YOUR_PASS_LAVALINK',
    secure: lavalinkNodes[0]?.secure ?? (process.env.LAVALINK_SECURE === 'true'),
  },
  // Array multi-node (1 sampai 13 node) yang otomatis dibaca nodeManager.js
  lavalinkNodes,
  logs: {
    commands: process.env.LOG_COMMANDS_CHANNEL || '1484467879578570832',
    errors: process.env.LOG_ERRORS_CHANNEL || '1484467879578570832',
    guildJoin: process.env.LOG_GUILD_JOIN_CHANNEL || '1484467879578570832',
    guildLeave: process.env.LOG_GUILD_LEAVE_CHANNEL || '1484467879578570832',
  },
};

module.exports = config;
