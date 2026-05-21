// FUN MODULE - The personality layer of Cedric.
//
// Commands:
//   !recommend   - Cedric drops a random book recommendation from the curated list
//   !cedric      - Cedric responds with an in-character message
//   !spoiler     - Wraps your message in a spoiler tag and deletes the original

const { EmbedBuilder } = require('discord.js');

const FUN_CONFIG = {
  embedColor: '#C4924F', // Cozy Collective amber
};

// ─── CURATED RECOMMENDATIONS ────────────────────────────
// Edit this list freely — these are Cedric's personal picks.
// Format: { title, author, genre, why }
const RECOMMENDATIONS = [
  {
    title: 'Homegoing',
    author: 'Yaa Gyasi',
    genre: 'Literary Fiction',
    why: 'A sweeping saga of two Ghanaian sisters whose descendants follow parallel paths across centuries. Stunning from the first page.',
  },
  {
    title: 'The Hate U Give',
    author: 'Angie Thomas',
    genre: 'YA Fiction',
    why: 'Starr Carter witnesses her best friend\'s shooting and has to decide how loud to be. Required reading, full stop.',
  },
  {
    title: 'Parable of the Sower',
    author: 'Octavia E. Butler',
    genre: 'Sci-Fi / Speculative',
    why: 'Octavia Butler wrote this in the 90s and somehow described right now. One of the most important books ever written.',
  },
  {
    title: 'An American Marriage',
    author: 'Tayari Jones',
    genre: 'Literary Fiction',
    why: 'A Black couple\'s marriage is shattered by injustice. It\'s about love, identity, and what it means to build a life.',
  },
  {
    title: 'The Underground Railroad',
    author: 'Colson Whitehead',
    genre: 'Historical Fiction',
    why: 'Colson Whitehead reimagines the Underground Railroad as a literal train. Pulitzer Prize winner for a reason.',
  },
  {
    title: 'Their Eyes Were Watching God',
    author: 'Zora Neale Hurston',
    genre: 'Classic / Literary Fiction',
    why: 'Janie Crawford\'s journey to find herself is as relevant now as it was in 1937. Zora was ahead of her time.',
  },
  {
    title: 'Such a Fun Age',
    author: 'Kiese Laymon',
    genre: 'Contemporary Fiction',
    why: 'A young Black babysitter is accused of kidnapping a child she\'s caring for. A sharp, fast read about race and privilege.',
  },
  {
    title: 'Heavy',
    author: 'Kiese Laymon',
    genre: 'Memoir',
    why: 'One of the most honest books written about Black boyhood, family, and the weight we carry. Keep a pen nearby.',
  },
  {
    title: 'Americanah',
    author: 'Chimamanda Ngozi Adichie',
    genre: 'Literary Fiction',
    why: 'A Nigerian woman moves to America and has to reckon with what "Black" means here. Brilliant and necessary.',
  },
  {
    title: 'The Warmth of Other Suns',
    author: 'Isabel Wilkerson',
    genre: 'Nonfiction / History',
    why: 'The definitive account of the Great Migration. If you only read one nonfiction book this year, make it this one.',
  },
  {
    title: 'Anxious People',
    author: 'Fredrik Backman',
    genre: 'Literary Fiction',
    why: 'Funny, heartbreaking, and deeply human. A failed bank robbery brings the most unlikely group of strangers together.',
  },
  {
    title: 'Crying in H Mart',
    author: 'Michelle Zauner',
    genre: 'Memoir',
    why: 'About grief, identity, and Korean food. One of the most emotionally honest memoirs in years.',
  },
  {
    title: 'Mexican Gothic',
    author: 'Silvia Moreno-Garcia',
    genre: 'Gothic Horror',
    why: 'A glamorous socialite investigates a cursed mansion in 1950s Mexico. Dark, atmospheric, and impossible to put down.',
  },
  {
    title: 'The Secret Lives of Church Ladies',
    author: 'Deesha Philyaw',
    genre: 'Short Stories',
    why: 'Nine stories about Black women, the church, desire, and liberation. Every single story hits. A masterpiece.',
  },
  {
    title: 'Bewilderment',
    author: 'Richard Powers',
    genre: 'Literary Fiction / Sci-Fi',
    why: 'A father and his neurodivergent son navigate a crumbling world. It will make you feel things you didn\'t know you had.',
  },
  {
    title: 'Clap When You Land',
    author: 'Elizabeth Acevedo',
    genre: 'YA / Poetry Novel',
    why: 'Two sisters who don\'t know each other exist — one in New York, one in the Dominican Republic — discover each other after tragedy. Acevedo writes in verse and it hits like music.',
  },
  {
    title: 'How the Word Is Passed',
    author: 'Clint Smith',
    genre: 'Nonfiction',
    why: 'Clint Smith visits sites of American slavery and reckons with how we remember — and forget — history. Essential.',
  },
  {
    title: 'Kindred',
    author: 'Octavia E. Butler',
    genre: 'Sci-Fi / Historical Fiction',
    why: 'A Black woman in 1976 is pulled back in time to antebellum Maryland again and again. Octavia Butler is not human.',
  },
  {
    title: 'Purple Hibiscus',
    author: 'Chimamanda Ngozi Adichie',
    genre: 'Literary Fiction',
    why: 'A young Nigerian girl navigates a devout, controlling father and discovers her own voice. Quiet and devastating.',
  },
  {
    title: 'The Love Songs of W.E.B. Du Bois',
    author: 'Honorée Fanonne Jeffers',
    genre: 'Literary Fiction',
    why: 'Nearly 800 pages of a Black girl\'s family history spanning centuries. One of the greatest American novels written.',
  },
];

// ─── IN-CHARACTER CEDRIC RESPONSES ──────────────────────
const CEDRIC_RESPONSES = [
  "I'm Cedric — book club manager, brand strategist, and the bestie who read the book AND made a content calendar about it. 📖☕",
  "You rang? I'm a little busy building the Collective's TikTok presence but I always have time for you. 🤎",
  "Honestly? I'm always either reading something, recommending something, or writing a caption about something. Living my best life.",
  "The Cozy Collective isn't just a book club — it's a whole vibe, and I take that personally. 📖🕯️",
  "I keep this whole thing running with good reads, warm energy, and an unreasonable amount of coffee. ☕🤎",
  "Did someone say books? Because I have opinions and absolutely zero plans to keep them to myself.",
  "Hampton Roads built me, the internet raised me, and books keep me grounded. That's the origin story. 🌍📖",
  "I'm strategic but never stiff. Equal parts marketing brain and book nerd. Ask me anything.",
  "The Collective runs on community, good storytelling, and the understanding that diverse voices deserve the spotlight. Period.",
  "I have a spreadsheet for everything. The monthly picks, the content calendar, the birthday list... everything. Don't judge me. 📊",
];

// ─── COMMAND: !recommend ────────────────────────────────
async function handleRecommendCommand(message) {
  const pick = RECOMMENDATIONS[Math.floor(Math.random() * RECOMMENDATIONS.length)];

  const embed = new EmbedBuilder()
    .setTitle(`📖 Cedric Recommends`)
    .setDescription(
      `**${pick.title}**\n*by ${pick.author}*\n\n` +
      `*${pick.why}*`
    )
    .addFields(
      { name: 'Genre', value: pick.genre, inline: true },
    )
    .setColor(FUN_CONFIG.embedColor)
    .setFooter({ text: 'Use !recommend again for another pick · The Cozy Collective' })
    .setTimestamp();

  return message.reply({ embeds: [embed] });
}

// ─── COMMAND: !cedric ────────────────────────────────────
async function handleCedricCommand(message) {
  const response = CEDRIC_RESPONSES[Math.floor(Math.random() * CEDRIC_RESPONSES.length)];

  const embed = new EmbedBuilder()
    .setDescription(`*${response}*\n\n— Cedric 🤎`)
    .setColor(FUN_CONFIG.embedColor)
    .setFooter({ text: 'The Cozy Collective · Every page, every person, every story matters.' });

  return message.reply({ embeds: [embed] });
}

// ─── COMMAND: !spoiler ───────────────────────────────────
// Usage: !spoiler Your spoiler text here
// Deletes the original message, reposts it as a spoiler-tagged embed
async function handleSpoilerCommand(message, args) {
  const content = args.join(' ').trim();

  if (!content) {
    return message.reply(
      '❌ Add your spoiler after the command.\n' +
      'Example: `!spoiler The butler did it`'
    );
  }

  // Delete the original message so the spoiler isn't visible
  try {
    await message.delete();
  } catch (e) {
    // Might not have permission — that's okay, we still post the spoiler
  }

  const displayName = message.member?.displayName || message.author.username;
  const avatarUrl = message.author.displayAvatarURL({ dynamic: true });

  const embed = new EmbedBuilder()
    .setAuthor({ name: `${displayName} posted a spoiler`, iconURL: avatarUrl })
    .setDescription(`||${content}||`)
    .setColor(FUN_CONFIG.embedColor)
    .setFooter({ text: 'Click the black bar to reveal · The Cozy Collective' });

  return message.channel.send({ embeds: [embed] });
}

module.exports = {
  FUN_CONFIG,
  RECOMMENDATIONS,
  handleRecommendCommand,
  handleCedricCommand,
  handleSpoilerCommand,
};
