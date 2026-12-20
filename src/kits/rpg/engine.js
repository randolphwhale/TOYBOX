import { matchesSchedule } from '../../systems/calendar.js';
import { rpgDefaults } from '../../game/PlaySettings.js';
// W3-08 RPG layer runtime: ctx.kits.rpg = createRpg(ctx, world) (installed by ./index.js once per World build when the level uses
// the RPG kit: any rpg_* part or a non-empty level.ext.rpg; a game turns it on for every level with game.systems.rpg).
//
// What it runs (cards_home_rpg 4.1-4.12):
//   * 6 stats + levels/XP (cap 50): +2 stat points and +1 skill point per level; level-up waits until the hero is grounded, then a
//     0.6 s slow-mo burst, full heal and a card listing what rose.
//   * HP: max HP = 20 + 6 Grit + 4 level (+gear). ctx.game.damage / heal are wrapped (1 old heart = 8 HP x the attacker's level
//     factor, minus half your defence; dodge, guard and revive rolls); the heart row mirrors HP so every legacy system still works.
//   * Outgoing hits: a ctx.hitHooks entry 'rpg' scales the hero's (and companions') hits by stat family (melee / ranged / spell /
//     move), crit, skill and affix effects, and pops damage numbers. Legacy one-shot stomps on a levelled EnemyBase foe become a
//     strong blunt hit, so a level 8 brute takes several stomps. Enemy HP scales with its level (ctx.events 'entitySpawned').
//   * Enemy levels: part prop $lvl, an rpg_level_zone, or the level's band (ext.rpg.enemyLevel: 'auto' follows the hero, or a
//     number); $rank 'elite' | 'boss' (bosses are detected). Kills give XP and roll loot ($loot table, else the franchise table).
//   * Bag (60 consumables + key items), gear instances with rarity/affixes, 5 wearable slots, equipping weapons through the existing
//     loadout (ctx.equipment.give), quick use, buffs (one meal at a time; brews stack).
//   * Quests (14 step types) with the log, tracking, rewards; dialogue conditions/effects through systems/npc.js; skill trees
//     (17 x 12); companions (follow, fight by role, skills, bond); the level map with fog, pins and fast travel.
//
// API for other streams (W3-12 combat and friends query modifiers here, never the save directly):
//   rpg.enabled, rpg.level, rpg.xp, rpg.hp, rpg.maxHp, rpg.stat(name) -> final stat, rpg.derived() -> {melee, ranged, spell, move,
//   crit, critDmg, defence, dodge, cooldown, ...}, rpg.outgoing(hit, target) -> {damage, crit} (pure: no side effects),
//   rpg.incoming(amount, sourceLevel) -> HP lost, rpg.enemyLevel(e) -> {lvl, rank} | null, rpg.giveXp(n, why), rpg.addItem(id, n),
//   rpg.count(id), rpg.takeItem(id, n), rpg.useItem(id), rpg.giveGear(inst), rpg.equip(uid), rpg.startQuest(id), rpg.questState(id),
//   rpg.openBook(tab), rpg.onChange(fn) -> off. Events: ctx.events 'rpg' {kind: 'xp'|'level'|'item'|'quest'|'equip'|'skill'|'party', ...}.
import * as THREE from 'three';
import { XP_KEY, PRACTICE, heroRules, companionRules, trainingDetails } from './data/advancement.js';
import { STAT_IDS, STATS, LEVEL_CAP, POINTS_PER_LEVEL, SKILL_POINTS_PER_LEVEL, HP_PER_HEART, xpToNext, enemyHealthScale, enemyDamageScale, killXp,
  DISPLAY_SCALE, derive, hitFamily, gearBlock, rollGear, SLOTS, wearableFor, RARITY, AFFIX } from './data/stats.js';
import { CONSUMABLE, KEY_ITEM, itemInfo, STACK } from './data/items.js';
import { rollLoot, lootTable } from './data/loot.js';
import { npcHub } from '../../systems/npc.js';
import { threads } from '../../game/Threads.js';
import { STEP, normalizeQuest, stepSentence, setItemNamer, stepIndex, questRows } from './data/quests.js';
import { SKILL_NODES, nodeById, CAPSTONE_LEVEL } from './data/skills.js';
import { ROLES, ARCHETYPE, bondRank } from './data/companions.js';
import { EnemyBase } from '../../parts/enemies_base.js';
import { getWeapon } from '../../systems/api.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const _v = new THREE.Vector3(), _w = new THREE.Vector3();
const INSTANT = new Set(['stomp', 'pound', 'dive', 'head']);
setItemNamer((id) => itemInfo(id)?.label || String(id || '').replace(/_/g, ' '));
export const itemLabel = (id) => itemInfo(id)?.label || String(id || '').replace(/_/g, ' ');

export function freshState(o = {}) {
  const cap = clamp(Math.round(+o.cap || LEVEL_CAP), 5, LEVEL_CAP);
  return { v: 1, lvl: clamp(Math.round(+o.startLevel || 1), 1, cap), xp: 0, pts: Math.max(0, Math.round(+o.startPoints || 0)), alloc: {}, skillPts: Math.max(0, Math.round(+o.startSkillPoints || 0)), skills: {},
    bag: {}, gear: [], equip: {}, weaponGear: {}, quests: {}, tracked: null, map: {}, party: [], waiting: [], pity: {}, seen: {}, shrines: {}, signposts: {}, hpFrac: 1, luckRoll: 0 };
}
// level.ext.rpg (maker settings) + game.systems.rpg (whole game) -> config
export function rpgConfig(level, game) {
  const x = level?.ext?.rpg || {}, g = rpgDefaults(game);
  const pick = (k, d) => (x[k] !== undefined ? x[k] : g[k] !== undefined ? g[k] : d);
  return {
    cap: clamp(Math.round(+pick('cap', LEVEL_CAP) || LEVEL_CAP), 5, LEVEL_CAP), damageNumbers: pick('damageNumbers', true) !== false, badges: pick('badges', true) !== false,
    beams: pick('beams', true) !== false, enemyLevel: pick('enemyLevel', 'auto'), spread: clamp(+pick('spread', 1) || 0, 0, 5), startLevel: +pick('startLevel', 1) || 1,
    startPoints: +pick('startPoints', 0) || 0, startSkillPoints: +pick('startSkillPoints', 0) || 0,
    fog: pick('fog', true) !== false, map: pick('map', true) !== false, minimap: !!pick('minimap', false),
    statNames: pick('statNames', null), xpRate: clamp(+pick('xpRate', 1) || 1, 0.1, 10), lootRate: clamp(Number.isFinite(+pick('lootRate', 1)) ? +pick('lootRate', 1) : 1, 0, 5),
  };
}
function allQuests(level, game) {
  const out = new Map(); const add = (src) => { if (!src) return; questRows(src).forEach((q, i) => { const n = normalizeQuest(q, i); if (n) out.set(n.id, n); }); };
  add(game?.story?.quests); add(level?.ext?.rpg?.quests); return out;
}

export function createRpg(ctx, world) {
  const level = ctx.level || {}; const game = ctx.gameInfo?.game || level.ext?.gamePreview || null;
  const cfg = rpgConfig(level, game);
  const tune=level.ext?.balance||{};
  cfg.xpRate*=tune.xp??1;cfg.lootRate*=tune.loot??1;
  const required=lv=>Math.max(1,Math.round(xpToNext(lv)*(tune.curve??1)));
  const ext = level.ext?.rpg || {};
  const save = ctx.save; const sd = save?.data || (ctx._rpgMem ||= {});
  if (!sd.rpg || sd.rpg.v !== 1) sd.rpg = freshState(cfg);
  const S = sd.rpg;
  const defaults = freshState(cfg);
  for (const k of Object.keys(defaults)) if (S[k] === undefined) S[k] = defaults[k];
  const levelKey = ctx.gameInfo?.levelId || level.ext?.gamePreview?.id || level.name || 'level';
  const rng = ctx.rng?.fork ? ctx.rng.fork('rpg') : Math.random;
  const R = { // runtime only
    buffs: [], hp: 0, maxHp: 0, dirty: true, stats: null, mods: null, fx: [], d: null, guardT: 0, reviveUsed: false, echoN: 0, rewind: [], rewindT: 0,
    enemies: new Map(), pending: new Set(), zones: [], drops: new Set(), companions: [], nums: [], feed: [], banners: [], toasts: [], lvQueue: [],
    lastHearts: -1, lastMaxHearts: -1, fightT: 0, burstT: 0, regenAcc: 0, sparkAcc: 0, slowT: 0, markers: new Map(), signposts: new Set(), chests: new Set(),
    lastHitBy: null, surviveFail: false, t: 0, version: 0, mapRev: 0,
  };
  const subs = new Set(); const offs = [];
  const emit = (kind, p = {}) => { R.version++; for (const f of [...subs]) { try { f(kind, p); } catch (e) { console.error('[rpg listener]', e); } } try { ctx.events?.emit('rpg', { kind, ...p }); } catch (e) {} };
  const snd = (n, o) => { try { ctx.audio?.play(n, o || {}); } catch (e) {} };
  const fxb = (k, pos, o) => { try { ctx.particles?.burst(k, pos, o); } catch (e) {} };
  const quests = allQuests(level, game);
  const statLabel = (s) => (cfg.statNames && cfg.statNames[s]) || STATS[s].label;

  // ------------------------------------------------------------------ stats and modifiers
  function heroId() { return ctx.heroes?.hero?.id || ctx.settings?.hero || 'pip'; }
  const baseRules = rpgDefaults(game);
  const profiles = new Map();
  function profile() {
    const id = heroId();
    if (!profiles.has(id)) profiles.set(id,heroRules(baseRules.advancement,ext.advancement,id));
    return profiles.get(id);
  }
  function equippedBlocks() {
    const out = [];
    for (const sl of SLOTS) { const uid = S.equip[sl.id]; const inst = uid && S.gear.find((g) => g.uid === uid); const b = inst && gearBlock(inst); if (b) out.push(b); }
    const eq = ctx.equipment; const act = eq?.active, back = eq?.back;
    for (const wid of [act, back]) { if (!wid) continue; const uid = S.weaponGear[wid]; const inst = uid && S.gear.find((g) => g.uid === uid); const b = gearBlock(inst || { base: 'gear:' + wid, rarity: 'plain' }); if (b) out.push(b); }
    return out;
  }
  function recompute() {
    const {stats} = profile(); R.heroId = heroId();
    const st = {}; for (const s of STAT_IDS) st[s] = stats[s].base + (+S.alloc[s] || 0);
    const mods = {}; const fx = [];
    const addS = (o) => { for (const [k, v] of Object.entries(o || {})) if (k in st) st[k] += +v || 0; };
    const addM = (o) => { for (const [k, v] of Object.entries(o || {})) mods[k] = (mods[k] || 0) + (+v || 0); };
    for (const b of equippedBlocks()) { addS(b.stats); addM(b.mods); for (const a of b.affixes) if (a.fx) fx.push({ ...a, src: 'affix' }); }
    for (const id of S.skills[heroId()] || []) { const n = nodeById(id); if (!n) continue; addS(n.effect.stats); addM(n.effect.mods); if (n.effect.fx) fx.push({ ...n.effect, src: n.id }); }
    for (const b of R.buffs) { addS(b.stats); addM(b.mods); }
    for (const c of R.companions) { if (c.dead || !c.entity || !ctx.player) continue; const near = c.entity.pos.distanceTo(ctx.player.pos) < 14; if (c.role === 'bard' && near) addM({ all: 0.1 }); if (c.role === 'scout') addM({ luck: 3 }); if (c.rally > 0) addM({ all: 0.3, def: 5 }); }
    for (const s of STAT_IDS) st[s] = Math.max(0, st[s]);
    const d = derive(st, S.lvl, mods);
    if (mods.hpPct) d.maxHp = Math.max(10, Math.round(d.maxHp * (1 + mods.hpPct)));
    const oldMax = R.maxHp; R.stats = st; R.mods = mods; R.fx = fx; R.d = d; R.maxHp = d.maxHp;
    // Carry the exact health fraction. Adding the full difference each time
    // gear or a hero increases max HP permits unlimited healing by swapping.
    if (!oldMax) R.hp = clamp((S.hpFrac > 0 ? S.hpFrac : 1)*d.maxHp, 0, d.maxHp);
    else if (d.maxHp !== oldMax) R.hp = clamp(R.hp/oldMax, 0, 1)*d.maxHp;
    R.dirty = false; syncHearts();
  }
  const D = () => { if (R.dirty || !R.d || R.heroId !== heroId()) recompute(); return R.d; };
  const hasFx = (name) => { D(); return R.fx.filter((f) => f.fx === name); };
  const dirty = () => { R.dirty = true; R.version++; };

  // ------------------------------------------------------------------ hearts <-> HP
  const G = () => ctx.game;
  function syncHearts() {
    const g = G(); if (!g || !R.maxHp) return;
    const mh = g.maxHearts || 3; const h = R.hp <= 0 ? 0 : clamp(Math.ceil((R.hp / R.maxHp) * mh - 1e-6), 1, mh);
    g.hearts = h; R.lastHearts = h; R.lastMaxHearts = mh; S.hpFrac = R.maxHp ? R.hp / R.maxHp : 1;
  }
  function wrapGame() {
    const g = G(); if (!g || g.__rpgWrapped === api) return;
    const origDamage = g.__rpgOrigDamage || g.damage, origHeal = g.__rpgOrigHeal || g.heal;
    g.__rpgOrigDamage = origDamage; g.__rpgOrigHeal = origHeal; g.__rpgWrapped = api;
    g.damage = function (n = 1,attacker) { if (!api.alive) return origDamage.call(g, n); takeHit(+n || 1,attacker); return g.hearts; };
    g.heal = function (n = 1) { if (!api.alive) return origHeal.call(g, n); healHp(Math.max(1, +n || 1) * (R.maxHp / Math.max(1, g.maxHearts || 3)), true); return g.hearts; };
  }
  function unwrapGame() { const g = G(); if (g && g.__rpgWrapped === api) { g.damage = g.__rpgOrigDamage; g.heal = g.__rpgOrigHeal; g.__rpgWrapped = null; } }
  // nearest levelled foe (the probable attacker) -> its level
  function attackerLevel() {
    const p = ctx.player; if (!p) return areaLevel(null);
    let best = null, bd = 16;
    for (const [e, info] of R.enemies) { if (e.dead || e.dying || e.alive === false) continue; const d = e.pos.distanceToSquared(p.pos); if (d < bd) { bd = d; best = info; } }
    return best?.lvl ?? areaLevel(p.pos);
  }
  function takeHit(n,attacker) {
    D(); const p = ctx.player;
    if (R.guardT <= 0 && hasFx('guard').length) { const ev = Math.min(...hasFx('guard').map((g) => g.every || 20)); R.guardT = ev; popNum(p, 'Blocked!', 'guard'); snd('clang', { pitch: 1.4 }); return; }
    if (R.d.dodge > 0 && rng() < R.d.dodge) { popNum(p, 'Dodge!', 'dodge'); snd('whoosh', { pitch: 1.5 }); return; }
    const lvl = R.enemies.get(attacker)?.lvl ?? attackerLevel();
    const raw = n * HP_PER_HEART * enemyDamageScale(lvl,tune);
    const dmg = Math.max(1, Math.round(raw - R.d.defence * 0.5));
    R.hp -= dmg; R.fightT = 6;
    popNum(p, '-' + dmg, 'hurt');
    if (R.d.thorns > 0) { const src = nearestEnemy(p?.pos, 3); if (src) { try { src.onHit?.({ kind: 'blunt', damage: (dmg / DISPLAY_SCALE) * R.d.thorns, from: p, rpgThorns: true, dir: _v.copy(src.pos).sub(p.pos).setY(0).normalize().clone() }, ctx); } catch (e) {} } }
    if (R.hp <= 0 && !R.reviveUsed && hasFx('revive').length) { R.reviveUsed = true; R.hp = 1; banner('Never give up!', 'Revived with 1 HP', 'gold'); snd('oneup'); }
    if (R.hp <= 0) R.hp = 0;
    syncHearts(); emit('hp');
  }
  function healHp(n, show = false) {
    D(); const before = R.hp; R.hp = clamp(R.hp + n, 0, R.maxHp); syncHearts();
    const got = Math.round(R.hp - before); if (show && got > 0) popNum(ctx.player, '+' + got, 'heal');
    if (got) emit('hp'); return got;
  }
  // someone set the hearts directly (respawn = full, 100 coins = +1 heart, a mutator): follow them
  function watchHearts() {
    const g = G(); if (!g || !R.maxHp) return;
    if (g.hearts !== R.lastHearts || (g.maxHearts || 3) !== R.lastMaxHearts) {
      const mh = g.maxHearts || 3;
      if (g.hearts >= mh) R.hp = R.maxHp;
      else if (g.hearts > R.lastHearts) R.hp = Math.max(R.hp, (g.hearts / mh) * R.maxHp);
      else if (g.hearts < R.lastHearts) R.hp = Math.min(R.hp, (g.hearts / mh) * R.maxHp);
      if (g.hearts <= 0) R.hp = 0;
      syncHearts(); emit('hp');
    }
  }

  // ------------------------------------------------------------------ enemies
  const isFoe = (e) => !!e && e.isEnemy && !e.isPal && !e.isNPC && !e.friendly && !e.isProjectile && e !== ctx.player && !e.isCompanion;
  function areaLevel(pos) {
    if (pos) for (const z of R.zones) if (z.contains(pos)) return z.lvlAt(rng);
    const el = cfg.enemyLevel;
    if (el === 'auto' || el == null || el === '') return Math.max(1, S.lvl);
    return clamp(Math.round(+el) || 1, 1, LEVEL_CAP);
  }
  function rankOf(e) {
    const r = e.part?.props?.$rank; if (r === 'boss' || r === 'elite' || r === 'normal') return r;
    if (e.isBoss || e.def?.boss || /boss/.test(e.part?.type || '')) return 'boss';
    for (const z of R.zones) if (z.elite && z.contains(e.pos)) return 'elite';
    return 'normal';
  }
  function levelEnemy(e) {
    if (R.enemies.has(e) || !isFoe(e) || e.dead) return;
    const P = e.part?.props || {};
    let lvl = Number.isFinite(+P.$lvl) && +P.$lvl > 0 ? Math.round(+P.$lvl) : null;
    if (lvl == null) { lvl = areaLevel(e.pos); if ((cfg.enemyLevel === 'auto' || cfg.enemyLevel == null) && !R.zones.some((z) => z.contains(e.pos)) && cfg.spread) lvl += Math.round((rng() * 2 - 1) * cfg.spread); }
    lvl = clamp(lvl, 1, LEVEL_CAP);
    const rank = rankOf(e);
    const hp0 = Number.isFinite(e.hp) ? e.hp : 1;
    const mul = enemyHealthScale(lvl,rank,tune);
    if (Number.isFinite(hp0) && hp0 > 0) { e.hp = Math.max(1, Math.round(hp0 * mul)); if ('maxHp' in e || e.isBoss) e.maxHp = e.hp; if (e._w3maxHp != null) e._w3maxHp = e.hp; if (e._bbMax != null) e._bbMax = e.hp; }
    const info = { lvl, rank, maxHp: e.hp, hp0, loot: P.$loot || null };
    e.rpg = info; R.enemies.set(e, info);
  }
  function nearestEnemy(pos, r) { if (!pos) return null; let best = null, bd = r * r; for (const [e] of R.enemies) { if (e.dead || e.dying) continue; const d = e.pos.distanceToSquared(pos); if (d < bd) { bd = d; best = e; } } return best; }
  function foesNear(pos, r) { const out = []; if (!pos) return out; for (const [e] of R.enemies) { if (e.dead || e.dying || e.inactive) continue; if (e.pos.distanceToSquared(pos) < r * r) out.push(e); } return out; }

  // ------------------------------------------------------------------ outgoing hits (ctx.hitHooks 'rpg')
  const isHeroHit = (hit) => { const f = hit?.from, o = hit?.owner; const P = ctx.player; return !!P && (f === P || o === P || f === 'player' || o === 'player' || f?.isPlayer || f?.fromPlayer || hit?.fromPlayer); };
  function outgoing(hit, target, roll = true) {
    const d = D(); const fam = hitFamily(hit); const comp = !!hit?.rpgComp;
    let mul = comp ? 1 + (R.mods.comp || 0) + (R.mods.all || 0) * 0.5 : d[fam] || 1;
    let crit = false;
    if (!comp && !hit.rpgNoCrit && roll && rng() < d.crit) { crit = true; mul *= d.critDmg; }
    const info = target?.rpg;
    if (info && Number.isFinite(target.hp)) {
      const frac = target.hp / Math.max(1e-6, info.maxHp || target.hp);
      for (const f of hasFx('execute')) if (frac < 0.3) mul *= 1 + f.pct;
      for (const f of hasFx('firstStrike')) if (frac >= 0.999) mul *= 1 + f.pct;
    }
    if (roll && hasFx('gamble').length) mul *= 0.5 + rng() * 1.2;
    const base = Number.isFinite(hit.damage) ? hit.damage : 1;
    return { damage: base * mul, crit, family: fam };
  }
  const hook = {
    name: 'rpg',
    pre(e, hit) {
      if (!api.alive || !hit || hit.rpgDone || hit.rpgScaled) return undefined; // rpgScaled: a caller already used rpg.outgoing()
      const heroHit = isHeroHit(hit), comp = !!hit.rpgComp;
      if (!heroHit && !comp) return undefined;
      if (!isFoe(e)) return undefined;
      levelEnemy(e);
      let h = { ...hit, rpgDone: true };
      // a legacy one-shot stomp on a levelled foe: a strong blunt hit instead (only for foes using EnemyBase's own onHit)
      if (INSTANT.has(hit.kind) && e.rpg && proto(e) && Number.isFinite(e.hp)) {
        h.kind = 'blunt'; h.damage = hit.kind === 'pound' ? 3 : 2; h.knock = 0; h.rpgStomp = true; h.pierceInvuln = true;
      }
      if (INSTANT.has(hit.kind) && !h.rpgStomp) { e._rpgLastFam = 'move'; return { hit: h, data: { fam: 'move', instant: true, kind: hit.kind } }; }
      const o = outgoing(h.rpgStomp ? { ...h, kind: hit.kind } : h, e);
      h.damage = o.damage;
      // elements from skill nodes / affixes
      if (!h.element) {
        for (const f of R.fx) {
          if (f.fx !== 'element') continue; const fam = f.family || 'all';
          if ((fam === 'all' || fam === o.family) && rng() < (f.chance ?? 1)) { h.element = f.el || f.element; break; }
        }
      }
      for (const f of R.fx) if (f.fx === 'knock' && h.knock) h.knock *= f.mul || 1.5;
      e._rpgLastFam = o.family;
      return { hit: h, data: { fam: o.family, crit: o.crit, dmg: o.damage, hp0: e.hp, comp, kind: hit.kind, inv: (e.invuln > 0 && !h.pierceInvuln) } };
    },
    post(e, hit, data, res) {
      if (!data || !api.alive) return;
      const p = e.pos; const dealt = data.instant ? (e.dead ? (e.rpg?.maxHp || 1) : 0) : Math.max(0, (data.hp0 ?? 0) - (Number.isFinite(e.hp) ? Math.max(0, e.hp) : 0));
      // nothing landed: only a real immunity says 'Resist' (a hit inside the foe's brief i-frames stays silent)
      if (!dealt && res !== true && !data.instant) { if (res === false && !data.inv && !e.dead && !e.dying) popNum(e, 'Resist', 'resist'); return; }
      R.fightT = 6;
      const shown = Math.max(1, Math.round((dealt || hit.damage || 1) * DISPLAY_SCALE));
      if (!data.instant || e.rpg) popNum(e, String(shown), data.comp ? 'comp' : data.crit ? 'crit' : 'hit');
      if (R.d?.lifesteal > 0 && !data.comp) healHp(shown * R.d.lifesteal * 0.5);
      if (!data.comp && (data.kind === 'stomp' || data.kind === 'pound')) for (const f of hasFx('stompWave')) shockwave(p, f.r, f.dmg, f.el, e);
      if (!data.comp && !hit.rpgEcho && hasFx('echo').length && ++R.echoN % 5 === 0 && !e.dead) {
        const again = { ...hit, rpgDone: true, rpgEcho: true, damage: hit.damage };
        setTimeout0(() => { if (!e.dead && !e.dying) { try { e.onHit?.(again, ctx); } catch (er) {} } });
      }
    },
  };
  let _protoFn = null;
  function proto(e) { try { _protoFn ||= EnemyBase.prototype.onHit; let o = Object.getPrototypeOf(e); while (o && !Object.prototype.hasOwnProperty.call(o, 'onHit')) o = Object.getPrototypeOf(o); return !!o && o.onHit === _protoFn; } catch (er) { return false; } }
  const later = [];
  const setTimeout0 = (fn) => later.push({ t: 0.12, fn });
  function shockwave(pos, r, dmg, el, except) {
    fxb('ring', _w.copy(pos).setY(pos.y + 0.2), { color: el === 'ice' ? 0x9fe6ff : el === 'fire' ? 0xff7a2a : el === 'water' ? 0x4fc3ff : el === 'shock' ? 0xfff04a : 0xffe9a0, size: r / 3 });
    for (const f of foesNear(pos, r)) { if (f === except) continue; try { f.onHit?.({ kind: 'blunt', damage: dmg, element: el, from: ctx.player, rpgDone: true, dir: _v.copy(f.pos).sub(pos).setY(0).normalize().clone(), knock: 4 }, ctx); } catch (e) {} popNum(f, String(dmg * DISPLAY_SCALE), 'hit'); }
  }

  // ------------------------------------------------------------------ XP and levels
  function xpRate(why) {
    return D().xp * cfg.xpRate * (profile().rates[XP_KEY[why]] ?? 1);
  }
  function xpAmount(n,why) {
    const gain = Math.round(n*xpRate(why));
    return Number.isSafeInteger(gain) && gain>0 ? gain : 0;
  }
  function questXp(n) { return S.lvl>=cfg.cap ? 0 : xpAmount(n,'quest'); }
  function giveXp(n, why = '') {
    n=xpAmount(n,why);
    if(!n)return 0;
    for (const c of R.companions) {
      const training=practice(c);
      if(S.lvl<cfg.cap || training.active) awardCompanion(c,n * training.share);
    }
    if (S.lvl >= cfg.cap) return 0;
    S.xp += n; feed('+' + n + ' XP', '#8fd8ff', why);
    while (S.lvl < cfg.cap && S.xp >= required(S.lvl)) { S.xp -= required(S.lvl); S.lvl++; S.pts += tune.points??POINTS_PER_LEVEL; S.skillPts += tune.skills??SKILL_POINTS_PER_LEVEL; R.lvQueue.push(S.lvl); }
    if (S.lvl >= cfg.cap) S.xp = 0;
    dirty(); emit('xp', { n, why }); return n;
  }
  function levelUpMoment(lv) {
    recompute(); R.hp = R.maxHp; syncHearts();
    const p = ctx.player;
    if (p) { fxb('ring', _v.copy(p.pos).setY(p.pos.y + 0.1), { color: 0xffd23f, size: 2.2 }); fxb('confetti', _v.copy(p.pos).setY(p.pos.y + 1.4), { count: 36 }); fxb('sparkle', _v.copy(p.pos).setY(p.pos.y + 1), { count: 24 }); }
    snd('oneup'); snd('cheer', { volume: 0.6 });
    R.slowT = 0.6;
    banner('Level ' + lv + '!', `Max HP ${R.maxHp} · +${tune.points??POINTS_PER_LEVEL} stat points · +${tune.skills??SKILL_POINTS_PER_LEVEL} skill point${(tune.skills??SKILL_POINTS_PER_LEVEL) === 1 ? '' : 's'}${lv === CAPSTONE_LEVEL ? ' · capstones unlocked' : ''}`, 'level');
    emit('level', { lvl: lv });
    try { ctx.rules?.fire?.('levelReached', { value: lv, n: lv, group: String(lv), groups: Array.from({ length: lv }, (_, i) => String(i + 1)) }); } catch (e) {}
  }
  function attribute(stat) {
    if (!STAT_IDS.includes(stat)) return null;
    const {base,cost,limit}=profile().stats[stat];
    const bought=Number.isSafeInteger(S.alloc[stat]) && S.alloc[stat]>0 ? S.alloc[stat] : 0;
    // Old saves bought every point for one. Refunding today's price instead
    // would either cost a transfer its points or mint extra points on return.
    const paid=S.allocPaid?.[stat];
    const spent=Number.isSafeInteger(paid) && paid>=bought && paid<=6*bought ? paid : bought;
    const reason=limit!=null && bought>=limit ? 'No further purchases here' : S.pts<cost ? 'Costs '+cost+' stat point'+(cost===1?'':'s') : '';
    return {base,cost,limit,bought,spent,reason};
  }
  function allocate(stat,n=1) {
    const row=attribute(stat);
    if (!row || !Number.isSafeInteger(n) || n<=0 || n*row.cost>S.pts || (row.limit!=null && row.bought+n>row.limit)) return false;
    if(!S.allocPaid || typeof S.allocPaid!=='object' || Array.isArray(S.allocPaid)) S.allocPaid={};
    S.allocPaid[stat]=row.spent+n*row.cost;
    S.pts-=n*row.cost; S.alloc[stat]=row.bought+n;
    dirty(); recompute(); emit('stats',{stat}); snd('ui',{pitch:1.3}); return true;
  }
  function resetStats() {
    let back=0;
    for(const s of STAT_IDS){ back+=attribute(s).spent; S.alloc[s]=0; }
    delete S.allocPaid; S.pts+=back; dirty(); recompute(); emit('stats'); return back;
  }

  // ------------------------------------------------------------------ skill trees
  function canLearn(id) {
    const n = nodeById(id); if (!n) return 'Unknown skill';
    const have = S.skills[n.hero] || [];
    if (have.includes(id)) return 'Learned';
    if (n.needs && !have.includes(n.needs)) return 'Learn the skill below first';
    if (S.lvl < n.minLevel) return `Needs level ${n.minLevel}`;
    if (S.skillPts < n.cost) return `Needs ${n.cost} skill point${n.cost > 1 ? 's' : ''}`;
    return '';
  }
  function learn(id) { const why = canLearn(id); if (why) return why; const n = nodeById(id); (S.skills[n.hero] ||= []).push(id); S.skillPts -= n.cost; dirty(); recompute(); emit('skill', { id }); snd('unlock'); return ''; }
  function respec(hero = heroId()) { let back = 0; for (const id of S.skills[hero] || []) back += nodeById(id)?.cost || 0; S.skills[hero] = []; S.skillPts += back; dirty(); recompute(); emit('skill'); return back; }

  // ------------------------------------------------------------------ bag, gear, buffs
  function count(id) { return +S.bag[id] || 0; }
  function addItem(id, n = 1, quiet = false) {
    const info = itemInfo(id); if (!info || !(n > 0)) return 0;
    const cap = STACK[info.group] || 20; const before = count(id); S.bag[id] = Math.min(cap, before + n); const got = S.bag[id] - before;
    if (!quiet) feed(`${info.label}${n > 1 ? ' x' + n : ''}`, '#fff', 'item');
    S.seen[id] = 1; emit('item', { id, n: got }); questBagChanged(); return got;
  }
  function takeItem(id, n = 1) { if (count(id) < n) return false; S.bag[id] = count(id) - n; if (!S.bag[id]) delete S.bag[id]; emit('item', { id, n: -n }); questBagChanged(); return true; }
  function giveGear(inst, quiet = false) {
    if (!inst || !gearBlock(inst)) return null; S.gear.push(inst);
    const b = gearBlock(inst); if (!quiet) feed(b.label, b.color, 'gear');
    emit('gear', { uid: inst.uid }); return inst;
  }
  function equip(uid) {
    const inst = S.gear.find((g) => g.uid === uid); const b = inst && gearBlock(inst); if (!b) return 'Unknown item';
    if (b.slot === 'hand' || b.slot === 'back') {
      const wid = inst.base.slice(5);
      if (!ctx.equipment?.has?.(wid)) { const ok = ctx.equipment?.give?.(wid); if (!ok) return 'Your hands are full (4 items): drop one first'; }
      else ctx.equipment?.select?.(ctx.equipment.list.indexOf(wid));
      S.weaponGear[wid] = uid;
    } else {
      let slot = b.slot === 'charm' ? (!S.equip.charm1 ? 'charm1' : !S.equip.charm2 ? 'charm2' : 'charm1') : b.slot;
      S.equip[slot] = uid;
    }
    dirty(); recompute(); emit('equip', { uid }); snd('equip'); return '';
  }
  function unequip(slot) { if (!S.equip[slot]) return; S.equip[slot] = null; dirty(); recompute(); emit('equip', { slot }); }
  function isEquipped(uid) { return Object.values(S.equip).includes(uid) || Object.values(S.weaponGear).includes(uid) && Object.entries(S.weaponGear).some(([w, u]) => u === uid && (ctx.equipment?.has?.(w))); }
  function salvage(uid) { const i = S.gear.findIndex((g) => g.uid === uid); if (i < 0 || isEquipped(uid)) return 0; const inst = S.gear[i]; S.gear.splice(i, 1); const v = 4 * ((RARITY[inst.rarity]?.rank || 0) + 1) + Math.round((inst.lvl || 1) / 2); try { G()?.addSparks?.(v, 'salvage'); } catch (e) {} emit('gear'); return v; }
  function addBuff(b) {
    if (b.meal) R.buffs = R.buffs.filter((x) => !x.meal);
    else R.buffs = R.buffs.filter((x) => x.id !== b.id);
    R.buffs.push({ ...b, left: b.t }); dirty();
  }
  function useItem(id) {
    const info = CONSUMABLE[id] || (itemInfo(id)?.use ? itemInfo(id) : null); if (!info) return 'You can\'t use that'; // + franchise bag items with a use (defineBagItem)
    if (count(id) <= 0) return 'You have none left';
    const u = info.use || {}; const p = ctx.player; if (!p || p.dead) return 'Not now';
    D();
    if (u.companion && !R.companions.length && !u.heal) return 'Recruit a companion first';
    if (u.companion==='skill' && !R.companions.some(c=>c.cd>0)) return 'All companion skills are ready';
    if (u.companion && u.heal && R.hp>=R.maxHp && !R.companions.some(c=>c.dead || c.cd>0 && u.refresh))
      return 'You are at full HP and no companion needs rest';
    if ((u.heal != null && !u.meal && !u.buff && !u.companion && !u.cure && !u.mana && R.hp >= R.maxHp && !u.cooldowns && !u.checkpoint)) return 'You are already at full HP';
    if (u.heal === 'full') healHp(R.maxHp, true); else if (u.heal) healHp(+u.heal, true);
    if (u.mana) { const Sp = ctx.spells; if (Sp?.addMana) Sp.addMana(u.mana); else if (Sp) Sp.mana = Math.min(Sp.maxMana || 100, (Sp.mana || 0) + u.mana); }
    if (u.cure) { try { const st = ctx.elements?.status?.(p); if (st) { st.burn = 0; st.wet = 0; st.stun = 0; } ctx.elements?.extinguish?.(p); } catch (e) {} R.buffs = R.buffs.filter((b) => !b.debuff); }
    if (u.air) { try { p.refillAir?.(); } catch (e) {} }
    if (u.meal && u.t) addBuff({ id: 'meal', meal: true, label: info.label, t: u.t, stats: u.randomStat ? { [STAT_IDS[Math.floor(rng() * 6)]]: u.randomStat } : u.stats || {}, mods: u.mods || {} });
    if (u.buff) addBuff({ ...u.buff, label: info.label });
    if (u.powerup) { try { p.givePowerup?.(u.powerup); } catch (e) {} }
    if (u.cooldowns) { for (const dd of ctx.spells?.deck || []) dd.cd = 0; }
    if (u.luckroll) S.luckRoll = (S.luckRoll || 0) + u.luckroll;
    if (u.reveal) { if (u.reveal === 'chests') { for (const c of R.chests) if (!c.opened) c.pinned = true; R.mapRev++; } else revealAround(p.pos, +u.reveal); }
    if (u.checkpoint) { try { G()?.setCheckpoint?.(p.pos.clone(), p.yaw); ctx.save?.commit?.(); } catch (e) {} }
    if (u.warp === 'home') { const cp = G()?.respawnPoint?.() || G()?.checkpoint || world?.spawnPoint; const pos = cp?.pos || world?.spawnPoint?.pos; if (pos) { fxb('poof', p.pos.clone(), { count: 14 }); p.pos.copy(pos); p.vel?.set?.(0, 0, 0); fxb('sparkle', p.pos.clone().setY(p.pos.y + 1), { count: 20 }); } }
    if (u.warp === 'rewind') { const r = R.rewind[0]; if (r) { fxb('poof', p.pos.clone(), { count: 12 }); p.pos.copy(r.pos); p.vel?.set?.(0, 0, 0); R.hp = Math.max(R.hp, r.hp); syncHearts(); fxb('sparkle', p.pos.clone().setY(p.pos.y + 1), { count: 18, color: 0xffe8a0 }); } }
    if (u.throw) throwItem(u.throw);
    if (u.companion) companionItem(u);
    if (u.xp && !u.companion) giveXp(u.xp, 'item');
    const keep = R.fx.some((f) => f.fx === 'thrifty') && rng() < 0.2;
    if (!keep) takeItem(id, 1); else feed('Thrifty! Not used up', '#ffd23f');
    snd(info.group === 'throw' ? 'whoosh' : 'pickup', { pitch: 1.2 }); emit('use', { id });
    return '';
  }
  function throwItem(t) {
    const p = ctx.player; const fwd = _v.set(Math.sin(p.yaw), 0, Math.cos(p.yaw));
    const at = p.pos.clone().addScaledVector(fwd, 3.2); at.y += 0.4;
    const tgt = nearestEnemy(at, 6); if (tgt) at.copy(tgt.pos).setY(tgt.pos.y + 0.4);
    fxb(t.fx || 'poof', at, { count: 22, size: t.r / 2 }); fxb('ring', at.clone().setY(at.y - 0.3), { size: t.r / 2.5 }); snd(t.kind === 'explosion' ? 'explosion' : 'pop', { pos: at });
    for (const f of foesNear(at, t.r)) {
      if (t.dmg > 0) { try { f.onHit?.({ kind: t.kind === 'explosion' ? 'blunt' : t.kind, element: t.element, damage: t.dmg, from: p, rpgNoCrit: true, knock: t.knock || 6, dir: _w.copy(f.pos).sub(at).setY(0).normalize().clone() }, ctx); } catch (e) {} }
      if (t.stun && !f.dead) { f.knockT = Math.max(f.knockT || 0, t.stun); popNum(f, 'Stunned', 'resist'); }
      if (t.loot && !f.dead && f.rpg && !f._rpgShook) { f._rpgShook = true; spawnDrops(f.pos, [{ kind: 'sparks', n: 3 + Math.floor(rng() * 4) }]); }
    }
  }

  // ------------------------------------------------------------------ loot and drops
  function luck() { return D().luck; }
  function roll(table, o = {}) {
    const opts = { rng, luck: luck(), level: o.level || S.lvl, ext, pityState: S.pity, rarityBonus: S.luckRoll || 0 };
    let drops = rollLoot(table, opts);
    if (opts.usedBonus) S.luckRoll = Math.max(0, (S.luckRoll || 0) - opts.usedBonus);
    if (o.extraRoll && hasFx('lootRoll').length) drops = drops.concat(rollLoot(table, { ...opts, rarityBonus: 0 }));
    return drops;
  }
  // drops burst out of `pos` as rpg_drop pickups that fly to the hero; without a spawnable part they go straight to the bag
  function spawnDrops(pos, drops) {
    let i = 0;
    for (const d of drops) {
      const a = (i++ / Math.max(1, drops.length)) * Math.PI * 2 + rng() * 0.6;
      const vel = new THREE.Vector3(Math.cos(a) * 2.6, 6.5 + rng() * 2, Math.sin(a) * 2.6);
      let e = null; try { e = ctx.spawn?.('rpg_drop', { pos: [pos.x, pos.y + 0.6, pos.z], props: { drop: d }, vel }); } catch (er) { e = null; }
      if (!e) pickup(d);
    }
  }
  function pickup(d) {
    if (!d) return;
    if (d.kind === 'sparks') { const n = Math.round(d.n * D().sparks); try { G()?.addSparks?.(n, 'loot'); } catch (e) {} feed(`+${n} Sparks`, '#ffd23f'); snd('coin', { pitch: 1.2 }); }
    else if (d.kind === 'xp') giveXp(d.n, 'loot');
    else if (d.kind === 'item') { if (!addItem(d.id, d.n)) { try { G()?.addSparks?.((itemInfo(d.id)?.value || 2) * d.n, 'full bag'); } catch (e) {} } snd('pickup'); }
    else if (d.kind === 'gear') { giveGear(d.gear); const r = RARITY[d.gear.rarity]; snd(r?.rank >= 2 ? 'unlock' : 'pickup', { pitch: 1 + (r?.rank || 0) * 0.1 }); if (r?.rank >= 3) banner(gearBlock(d.gear).label, `${r.label} ${gearBlock(d.gear).slot}`, 'loot'); }
  }
  function onEnemyDied(p) {
    const e = p?.entity; const info = e && R.enemies.get(e); if (!info) return; e._rpgDefeatCounted = true;
    const xp = killXp(info.lvl, info.rank, S.lvl); giveXp(xp, 'defeat');
    const fr = e.def?.franchise || e.part?.franchise || 'meadow';
    const table = info.loot || (info.rank === 'boss' ? 'boss' : info.rank === 'elite' ? fr + '_elite' : fr + '_common');
    if (rng() < cfg.lootRate) { const drops = roll(lootTable(table, ext) ? table : 'meadow_common', { level: info.lvl, extraRoll: info.rank !== 'normal' }); if (drops.length) spawnDrops(e.pos, drops); }
    for (const f of hasFx('killHeal')) healHp(f.n, true);
    for (const f of hasFx('manaOnKill')) { const Sp = ctx.spells; if (Sp?.addMana) Sp.addMana(f.n); }
    for (const c of R.companions) { if (c.entity && c.entity.pos.distanceTo(e.pos) < 18) c.rec.bond = c.bond = (c.bond || 0) + 1; }
    questEvent('defeat', { e, fam: e._rpgLastFam || 'melee' });
    R.enemies.delete(e);
  }

  // ------------------------------------------------------------------ quests
  const qs = (id) => Object.hasOwn(S.quests, id) ? S.quests[id] : null;
  const deferred = new Map(), checking = new Set();
  // New saves remember step IDs as well as their old numeric positions. A
  // removed step falls back to the closest remaining step without paying it.
  for (const [id, def] of quests) {
    const q = qs(id);
    if (q?.st !== 'active' || !def.steps.length) continue;
    const anchored = def.steps.findIndex(s => s.id === q.step);
    if (anchored >= 0) q.i = anchored;
    else {
      if (!q.step && def.legacyMystery && q.i >= 3) q.i = q.i >= 6 ? q.i - 3 : q.choice === 1 ? 4 : 3;
      if (q.step || !(q.i >= 0 && q.i < def.steps.length)) {
        q.i = clamp(q.i | 0, 0, def.steps.length - 1);
        q.n = q.t = 0;
      }
      q.step = def.steps[q.i].id;
    }
    if (!Array.isArray(q.completed)) q.completed = def.steps.slice(0, q.i).map(s => s.id);
  }
  function questState(id) { const q = qs(id); return !q ? (quests.has(id) ? 'none' : 'unknown') : q.st; }
  function curStep(id) { const q = qs(id), def = quests.get(id); if (!q || q.st !== 'active' || !def) return null; return def.steps[q.i] || null; }
  const available = expr => !expr || matchesSchedule(expr, ctx.clock, ctx.weather?.kind, ctx.save);
  const scheduled = [...quests].filter(([,d])=>d.autoStart && d.available);
  function canStartQuest(id) {
    const def = quests.get(id), q = qs(id);
    return !!(def?.steps.length && (!q || q.st === 'done' && def.repeat) &&
      available(def.available) && (!def.requires || questState(def.requires) === 'done'));
  }
  function startQuest(id, quiet = false) {
    if (!canStartQuest(id)) return false;
    const def = quests.get(id);
    S.quests[id] = { st: 'active', i: 0, step: def.steps[0].id, completed: [], n: 0, t: 0, at: ctx.time || 0 };
    if (!S.tracked || questState(S.tracked) !== 'active') S.tracked = id;
    if (!quiet) { banner('New quest', def.name, 'quest'); snd('unlock', { pitch: 0.9 }); }
    emit('quest', { id, started: true });
    stepEvent(id);
    enterStep(id);
    return true;
  }
  function stepEvent(id) {
    const q = qs(id);
    ctx.rules?.fire?.('questStep', { value: id, n: q.i, step: q.step, groups: [id, quests.get(id)?.name].filter(Boolean) });
  }
  function enterStep(id) {
    const q = qs(id), s = curStep(id); if (!q || !s) return;
    q.n = 0; q.t = 0;
    if (s.type === 'collect' && !['coin', 'star', 'key'].includes(s.item)) q.n = Math.min(+s.n || 1, count(s.item));
    // A cyclic link through an already satisfied condition must not recurse.
    if (checking.has(id)) return;
    checking.add(id);
    try { checkStep(id); } finally { checking.delete(id); }
  }
  function targetStep(id, target) {
    const s = curStep(id);
    return s ? stepIndex(quests.get(id).steps, target || s.goto, qs(id).i) : -1;
  }
  function canAdvance(id, target) { return targetStep(id, target) >= 0; }
  function advance(id, gotoId) {
    const next = targetStep(id, gotoId);
    if (next < 0) return false;
    const q = qs(id), def = quests.get(id), s = def.steps[q.i];
    if (s.type === 'escort') {
      const npc = findNpc(s.who || def.giver);
      if (npc?.rpgEscort?.quest === id) npc.rpgEscort = null;
    }
    deferred.delete(id);
    if (!q.completed.includes(s.id)) q.completed.push(s.id);
    q.i = next;
    q.step = def.steps[next]?.id || null;
    feed('✔ ' + (s.type === 'choice' ? q.answers?.[s.id] || 'Decision complete' : stepSentence(s, true)), '#7dff9a', 'quest');
    stepEvent(id);
    snd('checkpoint', { pitch: 1.2 });
    if (q.i >= def.steps.length) finishQuest(id);
    else { enterStep(id); emit('quest', { id, step: q.i }); }
    return true;
  }
  function finishQuest(id) {
    const q = qs(id), def = quests.get(id); if (q?.st !== 'active' || !def) return;
    q.st = 'done'; q.doneAt = ctx.time || 0;
    const r = def.rewards; const lines = [];
    if (r.sparks) { try { G()?.addSparks?.(r.sparks, 'quest'); } catch (e) {} lines.push(`+${r.sparks} Sparks`); }
    for (const it of r.items || []) { addItem(it.id, it.n || 1, true); lines.push(`${itemLabel(it.id)}${(it.n || 1) > 1 ? ' x' + it.n : ''}`); }
    if (r.table) { const drops = roll(r.table); for (const d of drops) pickup(d); lines.push('a reward chest'); }
    if (r.gear) { const inst = giveGear(rollGear(rng, r.gear.includes(':') || r.gear.startsWith('hat_') || r.gear.startsWith('boots_') || r.gear.startsWith('charm_') ? r.gear : 'gear:' + r.gear, { luck: luck(), lvl: S.lvl, rarity: 'rare' }), true); if (inst) lines.push(gearBlock(inst).label); }
    if (r.skill) { S.skillPts += r.skill; lines.push(`+${r.skill} skill point${r.skill > 1 ? 's' : ''}`); }
    if (r.stat) { S.pts += r.stat; lines.push(`+${r.stat} stat point${r.stat > 1 ? 's' : ''}`); }
    if (r.flag) { try { if (ctx.rules?.flags?.set) ctx.rules.flags.set(r.flag, true); else ctx.save?.setFlag?.(r.flag, true); } catch (e) {} }
    if (r.channel) { try { ctx.signals?.set?.(r.channel, true); } catch (e) {} }
    if (r.xp) { q.paidXp=giveXp(r.xp,'quest'); if(q.paidXp)lines.unshift(`+${q.paidXp} XP`); }
    banner('Quest complete!', def.name + (lines.length ? ' · ' + lines.join(' · ') : ''), 'done');
    snd('win', { volume: 0.6 }); fxb('confetti', ctx.player?.pos?.clone?.().setY((ctx.player?.pos?.y || 0) + 1.6), { count: 30 });
    if (S.tracked === id) S.tracked = [...quests.keys()].find((k) => questState(k) === 'active') || null;
    emit('quest', { id, done: true });
    try { ctx.rules?.fire?.('questDone', { value: id, groups: [id, quests.get(id)?.name].filter(Boolean) }); } catch (e) {}
    for (const [k, d] of quests) if (d.autoStart && d.requires === id && questState(k) === 'none') startQuest(k);
    dirty();
  }
  const norm = (s) => String(s || '').trim().toLowerCase().replace(/\s+/g, '_');
  function npcMatches(npc, who) {
    if (!npc || !who) return false; const w = norm(who);
    return norm(npc.displayName) === w || norm(npc.tag) === w || (npc.tags || []).some((t) => norm(t) === w);
  }
  function findNpc(who) { for (const e of ctx._npcHub?.npcs || []) if (e.alive !== false && npcMatches(e, who)) return e; return null; }
  function findPlace(where) {
    if (!where) return null; const w = norm(where);
    const mk = R.markers.get(w); if (mk && mk.alive !== false) return mk;
    for (const e of ctx.entities || []) {
      if (e.alive === false || e === ctx.player) continue; const P = e.part?.props || {};
      if (norm(P.name) === w || norm(P.label) === w || norm(e.displayName) === w || norm(P.tag) === w || [].concat(P.$group || []).some((g) => norm(g) === w) || (P.$tags || []).some((t) => norm(t) === w)) return e;
    }
    return null;
  }
  function stepTarget(s) { // something to point the arrow / map pin at
    if (!s) return null;
    if (s.type === 'talk' || s.type === 'bring') return findNpc(s.who || '') || null;
    if (s.type === 'goto' || s.type === 'visit' || s.type === 'useAt') return findPlace(s.where);
    if (s.type === 'escort') { const n = findNpc(s.who); if (n && !n.rpgEscort) return n; return findPlace(s.where) || findNpc(s.where); }
    if (s.type === 'defeat') { let best = null, bd = Infinity; const p = ctx.player?.pos; if (!p) return null; for (const [e] of R.enemies) { if (e.dead || !enemyMatch(e, s.enemy)) continue; const d = e.pos.distanceToSquared(p); if (d < bd) { bd = d; best = e; } } return best; }
    return null;
  }
  function enemyMatch(e, f) {
    if (!f) return true; const w = norm(f); const P = e.part?.props || {};
    return norm(e.part?.type) === w || norm(e.part?.type).includes(w) || [].concat(P.$group || []).some((g) => norm(g) === w) || (P.$tags || []).some((t) => norm(t) === w) || (e.def?.tags || []).some((t) => norm(t) === w) || (w === 'boss' && e.rpg?.rank === 'boss') || (w === 'elite' && e.rpg?.rank === 'elite');
  }
  function bump(id, k = 1) { const q = qs(id), s = curStep(id); if (!q || !s) return; q.n = Math.min(+s.n || 1, q.n + k); emit('quest', { id, progress: q.n }); if (q.n >= (+s.n || 1)) advance(id); }
  function eachActive(fn) { for (const id of Object.keys(S.quests)) { const s = curStep(id); if (s) fn(id, s, qs(id)); } }
  function questEvent(kind, p = {}) {
    eachActive((id, s, q) => {
      switch (kind) {
        case 'defeat': if (s.type === 'defeat' && enemyMatch(p.e, s.enemy) && (!s.with || s.with === p.fam)) bump(id); break;
        case 'collect': if (s.type === 'collect' && s.item === p.tag) bump(id, p.n || 1); break;
        case 'talk': if (s.type === 'talk' && npcMatches(p.npc, s.who || quests.get(id).giver)) advance(id);
          else if (s.type === 'bring' && npcMatches(p.npc, s.who || quests.get(id).giver)) { const n = +s.n || 1; if (count(s.item) >= n) { if (s.keep !== false) takeItem(s.item, n); p.npc?.emote?.('heart', 2); advance(id); } else p.npc?.say?.(`Still waiting on ${n - count(s.item)} ${itemLabel(s.item)}...`, 3); }
          break;
        case 'make': if (s.type === 'make' && (!s.item || norm(p.id).includes(norm(s.item)))) bump(id); break;
        case 'catch': if (s.type === 'catch' && (!s.what || norm(p.what).includes(norm(s.what)))) bump(id); break;
        case 'win': if (s.type === 'win' && (!s.contest || s.contest === 'any' || s.contest === p.contest)) bump(id); break;
        case 'photo': if (s.type === 'photo' && (!s.subject || (p.tags || []).some((t) => norm(t) === norm(s.subject)) || norm(p.type).includes(norm(s.subject)))) bump(id); break;
        case 'died': if (s.type === 'survive') { q.t = 0; feed('Survive: the clock starts again', '#ff9a8a'); } if (s.type === 'goto' && +s.time > 0) { q.t = 0; } break;
        default: break;
      }
    });
  }
  function questBagChanged() { eachActive((id, s, q) => { if (s.type === 'collect' && !['coin', 'star', 'key'].includes(s.item)) { const n = Math.min(+s.n || 1, count(s.item)); if (n !== q.n) { q.n = n; emit('quest', { id }); } if (n >= (+s.n || 1)) advance(id); } }); }
  function checkStep(id) {
    const q = qs(id), s = curStep(id); if (!q || !s) return;
    const p = ctx.player;
    if (s.type === 'donate' || s.type === 'decorate') {
      const home = ctx.kits?.home;
      if (!home) return;
      const wanted = v => !s.what || norm(v) === norm(s.what);
      const count = s.type === 'donate' ? Object.keys(home.home.museum || {}).filter(wanted).length :
        Math.max(0,...(home.decor?.zones() || []).map(z => z.data().items.filter(v=>wanted(v[0])).length));
      if (q.n !== count) { q.n = count; emit('quest', { id, progress: count }); }
      if (count >= (s.type === 'donate' && s.what ? 1 : (+s.n || 1))) advance(id);
    } else if ((s.type === 'goto' || (s.type === 'visit' && available(s.during))) && p) { const t = findPlace(s.where); if (t && t.pos.distanceTo(p.pos) < (+s.radius || 4) + (t.radius || 0)) advance(id); }
    else if (s.type === 'escort') {
      const npc = findNpc(s.who || quests.get(id).giver), t = findPlace(s.where) || findNpc(s.where);
      if (npc && !npc.rpgEscort) {
        npc.rpgEscort = { to: s.where, r: +s.radius || 3, quest: id };
        npc.say?.('Lead the way!', 2.5);
      }
      if (npc?.rpgEscort?.quest === id && t && npc !== t && npc.pos.distanceTo(t.pos) < (+s.radius || 3) + 1.5) { npc.rpgEscort = null; npc.escorting = false; npc.home?.copy?.(npc.pos); npc.say?.('We made it! Thank you!', 3); npc.emote?.('heart', 2.5); fxb('confetti', npc.pos.clone().setY(npc.pos.y + 1.6), { count: 20 }); advance(id); } }
    else if (s.type === 'waitFor') { if (condMet(s)) advance(id); }
    else if (s.type === 'collect' && !['coin', 'star', 'key'].includes(s.item)) { if (count(s.item) >= (+s.n || 1)) advance(id); }
  }
  function condMet(s) {
    const v = s.value;
    switch (s.cond) {
      case 'level': return S.lvl >= (+v || 1);
      case 'flag': return !!(ctx.rules?.flags?.get?.(s.name) ?? ctx.save?.getFlag?.(s.name));
      case 'var': {
        // A level counter can intentionally be zero while an older campaign
        // score with the same name is nonzero. Use the save only if no rule
        // counter exists in this room.
        const vars = ctx.rules?.vars;
        const n = vars?.has?.(s.name) ? vars.get(s.name) : ctx.save?.getVar?.(s.name) ?? vars?.get?.(s.name);
        return (+n || 0) >= (+v || 0);
      }
      case 'time': return String(ctx.clock?.phase || '').toLowerCase() === String(v || '').toLowerCase();
      case 'quest': return questState(s.name) === 'done';
      case 'party': return R.companions.length >= (+v || 1);
      default: return false;
    }
  }
  // Choices belong to the current quest step, never to the presence of a shop
  // or an NPC. Reconcile after load, and wait behind other conversations.
  // Reuse Story paths' score, memory, flag and party semantics. Ordinary
  // quests never need to build a story model or require a story book.
  let decisionChecks;
  function decisions() {
    return decisionChecks ||= threads(null, ctx.journey?.source || save, levelKey, api, ctx.signals, ctx);
  }
  function choiceAllowed(id, option) {
    return !!option && canAdvance(id, option.goto) && (!option.story || decisions().passes(option.story));
  }
  function availableReplies(id) {
    const s = curStep(id);
    if (s?.type !== 'choice') return [];
    // Keep the authored index when preceding options are hidden.
    return s.options.flatMap((o, k) => choiceAllowed(id,o) ?
      [{ label:o.label || 'Option ' + (k+1), do:[{ do:'rpgChoice', quest:id, k }] }] : []);
  }
  function askChoice(id, s) {
    if (!s.options.length || deferred.get(id) === s.id || R.pendingChoice || ctx.paused ||
        ctx.player?.dead || ctx.player?.mounted || world?.pipes?.ride || world?.borrow?.host ||
        ctx.kits?.battle?.active || ctx.director?.busy) return;
    const hub = npcHub(ctx);
    if (hub.busy || hub.cool > 0) return;
    const def = quests.get(id), near = findNpc(def.giver);
    const owner = near?.pos && ctx.player?.pos?.distanceTo(near.pos) < 8 ? near : null;
    const choices = availableReplies(id);
    if (!choices.length) return;
    const tree = { nodes: [{ id: 'c', who: def.giver || def.name, say: s.prompt || 'What will you do?', choices }] };
    const pending = R.pendingChoice = { id, step: s.id };
    pending.dialogue = hub.openTree(owner, tree, { key: 'rpg:' + id, name: def.giver || def.name, canDefer: true,
      onEnd: picked => {
        if (R.pendingChoice !== pending) return;
        R.pendingChoice = null;
        if (!picked && api.alive && curStep(id) === s) {
          deferred.set(id, s.id);
          G()?.toast?.('Decision saved for later · Journal → Quests → Answer now');
        }
      } });
  }
  function resumeChoice(id) {
    if (!availableReplies(id).length) return false;
    deferred.delete(id); R.qT = 0; return true;
  }
  function choose(id, k) {
    const s = curStep(id), o = s?.options?.[k];
    if (s?.type !== 'choice' || !Number.isInteger(k) || !choiceAllowed(id, o)) return false;
    const q = qs(id);
    q.choice = k;
    const label = String(o.label || 'Option ' + (k + 1));
    (q.answers ||= {})[s.id] = label;
    const effects = o.story ? decisions().applyChanges(o.story) : [];
    if (effects.length) {
      (q.effects ||= {})[s.id] = effects;
      feed(effects.join('  ·  '), '#7dff9a', 'quest');
    } else if (q.effects) delete q.effects[s.id];
    for (const set of [].concat(o.set || [])) {
      if (!set?.flag) continue;
      const on = set.on !== false && !set.clear;
      if (ctx.rules?.flags?.set) ctx.rules.flags.set(set.flag, on);
      else ctx.save?.setFlag?.(set.flag, on);
    }
    if (!advance(id, o.goto)) return false;
    if (o.story) decisions().sendSignal(o.story);
    const payload = { value:id, step:s.id, branch:label, groups:[id,quests.get(id)?.name].filter(Boolean) };
    ctx.rules?.fire?.('questReply', payload);
    ctx.events?.emit?.('questReply', payload);
    return true;
  }
  // the hub's interact-able spots for Use at steps
  function useAtSpot(e) {
    let done = false;
    eachActive((id, s) => { if (done || s.type !== 'useAt') return; const t = findPlace(s.where); if (t !== e) return; if (s.item && count(s.item) <= 0) { feed(`You need ${itemLabel(s.item)}`, '#ff9a8a'); return; } if (s.item) takeItem(s.item, 1); fxb('sparkle', e.pos.clone().setY(e.pos.y + 1), { count: 18 }); done = true; advance(id); });
    return done;
  }
  function useAtPrompt(e) { let v = null; eachActive((id, s) => { if (!v && s.type === 'useAt' && findPlace(s.where) === e) v = s.verb || 'Use'; }); return v; }
  // the quest giver's side of a conversation: returns a dialogue tree for npc.js to play
  function giverTalk(npc, questId) {
    const def = quests.get(questId); if (!def) return null;
    const st = questState(questId); const name = def.name;
    if (st === 'none' || st === 'done' && def.repeat) {
      if (!available(def.available)) return {nodes:[{id:'a', say:'Come back during ' + def.available + ' for “' + name + '”.'}]};
      if (def.requires && questState(def.requires) !== 'done') return { nodes: [{ id: 'a', say: def.busy || 'Come back when you have a little more experience.' }] };
      const r = def.rewards; const rw = [r.xp && `${questXp(r.xp)} XP at current rates`, r.sparks && `${r.sparks} Sparks`, ...(r.items || []).map((i) => itemLabel(i.id)), r.table && 'a treasure', r.gear && 'gear', r.skill && 'a skill point'].filter(Boolean).join(', ');
      return { nodes: [
        { id: 'a', say: def.offer || def.summary || 'I could use a hand.', emote: 'worried' },
        { id: 'b', say: `{gold}${name}{/}: ${def.summary || stepSentence(def.steps[0] || {}, true)}${rw ? ` Reward: ${rw}.` : ''}`, choices: [{ label: 'I\'ll do it!', do: [{ do: 'rpgQuest', value: questId }], goto: 'y' }, { label: 'Not right now', goto: 'n' }] },
        { id: 'y', say: 'Thank you! I knew I could count on you.', emote: 'happy', goto: '$end' }, { id: 'n', say: 'Oh. Well, the offer stands.', goto: '$end' }] };
    }
    if (st === 'active') {
      const s = curStep(questId);
      if (s && (s.type === 'talk' || s.type === 'bring') && npcMatches(npc, s.who || def.giver)) return null; // the talk event completes it
      return { nodes: [{ id: 'a', say: def.busy || `How is it going? ${s?.type === 'choice' ? s.prompt || 'What will you do?' : s ? stepSentence(s,true) + '.' : ''}`, emote: 'worried' }] };
    }
    return { nodes: [{ id: 'a', say: def.thanks || 'Thanks again for your help!', emote: 'happy' }] };
  }
  function giverMarker(npc, questId) {
    const st = questState(questId); const def = quests.get(questId); if (!def) return null;
    if (canStartQuest(questId)) return 'give';
    if (st === 'active') { const s = curStep(questId); if (s && (s.type === 'talk' || s.type === 'bring') && npcMatches(npc, s.who || def.giver) && (s.type !== 'bring' || count(s.item) >= (+s.n || 1))) return 'ready'; return 'busy'; }
    return null;
  }
  // a talk target of someone else's quest also gets the green '!'
  function talkTargetMarker(npc) { let k = null; eachActive((id, s) => { if (k) return; if ((s.type === 'talk' || (s.type === 'bring' && count(s.item) >= (+s.n || 1))) && s.who && npcMatches(npc, s.who)) k = 'ready'; }); return k; }

  // ------------------------------------------------------------------ companions
  function partyCap() { return 2; }
  function setupCompanion(c) {
    const props=c.entity?.part?.props;
    // Only a real recruit can update persistent per-character overrides.
    // A generated travelling companion has no placement of its own.
    if(c.entity?.part?.type==='rpg_companion_recruit' || c.entity?.part?.def==='rpg_companion_recruit'){
      const local={};
      if(props?.training && props.training!=='inherit') local.mode=props.training;
      if(props?.xpShare!=null && +props.xpShare>=0) local.share=+props.xpShare;
      if(Object.keys(local).length)c.rec.training=local;
      else delete c.rec.training;
    }
    c.rules=companionRules(baseRules.advancement?.companions,ext.advancement?.companions,c.rec.training);
    c.rec.xp=c.xp=Number.isFinite(+c.xp)?Math.max(0,+c.xp):0;
    R.companions.push(c);
  }
  function practice(c) {
    return trainingDetails(c.rules || companionRules(), c.xp || 0, c.rec?.practice);
  }
  function choosePractice(c,id) {
    if(!R.companions.includes(c) || !Object.hasOwn(PRACTICE,id) || !practice(c).select) return false;
    c.rec.practice=id;
    // The current cooldown stays in progress. Switching cannot skip it.
    dirty();emit('party');snd('equip');return true;
  }
  function awardCompanion(c,n) {
    if(!(n>0) || !Number.isFinite(n))return;
    const before=practice(c);
    c.rec.xp=c.xp=(c.xp||0)+n;
    const after=practice(c);
    if(after.rank!==before.rank){
      feed(c.rec.name+' · training '+after.rank,'#9cf2ef','party');
      emit('party');
    }
  }
  function recruit(ent, o = {}) {
    if (!ent || R.companions.some((c) => c.entity === ent)) return 'Already in your party';
    if (R.companions.length >= partyCap()) return 'Your party is full (2 companions)';
    const arch = ARCHETYPE[o.arch || ent.archId] || ARCHETYPE.retired_knight;
    const key = o.key || ent.rpgKey || arch.id;
    if (R.companions.some(c => c.rec.key === key)) return 'Already in your party';
    let rec = S.party.find(p => p.key === key);
    const waiting = S.waiting.findIndex(p => p.key === key);
    if (!rec && waiting >= 0) {
      [rec] = S.waiting.splice(waiting, 1);
      S.party.push(rec);
    }
    if (!rec) { rec = { key, arch: arch.id, name: ent.displayName || arch.label, bond: 0, xp: 0, fr: o.fr || arch.look.fr }; S.party.push(rec); }
    const c = { rec, entity: ent, role: arch.role, arch, cd: 4, atk: 0.5, healT: 3, stuckT: 0, bond: rec.bond, xp: rec.xp, rally: 0, dead: false };
    ent.joined = true; ent.isCompanion = true; ent.friendly = true; ent.wanderR = 0; setupCompanion(c);
    banner(`${rec.name} joined you!`, `${ROLES[arch.role].label}: ${ROLES[arch.role].text}`, 'party');
    snd('cheer'); fxb('confetti', ent.pos.clone().setY(ent.pos.y + 1.6), { count: 24 });
    dirty(); emit('party'); return '';
  }
  function dismiss(i) { const c = R.companions[i]; if (!c) return; R.companions.splice(i, 1); S.party = S.party.filter((p) => p !== c.rec); S.waiting.push(c.rec); if (c.entity) { c.entity.joined = false; c.entity.isCompanion = false; c.entity.home?.copy?.(c.entity.pos); c.entity.say?.('See you around!', 2.5); } dirty(); emit('party'); }
  function companionItem(u) {
    for (const c of R.companions) {
      if (u.companion === 'heal' || u.companion === 'revive') { c.dead = false; fxb('sparkle', c.entity.pos.clone().setY(c.entity.pos.y + 1), { count: 12, color: 0x7dff9a }); }
      if (u.xp || u.companion === 'xp') awardCompanion(c,+(u.xp || u.n || 0));
      if (u.refresh && c.cd>0) c.cd*=1-clamp(u.refresh,0,1);
      if (u.companion === 'bond' || u.bond) {
        c.rec.bond = c.bond = (c.bond || 0) + (u.bond || 3);
        c.entity?.emote?.('heart',2);
      }
      if (u.companion === 'skill') c.cd = 0;
    }
  }
  function compDamage(c,special=false) {
    const role=ROLES[c.role], t=practice(c);
    return role.dmg * (1 + 0.04 * (S.lvl - 1)) * (1 + 0.08 * (bondRank(c.bond) - 1)) * (special?t.skill:t.hit);
  }
  function compHit(c, f, mul = 1, kind = 'blunt', special = false) {
    const e = c.entity; try { f.onHit?.({ kind, damage: compDamage(c,special) * mul, from: ctx.player, owner: ctx.player, rpgComp: true, comp: e, dir: _v.copy(f.pos).sub(e.pos).setY(0).normalize().clone(), knock: c.role === 'bruiser' ? 6 : 3 }, ctx); } catch (er) {}
  }
  function compSkill(c) {
    const e = c.entity, p = ctx.player, t=practice(c); c.cd = ROLES[c.role].skill.cd * D().cooldown * t.wait;
    e.say?.(c.arch.barks[Math.floor(rng() * c.arch.barks.length)], 2); e.emote?.('note', 1.2);
    const at = e.pos.clone();
    switch (c.role) {
      case 'bruiser': fxb('ring', at, { size: 1.4 }); fxb('dust', at, { count: 16 }); for (const f of foesNear(at, 3.5)) compHit(c, f, 2.2,'blunt',true); snd('stomp'); break;
      case 'ranger': for (const f of foesNear(p.pos, 12)) { zap(e, f, 0xffd23f); compHit(c, f, 1.4, 'shot',true); } break;
      case 'mender': healHp(R.maxHp * 0.4 * t.skill, true); fxb('sparkle', p.pos.clone().setY(p.pos.y + 1), { count: 30, color: 0x7dff9a }); snd('heal'); break;
      case 'tinker': { const t = nearestEnemy(p.pos, 12); const c0 = t ? t.pos.clone() : at; fxb('fire', c0, { count: 24, size: 2 }); fxb('ring', c0, { size: 1.6 }); snd('explosion', { pos: c0 }); for (const f of foesNear(c0, 4)) compHit(c, f, 3.5, 'blunt',true); break; }
      case 'scout': revealAround(p.pos, 50 * t.skill); for (const ch of R.chests) if (!ch.opened) ch.pinned = true; R.mapRev++; feed('Recon: map revealed', '#8fd8ff'); break;
      case 'bard': c.rally = 12 * t.skill; dirty(); fxb('sparkle', p.pos.clone().setY(p.pos.y + 1.5), { count: 24, color: 0xff7ab8 }); snd('chime'); feed('Rousing Song: +30% damage', '#ff7ab8'); break;
      default: break;
    }
  }
  function zap(from, to, color) { const a = from.pos.clone().setY(from.pos.y + 1), b = to.pos.clone().setY(to.pos.y + 0.6); for (let i = 1; i <= 4; i++) fxb('glow', a.clone().lerp(b, i / 4), { count: 1, color, life: 0.2 }); }
  function companionThink(e, dt) {
    const c = R.companions.find((x) => x.entity === e); const p = ctx.player; if (!c || !p) return;
    const b = e.body; const role = ROLES[c.role];
    c.cd -= dt; c.atk -= dt; c.healT -= dt; if (c.rally > 0) { c.rally -= dt; if (c.rally <= 0) dirty(); }
    const toP = Math.hypot(p.pos.x - e.pos.x, p.pos.z - e.pos.z);
    // catch up: far away, far below or stuck for a while -> a puff behind the hero
    if (toP > 24 || e.pos.y < p.pos.y - 7 || e.pos.y < (world?.killY ?? -30) + 3) c.stuckT += dt; else c.stuckT = Math.max(0, c.stuckT - dt);
    if (c.stuckT > 1.2 && p.grounded !== false) { fxb('poof', e.pos.clone(), { count: 8 }); e.pos.set(p.pos.x - Math.sin(p.yaw) * 1.6, p.pos.y + 0.3, p.pos.z - Math.cos(p.yaw) * 1.6); b.vel.set(0, 0, 0); fxb('poof', e.pos.clone(), { count: 8 }); c.stuckT = 0; }
    let target = null;
    const foes = foesNear(p.pos, 11).filter((f) => !f.dead && !f.dying);
    if (foes.length) { let bd = Infinity; for (const f of foes) { const d = f.pos.distanceToSquared(e.pos); if (d < bd) { bd = d; target = f; } } }
    let goal = null, speed = 0;
    if (target && role.attack === 'melee') { goal = target.pos; const d = Math.hypot(target.pos.x - e.pos.x, target.pos.z - e.pos.z); speed = d > role.range * 0.8 ? clamp(d * 2, 3, 7.5) : 0; if (d < role.range + 0.4 && c.atk <= 0) { c.atk = 1 / role.rate; compHit(c, target); e.hopT = 0.2; } }
    else if (target) { const d = Math.hypot(target.pos.x - e.pos.x, target.pos.z - e.pos.z); if (toP > 5) { goal = p.pos; speed = clamp(toP * 1.4, 2.5, 7.5); } if (d < role.range && c.atk <= 0) { c.atk = 1 / role.rate; if (role.attack === 'bomb') { fxb('fire', target.pos.clone().setY(target.pos.y + 0.5), { count: 10 }); snd('pop', { pos: target.pos }); for (const f of foesNear(target.pos, 2.5)) compHit(c, f, 1, 'blunt'); } else { zap(e, target, c.role === 'mender' ? 0x7dff9a : c.role === 'bard' ? 0xff7ab8 : 0xffe066); compHit(c, target, 1, 'shot'); } } e.yaw = Math.atan2(target.pos.x - e.pos.x, target.pos.z - e.pos.z); }
    else if (toP > 3.2) { goal = p.pos; speed = clamp(toP * 1.5, 2, 8); }
    if (target && c.cd <= 0 && (c.role!=='mender' || R.hp<R.maxHp)) compSkill(c);
    if (c.role === 'mender' && c.healT <= 0) { c.healT = 6; if (R.hp < R.maxHp) { healHp(5 + bondRank(c.bond), true); zap(e, p, 0x7dff9a); } }
    if (c.role === 'scout' && (R.t * 2 | 0) % 2 === 0) revealAround(e.pos, 16, true);
    if (goal && speed > 0) {
      const dx = goal.x - e.pos.x, dz = goal.z - e.pos.z, l = Math.hypot(dx, dz) || 1; const ty = Math.atan2(dx, dz);
      let dy = ty - e.yaw; while (dy > Math.PI) dy -= 2 * Math.PI; while (dy < -Math.PI) dy += 2 * Math.PI; e.yaw += clamp(dy, -10 * dt, 10 * dt);
      b.vel.x = (dx / l) * speed; b.vel.z = (dz / l) * speed;
      if (b.grounded && (e.wallAhead?.() || goal.y > e.pos.y + 1.2)) b.vel.y = 10.5;
    } else { const k = Math.max(0, 1 - dt * 10); b.vel.x *= k; b.vel.z *= k; if (!target && toP < 6) { const ty = Math.atan2(p.pos.x - e.pos.x, p.pos.z - e.pos.z); let dy = ty - e.yaw; while (dy > Math.PI) dy -= 2 * Math.PI; while (dy < -Math.PI) dy += 2 * Math.PI; e.yaw += clamp(dy, -3 * dt, 3 * dt); } }
    if (e.hopT > 0) { e.hopT -= dt; }
    c.rec.bond = c.bond; c.rec.xp = c.xp;
  }
  // party members carried over from another level: spawn them next to the hero
  function respawnParty() {
    const p = ctx.player; if (!p || !S.party.length) return;
    for (const rec of S.party.slice(0, partyCap())) {
      if (R.companions.some((c) => c.rec === rec || c.rec.key === rec.key)) continue;
      const arch = ARCHETYPE[rec.arch]; if (!arch) continue;
      let e = [...(ctx._npcHub?.npcs || [])].find((x) => x.alive !== false && x.isRecruit && x.rpgKey === rec.key && !x.joined) || null; // the recruit standing in this level
      if (e) { e.pos.set(p.pos.x + 1.5, p.pos.y + 0.3, p.pos.z - 1.5); e.body?.vel?.set?.(0, 0, 0); }
      if (!e) try { e = ctx.spawn?.('rpg_companion', { pos: [p.pos.x + 1.5, p.pos.y + 0.3, p.pos.z - 1.5], props: { archetype: rec.arch, name: rec.name, look: rec.fr || '', key: rec.key, joined: true } }); } catch (er) { e = null; }
      if (!e) continue;
      const c = { rec, entity: e, role: arch.role, arch, cd: 4, atk: 0.5, healT: 3, stuckT: 0, bond: rec.bond || 0, xp: rec.xp || 0, rally: 0 };
      e.joined = true; e.isCompanion = true; e.friendly = true; setupCompanion(c);
    }
    dirty();
  }

  // ------------------------------------------------------------------ map (fog of war, pins, fast travel)
  const MAP = computeBounds(level);
  function fogBits() { let b = S.map[levelKey]; if (!b || b.length !== MAP.cells) { b = S.map[levelKey] = '0'.repeat(MAP.cells); } return b; }
  let fogArr = null;
  function fog() { if (!fogArr) { const s = fogBits(); fogArr = new Uint8Array(MAP.cells); for (let i = 0; i < MAP.cells; i++) fogArr[i] = s.charCodeAt(i) === 49 ? 1 : 0; } return fogArr; }
  let fogDirty = false;
  function revealAround(pos, r = 12, quiet = false) {
    if (!pos || !cfg.fog) return 0; const f = fog(); let n = 0;
    const cx0 = Math.floor((pos.x - r - MAP.x0) / MAP.cell), cx1 = Math.floor((pos.x + r - MAP.x0) / MAP.cell);
    const cz0 = Math.floor((pos.z - r - MAP.z0) / MAP.cell), cz1 = Math.floor((pos.z + r - MAP.z0) / MAP.cell);
    for (let cz = Math.max(0, cz0); cz <= Math.min(MAP.nz - 1, cz1); cz++) for (let cx = Math.max(0, cx0); cx <= Math.min(MAP.nx - 1, cx1); cx++) {
      const i = cz * MAP.nx + cx; if (f[i]) continue;
      const mx = MAP.x0 + (cx + 0.5) * MAP.cell, mz = MAP.z0 + (cz + 0.5) * MAP.cell; if ((mx - pos.x) ** 2 + (mz - pos.z) ** 2 > (r + MAP.cell * 0.7) ** 2) continue;
      f[i] = 1; n++;
    }
    if (n) { fogDirty = true; R.mapRev++; }
    return n;
  }
  function saveFog() { if (!fogDirty || !fogArr) return; fogDirty = false; let s = ''; for (let i = 0; i < fogArr.length; i++) s += fogArr[i] ? '1' : '0'; S.map[levelKey] = s; }
  function mapPct() { const f = fog(); let n = 0; for (let i = 0; i < f.length; i++) n += f[i]; return f.length ? n / f.length : 0; }
  function pins() {
    const out = [];
    const tq = S.tracked && curStep(S.tracked); const tgt = tq && stepTarget(tq);
    if (tgt) out.push({ kind: 'quest', pos: tgt.pos, label: quests.get(S.tracked)?.name || 'Quest' });
    for (const e of ctx._npcHub?.npcs || []) { if (e.alive === false || e.isCompanion) continue; const m = e.rpgMarkerKind; if (m) out.push({ kind: m === 'give' ? 'giver' : m === 'ready' ? 'ready' : 'busy', pos: e.pos, label: e.displayName }); }
    for (const m of R.markers.values()) if (m.alive !== false && m.showPin !== false) out.push({ kind: 'marker', icon: m.icon, pos: m.pos, label: m.label });
    for (const s of R.signposts) if (s.alive !== false) out.push({ kind: S.signposts[levelKey + ':' + s.key] ? 'signpost' : 'signpost_off', pos: s.pos, label: s.label, ref: s });
    for (const c of R.chests) if (c.alive !== false && !c.opened && (c.pinned || isRevealed(c.pos))) out.push({ kind: 'chest', pos: c.pos, label: c.label || 'Chest' });
    for (const c of R.companions) if (c.entity) out.push({ kind: 'companion', pos: c.entity.pos, label: c.rec.name });
    return out;
  }
  function isRevealed(pos) { if (!cfg.fog) return true; const cx = Math.floor((pos.x - MAP.x0) / MAP.cell), cz = Math.floor((pos.z - MAP.z0) / MAP.cell); if (cx < 0 || cz < 0 || cx >= MAP.nx || cz >= MAP.nz) return false; return !!fog()[cz * MAP.nx + cx]; }
  function travelTo(sign) {
    const p = ctx.player; if (!p || !sign) return false;
    if (!S.signposts[levelKey + ':' + sign.key]) return false;
    fxb('poof', p.pos.clone(), { count: 14 });
    const fwd = _v.set(Math.sin(sign.yaw || 0), 0, Math.cos(sign.yaw || 0));
    p.pos.set(sign.pos.x + fwd.x * 1.8, sign.pos.y + 0.3, sign.pos.z + fwd.z * 1.8); p.vel?.set?.(0, 0, 0);
    for (const c of R.companions) if (c.entity) { c.entity.pos.set(p.pos.x - fwd.x, p.pos.y + 0.2, p.pos.z - fwd.z); c.entity.body?.vel?.set?.(0, 0, 0); }
    fxb('sparkle', p.pos.clone().setY(p.pos.y + 1), { count: 24 }); snd('whoosh');
    return true;
  }

  // ------------------------------------------------------------------ HUD feed helpers (the UI reads these queues)
  function popNum(ent, text, kind) {
    if (!cfg.damageNumbers || !ent?.pos) return;
    const h = (ent.body?.height ?? ent.height ?? 1.4) * (ent.scale?.y || 1);
    R.nums.push({ pos: new THREE.Vector3(ent.pos.x + (rng() - 0.5) * 0.5, ent.pos.y + h + 0.2, ent.pos.z + (rng() - 0.5) * 0.5), text, kind, t: 0 });
    if (R.nums.length > 60) R.nums.shift();
  }
  function feed(text, color = '#fff', kind = '') { R.feed.push({ text, color, kind, t: 0 }); if (R.feed.length > 8) R.feed.shift(); }
  function banner(title, sub, kind) { R.banners.push({ title, sub, kind, t: 0 }); }

  // ------------------------------------------------------------------ the per-substep system
  let begun = false;
  function beginQuests() {
    if (begun) return;
    begun = true;
    for (const [id, d] of quests) if (d.autoStart && questState(id) === 'none') startQuest(id, true);
  }
  let partyDone = false, wrapped = false, saveT = 0;
  const sys = {
    name: 'rpg',
    update(dt) {
      if (!api.alive) return;
      beginQuests();
      R.t += dt;
      if (!wrapped) { wrapGame(); wrapped = true; recompute(); }
      if (G() && G().__rpgWrapped !== api) wrapGame();
      if (!partyDone && ctx.player) { partyDone = true; respawnParty(); }
      for (const e of R.pending) levelEnemy(e); R.pending.clear();
      watchHearts();
      const p = ctx.player;
      // buffs
      if (R.buffs.length) { let ch = false; for (const b of R.buffs) { b.left -= dt; if (b.left <= 0) ch = true; } if (ch) { R.buffs = R.buffs.filter((b) => b.left > 0); dirty(); emit('buff'); } }
      if (R.dirty) recompute();
      if (R.guardT > 0) R.guardT -= dt;
      if (R.fightT > 0) R.fightT -= dt;
      // regen / mana / cooldowns
      if (R.d.regen > 0 && R.hp > 0 && R.hp < R.maxHp) { R.regenAcc += R.d.regen * dt; if (R.regenAcc >= 1) { const k = Math.floor(R.regenAcc); R.regenAcc -= k; healHp(k); } }
      const Sp = ctx.spells;
      if (Sp && R.d.manaRegen > 1 && Number.isFinite(Sp.regen) && Sp.mana < (Sp.maxMana || 0)) Sp.mana = Math.min(Sp.maxMana, Sp.mana + Sp.regen * (R.d.manaRegen - 1) * dt);
      if (Sp?.deck && R.d.cooldown < 1) for (const dd of Sp.deck) if (dd?.cd > 0) dd.cd = Math.max(0, dd.cd - dt * (1 / R.d.cooldown - 1));
      // magnet: coins and drops within reach are picked up
      if (p && R.d.magnet > 0 && (R.t * 10 | 0) % 2 === 0) for (const e of ctx.world?.entitiesInRadius?.(p.pos, R.d.magnet, (x) => (x.isRpgDrop || (typeof x.collect === 'function' && /coin|gem|heart/.test(x.part?.type || '') && !x.collected))) || []) { if (e.isRpgDrop) e.magnet = true; else { try { e.collect(ctx); } catch (er) {} } }
      // burst skill (every N s while fighting)
      const bursts = hasFx('burst'); if (bursts.length && R.fightT > 0 && p) { R.burstT -= dt; if (R.burstT <= 0) { const f = bursts[0]; R.burstT = f.every * R.d.cooldown; if (foesNear(p.pos, f.r).length) shockwave(p.pos, f.r, f.dmg, f.el, null); } }
      // level-ups wait until the hero is on the ground (never interrupts a jump)
      if (R.lvQueue.length && p && (p.grounded || p.state === 'swim' || p.dead)) levelUpMoment(R.lvQueue.shift());
      if (R.slowT > 0) { R.slowT -= dt; }
      // rewind buffer (Rewind Sand): a sample every 0.5 s, 5 s back
      if (p && !p.dead && (R.rewindT -= dt) <= 0) { R.rewindT = 0.5; R.rewind.push({ pos: p.pos.clone(), hp: R.hp }); if (R.rewind.length > 10) R.rewind.shift(); }
      // map reveal + quests polled 5x a second
      if (p && (R.qT = (R.qT || 0) - dt) <= 0) {
        R.qT = 0.2; revealAround(p.pos, 12);
        for (const [id] of scheduled) if (questState(id) === 'none') startQuest(id);
        for (const id of Object.keys(S.quests)) { const s = curStep(id); if (!s) continue; const q = qs(id);
          if (s.type === 'choice') askChoice(id, s);
          else if (s.type === 'survive') { q.t += 0.2; if (q.t >= (+s.time || 30)) advance(id); else if (Math.floor(q.t) !== Math.floor(q.t - 0.2)) emit('quest', { id }); }
          else if (s.type === 'goto' && +s.time > 0) { q.t += 0.2; if (q.t > +s.time) { q.t = 0; feed('Too slow! Try again', '#ff9a8a'); } checkStep(id); }
          else checkStep(id); }
      }
      for (let i = later.length - 1; i >= 0; i--) { later[i].t -= dt; if (later[i].t <= 0) { const f = later[i].fn; later.splice(i, 1); try { f(); } catch (e) { console.error('[rpg]', e); } } }
      if ((saveT -= dt) <= 0) { saveT = 2; saveFog(); S.hpFrac = R.maxHp ? R.hp / R.maxHp : 1; }
    },
    frameUpdate(dt) { try { api.ui?.frame?.(dt); } catch (e) { console.error('[rpg ui]', e); } },
    dispose() { api.dispose(); },
  };

  // ------------------------------------------------------------------ public API
  const api = {
    id: 'rpg', enabled: true, alive: true, ownsHearts: true, cfg, state: S, R, quests, levelKey, map: MAP, statLabel,
    get level() { return S.lvl; }, get xp() { return S.xp; }, get xpNext() { return required(S.lvl); }, get hp() { D(); return R.hp; }, get maxHp() { D(); return R.maxHp; },
    stats() { D(); return { ...R.stats }; }, stat(n) { D(); const k = String(n || '').toLowerCase(); return R.stats[k] ?? (k === 'level' ? S.lvl : 0); },
    derived() { return { ...D() }; }, mods() { D(); return { ...R.mods }; }, fx() { D(); return R.fx.slice(); }, buffs() { return R.buffs.slice(); },
    outgoing: (hit, target) => outgoing(hit || {}, target, false), incoming: (amount, srcLvl = S.lvl) => Math.max(1, Math.round(amount * HP_PER_HEART * enemyDamageScale(srcLvl,tune) - D().defence * 0.5)),
    enemyLevel: (e) => { levelEnemy(e); return e?.rpg ? { lvl: e.rpg.lvl, rank: e.rpg.rank } : null; }, enemies: R.enemies,
    giveXp, xpRate, questXp, attribute, allocate, resetStats, canLearn, learn, respec, heroId, nodes: () => SKILL_NODES[heroId()] || SKILL_NODES.pip,
    count, addItem, takeItem, useItem, giveGear, equip, unequip, isEquipped, salvage, gearBlock, equippedBlocks, addBuff, heal: healHp,
    roll, spawnDrops, pickup, questState, curStep, beginQuests, canStartQuest, startQuest, canAdvance, advance, choose, availableReplies, resumeChoice, track(id) { S.tracked = id; emit('quest', { id }); }, stepTarget, giverTalk, giverMarker, talkTargetMarker, useAtSpot, useAtPrompt,
    questEvent, recruit, dismiss, companions: R.companions, companionThink, compDamage, practice, choosePractice, revealAround, isRevealed, mapPct, pins, travelTo, fog,
    registerZone(z) { R.zones.push(z); return () => { const i = R.zones.indexOf(z); if (i >= 0) R.zones.splice(i, 1); }; },
    registerMarker(name, e) { if (name) R.markers.set(norm(name), e); return () => { if (R.markers.get(norm(name)) === e) R.markers.delete(norm(name)); }; },
    registerSignpost(e) { R.signposts.add(e); return () => R.signposts.delete(e); }, activateSignpost(e) { const k = levelKey + ':' + e.key; if (S.signposts[k]) return false; S.signposts[k] = 1; R.mapRev++; feed('Signpost found: fast travel from the map', '#8fd8ff'); return true; },
    signpostOn: (e) => !!S.signposts[levelKey + ':' + e.key], registerChest(e) { R.chests.add(e); return () => R.chests.delete(e); },
    shrineUsed: (key) => !!S.shrines[levelKey + ':' + key], useShrine(key) { S.shrines[levelKey + ':' + key] = 1; },
    itemInfo, itemLabel, givePoints(n = 1, kind = 'stat') { n = Math.max(0, Math.round(+n || 0)); if (kind === 'skill') S.skillPts += n; else S.pts += n; emit(kind === 'skill' ? 'skill' : 'stats'); return n; },
    shopAuto(seed, taken = []) { // a consumable for an 'auto' stall slot (cheap meals and tonics first)
      const pool = Object.values(CONSUMABLE).filter((c) => (c.group === 'tonic' || c.group === 'meal') && c.value <= 30 && !taken.includes('rpg:' + c.id));
      let h = 2166136261; for (let i = 0; i < seed.length; i++) { h ^= seed.charCodeAt(i); h = Math.imul(h, 16777619); }
      return pool.length ? 'rpg:' + pool[(h >>> 0) % pool.length].id : 'auto';
    },
    priceMul() { let m = 1; for (const f of hasFx('discount')) m *= 1 - f.pct; return m; },
    dialogueAction(a, npc) {
      const v = a.value ?? a.name;
      switch (a.do) {
        case 'rpgQuest': return startQuest(String(v || ''));
        case 'rpgChoice': return choose(String(a.quest || ''), Number(a.k));
        case 'rpgXp': return giveXp(+v || 0, 'talk');
        case 'rpgItem': return addItem(String(v || ''), Math.max(1, +a.n || 1));
        case 'rpgJoin': {
          if (!npc) return 'No one to recruit';
          if (R.companions.some(c => c.entity === npc || c.rec.key === npc.rpgKey)) return 'Already in your party';
          if (npc.joinLevel > S.lvl) { npc.say?.(`Come back at level ${npc.joinLevel}!`, 3); return 'level'; }
          if (R.companions.length >= partyCap()) { npc.say?.('Your party is full. Ask someone to wait first.', 3); return 'full'; }
          if (npc.joinCost > 0) { const g = G(); if (!g?.canAfford?.(npc.joinCost)) { npc.say?.(`That's ${npc.joinCost} Sparks, friend.`, 3); return 'sparks'; } g.spendSparks(npc.joinCost); }
          return recruit(npc, { arch: npc.archId });
        }
        case 'rpgLeave': { const i = R.companions.findIndex((c) => c.entity === npc); if (i >= 0) dismiss(i); return ''; }
        case 'rpgHeal': return healHp(R.maxHp, true);
        default: return null;
      }
    },
    popNum, feed, banner, onChange(fn) { subs.add(fn); return () => subs.delete(fn); }, emit, rng,
    openBook(tab) { try { return api.ui?.openBook?.(tab); } catch (e) { console.error('[rpg book]', e); return null; } },
    dispose() {
      if (!api.alive) return; api.alive = false;
      if (R.pendingChoice && ctx._npcHub?.dlg === R.pendingChoice.dialogue) ctx._npcHub.closePanel();
      saveFog(); unwrapGame();
      for (const o of offs) { try { o?.(); } catch (e) {} } offs.length = 0;
      const hk = ctx.hitHooks, i = hk ? hk.indexOf(hook) : -1; if (i >= 0) hk.splice(i, 1);
      try { api.ui?.dispose?.(); } catch (e) {}
      subs.clear();
    },
  };
  // ------------------------------------------------------------------ wiring
  if (Array.isArray(ctx.hitHooks)) ctx.hitHooks.push(hook);
  const on = (n, f) => { try { const off = ctx.events?.on?.(n, f); if (off) offs.push(off); } catch (e) {} };
  on('entitySpawned', (e) => { if (isFoe(e)) R.pending.add(e); });
  on('enemyDied', onEnemyDied);
  on('heroSwap', dirty);
  // non-actor bosses / set pieces (Mech parts such as fern_mount_thunder) announce their end with ctx.events 'defeated' {entity}:
  // they count for Defeat quest steps (and give boss XP once) like an actor kill
  on('defeated', (p) => {
    const e = p?.entity; if (!e || e._rpgDefeatCounted) return; e._rpgDefeatCounted = true;
    if (R.enemies.has(e)) { onEnemyDied({ entity: e }); return; } // a levelled actor that also emits 'defeated': same path
    if (e.isEnemy && !e.isBoss) return; // ordinary actors are counted by enemyDied
    try { giveXp(killXp(+(e.part?.props?.$lvl) || S.lvl, 'boss', S.lvl), 'defeat'); } catch (err) {}
    questEvent('defeat', { e, fam: 'melee' });
  });
  on('coin', (p) => { const n = +p?.added || 0; if (n > 0) { questEvent('collect', { tag: 'coin', n }); const extra = (D().sparks - 1) * n; R.sparkAcc += extra; if (R.sparkAcc >= 1) { const k = Math.floor(R.sparkAcc); R.sparkAcc -= k; try { G()?.addSparks?.(k, 'luck'); } catch (e) {} } } });
  on('star', () => questEvent('collect', { tag: 'star', n: 1 }));
  on('key', (p) => { if (p && p.keys > (R._keys | 0)) questEvent('collect', { tag: 'key', n: 1 }); R._keys = p?.keys | 0; });
  on('npcTalk', (p) => questEvent('talk', p));
  on('crafted', (p) => questEvent('make', { id: p?.id })); on('madePiece', (p) => questEvent('make', { id: p?.id }));
  on('palTamed', (p) => questEvent('catch', { what: p?.rec?.id || p?.pal?.part?.type || '' })); on('caught', (p) => questEvent('catch', { what: p?.id || p?.kind || '' }));
  on('race', (p) => { if (p?.finished && p.place === 1) questEvent('win', { contest: 'race' }); });
  on('match', (p) => { if (p?.over && p.won) questEvent('win', { contest: 'match' }); });
  on('contestWon', (p) => questEvent('win', { contest: p?.contest || p?.kind || 'any' }));
  on('battleWon', () => questEvent('win', { contest: 'battle' })); on('duelWon', () => questEvent('win', { contest: 'duel' }));
  on('photo', (p) => { const e = p?.entity; questEvent('photo', { tags: [...(e?.tags || []), ...(e?.def?.tags || []), e?.displayName, e?.tag].filter(Boolean), type: e?.part?.type || '' }); });
  on('playerDied', () => questEvent('died'));
  on('respawn', () => { questEvent('died'); R.hp = R.maxHp; syncHearts(); });
  try { ctx.registerSystem?.(sys, { phase: 'post', name: 'rpg', pausable: true, builtin: true }); /* builtin: World disposes it on restart */ } catch (e) { console.error('[rpg] registerSystem', e); }
  return api;
}

// level bounds for the map (static parts' footprints), 8 m fog cells, at most 96 x 96 cells
export function computeBounds(level) {
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const p of level?.parts || []) {
    const pos = p?.pos; if (!Array.isArray(pos)) continue; const s = Array.isArray(p.scale) ? p.scale : [1, 1, 1]; const r = 4 * Math.max(+s[0] || 1, +s[2] || 1); // ~half of an 8 m slab at that scale
    x0 = Math.min(x0, pos[0] - r); x1 = Math.max(x1, pos[0] + r); z0 = Math.min(z0, pos[2] - r); z1 = Math.max(z1, pos[2] + r);
  }
  if (!Number.isFinite(x0)) { x0 = -32; x1 = 32; z0 = -32; z1 = 32; }
  const pad = 8; x0 -= pad; x1 += pad; z0 -= pad; z1 += pad;
  let cell = 8; while ((x1 - x0) / cell > 96 || (z1 - z0) / cell > 96) cell *= 2;
  const nx = Math.max(1, Math.ceil((x1 - x0) / cell)), nz = Math.max(1, Math.ceil((z1 - z0) / cell));
  return { x0, z0, x1: x0 + nx * cell, z1: z0 + nz * cell, cell, nx, nz, cells: nx * nz };
}
