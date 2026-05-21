// MAP MODULE - Location tracking for The Cozy Collective.
//
// Commands:
//   !map                       - Show the community map link + stats
//   !map add <city, ST>        - Pin yourself to the map (city and state only)
//   !map remove                - Remove yourself from the map
//   !map list                  - Show everyone who's opted in and their locations
//   !map export                - (Mods only) Dump all locations for updating Google Maps
//
// Locations are opt-in only. Only members who run !map add are listed.
// Members can remove themselves anytime with !map remove.
//
// When a member adds their location, Cedric auto-assigns their region role
// which unlocks their hidden regional channel.

const { EmbedBuilder, PermissionFlagsBits } = require('discord.js');
const fs = require('fs');
const path = require('path');

// ─── CONFIG ─────────────────────────────────────────────
const MAP_CONFIG = {
  googleMapsUrl: 'YOUR_GOOGLE_MAPS_URL_HERE',    // Replace with your community map URL
  embedColor: '#C4924F',                          // Cozy Collective amber
  travelingChannelId: 'YOUR_TRAVELING_CHANNEL_ID', // Replace with your channel ID
};

// ─── REGION ROLES ───────────────────────────────────────
// When a member runs !map add, Cedric auto-assigns their region role
// which unlocks their hidden regional channel.
// Replace the roleId strings with your actual Discord role IDs.
const REGION_ROLES = {
  roleIds: {
    tristate:   'ROLE_ID_TRISTATE',
    newengland: 'ROLE_ID_NEWENGLAND',
    dmv:        'ROLE_ID_DMV',
    carolinas:  'ROLE_ID_CAROLINAS',
    south:      'ROLE_ID_SOUTH',
    midwest:    'ROLE_ID_MIDWEST',
    downsouth:  'ROLE_ID_DOWNSOUTH',
    outwest:    'ROLE_ID_OUTWEST',
    international: 'ROLE_ID_INTERNATIONAL',
  },
  stateMap: {
    // Tri-State
    NY: 'tristate', NJ: 'tristate', CT: 'tristate', PA: 'tristate',
    // New England
    MA: 'newengland', RI: 'newengland', VT: 'newengland',
    NH: 'newengland', ME: 'newengland',
    // DMV (home region — Hampton Roads is here)
    DC: 'dmv', MD: 'dmv', VA: 'dmv', DE: 'dmv',
    // Carolinas
    NC: 'carolinas', SC: 'carolinas',
    // The South
    GA: 'south', FL: 'south', AL: 'south',
    MS: 'south', TN: 'south', LA: 'south',
    // Midwest
    OH: 'midwest', MI: 'midwest', IL: 'midwest',
    IN: 'midwest', MO: 'midwest', WI: 'midwest', MN: 'midwest',
    ND: 'midwest', SD: 'midwest', NE: 'midwest', KS: 'midwest', IA: 'midwest',
    // Down South
    TX: 'downsouth', OK: 'downsouth', AR: 'downsouth',
    KY: 'downsouth', WV: 'downsouth',
    // Out West
    CA: 'outwest', AZ: 'outwest', NV: 'outwest',
    OR: 'outwest', WA: 'outwest', CO: 'outwest', MT: 'outwest',
    WY: 'outwest', ID: 'outwest', UT: 'outwest', NM: 'outwest',
    AK: 'outwest', HI: 'outwest',
  },
};

const REGION_NAMES = {
  tristate:      'Tri-State',
  newengland:    'New England',
  dmv:           'DMV/Hampton Roads',
  carolinas:     'The Carolinas',
  south:         'The South',
  midwest:       'Midwest',
  downsouth:     'Down South',
  outwest:       'Out West',
  international: 'International',
};

// Full state name → abbreviation lookup
const STATE_NAME_TO_ABBR = {
  'alabama': 'AL', 'alaska': 'AK', 'arizona': 'AZ', 'arkansas': 'AR',
  'california': 'CA', 'colorado': 'CO', 'connecticut': 'CT', 'delaware': 'DE',
  'florida': 'FL', 'georgia': 'GA', 'hawaii': 'HI', 'idaho': 'ID',
  'illinois': 'IL', 'indiana': 'IN', 'iowa': 'IA', 'kansas': 'KS',
  'kentucky': 'KY', 'louisiana': 'LA', 'maine': 'ME', 'maryland': 'MD',
  'massachusetts': 'MA', 'michigan': 'MI', 'minnesota': 'MN', 'mississippi': 'MS',
  'missouri': 'MO', 'montana': 'MT', 'nebraska': 'NE', 'nevada': 'NV',
  'new hampshire': 'NH', 'new jersey': 'NJ', 'new mexico': 'NM', 'new york': 'NY',
  'north carolina': 'NC', 'north dakota': 'ND', 'ohio': 'OH', 'oklahoma': 'OK',
  'oregon': 'OR', 'pennsylvania': 'PA', 'rhode island': 'RI', 'south carolina': 'SC',
  'south dakota': 'SD', 'tennessee': 'TN', 'texas': 'TX', 'utah': 'UT',
  'vermont': 'VT', 'virginia': 'VA', 'washington': 'WA', 'west virginia': 'WV',
  'wisconsin': 'WI', 'wyoming': 'WY', 'washington dc': 'DC', 'district of columbia': 'DC',
};

// ─── REGION ROLE ASSIGNMENT ─────────────────────────────
// Removes old region roles and assigns the correct one for the member's state.
// Accepts both abbreviations (VA) and full names (Virginia).
async function assignRegionRole(member, stateInput) {
  if (!member) return null;

  const upper = stateInput?.toUpperCase().trim();
  const lower = stateInput?.toLowerCase().trim();
  const abbr = REGION_ROLES.stateMap[upper] ? upper : (STATE_NAME_TO_ABBR[lower] || null);
  const regionKey = abbr ? REGION_ROLES.stateMap[abbr] : null;

  const allRegionRoleIds = Object.values(REGION_ROLES.roleIds);

  try {
    const toRemove = member.roles.cache.filter(r => allRegionRoleIds.includes(r.id));
    for (const [, role] of toRemove) {
      await member.roles.remove(role).catch(e =>
        console.error(`Region role remove error: ${e.message}`)
      );
    }

    if (regionKey) {
      await member.roles.add(REGION_ROLES.roleIds[regionKey]).catch(e =>
        console.error(`Region role add error: ${e.message}`)
      );
      return regionKey;
    }
  } catch (e) {
    console.error('assignRegionRole error:', e.message);
  }
  return null;
}

// ─── DATA PATHS ─────────────────────────────────────────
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

// ─── LOCATIONS DATA ─────────────────────────────────────
function loadLocations() {
  try {
    const file = getDataFile('map-locations.json');
    if (fs.existsSync(file)) {
      return JSON.parse(fs.readFileSync(file, 'utf8'));
    }
  } catch (e) {
    console.error('Error loading map data:', e.message);
  }
  return {};
}

function saveLocations(data) {
  try {
    fs.writeFileSync(getDataFile('map-locations.json'), JSON.stringify(data, null, 2));
  } catch (e) {
    console.error('Error saving map data:', e.message);
  }
}

function getLocations() {
  return loadLocations();
}

// ─── TRAVEL DATA ────────────────────────────────────────
function loadTravel() {
  try {
    const file = getDataFile('travel-notices.json');
    if (fs.existsSync(file)) {
      return JSON.parse(fs.readFileSync(file, 'utf8'));
    }
  } catch (e) {
    console.error('Error loading travel data:', e.message);
  }
  return {};
}

function saveTravel(data) {
  try {
    fs.writeFileSync(getDataFile('travel-notices.json'), JSON.stringify(data, null, 2));
  } catch (e) {
    console.error('Error saving travel data:', e.message);
  }
}

function getTravels() {
  return loadTravel();
}

// ─── VALIDATION ─────────────────────────────────────────
function parseLocation(input) {
  const trimmed = (input || '').trim();
  const match = trimmed.match(/^([a-zA-Z\s.'-]+),\s*([a-zA-Z\s]+)$/);
  if (!match) return null;

  const city = match[1].trim();
  const state = match[2].trim();

  if (city.length < 2 || city.length > 50) return null;
  if (state.length < 2 || state.length > 30) return null;

  const capitalize = s => s.replace(/\b\w/g, c => c.toUpperCase());
  return {
    city: capitalize(city.toLowerCase()),
    state: state.length === 2 ? state.toUpperCase() : capitalize(state.toLowerCase()),
  };
}

// ─── STATS HELPERS ──────────────────────────────────────
function getStats(locations) {
  const entries = Object.values(locations);
  const total = entries.length;
  if (total === 0) return { total: 0, topStates: [] };

  const stateCounts = {};
  for (const entry of entries) {
    const st = entry.state;
    stateCounts[st] = (stateCounts[st] || 0) + 1;
  }

  const topStates = Object.entries(stateCounts)
    .sort(([, a], [, b]) => b - a)
    .slice(0, 5)
    .map(([state, count]) => ({ state, count }));

  return { total, topStates };
}

// ─── COMMAND HANDLER ────────────────────────────────────
async function handleMapCommand(message, args, client) {
  const sub = args[0]?.toLowerCase();
  const locations = getLocations();

  // !map (no args) — show link + stats
  if (!sub) {
    const stats = getStats(locations);
    let description = `📍 **[Open the Cozy Collective Map](${MAP_CONFIG.googleMapsUrl})**\n\n`;

    if (stats.total === 0) {
      description +=
        `Nobody's on the map yet — be the first!\n` +
        `Run \`!map add City, State\` to pin yourself. 📖`;
    } else {
      description += `📍 **${stats.total}** reader${stats.total === 1 ? '' : 's'} on the map\n\n`;
      if (stats.topStates.length > 0) {
        description += `**Where we're reading from:**\n`;
        for (const { state, count } of stats.topStates) {
          description += `${state} — ${count}\n`;
        }
      }
      description += `\nRun \`!map add City, State\` to add yourself.`;
    }

    const embed = new EmbedBuilder()
      .setTitle('The Cozy Collective Map 🗺️📖')
      .setDescription(description)
      .setColor(MAP_CONFIG.embedColor)
      .setFooter({ text: 'The Cozy Collective · Every page, every person, every story matters.' })
      .setTimestamp();

    return message.reply({ embeds: [embed] });
  }

  // !map add @user <city, state> — mod/admin only
  if (sub === 'add' && message.mentions.users.size > 0) {
    if (!message.member?.permissions.has(PermissionFlagsBits.ManageMessages)) {
      return message.reply('❌ Only mods and admins can add locations for other members.');
    }

    const targetUser = message.mentions.users.first();
    const locationInput = args.slice(2).join(' ').replace(/<@!?\d+>/g, '').trim();
    const parsed = parseLocation(locationInput);

    if (!parsed) {
      return message.reply(
        '❌ Use the format: `!map add @user City, State`\n' +
        'Example: `!map add @Cedric Hampton, VA`'
      );
    }

    const existing = locations[targetUser.id];
    locations[targetUser.id] = {
      city: parsed.city,
      state: parsed.state,
      displayName:
        message.guild?.members.cache.get(targetUser.id)?.displayName || targetUser.username,
      addedAt: new Date().toISOString(),
    };
    saveLocations(locations);

    let regionNote = '';
    try {
      const targetMember = await message.guild.members.fetch(targetUser.id);
      if (targetMember) {
        const regionKey = await assignRegionRole(targetMember, parsed.state);
        if (regionKey) {
          regionNote = ` and added to **${REGION_NAMES[regionKey]}**`;
        }
      }
    } catch (e) {
      console.error('Region role assign error for mod add:', e.message);
    }

    const action = existing ? 'Updated' : 'Added';
    const embed = new EmbedBuilder()
      .setDescription(
        `📍 ${action} **${locations[targetUser.id].displayName}**'s location to ` +
        `**${parsed.city}, ${parsed.state}**${regionNote}`
      )
      .setColor(MAP_CONFIG.embedColor);
    return message.reply({ embeds: [embed] });
  }

  // !map add <city, state> — self add
  if (sub === 'add') {
    const locationInput = args.slice(1).join(' ');
    const parsed = parseLocation(locationInput);

    if (!parsed) {
      return message.reply(
        '❌ Use the format: `!map add City, State`\n' +
        'Examples: `!map add Hampton, VA` or `!map add Atlanta, Georgia`'
      );
    }

    const existing = locations[message.author.id];
    locations[message.author.id] = {
      city: parsed.city,
      state: parsed.state,
      displayName: message.member?.displayName || message.author.username,
      addedAt: new Date().toISOString(),
    };
    saveLocations(locations);

    let regionNote = '';
    try {
      const member = await message.guild.members.fetch(message.author.id);
      if (member) {
        const regionKey = await assignRegionRole(member, parsed.state);
        if (regionKey) {
          regionNote = `\n📚 You've been added to **${REGION_NAMES[regionKey]}**`;
        }
      }
    } catch (e) {
      console.error('Region role assign error:', e.message);
    }

    const action = existing ? 'Updated' : 'Added';
    const embed = new EmbedBuilder()
      .setDescription(
        `📍 ${action} your location to **${parsed.city}, ${parsed.state}**${regionNote}`
      )
      .setColor(MAP_CONFIG.embedColor);
    return message.reply({ embeds: [embed] });
  }

  // !map remove @user — mod/admin only
  if (sub === 'remove' && message.mentions.users.size > 0) {
    if (!message.member?.permissions.has(PermissionFlagsBits.ManageMessages)) {
      return message.reply('❌ Only mods and admins can remove locations for other members.');
    }

    const targetUser = message.mentions.users.first();
    if (!locations[targetUser.id]) {
      return message.reply(`**${targetUser.username}** isn't on the map. Nothing to remove.`);
    }

    const displayName = locations[targetUser.id].displayName;
    delete locations[targetUser.id];
    saveLocations(locations);

    try {
      const targetMember = await message.guild.members.fetch(targetUser.id);
      if (targetMember) {
        const allRegionRoleIds = Object.values(REGION_ROLES.roleIds);
        const toRemove = targetMember.roles.cache.filter(r => allRegionRoleIds.includes(r.id));
        for (const [, role] of toRemove) {
          await targetMember.roles.remove(role).catch(() => {});
        }
      }
    } catch (e) {
      console.error('Region role remove error for mod remove:', e.message);
    }

    const embed = new EmbedBuilder()
      .setDescription(`🗑️ Removed **${displayName}**'s location and region role.`)
      .setColor(MAP_CONFIG.embedColor);
    return message.reply({ embeds: [embed] });
  }

  // !map remove — self remove
  if (sub === 'remove') {
    if (!locations[message.author.id]) {
      return message.reply("You're not on the map. Nothing to remove.");
    }

    delete locations[message.author.id];
    saveLocations(locations);

    try {
      const member = await message.guild.members.fetch(message.author.id);
      if (member) {
        const allRegionRoleIds = Object.values(REGION_ROLES.roleIds);
        const toRemove = member.roles.cache.filter(r => allRegionRoleIds.includes(r.id));
        for (const [, role] of toRemove) {
          await member.roles.remove(role).catch(() => {});
        }
      }
    } catch (e) {
      console.error('Region role remove on self error:', e.message);
    }

    return message.reply("✅ You've been removed from the map.");
  }

  // !map list — show all pinned members
  if (sub === 'list') {
    const entries = Object.values(locations);
    if (!entries.length) {
      return message.reply(
        "Nobody's on the map yet. Be the first — run `!map add City, State` 📖"
      );
    }

    entries.sort((a, b) => a.state.localeCompare(b.state) || a.city.localeCompare(b.city));

    const lines = entries.map(e => `📍 **${e.displayName}** — ${e.city}, ${e.state}`);
    const chunks = [];
    let current = '';
    for (const line of lines) {
      if ((current + '\n' + line).length > 3800) {
        chunks.push(current);
        current = line;
      } else {
        current = current ? current + '\n' + line : line;
      }
    }
    if (current) chunks.push(current);

    for (let i = 0; i < chunks.length; i++) {
      const embed = new EmbedBuilder()
        .setTitle(
          chunks.length > 1
            ? `📖 Cozy Collective Readers (${entries.length}) — Page ${i + 1}/${chunks.length}`
            : `📖 Cozy Collective Readers (${entries.length})`
        )
        .setDescription(chunks[i])
        .setColor(MAP_CONFIG.embedColor)
        .setFooter({ text: 'The Cozy Collective · Every page, every person, every story matters.' });
      await message.reply({ embeds: [embed] });
    }
    return;
  }

  // !map export — mods only, dumps raw data for updating Google Maps
  if (sub === 'export') {
    if (!message.member?.permissions.has(PermissionFlagsBits.ManageMessages)) {
      return message.reply('❌ Only mods can export map data.');
    }

    const entries = Object.entries(locations);
    if (!entries.length) {
      return message.reply('No locations saved yet.');
    }

    const lines = entries.map(([userId, data]) => {
      return `${data.displayName} (${userId}) — ${data.city}, ${data.state}`;
    });

    const text = lines.join('\n');
    if (text.length < 1900) {
      return message.reply(`\`\`\`\n${text}\n\`\`\``);
    }

    // Too long for one message — send as a file
    const { AttachmentBuilder } = require('discord.js');
    const buffer = Buffer.from(text, 'utf8');
    const attachment = new AttachmentBuilder(buffer, { name: 'cozy-collective-map-export.txt' });
    return message.reply({ files: [attachment] });
  }

  // No matching subcommand — show usage
  const embed = new EmbedBuilder()
    .setTitle('📍 Map Commands')
    .setDescription(
      '`!map` — View the community map + stats\n' +
      '`!map add City, State` — Pin yourself to the map\n' +
      '`!map remove` — Remove yourself from the map\n' +
      '`!map list` — See all pinned members\n' +
      '`!map export` — (Mods) Export all locations'
    )
    .setColor(MAP_CONFIG.embedColor)
    .setFooter({ text: 'The Cozy Collective · Every page, every person, every story matters.' });
  return message.reply({ embeds: [embed] });
}

// ─── DATE PARSING (for !traveling) ──────────────────────
function parseDateRange(input) {
  const trimmed = (input || '').trim();
  const currentYear = new Date().getFullYear();

  const MONTHS = [
    'january', 'february', 'march', 'april', 'may', 'june',
    'july', 'august', 'september', 'october', 'november', 'december',
  ];

  function monthIdx(str) {
    return MONTHS.findIndex(m => m.startsWith(str.toLowerCase().slice(0, 3)));
  }

  // "May 15-18" or "May 15 - 18"
  const p1 = trimmed.match(/^([a-z]+)\s+(\d{1,2})\s*[-–]\s*(\d{1,2})$/i);
  if (p1) {
    const mi = monthIdx(p1[1]);
    if (mi !== -1) {
      const start = new Date(currentYear, mi, parseInt(p1[2]));
      const end = new Date(currentYear, mi, parseInt(p1[3]), 23, 59, 59);
      if (!isNaN(start) && !isNaN(end)) return { startDate: start, endDate: end };
    }
  }

  // "May 15 - May 18" or "May 15 - Jun 18"
  const p2 = trimmed.match(/^([a-z]+)\s+(\d{1,2})\s*[-–]\s*([a-z]+)\s+(\d{1,2})(?:\/(\d{2,4}))?$/i);
  if (p2) {
    const mi1 = monthIdx(p2[1]);
    const mi2 = monthIdx(p2[3]);
    if (mi1 !== -1 && mi2 !== -1) {
      let year = currentYear;
      if (p2[5]) year = p2[5].length === 2 ? 2000 + parseInt(p2[5]) : parseInt(p2[5]);
      const start = new Date(year, mi1, parseInt(p2[2]));
      const end = new Date(year, mi2, parseInt(p2[4]), 23, 59, 59);
      if (!isNaN(start) && !isNaN(end)) return { startDate: start, endDate: end };
    }
  }

  // "5/15 - 5/18" or "5/15-5/18"
  const p3 = trimmed.match(/^(\d{1,2})\/(\d{1,2})\s*[-–]\s*(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?$/);
  if (p3) {
    let year = currentYear;
    if (p3[5]) year = p3[5].length === 2 ? 2000 + parseInt(p3[5]) : parseInt(p3[5]);
    const start = new Date(year, parseInt(p3[1]) - 1, parseInt(p3[2]));
    const end = new Date(year, parseInt(p3[3]) - 1, parseInt(p3[4]), 23, 59, 59);
    if (!isNaN(start) && !isNaN(end)) return { startDate: start, endDate: end };
  }

  return null;
}

function formatDate(date) {
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function findLocalsInArea(city, state) {
  const locations = getLocations();
  const matches = [];
  const cityLower = city.toLowerCase();
  const stateLower = state.toLowerCase();

  for (const [userId, data] of Object.entries(locations)) {
    if (data.state.toLowerCase() === stateLower) {
      matches.push({
        userId,
        displayName: data.displayName,
        city: data.city,
        state: data.state,
        sameCity: data.city.toLowerCase() === cityLower,
      });
    }
  }

  matches.sort((a, b) => {
    if (a.sameCity && !b.sameCity) return -1;
    if (!a.sameCity && b.sameCity) return 1;
    return a.displayName.localeCompare(b.displayName);
  });

  return matches;
}

// ─── TRAVELING COMMAND HANDLER ──────────────────────────
async function handleTravelingCommand(message, args, client) {
  const sub = args[0]?.toLowerCase();
  const travels = getTravels();

  // !traveling cancel
  if (sub === 'cancel') {
    const existing = travels[message.author.id];
    if (!existing) {
      return message.reply("You don't have an active travel notice to cancel.");
    }

    try {
      const channel = client.channels.cache.get(existing.channelId);
      if (channel) {
        const msg = await channel.messages.fetch(existing.messageId).catch(() => null);
        if (msg) await msg.delete();
      }
    } catch (e) {
      console.error('Travel cancel delete error:', e.message);
    }

    delete travels[message.author.id];
    saveTravel(travels);
    return message.reply('✅ Your travel notice has been cancelled.');
  }

  // !traveling (no args) — show usage
  if (!args.length) {
    const embed = new EmbedBuilder()
      .setTitle('✈️ Traveling')
      .setDescription(
        '**Post a travel notice:**\n' +
        '`!traveling City, State dates`\n\n' +
        '**Examples:**\n' +
        '`!traveling Atlanta, GA May 15-18`\n' +
        '`!traveling Miami, FL 6/1 - 6/5`\n' +
        '`!traveling Houston, TX May 20 - May 25`\n\n' +
        '**Cancel your trip:**\n' +
        '`!traveling cancel`\n\n' +
        "When you post a travel notice, Collective members in that area get a heads-up so you can link up 📖🌍"
      )
      .setColor(MAP_CONFIG.embedColor)
      .setFooter({ text: 'The Cozy Collective · Every page, every person, every story matters.' });
    return message.reply({ embeds: [embed] });
  }

  // !traveling <City, State> <dates>
  const fullInput = args.join(' ');
  const locationDateMatch = fullInput.match(/^([a-zA-Z\s.'-]+),\s*([a-zA-Z]{2,})\s+(.+)$/);
  if (!locationDateMatch) {
    return message.reply(
      '❌ Use the format: `!traveling City, State dates`\n' +
      'Example: `!traveling Atlanta, GA May 15-18`'
    );
  }

  const parsed = parseLocation(`${locationDateMatch[1]}, ${locationDateMatch[2]}`);
  if (!parsed) {
    return message.reply(
      "❌ Couldn't read that location. Use: `!traveling City, State dates`\n" +
      'Example: `!traveling Atlanta, GA May 15-18`'
    );
  }

  const dateRange = parseDateRange(locationDateMatch[3]);
  if (!dateRange) {
    return message.reply(
      "❌ Couldn't read those dates. Try one of these formats:\n" +
      '`May 15-18` · `May 15 - May 18` · `5/15 - 5/18`'
    );
  }

  const { startDate, endDate } = dateRange;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  if (endDate < today) {
    return message.reply('❌ Those dates are in the past. Plan ahead next time!');
  }

  // Clean up old travel notice if one exists
  if (travels[message.author.id]) {
    try {
      const oldChannel = client.channels.cache.get(travels[message.author.id].channelId);
      if (oldChannel) {
        const oldMsg = await oldChannel.messages.fetch(travels[message.author.id].messageId).catch(() => null);
        if (oldMsg) await oldMsg.delete();
      }
    } catch (e) {}
  }

  const locals = findLocalsInArea(parsed.city, parsed.state);
  const filteredLocals = locals.filter(l => l.userId !== message.author.id);

  const dateStr = `${formatDate(startDate)} — ${formatDate(endDate)}`;
  const travelerName = message.member?.displayName || message.author.username;
  let description =
    `**${travelerName}** is heading to **${parsed.city}, ${parsed.state}** 🌍\n\n` +
    `📅 **When:** ${dateStr}\n\n`;

  if (filteredLocals.length > 0) {
    const pings = filteredLocals.map(l => `<@${l.userId}>`).join(' ');
    const localNames = filteredLocals
      .map(l => {
        const label = l.sameCity ? `📍 ${l.city}` : `📍 ${l.city}, ${l.state}`;
        return `${l.displayName} — ${label}`;
      })
      .join('\n');

    description +=
      `**Collective members in the area:**\n${localNames}\n\n` +
      `${pings} — a fellow reader is coming to your neck of the woods 📖`;
  } else {
    description +=
      `*No Collective members on the map in ${parsed.state} yet. ` +
      `Run \`!map add City, State\` to pin yourself so travelers can find you.*`;
  }

  const embed = new EmbedBuilder()
    .setTitle(`✈️ Travel Notice — ${parsed.city}, ${parsed.state}`)
    .setDescription(description)
    .setColor(MAP_CONFIG.embedColor)
    .setThumbnail(message.author.displayAvatarURL({ dynamic: true }))
    .setFooter({ text: `Use !traveling cancel to remove · Expires ${formatDate(endDate)}` })
    .setTimestamp();

  const travelChannel = client.channels.cache.get(MAP_CONFIG.travelingChannelId);
  if (!travelChannel) {
    return message.reply("❌ The traveling channel isn't set up. Let a mod know.");
  }

  let posted;
  try {
    const allowedUserIds = filteredLocals.map(l => l.userId);
    posted = await travelChannel.send({
      embeds: [embed],
      allowedMentions: { users: allowedUserIds },
    });
  } catch (e) {
    console.error('Travel notice post error:', e.message);
    return message.reply("❌ Couldn't post the travel notice. Try again.");
  }

  travels[message.author.id] = {
    city: parsed.city,
    state: parsed.state,
    startDate: startDate.toISOString(),
    endDate: endDate.toISOString(),
    displayName: travelerName,
    messageId: posted.id,
    channelId: travelChannel.id,
    createdAt: Date.now(),
  };
  saveTravel(travels);

  if (message.channel.id !== travelChannel.id) {
    await message.reply(`✅ Travel notice posted in <#${MAP_CONFIG.travelingChannelId}>. Safe travels 🤎📖`);
  }
}

// ─── AUTO-CLEANUP ────────────────────────────────────────
// Runs hourly — deletes expired travel notices from Discord and data file
function startTravelCleanup(client) {
  setInterval(async () => {
    const travels = getTravels();
    const now = new Date();
    let cleaned = 0;

    for (const [userId, travel] of Object.entries(travels)) {
      const endDate = new Date(travel.endDate);
      if (now > endDate) {
        try {
          const channel = client.channels.cache.get(travel.channelId);
          if (channel) {
            const msg = await channel.messages.fetch(travel.messageId).catch(() => null);
            if (msg) await msg.delete();
          }
        } catch (e) {}

        delete travels[userId];
        cleaned++;
      }
    }

    if (cleaned > 0) {
      saveTravel(travels);
      console.log(`Travel cleanup: removed ${cleaned} expired notice(s)`);
    }
  }, 60 * 60 * 1000); // hourly

  console.log('Cedric travel cleanup started (hourly)');
}

module.exports = {
  MAP_CONFIG,
  REGION_ROLES,
  REGION_NAMES,
  handleMapCommand,
  handleTravelingCommand,
  startTravelCleanup,
};
