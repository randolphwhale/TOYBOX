// W7-09 Hero Roster. 17 original playable heroes (Lad, the classic hero, plus one per franchise). Each hero record has a
// procedural look (a PlayerModel look layer: colours + hat / back / face styles, see play/PlayerModel.js setHeroLook), a small
// starting kit (gear + spell ids from its franchise, checked against the registry at runtime with a franchise fallback),
// one passive and a bark set.
// Passives are small multipliers applied at runtime through ctx.effects (movement) or this system's update (magnet,
// quick cast, mana). Lad has NO passive and NO kit: the classic hero's movement is exactly unchanged.
// Which hero: level settings.hero (an id forces it; '' / missing = the player's saved pick, default Lad). Swapping at a
// hero_pedestal saves the pick. settings.heroKit === false skips starting kits (puzzle levels).
// Persistence: heroLook in a game's save, standalone levels use localStorage 'toybox.hero.v1' = {v:1, hero, outfit:{on, hat, back, face, scarf, colors:{...}}} (Costume Workshop).
// W3-10: every hero but Lad also has a signature move (play/player/heromoves.js HERO_MOVES; player.heroMove = hero id).
//   heroMove(hero) -> {id, name, text}; heroMoveText(hero, html) -> text with the live key glyphs. settings.heroMoves === false
//   turns signature moves off for a level (passives and kits stay).
// Runtime: ensureHeroes(ctx) is called by the PlayerModel hook below whenever a play world (re)starts (no part needed), and
// by hero_pedestal / costume_workshop parts. ctx.heroes = {hero, swap(id), refreshOutfit(), openWorkshop(), ...}.
import { consumePress } from '../play/Input.js';
import * as THREE from 'three';
import { MODEL_HOOKS } from '../play/PlayerModel.js';
import { getWeapon, getSpell, allWeapons, allSpells, getCostume } from './api.js';
import { heroUI, openWorkshop as openWorkshopUI } from '../ui/hud/workshop.js';
import { HERO_MOVES } from '../play/player/heromoves.js';
import { glyphText } from '../input/glyphs.js';
import { CLASSIC_HERO, heroIdNow } from '../core/heroIds.js';
import { gameStore } from '../game/gameStore.js';

export const STORE_KEY = 'toybox.hero.v1';

// ------------------------------------------------------------------ passives
export const PASSIVES = {
  none: { label: 'Classic', text: 'The original feel, no tricks' },
  airjump: { label: 'Spring Heels', text: '+1 air jump', tune: (t) => { t.airJumps += 1; } },
  dive: { label: 'Rocket Dive', text: 'Dives go 12% and long jumps 8% further', tune: (t) => { t.diveFwd *= 1.12; t.longJumpFwd *= 1.08; } },
  stalwart: { label: 'Stalwart', text: 'Safe 50% longer after a hit', tune: (t) => { t.iframes *= 1.5; } },
  swim: { label: 'Sea Legs', text: 'Swim 35% faster', tune: (t) => { t.swimSpeed *= 1.35; t.swimAccel *= 1.3; t.swimRise *= 1.1; t.swimDescend *= 1.1; } },
  magnet: { label: 'Gold Magnet', text: 'Coins fly to you from 4.5 m', magnet: 4.5 },
  quickcast: { label: 'Quick Hex', text: 'Spell cooldowns 30% shorter', cdMul: 0.7 },
  wallgrip: { label: 'Vine Grip', text: 'Slower wall slides, springier wall jumps', tune: (t) => { t.wallSlideCap *= 0.55; t.wallJumpVy *= 1.06; } },
  sprint: { label: 'Neon Stride', text: 'Run 6% faster', tune: (t) => { t.runSpeed *= 1.06; } },
  bounce: { label: 'Bounce Back', text: 'Stomp bounces 20% higher', tune: (t) => { t.stompBounce *= 1.2; t.stompBounceHeld *= 1.12; } },
  slam: { label: 'Rolling-Pin Slam', text: 'Ground pound shockwave 50% wider', tune: (t) => { t.poundRadius *= 1.5; t.poundHurts = 1; } },
  icegrip: { label: 'Snow Treads', text: 'Sure-footed on ice', tune: (t) => { t.iceAccel *= 2; t.iceDecel *= 2; t.iceGrip *= 2.5; } },
  floaty: { label: 'Paper Light', text: 'Fall 10% slower', tune: (t) => { t.gravityDown *= 0.9; t.terminal *= 0.9; } },
  mana: { label: 'Sun Battery', text: 'Mana refills 60% faster', regenMul: 1.6 },
  sturdy: { label: 'Big Boots', text: 'Knockback halved', tune: (t) => { t.knockH *= 0.5; t.knockV *= 0.6; } },
  tumble: { label: 'Tumbler', text: 'Back- and side-flips 8% higher', tune: (t) => { t.backflipVy *= 1.08; t.sideflipVy *= 1.08; } },
  windrider: { label: 'Wind Rider', text: '25% more air control', tune: (t) => { t.airAccel *= 1.25; } },
};

// ------------------------------------------------------------------ roster
const H = (id, franchise, name, title, passive, look, kit, barks, blurb) => ({ id, franchise, name, title, passive, look, kit, barks, blurb });
export const HEROES = [
  H('lad', null, 'Lad', 'The Toybox Kid', 'none', { hat: 'beanie', back: null, face: null, scarf: true, colors: {} }, { gear: [], spells: [] },
    ['Let\'s-a build!', 'Ready when you are!', 'Pom-pom power!'], 'The classic hero: teal beanie, red scarf, endless optimism.'),
  H('clover', 'meadow', 'Clover Puddlejump', 'Hill Hopper', 'airjump',
    { hat: 'leafcrown', face: 'freckles', scarf: false, colors: { shirt: 0x6cd24a, shorts: 0x8a5a2e, hat: 0x6cd24a, hatDark: 0x3f8a2a, pom: 0xffd23f, mitten: 0xffd23f, boot: 0x6b4122, hair: 0xe0902a, badge: 0xffd23f } },
    { gear: ['base_slingshot'], spells: ['spring_leap'] }, ['Boing boing!', 'Up we go!', 'Mind the puddles!'], 'Grew up bouncing between mushroom caps.'),
  H('nova', 'star', 'Nova Quickstep', 'Cadet Ace', 'dive',
    { hat: 'space', back: 'jetpack', colors: { shirt: 0xeef2ff, shorts: 0x1f2a5c, hat: 0xf2f4ff, hatDark: 0x1f2a5c, pom: 0xff8a1f, scarf: 0xff8a1f, mitten: 0xff8a1f, boot: 0x1f2a5c, hair: 0x2a1a12, badge: 0xff8a1f } },
    { gear: ['star_pip_blaster'], spells: ['star_nova_burst'] }, ['Thrusters hot!', 'Nova, launching!', 'Stars ahead!'], 'Top of her class at dive-rolling through hatches.'),
  H('tamsin', 'realm', 'Sir Tamsin Brightshield', 'Squire of Emberhold', 'stalwart',
    { hat: 'knight', back: 'capelet', colors: { shirt: 0x6b3fa0, shorts: 0x3a2a55, hat: 0xc8d0da, hatDark: 0x8d96a3, pom: 0xff7a2a, scarf: 0xff7a2a, mitten: 0xc8d0da, boot: 0x4a3a2a, hair: 0x7a3f1d, badge: 0xffc61a } },
    { gear: ['realm_short_sword'], spells: ['realm_heal'] }, ['For the realm!', 'Shield up!', 'Onward, gently!'], 'Polite, brave, and very hard to knock over.'),
  H('marlo', 'tide', 'Marlo Saltwhistle', 'Cabin Kid', 'swim',
    { hat: 'tricorn', back: 'divetank', colors: { shirt: 0xf4f0e6, shorts: 0x1fa6a8, hat: 0x2a2a3a, hatDark: 0x1a1a24, pom: 0xffd23f, scarf: 0xff7f6e, mitten: 0xff7f6e, boot: 0x3a2a1e, hair: 0x2a1a12, badge: 0xffd23f } },
    { gear: ['tide_cutlass'], spells: ['tide_water_jet'] }, ['Yo-ho, here we go!', 'Splash time!', 'Smells like adventure!'], 'Swims faster than the bay\'s grumpiest crab.'),
  H('dusty', 'gulch', 'Dusty Cogspur', 'Brass Prospector', 'magnet',
    { hat: 'cowboy', back: 'backpack', face: 'specs', colors: { shirt: 0xd9a53a, shorts: 0x4a5a7a, hat: 0x8a5a2e, hatDark: 0x5a3a1e, pom: 0xd9a53a, scarf: 0xb5482a, mitten: 0x8a5a2e, boot: 0x5a3a1e, hair: 0xc06a2a, badge: 0xd9a53a } },
    { gear: ['gulch_lasso'], spells: ['gulch_ricochet'] }, ['Shiny!', 'Yee-gears!', 'Every coin counts!'], 'Built a coin magnet into a belt buckle. It works too well.'),
  H('wisp', 'gloom', 'Wisp Hollowell', 'Hexling', 'quickcast',
    { hat: 'witch', back: 'capelet', face: 'blush', colors: { shirt: 0x2e2440, shorts: 0x4a2d7a, hat: 0x4a2d7a, hatDark: 0x2e1c4e, pom: 0xff8c1a, scarf: 0xff8c1a, mitten: 0xff8c1a, boot: 0x2e2440, skin: 0xf0e2ff, hair: 0x1a1a2a, hatStripe: 0xffd23f, badge: 0xff8c1a } },
    { gear: ['gloom_wisp_wand'], spells: ['gloom_blink'] }, ['Hocus... focus!', 'Boo! Just kidding.', 'Candles lit!'], 'Casts small spells very quickly and big spells very carefully.'),
  H('kipa', 'fern', 'Kipa Vinerunner', 'Temple Scout', 'wallgrip',
    { hat: 'safari', back: 'quiver', face: 'warpaint', scarf: false, colors: { shirt: 0x2f8f3a, shorts: 0xc98a4b, hat: 0xd9b27a, hatDark: 0x2f8f3a, pom: 0xd9692b, mitten: 0x8a5a2e, boot: 0x6b4122, skin: 0xc68a5a, hair: 0x2a1a12, badge: 0xd9692b } },
    { gear: ['fern_boomerang'], spells: ['fern_vine_bridge'] }, ['Vines, don\'t fail me!', 'To the temple!', 'Rawr-some!'], 'Climbs temple walls like the vines are friends. They are.'),
  H('zip', 'volt', 'Zip Neonova', 'Rooftop Runner', 'sprint',
    { hat: 'bandana', face: 'mask', colors: { shirt: 0x1c1c2e, shorts: 0x2a2a44, hat: 0xff2fa8, hatDark: 0x14142a, pom: 0x2ff3ff, scarf: 0x2ff3ff, mitten: 0xff2fa8, boot: 0x2a2a44, hair: 0x2ff3ff, badge: 0x2ff3ff } },
    { gear: ['volt_katana'], spells: ['volt_surge_dash'] }, ['Too slow!', 'Glow mode!', 'Catch me if you can!'], 'Delivers parcels across Voltage City without touching the street.'),
  H('rally', 'champ', 'Rally Bounceworth', 'Team Captain', 'bounce',
    { hat: 'visor', scarf: false, colors: { shirt: 0xe0453a, shorts: 0xffffff, hat: 0xe0453a, hatDark: 0xffc61a, pom: 0xffc61a, mitten: 0xffffff, boot: 0xf4f4f4, skin: 0x8d5a3a, hair: 0x1a1210, badge: 0xffc61a } },
    { gear: ['champ_tennis_racket'], spells: ['champ_super_kick'] }, ['Game on!', 'Hustle!', 'Nice one, team!'], 'Bounces off everything, including bad moods.'),
  H('muffin', 'crumb', 'Muffin Crumbsworth', 'Pastry Paladin', 'slam',
    { hat: 'chef', face: 'blush', colors: { shirt: 0xfff6e6, shorts: 0xe0384f, hat: 0xe0384f, pom: 0xf2c94c, scarf: 0xf2c94c, mitten: 0xff9fb0, boot: 0x8a4b2a, hair: 0xa0522d, badge: 0xe0384f } },
    { gear: ['crumb_wooden_spoon'], spells: ['crumb_jelly_bounce'] }, ['Order up!', 'Fresh out the oven!', 'Sprinkles for everyone!'], 'Flattens trouble like pie dough.'),
  H('pinna', 'frost', 'Pinna Frostfiddle', 'Peak Fiddler', 'icegrip',
    { hat: 'earmuffs', face: 'blush', colors: { shirt: 0x7fc8f0, shorts: 0x2a4a7a, hat: 0x3ddc84, hatDark: 0x2a9a5c, pom: 0xffffff, scarf: 0x3ddc84, mitten: 0xff5a5a, boot: 0x6b4122, hair: 0xf2dca0, skin: 0xffe0cc, badge: 0x3ddc84 } },
    { gear: ['frost_snowball_sling'], spells: ['frost_ice_bridge'] }, ['Brrr-illiant!', 'Snow problem!', 'Yodel-ay-hee!'], 'Never once slipped on ice. Has tried, for science.'),
  H('origa', 'fold', 'Origa Creasewing', 'Fold Ranger', 'floaty',
    { hat: 'paperboat', back: 'kitewings', colors: { shirt: 0x2b6cff, shorts: 0xc8a26b, hat: 0xfaf6ec, hatDark: 0x2b6cff, pom: 0xff4d4d, scarf: 0xff4d4d, mitten: 0xfaf6ec, boot: 0x3a3a4a, hair: 0x1a1a24, badge: 0xff4d4d } },
    { gear: ['fold_paper_fan'], spells: ['fold_crane_flock'] }, ['Crisp and ready!', 'Fold and go!', 'Light as a page!'], 'Folds a new hat every morning. Floats a little since.'),
  H('sefi', 'dune', 'Sefi Sunscript', 'Glyph Reader', 'mana',
    { hat: 'headwrap', back: 'scroll', colors: { shirt: 0xe0b04a, shorts: 0xf2e6c8, hat: 0xf2e6c8, hatDark: 0x2a9db0, pom: 0x2a9db0, scarf: 0x2a9db0, mitten: 0xe0b04a, boot: 0x8a5a2e, skin: 0xb07848, hair: 0x1a1210, badge: 0x2a9db0 } },
    { gear: ['dune_sun_staff'], spells: ['dune_sunbeam'] }, ['The sun says hi!', 'Glyphs glowing!', 'Shine on!'], 'Charges spells in sunlight, and the sun is always out.'),
  H('bruno', 'stomp', 'Bruno Bigstep', 'Monster Fan', 'sturdy',
    { hat: 'horns', back: 'shell', scarf: false, colors: { shirt: 0x7a4bd8, shorts: 0x4a2a8a, hat: 0x7a4bd8, hatDark: 0x4a2a8a, pom: 0xffd23f, mitten: 0x7a4bd8, boot: 0x4a2a8a, hair: 0x3a2a1a, badge: 0xffd23f } },
    { gear: ['stomp_claw_gloves'], spells: ['stomp_monster_roar'] }, ['RAWR! (politely)', 'Stomp stomp!', 'Big steps!'], 'Wears the monster suit everywhere. Nothing pushes him around.'),
  H('tilly', 'carni', 'Tilly Tumblewind', 'Ring Acrobat', 'tumble',
    { hat: 'tophat', face: 'warpaint', colors: { shirt: 0xc8283c, shorts: 0xffd23a, hat: 0xc8283c, hatDark: 0x8a1a2a, pom: 0xffd23a, scarf: 0xffd23a, mitten: 0xffffff, boot: 0x2a2a3a, hair: 0xff9a2e, hatStripe: 0xff4d9a, badge: 0xffd23a } },
    { gear: [], spells: ['sparkle_nova'], fallbackGear: ['base_confetti_cannon'] }, ['Ta-daaa!', 'Hup, hup, flip!', 'Step right up!'], 'Can flip over a carousel horse mid-spin.'),
  H('skye', 'cloud', 'Skye Gallant', 'Sky Cadet', 'windrider',
    { hat: 'aviator', colors: { shirt: 0x5aa8e8, shorts: 0xf4f0e6, hat: 0x8a5a2e, hatDark: 0x5a3a1e, pom: 0xd8342c, scarf: 0xd8342c, mitten: 0x8a5a2e, boot: 0x5a3a1e, hair: 0xf2c060, badge: 0xd8342c } },
    { gear: [], spells: ['gust'], fallbackGear: ['base_umbrella'] }, ['Tailwind!', 'Clear skies!', 'Up, up, and steady!'], 'Steers through gusts like reading a map.'),
];
export const HERO_BY_ID = Object.fromEntries(HEROES.map((h) => [h.id, h]));
export const getHero = (id) => HERO_BY_ID[heroIdNow(id)] || null;
export const DEFAULT_HERO = CLASSIC_HERO;
export const heroMove = (hero) => (hero && HERO_MOVES[hero.id || hero]) || null;
export function heroMoveText(hero, html = false) { const m = heroMove(hero); if (!m) return ''; try { return glyphText(m.text, { html }); } catch (e) { return m.text.replace(/\{(\w+)\}/g, '$1'); } }

// starting kit: listed ids that exist, else the franchise's lowest-tier hand weapon, else fallbackGear
export function heroKit(hero) {
  if (!hero) return { gear: [], spells: [] };
  const gear = (hero.kit?.gear || []).filter((id) => getWeapon(id));
  if (!gear.length && hero.franchise) {
    let auto = null;
    try { auto = allWeapons().filter((w) => w.franchise === hero.franchise && (w.kind === 'melee' || w.kind === 'ranged')).sort((a, b) => (a.tier || 0) - (b.tier || 0))[0]; } catch (e) {}
    if (auto) gear.push(auto.id);
  }
  if (!gear.length) for (const id of hero.kit?.fallbackGear || []) if (getWeapon(id)) { gear.push(id); break; }
  const spells = (hero.kit?.spells || []).filter((id) => getSpell(id));
  if (!spells.length && hero.franchise && hero.kit?.spells?.length) {
    let auto = null; try { auto = allSpells().filter((s) => s.franchise === hero.franchise).sort((a, b) => (a.mana || 0) - (b.mana || 0))[0]; } catch (e) {}
    if (auto) spells.push(auto.id);
  }
  return { gear, spells };
}

// ------------------------------------------------------------------ persistence
export const blankOutfit = () => ({ on: true, colors: {} });
const COLOR_KEYS = ['shirt', 'shorts', 'hat', 'pom', 'scarf', 'mitten', 'boot', 'skin', 'hair'];
export function loadHeroData() {
  const out = { v: 1, hero: null, outfit: blankOutfit() };
  try {
    const raw = globalThis.localStorage?.getItem(STORE_KEY); if (!raw) return out;
    const d = JSON.parse(raw); if (!d || typeof d !== 'object') return out;
    out.hero = getHero(d.hero)?.id || null;
    out.outfit = cleanOutfit(d.outfit);
  } catch (e) {}
  return out;
}
export function saveHeroData(d) { try { globalThis.localStorage?.setItem(STORE_KEY, JSON.stringify({ v: 1, hero: d.hero || null, outfit: cleanOutfit(d.outfit) })); } catch (e) {} }
export function cleanOutfit(o) {
  const out = blankOutfit(); if (!o || typeof o !== 'object') return out;
  out.on = o.on !== false;
  for (const k of ['hat', 'back', 'face']) if (typeof o[k] === 'string' && /^[a-z0-9_:]*$/.test(o[k])) out[k] = o[k];
  if (typeof o.scarf === 'boolean') out.scarf = o.scarf;
  if (o.colors && typeof o.colors === 'object') for (const k of COLOR_KEYS) { const v = o.colors[k]; if (Number.isFinite(v)) out.colors[k] = v & 0xffffff; }
  if (typeof o.preset === 'string') out.preset = o.preset;
  return out;
}
// outfit (persisted ids) -> PlayerModel look layer ('cos:<costumeId>' resolves the costume record's hat / back builders)
export function resolveOutfit(o) {
  if (!o) return null;
  const L = { on: o.on !== false, colors: { ...(o.colors || {}) } };
  const res = (v, key) => {
    if (v === undefined) return undefined;
    if (typeof v === 'string' && v.startsWith('cos:')) { const c = getCostume(v.slice(4)); return typeof c?.[key] === 'function' ? c[key] : undefined; }
    return v;
  };
  const hat = res(o.hat, 'hat'), back = res(o.back, 'back');
  if (hat !== undefined) L.hat = hat;
  if (back !== undefined) L.back = back;
  if (o.face !== undefined) L.face = o.face;
  if (o.scarf !== undefined) L.scarf = o.scarf;
  return L;
}

// ------------------------------------------------------------------ runtime system
const _v = new THREE.Vector3(), _c = new THREE.Vector3();
const COINISH = /(^|_)(coin|big_coin|gem|spark)s?($|_)/;
const toast = (ctx, t) => { try { ctx.game?.toast?.(t); } catch (e) {} };
const sfx = (ctx, n, o) => { try { ctx.audio?.play(n, o || {}); } catch (e) {} };
const fx = (ctx, k, pos, o) => { try { ctx.particles?.burst(k, pos, o || {}); } catch (e) {} };

export function ensureHeroes(ctx) {
  if (!ctx || !ctx.player) return null;
  if (ctx.heroes && ctx.heroes._gen === ctx.combat && !ctx.heroes.disposed) return ctx.heroes;
  try { ctx.heroes?.dispose?.(); } catch (e) {}
  const S = createHeroes(ctx);
  ctx.heroes = S;
  try { S._unreg = ctx.registerSystem?.(S, { phase: 'post', name: 'heroes', pausable: true }); } catch (e) {}
  return S;
}

export function createHeroes(ctx) {
  const inGame = !!(ctx.save?.data && (ctx.save.active || ctx.gameInfo));
  const st = ctx.level?.settings || {};
  // a game whose maker did not let players bring their own hero: a pedestal swap belongs to this file of this game
  const madeHero = ctx.level?.ext?.gameRules?.playerChanges === false && !!ctx.save?.data;
  const clean = d => ({ v: 1, hero: getHero(d?.hero)?.id || null, outfit: cleanOutfit(d?.outfit) });
  // An older locked game already has its own pedestal choice. Never import a browser pick into it.
  const legacy = () => madeHero ? { hero: ctx.save.data.hero } : loadHeroData();
  const store = gameStore(ctx, 'heroLook', clean, legacy, saveHeroData), data = store.data;
  if (madeHero && !data.hero) data.hero = getHero(ctx.save.data.hero)?.id || null;
  const ui = heroUI();
  const kitOn = st.heroKit !== false;
  const effects = ctx.effects; // this run's list: a restart makes a new one
  const spells0 = ctx.spells, regen0 = Number.isFinite(spells0?.regen) ? spells0.regen : null;
  const pulled = new Set();
  let scanT = 0, given = { gear: [], spells: [] }, prompt = null, promptT = 0, model = null, offer = null, lastBest = null;
  const S = {
    name: 'heroes', _gen: ctx.combat, disposed: false, data, hero: null,
    get heroes() { return HEROES; },
    passive() { return PASSIVES[S.hero?.passive] || PASSIVES.none; },
    applyLook() {
      const m = ctx.player?.model; if (!m?.setHeroLook) return; model = m;
      try { m.setHeroLook(S.hero?.look || null); m.setOutfit(resolveOutfit(data.outfit)); } catch (e) { console.error('[heroes] look', e); }
    },
    set(id, { swap = false, quiet = false } = {}) {
      const hero = getHero(id) || HERO_BY_ID[DEFAULT_HERO];
      const prev = S.hero; S.hero = hero;
      S.applyLook();
      // passive: movement multipliers through ctx.effects (none for Lad)
      const p = ctx.player;
      const pa = PASSIVES[hero.passive];
      if (pa?.tune) effects?.set('hero', [{ tune: pa.tune }]); else effects?.clear('hero');
      if (spells0 && regen0 != null) spells0.regen = regen0 * (pa?.regenMul || 1);
      // W3-10 signature move (Lad: none, the classic hero is unchanged)
      if (p) { p.heroMove = st.heroMoves !== false && HERO_MOVES[hero.id] ? hero.id : null; p._hm = {}; }
      pulled.clear();
      // kit: take back what the previous hero brought (if still held), hand out the new one
      if (kitOn) {
        const eq = ctx.equipment, sp = ctx.spells;
        if (swap && prev) {
          for (const g of given.gear) { try { if (eq?.has?.(g)) eq.remove(g); } catch (e) {} }
          for (const s of given.spells) { try { const i = sp?.deck?.findIndex((d) => d.id === s) ?? -1; if (i >= 0) sp.remove(i); } catch (e) {} }
        }
        given = heroKit(hero);
        for (const g of given.gear) { try { if (!eq?.has?.(g)) eq?.give?.(g); } catch (e) { console.error(e); } }
        for (const s of given.spells) { try { if (!sp?.deck?.some((d) => d.id === s)) sp?.add?.(s); } catch (e) { console.error(e); } }
      }
      if (swap) {
        data.hero = hero.id; store.save();
        const pos = p?.pos ? _v.copy(p.pos).setY(p.pos.y + 1) : null;
        if (pos) { fx(ctx, 'confetti', pos, { count: 26 }); fx(ctx, 'sparkle', pos, { count: 16, color: hero.look?.colors?.shirt ?? 0xffd23f }); fx(ctx, 'ring', _c.copy(p.pos).setY(p.pos.y + 0.1), { color: hero.look?.colors?.hat ?? 0x1fbfae }); }
        sfx(ctx, 'powerup', { pos: p?.pos, pitch: 1.15 }); sfx(ctx, 'cheer', { pos: p?.pos, volume: 0.5 });
        try { p?.model?.squash?.(1.35); } catch (e) {}
        try { ctx.events?.emit('heroSwap', { id: hero.id, prev: prev?.id || null }); } catch (e) {}
      }
      if (!quiet && (swap || hero.id !== DEFAULT_HERO)) {
        const mv = heroMove(hero), pa0 = PASSIVES[hero.passive];
        const shown = mv && pa0 && pa0 !== PASSIVES.none ? { label: pa0.label + ' + ' + mv.name, text: `${pa0.text}. ${heroMoveText(hero, false)}` } : pa0;
        ui.banner(hero, shown, hero.barks[(Math.random() * hero.barks.length) | 0]);
      }
      return hero;
    },
    swap(id) { if (S.hero?.id === id) return S.hero; return S.set(id, { swap: true }); },
    refreshOutfit() { if (!inGame) data.outfit = loadHeroData().outfit; S.applyLook(); },
    prompt(text) { prompt = text; promptT = 0.25; },
    // interactables (pedestals, workshop) offer an action each substep; the nearest wins the prompt, E (action) uses it
    offer(owner, dist, text, fn) {
      if (!offer || dist < offer.dist) offer = { owner, dist, text, fn };
      const inp = ctx.input?.action;
      if (fn && owner === lastBest && inp?.pressed && !ctx.player?.mounted) { consumePress(ctx.input); lastBest = null; try { fn(); } catch (e) { console.error('[heroes] use', e); } }
    },
    openWorkshop(opts = {}) {
      const was = ctx.paused;
      try { ctx.paused = true; } catch (e) {}
      openWorkshopUI({
        hero: S.hero, inPlay: true, data,
        onChange: (outfit) => { data.outfit = outfit; S.applyLook(); },
        onClose: (outfit) => {
          data.outfit = cleanOutfit(outfit); store.save(); S.applyLook();
          try { ctx.paused = was; } catch (e) {}
          sfx(ctx, 'equip', { pos: ctx.player?.pos }); const p = ctx.player; if (p?.pos) fx(ctx, 'sparkle', _v.copy(p.pos).setY(p.pos.y + 1), { count: 20 });
          opts.onClose?.();
        },
        from: ctx.player?.model,
      });
    },
    update(dt) {
      const p = ctx.player; if (!p || S.disposed) return;
      lastBest = offer?.owner || null; if (offer) { prompt = offer.text; promptT = 0.15; } offer = null;
      if (p.model && p.model !== model) S.applyLook(); // model rebuilt
      const pa = PASSIVES[S.hero?.passive];
      // quick cast: extra cooldown tick so a cooldown lasts cdMul of its length
      if (pa?.cdMul && ctx.spells?.deck) { const k = 1 / pa.cdMul - 1; for (const d of ctx.spells.deck) if (d.cd > 0) d.cd = Math.max(0, d.cd - dt * k); }
      // gold magnet: coins within range fly to the hero
      const reach = Math.max(pa?.magnet || 0, ctx.effects?.total('magnet') || 0); // the hero's own, or an effect of what he wears, knows or carries
      if (reach && !p.dead) {
        if ((scanT -= dt) <= 0) {
          scanT = 0.12;
          let list = [];
          try { list = ctx.world?.entitiesInRadius?.(p.pos, reach) || []; } catch (e) { list = []; }
          for (const e of list) if (e && !e.collected && typeof e.collect === 'function' && COINISH.test(e.part?.type || '') && !pulled.has(e)) { pulled.add(e); e._heroPull = 0; }
        }
        _c.copy(p.pos); _c.y += 0.8 * (p.scale || 1);
        for (const e of pulled) {
          if (!e.alive && e.alive !== undefined || e.collected || e._removed) { pulled.delete(e); continue; }
          e._heroPull = Math.min(30, (e._heroPull || 0) + dt * 40);
          const cy = e.centerY ?? 0.5;
          _v.copy(_c).sub(e.pos); _v.y -= cy; const d = _v.length();
          if (d < 0.6) { try { e.collect(ctx); } catch (er) {} pulled.delete(e); continue; }
          const step = Math.min(d, (6 + e._heroPull) * dt);
          e.pos.addScaledVector(_v.multiplyScalar(1 / d), step);
          try { e.setPose?.(e.pos); e.object3D?.position.copy(e.pos); } catch (er) {}
        }
      }
    },
    frameUpdate(dt) {
      if (S.disposed) return;
      if (promptT > 0) promptT -= dt; else prompt = null;
      ui.update(dt, { prompt, hero: S.hero, passive: PASSIVES[S.hero?.passive] });
    },
    dispose() {
      if (S.disposed) return; S.disposed = true;
      effects?.clear('hero');
      try { if (ctx.player) { ctx.player.heroMove = null; ctx.player._hm = {}; } } catch (e) {}
      if (spells0 && regen0 != null) spells0.regen = regen0;
      pulled.clear();
      try { S._unreg?.(); } catch (e) {}
      try { ui.hide(); } catch (e) {}
      if (ctx.heroes === S) ctx.heroes = null;
    },
  };
  // a level's own hero, then (in a game) the pedestal pick, then the game's hero, then Lad
  const swapped = madeHero && (!st.hero || heroIdNow(st.hero) === heroIdNow(ctx.level.ext?.gameSettings?.hero)) ? data.hero : null;
  const start = getHero(swapped)?.id || getHero(st.hero)?.id || (!madeHero && data.hero) || DEFAULT_HERO;
  S.set(start, { quiet: start === DEFAULT_HERO });
  ctx.rewind?.add({ name: 'heroes', roots: [pulled], get: () => [scanT, given, prompt, promptT, offer, lastBest], set: (v) => { [scanT, given, prompt, promptT, offer, lastBest] = v; } }); // checkpoint rewind (play/rewind.js)
  return S;
}

// The player's model calls this whenever a play world (re)starts around it: no level part is needed for heroes to apply.
MODEL_HOOKS.add({
  live(model, ctx) { if (ctx?.player && ctx.registerSystem) ensureHeroes(ctx); },
  dispose(model, ctx) { if (ctx?.heroes && ctx.player?.model === model) { try { ctx.heroes.dispose(); } catch (e) {} } },
});
