# Cedric — The Cozy Collective Discord Bot

Book club manager, brand strategist, and the bestie who read the book AND made a content calendar about it.

---

## File structure

```
cedric-bot/
├── index.js          ← main entry point — wire everything here
├── welcome.js        ← auto welcome + !guide
├── books.js          ← book management, reading progress, discussion
├── fun.js            ← !recommend, !cedric, !spoiler
├── birthdays.js      ← birthday tracking + daily announcements
├── map.js            ← community map + travel notices
├── regionsetup.js    ← region reaction role setup
├── leveling.js       ← XP / leveling system with rank cards
├── package.json
├── .env.example      ← copy to .env for local dev
└── .gitignore
```

Data files are written automatically to a `data/` folder (or your Railway volume mount).

---

## Setup — Step 1: Replace all placeholder IDs

Search each file for these strings and replace with real Discord IDs.

### index.js
| Placeholder | Replace with |
|---|---|
| `YOUR_ROLES_CHANNEL_ID` | Channel where region reaction embeds live |

### welcome.js
| Placeholder | Replace with |
|---|---|
| `YOUR_WELCOME_CHANNEL_ID` | `#welcome` or `#introductions` channel ID |
| `YOUR_GENERAL_CHANNEL_ID` | `#general-chat` channel ID |
| `YOUR_CURRENT_READ_CHANNEL_ID` | `#current-read` channel ID |
| `YOUR_ANNOUNCEMENTS_CHANNEL_ID` | `#announcements` channel ID |
| `YOUR_INTRO_CHANNEL_ID` | `#introductions` channel ID |
| `YOUR_ROLES_CHANNEL_ID` | Roles/reaction channel ID |
| `YOUR_DISCORD_INVITE_URL` | Your permanent server invite link |

### books.js
| Placeholder | Replace with |
|---|---|
| `YOUR_ANNOUNCEMENTS_CHANNEL_ID` | `#announcements` channel ID |
| `YOUR_CURRENT_READ_CHANNEL_ID` | `#current-read` channel ID |

### birthdays.js
| Placeholder | Replace with |
|---|---|
| `YOUR_GENERAL_CHANNEL_ID` | `#general-chat` channel ID |

### map.js
| Placeholder | Replace with |
|---|---|
| `YOUR_GOOGLE_MAPS_URL_HERE` | Your Google My Maps share URL |
| `YOUR_TRAVELING_CHANNEL_ID` | Travel/events channel ID |
| `ROLE_ID_TRISTATE` → `ROLE_ID_INTERNATIONAL` | Your 9 region role IDs |

### regionsetup.js
| Placeholder | Replace with |
|---|---|
| `YOUR_ROLES_CHANNEL_ID` | Roles/reaction channel ID |
| `ROLE_ID_DMV` → `ROLE_ID_INTERNATIONAL` | Same 9 region role IDs |

### leveling.js
| Placeholder | Replace with |
|---|---|
| `YOUR_LEVELS_CHANNEL_ID` | `#levels` channel ID |
| `YOUR_BOT_COMMANDS_CHANNEL_ID` | `#bot-commands` channel ID |
| `YOUR_ANNOUNCEMENTS_CHANNEL_ID` | `#announcements` channel ID |
| `YOUR_START_HERE_CHANNEL_ID` | `#start-here` channel ID |
| `ROLE_ID_TIER_1` → `ROLE_ID_TIER_5` | Your 5 level tier role IDs |

---

## Setup — Step 2: Create Discord roles

### Region roles (9)
- Hampton Roads & DMV ← home base
- The Carolinas
- The South
- Down South
- Tri-State
- New England
- Midwest
- Out West
- International

### Level tier roles (5)
| Role | Level |
|---|---|
| First Chapter | 5 |
| Page Turner | 10 |
| Well Read | 25 |
| Cozy Regular | 50 |
| Collective OG | 100 |

---

## Setup — Step 3: Bot permissions

When you add Cedric to your server, make sure the bot role has:
- Read Messages / View Channels
- Send Messages
- Embed Links
- Attach Files
- Add Reactions
- Manage Roles (must be above region and tier roles in the role list)
- Manage Messages (for !spoiler delete)
- Read Message History

---

## Deploying to Railway

1. Push this repo to GitHub
2. Go to [railway.app](https://railway.app) → New Project → Deploy from GitHub repo
3. Select your repo
4. Go to **Variables** and add:
   ```
   DISCORD_TOKEN = your_bot_token_here
   ```
5. Go to **Settings → Deploy** and confirm the start command is `node index.js`
6. Attach a **Volume** (Railway dashboard → your service → Volumes) and mount it at `/data`
   - This keeps your `data/` files (birthdays, map, progress, etc.) persistent across deploys
7. Deploy — Cedric goes live

---

## All commands

### Anyone
| Command | What it does |
|---|---|
| `!guide` | Posts the full server guide |
| `!bookpick` | Shows the current monthly pick |
| `!nominate [title]` | Submits a book nomination (max 3 per person) |
| `!nominations` | Shows all current nominations |
| `!checkin [page or %]` | Logs your reading progress |
| `!checkin done` | Marks you as finished |
| `!progress` | Reading progress leaderboard |
| `!discussion` | Posts this month's discussion questions |
| `!recommend` | Cedric picks a book for you |
| `!cedric` | Cedric says something |
| `!spoiler [text]` | Posts your message as a hidden spoiler |
| `!birthday add June 15` | Saves your birthday |
| `!birthday check` | See your saved birthday |
| `!birthday remove` | Removes your birthday |
| `!map` | View the community map |
| `!map add City, State` | Pins you to the map |
| `!map remove` | Removes you from the map |
| `!map list` | Shows all pinned members |
| `!traveling City, State dates` | Posts a travel notice |
| `!traveling cancel` | Cancels your travel notice |
| `!rank` | Your rank card |
| `!rank @user` | Someone else's rank card |
| `!leaderboard` or `!lb` | Top 10 XP leaderboard |

### Mods only
| Command | What it does |
|---|---|
| `!setbook Title \| Author \| Pages \| Description` | Sets the monthly book pick |
| `!bookvote` | Launches a reaction poll from nominations |
| `!clearnominations` | Wipes the nominations list |
| `!setdiscussion` | Interactively sets discussion questions |
| `!birthday list` | View all saved birthdays |
| `!birthday today` | Manually trigger birthday announcements |
| `!map export` | Export all member locations |

### Admins only
| Command | What it does |
|---|---|
| `!region-setup` | Posts the 9 region reaction embeds in roles channel |

---

## Level tiers

| Level | Tier |
|---|---|
| 0–4 | NEWCOMER |
| 5–9 | FIRST CHAPTER |
| 10–24 | PAGE TURNER |
| 25–49 | WELL READ |
| 50–99 | COZY REGULAR |
| 100+ | COLLECTIVE OG |

Milestone cards drop in chat at levels **5, 10, 25, 50, 100**.

---

*The Cozy Collective · Every page, every person, every story matters.*
