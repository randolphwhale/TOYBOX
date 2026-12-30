// Systems & displays: every game system and every on-screen display a level can have, in one list (docs: PIECE-CHECKLIST section 8).
// The editor's list, the rule "show or hide a display", the World (pieces of a system that is off become scenery) and the HUD all
// read the records below. What a maker chose is stored as described in systemsRecord.js; what a level needs, and why, is worked out in
// systems.js. Its imports have none themselves, so any module can read the list.
//
// A record:
//   id, label, icon, blurb   what the list shows
//   kit      this system is a kit (src/kits/<kit>): installed or not by kits/load.js
//   piece    id pattern of the pieces that need this system. Off = they are built as plain scenery (sceneryType)
//   quiet    off = the system itself rests and its pieces keep working as ordinary pieces (no scenery)
//   uses     (level, game, k) -> why the level has this row besides `piece`: a short text, or false
//   el       CSS selectors of its display. No `el` = nothing on screen to switch
//   first    when the display normally appears: 'start' or 'needed'. `needs(ctx)` says when it is needed; without it the display
//            already knows itself (a key counter shows up with the first key)
//
// A display Lad needs is never hidden completely (w, 2026-12-23). Every record with `el` has either `need` or `free`:
//   need     (level, k, game) -> why Lad needs it here ("Fireball uses mana"), or false. Then Hidden is not offered, and a Hidden from
//            the game, the level or an older choice gives way here. k = { cat(type), name(type), runsOut(gear id), usesMana(gear id) }
//   now      (ctx) the same question in the middle of play: something a rule made, or that Lad brought along
//   free     there is nothing to need: why it may always be hidden
// "Only when it matters" shows it for a moment when something changes:
//   matters  in words, for the editor
//   watch    (ctx) a value that changes when it matters. Without it: the words on the display itself, leaving out running clocks
//            (html: true = its bars and pictures too)
//   hold     (ctx) true = stay for as long as this lasts
//   urgent   (ctx) true = seen even where an older level hides it for good
//   startNote   a line under the choices while "From the start" is chosen
//   early    true: "From the start" can be chosen, because the display has something to show before it is needed
//   optional true: a display that is off until its row says on (or a rule shows it). It comes and goes by itself, so there is nothing else to choose
//   alone    true: one of the basic displays, listed even when nothing in the level calls for it

import { clothesFor, whenHere } from './wardrobeRecord.js';
import { gameDying, mergeDying, ownDying } from './dying.js';
import { usesOf } from './weaponsRecord.js';
import { levelsHere } from '../core/levels.js';

const outfitHas = (l, key, f = () => true) => Object.values(l.settings?.wardrobe?.outfits || {}).some((o) => (o?.[key] || []).some(f)); // an outfit that brings weapons or spells
const has = (re) => (l) => (l.parts || []).some((p) => re.test(p?.type || ''));
const near = (ctx, p, r) => !!p && !!ctx.player?.pos && ctx.player.pos.distanceToSquared(p) < r * r;
const objective = (l, ...t) => (l.settings?.objectives || []).some((o) => t.includes(o?.type));

const KEY = (t) => /(^|_)key(_|$)|keycard/.test(t || '') && !/^(mv|gear|spell|home|kt)_/.test(t);
const SHOP = /^vendor_stall$|^shop_|^card_shop$|^home_plot$/;
const HURTS = new Set(['enemies', 'obstacles', 'hazards']);
// "Fireball uses mana": the first piece of the level that `is` picks (a pattern, or a function of the type)
const first = (l, k, is, text) => { const p = (l.parts || []).find((x) => x?.type && (is.test ? is.test(x.type) : is(x.type))); return !!p && `${k.name(p.type)} ${text}`; };
const rule = (l, re) => re.test(rulesText(l));
export const freeSpells = (l) => l.settings?.systems?.spells?.free === true;
const dying = (l, g) => mergeDying(gameDying(g?.options), ownDying(l)), lives = (l, g) => dying(l, g).lives > 0;
const zonePrice = (l) => (l.parts || []).some((p) => p?.props?.$dying?.coins > 0);
const modeLimits = (l) => { const m = l.ext?.mode, on = !!m?.win && m.win !== 'classic' && (m.win !== 'none' || +m.time > 0 || +m.lives > 0 || +m.rounds > 1); return on && !has(/^md_hud_/)(l) && 'the game mode is won or lost by it'; };
const left = (c) => { const n = +c.settings?.timeLimit; return n > 0 ? Math.max(0, n - (c.game?.time || 0)) : null; };
const urgent = (c) => { const n = left(c); return n != null && n <= 10; };
const shown = (q) => (typeof document === 'undefined' ? '' : [...document.querySelectorAll(q)].map((e) => e.textContent).join('|'));

export const SYSTEMS = [
  // ---- the basic displays
  { id: 'hearts', label: 'Health', icon: 'heart', blurb: 'The hero\u2019s hearts, number or bar', el: ['.hud .hud-hearts'], first: 'start', early: true, alone: true, needs: (c) => (c.game?.hearts ?? 0) < (c.game?.maxHearts ?? 0),
    need: (l, k) => first(l, k, (t) => HURTS.has(k.cat(t)), 'can hurt Lad') || (rule(l, /"do":"hurt"/) && 'a rule can hurt Lad'), now: (c) => (c.game?.hearts ?? 0) < (c.game?.maxHearts ?? 0),
    matters: 'Lad is hurt or healed. Stays while one more hit is the last', watch: (c) => c.game?.hearts + '/' + c.game?.maxHearts, hold: (c) => c.game?.hearts <= 1 && c.game?.maxHearts > 1 },
  { id: 'levels', label: 'Level and XP', icon: 'star', blurb: 'Lad\u2019s level, in a ring that fills up with XP', el: ['.hud .hud-count.level'], first: 'start', early: true, uses: levelsHere, needs: (c) => c.growth?.level > 1 || c.growth?.xp > 0,
    need: (l) => (l.parts || []).some((p) => p?.type === 'rpg_level_gate' && (p.props?.need ?? 'level') === 'level') && 'a Level Gate asks for his level', matters: 'Lad gets XP or reaches a level', watch: (c) => c.growth && c.growth.level + '/' + c.growth.xp },
  { id: 'damage', label: 'Damage numbers', icon: 'target', blurb: 'What each hit takes, popping up from Lad and enemies', el: ['.hud .hud-dmg'], first: 'start', optional: true,
    free: 'Only for show: the health display says how he is', matters: 'a hit lands' },
  { id: 'map', label: 'Small map', icon: 'map', blurb: 'The ground around Lad, in a corner. The whole map is in the journal', el: ['.hud .hud-map'], first: 'start', optional: true,
    free: 'Only a help: the whole map is in the journal', matters: 'never' },
  { id: 'coins', label: 'Coins', icon: 'coin', blurb: 'How many coins the hero holds', el: ['.hud .hud-count.coin'], first: 'needed', early: true, alone: true, needs: (c) => c.game?.coins > 0,
    need: (l, k, g) => first(l, k, SHOP, 'is paid in coins') || ((dying(l, g).coins > 0 || zonePrice(l)) && 'dying costs coins') || (rule(l, /"stat":"(coins|sparks)"/) && 'a rule asks how many coins Lad has'), matters: 'Lad gets or spends coins, or stands at a shop', watch: (c) => c.game?.coins,
    hold: (c) => (c.entities || []).some((e) => /^vendor_stall$|^shop_/.test(e.part?.type || '') && near(c, e.pos, 4)) },
  { id: 'keys', label: 'Keys and stars', icon: 'key', blurb: 'Counters for keys and stars', el: ['.hud .hud-count.key', '.hud .hud-count.star'], first: 'needed', early: true,
    uses: (l) => (l.parts || []).some((p) => KEY(p?.type) || (/(^|_)stars?(_|$)/.test(p?.type || '') && !/^(npc|spell|gear|shop|hatch|mv|pal)_/.test(p.type))) && 'keys or stars placed', needs: (c) => c.game?.keys > 0 || c.game?.stars > 0,
    need: (l, k) => first(l, k, KEY, 'needs keeping count of') || (rule(l, /"stat":"(keys|stars)"/) && 'a rule asks for keys or stars'), now: (c) => c.game?.keys > 0,
    matters: 'Lad gets or uses a key, or gets a star', watch: (c) => c.game?.keys + '/' + c.game?.stars },
  { id: 'clock', label: 'Level clock', icon: 'clock', blurb: 'Counts down a time limit, or up as a stopwatch', el: ['.hud .hud-timer'], first: 'needed', alone: true,
    early: true, startNote: 'Counts up if there is no time limit.', need: (l) => (+l.settings?.timeLimit > 0 && 'this level has a time limit') || ((l.settings?.objectives || []).some((o) => o?.type === 'survive' || (o?.type === 'race' && o.time > 0)) && 'a goal runs on time'),
    matters: 'every full minute, at 30 seconds left, and all of the last 10', watch: (c) => { const n = left(c); return n == null ? Math.floor((c.game?.time || 0) / 60) : n > 30 ? Math.ceil(n / 60) : 'low'; }, hold: (c) => urgent(c), urgent },
  { id: 'goals', label: 'Goals', icon: 'target', blurb: 'The checklist of this level\u2019s goals', el: ['.hud .hx-obj', '.hud .hx-race'], first: 'start', early: true, uses: (l) => l.settings?.objectives?.length > 0 && 'goals set',
    needs: (c) => (c.objectives?.list || []).some((o) => o.n > 0 || o.doneAt != null),
    need: (l) => l.settings?.objectives?.length > 0 && 'the level is finished by its goals', matters: 'a goal moves on or is done' },
  { id: 'counters', label: 'Rule counters', icon: 'logic', blurb: 'Counters you ticked \u201cShow on HUD\u201d', el: ['.hud .hz-rcounters'], first: 'start', early: true, uses: (l) => shownVar(l) && 'a counter set to show',
    free: 'Only counters you ticked yourself', matters: 'a counter changes' },
  { id: 'countdowns', label: 'Countdowns', icon: 'clock', blurb: 'Timers started by rules', el: ['.hud .hz-rtimers'], first: 'needed', uses: (l) => /"do":"timerShow"/.test(rulesText(l)) && 'a rule starts a timer',
    need: (l) => /"do":"timerShow"/.test(rulesText(l)) && 'a rule puts Lad against the clock', now: (c) => c.rules?.timers?.length > 0,
    matters: 'a timer starts, every full minute, and its last 10 seconds', watch: (c) => (c.rules?.timers || []).map((t) => t.name + Math.ceil(t.left / 60)).join(), hold: (c) => (c.rules?.timers || []).some((t) => t.left <= 10) },
  { id: 'lives', label: 'Lives', icon: 'heart', blurb: 'How many lives are left', el: ['.hud .hud-count.lives'], first: 'start', early: true, uses: (l, g) => lives(l, g) && 'lives are limited',
    need: (l, k, g) => lives(l, g) && 'Lad can run out of lives', matters: 'Lad loses or gains a life. Stays while one is left', watch: (c) => c.lives?.shown, hold: (c) => c.lives?.limited && c.lives.left === 1 },
  { id: 'weapon', label: 'Gear in hand', icon: 'gear', blurb: 'The weapon or tool being held, and its ammo', el: ['.hud .hx-weapon'], first: 'needed', uses: (l) => (l.settings?.startGear?.length > 0 && 'starting gear') || (outfitHas(l, 'gear') && 'an outfit with a weapon') || (has(/^gear_/)(l) && 'gear placed'),
    need: (l, k) => first(l, k, (t) => t.startsWith('gear_') && k.runsOut(t.slice(5)), 'can run out') || first(l, k, (t) => t.startsWith('gear_') && usesOf(l.settings?.weapons, t.slice(5)) > 0, 'wears out') || ((l.settings?.startGear || []).some((x) => usesOf(l.settings?.weapons, x)) && 'the starting gear wears out') || ((l.settings?.startGear || []).some((x) => k.runsOut(x?.id || x)) && 'the starting gear can run out') || (outfitHas(l, 'gear', k.runsOut) && 'an outfit\u2019s weapon can run out'), now: (c, k) => !!c.equipment?.active && (k.runsOut(c.equipment.active) || c.equipment.usesLeft?.(c.equipment.active) < Infinity),
    matters: 'Lad swaps, fires, reloads or picks up ammo, or fuel changes, or his weapon wears', watch: (c) => { const E = c.equipment, id = E?.active, L = c.player?.loadout; return [id, E?.back, id && E.usesLeft?.(id), id && E.ammo?.(id), id && E.clip?.(id), Math.round((L?.fuel || 0) * 10)].join(); }, hold: (c) => { const L = c.player?.loadout; return L?.reloadT > 0 || L?.charge > 0.02; } },
  { id: 'spells', label: 'Spells and mana', icon: 'spells', blurb: 'The spell cards and the mana bar', el: ['.hud .hx-spells'], first: 'needed', uses: (l, g, k) => (l.settings?.startSpells?.length > 0 && 'starting spells') || (outfitHas(l, 'spells') && 'an outfit with spells') || ((l.parts || []).some((p) => /^spell_|^mana_|^fusion_primer$|^cb_deck_table$/.test(p?.type || '') || (p?.type?.startsWith('gear_') && k.usesMana(p.type.slice(5)))) && 'a spell or staff placed'),
    need: (l, k) => !freeSpells(l) && (first(l, k, /^spell_|^fusion_primer$|^cb_deck_table$/, 'uses mana') || (l.settings?.startSpells?.length > 0 && 'the starting spells use mana') || (outfitHas(l, 'spells') && 'an outfit\u2019s spells use mana') || first(l, k, (t) => t.startsWith('gear_') && k.usesMana(t.slice(5)), 'uses mana')),
    now: (c) => !!c.spells && !c.spells.free && (c.spells.deck?.length > 0 || c.spells.mana < c.spells.maxMana - 0.5),
    matters: 'Lad casts, picks a spell, has too little mana, or mana refills', watch: (c) => { const S = c.spells; return S ? [S.deck?.map((d) => d.id + d.level), S.selected, Math.round(S.mana), S.lastCast?.t, S.lastFail?.t].join() : ''; }, hold: (c) => !!c.spells?.armed },
  { id: 'wardrobe', label: 'Wardrobe', icon: 'costume', blurb: 'A shirt and its key: opens the menu where Lad changes clothes. When he may change is set in Lad\u2019s wardrobe', el: ['.hud .hx-wardrobe'], first: 'needed', needs: (c) => !!c.wardrobe?.something(),
    uses: (l) => (l.settings?.wardrobe && l.settings.wardrobe.when !== 'never' && 'Lad\u2019s wardrobe') || (!!clothesFor(l) && 'clothes to find'), need: (l) => !!clothesFor(l) && !['never', 'events'].includes(whenHere(l.settings?.wardrobe, l)) && 'Lad finds clothes here, and this is how he puts them on',
    now: (c) => !!c.wardrobe?.something() && c.wardrobe.when !== 'never', matters: 'Lad gets or changes clothes', watch: (c) => c.wardrobe?.version },
  { id: 'quests', label: 'Townsfolk quests', icon: 'characters', blurb: 'The list of errands from townsfolk', el: ['.hud .hn-quests'], first: 'needed', uses: (l) => has(/^npc_|^quest_/)(l) && 'townsfolk placed',
    free: 'A reminder. Townsfolk repeat what they want', matters: 'an errand starts, moves on or is done' },
  { id: 'boss', label: 'Boss health', icon: 'enemies', blurb: 'A wide bar while a boss is near', el: ['.hud .hx-boss'], first: 'needed', uses: (l) => has(/boss/)(l) && 'a boss placed',
    free: 'The boss is there to be seen', matters: 'the boss is hurt', html: true },
  { id: 'score', label: 'You and Rival score', icon: 'sports', blurb: 'Goals scored by both sides', el: ['.hud .hx-score'], first: 'needed', early: true, uses: (l) => (objective(l, 'score') && 'a score goal') || (has(/^sport_|_goal_(red|blue)$|_hoop$/)(l) && 'a goal or hoop placed'),
    needs: (c) => c.game?.score?.player > 0 || c.game?.score?.rival > 0 || (c.objectives?.list || []).some((o) => o.type === 'score'),
    need: (l) => objective(l, 'score') && 'the level is won by scoring', matters: 'someone scores' },
  { id: 'time', label: 'Time of day', icon: 'sun', blurb: 'The day, the hour and the weather', el: ['.hud-daytime', '.hm-hud .hm-stat'], first: 'needed', early: true, needs: (c) => !!c.clock?.active,
    uses: (l) => ((l.settings?.time || l.settings?.clock || l.settings?.calendar) && 'Sky settings') || (has(/^home_plot$/)(l) && 'Home Plot'),
    need: (l) => l.settings?.time?.count === 'down' && +l.settings.time.total > 0 && l.settings.time.mode !== 'still' && 'the days run out',
    matters: 'morning, day, evening or night begins, a new day starts, or the weather turns', watch: (c) => [c.clock?.phase, c.sky?.day, c.sky?.left, c.weather?.kind].join() },
  // ---- systems a piece can call for
  { id: 'rpg', label: 'RPG', icon: 'backpack', kit: 'rpg', blurb: 'Levels, stats, loot and quests. Its health card takes the place of the hearts', el: ['.rpg-hud'], first: 'start', early: true, needs: (c) => c.kits?.rpg?.state?.xp > 0 || (c.game?.hearts ?? 0) < (c.game?.maxHearts ?? 0),
    need: () => 'it is Lad\u2019s health', now: () => true, matters: 'health, experience, gold or a quest changes. Stays while health is low',
    watch: (c) => { const K = c.kits?.rpg, S = K?.state, R = K?.R; return [Math.round(R?.hp || 0), R?.maxHp, S?.xp, S?.lvl, S?.gold, S?.points, R?.buffs?.length, shown('.rpg-quest .qn,.rpg-quest .pn,.rpg-feed')].join(); }, hold: (c) => { const R = c.kits?.rpg?.R; return R?.hp < R?.maxHp * 0.3; } },
  { id: 'home', label: 'Home & cosy', icon: 'heart', kit: 'home', blurb: 'Decorating, gardens, fishing and bugs, with daily routines' },
  { id: 'battle', label: 'Pet battles', icon: 'characters', kit: 'battle', blurb: 'Turn-based battles with pets and trainers' },
  { id: 'cards', label: 'Trading cards', icon: 'stamp', kit: 'cards', blurb: 'Card packs, a binder and card duels' },
  { id: 'kart', label: 'Kart racing', icon: 'vehicles', kit: 'kart', blurb: 'Races, item boxes and cups', el: ['.kh'], first: 'needed', early: true, needs: (c) => !!c.player?.mounted || raceNear(c),
    need: (l, k) => first(l, k, /^kart_(race_controller|item)|^kt_grid$|_kt_.*item|^kt_item/, 'starts a race or gives items'), now: (c) => { const r = c.kits?.kart?.race; return !!r?.state && !/^(idle|grid)/.test(r.state); }, matters: 'place, lap, coins or the held item changes' },
  { id: 'quest', label: 'Exploration', icon: 'key', kit: 'quest', blurb: 'Abilities to find, gates that need them, and a map', el: ['.mvq-bar', '.mvq-mini'], first: 'needed', early: true, needs: (c) => { const Q = c.kits?.quest; return !!Q && (Q.owned?.().length > 0 || Q.pct?.() > 0); },
    need: (l, k) => first(l, k, /^mv_(?!elevator|updraft|map|save|room)/, 'depends on abilities'), now: (c) => (c.kits?.quest?.owned?.() || []).length > 0,
    matters: 'Lad finds or uses an ability, energy refills, or a new room is entered', watch: (c) => { const Q = c.kits?.quest; return [Q?.owned?.().join(), Math.floor(Q?.energy?.cur || 0), Q?.energy?.max, Q?.pct?.()].join(); } },
  { id: 'mode', label: 'Game mode', icon: 'target', kit: 'mode', blurb: 'Points, rounds, waves and shops. The bar shows when you placed no screen pieces of your own', el: ['.md-hud .md-auto'], first: 'start', early: true,
    need: (l) => modeLimits(l), now: (c) => !!c.kits?.mode?.cfg?.on && !/^(classic|none)$/.test(c.kits.mode.cfg.win) && !c.kits.mode.hasHudParts, matters: 'points, lives or rounds change, and the last 10 seconds', hold: (c) => c.kits?.mode?.timeLeft != null && c.kits.mode.timeLeft <= 10 },
  { id: 'puzzle', label: 'Puzzle rooms', icon: 'gear', kit: 'puzzle', blurb: 'Pushing blocks, with undo. Shows the room, the moves and the par', el: ['.pz-hud .bar'], first: 'needed',
    need: (l, k) => first(l, k, /^pz_room$/, 'can be undone, and the bar says how'), matters: 'Lad enters a room, makes a move or undoes one' },
  { id: 'challenge', label: 'Challenge courses', icon: 'flag', kit: 'challenge', blurb: 'Timed courses with medals and ghosts', el: ['.ch-hud .ch-timer'], first: 'needed',
    need: (l, k) => first(l, k, /^ch_(start_gate|time_gate)$/, 'is timed'), now: (c) => !!c.kits?.challenge?.courses?.all?.().some((x) => x.state === 'running'),
    matters: 'the run starts, passes a split or ends, and the last 10 seconds of a limit', hold: (c) => !!c.kits?.challenge?.courses?.all?.().some((x) => x.state === 'running' && +x.cfg?.limit > 0 && x.cfg.limit - x.time <= 10) },
  { id: 'view', label: 'Views', icon: 'camera', kit: 'view', blurb: 'Side-on, top-down and fixed-room cameras' },
  { id: 'stealth', label: 'Stealth', icon: 'moon', quiet: true, piece: /^sneak_|^bush_hideout$/, blurb: 'Ordinary enemies must see or hear the hero before they attack', uses: (l) => l.settings?.stealth && 'turned on for this level' },
  { id: 'crafting', label: 'Crafting', icon: 'backpack', piece: /^satchel_/, blurb: 'Materials to gather and a bench to use them at', el: ['.w7sa .strip'], first: 'needed', early: true, needs: (c) => Object.values(c._satchelBag || {}).some((n) => n > 0),
    need: (l, k) => first(l, k, /^satchel_/, 'needs materials counted'), matters: 'Lad gathers or uses a material' },
  { id: 'style', label: 'Style ranks', icon: 'sparkle', piece: /^style_/, blurb: 'Points for varied moves and fights', el: ['.w6sty .top'], first: 'needed',
    need: (l, k) => first(l, k, /^style_gate$/, 'asks for a rank'), matters: 'the rank changes' },
  { id: 'stable', label: 'Stable and bonds', icon: 'heart', piece: /^stable_/, blurb: 'Mounts that remember and like the hero', el: ['.w6st .card'], first: 'needed',
    free: 'Friendship never stops Lad', matters: 'Lad mounts, or the bond grows', html: true },
  { id: 'circuit', label: 'Circuit race', icon: 'flag', piece: /^circuit_/, blurb: 'Laps, rivals and places', el: ['.r2'], first: 'needed', early: true, needs: (c) => { const R = c.racing; return !!R && (R.state !== 'grid' || !!c.player?.mounted || near(c, R.gate?.pos, 18)); },
    need: (l, k) => first(l, k, /^circuit_(start_gate|finish)$/, 'starts a race'), now: (c) => !!c.racing && c.racing.state !== 'grid', matters: 'place, lap or the held item changes' },
  { id: 'match', label: 'Team match', icon: 'sports', piece: /^match_/, blurb: 'Red against blue, with a clock', el: ['.m2'], first: 'needed', early: true, needs: (c) => { const M = c.match; return !!M && (M.score?.red + M.score?.blue > 0 || (c.entities || []).some((e) => /^match_|ball/.test(e.part?.type || '') && near(c, e.pos, 14))); },
    need: (l, k) => first(l, k, /^match_controller$/, 'starts a match'), matters: 'a goal, a kick-off, and the last 10 seconds', hold: (c) => c.match?.state === 'play' && c.match.clock <= 10 },
  { id: 'volley', label: 'Volley court', icon: 'sports', piece: /^volley_/, blurb: 'A court with a scoreboard', el: ['.vb'], first: 'needed',
    need: (l, k) => first(l, k, /^volley_controller$/, 'keeps score'), matters: 'a point is scored or the serve changes' },
  { id: 'athletics', label: 'Athletics', icon: 'sports', piece: /^ath_|^decathlon_|^bnb_/, blurb: 'Sprints, jumps and throws', el: ['.ath'], first: 'needed',
    need: (l, k) => first(l, k, /^ath_|^decathlon_|^bnb_controller$/, 'counts tries and results'), matters: 'a try starts, is measured or ends' },
  { id: 'party', label: 'Party cup', icon: 'dice', piece: /^party_/, blurb: 'A series of small games', el: ['.w6pp'], first: 'needed',
    need: (l, k) => first(l, k, /^party_host$/, 'runs timed games'), matters: 'a round starts, or points change' },
  { id: 'dogfight', label: 'Dogfights', icon: 'vehicles', piece: /^dogfight_/, blurb: 'Flying fights and slalom gates', el: ['.w7df'], first: 'needed',
    need: (l, k) => first(l, k, /^dogfight_(raider|squadron|slalom_gate)$/, 'warns and is timed'), matters: 'Lad is flying, or a slalom gate is passed', hold: (c) => !!(c.player?.mounted?.isCraft || c.player?.mounted?.rec?.model) },
  { id: 'waves', label: 'Enemy waves', icon: 'enemies', piece: /^wave_/, blurb: 'Waves of enemies from a Wave Director', el: ['.w3cs .wave'], first: 'needed',
    free: 'The enemies themselves are there to be seen', matters: 'a wave starts or an enemy of it is beaten' },
  { id: 'fusion', label: 'Spell fusion', icon: 'spells', piece: /^fusion_/, blurb: 'Two spells cast together become a new one', el: ['.w6fu .pend'], first: 'needed',
    need: (l, k) => first(l, k, /^fusion_/, 'gives only a moment for the second spell'), matters: 'a spell is waiting for a second one', html: true },
  { id: 'pals', label: 'Pals', icon: 'heart', quiet: true, piece: /^pal_|^hatch/, blurb: 'Tamed creatures that follow and fight', el: ['.w7pl .cards'], first: 'needed',
    free: 'Pals look after themselves', matters: 'a pal joins, grows or is knocked out' },
  { id: 'garage', label: 'Vehicle details', icon: 'vehicles', quiet: true, piece: /^garage_/, blurb: 'The name, engine and horn of the ride', el: ['.w7ga .ch', '.w7ga .hl'], first: 'needed', uses: (l) => has(/^travel_|^boat$|glider|^kart$/)(l) && 'a ride placed',
    need: (l, k) => first(l, k, /^garage_nitro_tank$/, 'runs out'), matters: 'Lad gets in, or nitro is used or refills', html: true },
  { id: 'hype', label: 'Hype', icon: 'sparkle', quiet: true, blurb: 'The crowd warming up to the play', el: ['.sm-hype'], first: 'needed', uses: (l) => has(/^champ_/)(l) && 'crowd pieces placed',
    free: 'Only applause', matters: 'the crowd warms up or cools down' },
];
export const SYSTEM = Object.fromEntries(SYSTEMS.map((s) => [s.id, s]));
export const DISPLAYS = SYSTEMS.filter((s) => s.el);
// can the maker switch this one off (and keep its pieces)?
export const canStop = (s) => !!(s.kit || s.piece || s.optional);

const rulesText = (l) => { try { return JSON.stringify([l.ext?.rules, l.ext?.dialogues]).replace(/\s*:\s*/g, ':'); } catch (e) { return ''; } };
function shownVar(l) { const v = l.ext?.vars; return !!v && Object.values(v).some((x) => x && typeof x === 'object' && x.hud); }
function raceNear(c) { const k = c.kits?.kart, r = k?.race; return !!r && ((r.state && !/^(idle|grid)/.test(r.state)) || near(c, r.ctrl?.pos, 18)); }
