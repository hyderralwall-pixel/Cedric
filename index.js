// ─── CEDRIC BOT — THE COZY COLLECTIVE ──────────────────
// Main entry point. Wires together all modules and handles
// all Discord events and command routing.
//
// Modules:
//   welcome.js    — auto welcome + !guide
//   books.js      — book management, progress, discussion
//   fun.js        — !recommend, !cedric, !spoiler
//   birthdays.js  — birthday tracking + announcements
//   map.js        — community map + travel notices
//   regionsetup.js — region reaction roles
//   leveling.js   — XP / leveling system

require('dotenv').config();

const { Client, GatewayIntentBits, Partials } = require('discord.js');

// ─── MODULES ────────────────────────────────────────────
const { handleGuildMemberAdd, handleGuideCommand }        = require('./welcome');
const {
  handleBookPickCommand,
  handleSetBookCommand,
  handleNominateCommand,
  handleNominationsCommand,
  handleClearNominationsCommand,
  handleBookVoteCommand,
  handleCheckInCommand,
  handleProgressCommand,
  handleDiscussionCommand,
  handleSetDiscussionCommand,
} = require('./books');
const {
  handleRecommendCommand,
  handleCedricCommand,
  handleSpoilerCommand,
} = require('./fun');
const { handleBirthdayCommand, startBirthdayChecker }     = require('./birthdays');
const {
  handleMapCommand,
  handleTravelingCommand,
  startTravelCleanup,
} = require('./map');
const {
  handleRegionSetup,
  handleRegionReactionAdd,
  handleRegionReactionRemove,
  REGIONS,
} = require('./regionsetup');
const {
  handleMessageXp,
  handleReactionXp,
  handleVoiceStateUpdate,
  handleRankCommand,
  handleLeaderboardCommand,
} = require('./leveling');

// ─── REPLACE THIS ───────────────────────────────────────
// The channel ID where region reaction embeds live.
// Must match ROLES_CHANNEL_ID in regionsetup.js
const ROLES_CHANNEL_ID = 'YOUR_ROLES_CHANNEL_ID';

// ─── CLIENT SETUP ───────────────────────────────────────
const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.GuildMessageReactions,
    GatewayIntentBits.GuildVoiceStates,
    GatewayIntentBits.MessageContent,
  ],
  partials: [
    Partials.Message,
    Partials.Channel,
    Partials.Reaction,
  ],
});

const PREFIX = '!';

// ─── READY ──────────────────────────────────────────────
client.on('ready', () => {
  console.log(`\n📖 Cedric is online — The Cozy Collective`);
  console.log(`   Logged in as: ${client.user.tag}`);
  console.log(`   Serving ${client.guilds.cache.size} server(s)\n`);

  client.user.setActivity('the monthly read 📖', { type: 3 }); // WATCHING

  startBirthdayChecker(client);
  startTravelCleanup(client);
});

// ─── NEW MEMBER ─────────────────────────────────────────
client.on('guildMemberAdd', async member => {
  await handleGuildMemberAdd(member);
});

// ─── MESSAGES ───────────────────────────────────────────
client.on('messageCreate', async message => {
  if (message.author.bot) return;
  if (!message.guild) return;

  // XP from every eligible message (handles cooldowns internally)
  await handleMessageXp(message, client);

  // Ignore non-commands after XP
  if (!message.content.startsWith(PREFIX)) return;

  const args = message.content.slice(PREFIX.length).trim().split(/\s+/);
  const command = args.shift().toLowerCase();

  try {
    // ── Welcome & Onboarding ──────────────────────────
    if (command === 'guide') {
      return await handleGuideCommand(message);
    }

    // ── Book Management ───────────────────────────────
    if (command === 'bookpick') {
      return await handleBookPickCommand(message);
    }
    if (command === 'setbook') {
      return await handleSetBookCommand(message, args);
    }
    if (command === 'nominate') {
      return await handleNominateCommand(message, args);
    }
    if (command === 'nominations') {
      return await handleNominationsCommand(message);
    }
    if (command === 'clearnominations') {
      return await handleClearNominationsCommand(message);
    }
    if (command === 'bookvote') {
      return await handleBookVoteCommand(message);
    }

    // ── Reading Progress ──────────────────────────────
    if (command === 'checkin') {
      return await handleCheckInCommand(message, args);
    }
    if (command === 'progress') {
      return await handleProgressCommand(message);
    }

    // ── Discussion ────────────────────────────────────
    if (command === 'discussion') {
      return await handleDiscussionCommand(message);
    }
    if (command === 'setdiscussion') {
      return await handleSetDiscussionCommand(message);
    }

    // ── Fun ───────────────────────────────────────────
    if (command === 'recommend') {
      return await handleRecommendCommand(message);
    }
    if (command === 'cedric') {
      return await handleCedricCommand(message);
    }
    if (command === 'spoiler') {
      return await handleSpoilerCommand(message, args);
    }

    // ── Birthdays ─────────────────────────────────────
    if (command === 'birthday') {
      return await handleBirthdayCommand(message, args);
    }

    // ── Map & Travel ──────────────────────────────────
    if (command === 'map') {
      return await handleMapCommand(message, args, client);
    }
    if (command === 'traveling') {
      return await handleTravelingCommand(message, args, client);
    }

    // ── Leveling ──────────────────────────────────────
    if (command === 'rank') {
      return await handleRankCommand(message, client);
    }
    if (command === 'leaderboard' || command === 'lb') {
      return await handleLeaderboardCommand(message, client);
    }

    // ── Admin ─────────────────────────────────────────
    if (command === 'region-setup') {
      return await handleRegionSetup(message);
    }

  } catch (e) {
    console.error(`Command error [!${command}]:`, e.message);
    try {
      await message.reply(
        '❌ Something went wrong on my end. Try again in a moment — if it keeps happening, let a mod know.'
      );
    } catch {}
  }
});

// ─── REACTIONS ──────────────────────────────────────────
client.on('messageReactionAdd', async (reaction, user) => {
  if (user.bot) return;

  // Fetch partial reactions
  if (reaction.partial) {
    try { await reaction.fetch(); } catch (e) {
      console.error('Reaction fetch error:', e.message);
      return;
    }
  }

  // Region role assignment
  if (reaction.message.channel.id === ROLES_CHANNEL_ID) {
    await handleRegionReactionAdd(reaction, user, reaction.message.guild);
  }

  // Reaction XP
  await handleReactionXp(reaction, user, client);
});

client.on('messageReactionRemove', async (reaction, user) => {
  if (user.bot) return;

  if (reaction.partial) {
    try { await reaction.fetch(); } catch (e) {
      console.error('Reaction fetch error:', e.message);
      return;
    }
  }

  // Region role removal
  if (reaction.message.channel.id === ROLES_CHANNEL_ID) {
    await handleRegionReactionRemove(reaction, user, reaction.message.guild);
  }
});

// ─── VOICE STATE ────────────────────────────────────────
client.on('voiceStateUpdate', async (oldState, newState) => {
  await handleVoiceStateUpdate(oldState, newState, client);
});

// ─── ERROR HANDLING ─────────────────────────────────────
client.on('error', e => console.error('Discord client error:', e.message));
process.on('unhandledRejection', e => console.error('Unhandled rejection:', e));

// ─── LOGIN ──────────────────────────────────────────────
const token = process.env.DISCORD_TOKEN;
if (!token) {
  console.error('❌ DISCORD_TOKEN is not set. Add it to your .env file or Railway variables.');
  process.exit(1);
}

client.login(token);
