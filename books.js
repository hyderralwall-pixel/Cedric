// BOOKS MODULE - Book management for The Cozy Collective.
//
// Commands:
//   !bookpick                    - Show the current monthly pick
//   !setbook [title] | [author] | [pages] | [description]  - (Mods) Set the current pick
//   !nominate [book title]       - Submit a book nomination
//   !nominations                 - View all current nominations
//   !clearnominations            - (Mods) Wipe nominations after a vote
//   !bookvote                    - (Mods) Launch a Discord poll for next month's pick
//   !checkin [page or %]         - Log your reading progress
//   !progress                    - Show reading progress leaderboard
//   !discussion                  - Post this month's discussion questions
//   !setdiscussion               - (Mods) Set discussion questions (interactive prompt)

const { EmbedBuilder, PermissionFlagsBits } = require('discord.js');
const fs = require('fs');
const path = require('path');

// ─── CONFIG ─────────────────────────────────────────────
const BOOKS_CONFIG = {
  announcementChannelId: 'YOUR_ANNOUNCEMENTS_CHANNEL_ID', // #announcements
  currentReadChannelId:  'YOUR_CURRENT_READ_CHANNEL_ID',  // #current-read
  embedColor:            '#C4924F',                        // Cozy Collective amber
};

// ─── DATA ───────────────────────────────────────────────
function getDataDir() {
  return process.env.RAILWAY_VOLUME_MOUNT_PATH
    ? path.join(process.env.RAILWAY_VOLUME_MOUNT_PATH, 'data')
    : path.join(__dirname, 'data');
}

function getDataFile(filename) {
  const dir = getDataDir();
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  return path.join(dir, filename);
}

function loadJson(filename, fallback) {
  try {
    const file = getDataFile(filename);
    if (fs.existsSync(file)) return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (e) {
    console.error(`Error loading ${filename}:`, e.message);
  }
  return fallback;
}

function saveJson(filename, data) {
  try {
    fs.writeFileSync(getDataFile(filename), JSON.stringify(data, null, 2));
  } catch (e) {
    console.error(`Error saving ${filename}:`, e.message);
  }
}

// ─── DATA ACCESSORS ─────────────────────────────────────
function loadCurrentBook()   { return loadJson('current-book.json', null); }
function saveCurrentBook(d)  { saveJson('current-book.json', d); }

function loadNominations()   { return loadJson('nominations.json', []); }
function saveNominations(d)  { saveJson('nominations.json', d); }

function loadProgress()      { return loadJson('reading-progress.json', {}); }
function saveProgress(d)     { saveJson('reading-progress.json', d); }

function loadDiscussion()    { return loadJson('discussion-questions.json', null); }
function saveDiscussion(d)   { saveJson('discussion-questions.json', d); }

// ─── COMMAND: !bookpick ─────────────────────────────────
async function handleBookPickCommand(message) {
  const book = loadCurrentBook();

  if (!book) {
    return message.reply(
      "No book pick set yet! Mods can use `!setbook Title | Author | Pages | Description` to set it. 📖"
    );
  }

  const embed = new EmbedBuilder()
    .setTitle(`📖 This Month's Pick`)
    .setDescription(
      `**${book.title}**\n*by ${book.author}*\n\n` +
      `${book.description || ''}`
    )
    .addFields(
      { name: '📄 Pages', value: book.pages ? `${book.pages}` : 'TBD', inline: true },
      { name: '📅 Set', value: book.setAt ? new Date(book.setAt).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }) : 'N/A', inline: true },
    )
    .setColor(BOOKS_CONFIG.embedColor)
    .setFooter({ text: 'The Cozy Collective · Every page, every person, every story matters.' })
    .setTimestamp();

  if (book.coverUrl) embed.setThumbnail(book.coverUrl);

  return message.reply({ embeds: [embed] });
}

// ─── COMMAND: !setbook (mods) ───────────────────────────
// Usage: !setbook Title | Author | Pages | Description
// Cover URL is optional: !setbook Title | Author | Pages | Description | https://...
async function handleSetBookCommand(message, args) {
  if (!message.member?.permissions.has(PermissionFlagsBits.ManageMessages)) {
    return message.reply('❌ Only mods can set the book pick.');
  }

  const input = args.join(' ');
  const parts = input.split('|').map(p => p.trim());

  if (parts.length < 2) {
    return message.reply(
      '❌ Use the format: `!setbook Title | Author | Pages | Description`\n' +
      'Example: `!setbook Homegoing | Yaa Gyasi | 320 | A sweeping story of two sisters...`\n' +
      'Pages and description are optional.'
    );
  }

  const [title, author, pages, description, coverUrl] = parts;

  if (!title || !author) {
    return message.reply('❌ Title and author are required.');
  }

  const book = {
    title,
    author,
    pages: pages && !isNaN(pages) ? parseInt(pages) : null,
    description: description || null,
    coverUrl: coverUrl && coverUrl.startsWith('http') ? coverUrl : null,
    setAt: new Date().toISOString(),
    setBy: message.author.id,
  };

  saveCurrentBook(book);

  // Also clear progress when a new book is set
  saveProgress({});

  const embed = new EmbedBuilder()
    .setTitle('📖 New Monthly Pick Set!')
    .setDescription(
      `**${book.title}**\n*by ${book.author}*\n\n` +
      `${book.description || '*No description added.*'}`
    )
    .addFields(
      { name: '📄 Pages', value: book.pages ? `${book.pages}` : 'TBD', inline: true },
    )
    .setColor(BOOKS_CONFIG.embedColor)
    .setFooter({ text: 'Reading progress has been reset for the new book.' })
    .setTimestamp();

  if (book.coverUrl) embed.setThumbnail(book.coverUrl);

  // Post in announcements channel
  const announceChannel = message.client.channels.cache.get(BOOKS_CONFIG.announcementChannelId);
  if (announceChannel && announceChannel.id !== message.channel.id) {
    await announceChannel.send({ embeds: [embed] }).catch(e =>
      console.error('Book pick announcement error:', e.message)
    );
    return message.reply(`✅ Book pick set and announced in <#${BOOKS_CONFIG.announcementChannelId}>!`);
  }

  return message.reply({ embeds: [embed] });
}

// ─── COMMAND: !nominate ─────────────────────────────────
async function handleNominateCommand(message, args) {
  const input = args.join(' ').trim();

  if (!input) {
    return message.reply(
      '❌ Tell me what book you want to nominate!\n' +
      'Example: `!nominate Homegoing by Yaa Gyasi`'
    );
  }

  if (input.length > 200) {
    return message.reply('❌ That nomination is too long. Keep it under 200 characters.');
  }

  const nominations = loadNominations();

  // Check if this user already nominated this exact title (case-insensitive)
  const isDuplicate = nominations.some(
    n => n.userId === message.author.id &&
         n.title.toLowerCase() === input.toLowerCase()
  );

  if (isDuplicate) {
    return message.reply(`You already nominated **${input}**! 📖`);
  }

  // Cap at 3 nominations per person
  const userNoms = nominations.filter(n => n.userId === message.author.id);
  if (userNoms.length >= 3) {
    return message.reply(
      "You've already submitted 3 nominations — that's the max! " +
      "Use `!nominations` to see the full list. 📖"
    );
  }

  nominations.push({
    title: input,
    userId: message.author.id,
    displayName: message.member?.displayName || message.author.username,
    nominatedAt: new Date().toISOString(),
  });
  saveNominations(nominations);

  const embed = new EmbedBuilder()
    .setDescription(
      `📖 **${message.member?.displayName || message.author.username}** nominated:\n\n` +
      `**${input}**\n\n` +
      `Use \`!nominations\` to see the full list.`
    )
    .setColor(BOOKS_CONFIG.embedColor);

  return message.reply({ embeds: [embed] });
}

// ─── COMMAND: !nominations ──────────────────────────────
async function handleNominationsCommand(message) {
  const nominations = loadNominations();

  if (!nominations.length) {
    return message.reply(
      "No nominations yet! Use `!nominate [book title]` to submit one. 📖"
    );
  }

  const lines = nominations.map((n, i) => {
    return `**${i + 1}.** ${n.title} — *${n.displayName}*`;
  });

  const embed = new EmbedBuilder()
    .setTitle(`📖 Current Nominations (${nominations.length})`)
    .setDescription(lines.join('\n').slice(0, 4000))
    .setColor(BOOKS_CONFIG.embedColor)
    .setFooter({ text: 'Use !nominate [book title] to add yours · Max 3 per person' })
    .setTimestamp();

  return message.reply({ embeds: [embed] });
}

// ─── COMMAND: !clearnominations (mods) ──────────────────
async function handleClearNominationsCommand(message) {
  if (!message.member?.permissions.has(PermissionFlagsBits.ManageMessages)) {
    return message.reply('❌ Only mods can clear nominations.');
  }

  const nominations = loadNominations();
  if (!nominations.length) {
    return message.reply('No nominations to clear.');
  }

  saveNominations([]);
  return message.reply(`✅ Cleared ${nominations.length} nomination(s).`);
}

// ─── COMMAND: !bookvote (mods) ──────────────────────────
// Posts the top nominations as a Discord native poll
async function handleBookVoteCommand(message) {
  if (!message.member?.permissions.has(PermissionFlagsBits.ManageMessages)) {
    return message.reply('❌ Only mods can launch a vote.');
  }

  const nominations = loadNominations();
  if (nominations.length < 2) {
    return message.reply(
      '❌ Need at least 2 nominations before launching a vote. ' +
      `There ${nominations.length === 1 ? 'is' : 'are'} currently **${nominations.length}**.`
    );
  }

  // Cap at 10 options (Discord poll limit)
  const options = nominations.slice(0, 10);

  // Build the poll using Discord's native poll format
  // Note: Discord.js v14.16+ supports polls natively
  // If your version doesn't support polls, we fall back to reaction voting
  try {
    const pollEmbed = new EmbedBuilder()
      .setTitle('📖 Vote for Next Month\'s Pick!')
      .setDescription(
        options.map((n, i) => `${i + 1}. **${n.title}** — *${n.displayName}*`).join('\n') +
        '\n\nReact below to cast your vote! 🗳️'
      )
      .setColor(BOOKS_CONFIG.embedColor)
      .setFooter({ text: 'Voting closes when the mods say so · The Cozy Collective' })
      .setTimestamp();

    const NUMBER_EMOJIS = ['1️⃣','2️⃣','3️⃣','4️⃣','5️⃣','6️⃣','7️⃣','8️⃣','9️⃣','🔟'];

    const voteChannel = message.client.channels.cache.get(BOOKS_CONFIG.currentReadChannelId)
      || message.channel;

    const pollMsg = await voteChannel.send({ embeds: [pollEmbed] });

    for (let i = 0; i < options.length; i++) {
      await pollMsg.react(NUMBER_EMOJIS[i]);
      await new Promise(r => setTimeout(r, 600));
    }

    if (voteChannel.id !== message.channel.id) {
      return message.reply(`✅ Vote posted in <#${voteChannel.id}>!`);
    }
  } catch (e) {
    console.error('Book vote error:', e.message);
    return message.reply("❌ Couldn't launch the vote. Try again.");
  }
}

// ─── COMMAND: !checkin ──────────────────────────────────
// Usage: !checkin 150   (page number)
//        !checkin 45%   (percentage)
//        !checkin done  (finished)
async function handleCheckInCommand(message, args) {
  const book = loadCurrentBook();
  if (!book) {
    return message.reply("No book pick set yet! Check back once mods set this month's read. 📖");
  }

  const input = args[0]?.trim();
  if (!input) {
    return message.reply(
      '❌ Tell me where you are!\n' +
      'Examples: `!checkin 150` (page) · `!checkin 45%` (percent) · `!checkin done`'
    );
  }

  const progress = loadProgress();
  const userId = message.author.id;
  const displayName = message.member?.displayName || message.author.username;
  let page = null;
  let percent = null;
  let done = false;

  if (input.toLowerCase() === 'done' || input.toLowerCase() === 'finished') {
    done = true;
    page = book.pages || null;
    percent = 100;
  } else if (input.endsWith('%')) {
    const val = parseFloat(input);
    if (isNaN(val) || val < 0 || val > 100) {
      return message.reply('❌ Percentage must be between 0 and 100. Example: `!checkin 45%`');
    }
    percent = Math.round(val);
    page = book.pages ? Math.round((percent / 100) * book.pages) : null;
  } else {
    const val = parseInt(input);
    if (isNaN(val) || val < 0) {
      return message.reply(
        '❌ Use a page number, a percentage, or "done".\n' +
        'Examples: `!checkin 150` · `!checkin 45%` · `!checkin done`'
      );
    }
    page = val;
    percent = book.pages ? Math.min(100, Math.round((val / book.pages) * 100)) : null;

    if (book.pages && page > book.pages) {
      return message.reply(
        `❌ This book only has ${book.pages} pages. Use \`!checkin done\` if you finished it!`
      );
    }
  }

  progress[userId] = {
    displayName,
    page,
    percent,
    done,
    updatedAt: new Date().toISOString(),
  };
  saveProgress(progress);

  // Build progress bar visual
  const barFilled = percent !== null ? Math.round(percent / 10) : 0;
  const bar = '█'.repeat(barFilled) + '░'.repeat(10 - barFilled);

  let statusLine;
  if (done) {
    statusLine = `✅ **Finished!** You read the whole book. 🎉`;
  } else if (page !== null && percent !== null) {
    statusLine = `📄 Page **${page}**${book.pages ? ` of ${book.pages}` : ''} · **${percent}%**\n\`${bar}\``;
  } else if (page !== null) {
    statusLine = `📄 Page **${page}**\n\`${bar}\``;
  } else {
    statusLine = `📊 **${percent}%**\n\`${bar}\``;
  }

  const embed = new EmbedBuilder()
    .setDescription(
      `📖 **${displayName}** checked in on **${book.title}**\n\n${statusLine}`
    )
    .setColor(BOOKS_CONFIG.embedColor)
    .setFooter({ text: 'Use !progress to see the full leaderboard' });

  return message.reply({ embeds: [embed] });
}

// ─── COMMAND: !progress ─────────────────────────────────
async function handleProgressCommand(message) {
  const book = loadCurrentBook();
  const progress = loadProgress();
  const entries = Object.values(progress);

  if (!entries.length) {
    return message.reply(
      "Nobody's checked in yet! Use `!checkin [page or %]` to log your progress. 📖"
    );
  }

  // Sort: done first, then by percent desc, then by page desc
  entries.sort((a, b) => {
    if (a.done && !b.done) return -1;
    if (!a.done && b.done) return 1;
    if (b.percent !== a.percent) return (b.percent || 0) - (a.percent || 0);
    return (b.page || 0) - (a.page || 0);
  });

  const lines = entries.map((e, i) => {
    const barFilled = e.percent !== null ? Math.round(e.percent / 10) : 0;
    const bar = '█'.repeat(barFilled) + '░'.repeat(10 - barFilled);
    let stat;
    if (e.done) {
      stat = `✅ Done`;
    } else if (e.page !== null && e.percent !== null) {
      stat = `p.${e.page} · ${e.percent}%`;
    } else if (e.percent !== null) {
      stat = `${e.percent}%`;
    } else {
      stat = `p.${e.page}`;
    }
    return `**${i + 1}.** ${e.displayName}\n\`${bar}\` ${stat}`;
  });

  const embed = new EmbedBuilder()
    .setTitle(`📖 Reading Progress${book ? ` — ${book.title}` : ''}`)
    .setDescription(lines.join('\n\n').slice(0, 4000))
    .setColor(BOOKS_CONFIG.embedColor)
    .setFooter({ text: `${entries.length} reader${entries.length === 1 ? '' : 's'} checked in · Use !checkin to log yours` })
    .setTimestamp();

  return message.reply({ embeds: [embed] });
}

// ─── COMMAND: !discussion ───────────────────────────────
async function handleDiscussionCommand(message) {
  const discussion = loadDiscussion();
  const book = loadCurrentBook();

  if (!discussion || !discussion.questions?.length) {
    return message.reply(
      "No discussion questions set yet! Mods can use `!setdiscussion` to add them. 📖"
    );
  }

  const questionLines = discussion.questions
    .map((q, i) => `**${i + 1}.** ${q}`)
    .join('\n\n');

  const embed = new EmbedBuilder()
    .setTitle(`💬 Discussion Questions${book ? ` — ${book.title}` : ''}`)
    .setDescription(questionLines.slice(0, 4000))
    .setColor(BOOKS_CONFIG.embedColor)
    .setFooter({ text: 'The Cozy Collective · Every page, every person, every story matters.' })
    .setTimestamp();

  return message.reply({ embeds: [embed] });
}

// ─── COMMAND: !setdiscussion (mods) ─────────────────────
// Interactive — bot DMs the mod a prompt, they reply with questions one per line
async function handleSetDiscussionCommand(message) {
  if (!message.member?.permissions.has(PermissionFlagsBits.ManageMessages)) {
    return message.reply('❌ Only mods can set discussion questions.');
  }

  const prompt = await message.reply(
    '📝 Send me the discussion questions — **one per line**. I\'ll save them all.\n' +
    'You have 3 minutes. Type `cancel` to stop.'
  );

  const filter = m => m.author.id === message.author.id;
  let collected;
  try {
    const collection = await message.channel.awaitMessages({
      filter,
      max: 1,
      time: 3 * 60 * 1000,
      errors: ['time'],
    });
    collected = collection.first();
  } catch {
    return prompt.reply('⏱️ Timed out. Run `!setdiscussion` again when you\'re ready.');
  }

  if (collected.content.toLowerCase() === 'cancel') {
    return collected.reply('Cancelled. Run `!setdiscussion` again when you\'re ready.');
  }

  const questions = collected.content
    .split('\n')
    .map(q => q.trim())
    .filter(q => q.length > 0);

  if (!questions.length) {
    return collected.reply("❌ Didn't catch any questions. Try again.");
  }

  const book = loadCurrentBook();
  saveDiscussion({
    questions,
    bookTitle: book?.title || null,
    setAt: new Date().toISOString(),
    setBy: message.author.id,
  });

  const preview = questions.map((q, i) => `**${i + 1}.** ${q}`).join('\n');
  const embed = new EmbedBuilder()
    .setTitle(`✅ Discussion Questions Saved (${questions.length})`)
    .setDescription(preview.slice(0, 4000))
    .setColor(BOOKS_CONFIG.embedColor)
    .setFooter({ text: 'Members can now use !discussion to read these' });

  return collected.reply({ embeds: [embed] });
}

module.exports = {
  BOOKS_CONFIG,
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
};
