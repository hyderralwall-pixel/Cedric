// BIRTHDAYS MODULE - Birthday tracking for The Cozy Collective.
//
// Commands:
//   !birthday add <month> <day>  - Set your birthday (e.g. !birthday add June 15 or !birthday add 6/15)
//   !birthday remove             - Remove your birthday
//   !birthday check              - Check what birthday you have saved
//   !birthday list               - (Mods) See all saved birthdays
//   !birthday today              - (Mods) Manually trigger today's birthday check
//
// Cedric checks every morning at 9:00 AM Eastern and posts in general chat
// for anyone whose birthday is that day. Month/day only — no year, no age.

const { EmbedBuilder, PermissionFlagsBits } = require('discord.js');
const fs = require('fs');
const path = require('path');

// ─── CONFIG ─────────────────────────────────────────────
const BIRTHDAY_CONFIG = {
  announcementChannelId: 'YOUR_GENERAL_CHANNEL_ID',  // Replace with your #general-chat channel ID
  embedColor: '#C4924F',                              // Cozy Collective amber
  checkHourEastern: 9,                                // 9:00 AM Eastern
};

// Birthday messages Cedric rotates through
const BIRTHDAY_MESSAGES = [
  'The Cozy Collective is celebrating YOU today 🤎📖',
  'Another trip around the sun — we are so glad you are part of this community 🕯️',
  'Today is YOUR day. Grab a book, your favorite drink, and enjoy every second 📚☕',
  'Big birthday energy in the Collective today. We love you! 🤎',
  'You deserve all the love today and every day — from all of us 🖤',
  'The whole Collective is sending you warm wishes today 🕯️📖',
  'Happy birthday from Hampton Roads and everywhere else we call home 🌍🤎',
];

// ─── DATA ───────────────────────────────────────────────
function getDataFile() {
  const dir = process.env.RAILWAY_VOLUME_MOUNT_PATH
    ? path.join(process.env.RAILWAY_VOLUME_MOUNT_PATH, 'data')
    : path.join(__dirname, 'data');
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  return path.join(dir, 'birthdays.json');
}

function loadBirthdays() {
  try {
    const file = getDataFile();
    if (fs.existsSync(file)) {
      return JSON.parse(fs.readFileSync(file, 'utf8'));
    }
  } catch (e) {
    console.error('Error loading birthdays:', e.message);
  }
  return {};
  // { userId: { month, day, displayName, addedAt } }
}

function saveBirthdays(data) {
  try {
    fs.writeFileSync(getDataFile(), JSON.stringify(data, null, 2));
  } catch (e) {
    console.error('Error saving birthdays:', e.message);
  }
}

// ─── PARSING ────────────────────────────────────────────
// Accepts: "June 15", "6/15", "6-15", "Jun 15", "15 June"
const MONTH_NAMES = [
  'january', 'february', 'march', 'april', 'may', 'june',
  'july', 'august', 'september', 'october', 'november', 'december',
];

function parseBirthday(input) {
  const trimmed = (input || '').trim().toLowerCase();

  // Format: "6/15" or "6-15"
  const numericMatch = trimmed.match(/^(\d{1,2})[\/\-](\d{1,2})$/);
  if (numericMatch) {
    const month = parseInt(numericMatch[1]);
    const day = parseInt(numericMatch[2]);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return { month, day };
    }
  }

  // Format: "June 15" or "Jun 15"
  const namedMatch = trimmed.match(/^([a-z]+)\s+(\d{1,2})$/);
  if (namedMatch) {
    const monthIdx = MONTH_NAMES.findIndex(m => m.startsWith(namedMatch[1].slice(0, 3)));
    const day = parseInt(namedMatch[2]);
    if (monthIdx !== -1 && day >= 1 && day <= 31) {
      return { month: monthIdx + 1, day };
    }
  }

  // Format: "15 June" or "15 Jun"
  const reversedMatch = trimmed.match(/^(\d{1,2})\s+([a-z]+)$/);
  if (reversedMatch) {
    const monthIdx = MONTH_NAMES.findIndex(m => m.startsWith(reversedMatch[2].slice(0, 3)));
    const day = parseInt(reversedMatch[1]);
    if (monthIdx !== -1 && day >= 1 && day <= 31) {
      return { month: monthIdx + 1, day };
    }
  }

  return null;
}

function formatBirthday(month, day) {
  const monthName = MONTH_NAMES[month - 1];
  const capitalized = monthName.charAt(0).toUpperCase() + monthName.slice(1);
  const suffix =
    day === 1 || day === 21 || day === 31 ? 'st'
    : day === 2 || day === 22 ? 'nd'
    : day === 3 || day === 23 ? 'rd' : 'th';
  return `${capitalized} ${day}${suffix}`;
}

// ─── BIRTHDAY CHECK ─────────────────────────────────────
// Returns all users whose birthday is today (month + day match in Eastern time)
function getTodaysBirthdays() {
  const now = new Date(new Date().toLocaleString('en-US', { timeZone: 'America/New_York' }));
  const todayMonth = now.getMonth() + 1;
  const todayDay = now.getDate();

  const birthdays = loadBirthdays();
  return Object.entries(birthdays).filter(([, data]) => {
    return data.month === todayMonth && data.day === todayDay;
  });
}

// ─── ANNOUNCEMENT ───────────────────────────────────────
async function announceBirthdays(client, birthdayEntries) {
  if (!birthdayEntries.length) return;

  const channel = client.channels.cache.get(BIRTHDAY_CONFIG.announcementChannelId);
  if (!channel) {
    console.error('Birthday channel not found. Check BIRTHDAY_CONFIG.announcementChannelId in birthdays.js');
    return;
  }

  for (const [userId, data] of birthdayEntries) {
    const msg = BIRTHDAY_MESSAGES[Math.floor(Math.random() * BIRTHDAY_MESSAGES.length)];

    const embed = new EmbedBuilder()
      .setTitle(`🎂 Happy Birthday, ${data.displayName}!`)
      .setDescription(
        `Today is **${data.displayName}**'s birthday!\n\n` +
        `${msg}\n\n` +
        `*— The Cozy Collective 📖☕*`
      )
      .setColor(BIRTHDAY_CONFIG.embedColor)
      .setFooter({ text: 'The Cozy Collective · Every page, every person, every story matters.' })
      .setTimestamp();

    try {
      await channel.send({ content: `<@${userId}>`, embeds: [embed] });
      console.log(`Birthday announced for ${data.displayName}`);
    } catch (e) {
      console.error(`Birthday announce error for ${userId}:`, e.message);
    }
  }
}

// ─── SCHEDULER ──────────────────────────────────────────
// Checks every minute, fires at 9:00 AM Eastern on the dot
function startBirthdayChecker(client) {
  let lastCheckedDate = null;

  setInterval(async () => {
    const now = new Date(new Date().toLocaleString('en-US', { timeZone: 'America/New_York' }));
    const hour = now.getHours();
    const dateStr = now.toISOString().slice(0, 10);

    // Only fire once per day at 9 AM Eastern
    if (hour === BIRTHDAY_CONFIG.checkHourEastern && lastCheckedDate !== dateStr) {
      lastCheckedDate = dateStr;
      console.log(`Cedric checking birthdays for ${dateStr}...`);
      const todays = getTodaysBirthdays();
      if (todays.length) {
        await announceBirthdays(client, todays);
      } else {
        console.log('No birthdays today.');
      }
    }
  }, 60 * 1000); // check every minute

  console.log('Cedric birthday checker started (daily at 9 AM Eastern)');
}

// ─── COMMAND HANDLER ────────────────────────────────────
async function handleBirthdayCommand(message, args) {
  const sub = args[0]?.toLowerCase();
  const birthdays = loadBirthdays();

  // !birthday add <date>
  if (sub === 'add') {
    const input = args.slice(1).join(' ');
    if (!input) {
      return message.reply(
        '❌ Tell me your birthday!\n' +
        'Examples: `!birthday add June 15` · `!birthday add 6/15` · `!birthday add Jun 15`'
      );
    }

    const parsed = parseBirthday(input);
    if (!parsed) {
      return message.reply(
        "❌ Couldn't read that date. Try one of these:\n" +
        '`!birthday add June 15` · `!birthday add 6/15` · `!birthday add 15 June`'
      );
    }

    birthdays[message.author.id] = {
      month: parsed.month,
      day: parsed.day,
      displayName: message.member?.displayName || message.author.username,
      addedAt: new Date().toISOString(),
    };
    saveBirthdays(birthdays);

    const embed = new EmbedBuilder()
      .setDescription(
        `🎂 Got it! Your birthday is saved as **${formatBirthday(parsed.month, parsed.day)}**\n\n` +
        `Cedric will make sure the Collective celebrates you on your day 🤎📖`
      )
      .setColor(BIRTHDAY_CONFIG.embedColor);
    return message.reply({ embeds: [embed] });
  }

  // !birthday remove
  if (sub === 'remove') {
    if (!birthdays[message.author.id]) {
      return message.reply("You don't have a birthday saved.");
    }
    delete birthdays[message.author.id];
    saveBirthdays(birthdays);
    return message.reply('✅ Your birthday has been removed.');
  }

  // !birthday check
  if (sub === 'check') {
    const data = birthdays[message.author.id];
    if (!data) {
      return message.reply(
        "You haven't saved your birthday yet. Use `!birthday add <date>` to add it."
      );
    }
    const embed = new EmbedBuilder()
      .setDescription(`🎂 Your birthday is saved as **${formatBirthday(data.month, data.day)}**`)
      .setColor(BIRTHDAY_CONFIG.embedColor);
    return message.reply({ embeds: [embed] });
  }

  // !birthday list (mods only)
  if (sub === 'list') {
    if (!message.member?.permissions.has(PermissionFlagsBits.ManageMessages)) {
      return message.reply('❌ Only mods can view the full birthday list.');
    }

    const entries = Object.entries(birthdays);
    if (!entries.length) {
      return message.reply('No birthdays saved yet.');
    }

    // Sort by month then day
    entries.sort(([, a], [, b]) => {
      if (a.month !== b.month) return a.month - b.month;
      return a.day - b.day;
    });

    const lines = entries.map(([, data]) => {
      return `🎂 **${data.displayName}** — ${formatBirthday(data.month, data.day)}`;
    });

    const embed = new EmbedBuilder()
      .setTitle(`🎂 Cozy Collective Birthdays (${entries.length})`)
      .setDescription(lines.join('\n').slice(0, 4000))
      .setColor(BIRTHDAY_CONFIG.embedColor)
      .setFooter({ text: 'The Cozy Collective · Every page, every person, every story matters.' })
      .setTimestamp();
    return message.reply({ embeds: [embed] });
  }

  // !birthday today (mods only — manual trigger)
  if (sub === 'today') {
    if (!message.member?.permissions.has(PermissionFlagsBits.ManageMessages)) {
      return message.reply('❌ Only mods can trigger this.');
    }
    const todays = getTodaysBirthdays();
    if (!todays.length) {
      return message.reply('No birthdays today!');
    }
    await announceBirthdays(message.client, todays);
    return message.reply(`✅ Announced ${todays.length} birthday(s)!`);
  }

  // No subcommand — show usage
  return message.reply(
    '**Birthday commands:**\n' +
    '`!birthday add June 15` — Save your birthday\n' +
    '`!birthday check` — See your saved birthday\n' +
    '`!birthday remove` — Remove your birthday\n' +
    '`!birthday list` — (Mods) View all birthdays\n' +
    '`!birthday today` — (Mods) Trigger today\'s check'
  );
}

module.exports = {
  handleBirthdayCommand,
  startBirthdayChecker,
};
