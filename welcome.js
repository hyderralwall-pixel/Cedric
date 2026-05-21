// WELCOME MODULE - Onboarding for The Cozy Collective.
//
// Events:
//   guildMemberAdd — sends a warm welcome embed in the welcome channel
//
// Commands:
//   !guide — posts the server guide (can be used by anyone, anywhere)

const { EmbedBuilder } = require('discord.js');

// ─── CONFIG ─────────────────────────────────────────────
// Replace these with your actual channel IDs
const WELCOME_CONFIG = {
  welcomeChannelId:     'YOUR_WELCOME_CHANNEL_ID',   // #welcome or #introductions
  generalChannelId:     'YOUR_GENERAL_CHANNEL_ID',   // #general-chat
  currentReadChannelId: 'YOUR_CURRENT_READ_CHANNEL_ID', // #current-read
  announcementsChannelId: 'YOUR_ANNOUNCEMENTS_CHANNEL_ID', // #announcements
  introChannelId:       'YOUR_INTRO_CHANNEL_ID',     // #introductions
  rolesChannelId:       'YOUR_ROLES_CHANNEL_ID',     // #roles (region/reaction roles)
  discordInviteUrl:     'YOUR_DISCORD_INVITE_URL',   // your permanent invite link
  embedColor:           '#C4924F',                   // Cozy Collective amber
};

// ─── WELCOME MESSAGES ───────────────────────────────────
// Cedric rotates through these so it doesn't feel robotic
const WELCOME_INTROS = [
  'Pull up a chair. You found your people. 📖☕',
  'A new reader just walked in — we love to see it. 🤎',
  'The Collective just got a little cozier. Welcome in. 📖',
  'Every great book club needs great people. Glad you're here. 🕯️',
  'You made it. Now grab your drink and get comfortable. ☕📖',
];

// ─── HANDLE NEW MEMBER ──────────────────────────────────
async function handleGuildMemberAdd(member) {
  const channel = member.guild.channels.cache.get(WELCOME_CONFIG.welcomeChannelId);
  if (!channel) {
    console.error('Welcome channel not found. Check WELCOME_CONFIG.welcomeChannelId in welcome.js');
    return;
  }

  const intro = WELCOME_INTROS[Math.floor(Math.random() * WELCOME_INTROS.length)];

  const embed = new EmbedBuilder()
    .setTitle(`Welcome to The Cozy Collective, ${member.displayName}! 📖`)
    .setDescription(
      `${intro}\n\n` +
      `**The Cozy Collective** is a book club rooted in Hampton Roads, VA — ` +
      `open to every reader, everywhere. We center diverse voices, Black authors, ` +
      `and stories that actually mean something.\n\n` +
      `Here's how to get started:\n\n` +
      `📋 **<#${WELCOME_CONFIG.rolesChannelId}>** — grab your region role to unlock local channels\n` +
      `👋🏾 **<#${WELCOME_CONFIG.introChannelId}>** — drop your name, your city, and the last book that moved you\n` +
      `📚 **<#${WELCOME_CONFIG.currentReadChannelId}>** — jump into this month's read\n` +
      `📣 **<#${WELCOME_CONFIG.announcementsChannelId}>** — stay up on what's happening\n` +
      `💬 **<#${WELCOME_CONFIG.generalChannelId}>** — come hang\n\n` +
      `*"Every page, every person, every story matters."*`
    )
    .setThumbnail(member.user.displayAvatarURL({ dynamic: true }))
    .setColor(WELCOME_CONFIG.embedColor)
    .setFooter({ text: 'The Cozy Collective · Every page, every person, every story matters.' })
    .setTimestamp();

  try {
    await channel.send({ content: `<@${member.id}>`, embeds: [embed] });
    console.log(`Cedric welcomed ${member.user.tag}`);
  } catch (e) {
    console.error(`Welcome message error for ${member.user.tag}:`, e.message);
  }
}

// ─── COMMAND: !guide ────────────────────────────────────
async function handleGuideCommand(message) {
  const embed = new EmbedBuilder()
    .setTitle('📖 The Cozy Collective — Server Guide')
    .setDescription(
      'New here? Here's everything you need to know.\n\u200b'
    )
    .addFields(
      {
        name: '☕ WELCOME LOUNGE',
        value:
          `**#start-here** — rules and how the club works\n` +
          `**#introductions** — say hello and tell us about yourself\n` +
          `**#announcements** — monthly picks, events, updates`,
        inline: false,
      },
      {
        name: '📖 THE READING ROOM',
        value:
          `**#current-read** — discussion for this month's book\n` +
          `**#past-reads** — archive of previous picks\n` +
          `**#spoiler-corner** — no rules, say everything\n` +
          `**#book-suggestions** — pitch future reads`,
        inline: false,
      },
      {
        name: '☕ THE COMMON ROOM',
        value:
          `**#general-chat** — everything and nothing\n` +
          `**#culture-and-convo** — articles, news, things worth discussing\n` +
          `**#booktok-bookstagram** — share your content\n` +
          `**#random-vibes** — memes and off-topic fun`,
        inline: false,
      },
      {
        name: '🗺️ REGIONAL CHANNELS',
        value:
          `Head to **#roles** and react to unlock your regional channel.\n` +
          `Or run \`!map add City, State\` and Cedric assigns it automatically.`,
        inline: false,
      },
      {
        name: '🤖 BOT COMMANDS',
        value:
          `\`!bookpick\` — current monthly read\n` +
          `\`!nominate [title]\` — submit a book nomination\n` +
          `\`!nominations\` — see all nominations\n` +
          `\`!checkin [page or %]\` — log your reading progress\n` +
          `\`!progress\` — reading progress leaderboard\n` +
          `\`!discussion\` — this month's discussion questions\n` +
          `\`!recommend\` — Cedric picks a book for you\n` +
          `\`!map add City, State\` — pin yourself to the community map\n` +
          `\`!birthday add Month Day\` — save your birthday\n` +
          `\`!rank\` — see your server level card`,
        inline: false,
      }
    )
    .setColor(WELCOME_CONFIG.embedColor)
    .setFooter({ text: 'The Cozy Collective · Every page, every person, every story matters.' })
    .setTimestamp();

  return message.reply({ embeds: [embed] });
}

module.exports = {
  WELCOME_CONFIG,
  handleGuildMemberAdd,
  handleGuideCommand,
};
