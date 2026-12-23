// Systems & displays: every game system and every on-screen display a level can have, in one list (docs: PIECE-CHECKLIST section 8).
// The editor's list, the rule "show or hide a display", the World (pieces of a system that is off become scenery) and the HUD all
// read the records below. What a maker chose is stored as described in systemsRecord.js; what a level needs, and why, is worked out in
// systems.js. No imports here, so any module can read the list.
//
// A record:
//   id, label, icon, blurb   what the list shows
//   kit      this system is a kit (src/kits/<kit>): installed or not by kits/load.js
//   piece    id pattern of the pieces that need this system. Off = they are built as plain scenery (sceneryType)
//   quiet    off = the system itself rests and its pieces keep working as ordinary pieces (no scenery)
//   uses     (level) -> why the level has this row besides `piece`: a short text, or false
//   el       CSS selectors of its display. No `el` = nothing on screen to switch
//   first    when the display normally appears: 'start' or 'needed'. `needs(ctx)` says when it is needed; without it the display
//            already knows itself (a key counter shows up with the first key)
//   own      the display reads ctx.displays itself (the clock shows the last 10 seconds of a limit even when hidden)
//   early    true: "From the start" can be chosen, because the display has something to show before it is needed
//   alone    true: one of the basic displays, listed even when nothing in the level calls for it

const has = (re) => (l) => (l.parts || []).some((p) => re.test(p?.type || ''));
const near = (ctx, p, r) => !!p && !!ctx.player?.pos && ctx.player.pos.distanceToSquared(p) < r * r;
const objective = (l, ...t) => (l.settings?.objectives || []).some((o) => t.includes(o?.type));

export const SYSTEMS = [
  // ---- the basic displays
  { id: 'hearts', label: 'Hearts', icon: 'heart', blurb: 'The hero\u2019s health', el: ['.hud .hud-hearts'], first: 'start', early: true, alone: true, needs: (c) => (c.game?.hearts ?? 0) < (c.game?.maxHearts ?? 0) },
  { id: 'coins', label: 'Coins', icon: 'coin', blurb: 'How many coins the hero holds', el: ['.hud .hud-count.coin'], first: 'needed', early: true, alone: true, needs: (c) => c.game?.coins > 0 },
  { id: 'keys', label: 'Keys and stars', icon: 'key', blurb: 'Counters for keys and stars', el: ['.hud .hud-count.key', '.hud .hud-count.star'], first: 'needed', early: true,
    uses: (l) => has(/^key$|key_|(^|_)stars?(_|$)/)(l) && 'keys or stars placed', needs: (c) => c.game?.keys > 0 || c.game?.stars > 0 },
  { id: 'clock', label: 'Level clock', icon: 'clock', blurb: 'Counts down a time limit, or up as a stopwatch', el: ['.hud .hud-timer'], own: true, first: 'needed', alone: true },
  { id: 'goals', label: 'Goals', icon: 'target', blurb: 'The checklist of this level\u2019s goals', el: ['.hud .hx-obj', '.hud .hx-race'], first: 'start', early: true, uses: (l) => l.settings?.objectives?.length > 0 && 'goals set',
    needs: (c) => (c.objectives?.list || []).some((o) => o.n > 0 || o.doneAt != null) },
  { id: 'counters', label: 'Rule counters', icon: 'logic', blurb: 'Counters you ticked \u201cShow on HUD\u201d', el: ['.hud .hz-rcounters'], first: 'start', early: true, uses: (l) => shownVar(l) && 'a counter set to show' },
  { id: 'countdowns', label: 'Countdowns', icon: 'clock', blurb: 'Timers started by rules', el: ['.hud .hz-rtimers'], first: 'needed', uses: (l) => /"do":"timerShow"/.test(rulesText(l)) && 'a rule starts a timer' },
  { id: 'sparks', label: 'Sparks', icon: 'sparkle', blurb: 'The money that shops take', el: ['.hud .hud-count.spark'], first: 'needed', early: true, uses: (l) => has(/^vendor_stall$|^shop_|^home_plot$/)(l) && 'a shop placed' },
  { id: 'lives', label: 'Lives', icon: 'heart', blurb: 'Tries left in this game', el: ['.hud .hud-count.lives'], first: 'start', early: true, uses: (l, g) => g?.options?.lives > 0 && 'the game has lives' },
  { id: 'weapon', label: 'Gear in hand', icon: 'gear', blurb: 'The weapon or tool being held, and its ammo', el: ['.hud .hx-weapon'], first: 'needed', uses: (l) => (l.settings?.startGear?.length > 0 && 'starting gear') || (has(/^gear_/)(l) && 'gear placed') },
  { id: 'spells', label: 'Spells and mana', icon: 'spells', blurb: 'The spell cards and the mana bar', el: ['.hud .hx-spells'], first: 'needed', uses: (l) => (l.settings?.startSpells?.length > 0 && 'starting spells') || (has(/^spell_|^mana_/)(l) && 'spells placed') },
  { id: 'quests', label: 'Townsfolk quests', icon: 'characters', blurb: 'The list of errands from townsfolk', el: ['.hud .hn-quests'], first: 'needed', uses: (l) => has(/^npc_|^quest_/)(l) && 'townsfolk placed' },
  { id: 'boss', label: 'Boss health', icon: 'enemies', blurb: 'A wide bar while a boss is near', el: ['.hud .hx-boss'], first: 'needed', uses: (l) => has(/boss/)(l) && 'a boss placed' },
  { id: 'score', label: 'You and Rival score', icon: 'sports', blurb: 'Goals scored by both sides', el: ['.hud .hx-score'], first: 'needed', early: true, uses: (l) => (objective(l, 'score') && 'a score goal') || (has(/^sport_|_goal_(red|blue)$|_hoop$/)(l) && 'a goal or hoop placed'),
    needs: (c) => c.game?.score?.player > 0 || c.game?.score?.rival > 0 || (c.objectives?.list || []).some((o) => o.type === 'score') },
  { id: 'time', label: 'Time of day', icon: 'sun', blurb: 'The day, the hour and the weather', el: ['.hud-daytime', '.hm-hud .hm-stat'], first: 'needed', early: true, needs: (c) => !!c.clock?.active,
    uses: (l) => ((l.settings?.time || l.settings?.clock || l.settings?.calendar) && 'Sky settings') || (has(/^home_plot$/)(l) && 'Home Plot') },
  // ---- systems a piece can call for
  { id: 'rpg', label: 'RPG', icon: 'backpack', kit: 'rpg', blurb: 'Levels, stats, loot and quests. Its health card takes the place of the hearts', el: ['.rpg-hud'], first: 'start', early: true, needs: (c) => c.kits?.rpg?.state?.xp > 0 || (c.game?.hearts ?? 0) < (c.game?.maxHearts ?? 0) },
  { id: 'home', label: 'Home & cosy', icon: 'heart', kit: 'home', blurb: 'Decorating, gardens, fishing and bugs, with daily routines' },
  { id: 'battle', label: 'Pet battles', icon: 'characters', kit: 'battle', blurb: 'Turn-based battles with pets and trainers' },
  { id: 'cards', label: 'Trading cards', icon: 'stamp', kit: 'cards', blurb: 'Card packs, a binder and card duels' },
  { id: 'kart', label: 'Kart racing', icon: 'vehicles', kit: 'kart', blurb: 'Races, item boxes and cups', el: ['.kh'], first: 'needed', early: true, needs: (c) => !!c.player?.mounted || raceNear(c) },
  { id: 'quest', label: 'Exploration', icon: 'key', kit: 'quest', blurb: 'Abilities to find, gates that need them, and a map', el: ['.mvq-bar', '.mvq-mini'], first: 'needed', early: true, needs: (c) => { const Q = c.kits?.quest; return !!Q && (Q.owned?.().length > 0 || Q.pct?.() > 0); } },
  { id: 'mode', label: 'Game mode', icon: 'target', kit: 'mode', blurb: 'Points, rounds, waves and shops. The bar shows when you placed no screen pieces of your own', el: ['.md-hud .md-auto'], first: 'start', early: true },
  { id: 'puzzle', label: 'Puzzle rooms', icon: 'gear', kit: 'puzzle', blurb: 'Pushing blocks, with undo. Shows the room, the moves and the par', el: ['.pz-hud .bar'], first: 'needed' },
  { id: 'challenge', label: 'Challenge courses', icon: 'flag', kit: 'challenge', blurb: 'Timed courses with medals and ghosts', el: ['.ch-hud .ch-timer'], first: 'needed' },
  { id: 'view', label: 'Views', icon: 'camera', kit: 'view', blurb: 'Side-on, top-down and fixed-room cameras' },
  { id: 'stealth', label: 'Stealth', icon: 'moon', quiet: true, piece: /^sneak_/, blurb: 'Ordinary enemies must see or hear the hero before they attack', uses: (l) => l.settings?.stealth && 'turned on for this level' },
  { id: 'crafting', label: 'Crafting', icon: 'backpack', piece: /^satchel_/, blurb: 'Materials to gather and a bench to use them at', el: ['.w7sa .strip'], first: 'needed', early: true, needs: (c) => Object.values(c._satchelBag || {}).some((n) => n > 0) },
  { id: 'style', label: 'Style ranks', icon: 'sparkle', piece: /^style_/, blurb: 'Points for varied moves and fights', el: ['.w6sty .top'], first: 'needed' },
  { id: 'stable', label: 'Stable and bonds', icon: 'heart', piece: /^stable_/, blurb: 'Mounts that remember and like the hero', el: ['.w6st .card'], first: 'needed' },
  { id: 'circuit', label: 'Circuit race', icon: 'flag', piece: /^circuit_/, blurb: 'Laps, rivals and places', el: ['.r2'], first: 'needed', early: true, needs: (c) => { const R = c.racing; return !!R && (R.state !== 'grid' || !!c.player?.mounted || near(c, R.gate?.pos, 18)); } },
  { id: 'match', label: 'Team match', icon: 'sports', piece: /^match_/, blurb: 'Red against blue, with a clock', el: ['.m2'], first: 'needed', early: true, needs: (c) => { const M = c.match; return !!M && (M.score?.red + M.score?.blue > 0 || (c.entities || []).some((e) => /^match_|ball/.test(e.part?.type || '') && near(c, e.pos, 14))); } },
  { id: 'volley', label: 'Volley court', icon: 'sports', piece: /^volley_/, blurb: 'A court with a scoreboard', el: ['.vb'], first: 'needed' },
  { id: 'athletics', label: 'Athletics', icon: 'sports', piece: /^ath_/, blurb: 'Sprints, jumps and throws', el: ['.ath'], first: 'needed' },
  { id: 'party', label: 'Party cup', icon: 'dice', piece: /^party_/, blurb: 'A series of small games', el: ['.w6pp'], first: 'needed' },
  { id: 'dogfight', label: 'Dogfights', icon: 'vehicles', piece: /^dogfight_/, blurb: 'Flying fights and slalom gates', el: ['.w7df'], first: 'needed' },
  { id: 'waves', label: 'Enemy waves', icon: 'enemies', piece: /^wave_/, blurb: 'Waves of enemies from a Wave Director', el: ['.w3cs .wave'], first: 'needed' },
  { id: 'fusion', label: 'Spell fusion', icon: 'spells', piece: /^fusion_/, blurb: 'Two spells cast together become a new one', el: ['.w6fu .pend'], first: 'needed' },
  { id: 'pals', label: 'Pals', icon: 'heart', quiet: true, piece: /^pal_|^hatch/, blurb: 'Tamed creatures that follow and fight', el: ['.w7pl .cards'], first: 'needed' },
  { id: 'garage', label: 'Vehicle details', icon: 'vehicles', quiet: true, piece: /^garage_/, blurb: 'The name, engine and horn of the ride', el: ['.w7ga .ch', '.w7ga .hl'], first: 'needed', uses: (l) => has(/^travel_|^boat$|glider|^kart$/)(l) && 'a ride placed' },
  { id: 'hype', label: 'Hype', icon: 'sparkle', quiet: true, blurb: 'The crowd warming up to the play', el: ['body > div:has(> div > span[data-s])'], first: 'needed', uses: (l) => has(/^champ_/)(l) && 'crowd pieces placed' },
];
export const SYSTEM = Object.fromEntries(SYSTEMS.map((s) => [s.id, s]));
export const DISPLAYS = SYSTEMS.filter((s) => s.el);
// can the maker switch this one off (and keep its pieces)?
export const canStop = (s) => !!(s.kit || s.piece);

const rulesText = (l) => { try { return JSON.stringify([l.ext?.rules, l.ext?.dialogues]).replace(/\s*:\s*/g, ':'); } catch (e) { return ''; } };
function shownVar(l) { const v = l.ext?.vars; return !!v && Object.values(v).some((x) => x && typeof x === 'object' && x.hud); }
function raceNear(c) { const k = c.kits?.kart, r = k?.race; return !!r && ((r.state && !/^(idle|grid)/.test(r.state)) || near(c, r.ctrl?.pos, 18)); }
