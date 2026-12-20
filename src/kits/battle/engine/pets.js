// Pet records: stats, learnsets (docs/design/battle.md 13.4), default move sets, record creation and random teams.
import { MOVES, MOVE_LIST, slug } from '../data/moves.js';
import { SPECIES, SPECIES_LIST } from '../data/species.js';
import { ARCHETYPES, ARCHETYPE_PICK_LEVELS } from '../data/archetypes.js';
import { ITEMS, ITEM_KINDS, BEFRIEND_TOOLS } from '../data/items.js';
import { TYPE_IDS } from '../data/types.js';
import { createRng, hashSeed } from './rng.js';
import { STYLES, styledStat, validCall } from './growth.js';

const STAT_KEYS = ['hp', 'mgt', 'grd', 'flr', 'wil', 'zip'];
// Upbringing (13.3): counter -> % per unit, max +12% per stat, +24% total
const UP = { fight: ['mgt', 0.4], spicy: ['flr', 1.5], roam: ['zip', 0.012], sweet: ['wil', 1.5], treats: ['hp', 0.6], guard: ['grd', 0.2] };
export function upbringingBonus(up) {
  const b = { hp: 0, mgt: 0, grd: 0, flr: 0, wil: 0, zip: 0 };
  if (!up) return b;
  let tot = 0;
  for (const k in UP) { const [st, per] = UP[k]; const v = Math.min(12, Math.max(0, (+up[k] || 0) * per)); b[st] += v; tot += v; }
  if (tot > 24) for (const k in b) b[k] *= 24 / tot;
  return b;
}
// Only known, finite positive counters can enter through an event. Keep
// an imported partner's higher totals. A fresh recording cannot grow one
// stat beyond +12%, or all six beyond +24% combined.
export function addPractice(rec, gains) {
  if(!rec || !SPECIES[rec.species])return false;
  if(!rec.upbringing || typeof rec.upbringing!=='object' || Array.isArray(rec.upbringing))rec.upbringing={};
  const up=rec.upbringing;
  let changed=false;
  for (const [key,n] of Object.entries(gains)) {
    if(!Object.hasOwn(UP,key) || !Number.isSafeInteger(n) || n<=0)continue;
    const current=Number.isFinite(+up[key])?Math.max(0,+up[key]):0;
    const next=Math.min(Math.ceil(12/UP[key][1]),current+n);
    if(next>current){up[key]=next;changed=true}
  }
  // The shared ceiling can lower Heart's share. Never heal through food
  // or leave a partner above its new maximum.
  if(changed && rec.hp>0)rec.hp=Math.min(rec.hp,calcStats(rec).hp);
  return changed;
}
export function practiceFromTreat(tool,raising) {
  const gains={};
  const snack=typeof tool==='string' && BEFRIEND_TOOLS[tool.startsWith('treat_')?'treat_fr':tool];
  if(!snack || snack.reusable)return gains;
  if(raising)gains.treats=1;
  if(snack.upbringing)gains[snack.upbringing]=1;
  return gains;
}
export function calcStats(rec) {
  const sp = SPECIES[rec.species]; const L = Math.max(1, Math.min(100, rec.lvl | 0 || 1));
  const ub = upbringingBonus(rec.upbringing); const out = {};
  for (const k of STAT_KEYS) {
    const b = sp.base[k];
    let v = k === 'hp' ? Math.floor((b * L) / 50) + L + 10 : Math.floor((b * L) / 50) + 5;
    out[k] = styledStat(Math.floor(v * (1 + ub[k] / 100)),rec.training,k);
  }
  return out;
}
export const maxHp = (rec) => calcStats(rec).hp;

// ── learnsets ──
const byType = {}; for (const t of TYPE_IDS) byType[t] = MOVE_LIST.filter((m) => m.type === t);
const OFFENSIVE = new Set(['Striker', 'Caster', 'Bruiser', 'Cannon', 'Glass']);
const SIG_POOL = {
  Striker: ['Rend', 'Ambush', 'Slam Dunk', 'Glass Shard', 'Dive Bomb', 'Buzzsaw', 'Jaw Crunch', 'Flash Step'],
  Caster: ['Plasma Lance', 'Sleet Ray', 'Torch Stream', 'Confetti Storm', 'Solar Flare', 'Arc Lance', 'Wail', 'Quickcurrent'],
  Bruiser: ['Earthshaker', 'Jawbreaker', 'Buzzsaw', 'Body Check', 'Dune Slam', 'Trample', 'Jaw Crunch', 'Rubber Stamp'],
  Cannon: ['Black Hole', 'Torch Stream', 'Sleet Ray', 'Confetti Storm', 'Boiling Spray', 'Beam Breath', 'Steam Vent', 'Deep Root Drain'],
  Wall: ['Bulwark Ram', 'Safety Valve', 'Sandcastle', 'Shell Up', 'Iron Plating', 'Mend Scales', 'Lay Caltrops', 'Body Check'],
  Ward: ['Cake Wall', 'Pearl Polish', 'Even the Scales', 'Moonlit Mend', 'Jinx', 'Creeper Seed', 'Brinewash', 'Iron Will'],
  Tank: ['Hibernate', 'Mend Scales', 'Creeper Seed', 'Tonnage', 'Gulp Down', 'Pearl Polish', 'Monster Roar', 'Sun Baked'],
  Pivot: ['Riptide', 'Swoop Around', 'Wormhole', 'Paper Plane', 'Relay Jump', 'Burr Bounce', 'Headwind', 'Ink Jet Escape'],
  Support: ['Soothing Song', 'Spoonful', 'Pep Rally', 'Cake Wall', 'Sun Soak', 'Brinewash', 'Share a Slice', 'Moonlit Mend'],
  Trickster: ['Follow Spot', 'Mirror Maze', 'Glue Trap', 'Jinx', 'Strobe', 'Sticky Glaze', 'Fine Print', 'Sleight of Hand'],
  Glass: ['Flash Step', 'Shooting Star', 'Whistling Edge', 'Glass Shard', 'Plasma Lance', 'Squall Slash', 'Rend', 'Torch Stream'],
  Allround: ['Body Check', 'Plasma Lance', 'Huddle', 'Star Chart', 'Pulled Punch', 'Dune Slam', 'Sleet Ray', 'Jaw Crunch'],
};
const LS_CACHE = new Map();
export function learnset(speciesId, tables) {
  // Never put game-specific rows in the shared catalogue cache.
  const custom=tables?.[speciesId];
  if(Array.isArray(custom)){
    const seen=new Set(), rows=[];
    for(const e of custom){
      if(!e||!Object.hasOwn(MOVES,e.id)||!Number.isInteger(e.lv)||e.lv<1||e.lv>50||seen.has(e.id))continue;
      seen.add(e.id);rows.push({id:e.id,lv:e.lv});
    }
    if(rows.some(e=>e.lv===1))return rows.sort((a,b)=>a.lv-b.lv);
  }
  if (LS_CACHE.has(speciesId)) return LS_CACHE.get(speciesId);
  const sp = SPECIES[speciesId]; if (!sp) return [];
  const isFinal = !sp.evolves.length && (sp.stage > 0 || sp.lineKind === 'S' || sp.lineKind === 'X' || sp.lineKind === 'M');
  const out = new Map(); const add = (id, lv) => { lv = Math.max(1, Math.min(50, lv)); if (!out.has(id) || out.get(id) > lv) out.set(id, lv); };
  const [t1, t2] = sp.types;
  for (const m of byType[t1]) add(m.id, isFinal ? m.lv - 4 : m.lv);
  if (t2) {
    const sorted = [...byType[t2]].sort((a, b) => a.lv - b.lv || a.num - b.num);
    sorted.slice(0, 8).forEach((m) => add(m.id, m.lv + 6));
    const rest = sorted.slice(8);
    const pick = OFFENSIVE.has(sp.archetype) ? rest.filter((m) => m.damaging).sort((a, b) => b.power - a.power || a.num - b.num) : rest.filter((m) => !m.damaging).sort((a, b) => a.lv - b.lv || a.num - b.num);
    (pick.length >= 2 ? pick : rest).slice(0, 2).forEach((m) => add(m.id, m.lv + 6));
  }
  ARCHETYPES[sp.archetype].picks.forEach((n, i) => add(slug(n), ARCHETYPE_PICK_LEVELS[i]));
  if (isFinal) {
    const pool = SIG_POOL[sp.archetype].map(slug).filter((id) => MOVES[id] && !sp.types.includes(MOVES[id].type) && !out.has(id));
    if (pool.length) add(pool[hashSeed(sp.id) % pool.length], sp.lineKind === 'M' || sp.lineKind === 'X' ? 30 : 36);
  }
  // every pet knows at least two moves at level 1
  const list = [...out].map(([id, lv]) => ({ id, lv })).sort((a, b) => a.lv - b.lv || MOVES[a.id].num - MOVES[b.id].num);
  for (let i = 0; i < Math.min(2, list.length); i++) list[i].lv = 1;
  // and at least one damaging move at level 1
  if (!list.some((e) => e.lv === 1 && MOVES[e.id].damaging)) { const d = list.find((e) => MOVES[e.id].damaging); if (d) d.lv = 1; }
  list.sort((a, b) => a.lv - b.lv || MOVES[a.id].num - MOVES[b.id].num);
  LS_CACHE.set(speciesId, list);
  return list;
}
export const movesAt = (speciesId, lvl, tables) => learnset(speciesId,tables).filter((e) => e.lv <= lvl).map((e) => e.id);
export function canLearn(speciesId, moveId, tables) {
  const sp = SPECIES[speciesId], mv = MOVES[moveId]; if (!sp || !mv) return false;
  if (learnset(speciesId,tables).some((e) => e.id === moveId)) return true;
  return sp.types.includes(mv.type) || ARCHETYPES[sp.archetype].picks.map(slug).includes(moveId);
}

// ── default sets ──
const UTILITY_VALUE = { heal: 30, guard: 18, statSelf: 22, status: 24, hazard: 18, screen: 16, weather: 14, ground: 14, tag: 12, decoy: 14, pivot: 12, cure: 8, statFoe: 14, forceOut: 10 };
function moveValue(sp, mv) {
  if (mv.damaging) {
    let v = (mv.power || 70) * (mv.acc == null ? 1.05 : mv.acc / 100);
    if (sp.types.includes(mv.type)) v *= 1.5;
    const ofs = mv.cat === 'S' ? sp.base.mgt : sp.base.flr; v *= 0.5 + ofs / 120;
    if (mv.fx.some((f) => f.p === 'sacrifice')) v *= 0.3;
    if (mv.fx.some((f) => f.p === 'charge')) v *= 0.6;
    if (mv.fx.some((f) => f.p === 'delayedHit')) v *= 0.65;
    if (mv.fx.some((f) => f.p === 'gate')) v *= 0.6;
    if (mv.fx.some((f) => f.p === 'counter')) v *= 0.6;
    return v;
  }
  let v = 0; for (const f of mv.fx) v = Math.max(v, UTILITY_VALUE[f.p] || 6);
  if (mv.fx.some((f) => f.p === 'sacrifice')) v = 5;
  return v * 2.4;
}
export function suggestMoves(speciesId, lvl, seed = 0, tables) {
  if(Array.isArray(tables?.[speciesId])&&tables[speciesId].some(e=>e?.lv===1&&Object.hasOwn(MOVES,e.id)))
    return movesAt(speciesId,lvl,tables).slice(-4);
  const sp = SPECIES[speciesId]; if (!sp) return [];
  const rng = createRng(hashSeed(speciesId + ':' + lvl + ':' + seed));
  const known = movesAt(speciesId, lvl).map((id) => MOVES[id]);
  if (known.length <= 4) return known.map((m) => m.id);
  const scored = known.map((m) => ({ m, v: moveValue(sp, m) * (0.85 + rng() * 0.3) })).sort((a, b) => b.v - a.v);
  const out = [];
  const take = (pred) => { const e = scored.find((x) => !out.includes(x.m.id) && pred(x.m)); if (e) out.push(e.m.id); return !!e; };
  take((m) => m.damaging && m.type === sp.types[0]);
  if (sp.types[1]) take((m) => m.damaging && m.type === sp.types[1]);
  take((m) => m.damaging && !out.some((id) => MOVES[id].type === m.type));
  const attackers = OFFENSIVE.has(sp.archetype);
  if (!attackers) take((m) => !m.damaging);
  take((m) => !m.damaging);
  while (out.length < 4 && take(() => true));
  return out.slice(0, 4);
}

let UID = 0;
export function makePet(opts = {}, seed) {
  const sp = SPECIES[opts.species]; if (!sp) throw new Error('unknown species ' + opts.species);
  const lvl = Math.max(1, Math.min(50, opts.level ?? opts.lvl ?? 5));
  const rng = createRng(hashSeed((seed ?? 0) + ':' + sp.id + ':' + lvl + ':' + (opts.uid || '')));
  const ids = (opts.moves && opts.moves.length ? opts.moves : suggestMoves(sp.id, lvl, seed ?? 0,opts.learnsets)).filter((id) => MOVES[id]).slice(0, 4);
  const rec = {
    uid: opts.uid || 'p' + (hashSeed(sp.id + ':' + (seed ?? 0) + ':' + (++UID)) >>> 0).toString(36),
    species: sp.id, nickname: opts.nickname || '', lvl, xp: 0,
    moves: ids.map((id) => ({ id, pp: MOVES[id].pp })),
    ability: opts.ability && sp.abilities.includes(opts.ability) ? opts.ability : opts.ability && opts.anyAbility ? opts.ability : sp.abilities[rng.int(2)],
    item: opts.item || null, hp: null, status: null,
    upbringing: { fight: 0, spicy: 0, roam: 0, sweet: 0, treats: 0, guard: 0, ...(opts.upbringing || {}) },
    branch: opts.branch || null, shimmer: !!opts.shimmer, met: opts.met || null,
  };
  if (validCall(opts.call)) rec.call=opts.call.slice();
  if (opts.training && opts.training!=='balanced' && Object.hasOwn(STYLES,opts.training)) rec.training=opts.training;
  rec.hp = calcStats(rec).hp;
  return rec;
}
export function healRec(rec) {
  rec.hp = calcStats(rec).hp; rec.status = null;
  for (const m of rec.moves) if (m && typeof m === 'object') m.pp = MOVES[m.id]?.pp ?? m.pp;
  if (rec.moveUses) delete rec.moveUses;
  return rec;
}

const randomItem = (rng) => { const k = ITEM_KINDS[rng.int(ITEM_KINDS.length)]; return k === 'badge' || k === 'wafer' ? k + '_' + TYPE_IDS[rng.int(TYPE_IDS.length)] : k; };
// random team for sims and quick fills: {size, level, pool (species ids), sets:'random'|'suggest', items: 0..1 chance, noStatic}
export function randomTeam(seed, o = {}) {
  const rng = createRng(hashSeed('team:' + seed));
  const size = o.size || 3, level = o.level || 50;
  const pool = o.pool || SPECIES_LIST.filter((s) => (o.noStatic ? !s.static : !s.quest) && (o.finals ? !s.evolves.length : true)).map((s) => s.id);
  const team = []; const used = new Set();
  while (team.length < size && used.size < pool.length) {
    const id = pool[rng.int(pool.length)]; if (used.has(id)) continue; used.add(id);
    let moves;
    if (o.sets === 'suggest') moves = suggestMoves(id, level, rng.int(1e6));
    else {
      const known = movesAt(id, level); const dmg = known.filter((m) => MOVES[m].damaging), oth = known.filter((m) => !MOVES[m].damaging);
      moves = [];
      const pull = (arr) => { const c = arr.filter((m) => !moves.includes(m)); if (c.length) moves.push(c[rng.int(c.length)]); };
      pull(dmg); pull(dmg);
      while (moves.length < Math.min(4, known.length)) pull(known);
    }
    const item = rng() < (o.items ?? 0.7) ? randomItem(rng) : null;
    team.push(makePet({ species: id, level, moves, item, uid: 's' + seed + '_' + team.length }, seed));
  }
  return team;
}
