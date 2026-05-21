// REGION SETUP MODULE
// Run !region-setup in your roles-select channel to post all 9 region embeds.
// Members react to get their region role which unlocks their hidden regional channels.
// Admin only command.

const { EmbedBuilder, PermissionFlagsBits } = require('discord.js');

// Replace with your actual roles-select channel ID
const ROLES_CHANNEL_ID = 'YOUR_ROLES_CHANNEL_ID';

// Region definitions — replace each roleId with your actual Discord role IDs.
// The DMV region is home base since The Cozy Collective is rooted in Hampton Roads, VA.
const REGIONS = [
  {
    name: 'Hampton Roads & DMV',
    emoji: '🏛️',
    roleId: 'ROLE_ID_DMV',
    color: '#C4924F',  // Cozy Collective amber — home region gets the brand color
    cities: 'Virginia, Maryland, Washington DC, Delaware · Home base of The Cozy Collective',
  },
  {
    name: 'The Carolinas',
    emoji: '🌿',
    roleId: 'ROLE_ID_CAROLINAS',
    color: '#8FAF72',
    cities: 'North Carolina, South Carolina',
  },
  {
    name: 'The South',
    emoji: '🍑',
    roleId: 'ROLE_ID_SOUTH',
    color: '#C0654A',
    cities: 'Georgia, Florida, Alabama, Mississippi, Tennessee, Louisiana',
  },
  {
    name: 'Down South',
    emoji: '🤠',
    roleId: 'ROLE_ID_DOWNSOUTH',
    color: '#7DAF82',
    cities: 'Texas, Oklahoma, Arkansas, Kentucky, West Virginia',
  },
  {
    name: 'Tri-State',
    emoji: '🗽',
    roleId: 'ROLE_ID_TRISTATE',
    color: '#7289DA',
    cities: 'New York, New Jersey, Connecticut, Pennsylvania',
  },
  {
    name: 'New England',
    emoji: '🦞',
    roleId: 'ROLE_ID_NEWENGLAND',
    color: '#A63D3D',
    cities: 'Massachusetts, Rhode Island, Vermont, New Hampshire, Maine',
  },
  {
    name: 'Midwest',
    emoji: '🌽',
    roleId: 'ROLE_ID_MIDWEST',
    color: '#C8A97E',
    cities: 'Ohio, Michigan, Illinois, Indiana, Missouri, Wisconsin, Minnesota, Iowa, Kansas, Nebraska, North Dakota, South Dakota',
  },
  {
    name: 'Out West',
    emoji: '🌵',
    roleId: 'ROLE_ID_OUTWEST',
    color: '#D4A96A',
    cities: 'California, Arizona, Nevada, Oregon, Washington, Colorado, Montana, Wyoming, Idaho, Utah, New Mexico, Alaska, Hawaii',
  },
  {
    name: 'International',
    emoji: '🌍',
    roleId: 'ROLE_ID_INTERNATIONAL',
    color: '#6B8E9F',
    cities: 'Reading with us from outside the US — welcome to the Collective 🤎',
  },
];

async function handleRegionSetup(message) {
  if (!message.member?.permissions.has(PermissionFlagsBits.Administrator)) {
    return message.reply('❌ Only admins can run this command.');
  }

  const channel = message.client.channels.cache.get(ROLES_CHANNEL_ID);
  if (!channel) {
    return message.reply('❌ Roles channel not found. Check ROLES_CHANNEL_ID in regionsetup.js');
  }

  await message.reply(`✅ Posting region embeds in <#${ROLES_CHANNEL_ID}>...`);

  // Header embed
  const headerEmbed = new EmbedBuilder()
    .setTitle('🗺️ Where Are You Reading From?')
    .setDescription(
      'React to the embed that matches your region to unlock your regional channel!\n\n' +
      'Your region is also auto-assigned when you pin yourself to the map with `!map add City, State`.\n\n' +
      '**You can only be in one region at a time.** If you move, just re-run `!map add` with your new location.\n\n' +
      '> 🏛️ **Hampton Roads & DMV** is our home base — but The Cozy Collective is for every reader, everywhere.'
    )
    .setColor('#C4924F')
    .setFooter({ text: 'The Cozy Collective · Every page, every person, every story matters.' });

  await channel.send({ embeds: [headerEmbed] });

  // Post each region embed with its reaction
  for (const region of REGIONS) {
    const embed = new EmbedBuilder()
      .setTitle(`${region.emoji} ${region.name}`)
      .setDescription(
        `React with ${region.emoji} to join **${region.name}**\n\n` +
        `**Includes:**\n${region.cities}`
      )
      .setColor(region.color)
      .setFooter({ text: `Role: ${region.name}` });

    const posted = await channel.send({ embeds: [embed] });
    await posted.react(region.emoji);

    // Small delay to avoid Discord rate limits
    await new Promise(resolve => setTimeout(resolve, 1000));
  }

  return message.reply('✅ All 9 region embeds posted!');
}

// Handle reaction add — assigns region role
async function handleRegionReactionAdd(reaction, user, guild) {
  if (user.bot) return;

  const region = REGIONS.find(r => r.emoji === reaction.emoji.name);
  if (!region) return;

  const member = await guild.members.fetch(user.id).catch(() => null);
  if (!member) return;

  // Remove all other region roles first
  const allRegionRoleIds = REGIONS.map(r => r.roleId);
  const toRemove = member.roles.cache.filter(r => allRegionRoleIds.includes(r.id));
  for (const [, role] of toRemove) {
    await member.roles.remove(role).catch(() => {});
  }

  // Assign the new region role
  await member.roles.add(region.roleId).catch(e =>
    console.error(`Region role add error: ${e.message}`)
  );
}

// Handle reaction remove — removes region role
async function handleRegionReactionRemove(reaction, user, guild) {
  if (user.bot) return;

  const region = REGIONS.find(r => r.emoji === reaction.emoji.name);
  if (!region) return;

  const member = await guild.members.fetch(user.id).catch(() => null);
  if (!member) return;

  await member.roles.remove(region.roleId).catch(() => {});
}

module.exports = {
  REGIONS,
  handleRegionSetup,
  handleRegionReactionAdd,
  handleRegionReactionRemove,
};
