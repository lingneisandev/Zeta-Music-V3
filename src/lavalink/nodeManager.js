'use strict';

const { Shoukaku, Connectors, Constants } = require('shoukaku');
const config = require('../config');
const { log } = require('../utils/logger');
const E = require('../emoji');

let shoukaku = null;

// Bangun daftar node secara dinamis (mendukung single config lama + array multi-node baru)
const buildNodes = () => {
  const nodeList = [];

  // 1. Jika di config.js sudah ada array `lavalinkNodes` (untuk multi-node failover)
  if (Array.isArray(config.lavalinkNodes) && config.lavalinkNodes.length > 0) {
    config.lavalinkNodes.forEach((n, index) => {
      if (!n?.host) return;
      nodeList.push({
        name: n.name || `Node-${index + 1}`,
        url: `${n.host}:${n.port || 443}`,
        auth: n.password,
        secure: Boolean(n.secure),
      });
    });
  }

  // 2. Tetap dukung format `config.lavalink` tunggal agar kompatibel mundur
  if (nodeList.length === 0 && config.lavalink?.host) {
    nodeList.push({
      name: 'Main',
      url: `${config.lavalink.host}:${config.lavalink.port}`,
      auth: config.lavalink.password,
      secure: config.lavalink.secure,
    });
  }

  return nodeList;
};

const options = {
  moveOnDisconnect: true, // Otomatis pindahkan lagu yang sedang jalan ke node backup saat node utama putus
  resume: true,
  resumeTimeout: 60,
  reconnectTries: 5,
  restTimeout: 15000,
  voiceConnectionTimeout: 15000,
  // Pilih node terhubung dengan beban (penalties) paling ringan secara otomatis
  nodeResolver: (nodes) => {
    const connected = [...nodes.values()].filter(
      (node) => node.state === Constants.State.CONNECTED
    );
    if (connected.length === 0) return null;
    return connected.sort((a, b) => a.penalties - b.penalties)[0];
  },
};

const init = (client) => {
  const nodes = buildNodes();
  shoukaku = new Shoukaku(new Connectors.DiscordJS(client), nodes, options);

  shoukaku.on('ready', (name, reconnected) => {
    const status = reconnected ? 'reconnected' : 'connected';
    log.lavalink(`[NODE:READY] Node "${name}" successfully ${status} to Lavalink server`);
  });

  shoukaku.on('error', (name, error) => {
    log.crash(`[NODE:ERROR] Node "${name}" error: ${error.message}`);
  });

  shoukaku.on('disconnect', (name, count) => {
    log.warn(`[NODE:DISCONNECT] Node "${name}" disconnected. ${count} players affected (failing over...).`);
  });

  shoukaku.on('reconnecting', (name, left, timeout) => {
    log.warn(`[NODE:RECONNECT] Node "${name}" attempting reconnection... (${left} attempts remaining, ${timeout}ms)`);
  });

  shoukaku.on('debug', (name, info) => {
    if (info.includes('VoiceServerUpdate') || info.includes('VoiceStateUpdate')) {
      log.music(`[DEBUG:VOICE] ${info}`);
    }
  });

  return shoukaku;
};

const getShoukaku = () => shoukaku;

// Ambil 1 node aktif terbaik (CONNECTED) untuk membuat player baru
const getActiveNode = () => {
  if (!shoukaku) return null;
  const connected = [...shoukaku.nodes.values()].filter(
    (node) => node.state === Constants.State.CONNECTED
  );
  if (connected.length === 0) return null;
  return connected.sort((a, b) => a.penalties - b.penalties)[0];
};

// Ambil semua node yang aktif (untuk fallback pencarian lagu di sourceResolver)
const getAllConnectedNodes = () => {
  if (!shoukaku) return [];
  return [...shoukaku.nodes.values()]
    .filter((node) => node.state === Constants.State.CONNECTED)
    .sort((a, b) => a.penalties - b.penalties);
};

module.exports = {
  init,
  getShoukaku,
  getActiveNode,
  getAllConnectedNodes,
};
