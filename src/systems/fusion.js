// W6-05 Spell Fusion (stream W6-05). Two different spell casts within the fusion window (1.5 s) fuse into a bonus effect.
// Enabled per level by a `fusion_tome` part (src/franchises/_base/w6_fusion.js), which calls acquireFusion(ctx) when it spawns
// and releaseFusion(ctx) when it is disposed; the system registers itself with ctx.registerSystem (phase 'post', pausable).
//   - listens to ctx.events 'spell' {cast: id}; spell aspects come from the spell record's tags + id + label (aspectsOf), so
//     franchise spells fuse too (e.g. realm_fireball = fire, tide_tidal_wave = water, gloom_moonbeam = shadow + light).
//   - FUSIONS: 29 entries keyed by an aspect pair; first match in table order wins. Effects are built only from existing calls:
//     ctx.combat.explode, actor onHit (element hits), ctx.elements (area / ignite / soak), ctx.weather.push/pop (visual weather),
//     ctx.spawn (helper sprites, coins), ctx.game.heal, particles, camera shake, plus small pooled-geometry glow meshes.
//   - discoveries persist in localStorage 'toybox.fusion.v1' ({v:1, found:{id:count}}); a new one shows a "NEW FUSION!" card once.
//   - emits ctx.events 'fusion' {id, label, isNew, aspects:[a,b], spells:[idA,idB], pos}.
// API: acquireFusion(ctx, {window}) -> sys, releaseFusion(ctx), aspectsOf(rec), findFusion(aspA:Set, aspB:Set), FUSIONS, ASPECTS,
//   loadDiscovered() -> {id:count}, isDiscovered(id), bookData(windowSec) (rows for the HUD tome panel), FUSION_STORE_KEY.
import * as THREE from 'three';
import { getSpell } from './api.js';
import { magicSettings } from '../game/Magic.js';
import { fusionUI } from '../ui/hud/fusion.js';
import { spellMeta, SPELL_META } from './spells.js';

export const FUSION_STORE_KEY = 'toybox.fusion.v1';

// ------------------------------------------------------------------ aspects
export const ASPECTS = {
  fire: { label: 'Fire', color: 0xff7a2a, glyph: '\u{1F525}' },
  ice: { label: 'Ice', color: 0x9fe8ff, glyph: '❄' },
  water: { label: 'Water', color: 0x3aa8ff, glyph: '\u{1F4A7}' },
  shock: { label: 'Shock', color: 0xfff06a, glyph: '⚡' },
  wind: { label: 'Wind', color: 0xb8f5d0, glyph: '\u{1F32A}' },
  earth: { label: 'Earth', color: 0xb08050, glyph: '\u{1FAA8}' },
  light: { label: 'Light', color: 0xffe36b, glyph: '☀' },
  shadow: { label: 'Shadow', color: 0x8a5cff, glyph: '\u{1F319}' },
  blink: { label: 'Blink', color: 0xd88cff, glyph: '✨' },
  summon: { label: 'Summon', color: 0xffc25a, glyph: '\u{1F9DA}' },
  heal: { label: 'Heal', color: 0x6cf08a, glyph: '♥' },
  shield: { label: 'Shield', color: 0x7fd8ff, glyph: '\u{1F6E1}' },
  time: { label: 'Time', color: 0xf0d8a0, glyph: '⌛' },
  nature: { label: 'Nature', color: 0x52d06a, glyph: '\u{1F33F}' },
  gravity: { label: 'Gravity', color: 0xc8a0ff, glyph: '\u{1FA90}' },
  treasure: { label: 'Treasure', color: 0xffd23f, glyph: '\u{1FA99}' },
  arcane: { label: 'Arcane', color: 0xc58cff, glyph: '\u{1F52E}' },
};
const WORDS = {
  fire: 'fire|flame|ember|meteor|solar|heat|lava|burn|blaze|inferno|scorch|pyro|sunlance|cinder|beam_breath|flare',
  ice: 'ice|icy|frost|freez|frozen|snow|blizzard|glacier|avalanche|icicle|cold|chill',
  water: 'water|tide|tidal|wave|rain|monsoon|ink|splash|maelstrom|jet|sea|kraken|soak|wet|fog',
  shock: 'shock|lightning|thunder|zap|emp|electric|circuit|overclock|surge|volt|tesla|static',
  wind: 'wind|gust|tornado|cyclone|dust_devil|devil|sandstorm|breeze|air|whirl|crane|plane|feather|confetti_storm',
  earth: 'earth|quake|earthquake|stone|rock|fossil|stomp|boulder|sand|quicksand|mud|crumb|cookie|tumbleweed|rampage|turf',
  light: 'light(?!n)|star|sun|nova|aurora|glow|holy|radiant|flash|prism|dawn|hearthglow',
  shadow: 'shadow|gloom|ghost|spirit|fear|curse|veil|void|dark|moon|night|wisp|bone|pumpkin|spook',
  blink: 'blink|teleport|swap|wormhole|mirage|warp|portal|dash|veil_step|step',
  summon: 'summon|familiar|sprite|ally|call|golem|swarm|flock|squadron|stampede|helper|decoy|rider|beast|scarab|huddle',
  heal: 'heal|mend|regen|hearth|life|restore|cure',
  shield: 'shield|barrier|aegis|force_field|fortress|guard|protect|paper_wall|stone_wall|wall',
  time: 'time|slow|hourglass|dilation|chrono|clock|rewind',
  nature: 'nature|vine|root|bloom|plant|growth|leaf|flower|tree|primal|grove|garden|sprout|seed|fern|jelly',
  gravity: 'gravity|float|levitat|lift|tractor|lunar|pull|jump|leap|spring|bounce|grow_spurt',
  treasure: 'coin|treasure|gold|loot|magnet|gem',
  arcane: 'magic|arcane|missile|polymorph|sparkle|fold|unfold|hex|rune|mystic',
};
const RX = {}; let rxBuilt = false;
const buildRx = () => { if (rxBuilt) return; rxBuilt = true; for (const k in WORDS) RX[k] = new RegExp('(^|[^a-z])(' + WORDS[k] + ')', 'i'); };
const aspCache = new Map(), warned = new Set();
export function aspectsOf(rec) {
  if (!rec) return new Set();
  const hit = aspCache.get(rec.id); if (hit) return hit;
  buildRx();
  const id = String(rec.id || '').toLowerCase();
  const fr = typeof rec.franchise === 'string' ? rec.franchise.toLowerCase() : '';
  const idCore = fr && id.startsWith(fr + '_') ? id.slice(fr.length + 1) : id;
  const tags = Array.isArray(rec.tags) ? rec.tags.filter((t) => typeof t === 'string' && t.toLowerCase() !== fr) : [];
  const text = ' ' + [idCore, String(rec.label || '').toLowerCase().replace(/\s+/g, '_'), ...tags].join(' ').toLowerCase() + ' ';
  const out = new Set();
  // W3-12 (B4): declared aspects win (rec.aspects or the SPELL_META table); the word regex is only a fallback, with a warning
  const decl = Array.isArray(rec.aspects) && rec.aspects.length ? rec.aspects : (SPELL_META[rec.id]?.aspects || null);
  if (decl && decl.length) { for (const a of decl) if (ASPECTS[a]) out.add(a); if (typeof rec.element === 'string' && ASPECTS[rec.element]) out.add(rec.element); if (out.size) { aspCache.set(rec.id, out); return out; } }
  if (!warned.has(rec.id)) { warned.add(rec.id); try { console.warn(`[fusion] ${rec.id}: no declared aspects, guessing from its name`); } catch (e) {} }
  if (typeof rec.element === 'string' && ASPECTS[rec.element]) out.add(rec.element);
  for (const k in RX) if (RX[k].test(text)) out.add(k);
  if (!out.size) out.add('arcane');
  aspCache.set(rec.id, out);
  return out;
}

// ------------------------------------------------------------------ persistence
let found = null;
export function loadDiscovered() {
  if (found) return found;
  found = {};
  try { const raw = globalThis.localStorage?.getItem(FUSION_STORE_KEY); const o = raw ? JSON.parse(raw) : null; if (o && typeof o.found === 'object' && o.found) for (const k in o.found) if (Number.isFinite(+o.found[k])) found[k] = +o.found[k]; } catch (e) {}
  return found;
}
const saveDiscovered = () => { try { globalThis.localStorage?.setItem(FUSION_STORE_KEY, JSON.stringify({ v: 1, found: loadDiscovered() })); } catch (e) {} };
export const isDiscovered = (id) => (loadDiscovered()[id] || 0) > 0;

// ------------------------------------------------------------------ shared geometry (lazy)
const G = {};
const geo = (name, make) => { let g = G[name]; if (!g) { g = make(); g.userData.shared = true; G[name] = g; } return g; };
const ringGeo = () => geo('ring', () => { const g = new THREE.TorusGeometry(1, 0.07, 6, 48); g.rotateX(Math.PI / 2); return g; });
const sphGeo = () => geo('sph', () => new THREE.SphereGeometry(1, 20, 14));
const cylGeo = () => geo('cyl', () => { const g = new THREE.CylinderGeometry(1, 1, 1, 14, 1, true); g.translate(0, 0.5, 0); return g; });
const coneGeo = () => geo('cone', () => { const g = new THREE.ConeGeometry(1, 1, 7); g.translate(0, 0.5, 0); return g; });
const boltGeo = () => geo('bolt', () => new THREE.CylinderGeometry(1, 1, 1, 5));
const icoGeo = () => geo('ico', () => new THREE.IcosahedronGeometry(1, 0));

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3();
const UPV = new THREE.Vector3(0, 1, 0);
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const isFoe = (e) => {
  if (!e || !e.isActor || e.dead || e.dying || e.alive === false) return false;
  if (e.isProp || e.isProjectile || e.friendly || e.isSummon || e.isPal || e.isMount || e.isCraft || e.mountable || e.isTarget || e.isPin || e.isPlayer) return false;
  return !!(e.isEnemy || e.def?.category === 'enemies');
};

// ------------------------------------------------------------------ the fusion table
// run(H, c): H = helper toolkit (below), c = {p, at (target on the ground), from (player chest), dir (flat aim), now}
const F = (a, b, id, label, color, desc, run) => ({ id, label, a, b, color, desc, run });
export const FUSIONS = [
  F('fire', 'wind', 'firestorm', 'Firestorm', 0xff6a1a, 'A roaring fire tornado sweeps forward, setting foes ablaze.', (H, c) => {
    const s = c.p.pos.clone().addScaledVector(c.dir, 1.5), e = c.at.clone(); s.y = e.y = Math.min(s.y, e.y);
    if (s.distanceTo(e) < 6) e.copy(s).addScaledVector(c.dir, 9);
    const vx = H.vortex(0xff7a2a, 1.6, 4.5), pos = V(), seen = new Map();
    H.fx(3.2, (dt, k, fx) => {
      pos.lerpVectors(s, e, Math.min(1, k * 1.15)); vx.position.copy(pos); vx.rotation.y += dt * 9; vx.scale.setScalar(k > 0.85 ? Math.max(0.05, (1 - k) / 0.15) : Math.min(1, k * 6));
      if ((fx.acc = (fx.acc || 0) + dt) > 0.12) { fx.acc = 0; H.burst('fire', _a.set(pos.x, pos.y + Math.random() * 4, pos.z), { count: 3, size: 0.9 }); H.burst('wind', _b.set(pos.x, pos.y + 1, pos.z), { dir: [c.dir.x, 0.4, c.dir.z], count: 1 }); }
      for (const f of H.foes(pos, 2.6)) { if ((seen.get(f) ?? -9) > fx.t - 0.45) continue; seen.set(f, fx.t); H.hit(f, { el: 'fire', dmg: 1, from: pos, knock: 3, lift: 6 }); H.ignite(f, 4); }
      if ((fx.sc = (fx.sc || 0) + dt) > 0.35) { fx.sc = 0; H.elArea(pos, 2.6, 'fire'); }
    }, null, [vx]);
    H.sound('whoosh', s, { pitch: 0.6 }); H.sound('fire', s);
  }),
  F('fire', 'ice', 'steam_blast', 'Steam Blast', 0xeef6ff, 'Fire meets frost: a scalding cloud bursts out and stuns everything around.', (H, c) => {
    const at = c.at; H.dome(at, 0xeef6ff, 5, 0.9, 0.35); H.ring(at, 0xffffff, 0.5, 6.5, 0.6);
    for (let i = 0; i < 6; i++) H.burst('steam', _a.set(at.x + (Math.random() - 0.5) * 6, at.y + 0.5 + Math.random() * 2, at.z + (Math.random() - 0.5) * 6), { count: 6 });
    H.burst('smoke', _a.copy(at).setY(at.y + 1), { count: 18, color: 0xffffff, speed: 2 });
    for (const f of H.foes(at, 5.5)) { H.hit(f, { el: 'water', dmg: 2, from: at, knock: 12, lift: 7 }); H.stun(f, 1.8); }
    H.sound('fire', at, { pitch: 1.8 }); H.sound('explode', at, { pitch: 1.4, volume: 0.7 }); H.shake(0.3, 260);
  }),
  F('fire', 'water', 'geyser', 'Scald Geyser', 0x8fe0ff, 'Boiling geysers erupt under your foes and launch them sky-high.', (H, c) => {
    const pts = H.spots(c.at, 3, 3.2);
    pts.forEach((pt, i) => H.later(0.18 * i, () => {
      H.beam(pt, 0xbfeaff, 7, 0.9, 0.8); H.burst('splash', _a.copy(pt).setY(pt.y + 0.3), { count: 22, speed: 3 }); H.burst('steam', _a.copy(pt).setY(pt.y + 2), { count: 10 });
      for (const f of H.foes(pt, 2.4)) { H.hit(f, { el: 'water', dmg: 2, from: pt, knock: 2, lift: 14 }); H.soak(f); }
      H.sound('splash', pt, { pitch: 0.7 }); H.shake(0.15, 140);
    }));
  }),
  F('fire', 'shock', 'plasma_orb', 'Plasma Orb', 0xff8ae0, 'A crackling plasma orb rolls forward, zapping every foe it passes.', (H, c) => {
    const s = c.from.clone().addScaledVector(c.dir, 1.2), orb = H.orb(0xff8ae0, 0.6), core = H.orb(0xffffff, 0.32), pos = V(), seen = new Map();
    H.fx(2.6, (dt, k, fx) => {
      pos.copy(s).addScaledVector(c.dir, k * 16); orb.position.copy(pos); core.position.copy(pos); const pul = 1 + Math.sin(fx.t * 30) * 0.12; orb.scale.setScalar(0.6 * pul); core.scale.setScalar(0.32 / pul);
      if ((fx.acc = (fx.acc || 0) + dt) > 0.09) { fx.acc = 0; H.burst('shock', pos, { count: 2, color: 0xff8ae0 }); }
      for (const f of H.foes(pos, 4)) { if ((seen.get(f) ?? -9) > fx.t - 0.4) continue; seen.set(f, fx.t); H.zap(pos, H.center(f, _c), 0xff8ae0); H.hit(f, { el: 'shock', dmg: 1, from: pos, knock: 3 }); H.ignite(f, 2); }
    }, (fx, cancelled) => { if (!cancelled) H.boom(pos, 3, 2); }, [orb, core]);
    H.sound('zap', s, { pitch: 0.7 }); H.sound('fire', s, { pitch: 0.8 });
  }),
  F('fire', 'earth', 'meteor_fall', 'Meteor Fall', 0xff5a1a, 'Molten rocks rain down around your target.', (H, c) => {
    const pts = H.spots(c.at, 5, 4.5);
    pts.forEach((pt, i) => {
      const rock = H.rock(0xff6a1a, 0.7), sx = pt.x - c.dir.x * 6, sz = pt.z - c.dir.z * 6; H.ring(pt, 0xff4d2a, 1.6, 1.6, 0.35 + i * 0.28, { op: 0.6 });
      H.fx(0.35 + i * 0.28, (dt, k) => { rock.position.set(sx + (pt.x - sx) * k, pt.y + 18 * (1 - k), sz + (pt.z - sz) * k); rock.rotation.x += dt * 8; rock.rotation.z += dt * 5; if (Math.random() < 0.5) H.burst('fire', rock.position, { count: 1, size: 0.8 }); },
        (fx, cancelled) => { if (!cancelled) { H.boom(pt, 2.8, 3); H.burst('debris', pt, { count: 10, color: 0x6a4a3a }); } }, [rock]);
    });
    H.sound('whoosh', c.at, { pitch: 0.5 });
  }),
  F('fire', 'shield', 'flame_aegis', 'Flame Aegis', 0xff9a3a, 'Three fireballs orbit you for 8 s, burning anything that comes close.', (H, c) => {
    const orbs = [0, 1, 2].map(() => H.orb(0xff7a2a, 0.34)), ring = H.ringObj(0xffb347, 2.1, 0.7), seen = new Map();
    H.fx(8, (dt, k, fx) => {
      const p = c.p; if (!p?.pos) return; const sc = k > 0.94 ? (1 - k) / 0.06 : Math.min(1, fx.t * 4);
      ring.position.set(p.pos.x, p.pos.y + 0.9, p.pos.z); ring.scale.setScalar(2.1 * sc); ring.rotation.y += dt * 2;
      orbs.forEach((o, i) => { const a = fx.t * 4 + (i * Math.PI * 2) / 3; o.position.set(p.pos.x + Math.cos(a) * 2.1, p.pos.y + 1 + Math.sin(fx.t * 6 + i) * 0.2, p.pos.z + Math.sin(a) * 2.1); o.scale.setScalar(0.34 * sc);
        if (Math.random() < 0.25) H.burst('fire', o.position, { count: 1, size: 0.6 });
        for (const f of H.foes(o.position, 1.1)) { if ((seen.get(f) ?? -9) > fx.t - 0.6) continue; seen.set(f, fx.t); H.hit(f, { el: 'fire', dmg: 1, from: p.pos, knock: 8, lift: 4 }); H.ignite(f, 3); }
      });
    }, null, [...orbs, ring], 'aegis');
    H.sound('fire', c.p.pos); H.sound('powerup', c.p.pos, { pitch: 0.8 });
  }),
  F('fire', 'nature', 'wildfire', 'Wildfire', 0xff8a1a, 'A ring of flame races outward, igniting foes and anything that burns.', (H, c) => {
    const at = c.p.pos.clone(), r = H.ringObj(0xff7a2a, 1, 1), seen = new Set();
    H.fx(1.4, (dt, k, fx) => {
      const R = 0.5 + k * 9; r.position.set(at.x, at.y + 0.2, at.z); r.scale.set(R, 4 * (1 - k) + 1, R);
      if ((fx.acc = (fx.acc || 0) + dt) > 0.05) { fx.acc = 0; const a = Math.random() * 6.283; H.burst('fire', _a.set(at.x + Math.cos(a) * R, at.y + 0.3, at.z + Math.sin(a) * R), { count: 3 }); }
      for (const f of H.foes(at, R)) { if (seen.has(f)) continue; seen.add(f); H.hit(f, { el: 'fire', dmg: 1, from: at, knock: 6 }); H.ignite(f, 6); }
    }, null, [r]);
    H.elArea(at, 9, 'fire'); H.sound('fire', at, { volume: 1 }); H.sound('whoosh', at, { pitch: 0.7 });
  }),
  F('fire', 'blink', 'comet_dash', 'Comet Dash', 0xffb347, 'You land like a comet: a blast at your feet and a trail of fire behind.', (H, c) => {
    const at = c.p.pos.clone(); H.boom(at, 3.6, 2); H.ring(at, 0xffb347, 0.5, 5, 0.5); H.beam(at, 0xffd27a, 9, 1.2, 0.4);
    for (let i = 1; i <= 4; i++) { const pt = at.clone().addScaledVector(c.dir, -i * 1.6); H.later(i * 0.08, () => { H.burst('fire', pt, { count: 8 }); H.elArea(pt, 1.6, 'fire'); for (const f of H.foes(pt, 1.6)) H.ignite(f, 4); }); }
  }),
  F('ice', 'water', 'glacier_bloom', 'Glacier Bloom', 0x9fe8ff, 'Ice spikes burst from the ground and freeze everything in reach.', (H, c) => {
    const at = c.at, spikes = [];
    for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283, rr = 1.6 + (i % 3) * 1.4; const s = H.spike(0xbfeaff, 0.45, 2 + (i % 2)); s.position.set(at.x + Math.cos(a) * rr, at.y, at.z + Math.sin(a) * rr); s.rotation.set(Math.sin(a) * 0.3, 0, -Math.cos(a) * 0.3); spikes.push(s); }
    H.fx(2.2, (dt, k) => { const s = k < 0.12 ? k / 0.12 : k > 0.85 ? (1 - k) / 0.15 : 1; for (const m of spikes) m.scale.y = Math.max(0.01, s) * m.userData.h; }, null, spikes);
    H.ring(at, 0xdff8ff, 0.5, 6, 0.5); H.burst('ice', _a.copy(at).setY(at.y + 1), { count: 30, speed: 3 });
    for (const f of H.foes(at, 6)) { H.hit(f, { el: 'ice', dmg: 1, from: at, knock: 0 }); H.freeze(f, 6); }
    H.elArea(at, 6, 'ice'); H.weather('snow', 4); H.sound('freeze', at, { pitch: 0.8 }); H.sound('crack', at); H.shake(0.2, 200);
  }),
  F('ice', 'wind', 'blizzard', 'Blizzard', 0xdff8ff, 'A howling snowstorm swirls around you, chilling and freezing foes.', (H, c) => {
    const vx = H.vortex(0xdff8ff, 6.5, 2.2); H.weather('snow', 6);
    H.fx(5, (dt, k, fx) => {
      const p = c.p; if (!p?.pos) return; vx.position.set(p.pos.x, p.pos.y, p.pos.z); vx.rotation.y -= dt * 3; vx.scale.setScalar(k > 0.9 ? (1 - k) / 0.1 : Math.min(1, fx.t * 3));
      if ((fx.acc = (fx.acc || 0) + dt) > 0.1) { fx.acc = 0; const a = Math.random() * 6.283, r = 2 + Math.random() * 5; H.burst('snowpuff', _a.set(p.pos.x + Math.cos(a) * r, p.pos.y + 0.5 + Math.random() * 2, p.pos.z + Math.sin(a) * r), { count: 2 }); }
      if ((fx.tick = (fx.tick || 0) + dt) > 0.6) { fx.tick = 0; for (const f of H.foes(p.pos, 7)) { H.hit(f, { el: 'ice', dmg: 1, from: p.pos, knock: 4 }); if (Math.random() < 0.4) H.freeze(f, 3); } }
    }, null, [vx], 'blizzard');
    H.sound('whoosh', c.p.pos, { pitch: 0.5 }); H.sound('freeze', c.p.pos);
  }),
  F('ice', 'shock', 'crystal_shatter', 'Crystal Shatter', 0xc8f4ff, 'Foes are frozen in crystal, then lightning shatters them for big damage.', (H, c) => {
    const list = H.foes(c.at, 7).slice(0, 8);
    for (const f of list) { H.freeze(f, 1); H.burst('ice', H.center(f, _a), { count: 10 }); }
    H.ring(c.at, 0xc8f4ff, 0.5, 7, 0.5);
    H.later(0.55, () => { let prev = c.from.clone(); for (const f of list) { if (f.dead) continue; const cp = H.center(f, V()); H.zap(prev, cp, 0xfff06a); H.hit(f, { el: 'shock', dmg: 3, from: prev, knock: 6, lift: 4 }); H.burst('debris', cp, { count: 8, color: 0xbfeaff }); prev = cp; } H.sound('crack', c.at, { pitch: 1.3 }); H.sound('zap', c.at); H.shake(0.25, 200); });
    H.sound('freeze', c.at, { pitch: 1.4 });
  }),
  F('ice', 'time', 'frozen_moment', 'Frozen Moment', 0xbfe0ff, 'Time stops: every foe nearby freezes solid for 6 s.', (H, c) => {
    const at = c.p.pos; H.dome(at, 0xbfe0ff, 14, 1.2, 0.18); H.ring(at, 0xffffff, 1, 14, 0.8);
    for (const f of H.foes(at, 14)) { H.freeze(f, 6); H.burst('ice', H.center(f, _a), { count: 8 }); }
    H.sound('freeze', at, { pitch: 0.6 }); H.sound('clang', at, { pitch: 0.5 });
  }),
  F('shock', 'water', 'storm_surge', 'Storm Surge', 0x6fd0ff, 'A wave soaks every foe, then lightning arcs through all of them.', (H, c) => {
    const at = c.at, r = H.ringObj(0x3aa8ff, 1, 1), soaked = [];
    H.fx(0.7, (dt, k) => { const R = 0.5 + k * 7.5; r.position.set(at.x, at.y + 0.15, at.z); r.scale.set(R, 3 * (1 - k) + 1, R); if (Math.random() < 0.6) { const a = Math.random() * 6.283; H.burst('splash', _a.set(at.x + Math.cos(a) * R, at.y + 0.2, at.z + Math.sin(a) * R), { count: 3 }); } }, null, [r]);
    for (const f of H.foes(at, 8)) { H.soak(f); soaked.push(f); }
    H.weather('rain', 4);
    H.later(0.75, () => { let prev = null; for (const f of soaked.slice(0, 10)) { if (f.dead) continue; const cp = H.center(f, V()); H.zap(prev || _d.set(cp.x, cp.y + 14, cp.z).clone(), cp, 0x9fe8ff); H.hit(f, { el: 'shock', dmg: 2, from: cp, knock: 4 }); H.stun(f, 1.2); prev = cp; } H.sound('zap', at, { volume: 1 }); H.shake(0.25, 220); });
    H.sound('splash', at, { pitch: 0.6 });
  }),
  F('shock', 'wind', 'thunderstorm', 'Thunderstorm', 0xfff06a, 'Storm clouds gather and lightning strikes up to 8 foes around you.', (H, c) => {
    H.weather('rain', 5); const p = c.p; let n = 0;
    H.fx(4, (dt, k, fx) => {
      if ((fx.acc = (fx.acc || 0) + dt) < 0.45 || n >= 8 || !p?.pos) return; fx.acc = 0;
      const list = H.foes(p.pos, 16); if (!list.length) return; const f = list[(Math.random() * list.length) | 0]; n++;
      const cp = H.center(f, V()); H.zap(_d.set(cp.x + (Math.random() - 0.5) * 3, cp.y + 18, cp.z + (Math.random() - 0.5) * 3).clone(), cp, 0xfff6a0, 0.12);
      H.burst('lightning', _a.copy(f.pos), {}); H.hit(f, { el: 'shock', dmg: 2, from: cp, knock: 5, lift: 4 }); H.stun(f, 0.8); H.sound('zap', cp); H.sound('explode', cp, { pitch: 0.5, volume: 0.6 }); H.shake(0.2, 160);
    });
    H.sound('whoosh', p.pos, { pitch: 0.4 });
  }),
  F('shock', 'earth', 'fault_line', 'Fault Line', 0xffe14a, 'The ground cracks open in a line of crackling eruptions.', (H, c) => {
    const s = c.p.pos.clone();
    for (let i = 1; i <= 7; i++) { const pt = s.clone().addScaledVector(c.dir, i * 1.8); H.later(i * 0.07, () => {
      H.ground(pt); H.spikeBurst(pt, 0xb08050, 3); H.burst('shock', _a.copy(pt).setY(pt.y + 0.6), { count: 6 }); H.burst('debris', pt, { count: 5, color: 0x8a6a4a });
      for (const f of H.foes(pt, 1.9)) { H.hit(f, { el: 'shock', dmg: 2, from: pt, knock: 3, lift: 8 }); H.stun(f, 1); }
      if (i % 2) H.sound('pound', pt, { pitch: 1.2, volume: 0.6 });
    }); }
    H.shake(0.3, 400); H.sound('zap', s, { pitch: 0.6 });
  }),
  F('water', 'wind', 'typhoon', 'Typhoon', 0x3aa8ff, 'A water spout drags foes in, then flings them skyward.', (H, c) => {
    const at = c.at, vx = H.vortex(0x6fd0ff, 2.2, 6);
    H.fx(2.4, (dt, k, fx) => {
      vx.position.copy(at); vx.rotation.y += dt * 10; vx.scale.setScalar(k > 0.85 ? (1 - k) / 0.15 : Math.min(1, fx.t * 4));
      H.pull(at, 9, 14, dt); if (Math.random() < 0.5) H.burst('splash', _a.set(at.x + (Math.random() - 0.5) * 3, at.y + Math.random() * 5, at.z + (Math.random() - 0.5) * 3), { count: 2 });
    }, (fx, cancelled) => { if (cancelled) return; for (const f of H.foes(at, 4)) { H.hit(f, { el: 'water', dmg: 2, from: at, knock: 9, lift: 15 }); H.soak(f); } H.burst('splash', _a.copy(at).setY(at.y + 1), { count: 30, speed: 4 }); H.sound('splash', at, { pitch: 0.5 }); }, [vx]);
    H.weather('rain', 3); H.sound('whoosh', at, { pitch: 0.5 });
  }),
  F('water', 'earth', 'mudslide', 'Mudslide', 0x8a6a3a, 'A wall of mud rolls forward, knocking foes over and bogging them down.', (H, c) => {
    const s = c.p.pos.clone().addScaledVector(c.dir, 1), wall = H.rock(0x8a6a3a, 1.2), pos = V(), seen = new Set();
    H.fx(1.6, (dt, k, fx) => {
      pos.copy(s).addScaledVector(c.dir, k * 13); wall.position.set(pos.x, pos.y + 0.6, pos.z); wall.scale.set(2.4, 1 + Math.sin(fx.t * 18) * 0.15, 1.2); wall.rotation.y = Math.atan2(c.dir.x, c.dir.z);
      if ((fx.acc = (fx.acc || 0) + dt) > 0.06) { fx.acc = 0; H.burst('debris', pos, { count: 2, color: 0x6a4a2a }); H.burst('splash', pos, { count: 2, color: 0x9a7a4a }); }
      for (const f of H.foes(pos, 2.6)) { if (seen.has(f)) continue; seen.add(f); H.hit(f, { el: 'water', dmg: 2, from: pos, knock: 12, lift: 3 }); H.soak(f); H.stun(f, 1.6); }
    }, null, [wall]);
    H.sound('splash', s, { pitch: 0.5 }); H.sound('pound', s, { pitch: 0.7 }); H.shake(0.2, 500);
  }),
  F('water', 'nature', 'tidal_bloom', 'Tidal Bloom', 0x52d0a0, 'Rain-fed roots grab nearby foes, and you recover a heart.', (H, c) => {
    const at = c.p.pos; H.heal(1); H.ring(at, 0x52d06a, 0.5, 7, 0.7); H.burst('leaf', _a.copy(at).setY(at.y + 1), { count: 20 });
    for (const f of H.foes(at, 7)) { H.spikeBurst(f.pos, 0x4aa04a, 4); H.stun(f, 3); H.soak(f); H.hit(f, { el: 'water', dmg: 1, from: at, knock: 0 }); }
    H.sound('heal', at); H.sound('splash', at, { pitch: 1.3 });
  }),
  F('gravity', 'earth', 'gravity_well', 'Gravity Well', 0xa070ff, 'Foes are sucked into a dark well, then slammed into the ground.', (H, c) => {
    const at = c.at, core = H.orb(0x2a1a4a, 0.8), halo = H.ringObj(0xa070ff, 2, 1);
    H.fx(1.6, (dt, k, fx) => { core.position.set(at.x, at.y + 1.4, at.z); core.scale.setScalar(0.8 + Math.sin(fx.t * 20) * 0.1); halo.position.copy(core.position); halo.scale.setScalar(4 * (1 - k) + 0.6); halo.rotation.x += dt * 3; H.pull(at, 10, 20, dt); if (Math.random() < 0.4) H.burst('magic', _a.set(at.x + (Math.random() - 0.5) * 8, at.y + 1, at.z + (Math.random() - 0.5) * 8), { count: 1, color: 0xa070ff }); },
      (fx, cancelled) => { if (cancelled) return; for (const f of H.foes(at, 4)) H.hit(f, { el: 'magic', dmg: 3, from: at, knock: 4, lift: 2 }); H.ring(at, 0xa070ff, 0.5, 6, 0.5); H.spikeBurst(at, 0x8a6a4a, 8); H.burst('debris', at, { count: 18, color: 0x7a5a3a }); H.sound('pound', at, { pitch: 0.6 }); H.shake(0.45, 320); }, [core, halo]);
    H.sound('whoosh', at, { pitch: 0.3 });
  }),
  F('light', 'gravity', 'starfall', 'Starfall', 0xffe14a, 'Stars are pulled out of the sky and crash down on your foes.', (H, c) => {
    const list = H.foes(c.at, 12); const pts = list.length ? list.slice(0, 6).map((f) => f.pos.clone()) : H.spots(c.at, 5, 4);
    pts.forEach((pt, i) => { const st = H.star(0xffe14a); const t = 0.4 + i * 0.15;
      H.fx(t, (dt, k) => { st.position.set(pt.x, pt.y + 16 * (1 - k * k), pt.z); st.rotation.y += dt * 12; if (Math.random() < 0.6) H.burst('sparkle', st.position, { count: 1, color: 0xffe14a }); },
        (fx, cancelled) => { if (cancelled) return; H.ring(pt, 0xffe14a, 0.3, 3, 0.35); H.burst('star', _a.copy(pt).setY(pt.y + 0.5), { count: 8 }); for (const f of H.foes(pt, 2.4)) H.hit(f, { el: 'magic', dmg: 3, from: pt, knock: 6, lift: 6 }); H.sound('star', pt, { pitch: 0.8 + Math.random() * 0.4 }); }, [st]); });
  }),
  F('light', 'heal', 'dawnburst', 'Dawnburst', 0xffe36b, 'A pillar of dawn heals you and scorches every foe around.', (H, c) => {
    const at = c.p.pos; H.heal(1); H.beam(at, 0xfff2b0, 14, 1.4, 1); H.ring(at, 0xffe36b, 0.5, 8, 0.7); H.dome(at, 0xfff2b0, 8, 0.7, 0.2);
    H.burst('sparkle', _a.copy(at).setY(at.y + 1), { count: 30, color: 0xffe36b, speed: 3 });
    for (const f of H.foes(at, 8)) H.hit(f, { el: 'magic', dmg: 2, from: at, knock: 8, lift: 4 });
    H.sound('heal', at); H.sound('powerup', at, { pitch: 1.2 });
  }),
  F('light', 'shadow', 'eclipse', 'Eclipse', 0xc8a0ff, 'Darkness swallows the area, then breaks in a blinding burst.', (H, c) => {
    const at = c.at.clone(); const d = H.domeObj(0x1a1030, 0.75);
    H.fx(1.1, (dt, k) => { d.position.set(at.x, at.y, at.z); d.scale.setScalar(Math.max(0.1, Math.min(1, k * 3)) * 8 * (1 - Math.max(0, k - 0.85) * 4)); if (Math.random() < 0.5) H.burst('magic', _a.set(at.x + (Math.random() - 0.5) * 10, at.y + Math.random() * 4, at.z + (Math.random() - 0.5) * 10), { count: 1, color: 0x8a5cff }); for (const f of H.foes(at, 8)) H.stun(f, 0.3); },
      (fx, cancelled) => { if (cancelled) return; H.dome(at, 0xffffff, 9, 0.35, 0.45); H.ring(at, 0xffe36b, 1, 10, 0.5); H.burst('star', _a.copy(at).setY(at.y + 1), { count: 20, speed: 3 }); for (const f of H.foes(at, 9)) H.hit(f, { el: 'magic', dmg: 3, from: at, knock: 10, lift: 5 }); H.sound('explode', at, { pitch: 1.5 }); H.sound('star', at); H.shake(0.35, 280); }, [d]);
    H.sound('whoosh', at, { pitch: 0.3, volume: 0.8 });
  }),
  F('blink', 'summon', 'echo_army', 'Echo Army', 0xffc25a, 'Three echo sprites join you, and foes nearby are dazed by the flash.', (H, c) => {
    const at = c.p.pos; H.ring(at, 0xd88cff, 0.5, 5, 0.5); H.burst('magic', _a.copy(at).setY(at.y + 1), { count: 20, color: 0xd88cff });
    for (let i = 0; i < 3; i++) { const a = (i / 3) * 6.283; H.spawn('magic_helper_sprite', [at.x + Math.cos(a) * 1.5, at.y + 2, at.z + Math.sin(a) * 1.5], { life: 16, slot: i }); }
    for (const f of H.foes(at, 6)) H.stun(f, 1.5);
    H.sound('cast', at, { pitch: 1.4 }); H.sound('cheer', at, { volume: 0.4 });
  }),
  F('blink', 'shield', 'phase_shift', 'Phase Shift', 0xd8b0ff, 'You phase out of reality: 3 s of invulnerability and a shockwave.', (H, c) => {
    const at = c.p.pos; H.iframes(3); H.dome(at, 0xd8b0ff, 2.2, 0.6, 0.35); H.ring(at, 0xd8b0ff, 0.5, 5, 0.45);
    for (const f of H.foes(at, 5)) H.hit(f, { el: 'magic', dmg: 1, from: at, knock: 14, lift: 5 });
    const g = H.domeObj(0xd8b0ff, 0.22); H.fx(3, (dt, k, fx) => { const p = c.p; if (!p?.pos) return; g.position.set(p.pos.x, p.pos.y + 0.9, p.pos.z); g.scale.setScalar(1.25 + Math.sin(fx.t * 10) * 0.08); g.visible = k < 0.75 || Math.sin(fx.t * 40) > 0; }, null, [g]);
    H.sound('whoosh', at, { pitch: 1.6 }); H.sound('powerup', at, { pitch: 1.5 });
  }),
  F('heal', 'shield', 'sanctuary', 'Sanctuary', 0x9ff0c0, 'A holy dome heals you, shields you briefly and pushes foes out.', (H, c) => {
    const at = c.p.pos.clone(); H.heal(1); H.iframes(2); const d = H.domeObj(0x9ff0c0, 0.25);
    H.fx(2.5, (dt, k) => { d.position.copy(at); d.scale.setScalar(4 * Math.min(1, k * 6) * (k > 0.9 ? (1 - k) / 0.1 : 1)); for (const f of H.foes(at, 4)) { _a.subVectors(f.pos, at).setY(0); if (_a.lengthSq() < 1e-4) _a.set(1, 0, 0); _a.normalize(); if (f.body?.vel && !f.heavy) { f.body.vel.x += _a.x * 30 * dt; f.body.vel.z += _a.z * 30 * dt; } } }, null, [d]);
    H.burst('sparkle', _a.copy(at).setY(at.y + 1), { count: 24, color: 0x9ff0c0 }); H.sound('heal', at); H.sound('clang', at, { pitch: 1.6, volume: 0.5 });
  }),
  F('heal', 'time', 'second_wind', 'Second Wind', 0xf0e0a0, 'Time rewinds your wounds: two hearts back and a burst of mana.', (H, c) => {
    const at = c.p.pos; H.heal(2); H.mana(40); H.ring(at, 0xf0e0a0, 3, 0.3, 0.6); H.beam(at, 0x6cf08a, 6, 0.8, 0.6);
    H.burst('sparkle', _a.copy(at).setY(at.y + 1), { count: 26, color: 0x6cf08a }); H.sound('oneup', at); H.sound('heal', at, { pitch: 0.8 });
  }),
  F('treasure', 'light', 'lucky_star', 'Lucky Star', 0xffd23f, 'A lucky star pops a ring of coins around you.', (H, c) => {
    const at = c.p.pos; H.beam(at, 0xffd23f, 8, 0.8, 0.6); H.burst('star', _a.copy(at).setY(at.y + 2), { count: 16 });
    for (let i = 0; i < 10; i++) { const a = (i / 10) * 6.283; H.later(i * 0.05, () => { const pt = [at.x + Math.cos(a) * 3, at.y + 0.6, at.z + Math.sin(a) * 3]; H.spawn('coin', pt, {}); H.burst('sparkle', _a.set(pt[0], pt[1] + 0.4, pt[2]), { count: 4, color: 0xffd23f }); }); }
    H.sound('coin', at, { pitch: 1.3 }); H.sound('cheer', at, { volume: 0.5 });
  }),
  F('earth', 'time', 'fossil_lock', 'Fossil Lock', 0xc8a070, 'Foes turn to stone for 8 s, and take a crack when they wake.', (H, c) => {
    const list = H.foes(c.at, 9); H.ring(c.at, 0xc8a070, 0.5, 9, 0.6);
    for (const f of list) { H.freeze(f, 8); H.burst('debris', H.center(f, _a), { count: 8, color: 0xa08060 }); }
    H.later(8, () => { for (const f of list) if (!f.dead) H.hit(f, { el: 'magic', dmg: 2, from: f.pos, knock: 2 }); });
    H.sound('crack', c.at, { pitch: 0.6 }); H.sound('pound', c.at, { pitch: 0.5 });
  }),
  F('arcane', 'arcane', 'prism_burst', 'Prism Burst', 0xc58cff, 'Two arcane spells refract into a rainbow nova.', (H, c) => {
    const at = c.p.pos, cols = [0xff5a5a, 0xffb347, 0xffe14a, 0x52d06a, 0x4d8dff, 0xc58cff];
    cols.forEach((col, i) => H.later(i * 0.06, () => H.ring(at, col, 0.5, 4 + i * 0.9, 0.5)));
    H.burst('confetti', _a.copy(at).setY(at.y + 1.5), { count: 30 });
    for (const f of H.foes(at, 9)) H.hit(f, { el: 'magic', dmg: 2, from: at, knock: 8, lift: 4 });
    H.sound('confetti', at); H.sound('cast', at, { pitch: 0.7 });
  }),
  // ---------------------------------------------------------------- W3-12 (B4): 43 more pair recipes (72 total)
  F('fire', 'light', 'sunflare', 'Sunflare', 0xfff0a0, 'A blinding flash: every burning thing nearby bursts.', (H, c) => {
    const at = c.p.pos; H.ring(at, 0xfff0a0, 0.5, 8, 0.5); H.beam(at, 0xfff6c8, 5, 1.2, 0.4);
    for (const f of H.foes(at, 9)) { H.st(f, 'dazzled', 3); if (f._es?.burn > 0) { H.boom(H.center(f, _a).clone(), 2.2, 2); f._es.burn = 0; } }
    H.sound('explode', at, { pitch: 1.4 });
  }),
  F('fire', 'shadow', 'black_flame', 'Black Flame', 0x5a2a6a, 'Dark fire that lights nothing and burns ghosts x3.', (H, c) => {
    H.ring(c.at, 0x5a2a6a, 0.4, 4, 0.5);
    for (const f of H.foes(c.at, 5)) { const g = H.ctx.elements?.materialOf?.(f) === 'ghost'; H.hit(f, { el: 'shadow', dmg: g ? 4.5 : 1.5, from: c.at, knock: 3 }); H.ignite(f, 5); }
    H.burst('smoke', _a.copy(c.at).setY(c.at.y + 0.6), { count: 20, color: 0x2a1030 }); H.sound('fire', c.at, { pitch: 0.5 });
  }),
  F('fire', 'gravity', 'magma_bob', 'Magma Bob', 0xff5a1a, 'A floating lava blob drifts to the aim point, dripping flame.', (H, c) => {
    const o = H.orb(0xff5a1a, 0.7), from = c.from.clone(), to = c.at.clone().setY(c.at.y + 2);
    H.fx(3, (dt, k, e) => { o.position.lerpVectors(from, to, Math.min(1, k * 1.6)); o.position.y += Math.sin(e.t * 4) * 0.2; if ((e.d = (e.d || 0) - dt) <= 0) { e.d = 0.45; H.surface(H.ground(o.position.clone()), 1, 'flame', 4); for (const f of H.foes(o.position, 2.5)) H.ignite(f, 3); } }, () => H.boom(to, 2.5, 2), [o]);
    H.sound('fire', from);
  }),
  F('fire', 'time', 'slow_burn', 'Slow Burn', 0xff8a3a, 'A fuse zone: it detonates after 3 s for triple damage.', (H, c) => {
    const at = c.at.clone(); const r = H.ringObj(0xff8a3a, 3);
    H.fx(3, (dt, k) => { r.position.set(at.x, at.y + 0.15, at.z); r.scale.setScalar(3 * (1 - k * 0.8)); }, () => { H.boom(at, 3.5, 4.5); H.surface(at, 2.5, 'flame', 5); H.shake(0.4, 260); }, [r]);
    H.sound('alarm', at, { pitch: 1.6, volume: 0.4 });
  }),
  F('fire', 'summon', 'cinder_imp', 'Cinder Imp', 0xff7a2a, 'A little imp runs ahead lighting torches and fuses.', (H, c) => {
    const imp = H.orb(0xff7a2a, 0.35); const from = c.p.pos.clone(); let t = 0;
    H.fx(6, (dt, k) => { t += dt; const pt = from.clone().addScaledVector(c.dir, k * 12); H.ground(pt); imp.position.set(pt.x, pt.y + 0.5 + Math.abs(Math.sin(t * 9)) * 0.4, pt.z); if (Math.random() < dt * 8) H.burst('ember', imp.position, { count: 1 }); H.elArea(pt, 1.5, 'fire'); for (const f of H.foes(pt, 1.4)) H.ignite(f, 4); }, null, [imp]);
    H.sound('squeak', from, { pitch: 1.5 });
  }),
  F('fire', 'heal', 'cauterise', 'Cauterise', 0xff9a6a, 'Heal 1 and clear every status; the next foe to hit you catches fire.', (H, c) => {
    H.heal(1); const p = c.p; if (p._es) for (const k of ['burn', 'wet', 'chill', 'stun', 'loft', 'root', 'dazzle', 'hexed', 'brittle']) p._es[k] = 0; p._cbCauterise = (H.ctx.time || 0) + 10;
    H.ring(p.pos, 0xff9a6a, 0.3, 2.5, 0.5, { y: 1 }); H.sound('heal', p.pos, { pitch: 0.8 });
  }),
  F('fire', 'treasure', 'mint', 'Mint', 0xffc040, 'Melts nearby coins into one big coin worth x1.5.', (H, c) => {
    const at = c.p.pos; const coins = H.ctx.world?.entitiesInRadius?.(at, 10, (e) => e.part?.type === 'coin' && e.alive !== false) || []; const n = coins.length;
    for (const k of coins) { H.burst('fire', k.pos.clone(), { count: 4 }); try { H.ctx.world.despawn(k); } catch (e) {} }
    const worth = Math.max(1, Math.round(n * 1.5)); H.later(0.4, () => { for (let i = 0; i < Math.min(worth, 20); i++) H.spawn('coin', [at.x + Math.cos(i) * 0.4, at.y + 1 + i * 0.15, at.z + Math.sin(i) * 0.4], {}); });
    H.beam(at, 0xffc040, 3, 0.6, 0.5); H.sound('coin', at, { pitch: 0.7 });
  }),
  F('ice', 'earth', 'permafrost', 'Permafrost', 0xbfe8ff, 'A frozen floor you can skate on; foes on it are rooted.', (H, c) => {
    H.surface(c.at, 4, 'ice', 10); for (const f of H.foes(c.at, 4)) H.st(f, 'rooted', 3); H.ring(c.at, 0xbfe8ff, 0.5, 4, 0.5); H.sound('freeze', c.at);
  }),
  F('ice', 'light', 'prism_ice', 'Prism Ice', 0xe0f8ff, 'An ice lens: bolts that pass through it split in 5.', (H, c) => {
    const at = c.at.clone().setY(c.at.y + 1.4); const lens = H.rock(0xe0f8ff, 0.7);
    H.fx(10, (dt, k) => { lens.position.copy(at); lens.rotation.y += dt; for (const pr of H.ctx.projectiles || []) { if (!pr || pr.alive === false || pr._cbPrism || !pr.fromPlayer || pr.pos.distanceTo(at) > 1) continue; pr._cbPrism = true; pr._cbSplit = 5; try { pr._cbImpactNow?.(); } catch (e) {} H.burst('sparkle', at, { count: 8, color: 0xe0f8ff }); } }, null, [lens]);
    H.sound('freeze', at, { pitch: 1.5 });
  }),
  F('ice', 'shadow', 'black_ice', 'Black Ice', 0x30384a, 'An invisible slick patch: foes slide off ledges.', (H, c) => {
    const s = H.surface(c.at, 3.5, 'ice', 12); if (s?.mesh) s.mesh.material.opacity = 0.12; for (const f of H.foes(c.at, 3.5)) if (f.body?.vel) { f.body.vel.x += c.dir.x * 8; f.body.vel.z += c.dir.z * 8; }
    H.burst('smoke', _a.copy(c.at).setY(c.at.y + 0.3), { count: 10, color: 0x30384a }); H.sound('freeze', c.at, { pitch: 0.6 });
  }),
  F('ice', 'gravity', 'hail_cage', 'Hail Cage', 0xcff0ff, 'An orbiting ice ring around you blocks 5 shots.', (H, c) => {
    const rocks = []; for (let i = 0; i < 5; i++) rocks.push(H.rock(0xcff0ff, 0.25)); let left = 5;
    H.fx(10, (dt, k, e) => { const p = c.p; rocks.forEach((r, i) => { if (!r.visible) return; const a = e.t * 2.4 + (i / 5) * 6.283; r.position.set(p.pos.x + Math.cos(a) * 1.4, p.pos.y + 1, p.pos.z + Math.sin(a) * 1.4); });
      for (const pr of H.ctx.projectiles || []) { if (!pr || pr.alive === false || pr.fromPlayer || pr.owner === p || left <= 0) continue; if (pr.pos.distanceTo(p.pos) < 1.8) { try { H.ctx.world.despawn(pr); } catch (err) {} left--; const r = rocks.find((x) => x.visible); if (r) r.visible = false; H.burst('sparkle', pr.pos.clone(), { count: 6, color: 0xcff0ff }); } } }, null, rocks);
    H.sound('freeze', c.p.pos);
  }),
  F('ice', 'summon', 'frost_twin', 'Frost Twin', 0xbfeaff, 'An ice statue of you draws foes, then shatters into an area freeze.', (H, c) => {
    const at = c.p.pos.clone(); const d = H.spawn('cb_decoy', [at.x, at.y, at.z], { life: 5, tint: 'ice' });
    H.later(5, () => { for (const f of H.foes(at, 4)) H.freeze(f, 4); H.surface(at, 3, 'ice', 8); H.spikeBurst(at, 0xbfeaff, 10); H.sound('crack', at); });
  }),
  F('ice', 'blink', 'shatterstep', 'Shatterstep', 0xbfeaff, 'Your blink leaves an ice pillar at the origin: a platform.', (H, c) => {
    const at = c.p.pos.clone(); H.spawn('cb_temp_shape', [at.x - c.dir.x * 0.5, at.y - 1.2, at.z - c.dir.z * 0.5], { shape: 'pillar', w: 1.2, h: 2.2, d: 1.2, color: 0xbfeaff, life: 10, solid: true }); H.sound('freeze', at);
  }),
  F('ice', 'nature', 'winter_bloom', 'Winter Bloom', 0xd8f8ff, 'Frozen flowers bloom: each one bounces you once.', (H, c) => {
    for (const pt of H.spots(c.at, 4, 3)) H.spawn('cb_temp_shape', [pt.x, pt.y, pt.z], { shape: 'flower', w: 1.2, h: 0.4, d: 1.2, color: 0xd8f8ff, life: 12, once: true }); H.sound('freeze', c.at, { pitch: 1.3 });
  }),
  F('shock', 'light', 'signal_flare', 'Signal Flare', 0xfff6a0, 'A flare reveals the area and knocks fliers out of the sky.', (H, c) => {
    const at = c.p.pos.clone().setY(c.p.pos.y + 14); H.beam(c.p.pos, 0xfff6a0, 14, 0.25, 0.8); H.burst('sparkle', at, { count: 30, color: 0xfff6a0, speed: 8 });
    for (const f of H.foes(c.p.pos, 18)) { if (f.flying || !f.body?.grounded) { H.stun(f, 2.5); if (f.body?.vel) f.body.vel.y = -8; } H.st(f, 'dazzled', 2); f._cbRevealed = 8; }
    H.sound('firework', at);
  }),
  F('shock', 'shadow', 'blackout', 'Blackout', 0x202028, 'Lights, lasers and sentry eyes go dark for 6 s.', (H, c) => {
    H.ctx.blackoutT = (H.ctx.time || 0) + 6; try { H.ctx.events?.emit('blackout', { t: 6 }); H.ctx.signals?.pulse?.('blackout'); } catch (e) {}
    for (const f of H.foes(c.p.pos, 16)) { f.blinded = true; H.later(6, () => { f.blinded = false; }); } H.ring(c.p.pos, 0x202028, 0.5, 14, 0.7); H.sound('zap', c.p.pos, { pitch: 0.4 });
  }),
  F('shock', 'gravity', 'maglev', 'Maglev', 0xfff06a, 'You hover just above the ground at speed for 5 s.', (H, c) => {
    H.fx(5, (dt) => { const p = c.p; if (!p?.vel) return; const g = H.ctx.world?.groundAt?.(p.pos.x, p.pos.z, p.pos.y + 0.5, 2); if (g && p.pos.y < g.y + 0.6) p.vel.y = Math.max(p.vel.y, 3); p.vel.x *= 1 + dt * 0.6; p.vel.z *= 1 + dt * 0.6; if (Math.random() < dt * 20) H.burst('shock', p.pos.clone(), { count: 1 }); }, null, [], 'maglev');
    H.sound('zap', c.p.pos, { pitch: 1.6 });
  }),
  F('shock', 'time', 'stutter', 'Stutter', 0xfff06a, 'Foes within 6 m move in half-second freeze-frames.', (H, c) => {
    const at = c.p.pos.clone(); H.ring(at, 0xfff06a, 0.5, 6, 0.4);
    H.fx(6, (dt, k, e) => { if ((e.s = (e.s || 0) - dt) <= 0) { e.s = 1; for (const f of H.foes(at, 6)) H.stun(f, 0.5); } }, null, [], 'stutter');
    H.sound('zap', at, { pitch: 0.7 });
  }),
  F('shock', 'summon', 'spark_sprite', 'Spark Sprite', 0xfff06a, 'A spark rides the ground and powers the next machine it reaches.', (H, c) => {
    const o = H.orb(0xfff06a, 0.25), from = c.p.pos.clone();
    H.fx(4, (dt, k) => { const pt = from.clone().addScaledVector(c.dir, k * 14); H.ground(pt); o.position.set(pt.x, pt.y + 0.3, pt.z); H.elArea(pt, 1.2, 'shock'); for (const f of H.foes(pt, 1.2)) H.stun(f, 1); }, null, [o]);
    H.sound('zap', from, { pitch: 1.8 });
  }),
  F('shock', 'blink', 'arc_leap', 'Arc Leap', 0xfff06a, 'Chain-blink through up to 4 foes, shocking each.', (H, c) => {
    const list = H.foes(c.p.pos, 12).sort((a, b) => a.pos.distanceTo(c.p.pos) - b.pos.distanceTo(c.p.pos)).slice(0, 4); let prev = c.p.pos.clone().setY(c.p.pos.y + 1);
    list.forEach((f, i) => H.later(i * 0.12, () => { const to = H.center(f, V()); H.zap(prev, to); prev = to; H.hit(f, { el: 'shock', dmg: 1.5, from: c.p.pos, knock: 3 }); if (i === list.length - 1 && c.p.teleport) c.p.teleport(f.pos.clone().addScaledVector(c.dir, -1.2), c.p.yaw); }));
    H.sound('zap', c.p.pos);
  }),
  F('shock', 'nature', 'live_vine', 'Live Vine', 0x9aff6a, 'A charged vine to the aim point: climbable, and it powers machines.', (H, c) => {
    const len = Math.max(3, Math.min(10, c.at.distanceTo(c.p.pos))); const mid = c.p.pos.clone().lerp(c.at, 0.5);
    H.spawn('cb_temp_shape', [mid.x, mid.y + 0.3, mid.z], { shape: 'rope', w: 0.35, h: 0.25, d: len, color: 0x5aa03a, life: 12, yaw: Math.atan2(c.dir.x, c.dir.z) }); H.elArea(c.at, 1.5, 'shock'); H.sound('zap', mid);
  }),
  F('water', 'light', 'rainbow_bridge', 'Rainbow Bridge', 0xff9ad8, 'A walkable rainbow arc 10 m long for 8 s.', (H, c) => {
    const cols = [0xff5a5a, 0xffb347, 0xffe14a, 0x52d06a, 0x4d8dff, 0xc58cff];
    for (let i = 0; i < 6; i++) { const t = (i + 0.5) / 6, pt = c.p.pos.clone().addScaledVector(c.dir, 1.5 + t * 10); pt.y = c.p.pos.y + Math.sin(t * Math.PI) * 2.2 - 0.2; H.spawn('cb_temp_shape', [pt.x, pt.y, pt.z], { shape: 'disc', w: 2, h: 0.2, d: 2, color: cols[i], life: 8, solid: true }); }
    H.sound('magic', c.p.pos, { pitch: 1.4 });
  }),
  F('water', 'shadow', 'ink_tide', 'Ink Tide', 0x20203a, 'A floor of ink: foes in it are slowed and you are hidden.', (H, c) => { H.surface(c.p.pos, 4, 'shade', 8); H.surface(c.p.pos, 4, 'oil', 8); H.sound('splash', c.p.pos, { pitch: 0.6 }); }),
  F('water', 'gravity', 'sky_pool', 'Sky Pool', 0x4fb4ff, 'Lifts a ball of water into the air: foes inside float helplessly.', (H, c) => {
    const at = c.at.clone().setY(c.at.y + 2.5), d = H.domeObj(0x4fb4ff, 0.35);
    H.fx(6, (dt, k) => { d.position.copy(at); d.scale.setScalar(1.6); for (const f of H.foes(at, 3)) { if (f.body?.vel) { f.body.vel.multiplyScalar(0.8); f.body.vel.y = (at.y - f.pos.y) * 2; } H.soak(f, 2); } }, null, [d]);
    H.sound('bubble', at);
  }),
  F('water', 'time', 'still_water', 'Still Water', 0x9fe0ff, 'Puddles nearby turn solid for 6 s, and foes in them stop.', (H, c) => {
    for (const s of [...(H.ctx.elements?.surfaces?.() || [])]) if ((s.kind === 'puddle' || s.kind === 'charged') && s.pos.distanceTo(c.p.pos) < 12) H.spawn('cb_temp_shape', [s.pos.x, s.pos.y, s.pos.z], { shape: 'disc', w: s.r * 2, h: 0.15, d: s.r * 2, color: 0x9fe0ff, life: 6, solid: true });
    for (const f of H.foes(c.p.pos, 8)) if (f._es?.wet > 0) H.stun(f, 3); H.surface(c.at, 2.5, 'puddle', 8); H.sound('freeze', c.p.pos, { pitch: 0.7 });
  }),
  F('water', 'heal', 'spring', 'Spring', 0x6cf0c0, 'A healing puddle: standing in it restores a heart every 3 s.', (H, c) => {
    const at = c.p.pos.clone(); H.surface(at, 2.2, 'puddle', 9);
    H.fx(9, (dt, k, e) => { if ((e.h = (e.h || 3) - dt) <= 0) { e.h = 3; if (c.p.pos.distanceTo(at) < 2.2) { H.heal(1); H.burst('sparkle', c.p.pos.clone().setY(c.p.pos.y + 1), { count: 8, color: 0x6cf0c0 }); } } }, null, []);
    H.sound('heal', at);
  }),
  F('water', 'summon', 'tide_pal', 'Tide Pal', 0x4fc3ff, 'A water blob lifts you over hazards once.', (H, c) => {
    const o = H.orb(0x4fc3ff, 0.6); H.fx(8, (dt, k, e) => { const p = c.p; o.position.set(p.pos.x, p.pos.y + 0.3, p.pos.z); if (!e.used && !p.grounded && p.vel.y < -6) { e.used = true; p.vel.y = 14; H.burst('splash', p.pos.clone(), { count: 12 }); e.t = e.dur; } }, null, [o]);
    H.sound('bubble', c.p.pos);
  }),
  F('wind', 'earth', 'dust_wall', 'Dust Wall', 0xd8c08a, 'A rolling sand wall blocks sight and eats enemy shots.', (H, c) => {
    const from = c.p.pos.clone().addScaledVector(c.dir, 2);
    H.fx(5, (dt, k, e) => { const pt = from.clone().addScaledVector(c.dir, k * 8); if (Math.random() < 0.6) H.burst('dust', pt.clone().add(V((Math.random() - 0.5) * 4, Math.random() * 2.5, 0)), { count: 2, color: 0xd8c08a, size: 1.4 }); for (const pr of H.ctx.projectiles || []) if (pr && pr.alive !== false && !pr.fromPlayer && pr.pos.distanceTo(pt) < 2.5) { try { H.ctx.world.despawn(pr); } catch (err) {} } for (const f of H.foes(pt, 2.5)) { f.blinded = true; if (f.body?.vel) { f.body.vel.x += c.dir.x * 10 * dt; f.body.vel.z += c.dir.z * 10 * dt; } } }, null, []);
    H.sound('whoosh', from, { pitch: 0.6 });
  }),
  F('wind', 'light', 'kite_light', 'Kite Light', 0xfff6c8, 'A glowing kite platform that rises while you stand on it.', (H, c) => {
    const at = c.p.pos.clone().addScaledVector(c.dir, 2.5); H.spawn('cb_temp_shape', [at.x, at.y + 0.6, at.z], { shape: 'disc', w: 2.2, h: 0.18, d: 2.2, color: 0xfff6c8, life: 10, solid: true, rise: 1.2 }); H.sound('whoosh', at, { pitch: 1.5 });
  }),
  F('wind', 'shadow', 'whisper', 'Whisper', 0x9a8ac8, 'Every foe nearby turns to face the aim point.', (H, c) => {
    for (const f of H.foes(c.p.pos, 14)) { const a = Math.atan2(c.at.x - f.pos.x, c.at.z - f.pos.z); f.yaw = a; if (f.object3D) f.object3D.rotation.y = a; f._cbDistract = { pos: c.at.clone(), t: (H.ctx.time || 0) + 4 }; if ('stopT' in f) f.stopT = Math.max(f.stopT || 0, 1.5); }
    H.ring(c.at, 0x9a8ac8, 0.3, 2, 0.8); H.sound('whistle', c.at, { pitch: 0.7, volume: 0.6 });
  }),
  F('wind', 'gravity', 'lift_shaft', 'Lift Shaft', 0xd8fff0, 'A strong 12 m updraft column.', (H, c) => { const s = H.surface(c.at, 1.8, 'updraft', 8); if (s) s.hot = true; H.beam(c.at, 0xd8fff0, 12, 1.5, 0.6); H.sound('whoosh', c.at); }),
  F('wind', 'nature', 'seed_storm', 'Seed Storm', 0x9aff6a, 'Seeds scatter and grow 5 bounce flowers nearby.', (H, c) => {
    H.spots(c.p.pos, 5, 8).forEach((pt, i) => H.later(i * 0.12, () => H.spawn('cb_temp_shape', [pt.x, pt.y, pt.z], { shape: 'flower', w: 1.4, h: 0.5, d: 1.4, color: 0xff6ad5, life: 12 }))); H.sound('pop', c.p.pos);
  }),
  F('wind', 'summon', 'courier', 'Courier', 0xffe0a0, 'A bird fetches the nearest pickup to you.', (H, c) => {
    const items = H.ctx.world?.entitiesInRadius?.(c.p.pos, 25, (e) => e.alive !== false && e.part && typeof e.onCollect === 'function') || []; items.sort((a, b) => a.pos.distanceTo(c.p.pos) - b.pos.distanceTo(c.p.pos));
    const it = items[0]; const bird = H.orb(0xffe0a0, 0.3); const from = it ? it.pos.clone() : c.p.pos.clone();
    H.fx(1.2, (dt, k) => { const to = c.p.pos.clone().setY(c.p.pos.y + 1); bird.position.lerpVectors(from, to, k); bird.position.y += Math.sin(k * Math.PI) * 2; if (it && it.alive !== false) it.pos.copy(bird.position); }, null, [bird]);
    H.sound('whistle', c.p.pos, { pitch: 1.6 });
  }),
  F('wind', 'blink', 'tailwind_step', 'Tailwind Step', 0xd8fff0, 'Blink, then keep 1.5x speed for 4 s.', (H, c) => { H.fx(4, () => { const p = c.p; if (p.grounded && p.vel) { const sp = Math.hypot(p.vel.x, p.vel.z); if (sp > 1 && sp < 12) { p.vel.x *= 1.04; p.vel.z *= 1.04; } } if (Math.random() < 0.3) H.burst('sparkle', c.p.pos.clone(), { count: 1, color: 0xd8fff0 }); }, null, [], 'tailwind'); H.sound('whoosh', c.p.pos, { pitch: 1.3 }); }),
  F('earth', 'light', 'sundial', 'Sundial', 0xe8d8a0, 'A stone pillar: its sunny side heals, its shadow hides you.', (H, c) => {
    H.spawn('cb_temp_shape', [c.at.x, c.at.y, c.at.z], { shape: 'pillar', w: 1, h: 3, d: 1, color: 0xe8d8a0, life: 12, solid: true }); H.surface(c.at.clone().addScaledVector(c.dir, -1.6), 1.4, 'glow', 12); H.surface(c.at.clone().addScaledVector(c.dir, 1.6), 1.4, 'shade', 12); H.sound('crumble', c.at);
  }),
  F('earth', 'nature', 'root_bridge', 'Root Bridge', 0x8a6a3a, 'Roots grow into climbing steps. The last bloom launches you up.', (H, c) => {
    const start=c.p.pos.clone(),dir=c.dir.clone().setY(0).normalize();
    if(dir.lengthSq()<.01)dir.set(0,0,1);
    for(let i=0;i<6;i++){
      const pt=start.clone().addScaledVector(dir,1.5+1.68*i);
      pt.y+=.26*i;
      H.later(.11*i,()=>{
        H.spawn('cb_temp_shape',[pt.x,pt.y-.26,pt.z],{shape:'disc',w:2.25,d:2.25,h:.26,color:i%2?0x92613a:0x67aa43,life:12,solid:true});
        if(i===5)H.spawn('cb_temp_shape',pt.toArray(),{shape:'flower',w:1.25,d:1.25,h:.25,color:0xffbe47,life:12});
        H.burst('sparkle',pt,{count:5,color:0x9bed63});
      });
    }
    H.sound('crumble', c.p.pos, { pitch: 1.2 });
  }),
  F('earth', 'summon', 'clay_pal', 'Clay Pal', 0xb0704a, 'A heavy clay block that holds down switches (carry it).', (H, c) => { H.spawn('cb_temp_shape', [c.at.x, c.at.y, c.at.z], { shape: 'boulder', w: 1, h: 1, d: 1, color: 0xb0704a, life: 30, solid: true, heavy: true }); H.burst('debris', c.at.clone(), { count: 10, color: 0xb0704a }); H.sound('crumble', c.at); }),
  F('earth', 'shield', 'bulwark', 'Bulwark', 0xa09080, 'Four standable stone slabs ring you.', (H, c) => { for (let i = 0; i < 4; i++) { const a = (i / 4) * 6.283 + Math.PI / 4, pt = c.p.pos.clone().add(V(Math.cos(a) * 2.2, 0, Math.sin(a) * 2.2)); H.spawn('cb_temp_shape', [pt.x, pt.y, pt.z], { shape: 'pillar', w: 1.6, h: 1.4, d: 0.5, color: 0xa09080, life: 10, solid: true, yaw: -a + Math.PI / 2 }); } H.sound('pound', c.p.pos); }),
  F('light', 'summon', 'guide_star', 'Guide Star', 0xffe36b, 'A star flies toward the next objective and leaves a trail.', (H, c) => {
    let goal = null; try { goal = H.ctx.objectives?.nextTarget?.() || H.ctx.world?.entitiesInRadius?.(c.p.pos, 200, (e) => /goal|star|flag|exit/.test(e.part?.type || ''))?.sort((a, b) => a.pos.distanceTo(c.p.pos) - b.pos.distanceTo(c.p.pos))[0]?.pos; } catch (e) {}
    const to = goal ? goal.clone() : c.p.pos.clone().addScaledVector(c.dir, 20); const s = H.star(0xffe36b), from = c.p.pos.clone().setY(c.p.pos.y + 2);
    H.fx(4, (dt, k) => { s.position.lerpVectors(from, to.clone().setY(to.y + 2), k); s.rotation.y += dt * 5; if (Math.random() < 0.6) H.burst('sparkle', s.position.clone(), { count: 1, color: 0xffe36b }); }, null, [s]);
    H.sound('star', from);
  }),
  F('shadow', 'summon', 'shade_twin', 'Shade Twin', 0x6a4a9e, 'A shadow copy of you that foes chase for 6 s.', (H, c) => { H.spawn('cb_decoy', [c.p.pos.x, c.p.pos.y, c.p.pos.z], { life: 6, tint: 'shade' }); H.burst('smoke', c.p.pos.clone().setY(c.p.pos.y + 1), { count: 12, color: 0x6a4a9e }); H.sound('warp', c.p.pos); }),
  F('shadow', 'time', 'deja_vu', 'Deja Vu', 0x8a6ac8, 'Every foe nearby snaps back to where it was 3 s ago.', (H, c) => {
    const hist = H.ctx.__cbFoeHist; let n = 0; for (const f of H.foes(c.p.pos, 16)) { const h = hist?.get?.(f); if (h?.length) { f.pos.copy(h[0]); if (f.body?.vel) f.body.vel.set(0, 0, 0); n++; H.burst('magic', f.pos.clone().setY(f.pos.y + 1), { count: 6, color: 0x8a6ac8 }); } else H.stun(f, 1.5); }
    H.ring(c.p.pos, 0x8a6ac8, 16, 0.5, 0.6); H.sound('warp', c.p.pos, { pitch: 0.6 });
  }),
  F('gravity', 'time', 'hang_time', 'Hang Time', 0xe0c0ff, 'Your next jump hangs at the top for 1.2 s.', (H, c) => {
    H.fx(8, (dt, k, e) => { const p = c.p; if (!p.vel) return; if (!p.grounded && Math.abs(p.vel.y) < 1.5 && !e.used) { e.used = true; e.hold = 1.2; } if (e.hold > 0) { e.hold -= dt; p.vel.y = 0.2; if (Math.random() < 0.5) H.burst('sparkle', p.pos.clone(), { count: 1, color: 0xe0c0ff }); if (e.hold <= 0) e.t = e.dur; } }, null, [], 'hangtime');
    H.sound('magic', c.p.pos, { pitch: 1.6 });
  }),
  F('nature', 'heal', 'orchard', 'Orchard', 0x6cf08a, 'A tree grows and drops 3 hearts over 10 s.', (H, c) => {
    const at = c.at.clone(); H.spawn('cb_temp_shape', [at.x, at.y, at.z], { shape: 'tree', w: 1.6, h: 3, d: 1.6, color: 0x52d06a, life: 12, solid: true });
    for (let i = 1; i <= 3; i++) H.later(i * 3, () => H.spawn('heart', [at.x + Math.cos(i * 2) * 1.4, at.y + 2.6, at.z + Math.sin(i * 2) * 1.4], {})); H.sound('pop', at);
  }),
  // aspect coverage pairs (every element aspect reaches 8+ partners)
  F('light', 'blink', 'lightstep', 'Lightstep', 0xfff6c8, 'Your blink leaves a glow pool behind and dazzles foes at both ends.', (H, c) => { H.surface(c.p.pos, 2, 'glow', 8); for (const f of H.foes(c.p.pos, 4)) H.st(f, 'dazzled', 2.5); H.sound('magic', c.p.pos, { pitch: 1.5 }); }),
  F('light', 'shield', 'halo_ward', 'Halo Ward', 0xfff2a8, 'A halo: the next 3 hits on you are absorbed and blind the attacker.', (H, c) => { c.p._cbHalo = 3; const r = H.ringObj(0xfff2a8, 0.7); H.fx(12, () => { r.position.set(c.p.pos.x, c.p.pos.y + 2.1, c.p.pos.z); if (!(c.p._cbHalo > 0)) r.visible = false; }, () => { c.p._cbHalo = 0; }, [r]); H.sound('heal', c.p.pos, { pitch: 1.5 }); }),
  F('earth', 'blink', 'burrow_step', 'Burrow Step', 0xb08a4e, 'You burst out of the ground: a rock ring knocks foes up.', (H, c) => { H.ring(c.p.pos, 0xb08a4e, 0.4, 3.5, 0.4); for (const f of H.foes(c.p.pos, 3.5)) { H.hit(f, { el: 'earth', dmg: 1, from: c.p.pos, knock: 4, lift: 8 }); H.st(f, 'lofted', 1.5); } H.burst('debris', c.p.pos.clone(), { count: 14 }); H.sound('crumble', c.p.pos); }),
  F('shadow', 'shield', 'umbral_cloak', 'Umbral Cloak', 0x4a2a6a, 'Sentries lose you for 5 s and a shade pool spreads under you.', (H, c) => { H.surface(c.p.pos, 2.5, 'shade', 6); c.p._cbHidden = (H.ctx.time || 0) + 5; for (const f of H.foes(c.p.pos, 18)) { f.blinded = true; H.later(5, () => { f.blinded = false; }); } H.sound('warp', c.p.pos, { pitch: 0.5 }); }),
];

// ------------------------------------------------------------------ W3-12 grand fusions (B4): three different aspects within 2.5 s,
// once per 30 s. castGrand(ctx, id) is the maker rule action. Each is a one-screen set-piece built from the fusion toolkit + surfaces.
const GF = (id, label, aspects, color, desc, run) => ({ id, label, aspects, color, desc, run });
const grandRing = (H, at, col, n, r) => { for (let i = 0; i < n; i++) H.later(i * 0.08, () => H.ring(at, col, 0.5, r * (0.5 + i / n), 0.6)); };
export const GRAND_FUSIONS = [
  GF('supercell', 'Supercell', ['shock', 'wind', 'water'], 0xfff06a, 'A storm cell parks overhead: bolts strike every foe for 6 s on charged puddles.', (H, c) => { H.weather('storm', 6); for (const pt of H.spots(c.at, 5, 7)) H.surface(pt, 2, 'charged', 6); H.fx(6, (dt, k, e) => { if ((e.z = (e.z || 0) - dt) <= 0) { e.z = 0.6; const f = H.foes(c.at, 14)[0]; if (f) { H.zap(H.center(f, V()).setY(f.pos.y + 12), H.center(f, V()), 0xfff06a, 0.3); H.hit(f, { el: 'shock', dmg: 2, from: f.pos, knock: 2 }); } } }, null, []); }),
  GF('tidal_forge', 'Tidal Forge', ['fire', 'water', 'earth'], 0xff9a5a, 'Steam vents erupt in a ring and harden into stone steps.', (H, c) => { H.spots(c.at, 6, 6).forEach((pt, i) => H.later(i * 0.15, () => { H.beam(pt, 0xeef6ff, 6, 0.8, 0.6); for (const f of H.foes(pt, 2)) H.hit(f, { el: 'fire', dmg: 2, from: pt, lift: 12 }); H.spawn('cb_temp_shape', [pt.x, pt.y, pt.z], { shape: 'pillar', w: 1.4, h: 0.8 + i * 0.5, d: 1.4, color: 0x8a6a5a, life: 15, solid: true }); })); }),
  GF('glass_garden', 'Glass Garden', ['light', 'nature', 'ice'], 0xd8f8ff, 'Crystal flowers bloom: each one bounces you and dazzles nearby foes.', (H, c) => { for (const pt of H.spots(c.at, 7, 7)) { H.spawn('cb_temp_shape', [pt.x, pt.y, pt.z], { shape: 'flower', w: 1.4, h: 0.5, d: 1.4, color: 0xd8f8ff, life: 15 }); H.surface(pt, 1.2, 'glow', 10); } for (const f of H.foes(c.at, 9)) H.st(f, 'dazzled', 4); }),
  GF('eclipse_engine', 'Eclipse Engine', ['light', 'shadow', 'time'], 0x8a6ac8, 'The sun goes dark for 6 s: foes stop, and you are hidden.', (H, c) => { H.weather('fog', 6); for (const f of H.foes(c.p.pos, 20)) { H.stun(f, 6); H.st(f, 'hexed', 8); } c.p._cbHidden = (H.ctx.time || 0) + 6; grandRing(H, c.p.pos, 0x8a6ac8, 5, 18); }),
  GF('avalanche_choir', 'Avalanche Choir', ['ice', 'earth', 'wind'], 0xdff4ff, 'A wall of snow rolls forward, freezing and flattening.', (H, c) => { H.fx(2.5, (dt, k) => { const pt = c.p.pos.clone().addScaledVector(c.dir, 2 + k * 18); H.burst('ice', pt.clone().setY(pt.y + 1), { count: 3, size: 1.4 }); for (const f of H.foes(pt, 3.5)) { if (!f._cbAv) { f._cbAv = 1; H.hit(f, { el: 'ice', dmg: 3, from: c.p.pos, knock: 14 }); H.freeze(f, 4); } } H.surface(pt, 2.5, 'ice', 8); }, null, []); H.shake(0.5, 600); }),
  GF('aurora_road', 'Aurora Road', ['light', 'ice', 'blink'], 0x9affd8, 'A shimmering road of light 20 m ahead for 10 s.', (H, c) => { for (let i = 0; i < 9; i++) { const pt = c.p.pos.clone().addScaledVector(c.dir, 2 + i * 2.2); pt.y = c.p.pos.y - 0.2 + i * 0.35; H.spawn('cb_temp_shape', [pt.x, pt.y, pt.z], { shape: 'disc', w: 2.2, h: 0.18, d: 2.3, color: [0x9affd8, 0xc8a0ff, 0x7fd8ff][i % 3], life: 10, solid: true }); } }),
  GF('clockwork_garden', 'Clockwork Garden', ['time', 'nature', 'earth'], 0xe0c070, 'Gears and vines: every foe nearby is rooted, then slowed for 8 s.', (H, c) => { for (const f of H.foes(c.at, 10)) { H.st(f, 'rooted', 4); H.later(4, () => H.st(f, 'chilled', 4)); } for (const pt of H.spots(c.at, 5, 6)) H.surface(pt, 1.6, 'bramble', 10); grandRing(H, c.at, 0xe0c070, 4, 10); }),
  GF('black_sun', 'Black Sun', ['fire', 'shadow', 'gravity'], 0x3a1a4a, 'A dark sun pulls foes in, then bursts in black flame.', (H, c) => { const at = c.at.clone().setY(c.at.y + 3), o = H.orb(0x3a1a4a, 1.2); H.fx(3, (dt, k) => { o.position.copy(at); o.scale.setScalar(1 + k); H.pull(at, 10, 12, dt); }, () => { for (const f of H.foes(at, 6)) { H.hit(f, { el: 'fire', dmg: 4, from: at, knock: 14, lift: 6 }); H.ignite(f, 6); H.st(f, 'hexed', 5); } H.shake(0.6, 400); }, [o]); }),
  GF('storm_orchard', 'Storm Orchard', ['shock', 'nature', 'heal'], 0x9aff6a, 'Lightning trees grow: each heals you once and zaps foes near it.', (H, c) => { for (const pt of H.spots(c.p.pos, 3, 5)) { H.spawn('cb_temp_shape', [pt.x, pt.y, pt.z], { shape: 'tree', w: 1.4, h: 3, d: 1.4, color: 0x9aff6a, life: 12, solid: true }); H.fx(12, (dt, k, e) => { if ((e.z = (e.z || 0) - dt) <= 0) { e.z = 1; for (const f of H.foes(pt, 4)) { H.zap(pt.clone().setY(pt.y + 3), H.center(f, V())); H.hit(f, { el: 'shock', dmg: 1, from: pt }); } } if (!e.healed && c.p.pos.distanceTo(pt) < 1.8) { e.healed = true; H.heal(1); } }, null, []); } }),
  GF('star_foundry', 'Star Foundry', ['light', 'fire', 'treasure'], 0xffd23f, 'Stars rain down and cool into coins.', (H, c) => { for (let i = 0; i < 10; i++) H.later(i * 0.15, () => { const pt = H.ground(c.at.clone().add(V((Math.random() - 0.5) * 10, 0, (Math.random() - 0.5) * 10))); H.boom(pt, 1.6, 1.5); H.spawn('coin', [pt.x, pt.y + 0.6, pt.z], {}); }); }),
  GF('mirror_sea', 'Mirror Sea', ['water', 'light', 'shield'], 0xbfeaff, 'A mirror floor: enemy shots bounce back for 8 s and you heal 1.', (H, c) => { H.surface(c.p.pos, 6, 'puddle', 8); H.heal(1); H.fx(8, () => { for (const pr of H.ctx.projectiles || []) { if (!pr || pr.alive === false || pr.fromPlayer || pr._cbRefl) continue; if (pr.pos.distanceTo(c.p.pos) < 6 && pr.body?.vel) { pr.body.vel.multiplyScalar(-1); pr.fromPlayer = true; pr.owner = c.p; pr._cbRefl = true; } } }, null, []); }),
  GF('long_night', 'Long Night', ['shadow', 'time', 'summon'], 0x2a1a44, 'Night falls for 8 s: three shade twins draw every foe away.', (H, c) => { H.weather('fog', 8); for (let i = 0; i < 3; i++) { const a = (i / 3) * 6.283; H.spawn('cb_decoy', [c.p.pos.x + Math.cos(a) * 4, c.p.pos.y, c.p.pos.z + Math.sin(a) * 4], { life: 8, tint: 'shade' }); } H.surface(c.p.pos, 3, 'shade', 8); }),
];
export const getGrandFusion = (id) => GRAND_FUSIONS.find((g) => g.id === id) || null;
export function castGrand(ctx, id) { const sys = ctx?.__fusion || acquireFusion(ctx); return sys?.castGrand?.(id) || false; }
const BY_ID = new Map(); let byIdBuilt = false;
const byId = (id) => { if (!byIdBuilt) { byIdBuilt = true; for (const f of FUSIONS) BY_ID.set(f.id, f); } return BY_ID.get(id) || null; };
export const getFusion = byId;
export function findFusion(A, B) {
  if (!A || !B) return null;
  for (const f of FUSIONS) if ((A.has(f.a) && B.has(f.b)) || (A.has(f.b) && B.has(f.a))) return f;
  return null;
}
const aspInfo = (k) => ({ key: k, ...(ASPECTS[k] || ASPECTS.arcane) });
export function bookData(windowSec = 1.5) {
  const d = loadDiscovered(); let n = 0;
  const rows = FUSIONS.map((f) => { const ok = (d[f.id] || 0) > 0; if (ok) n++; return { id: f.id, label: f.label, color: f.color, desc: f.desc, found: ok, count: d[f.id] || 0, a: aspInfo(f.a), b: aspInfo(f.b) }; });
  return { title: 'Fusion Tome', found: n, total: FUSIONS.length, rows, window: windowSec };
}

// ------------------------------------------------------------------ the runtime system
export function acquireFusion(ctx, o = {}) {
  if (!ctx) return null;
  let sys = ctx.__fusion;
  if (!sys || sys.disposed) { sys = createFusion(ctx); ctx.__fusion = sys; }
  sys.refs++;
  if (Number.isFinite(+o.window) && +o.window > 0 && sys.baseWindow > 0) {
    const value = Math.max(.5, Math.min(4, +o.window));
    if (o.owner) sys.tomes.set(o.owner, value);
    sys.window = value;
  }
  return sys;
}
export function releaseFusion(ctx, owner) {
  const sys = ctx?.__fusion; if (!sys || sys.disposed) return;
  if (owner && sys.tomes.delete(owner)) {
    sys.window = sys.baseWindow;
    // The most recently placed active Tome wins, as in older levels.
    for (const value of sys.tomes.values()) sys.window = value;
  }
  sys.refs--; if (sys.refs <= 0) { sys.dispose(); ctx.__fusion = null; }
}

function createFusion(ctx) {
  const ui = fusionUI();
  const rules = magicSettings(ctx.settings);
  const enabled = rules.fusion !== 'off';
  const baseWindow = enabled ? rules.fusionWindow ?? 1.5 : 0;
  const grandWindow = enabled ? rules.grandWindow ?? 2.5 : 0;
  const recovery = rules.grandCooldown ?? 30;
  const late = (elapsed, limit) => elapsed - limit > 1e-8;
  const fxList = [];
  const kit = ctx.kit;
  const root = () => ctx.root || ctx.scene || null;
  const glow = (c, op = 1) => (kit?.glow ? kit.glow(c, { opacity: op }) : new THREE.MeshBasicMaterial({ color: c, transparent: op < 1, opacity: op }));
  const addObj = (o) => { o.traverse((m) => { if (m.isMesh) { m.castShadow = false; m.receiveShadow = false; } }); root()?.add(o); return o; };
  const removeObj = (o) => { o.parent?.remove(o); };

  // ---------------- helper toolkit handed to fusion run() functions
  const H = {
    ctx,
    fx(dur, step, end, objs = [], tag = null) {
      if (tag) for (const e of fxList) if (e.tag === tag && !e.done) e.t = e.dur; // replace: let the old one end next tick
      const e = { t: 0, dur: Math.max(0.01, dur), step, end, objs, tag, done: false };
      fxList.push(e); return e;
    },
    later(t, fn) { return H.fx(t, null, (e, cancelled) => { if (!cancelled) fn(); }); },
    burst(kind, pos, o = {}) { try { ctx.particles?.burst?.(kind, pos.clone ? pos.clone() : pos, o); } catch (e) {} },
    sound(name, pos, o = {}) { try { ctx.audio?.play?.(name, { pos, ...o }); } catch (e) {} },
    shake(a, ms) { try { ctx.camera?.shake?.(a, ms); } catch (e) {} },
    center(e, out = V()) { return out.set(e.pos.x, e.pos.y + (e.body?.height ?? 1) * 0.5, e.pos.z); },
    foes(pos, r) { try { return ctx.world?.entitiesInRadius?.(pos, r, isFoe) || []; } catch (e) { return []; } },
    hit(e, o = {}) {
      if (!e || e.dead) return;
      const from = o.from || ctx.player?.pos || e.pos; const dir = V(e.pos.x - from.x, 0, e.pos.z - from.z); if (dir.lengthSq() < 1e-4) dir.set(0, 0, 1); dir.normalize();
      const el = o.el || 'magic';
      try { e.onHit?.({ kind: el, element: el, damage: o.dmg ?? 1, from: ctx.player, owner: ctx.player, dir, pos: H.center(e), fusion: true, knock: 0 }, ctx); } catch (err) { console.error('[fusion hit]', err); }
      if (!e.dead && !e.heavy && !e.isProp && e.body?.vel) {
        const m = Math.max(1, e.mass ?? 1), k = (o.knock ?? 0) / m;
        if (k > 0) { e.body.vel.x += dir.x * k; e.body.vel.z += dir.z * k; }
        if (o.lift) { e.body.vel.y = Math.max(e.body.vel.y || 0, o.lift / Math.sqrt(m)); e.body.grounded = false; }
      }
    },
    surface(pos, r, kind, t, o) { try { return ctx.elements?.surface?.(pos.clone ? pos.clone() : V(pos.x, pos.y, pos.z), r, kind, t, o) || null; } catch (e) { return null; } },
    st(e, id, t) { try { ctx.elements?.setStatus?.(e, id, t); } catch (err) {} },
    elArea(pos, r, el) { try { ctx.elements?.area?.(pos, r, el, { from: ctx.player, damage: 1 }); } catch (e) {} },
    ignite(e, t = 4) { try { ctx.elements?.ignite?.(e, t); } catch (err) {} },
    soak(e, t = 6) { try { ctx.elements?.soak?.(e, t); } catch (err) {} },
    freeze(e, t = 5) { if (!e || e.dead) return; try { if (typeof e.freeze === 'function') e.freeze(t); else H.stun(e, t); } catch (err) {} },
    stun(e, t = 1) { if (!e || e.dead) return; if ('stopT' in e) e.stopT = Math.max(e.stopT || 0, t); const s = ctx.elements?.status?.(e); if (s) s.stun = Math.max(s.stun || 0, t); try { e.hurtFlash?.(0.3, 0xfff06a); } catch (err) {} },
    pull(at, r, k, dt) { for (const f of H.foes(at, r)) { if (!f.body?.vel || f.heavy) continue; _a.subVectors(at, f.pos).setY(0); const d = _a.length(); if (d < 0.6) continue; _a.multiplyScalar((k * dt) / d); f.body.vel.x = f.body.vel.x * 0.9 + _a.x * 6; f.body.vel.z = f.body.vel.z * 0.9 + _a.z * 6; } },
    boom(pos, r, dmg) { try { ctx.combat?.explode?.(pos.clone(), r, { owner: ctx.player, damage: dmg, selfPush: false, element: 'fire' }); } catch (e) { console.error('[fusion boom]', e); } },
    heal(n) { try { const g = ctx.game; if (g && g.hearts < g.maxHearts) g.heal(n); } catch (e) {} },
    mana(n) { try { ctx.spells?.addMana?.(n); } catch (e) {} },
    iframes(s) { const p = ctx.player; if (p) p.iframes = Math.max(p.iframes || 0, s); },
    spawn(type, pos, props) { try { if (ctx.registry?.getDef && !ctx.registry.getDef(type)) return null; return ctx.spawn?.(type, { pos, props }) || null; } catch (e) { console.error('[fusion spawn]', e); return null; } },
    weather(kind, sec) {
      const w = ctx.weather; if (!w?.push) return;
      if (w.kind === kind || (kind !== 'snow' && w.kind === 'storm')) return;
      let tok; try { tok = w.push(kind, { intensity: 0.9 }); } catch (e) { return; }
      H.fx(sec, null, () => { try { w.pop(tok); } catch (e) {} });
    },
    ground(pt) { try { const g = ctx.world?.groundAt?.(pt.x, pt.z, pt.y + 3, 8); if (g && Number.isFinite(g.y)) pt.y = g.y; } catch (e) {} return pt; },
    spots(at, n, r) { const out = [at.clone()]; for (let i = 1; i < n; i++) { const a = (i / (n - 1)) * 6.283 + Math.random() * 0.5, rr = r * (0.5 + Math.random() * 0.5); out.push(H.ground(V(at.x + Math.cos(a) * rr, at.y, at.z + Math.sin(a) * rr))); } return out; },
    // ---- visuals (shared geometry + cached glow materials; shrink in/out instead of fading)
    ringObj(c, r = 1, op = 0.85) { const m = new THREE.Mesh(ringGeo(), glow(c, op)); m.scale.setScalar(r); return addObj(m); },
    ring(pos, c, r0, r1, dur, o = {}) {
      const m = H.ringObj(c, r0, o.op ?? 0.85), at = pos.clone();
      H.fx(dur, (dt, k) => { const r = r0 + (r1 - r0) * (1 - (1 - k) * (1 - k)); m.position.set(at.x, at.y + (o.y ?? 0.15), at.z); m.scale.set(r, Math.max(0.05, (1 - k) * 3), r); }, null, [m]);
      return m;
    },
    domeObj(c, op = 0.3) { const m = new THREE.Mesh(sphGeo(), glow(c, op)); m.renderOrder = 2; return addObj(m); },
    dome(pos, c, r, dur, op = 0.3) { const m = H.domeObj(c, op), at = pos.clone(); H.fx(dur, (dt, k) => { m.position.copy(at); m.scale.setScalar(Math.max(0.01, r * Math.min(1, k * 5) * (k > 0.7 ? (1 - k) / 0.3 : 1))); }, null, [m]); return m; },
    beam(pos, c, h, w, dur) {
      const m = addObj(new THREE.Mesh(cylGeo(), glow(c, 0.55))), core = addObj(new THREE.Mesh(cylGeo(), glow(0xffffff, 0.8))), at = pos.clone();
      H.fx(dur, (dt, k) => { const s = Math.min(1, k * 8) * (k > 0.6 ? (1 - k) / 0.4 : 1); m.position.copy(at); core.position.copy(at); m.scale.set(w * s + 0.01, h, w * s + 0.01); core.scale.set(w * 0.4 * s + 0.01, h, w * 0.4 * s + 0.01); m.rotation.y += dt * 4; }, null, [m, core]);
    },
    orb(c, r) { const m = new THREE.Mesh(sphGeo(), glow(c)); m.scale.setScalar(r); return addObj(m); },
    rock(c, r) { const m = new THREE.Mesh(icoGeo(), kit?.mat ? kit.mat(c, { emissive: c, emissiveIntensity: 0.35 }) : glow(c)); m.scale.setScalar(r); return addObj(m); },
    star(c) { let m; try { m = kit.star(0.6, 0.25, c, { emissive: c }); } catch (e) { m = new THREE.Mesh(icoGeo(), glow(c)); m.scale.setScalar(0.5); } return addObj(m); },
    spike(c, r, h) { const m = new THREE.Mesh(coneGeo(), kit?.mat ? kit.mat(c, { emissive: 0x3a8ab0, emissiveIntensity: 0.4 }) : glow(c)); m.scale.set(r, h, r); m.userData.h = h; return addObj(m); },
    spikeBurst(pos, c, n) {
      const at = pos.clone(), list = [];
      for (let i = 0; i < n; i++) { const a = (i / n) * 6.283 + Math.random(), rr = 0.3 + Math.random() * 0.8; const s = new THREE.Mesh(coneGeo(), kit?.mat ? kit.mat(c) : glow(c)); s.position.set(at.x + Math.cos(a) * rr, at.y - 0.1, at.z + Math.sin(a) * rr); s.rotation.set(Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5); s.userData.h = 0.8 + Math.random() * 0.8; list.push(addObj(s)); }
      H.fx(0.9, (dt, k) => { const s = k < 0.15 ? k / 0.15 : k > 0.7 ? (1 - k) / 0.3 : 1; for (const m of list) m.scale.set(0.28 * Math.max(0.05, s), m.userData.h * Math.max(0.02, s), 0.28 * Math.max(0.05, s)); }, null, list);
    },
    vortex(c, r, h) {
      const g = new THREE.Group(); const n = 6;
      for (let i = 0; i < n; i++) { const t = i / (n - 1); const m = new THREE.Mesh(ringGeo(), glow(i % 2 ? 0xffffff : c, i % 2 ? 0.5 : 0.8)); const rr = r * (0.35 + t * 0.9); m.scale.set(rr, 1.4, rr); m.position.set(Math.sin(i * 1.7) * 0.2 * r, t * h, Math.cos(i * 1.7) * 0.2 * r); m.rotation.z = 0.12 * (i % 2 ? 1 : -1); g.add(m); }
      return addObj(g);
    },
    zap(a, b, c = 0x9fe8ff, life = 0.25) {
      a = a.clone(); b = b.clone(); const grp = new THREE.Group(), n = 6; let prev = a.clone(); const mt = glow(c), core = glow(0xffffff);
      for (let i = 1; i <= n; i++) {
        const t = i / n, pt = a.clone().lerp(b, t); if (i < n) pt.add(_b.set((Math.random() - 0.5) * 0.9, (Math.random() - 0.5) * 0.9, (Math.random() - 0.5) * 0.9));
        const len = prev.distanceTo(pt); if (len > 1e-3) { for (const [mm, w] of [[mt, 0.09], [core, 0.035]]) { const s = new THREE.Mesh(boltGeo(), mm); s.position.copy(prev).lerp(pt, 0.5); s.scale.set(w, len, w); s.quaternion.setFromUnitVectors(UPV, _c.subVectors(pt, prev).normalize()); grp.add(s); } }
        prev = pt;
      }
      addObj(grp); H.fx(life, (dt, k, e) => { grp.visible = Math.sin(e.t * 50) > -0.5; }, null, [grp]);
    },
  };

  let pending = null; // {id, asp:Set, t}
  const recent = []; let grandCd = 0;
  let now = 0;
  const offSpell = ctx.events?.on?.('spell', (ev) => { try { onSpell(ev); } catch (e) { console.error('[fusion]', e); } }) || null;

  function onSpell(ev) {
    if (!ev || typeof ev.cast !== 'string' || sys.disposed || !enabled || ctx.fusionOff || ctx.player?.dead) return;
    const rec = getSpell(ev.cast); if (!rec) return;
    const asp = aspectsOf(rec);
    // A triple uses one aspect from each successful cast. Zero disables
    // this kind of bonus even when several casts share a simulation tick.
    if (grandWindow > 0) {
      recent.push({ id: ev.cast, asp, t: now });
      while (recent.length > 3 || recent.length && late(now - recent[0].t, grandWindow)) recent.shift();
    }
    if (recent.length === 3 && !late(grandCd, now)) {
      for (const g of GRAND_FUSIONS) {
        const [x, y, z] = g.aspects, R = recent.map((r) => r.asp);
        const perms = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]];
        if (perms.some(([i, j, k]) => R[i].has(x) && R[j].has(y) && R[k].has(z)) && !(sys.only === 'discovered' && !isDiscovered(g.id))) { pending = null; recent.length = 0; fireGrand(g); return; }
      }
    }
    if (!(sys.window > 0)) return;
    if (pending && pending.id !== ev.cast && !late(now - pending.t, sys.window)) {
      const f = findFusion(pending.asp, asp);
      if (f && !(sys.only === 'discovered' && !isDiscovered(f.id))) { const first = pending.id; pending = null; trigger(f, first, ev.cast); return; }
    }
    pending = { id: ev.cast, asp, t: now, glyphs: [...asp].slice(0, 3).map((k) => ASPECTS[k] || ASPECTS.arcane), label: (rec.label || ev.cast) + ' + ?' };
  }

  function target() {
    const p = ctx.player; const yaw = p?.yaw ?? 0;
    let aim = null; try { aim = ctx.combat?.aimRay?.() || null; } catch (e) {}
    const dir = V(Math.sin(yaw), 0, Math.cos(yaw));
    if (aim?.dir) { _a.set(aim.dir.x, 0, aim.dir.z); if (_a.lengthSq() > 1e-4) dir.copy(_a.normalize()); }
    let at = null;
    if (aim?.entity && isFoe(aim.entity) && aim.entity.pos.distanceTo(p.pos) < 22) at = aim.entity.pos.clone();
    else if (aim?.point && aim.point.distanceTo(p.pos) < 16 && aim.point.distanceTo(p.pos) > 4) at = aim.point.clone();
    else at = p.pos.clone().addScaledVector(dir, 6);
    H.ground(at); if (at.y > p.pos.y + 6 || at.y < p.pos.y - 10) at.y = p.pos.y;
    return { p, at, dir, from: V(p.pos.x, p.pos.y + 1, p.pos.z) };
  }

  function trigger(f, idA, idB) {
    const p = ctx.player; if (!p || p.dead || !p.pos) return;
    const d = loadDiscovered(); const isNew = !(d[f.id] > 0);
    d[f.id] = (d[f.id] || 0) + 1; saveDiscovered();
    const c = target(); c.now = now;
    try { f.run(H, c); } catch (e) { console.error('[fusion ' + f.id + ']', e); }
    // shared fusion flourish: twin aspect swirl at the hero
    const ca = ASPECTS[f.a]?.color ?? f.color, cb = ASPECTS[f.b]?.color ?? f.color;
    H.ring(p.pos, ca, 0.4, 2.4, 0.45, { y: 1 }); H.ring(p.pos, cb, 0.4, 2.0, 0.45, { y: 1.3 });
    H.burst('sparkle', _a.set(p.pos.x, p.pos.y + 1.2, p.pos.z), { count: 14, color: f.color });
    H.sound('cast', p.pos, { pitch: 0.75 });
    if (isNew) H.sound('unlock', p.pos); // the HUD card shows 'NEW FUSION!' once per discovery
    sys.lastTarget = c.at;
    ui.banner({ label: f.label, color: f.color, desc: f.desc, a: ASPECTS[f.a], b: ASPECTS[f.b] }, isNew);
    sys.flashT = 1; sys.count++;
    try { ctx.events?.emit('fusion', { id: f.id, label: f.label, isNew, aspects: [f.a, f.b], spells: [idA, idB], pos: p.pos.clone() }); } catch (e) {}
  }

  function fireGrand(g) {
    const p = ctx.player; if (!p || p.dead || !p.pos) return false;
    grandCd = now + recovery; const d = loadDiscovered(); const isNew = !(d[g.id] > 0); d[g.id] = (d[g.id] || 0) + 1; saveDiscovered();
    const c = target(); c.now = now;
    try { g.run(H, c); } catch (e) { console.error('[grand fusion ' + g.id + ']', e); }
    for (let i = 0; i < 3; i++) H.ring(p.pos, ASPECTS[g.aspects[i]]?.color ?? g.color, 0.4, 3 + i, 0.6, { y: 1 + i * 0.3 });
    H.shake(0.35, 300); H.sound('firework', p.pos); if (isNew) H.sound('unlock', p.pos);
    try { ui.banner({ label: g.label, color: g.color, desc: g.desc, a: ASPECTS[g.aspects[0]], b: ASPECTS[g.aspects[1]] }, isNew); } catch (e) {}
    sys.flashT = 1; sys.count++;
    try { ctx.events?.emit('fusion', { id: g.id, label: g.label, isNew, grand: true, aspects: g.aspects.slice(), pos: p.pos.clone() }); } catch (e) {}
    return true;
  }
  const sys = {
    name: 'fusion', refs: 0, baseWindow, window: baseWindow, grandWindow, recovery, tomes: new Map(),
    only: rules.fusion === 'discovered-only' ? 'discovered' : null, disposed: false, flashT: 0, count: 0, bookNear: 0, H,
    trigger: (id, a = 'debug', b = 'debug') => { const f = byId(id); if (f) trigger(f, a, b); return !!f; },
    castGrand: (id) => { const g = getGrandFusion(id); return g ? fireGrand(g) : false; },
    get grandCooldown() { return Math.max(0, grandCd - now); },
    get pending() { return pending; },
    update(dt) {
      now += dt; if (sys.flashT > 0) sys.flashT = Math.max(0, sys.flashT - dt * 1.5);
      if (ctx.player?.dead || ctx.fusionOff) { recent.length = 0; pending = null; }
      else if (pending && late(now - pending.t, sys.window)) pending = null;
      for (let i = fxList.length - 1; i >= 0; i--) {
        const e = fxList[i];
        if (!e.done) { e.t += dt; try { e.step?.(dt, Math.min(1, e.t / e.dur), e); } catch (err) { console.error('[fusion fx]', err); e.t = e.dur; } }
        if (!e.done && e.t >= e.dur) { e.done = true; try { e.end?.(e, false); } catch (err) { console.error('[fusion fx end]', err); } for (const o of e.objs) removeObj(o); }
        if (e.done) fxList.splice(i, 1);
      }
    },
    frameUpdate() {
      if (pending && sys.window > 0 && !ctx.paused) ui.pending({ glyphs: pending.glyphs, label: pending.label, frac: 1 - (now - pending.t) / sys.window }); else ui.pending(null);
    },
    dispose() {
      if (sys.disposed) return; sys.disposed = true;
      try { offSpell?.(); } catch (e) {}
      try { unreg?.(); } catch (e) {}
      for (const e of fxList) if (!e.done) { e.done = true; try { e.end?.(e, true); } catch (err) {} for (const o of e.objs) removeObj(o); }
      fxList.length = 0; pending = null; recent.length = 0; sys.tomes.clear();
      try { ui.reset(); } catch (e) {}
    },
  };
  const unreg = ctx.registerSystem?.(sys, { phase: 'post', name: 'fusion', pausable: true }) || null;
  return sys;
}
