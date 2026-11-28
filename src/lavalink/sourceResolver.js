'use strict';

const nodeManager = require('./nodeManager');
const { log } = require('../utils/logger');
const E = require('../emoji');

const SOURCES = {
  youtube: 'ytsearch',
  soundcloud: 'scsearch',
  spotify: 'spsearch',
  deezer: 'dzsearch',
  applemusic: 'amsearch',
  http: 'http',
};

const FREE_SOURCES = ['youtube', 'soundcloud', 'http'];
const PREMIUM_SOURCES = ['spotify', 'deezer', 'applemusic'];

const resolve = async (query, source, isPremium) => {
  source = source || 'youtube';

  if (PREMIUM_SOURCES.includes(source) && !isPremium) {
    throw new Error(`${E.premium} The source **${source}** is a premium feature. Upgrade to Premium to unlock it!`);
  }

  const shoukaku = nodeManager.getShoukaku();
  if (!shoukaku) {
    throw new Error('Lavalink is not initialized');
  }

  // Ambil seluruh node yang berstatus CONNECTED (sudah diurutkan dari beban paling ringan)
  const nodes = nodeManager.getAllConnectedNodes();
  if (!nodes || nodes.length === 0) {
    throw new Error('No available Lavalink nodes');
  }

  let searchQuery = query;

  if (!query.startsWith('http://') && !query.startsWith('https://')) {
    const prefix = SOURCES[source] || SOURCES.youtube;
    searchQuery = `${prefix}:${query}`;
  }

  let lastError = null;
  let lastEmptyResult = null;

  // Loop failover: coba Node 1, jika gagal/error otomatis pindah ke Node 2, Node 3, dst.
  for (const node of nodes) {
    try {
      const result = await node.rest.resolve(searchQuery);

      // Jika Lavalink mengembalikan loadType 'error' (misal IP node kena blokir YouTube), lanjut ke node berikutnya
      if (!result || result.loadType === 'error') {
        const errMsg = result?.data?.message || 'Lavalink failed to load track';
        log.warn(`[RESOLVER:FALLBACK] Node "${node.name}" returned loadType error (${errMsg}), trying next node...`);
        lastError = new Error(errMsg);
        continue;
      }

      // Jika kosong ('empty'), simpan dulu lalu cek apakah node cadangan punya plugin/sumber yang bisa menemukannya
      if (result.loadType === 'empty') {
        lastEmptyResult = result;
        continue;
      }

      // Berhasil menemukan track atau playlist!
      return result;
    } catch (err) {
      log.warn(`[RESOLVER:FALLBACK] Node "${node.name}" REST error: ${err.message}, trying next node...`);
      lastError = err;
    }
  }

  // Jika semua node sudah dicoba dan hasilnya kosong (memang lagunya tidak ada)
  if (lastEmptyResult) {
    return lastEmptyResult;
  }

  // Jika semua node mengalami error jaringan/blokir
  throw lastError || new Error('Failed to resolve track across all available Lavalink nodes.');
};

module.exports = { resolve, SOURCES, FREE_SOURCES, PREMIUM_SOURCES };
