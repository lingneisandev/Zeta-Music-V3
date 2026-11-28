'use strict';

const { log } = require('../utils/logger');
const E = require('../emoji');
const nodeManager = require('./nodeManager');
const Guild = require('../models/Guild');

const createPlayer = async (client, guildId, voiceChannelId, textChannelId) => {
  const shoukaku = nodeManager.getShoukaku();
  if (!shoukaku) {
    throw new Error('Lavalink is not initialized');
  }

  // 1. Pastikan minimal ada 1 node Lavalink yang berstatus CONNECTED sebelum mencoba join VC
  const activeNode = nodeManager.getActiveNode();
  if (!activeNode) {
    throw new Error('No active Lavalink nodes available right now. Please try again in a moment.');
  }

  const guild = client.guilds.cache.get(guildId);
  const shardId = guild?.shardId ?? 0;

  let player;
  try {
    player = await shoukaku.joinVoiceChannel({
      guildId,
      channelId: voiceChannelId,
      shardId,
      deaf: true,
    });
  } catch (err) {
    // Jika terjadi race-condition / sisa koneksi nyangkut di Shoukaku, bersihkan lalu coba ulang sekali
    await shoukaku.leaveVoiceChannel(guildId).catch(() => {});
    throw new Error(`Failed to join voice channel via node "${activeNode.name}": ${err.message}`);
  }

  if (!player) {
    throw new Error('Failed to create player');
  }

  let guildDoc = null;
  try {
    guildDoc = await Guild.findOne({ guildId });
  } catch (_) {}

  const playerData = {
    // Selalu ambil instance shoukakuPlayer terbaru dari Shoukaku (aman saat failover pindah node)
    get shoukakuPlayer() {
      return shoukaku.players.get(guildId) || player;
    },
    guildId,
    voiceChannelId,
    textChannelId,
    queue: [],
    current: null,
    loopMode: 'off',
    volume: 50,
    autoplay: false,
    stayInVC: guildDoc?.settings?.stayInVC ?? false,
    position: 0,
    currentSource: 'youtube',
    lastMessageId: null,
  };

  client.players.set(guildId, playerData);
  log.music(`${E.play} Player created for guild ${guildId} on node "${player.node?.name || activeNode.name}"`);
  return playerData;
};

const getPlayer = (client, guildId) => {
  return client.players.get(guildId) || null;
};

const destroyPlayer = async (client, guildId) => {
  const playerData = client.players.get(guildId);
  if (!playerData) return;

  if (playerData.updateInterval) {
    clearInterval(playerData.updateInterval);
    playerData.updateInterval = null;
  }

  try {
    const shoukaku = nodeManager.getShoukaku();
    if (shoukaku) {
      await shoukaku.leaveVoiceChannel(guildId);
    }
  } catch (_) {}

  client.players.delete(guildId);
  log.music(`${E.stop} Player destroyed for guild ${guildId}`);
};

module.exports = { createPlayer, getPlayer, destroyPlayer };
