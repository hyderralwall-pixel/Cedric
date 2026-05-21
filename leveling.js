// ─── LEVELING MODULE ────────────────────────────────────
// Cedric's leveling system for The Cozy Collective.
//
// Features:
//   - XP from messages (1 minute cooldown), with daily bonus, voice XP,
//     reaction XP, and streak multipliers
//   - Image rank cards rendered with @napi-rs/canvas
//   - Image leaderboard cards
//   - Image milestone cards for major level milestones (5, 10, 25, 50, 100)
//   - Embed level-ups in #levels channel for every level
//   - Auto-assigned tier roles that stack as members progress
//   - Cosmetic "NEWCOMER" tier label on cards for members under level 5
//   - No-XP channels and no-XP role
//   - Bots are excluded automatically
//
// Edit LEVELING_CONFIG below to tune any of this.

const { createCanvas, GlobalFonts, loadImage } = require('@napi-rs/canvas');
const { EmbedBuilder, AttachmentBuilder } = require('discord.js');
const fs = require('fs');
const path = require('path');

// ─── CONFIG ─────────────────────────────────────────────
const LEVELING_CONFIG = {
  // Channels — replace with your actual channel IDs
  levelChannelId: 'YOUR_LEVELS_CHANNEL_ID',
  noXpChannelIds: [
    'YOUR_LEVELS_CHANNEL_ID',       // #levels itself
    'YOUR_BOT_COMMANDS_CHANNEL_ID', // #bot-commands
    'YOUR_ANNOUNCEMENTS_CHANNEL_ID',// #announcements
    'YOUR_START_HERE_CHANNEL_ID',   // #start-here (read-only)
  ],

  // No-XP role (members with this role earn no XP — set to null if unused)
  noXpRoleId: null,

  // XP gains
  xpPerMessageMin: 5,
  xpPerMessageMax: 20,
  xpCooldownMs: 60 * 1000,           // 1 minute between XP-earning messages

  // Bonus XP
  dailyBonusXp: 50,                  // first message of the day
  voiceXpPerMinute: 1,               // XP per minute in voice (book discussions, etc.)
  reactionXpPerReaction: 1,          // XP for reacting to others' messages
  reactionXpCooldownMs: 30 * 1000,   // 30s anti-spam on reactions
  streakBonusPerDay: 0.05,           // 5% XP multiplier per consecutive day, max +50%
  streakMaxMultiplier: 1.5,

  // Milestone levels — milestone card drops in channel chat at these levels
  milestoneLevels: [5, 10, 25, 50, 100],

  // Brand colors — Cozy Collective palette
  espresso:   '#2C1A0E',   // deep background
  midnight:   '#1E1008',   // avatar backplate
  amber:      '#C4924F',   // primary accent (gold equivalent)
  cream:      '#F5ECD7',   // primary text
  taupe:      '#7A5535',   // secondary text / muted
  taupeDark:  '#3D2512',   // subtle decorative elements
  mocha:      '#8B6344',   // mid-tone accent
};

// ─── TIER SYSTEM ────────────────────────────────────────
// Book-club themed tiers. Replace roleId strings with your actual Discord role IDs.
// These are the roles everyone gets at the appropriate level.
//
// Tier labels also appear as the cosmetic badge on rank cards.
const TIERS = [
  { minLevel: 0,   label: 'NEWCOMER',        roleId: null },
  { minLevel: 5,   label: 'FIRST CHAPTER',   roleId: 'ROLE_ID_TIER_1' },
  { minLevel: 10,  label: 'PAGE TURNER',      roleId: 'ROLE_ID_TIER_2' },
  { minLevel: 25,  label: 'WELL READ',        roleId: 'ROLE_ID_TIER_3' },
  { minLevel: 50,  label: 'COZY REGULAR',     roleId: 'ROLE_ID_TIER_4' },
  { minLevel: 100, label: 'COLLECTIVE OG',    roleId: 'ROLE_ID_TIER_5' },
];

function getTierForLevel(level) {
  let current = TIERS[0];
  for (const tier of TIERS) {
    if (level >= tier.minLevel) current = tier;
  }
  return current;
}

// Get all role IDs a member should have at a given level (tiers stack)
function getBaseRoleIdsForLevel(level) {
  return TIERS
    .filter(t => t.roleId && level >= t.minLevel)
    .map(t => t.roleId);
}

// ─── DATA STORAGE ───────────────────────────────────────
const DATA_FILE = path.join(__dirname, 'data', 'levels.json');

function loadLevels() {
  try {
    if (fs.existsSync(DATA_FILE)) {
      return JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
    }
  } catch (e) {
    console.error('Error loading levels:', e.message);
  }
  return {};
}

function saveLevels(data) {
  const dir = path.dirname(DATA_FILE);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(DATA_FILE, JSON.stringify(data || levels, null, 2));
}

let levels = loadLevels();

// In-memory cooldown state (resets on bot restart — that's fine)
const xpCooldowns      = new Map();  // userId -> last message XP timestamp
const reactionCooldowns = new Map(); // userId -> last reaction XP timestamp
const voiceJoinTimes   = new Map();  // userId -> timestamp when they joined VC

// ─── XP CURVE ───────────────────────────────────────────
// Standard MEE6-style formula: XPForLevel(n) = 5n² + 50n + 100
function getXPForLevel(level) {
  return 5 * (level * level) + 50 * level + 100;
}

function getUserData(userId) {
  if (!levels[userId]) {
    levels[userId] = {
      xp: 0,
      level: 0,
      totalMessages: 0,
      totalXpEarned: 0,
      lastDailyBonus: null,   // ISO date string of last daily bonus
      streakDays: 0,          // consecutive days of activity
      lastActiveDay: null,    // ISO date string
      lastActive: null,       // full ISO timestamp
    };
  }
  return levels[userId];
}

// ─── XP AWARDING ────────────────────────────────────────
// Returns { leveledUp, newLevel, dailyBonus, streakMultiplier, totalXpAdded }
function addXP(userId, baseAmount) {
  const user = getUserData(userId);
  const now = new Date();
  const today = now.toISOString().slice(0, 10);  // YYYY-MM-DD

  // Daily bonus + streak tracking
  let dailyBonus = 0;
  let streakMultiplier = 1;

  if (user.lastDailyBonus !== today) {
    dailyBonus = LEVELING_CONFIG.dailyBonusXp;

    const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000)
      .toISOString().slice(0, 10);
    if (user.lastActiveDay === yesterday) {
      user.streakDays += 1;
    } else if (user.lastActiveDay !== today) {
      user.streakDays = 1;
    }
    user.lastDailyBonus = today;
  }
  user.lastActiveDay = today;

  if (user.streakDays > 1) {
    streakMultiplier = Math.min(
      1 + (user.streakDays - 1) * LEVELING_CONFIG.streakBonusPerDay,
      LEVELING_CONFIG.streakMaxMultiplier
    );
  }

  const xpFromMessage = Math.floor(baseAmount * streakMultiplier);
  const totalXpAdded = xpFromMessage + dailyBonus;

  user.xp += totalXpAdded;
  user.totalXpEarned += totalXpAdded;
  user.totalMessages += 1;
  user.lastActive = now.toISOString();

  // Level-up check (handles multi-level jumps)
  let leveledUp = false;
  while (user.xp >= getXPForLevel(user.level)) {
    user.xp -= getXPForLevel(user.level);
    user.level += 1;
    leveledUp = true;
  }

  saveLevels(levels);
  return { leveledUp, newLevel: user.level, dailyBonus, streakMultiplier, totalXpAdded };
}

function getLeaderboard(limit = 10) {
  return Object.entries(levels)
    .map(([id, data]) => ({ id, ...data }))
    .sort((a, b) => {
      if (b.level !== a.level) return b.level - a.level;
      return b.xp - a.xp;
    })
    .slice(0, limit);
}

function getRank(userId) {
  const sorted = Object.entries(levels).sort(([, a], [, b]) => {
    if (b.level !== a.level) return b.level - a.level;
    return b.xp - a.xp;
  });
  return sorted.findIndex(([id]) => id === userId) + 1;
}

// ─── XP ELIGIBILITY ─────────────────────────────────────
function canEarnXp(message) {
  if (message.author.bot) return false;
  if (!message.guild) return false;
  if (LEVELING_CONFIG.noXpChannelIds.includes(message.channel.id)) return false;
  if (LEVELING_CONFIG.noXpRoleId &&
      message.member?.roles.cache.has(LEVELING_CONFIG.noXpRoleId)) {
    return false;
  }
  return true;
}

// ─── ROLE REWARDS ───────────────────────────────────────
async function syncRolesForLevel(member, level) {
  const desiredIds = getBaseRoleIdsForLevel(level);
  const newlyAdded = [];

  for (const roleId of desiredIds) {
    if (!member.roles.cache.has(roleId)) {
      try {
        await member.roles.add(roleId, `Level reward: reached level ${level}`);
        newlyAdded.push(roleId);
      } catch (e) {
        console.error(`Failed to add role ${roleId} to ${member.user.tag}:`, e.message);
      }
    }
  }
  return newlyAdded;
}

// ─── CANVAS HELPERS ─────────────────────────────────────
function hexToRgba(hex, alpha = 1) {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `rgba(${r},${g},${b},${alpha})`;
}

function roundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

// Draws subtle decorative circle motifs in the background — matches the Cozy brand aesthetic
function drawCircleMotif(ctx, w, h) {
  ctx.strokeStyle = LEVELING_CONFIG.taupeDark;
  ctx.lineWidth = 1;
  const circles = [
    { x: w * 0.08, y: h * 0.15, r: w * 0.18 },
    { x: w * 0.78, y: h * 1.15, r: w * 0.24 },
    { x: w * 0.95, y: h * 0.22, r: w * 0.16 },
    { x: w * 0.50, y: h * 0.65, r: w * 0.22 },
  ];
  for (const c of circles) {
    ctx.beginPath();
    ctx.arc(c.x, c.y, c.r, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function truncate(text, max) {
  if (text.length <= max) return text;
  return text.slice(0, max - 1) + '…';
}

// ─── FONT LOADING ───────────────────────────────────────
const FONT_DIR = path.join(__dirname, 'fonts');
const FONTS_TO_DOWNLOAD = [
  {
    family: 'Playfair Display',
    filename: 'PlayfairDisplay-Regular.ttf',
    url: 'https://github.com/google/fonts/raw/main/ofl/playfairdisplay/PlayfairDisplay%5Bwght%5D.ttf',
  },
  {
    family: 'Inter',
    filename: 'Inter-Regular.ttf',
    url: 'https://github.com/google/fonts/raw/main/ofl/inter/Inter%5Bopsz%2Cwght%5D.ttf',
  },
  {
    family: 'Twemoji Mozilla',
    filename: 'TwemojiMozilla.ttf',
    url: 'https://github.com/mozilla/twemoji-colr/releases/download/v0.7.0/Twemoji.Mozilla.ttf',
  },
];

async function downloadFont(font) {
  const dest = path.join(FONT_DIR, font.filename);
  if (fs.existsSync(dest)) return dest;

  console.log(`Cedric: downloading ${font.family}...`);
  if (!fs.existsSync(FONT_DIR)) fs.mkdirSync(FONT_DIR, { recursive: true });

  const https = require('https');
  return new Promise((resolve, reject) => {
    const fetchUrl = (url, redirectsLeft = 5) => {
      https.get(url, res => {
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          if (redirectsLeft <= 0) return reject(new Error('Too many redirects'));
          return fetchUrl(res.headers.location, redirectsLeft - 1);
        }
        if (res.statusCode !== 200) {
          return reject(new Error(`HTTP ${res.statusCode} fetching ${url}`));
        }
        const chunks = [];
        res.on('data', c => chunks.push(c));
        res.on('end', () => {
          fs.writeFileSync(dest, Buffer.concat(chunks));
          console.log(`✓ ${font.family} cached`);
          resolve(dest);
        });
        res.on('error', reject);
      }).on('error', reject);
    };
    fetchUrl(font.url);
  });
}

let fontsRegistered = false;
let fontsReady = false;
async function ensureFontsReady() {
  if (fontsReady) return;
  if (fontsRegistered) return;
  fontsRegistered = true;

  for (const font of FONTS_TO_DOWNLOAD) {
    try {
      const fontPath = await downloadFont(font);
      GlobalFonts.registerFromPath(fontPath, font.family);
      console.log(`✓ Registered font: ${font.family}`);
    } catch (e) {
      console.error(`Font ${font.family} failed:`, e.message);
    }
  }
  fontsReady = true;
}

function getSerifFamily() {
  const families = GlobalFonts.families.map(f => f.family);
  if (families.includes('Playfair Display')) return 'Playfair Display';
  return families[0] || 'sans-serif';
}

function getSansFamily() {
  const families = GlobalFonts.families.map(f => f.family);
  if (families.includes('Inter')) return 'Inter';
  return families[0] || 'sans-serif';
}

function getEmojiFamily() {
  const families = GlobalFonts.families.map(f => f.family);
  if (families.includes('Twemoji Mozilla')) return 'Twemoji Mozilla';
  return null;
}

// ─── EMOJI-AWARE TEXT RENDERING ─────────────────────────
const EMOJI_REGEX = /(\p{Extended_Pictographic}(?:\uFE0F|\u200D\p{Extended_Pictographic})*|\p{Regional_Indicator}{2})/gu;

function splitTextWithEmoji(text) {
  const parts = [];
  let lastIndex = 0;
  let match;
  EMOJI_REGEX.lastIndex = 0;
  while ((match = EMOJI_REGEX.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push({ type: 'text', value: text.slice(lastIndex, match.index) });
    }
    parts.push({ type: 'emoji', value: match[0] });
    lastIndex = match.index + match[0].length;
  }
  if (lastIndex < text.length) {
    parts.push({ type: 'text', value: text.slice(lastIndex) });
  }
  return parts;
}

function measureMixedText(ctx, text, fontSize, textFamily, emojiFamily) {
  const parts = splitTextWithEmoji(text);
  let total = 0;
  for (const part of parts) {
    ctx.font = part.type === 'emoji' && emojiFamily
      ? `${fontSize}px "${emojiFamily}"`
      : `400 ${fontSize}px "${textFamily}"`;
    total += ctx.measureText(part.value).width;
  }
  return total;
}

function drawMixedText(ctx, text, x, y, fontSize, textFamily, emojiFamily, color) {
  const parts = splitTextWithEmoji(text);
  let cursorX = x;
  ctx.fillStyle = color;
  ctx.textAlign = 'left';
  for (const part of parts) {
    ctx.font = part.type === 'emoji' && emojiFamily
      ? `${fontSize}px "${emojiFamily}"`
      : `400 ${fontSize}px "${textFamily}"`;
    ctx.fillText(part.value, cursorX, y);
    cursorX += ctx.measureText(part.value).width;
  }
  return cursorX - x;
}

function drawNameAutoFit(ctx, text, x, y, maxWidth, desiredSize, minSize, textFamily, emojiFamily, color) {
  let size = desiredSize;
  while (size > minSize) {
    const w = measureMixedText(ctx, text, size, textFamily, emojiFamily);
    if (w <= maxWidth) break;
    size -= 2;
  }
  return drawMixedText(ctx, text, x, y, size, textFamily, emojiFamily, color);
}

// ─── RANK CARD ───────────────────────────────────────────
async function renderRankCard({ displayName, avatarUrl, level, rank, xp, xpNeeded }) {
  await ensureFontsReady();
  const W = 1000, H = 280;
  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext('2d');
  const serif = getSerifFamily();
  const sans = getSansFamily();
  const emoji = getEmojiFamily();

  ctx.save();
  roundedRect(ctx, 0, 0, W, H, 24);
  ctx.clip();

  // Background
  ctx.fillStyle = LEVELING_CONFIG.espresso;
  ctx.fillRect(0, 0, W, H);
  drawCircleMotif(ctx, W, H);

  // Amber left-edge accent bar
  ctx.fillStyle = LEVELING_CONFIG.amber;
  ctx.fillRect(0, 0, 6, H);

  // Avatar circle
  const avatarCx = 140, avatarCy = 140, avatarR = 90;
  ctx.fillStyle = LEVELING_CONFIG.midnight;
  ctx.beginPath();
  ctx.arc(avatarCx, avatarCy, avatarR + 8, 0, Math.PI * 2);
  ctx.fill();

  try {
    const avatar = await loadImage(avatarUrl);
    ctx.save();
    ctx.beginPath();
    ctx.arc(avatarCx, avatarCy, avatarR, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(avatar, avatarCx - avatarR, avatarCy - avatarR, avatarR * 2, avatarR * 2);
    ctx.restore();
  } catch (e) {
    ctx.fillStyle = LEVELING_CONFIG.taupeDark;
    ctx.beginPath();
    ctx.arc(avatarCx, avatarCy, avatarR, 0, Math.PI * 2);
    ctx.fill();
  }

  // Amber ring
  ctx.strokeStyle = LEVELING_CONFIG.amber;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(avatarCx, avatarCy, avatarR, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // Tier badge
  const tier = getTierForLevel(level);
  const badgeX = 260, badgeY = 54;
  const badgeW = 200, badgeH = 28;
  roundedRect(ctx, badgeX, badgeY - badgeH + 6, badgeW, badgeH, 6);
  ctx.fillStyle = LEVELING_CONFIG.taupeDark;
  ctx.fill();
  ctx.fillStyle = LEVELING_CONFIG.amber;
  ctx.font = `600 13px "${sans}"`;
  ctx.textAlign = 'left';
  ctx.fillText(tier.label, badgeX + 10, badgeY - 1);

  // Display name
  drawNameAutoFit(
    ctx, truncate(displayName, 28),
    260, 110,
    580, 38, 22,
    serif, emoji,
    LEVELING_CONFIG.cream
  );

  // Level & rank
  ctx.font = `400 22px "${sans}"`;
  ctx.fillStyle = LEVELING_CONFIG.taupe;
  ctx.textAlign = 'left';
  ctx.fillText(`Level ${level}`, 260, 148);

  ctx.textAlign = 'right';
  ctx.fillStyle = LEVELING_CONFIG.amber;
  ctx.font = `600 22px "${sans}"`;
  ctx.fillText(`#${rank}`, W - 40, 148);

  // XP progress bar
  const barX = 260, barY = 170, barW = W - barX - 40, barH = 22;
  const progress = xpNeeded > 0 ? Math.min(xp / xpNeeded, 1) : 0;

  roundedRect(ctx, barX, barY, barW, barH, 11);
  ctx.fillStyle = LEVELING_CONFIG.taupeDark;
  ctx.fill();

  if (progress > 0) {
    const fillW = Math.max(barH, barW * progress);
    roundedRect(ctx, barX, barY, fillW, barH, 11);
    ctx.fillStyle = LEVELING_CONFIG.amber;
    ctx.fill();
  }

  // XP label
  ctx.font = `400 16px "${sans}"`;
  ctx.fillStyle = LEVELING_CONFIG.taupe;
  ctx.textAlign = 'left';
  ctx.fillText(`${xp.toLocaleString()} / ${xpNeeded.toLocaleString()} XP`, barX, barY + barH + 22);

  // Footer branding
  ctx.font = `400 13px "${sans}"`;
  ctx.fillStyle = LEVELING_CONFIG.taupeDark;
  ctx.textAlign = 'right';
  ctx.fillText('The Cozy Collective', W - 20, H - 14);

  return canvas.toBuffer('image/png');
}

// ─── COMPACT LEVEL-UP CARD ──────────────────────────────
async function renderCompactLevelUpCard({ displayName, avatarUrl, level, xp, xpNeeded }) {
  await ensureFontsReady();
  const W = 700, H = 120;
  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext('2d');
  const serif = getSerifFamily();
  const sans = getSansFamily();
  const emoji = getEmojiFamily();

  ctx.save();
  roundedRect(ctx, 0, 0, W, H, 16);
  ctx.clip();
  ctx.fillStyle = LEVELING_CONFIG.espresso;
  ctx.fillRect(0, 0, W, H);

  // Left amber bar
  ctx.fillStyle = LEVELING_CONFIG.amber;
  ctx.fillRect(0, 0, 5, H);
  ctx.restore();

  // Avatar
  const R = 40;
  const cx = 30 + R, cy = H / 2;
  ctx.fillStyle = LEVELING_CONFIG.midnight;
  ctx.beginPath();
  ctx.arc(cx, cy, R + 4, 0, Math.PI * 2);
  ctx.fill();

  try {
    const avatar = await loadImage(avatarUrl);
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(avatar, cx - R, cy - R, R * 2, R * 2);
    ctx.restore();
  } catch (e) {
    ctx.fillStyle = LEVELING_CONFIG.taupeDark;
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.strokeStyle = LEVELING_CONFIG.amber;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx, cy, R, 0, Math.PI * 2);
  ctx.stroke();

  // Text
  const textX = cx + R + 20;
  drawNameAutoFit(ctx, truncate(displayName, 24), textX, 38, 340, 22, 14, serif, emoji, LEVELING_CONFIG.cream);
  ctx.font = `400 15px "${sans}"`;
  ctx.fillStyle = LEVELING_CONFIG.taupe;
  ctx.textAlign = 'left';
  ctx.fillText(`Leveled up to`, textX, 62);
  ctx.fillStyle = LEVELING_CONFIG.amber;
  ctx.font = `600 15px "${sans}"`;
  ctx.fillText(`Level ${level} · ${getTierForLevel(level).label}`, textX + 100, 62);

  // Progress bar
  const barX = textX, barY = 76, barW = W - barX - 30, barH = 12;
  const progress = xpNeeded > 0 ? Math.min(xp / xpNeeded, 1) : 0;

  roundedRect(ctx, barX, barY, barW, barH, 6);
  ctx.fillStyle = LEVELING_CONFIG.taupeDark;
  ctx.fill();

  if (progress > 0) {
    roundedRect(ctx, barX, barY, Math.max(barH, barW * progress), barH, 6);
    ctx.fillStyle = LEVELING_CONFIG.amber;
    ctx.fill();
  }

  ctx.font = `400 11px "${sans}"`;
  ctx.fillStyle = LEVELING_CONFIG.taupeDark;
  ctx.textAlign = 'left';
  ctx.fillText(`${xp.toLocaleString()} / ${xpNeeded.toLocaleString()} XP`, barX, barY + barH + 16);

  return canvas.toBuffer('image/png');
}

// ─── MILESTONE CARD ──────────────────────────────────────
async function renderMilestoneCard({ displayName, avatarUrl, level }) {
  await ensureFontsReady();
  const W = 800, H = 320;
  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext('2d');
  const serif = getSerifFamily();
  const sans = getSansFamily();
  const emoji = getEmojiFamily();

  ctx.save();
  roundedRect(ctx, 0, 0, W, H, 24);
  ctx.clip();
  ctx.fillStyle = LEVELING_CONFIG.espresso;
  ctx.fillRect(0, 0, W, H);
  drawCircleMotif(ctx, W, H);

  // Amber top bar
  ctx.fillStyle = LEVELING_CONFIG.amber;
  ctx.fillRect(0, 0, W, 6);
  ctx.restore();

  // Large centered level badge
  const badgeX = W / 2 - 70, badgeY = 30;
  roundedRect(ctx, badgeX, badgeY, 140, 44, 10);
  ctx.fillStyle = LEVELING_CONFIG.taupeDark;
  ctx.fill();
  ctx.fillStyle = LEVELING_CONFIG.amber;
  ctx.font = `600 20px "${sans}"`;
  ctx.textAlign = 'center';
  ctx.fillText(`LEVEL ${level}`, W / 2, badgeY + 29);

  // Avatar
  const R = 72;
  const cx = W / 2, cy = 172;
  ctx.fillStyle = LEVELING_CONFIG.midnight;
  ctx.beginPath();
  ctx.arc(cx, cy, R + 8, 0, Math.PI * 2);
  ctx.fill();

  try {
    const avatar = await loadImage(avatarUrl);
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(avatar, cx - R, cy - R, R * 2, R * 2);
    ctx.restore();
  } catch (e) {
    ctx.fillStyle = LEVELING_CONFIG.taupeDark;
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.strokeStyle = LEVELING_CONFIG.amber;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(cx, cy, R, 0, Math.PI * 2);
  ctx.stroke();

  // Name
  drawNameAutoFit(ctx, truncate(displayName, 22), W / 2 - 240, 266, 480, 30, 18, serif, emoji, LEVELING_CONFIG.cream);
  ctx.textAlign = 'center';

  // Milestone label
  const tier = getTierForLevel(level);
  ctx.font = `400 17px "${sans}"`;
  ctx.fillStyle = LEVELING_CONFIG.taupe;
  ctx.fillText(`${tier.label} · Milestone Unlocked`, W / 2, 298);

  // Branding
  ctx.font = `400 12px "${sans}"`;
  ctx.fillStyle = LEVELING_CONFIG.taupeDark;
  ctx.fillText('The Cozy Collective', W / 2, H - 10);

  return canvas.toBuffer('image/png');
}

// ─── LEADERBOARD CARD ────────────────────────────────────
async function renderLeaderboardCard(topUsers, client, guild) {
  await ensureFontsReady();
  const ROW_H = 60;
  const W = 700, H = 60 + topUsers.length * ROW_H + 20;
  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext('2d');
  const serif = getSerifFamily();
  const sans = getSansFamily();
  const emoji = getEmojiFamily();

  ctx.save();
  roundedRect(ctx, 0, 0, W, H, 20);
  ctx.clip();
  ctx.fillStyle = LEVELING_CONFIG.espresso;
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = LEVELING_CONFIG.amber;
  ctx.fillRect(0, 0, W, 5);
  ctx.restore();

  // Header
  ctx.font = `600 22px "${serif}"`;
  ctx.fillStyle = LEVELING_CONFIG.cream;
  ctx.textAlign = 'center';
  ctx.fillText('Cozy Collective Leaderboard 📖', W / 2, 38);

  // Rows
  const MEDAL = ['🥇', '🥈', '🥉'];
  for (let i = 0; i < topUsers.length; i++) {
    const user = topUsers[i];
    const rowY = 60 + i * ROW_H;

    // Alternating row bg
    ctx.fillStyle = i % 2 === 0
      ? hexToRgba(LEVELING_CONFIG.midnight, 0.6)
      : hexToRgba(LEVELING_CONFIG.taupeDark, 0.3);
    ctx.fillRect(0, rowY, W, ROW_H);

    // Rank
    const rankLabel = i < 3 ? MEDAL[i] : `${i + 1}`;
    ctx.font = `600 18px "${sans}"`;
    ctx.fillStyle = LEVELING_CONFIG.amber;
    ctx.textAlign = 'center';
    ctx.fillText(rankLabel, 36, rowY + 37);

    // Avatar
    const avatarCx = 80, avatarCy = rowY + ROW_H / 2, avatarR = 22;
    try {
      let discordUser;
      try {
        discordUser = await client.users.fetch(user.id);
      } catch (e) {}
      if (discordUser) {
        const avatar = await loadImage(discordUser.displayAvatarURL({ extension: 'png', size: 64 }));
        ctx.save();
        ctx.beginPath();
        ctx.arc(avatarCx, avatarCy, avatarR, 0, Math.PI * 2);
        ctx.clip();
        ctx.drawImage(avatar, avatarCx - avatarR, avatarCy - avatarR, avatarR * 2, avatarR * 2);
        ctx.restore();
      }
    } catch (e) {}

    ctx.strokeStyle = LEVELING_CONFIG.amber;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(avatarCx, avatarCy, avatarR, 0, Math.PI * 2);
    ctx.stroke();

    // Name
    let displayName = user.id;
    try {
      const member = guild?.members.cache.get(user.id);
      if (member) displayName = member.displayName;
      else {
        const fetched = await client.users.fetch(user.id);
        if (fetched) displayName = fetched.username;
      }
    } catch (e) {}

    drawNameAutoFit(
      ctx, truncate(displayName, 22),
      112, rowY + 30, 320, 18, 13,
      serif, emoji, LEVELING_CONFIG.cream
    );

    // Tier
    const tier = getTierForLevel(user.level);
    ctx.font = `400 12px "${sans}"`;
    ctx.fillStyle = LEVELING_CONFIG.taupe;
    ctx.textAlign = 'left';
    ctx.fillText(tier.label, 112, rowY + 48);

    // Level + XP
    ctx.font = `600 18px "${sans}"`;
    ctx.fillStyle = LEVELING_CONFIG.amber;
    ctx.textAlign = 'right';
    ctx.fillText(`Lv. ${user.level}`, W - 100, rowY + 30);
    ctx.font = `400 13px "${sans}"`;
    ctx.fillStyle = LEVELING_CONFIG.taupe;
    ctx.fillText(`${user.totalXpEarned?.toLocaleString() || 0} XP`, W - 100, rowY + 48);
  }

  // Footer branding
  ctx.font = `400 12px "${sans}"`;
  ctx.fillStyle = LEVELING_CONFIG.taupeDark;
  ctx.textAlign = 'center';
  ctx.fillText('The Cozy Collective · Every page, every person, every story matters.', W / 2, H - 6);

  return canvas.toBuffer('image/png');
}

// ─── ANNOUNCE LEVEL-UP ──────────────────────────────────
async function announceLevelUp(message, newLevel, client, opts = {}) {
  const guild = message.guild;
  if (!guild) return;
  const member = message.member || await guild.members.fetch(message.author.id).catch(() => null);
  if (!member) return;

  const newlyAddedRoles = await syncRolesForLevel(member, newLevel);

  // Always post compact level-up card in #levels
  const levelChannel = guild.channels.cache.get(LEVELING_CONFIG.levelChannelId);
  if (levelChannel) {
    try {
      const userData = getUserData(member.id);
      const xpNeeded = getXPForLevel(userData.level);
      const buffer = await renderCompactLevelUpCard({
        displayName: member.displayName,
        avatarUrl: member.user.displayAvatarURL({ extension: 'png', size: 256 }),
        level: newLevel,
        xp: userData.xp,
        xpNeeded,
      });
      const attachment = new AttachmentBuilder(buffer, { name: `levelup-${newLevel}.png` });

      let content = null;
      if (newlyAddedRoles.length) {
        const roleMentions = newlyAddedRoles.map(id => `<@&${id}>`).join(' ');
        content = `📖 **${member.displayName}** just earned ${roleMentions}`;
      }
      await levelChannel.send({ content, files: [attachment] });
    } catch (e) {
      console.error('Compact level-up card error:', e.message);
    }
  }

  // Milestone? Drop the big card in the chat channel where it happened
  if (LEVELING_CONFIG.milestoneLevels.includes(newLevel) && !opts.voiceOnly) {
    try {
      const buffer = await renderMilestoneCard({
        displayName: member.displayName,
        avatarUrl: member.user.displayAvatarURL({ extension: 'png', size: 256 }),
        level: newLevel,
      });
      const attachment = new AttachmentBuilder(buffer, { name: `milestone-${newLevel}.png` });
      await message.channel.send({
        content: `📖 Everybody pull up a chair — **${member.displayName}** just hit a milestone. Welcome to ${getTierForLevel(newLevel).label}. 🤎`,
        files: [attachment],
      });
    } catch (e) {
      console.error('Milestone card error:', e.message);
    }
  }
}

// ─── PUBLIC: handle a message for XP ────────────────────
async function handleMessageXp(message, client) {
  if (!canEarnXp(message)) return;

  const cooldownKey = message.author.id;
  const now = Date.now();
  const lastEarned = xpCooldowns.get(cooldownKey) || 0;
  if (now - lastEarned < LEVELING_CONFIG.xpCooldownMs) return;
  xpCooldowns.set(cooldownKey, now);

  const baseXp = Math.floor(
    Math.random() * (LEVELING_CONFIG.xpPerMessageMax - LEVELING_CONFIG.xpPerMessageMin + 1)
  ) + LEVELING_CONFIG.xpPerMessageMin;

  const result = addXP(message.author.id, baseXp);

  if (result.leveledUp) {
    await announceLevelUp(message, result.newLevel, client);
  }
}

// ─── PUBLIC: handle a reaction for XP ───────────────────
async function handleReactionXp(reaction, user, client) {
  if (user.bot) return;
  if (!reaction.message.guild) return;
  if (reaction.message.author?.id === user.id) return;
  if (LEVELING_CONFIG.noXpChannelIds.includes(reaction.message.channel.id)) return;

  const member = await reaction.message.guild.members.fetch(user.id).catch(() => null);
  if (!member) return;
  if (LEVELING_CONFIG.noXpRoleId && member.roles.cache.has(LEVELING_CONFIG.noXpRoleId)) return;

  const now = Date.now();
  const last = reactionCooldowns.get(user.id) || 0;
  if (now - last < LEVELING_CONFIG.reactionXpCooldownMs) return;
  reactionCooldowns.set(user.id, now);

  const result = addXP(user.id, LEVELING_CONFIG.reactionXpPerReaction);
  if (result.leveledUp) {
    await announceLevelUp(
      { author: user, member, guild: reaction.message.guild, channel: reaction.message.channel },
      result.newLevel,
      client
    );
  }
}

// ─── PUBLIC: voice state tracking ───────────────────────
async function handleVoiceStateUpdate(oldState, newState, client) {
  const userId = newState.id;
  if (newState.member?.user.bot) return;

  const wasInVoice = !!oldState.channelId;
  const isInVoice = !!newState.channelId;

  if (!wasInVoice && isInVoice) {
    voiceJoinTimes.set(userId, Date.now());
    return;
  }

  if (wasInVoice && !isInVoice) {
    const joinedAt = voiceJoinTimes.get(userId);
    voiceJoinTimes.delete(userId);
    if (!joinedAt) return;

    const minutes = Math.floor((Date.now() - joinedAt) / 60000);
    if (minutes < 1) return;

    if (LEVELING_CONFIG.noXpRoleId &&
        newState.member?.roles.cache.has(LEVELING_CONFIG.noXpRoleId)) {
      return;
    }

    const xpAmount = minutes * LEVELING_CONFIG.voiceXpPerMinute;
    const result = addXP(userId, xpAmount);

    if (result.leveledUp) {
      const guild = newState.guild;
      const member = newState.member;
      const levelChannel = guild.channels.cache.get(LEVELING_CONFIG.levelChannelId);
      if (levelChannel) {
        await announceLevelUp(
          { author: member.user, member, guild, channel: levelChannel },
          result.newLevel,
          client,
          { voiceOnly: true }
        );
      }
    }
  }
}

// ─── COMMANDS ───────────────────────────────────────────
async function handleRankCommand(message, client) {
  const target = message.mentions.users.first() || message.author;
  const data = getUserData(target.id);
  const xpNeeded = getXPForLevel(data.level);
  const rank = getRank(target.id);

  let displayName = target.username;
  if (message.guild) {
    const member = await message.guild.members.fetch(target.id).catch(() => null);
    if (member) displayName = member.displayName;
  } else if (target.displayName) {
    displayName = target.displayName;
  }

  try {
    const buffer = await renderRankCard({
      displayName,
      avatarUrl: target.displayAvatarURL({ extension: 'png', size: 256 }),
      level: data.level,
      rank,
      xp: data.xp,
      xpNeeded,
    });
    const attachment = new AttachmentBuilder(buffer, { name: 'rank.png' });
    await message.reply({ files: [attachment] });
  } catch (e) {
    console.error('Rank card error:', e.message);
    await message.reply("❌ Couldn't generate your rank card. Try again in a moment.");
  }
}

async function handleLeaderboardCommand(message, client) {
  const top = getLeaderboard(10);
  if (!top.length) return message.reply('Nobody has earned any XP yet — start chatting! 📖');

  try {
    const buffer = await renderLeaderboardCard(top, client, message.guild);
    const attachment = new AttachmentBuilder(buffer, { name: 'leaderboard.png' });
    await message.reply({ files: [attachment] });
  } catch (e) {
    console.error('Leaderboard card error:', e.message);
    await message.reply("❌ Couldn't generate the leaderboard. Try again in a moment.");
  }
}

// ─── DIRECT XP AWARD (for events, trivia, etc.) ─────────
// Awards XP directly without the message cooldown or daily bonus logic.
// Use this for bonus XP from book discussions, trivia, events, etc.
function addXpDirect(userId, amount) {
  const user = getUserData(userId);
  user.xp += amount;
  user.totalXpEarned = (user.totalXpEarned || 0) + amount;

  let leveledUp = false;
  while (user.xp >= getXPForLevel(user.level)) {
    user.xp -= getXPForLevel(user.level);
    user.level += 1;
    leveledUp = true;
  }

  saveLevels(levels);
  return { leveledUp, newLevel: user.level, totalXpAdded: amount };
}

module.exports = {
  LEVELING_CONFIG,
  TIERS,
  handleMessageXp,
  handleReactionXp,
  handleVoiceStateUpdate,
  handleRankCommand,
  handleLeaderboardCommand,
  getUserData,
  saveLevels,
  syncRolesForLevel,
  getXPForLevel,
  getLeaderboard,
  getRank,
  getTierForLevel,
  addXpDirect,
};
