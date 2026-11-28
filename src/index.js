'use strict';

const {
  Client,
  Collection,
  GatewayIntentBits,
  Partials,
  Events,
  REST,
  Routes,
} = require('discord.js');
const mongoose = require('mongoose');
const config = require('./config');
const E = {
  info: 'ℹ',
  ready: '✓',
  warn: '⚠',
  error: '✖',
  load: '⬢',
  event: '➤',
  boot: '▲',
  db: '▣',
  check: '✔',
  arrow: '➜',
  dot: '•',
  line: '━',
  lavalink: '◉',
  music: '♫',
  shutdown: '⛔',
  online: '●',
  guilds: '⌘',
  cmds: '✦',
  uptime: '⏱',
  handler: '🔧',
};
const { log, printLine, animateBar, C } = require('./utils/logger');
const { loadCommands } = require('./handlers/commandHandler');
const { loadEvents } = require('./handlers/eventHandler');
const nodeManager = require('./lavalink/nodeManager');
const antiCrash = require('./utils/antiCrash');
const devLogger = require('./utils/devLogger');

const printBanner = () => {
  printLine(E.line, 56, C.blue);
  console.log(`${C.blue}${E.line}${C.reset}                                                      ${C.blue}${E.line}${C.reset}`);
  console.log(`${C.blue}${E.line}${C.reset}        ${C.cyan}${C.bold}ZETA PLAYER V3${C.reset}                 ${C.blue}${E.line}${E.reset}`);
  console.log(`${C.blue}${E.line}${C.reset}                                                      ${C.blue}${E.line}${C.reset}`);
  console.log(`${C.blue}${E.line}${C.reset}  ${E.arrow} ${C.cyan}Version${C.reset}   ${E.dot} ${C.white}2.2.0${C.reset}                            ${C.blue}${E.line}${C.reset}`);
  console.log(`${C.blue}${E.line}${C.reset}  ${E.arrow} ${C.cyan}Engine${C.reset}    ${E.dot} ${C.white}Discord.js v14 (Latest)${C.reset}           ${C.blue}${E.line}${C.reset}`);
  console.log(`${C.blue}${E.line}${C.reset}  ${E.arrow} ${C.cyan}Developer${C.reset} ${E.dot} ${C.white}Lingneisandevz${C.reset}                      ${C.blue}${E.line}${C.reset}`);
  console.log(`${C.blue}${E.line}${C.reset}                                                      ${C.blue}${E.line}${C.reset}`);
  printLine(E.line, 56, C.blue);
  console.log('');
};

const bootSequence = async () => {
  printBanner();
  await animateBar('Database', E.db, C.cyan, 20, 20);
  await animateBar('Core Modules', E.handler, C.cyan, 20, 15);
  await animateBar('Cmd Handler', E.cmds, C.magenta, 20, 15);
  await animateBar('Event Handler', E.event, C.blue, 20, 15);
  await animateBar('Lavalink Sys', E.lavalink, C.blue, 20, 20);
  await animateBar('Voice Gateway', E.music, C.yellow, 20, 15);
  await animateBar('Gateway Login', E.boot, C.green, 20, 25);
  console.log('');
};

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildVoiceStates,
    GatewayIntentBits.GuildPresences,
    GatewayIntentBits.GuildModeration,
  ],
  partials: [
    Partials.Channel,
    Partials.Message,
    Partials.GuildMember,
    Partials.User,
    Partials.Reaction,
  ],
  allowedMentions: { parse: ['users', 'roles'], repliedUser: false },
});

client.commands = new Collection();
client.aliases = new Collection();
client.cooldowns = new Collection();
client.config = config;
client.players = new Map();
client.premiumCache = new Map();

antiCrash.init(client);

process.on('unhandledRejection', (reason) => {
  const err = reason instanceof Error ? reason : new Error(String(reason));
  log.crash(`Unhandled Rejection: ${err.message}`);
  devLogger.sendCrash(err).catch(() => {});
});

process.on('uncaughtException', (err) => {
  log.crash(`Uncaught Exception: ${err.message}`);
  log.crash(err.stack || 'No stack trace');
  devLogger.sendCrash(err).catch(() => {});
  setTimeout(() => process.exit(1), 1000);
});

process.on('SIGINT', () => {
  log.warn(`${E.shutdown} SIGINT received, shutting down gracefully...`);
  client.destroy();
  process.exit(0);
});

// Auto-Sync Slash Commands ke API Discord (berjalan 1x saat bot benar-benar online)
const syncSlashCommands = async (readyClient) => {
  try {
    const slashCommands = [];
    const seen = new Set();

    client.commands.forEach((cmd) => {
      if (!cmd) return;
      // Mendukung format SlashCommandBuilder (.data.toJSON()) maupun object JSON biasa (.data / .slashData)
      const rawData = cmd.data || cmd.slashData;
      if (!rawData) return;

      const json = typeof rawData.toJSON === 'function' ? rawData.toJSON() : rawData;
      if (json && json.name && !seen.has(json.name)) {
        seen.add(json.name);
        slashCommands.push(json);
      }
    });

    if (slashCommands.length === 0) {
      log.warn(`${E.warn} No slash command builders found to sync`);
      return;
    }

    const rest = new REST({ version: '10' }).setToken(config.token);
    await rest.put(Routes.applicationCommands(readyClient.user.id), {
      body: slashCommands,
    });
    log.ready(`${E.check} Synced ${slashCommands.length} slash commands globally`);
  } catch (err) {
    log.crash(`Slash Command Sync Failed: ${err.message}`);
  }
};

client.once(Events.ClientReady, async (readyClient) => {
  await syncSlashCommands(readyClient);

  printLine(E.line, 56, C.green);
  log.ready(`${E.online}  ONLINE    ${E.arrow} ${readyClient.user.tag}`);
  log.ready(`${E.guilds}  GUILDS    ${E.arrow} ${readyClient.guilds.cache.size}`);
  log.ready(`${E.cmds}  COMMANDS  ${E.arrow} ${client.commands.size}`);
  log.ready(`${E.uptime}  UPTIME    ${E.arrow} ${new Date().toUTCString()}`);

  const shoukaku = nodeManager.getShoukaku();
  log.ready(`${E.lavalink}  NODES     ${E.arrow} ${shoukaku ? shoukaku.nodes.size : 0}`);
  printLine(E.line, 56, C.green);
});

(async () => {
  try {
    await bootSequence();

    log.db(`${E.db} Connecting to MongoDB...`);
    await mongoose.connect(config.mongoUri);
    log.db(`${E.check} MongoDB connected`);

    const cmdCount = loadCommands(client);
    log.load(`${E.check} Loaded ${cmdCount} commands`);

    const evtCount = loadEvents(client);
    log.event(`${E.check} Loaded ${evtCount} events`);

    log.lavalink(`${E.lavalink} Initializing Lavalink...`);
    nodeManager.init(client);

    log.info(`${E.boot} Logging in to Discord...`);
    await client.login(config.token);
  } catch (err) {
    log.crash(`Fatal boot error: ${err.message}`);
    log.crash(err.stack || 'No stack trace');
    process.exit(1);
  }
})();

