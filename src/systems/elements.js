import {markOnPlanet} from '../play/orbits.js';
import {materialMark,materialRotation,updateMark} from '../play/materialMark.js';
// W3-02 Elements table (stream W3-creatures). ctx.elements = createElements(ctx) (built + ticked by World: registered system, phase 'post').
//
// One table maps hit element x target material to an effect + damage multiplier:
//   element = hit.element ?? hit.kind when kind is fire | ice | shock | water | magic
//   material = entity.material ?? def.material ?? part.props.material ?? inferred from id/tags
//              ('wood' 'metal' 'water' 'ice' 'flesh' 'ghost' 'fire' 'oil'; actors default 'flesh', scenery opts in).
//              Inferred (undeclared) materials only add effects and bonuses: their multipliers are clamped to >= 1, so
//              existing enemies never become tougher; declare `material` to get resistances / immunities.
// Effects: ignite (burning 4 s: 0.5 dmg/s, spreads to flammable things within 2 m), heat, steam, melt (thaw), freeze,
//   chill, douse (puts fire out), chain (shock arcs through metal / water / wet things, 3 hops), stun, soak (wet 6 s:
//   shock chains through you, ice freezes you longer, fire just steams), splatter (water on burning oil spreads it).
// Physical hits (slash pierce blunt shot ball) on ghosts do x0.35; magic on ghosts x2.
// Composition: registers ctx.hitHooks entry 'elements' (preHit/postHit around every actor's onHit, see play/Actor.js). Scenery parts opt in by defining
//   onElement(el, info) (oil puddles, metal plates, wet floors, shrines, braziers, crates in _base/creatures.js) or by a
//   flammable material; elemental projectiles flying past them and combat.explode areas reach them via sweep()/area().
// API: preHit(e, hit) -> {hit, fx, el, mat, cancel?}, postHit(e, hit, pre), apply(e, el, info), ignite(e, t), soak(e, t),
//   extinguish(e), area(pos, r, el, info), status(e) -> {burn, wet, stun}, materialOf(e), elementOf(hit),
//   infuse(el, seconds) (player hits gain the element; elemental shrines), infused -> {el, t} | null.
import * as THREE from 'three';

export const ELEMENTS = ['fire', 'ice', 'shock', 'water', 'wind', 'earth', 'light', 'shadow', 'magic']; // W3-12: 8 elements + neutral magic
export const ELEMENTS8 = ['fire', 'ice', 'shock', 'water', 'wind', 'earth', 'light', 'shadow'];
const KIND_EL = { fire: 'fire', ice: 'ice', shock: 'shock', water: 'water', magic: 'magic', wind: 'wind', earth: 'earth', light: 'light', shadow: 'shadow', frost: 'ice', storm: 'shock', bloom: 'earth' };
const PHYSICAL = new Set(['slash', 'pierce', 'blunt', 'shot', 'ball']);
const INSTANT = new Set(['stomp', 'pound', 'dive', 'head', 'star', 'shell', 'crush', 'explosion']);
export const TABLE = {
  fire: { wood: [1.5, 'ignite'], flesh: [1, 'ignite'], ghost: [1.25, 'ignite'], metal: [0.5, 'heat'], water: [0.25, 'steam'], ice: [2, 'melt'], fire: [0, 'absorb'], oil: [1, 'ignite'] },
  ice: { water: [1, 'freeze'], flesh: [1, 'chill'], wood: [1, 'chill'], metal: [1, 'chill'], fire: [2, 'douse'], ice: [0, 'absorb'], ghost: [1, 'chill'], oil: [1, 'none'] },
  shock: { metal: [1.5, 'chain'], water: [2, 'chain'], flesh: [1, 'stun'], wood: [0.5, 'none'], ice: [0.5, 'none'], ghost: [1.5, 'stun'], fire: [1, 'stun'], oil: [1, 'none'] },
  water: { fire: [3, 'douse'], flesh: [1, 'soak'], metal: [1, 'soak'], wood: [1, 'soak'], ghost: [0.5, 'soak'], ice: [1, 'soak'], water: [0, 'absorb'], oil: [1, 'splatter'] },
  magic: { ghost: [2, 'none'] },
  // W3-12 (B7): wind lofts, earth roots / cracks stone, light dazzles and burns shades, shadow hexes
  wind: { flesh: [1, 'loft'], wood: [1, 'loft'], cloth: [1.5, 'loft'], sand: [1, 'loft'], plant: [1, 'loft'], fire: [1.25, 'fan'], stone: [0.5, 'none'], metal: [0.75, 'none'], ghost: [1, 'loft'], shade: [1, 'loft'], water: [1, 'none'], ice: [1, 'none'], glass: [1, 'none'], oil: [1, 'none'] },
  earth: { flesh: [1, 'root'], metal: [1.25, 'root'], glass: [2, 'shatter'], ice: [1.5, 'shatter'], stone: [0.5, 'none'], plant: [0.5, 'grow'], water: [1, 'mud'], sand: [1, 'mud'], wood: [1, 'root'], fire: [1, 'douse'], ghost: [0.5, 'none'], shade: [1, 'root'], cloth: [1, 'root'], oil: [1, 'none'] },
  light: { ghost: [2, 'dazzle'], shade: [3, 'dazzle'], flesh: [1, 'dazzle'], metal: [1, 'dazzle'], glass: [1.5, 'dazzle'], plant: [0.75, 'grow'], wood: [1, 'none'], fire: [0.5, 'none'], water: [1, 'none'], ice: [1, 'melt'], stone: [1, 'none'], sand: [1, 'none'], cloth: [1, 'none'], oil: [1, 'none'] },
  shadow: { flesh: [1, 'hex'], metal: [1, 'hex'], wood: [1, 'hex'], plant: [1, 'hex'], stone: [1, 'hex'], ghost: [0, 'absorb'], shade: [0, 'absorb'], glass: [1, 'hex'], fire: [1, 'hex'], water: [1, 'hex'], ice: [1, 'hex'], sand: [1, 'hex'], cloth: [1, 'hex'], oil: [1, 'none'] },
};
// new materials (W3-12): stone, plant, cloth (cloth/paper), sand, glass, shade; old-element rows learn them
Object.assign(TABLE.fire, { plant: [1.5, 'ignite'], cloth: [2, 'ignite'], stone: [0.5, 'none'], sand: [0.75, 'glass'], glass: [1, 'heat'], shade: [1, 'ignite'] });
Object.assign(TABLE.ice, { plant: [1, 'chill'], cloth: [1, 'chill'], stone: [0.75, 'chill'], sand: [1, 'none'], glass: [1, 'chill'], shade: [1, 'chill'] });
Object.assign(TABLE.shock, { plant: [0.75, 'stun'], cloth: [1, 'stun'], stone: [0.25, 'none'], sand: [0.25, 'none'], glass: [0.5, 'none'], shade: [1.25, 'stun'] });
Object.assign(TABLE.water, { plant: [0.5, 'grow'], cloth: [1, 'soak'], stone: [1, 'soak'], sand: [1, 'mud'], glass: [1, 'soak'], shade: [1, 'soak'] });
Object.assign(TABLE.magic, { shade: [2, 'none'] });
export const EL_COLOR = { fire: 0xff7a2a, ice: 0x9fe8ff, shock: 0xfff06a, water: 0x6fd0ff, magic: 0xc58cff, wind: 0xd8fff0, earth: 0xb08a4e, light: 0xfff6c8, shadow: 0x6a4a9e };
const MAT_RULES = [
  [/ghost|spook|phantom|wisp|shade|spirit|specter|spectre|poltergeist|haunt|shylight/, 'ghost'],
  [/fire|lava|ember|flame|magma|blaze|inferno|cinder|pyro|torch|wyrm|dragon/, 'fire'],
  [/ice|frost|snow|yeti|penguin|glacier|frozen|rollo/, 'ice'],
  [/slime|jelly|fish|crab|squid|kraken|puddle|snapper|eel|octo|blob|ooze|water|tide|bubble|puffer|poffer|glimmer/, 'water'],
  [/robot|drone|bot\b|_bot|bots|mech|knight|armou?r|clock|turret|cannon|tin|iron|steel|metal|sentinel|golem|automaton|gear|saucer|android|cyborg|tank/, 'metal'],
  [/stone|rock|boulder|golem_stone|statue|gargoyle|pillar|brick|marble|granite/, 'stone'],
  [/glass|crystal|prism|mirror|gem|shard/, 'glass'],
  [/sand|dune|desert|scarab|sandy/, 'sand'],
  [/paper|cloth|kite|banner|flag|tent|sock|puppet|ragdoll|scarf/, 'cloth'],
  [/vine|plant|flower|leaf|bramble|cactus|mushroom|shroom|fern|thorn|seed|sprout|bloom/, 'plant'],
  [/tree|stump|log\b|_log|wood|plank|crate|barrel|scarecrow|treant|twig|hay|straw|fence|totem|bush|haystack/, 'wood'],
];
const FLAMMABLE = new Set(['wood', 'oil', 'flesh', 'ghost', 'plant', 'cloth']);
const _v = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3();
const isPlayerish = (o, ctx) => !!o && (o === ctx.player || o.isPlayer || o === 'player');

export function createElements(ctx) {
  const active = new Set();
  let sweepT = 0, auraT = 0;
  const burst = (k, p, o) => { try { ctx.particles?.burst(k, p, o); } catch (e) {} };
  const sfx = (n, p, o = {}) => { try { ctx.audio?.play(n, { pos: p, ...o }); } catch (e) {} };
  const center = (e, out = new THREE.Vector3()) => {
    const g=ctx.worldRef?.gravity,height=(e.body?.height??e.elemH??.6)*.5;
    if(g&&(e.gravityFrame||g.inFrame))return g.aimPoint(e,height,out);
    return out.set(e.pos.x,e.pos.y+height,e.pos.z);
  };
  const st = (e) => (e._es ||= { burn: 0, wet: 0, stun: 0, heat: 0, fxT: 0, dotT: 1, spreadT: 0.5 });

  const E = {
    infused: null,
    TABLE, ELEMENTS,
    elementOf(hit) { if (!hit) return null; return hit.element ?? KIND_EL[hit.kind] ?? null; },
    materialOf(e) {
      if (!e) return null;
      if (e._mat !== undefined) return e._mat;
      let m = e.material ?? e.def?.material ?? e.part?.props?.material ?? null;
      if (typeof m !== 'string' || !m) {
        m = null; e._matInferred = true; // inferred materials only ever ADD effects / bonuses (no resistances)
        const s = `${e.part?.type ?? ''} ${(e.def?.tags || []).join(' ')}`.toLowerCase();
        for (const [re, mat] of MAT_RULES) if (re.test(s)) { m = mat; break; }
        if (m && !e.isActor && m !== 'wood' && m !== 'metal' && m !== 'stone' && m !== 'glass' && m !== 'plant' && m !== 'cloth') m = null; // scenery opts in, except obvious wood / metal props
        if (!m && e.isActor && !e.isProp) m = 'flesh';
        if (m === 'fire' && !e.isActor) m = null;
      }
      e._mat = m; return m;
    },
    status(e) { return e?._es || null; },
    infuse(el, t = 20) {
      if (!ELEMENTS.includes(el)) return;
      E.infused = { el, t };
      const p = ctx.player; if (p?.pos) { burst('ring', p.pos.clone().setY(p.pos.y + 0.8), { size: 1.4, color: EL_COLOR[el] }); burst(el === 'fire' ? 'fire' : el, p.pos.clone().setY(p.pos.y + 1), { count: 16, color: EL_COLOR[el] }); }
      try { ctx.game?.toast?.(`${el[0].toUpperCase() + el.slice(1)} infusion! Your attacks carry ${el} for ${t | 0} s`); } catch (e) {}
    },
    // ---------------------------------------------------------------- hit composition
    preHit(e, hit) {
      if (!hit || hit._el) return null;
      let h = hit;
      if (E.infused && !h.element && !INSTANT.has(h.kind) && (isPlayerish(h.from, ctx) || isPlayerish(h.owner, ctx))) h = { ...h, element: E.infused.el };
      const el = E.elementOf(h), mat = E.materialOf(e), s = e._es;
      let mult = 1, fx = 'none';
      if (el && mat) { const row = TABLE[el]?.[mat]; if (row) { mult = row[0]; fx = row[1]; } }
      else if (!el && mat === 'ghost' && PHYSICAL.has(h.kind)) { mult = 0.35; fx = 'phase'; }
      // status modifiers
      if (s) {
        if (s.burn > 0 && (el === 'water' || el === 'ice')) fx = 'douse';
        if (s.wet > 0 && el === 'shock') { fx = 'chain'; mult = Math.max(mult, 1.5); }
        if (s.wet > 0 && el === 'ice' && e.freeze) fx = 'freeze';
        if (s.wet > 0 && el === 'fire') { fx = 'steam'; mult *= 0.5; }
      }
      if (el === 'fire' && e.frozenT > 0) fx = 'melt';
      if (e._matInferred && mult < 1) { mult = 1; if (fx === 'absorb' || fx === 'phase') fx = 'none'; }
      if (mult === 0 && !INSTANT.has(h.kind)) { E._absorb(e, el); return { cancel: true }; }
      if (mult !== 1 && !INSTANT.has(h.kind) && Number.isFinite(h.damage ?? 1)) h = { ...h, damage: (h.damage ?? 1) * mult };
      if (h === hit && fx === 'none') return null;
      return { hit: h, fx, el, mat };
    },
    postHit(e, hit, pre) { if (pre) E._effect(e, pre.fx, pre.el, hit); },
    // scenery / direct application (parts call this from onElement-aware code; sweeps and areas use it too)
    apply(e, el, info = {}) {
      if (!e || !el || e.alive === false) return;
      if (typeof e.onElement === 'function') { try { e.onElement(el, info, ctx); } catch (err) { console.error(err); } return; }
      const mat = E.materialOf(e); if (!mat) return;
      if (e.isActor && typeof e.onHit === 'function') { try { e.onHit({ kind: el === 'magic' ? 'magic' : el, element: el, damage: info.damage ?? 1, knock: 2, from: info.from ?? null, pos: info.pos }, ctx); } catch (err) { console.error(err); } return; }
      const row = TABLE[el]?.[mat]; if (!row) return;
      E._effect(e, row[1], el, null);
    },
    area(pos, r, el, info = {}) {
      if (!pos || !el) return;
      const list = ctx.world?.entitiesInRadius?.(pos, r, (x) => x.alive !== false && !x.isActor && (typeof x.onElement === 'function' || FLAMMABLE.has(E.materialOf(x)))) || [];
      for (const x of list) E.apply(x, el, { ...info, pos });
    },
    // ---------------------------------------------------------------- effects
    _absorb(e, el) { const c = center(e); burst('sparkle', c, { count: 6, color: EL_COLOR[el] ?? 0xffffff }); sfx('clang', c, { pitch: 1.5, volume: 0.4 }); try { e.poke?.(0.15); } catch (err) {} },
    _effect(e, fx, el, hit) {
      if (!fx || fx === 'none' || e.alive === false) return;
      const c = center(e);
      switch (fx) {
        case 'ignite': if (!e.dead && !e.dying) E.ignite(e, 4); break;
        case 'heat': { const s = st(e); s.heat = 2.5; active.add(e); burst('ember', c, { count: 5 }); break; }
        case 'steam': { const s = st(e); s.wet = 0; s.burn = 0; burst('smoke', c, { count: 8, color: 0xeef6ff }); sfx('fire', c, { pitch: 1.8, volume: 0.4 }); break; }
        case 'melt': try { e.thaw?.(); } catch (err) {} burst('splash', c, { count: 10 }); sfx('splash', c, { pitch: 1.4 }); break;
        case 'freeze': if (!e.dead && !e.dying && typeof e.freeze === 'function') { const s = st(e); try { e.freeze(s.wet > 0 ? 7 : 5); } catch (err) {} s.wet = 0; burst('ice', c, { count: 14 }); } break;
        case 'chill': { const s = st(e); if (s.wet > 0 && typeof e.freeze === 'function' && !e.dead) { try { e.freeze(7); } catch (err) {} s.wet = 0; } burst('ice', c, { count: 6 }); break; }
        case 'douse': E.extinguish(e); break;
        case 'soak': if (!e.dead) E.soak(e, 6); break;
        case 'stun': if (!e.dead && !e.dying) { const s = st(e); s.stun = 0.8; active.add(e); if ('stopT' in e) e.stopT = Math.max(e.stopT || 0, 0.7); try { e.hurtFlash?.(0.5, 0xfff06a); } catch (err) {} burst('shock', c, { count: 8 }); } break;
        case 'chain': E._chain(e, hit, 3); if (!e.dead && !e.dying && 'stopT' in e) e.stopT = Math.max(e.stopT || 0, 0.9); break;
        case 'phase': burst('magic', c, { count: 5 }); break;
        case 'splatter': E.area(e.pos, 3, 'fire'); break;
        default: E._fx8(e, fx, el, hit, c);
      }
    },
    ignite(e, t = 4) {
      if (!e || e.alive === false) return false;
      const s = st(e);
      if (s.wet > 0) { s.wet = Math.max(0, s.wet - 3); burst('smoke', center(e), { count: 6, color: 0xeef6ff }); return false; }
      if (e.fireproof && e.isActor) return false;
      if (!e.isActor && !(s.burn > 0) && active.size > 50) return false; // forest-fire budget
      const fresh = !(s.burn > 0);
      s.burn = Math.max(s.burn, t); s.dotT = fresh ? 0.6 : s.dotT; s.spreadT = Math.min(s.spreadT, 0.5);
      active.add(e);
      if (fresh) { burst('fire', center(e), { count: 10, size: 0.9 }); sfx('fire', e.pos, { volume: 0.6 }); try { e.onIgnite?.(ctx); } catch (err) {} }
      return true;
    },
    soak(e, t = 6) { const s = st(e); if (s.burn > 0) E.extinguish(e); s.wet = Math.max(s.wet, t); active.add(e); burst('splash', center(e), { count: 6 }); },
    extinguish(e) {
      const s = e?._es; if (!s || !(s.burn > 0)) return;
      s.burn = 0; burst('smoke', center(e), { count: 10, color: 0xdde6ee }); sfx('fire', e.pos, { pitch: 2, volume: 0.4 });
      E._glow(e, 0); try { e.onExtinguish?.(ctx); } catch (err) {}
    },
    _chain(src, hit, hops) {
      const seen = new Set([src]); let frontier = [src]; const dmg = Math.max(0.5, (hit?.damage ?? 1) * 0.75);
      for (let h = 0; h < hops && frontier.length; h++) {
        const next = [];
        for (const a of frontier) {
          const list = ctx.world?.entitiesInRadius?.(a.pos, 3.4, (x) => !seen.has(x) && x.alive !== false && !x.dead && !x.dying && !x.isProjectile && x !== ctx.player && (x._es?.wet > 0 || E.materialOf(x) === 'metal' || E.materialOf(x) === 'water' || (typeof x.onElement === 'function' && x.conductive))) || [];
          for (const x of list) {
            if (next.length > 6) break;
            seen.add(x); next.push(x);
            E._arc(center(a, _a), center(x, _b));
            if (typeof x.onElement === 'function') { try { x.onElement('shock', { chain: true, from: hit?.from }, ctx); } catch (err) {} continue; }
            if (x.isPal || x.friendly) continue;
            if (x.isActor && typeof x.onHit === 'function') { try { x.onHit({ kind: 'shock', element: 'shock', damage: dmg, knock: 1, from: hit?.from ?? null, _el: true, chained: true }, ctx); } catch (err) { console.error(err); } if ('stopT' in x && !x.dead) x.stopT = Math.max(x.stopT || 0, 0.7); }
          }
        }
        frontier = next;
      }
      if (seen.size > 1) sfx('zap', src.pos, { pitch: 0.8 });
    },
    _arc(a, b) { const n = Math.min(8, Math.max(2, Math.round(a.distanceTo(b) / 0.5))); for (let i = 0; i <= n; i++) { _v.lerpVectors(a, b, i / n); _v.x += (Math.random() - 0.5) * 0.25; _v.y += (Math.random() - 0.5) * 0.25; burst('shock', _v.clone(), { count: 1, size: 0.6, speed: 0.4, color: 0xfff06a }); } },
    _glow(e, k, col) { if ('glow' in e && e.glowColor?.setHex) { if (k > 0) e.glowColor.setHex(col); if (!(e.frozenT > 0)) e.glow = k; } },
    _dot(e, n) {
      if (!e.isActor || e.dead || e.dying || !Number.isFinite(e.hp)) return;
      try { if (e.hurtFlash) e.hurtFlash(0.18, 0xff8a1f); else e.hitFlash?.(0.2); } catch (err) {}
      // P5: bosses take damage only through their own onHit (phases, hit pips, loot / goal star drop): a burn tick that
      // lowered hp directly could finish a boss with die('burn') and skip its goal star (Sunny Summit soft-lock)
      if (e.isBoss || e.def?.boss || e.def?.tags?.includes?.('boss')) return;
      e.hp -= n;
      if (e.hp <= 0) { try { e.thaw?.(); e.die?.(typeof e.applyDamage === 'function' ? 'burn' : 'launch', { kind: 'fire', element: 'fire', from: null }); } catch (err) { console.error(err); } }
    },
    // ---------------------------------------------------------------- tick
    update(dt) {
      try { E._tick8(dt); } catch (err) { if (!E._t8err) { E._t8err = 1; console.error(err); } }
      for (const e of active) {
        const s = e._es;
        if (!s || e.alive === false || (e.dead && !e.dying && e.isActor) || e._removed) { if (s && e.alive !== false) { s.burn = 0; } active.delete(e); continue; }
        const c = center(e, _a);
        if (s.burn > 0) {
          s.burn -= dt; s.fxT -= dt; s.dotT -= dt; s.spreadT -= dt;
          if (s.fxT <= 0) { s.fxT = 0.12; burst('fire', c.clone(), { count: 2, size: 0.55 + (e.body?.radius ?? 0.4) * 0.5, speed: 1.6 }); if (Math.random() < 0.5) burst('ember', c.clone(), { count: 1, speed: 2.5 }); }
          if (e.isActor) E._glow(e, 0.55 + Math.sin(ctx.time * 20) * 0.15, 0xff6a10);
          if (s.dotT <= 0) { s.dotT = 1; E._dot(e, 0.5); try { e.onBurnTick?.(ctx); } catch (err) {} }
          if (s.spreadT <= 0 && !e.dead) {
            s.spreadT = 0.5;
            const list = ctx.world?.entitiesInRadius?.(e.pos, 2 + (e.body?.radius ?? 0), (x) => x !== e && x.alive !== false && !x.dead && !x.isProjectile && x !== ctx.player && !x.isPal && !(x._es?.burn > 0) && (typeof x.onElement === 'function' ? !!x.flammable : FLAMMABLE.has(E.materialOf(x)) && (E.materialOf(x) !== 'flesh' || Math.random() < 0.25))) || [];
            for (const x of list) { if (typeof x.onElement === 'function') { try { x.onElement('fire', { spread: true }, ctx); } catch (err) {} } else if (Math.random() < 0.7) E.ignite(x, 4); }
          }
          if (s.burn <= 0) { E._glow(e, 0); burst('smoke', c.clone(), { count: 5 }); try { e.onBurnOut?.(ctx); if (!e.isActor && typeof e.onElement !== 'function' && typeof e.onHit === 'function') e.onHit({ kind: 'fire', element: 'fire', damage: 2, _el: true }, ctx); } catch (err) {} }
        }
        if (s.wet > 0) { s.wet -= dt; s.fxT -= dt * (s.burn > 0 ? 0 : 1); if (s.fxT <= 0) { s.fxT = 0.35; burst('splash', _b.set(c.x + (Math.random() - 0.5) * 0.4, c.y + 0.2, c.z + (Math.random() - 0.5) * 0.4).clone(), { count: 1, size: 0.25, speed: 0.6, color: 0x7fd6ff }); } }
        if (s.stun > 0) { s.stun -= dt; if (Math.random() < dt * 12) burst('shock', c.clone(), { count: 1, size: 0.5, speed: 1.5 }); }
        if (s.heat > 0) { s.heat -= dt; if (e.isActor) E._glow(e, s.heat > 0 ? 0.35 : 0, 0xff3a10); }
        if (!(s.burn > 0) && !(s.wet > 0) && !(s.stun > 0) && !(s.heat > 0) && !E._has8(s)) active.delete(e);
      }
      // infusion timer + aura
      if (E.infused) {
        E.infused.t -= dt;
        const p = ctx.player;
        if ((auraT -= dt) <= 0 && p?.pos && !p.dead) { auraT = 0.12; const el = E.infused.el; burst(el === 'fire' ? 'ember' : el === 'water' ? 'bubble' : el, _v.set(p.pos.x + (Math.random() - 0.5) * 0.6, p.pos.y + 0.6 + Math.random() * 0.8, p.pos.z + (Math.random() - 0.5) * 0.6).clone(), { count: 1, size: 0.5, speed: 0.8, color: EL_COLOR[el] }); }
        if (E.infused.t <= 0) { try { ctx.game?.toast?.('Infusion faded'); } catch (e) {} E.infused = null; }
      }
      // elemental projectiles sweep past scenery (oil, plates, shrines, braziers, wooden crates)
      if ((sweepT -= dt) <= 0) {
        sweepT = 0.05;
        const pl = ctx.projectiles || [];
        for (const pr of pl) {
          if (!pr || pr.alive === false) continue;
          const h = pr.hitOverride || pr.rec?.hit; let el = h ? (h.element ?? KIND_EL[h.kind]) : null;
          if (!el && E.infused && pr.fromPlayer) el = E.infused.el;
          if (!el) continue;
          const at=typeof pr.center==='function'?pr.center(new THREE.Vector3()):pr.pos;
          const list = ctx.world?.entitiesInRadius?.(at, (pr.rec?.radius ?? 0.2) + 0.7, (x) => !x.isActor && x.alive !== false && (typeof x.onElement === 'function' || FLAMMABLE.has(E.materialOf(x)))) || [];
          for (const x of list) { const hs = (pr._elHit ||= new Set()); if (hs.has(x)) continue; hs.add(x); E.apply(x, el, { from: pr.owner, pos: at.clone(), projectile: pr }); }
        }
      }
    },
    dispose() { active.clear(); E.infused = null; try { E._dispose8(); } catch (err) {} const hk = ctx.hitHooks, i = hk ? hk.indexOf(hook) : -1; if (i >= 0) hk.splice(i, 1); },
  };
  // hit hook: element x material multiplier before the hit, effect (ignite / freeze / chain ...) after it
  const hook = { name: 'elements', pre: (e, hit) => { const pre = E.preHit(e, hit); if (!pre) return undefined; return pre.cancel ? { cancel: true } : { hit: pre.hit, data: pre }; }, post: (e, hit, pre) => { if (pre) E.postHit(e, hit, pre); } };
  if (Array.isArray(ctx.hitHooks)) ctx.hitHooks.push(hook);
  installW3(E, ctx, { burst, sfx, center, st, active });
  return E;
}

// =====================================================================================================================
// W3-12 (mech_combat B7): eight elements, 9 statuses, 11 surfaces.
//   setStatus(e, id, t) / clearStatus(e, id) / hasStatus(e, id)   ids: STATUS_IDS (burning wet chilled stunned lofted rooted dazzled
//     hexed brittle; 'frozen' = chilled twice or chilled while wet). Brittle also appears on its own when fire and ice land within 3 s.
//   surface(pos, r, kind, t, {variant}) -> surface   kinds: SURFACE_KINDS (flame puddle ice charged oil mud bramble glow shade updraft
//     paint[slick|sticky|bouncy]); 24 live at most (oldest goes). Overlapping
//     patches of the same kind, support, lifetime class and owner can merge.
//   clearSurface(pos, r, kind?), surfaceAt(pos, kind?) -> surface | null, surfaces() -> live list, react(surface, element),
//   tunePlayer(t) (called by loadout.tuning: friction / speed on surfaces and statuses).
// Elements reach surfaces through area(), elemental projectiles flying over them and direct react() calls.
// =====================================================================================================================
export const STATUS_IDS = ['burning', 'wet', 'chilled', 'stunned', 'lofted', 'rooted', 'dazzled', 'hexed', 'brittle'];
export const STATUS_INFO = {
  burning: { label: 'Burning', el: 'fire', color: 0xff7a2a, desc: '0.5 damage a second, spreads to wood and plants. Water or a roll puts it out.' },
  wet: { label: 'Wet', el: 'water', color: 0x6fd0ff, desc: 'Shock chains through it; ice freezes it for longer. Fire or time dries it.' },
  chilled: { label: 'Chilled', el: 'ice', color: 0x9fe8ff, desc: 'Slowed. A second ice hit (or being wet) freezes it solid: carry it, slide it.' },
  stunned: { label: 'Stunned', el: 'shock', color: 0xfff06a, desc: 'Cannot act for 1.5 s.' },
  lofted: { label: 'Lofted', el: 'wind', color: 0xd8fff0, desc: 'Airborne and floaty for 2 s; launches do double.' },
  rooted: { label: 'Rooted', el: 'earth', color: 0xb08a4e, desc: 'Cannot move (can still attack); fliers are pulled down. Fire or a heavy hit frees it.' },
  dazzled: { label: 'Dazzled', el: 'light', color: 0xfff6c8, desc: 'Attacks miss-aim, sentry eyes are blinded, shades show up.' },
  hexed: { label: 'Hexed', el: 'shadow', color: 0x9a6ad8, desc: 'The next hit it takes does double and its guard drops. Light clears it.' },
  brittle: { label: 'Brittle', el: 'fire+ice', color: 0xdff4ff, desc: 'Fire then ice (or ice then fire) within 3 s: armour gone, the next blunt hit shatters.' },
};
const ST_KEY = { burning: 'burn', wet: 'wet', chilled: 'chill', stunned: 'stun', lofted: 'loft', rooted: 'root', dazzled: 'dazzle', hexed: 'hexed', brittle: 'brittle', frozen: 'chill' };
export const SURFACE_KINDS = ['flame', 'puddle', 'ice', 'charged', 'oil', 'mud', 'bramble', 'glow', 'shade', 'updraft', 'paint'];
export const SURFACES = {
  flame: { label: 'Flame patch', color: 0xff6a1a, opacity: 0.55, desc: 'Burns whatever stands in it. Water makes steam; wind spreads it.' },
  puddle: { label: 'Puddle', color: 0x4fb4ff, opacity: 0.5, desc: 'Soaks walkers, a little slippery. Ice turns it to an ice sheet, shock charges it.' },
  ice: { label: 'Ice sheet', color: 0xcff4ff, opacity: 0.7, desc: 'Very low friction: fast slides. Fire melts it back to a puddle.' },
  charged: { label: 'Charged puddle', color: 0xfff06a, opacity: 0.6, desc: 'Stuns on entry for 4 s, then drains back to a puddle.' },
  oil: { label: 'Oil slick', color: 0x2a2030, opacity: 0.75, desc: 'Slows walkers. Fire turns it into a big flame patch.' },
  mud: { label: 'Mud', color: 0x6b4a2a, opacity: 0.8, desc: 'No running; heavy landings get stuck. Fire bakes it into a solid clay step.' },
  bramble: { label: 'Bramble', color: 0x3f7a2a, opacity: 0.8, desc: 'Thorns hurt walkers. Fire burns it away.' },
  glow: { label: 'Glow pool', color: 0xfff2a8, opacity: 0.45, desc: 'Reveals hidden things inside, dazzles foes, dispels shade.' },
  shade: { label: 'Shade pool', color: 0x2a1a44, opacity: 0.6, desc: 'Hides you from sentries while inside. Light cancels it.' },
  updraft: { label: 'Updraft', color: 0xc8fff0, opacity: 0.35, desc: 'Lifts anything inside. Fire makes it a hot updraft (x1.5).' },
  paint: { label: 'Paint', color: 0xff5ab0, opacity: 0.7, desc: 'Slick (blue), sticky (purple) or bouncy (pink). Water washes it off.' },
};
const PAINT_COL = { slick: 0x4dc4ff, sticky: 0x9a5cff, bouncy: 0xff5ab0 };
const SURF_CAP = 24;

function installW3(E, ctx, H) {
  const { burst, sfx, center, st, active } = H;
  const list = [];
  const root = () => ctx.root || ctx.scene;
  const roots=new Set();
  let geo = null, enemyT = 0, sweepT2 = 0, pAir = true;
  const _p = new THREE.Vector3();
  const now = () => ctx.time || 0;
  const isP = (e) => e === ctx.player;
  const Y=new THREE.Vector3(0,1,0),offset=new THREE.Vector3(),normal=new THREE.Vector3();
  const frame=()=>ctx.worldRef?.gravity?.inFrame;
  const scenePoint=pos=>frame()?new THREE.Vector3().copy(pos).applyQuaternion(frame().q):pos;
  const localPoint=pos=>frame()?pos.clone().applyQuaternion(frame().inv):pos;
  const velocity=e=>isP(e)?e.vel:e.body?.vel;
  function addAxis(v,axis,k){
    v.x+=axis.x*k;v.y+=axis.y*k;v.z+=axis.z*k;
  }
  // A hit callback can run in the attacker's frame. Affected bodies can
  // have a different up vector, or still be in scene coordinates.
  function actorUp(e){
    normal.copy(Y);
    if(e.gravityFrame)normal.applyQuaternion(e.gravityFrame.q);
    if(frame()&&ctx.worldRef.gravity.localVectors?.has(velocity(e)))normal.applyQuaternion(frame().inv);
    return normal;
  }
  function traction(e,k){
    const v=velocity(e);if(!v)return;
    const axis=actorUp(e),speed=axis.dot(v);
    v.x*=k;v.y*=k;v.z*=k;addAxis(v,axis,speed*(1-k));
  }
  function lift(e,speed){
    const v=velocity(e);if(!v)return;
    const axis=actorUp(e);
    addAxis(v,axis,Math.max(0,speed-axis.dot(v)));
    if(e.body)e.body.grounded=false;
    if(isP(e)&&e.grounded&&!e.mounted){
      e.grounded=false;e.jumpCutDone=true;e.coyoteT=1;e.setState?.('fall');
    }
  }
  function inPatch(s,point,lo=-.6,hi=s.kind==='updraft'?8:.9,reach=s.r){
    const d=offset.subVectors(point,s.pos),height=d.dot(s.axis);
    return height>=lo&&height<=hi&&d.lengthSq()-height*height<=reach*reach;
  }
  function lay(s){
    if(!s.mesh)return;
    s.mesh.quaternion.copy(s.mark.rotation);s.ring.quaternion.copy(s.mark.rotation);
    s.mesh.position.copy(s.pos).addScaledVector(s.axis,.03+(list.indexOf(s)%6)*.004);
    s.ring.position.copy(s.pos).addScaledVector(s.axis,.06);
  }
  function follow(s){
    if(!s.mark.field||(ctx.tick!=null&&s._movedTick===ctx.tick))return;
    s._movedTick=ctx.tick;
    updateMark(s.mark);s.axis.copy(Y).applyQuaternion(s.mark.rotation);lay(s);
  }
  function emit(s,k,pos,o){
    const q=s.mark.rotation.clone();
    burst(k,localPoint(pos),{...o,frame:q,worldFrame:q});
  }
  function replace(s,kind,t,o={}){
    E._removeSurface(s);
    const next=E.surface(s.pos,s.r*(o.k??1),kind,t,{...o,mark:s.mark,source:s.source,from:s.from});
    if(s.source?.made===s)s.source.made=next;
    return next;
  }
  function pinRoots(e){
    const mesh=e._cbRootMesh;
    mesh.position.copy(e.pos);
    if(frame()&&ctx.worldRef.gravity.localVectors?.has(e.pos))mesh.position.applyQuaternion(frame().q);
    mesh.quaternion.copy(e.gravityFrame?.q||identity);
  }
  const identity=new THREE.Quaternion();
  function removeRoots(e){
    const g=e._cbRootMesh;
    g.parent?.remove(g);
    g.children[0].material.dispose();
    for(const m of g.children)m.geometry.dispose();
    roots.delete(e);e._cbRootMesh=null;
  }
  const foes = (pos, r, f) => ctx.world?.entitiesInRadius?.(pos, r, (x) => x.isActor && x !== ctx.player && !x.dead && !x.dying && !x.isPal && !x.friendly && !x.isProjectile && (!f || f(x))) || [];
  Object.assign(E, {
    ELEMENTS8, STATUS_IDS, STATUS_INFO, SURFACES, SURFACE_KINDS,
    _has8(s) { return s.chill > 0 || s.loft > 0 || s.root > 0 || s.dazzle > 0 || s.hexed > 0 || s.brittle > 0; },
    hasStatus(e, id) { const s = e?._es; if (!s) return false; if (id === 'frozen') return e.frozenT > 0; return (s[ST_KEY[id]] || 0) > 0; },
    clearStatus(e, id) { const s = e?._es; if (!s) return; if (id === 'burning') return E.extinguish(e); const k = ST_KEY[id]; if (k) s[k] = 0; if (id === 'rooted' && e._cbRootMesh) e._cbRootMesh.visible = false; },
    // setStatus(e, id, seconds): the one entry point for statuses from hits, spells, surfaces and rules
    setStatus(e, id, t = 3) {
      if (!e || e.alive === false || e.dead) return false;
      if (id === 'burning' || id === 'burn') return E.ignite(e, t);
      if (id === 'wet' || id === 'soak') { E.soak(e, t); return true; }
      if (id === 'frozen') { if (typeof e.freeze === 'function' && !isP(e)) { try { e.freeze(t); } catch (err) {} return true; } id = 'chilled'; }
      const s = st(e), k = ST_KEY[id]; if (!k) return false;
      const c = center(e);
      if (isP(e)) {
        if (id === 'stunned') { try { e.stun?.(Math.min(t, 1.2)); } catch (err) {} return true; }
        if (id === 'lofted'&&!e.mounted)lift(e,8);
        s[k] = Math.max(s[k] || 0, Math.min(t, id === 'rooted' ? 1.2 : 4)); active.add(e); return true;
      }
      if (id === 'chilled') {
        if ((s.chill > 0 || s.wet > 0) && typeof e.freeze === 'function') { try { e.freeze(s.wet > 0 ? 7 : 5); } catch (err) {} s.chill = 0; s.wet = 0; burst('ice', c, { count: 14 }); sfx('freeze', c); return true; }
        burst('ice', c, { count: 6 });
      }
      if (id === 'stunned') { if ('stopT' in e) e.stopT = Math.max(e.stopT || 0, Math.min(t, 1.5)); try { e.hurtFlash?.(0.5, 0xfff06a); } catch (err) {} burst('shock', c, { count: 8 }); }
      if (id === 'lofted') { lift(e,7); burst('ring', c, { size: 1, color: 0xd8fff0 }); }
      if (id === 'rooted') { burst('debris', e.pos.clone(), { count: 8, color: 0x8a6a3a }); E._rootMesh(e, true); }
      if (id === 'dazzled') { burst('sparkle', c, { count: 12, color: 0xfff6c8 }); e.dazzled = true; e.blinded = true; if ('stopT' in e) e.stopT = Math.max(e.stopT || 0, 0.4); }
      if (id === 'hexed') { burst('magic', c, { count: 10, color: 0x9a6ad8 }); }
      if (id === 'brittle') { burst('sparkle', c, { count: 10, color: 0xdff4ff }); sfx('clang', c, { pitch: 1.8, volume: 0.4 }); }
      s[k] = Math.max(s[k] || 0, t); active.add(e);
      try { ctx.events?.emit('status', { entity: e, id, t }); } catch (err) {}
      return true;
    },
    _rootMesh(e, on) {
      if (!on) { if (e._cbRootMesh) e._cbRootMesh.visible = false; return; }
      if (!e._cbRootMesh && root()) {
        const g = new THREE.Group(), m = new THREE.MeshLambertMaterial({ color: 0x6b4a2a });
        for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; const v = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.7, 5), m); v.position.set(Math.cos(a) * 0.45, 0.25, Math.sin(a) * 0.45); v.rotation.z = Math.cos(a) * 0.5; v.rotation.x = -Math.sin(a) * 0.5; g.add(v); }
        root().add(g); e._cbRootMesh = g;roots.add(e);
      }
      if (e._cbRootMesh) { e._cbRootMesh.visible = true; const r = (e.body?.radius ?? 0.45) / 0.45; e._cbRootMesh.scale.setScalar(Math.max(0.6, r));pinRoots(e); }
    },
    _fx8(e, fx, el, hit, c) {
      if (e.dead || e.dying) { if (fx === 'shatter' || fx === 'glass') burst('sparkle', c, { count: 12, color: 0xdff4ff }); return; }
      switch (fx) {
        case 'loft': E.setStatus(e, 'lofted', 2); break;
        case 'fan': E.ignite(e, 5); E.area(e.pos, 3, 'fire'); break;
        case 'root': E.setStatus(e, 'rooted', 2.5); break;
        case 'shatter': E.setStatus(e, 'brittle', 3); burst('sparkle', c, { count: 12, color: 0xdff4ff }); break;
        case 'grow': burst('leaf', c, { count: 8, color: 0x7dff6a }); break;
        case 'mud': E.setStatus(e, 'rooted', 1.2); burst('splash', c, { count: 6, color: 0x6b4a2a }); break;
        case 'glass': burst('sparkle', c, { count: 8, color: 0xbfefff }); break;
        case 'dazzle': E.setStatus(e, 'dazzled', 3); if (E.materialOf(e) === 'shade' || E.materialOf(e) === 'ghost') e._cbRevealed = 4; break;
        case 'hex': E.setStatus(e, 'hexed', 6); break;
      }
    },
    // ------------------------------------------------------------------------------------------------- surfaces
    surfaces() { return list; },
    surface(pos, r = 2, kind = 'puddle', t = 8, o = {}) {
      if (!pos || !SURFACES[kind]) return null;
      // Store a scene mark once. Reactions reuse it, including when a
      // projectile is updating inside another controller's coordinates.
      let mark=o.mark;
      if(!mark){
        const f=frame(),v=new THREE.Vector3().copy(pos);
        const owner=(o.collider?.original||o.collider)?.owner;
        let support=o.source||owner||null,axis=o.axis;
        if(o.hitNormal) {
          pos=scenePoint(v);axis=scenePoint(new THREE.Vector3().copy(o.hitNormal));
        }else if(o.source){
          const sourceFrame=ctx.worldRef?.gravity?.sample(o.source);
          const q=sourceFrame?.field?sourceFrame.q:materialRotation(o.source);
          axis=Y.clone().applyQuaternion(q);
        }else if(f?.orbit&&!axis){
          const at=markOnPlanet(f,v);pos=at.pos;axis=at.axis;
          support=f.orbit.ground?.owner||f.field;
        }else if(!axis){
          pos=scenePoint(v);axis=scenePoint(Y);
          const hit=ctx.world?.groundAt?.(v.x,v.z,v.y+.12,.32);
          support=hit?.collider?.owner||null;
        }
        if(!axis?.lengthSq?.())axis=Y;
        const q=new THREE.Quaternion().setFromUnitVectors(Y,axis.clone().normalize());
        mark=materialMark(new THREE.Vector3().copy(pos),q,support?.pos&&!support.isActor?support:null);
      }
      pos=mark.pos;
      const axis=Y.clone().applyQuaternion(mark.rotation);
      r = Math.max(0.4, Math.min(10, +r || 2)); t = Math.max(0.5, +t || 8);
      const variant = kind === 'paint' ? (PAINT_COL[o.variant] ? o.variant : 'bouncy') : null;
      // Disposing a caster's effects must never take a nearby puzzle or
      // another caster's attack with it, even after a surface reaction.
      for (const s of list) if (!s.source&&!o.source&&s.from===(o.from??null)&&s.permanent===!!o.permanent&&
          s.mark.field===mark.field&&s.kind===kind&&s.variant===variant&&axis.dot(s.axis)>.85&&
          inPatch(s,pos,-1,1,(s.r+r)*.6)) {
        s.r = Math.min(8, Math.max(s.r, s.r + r * 0.3)); s.t = Math.max(s.t, t); s.t0 = Math.max(s.t0, s.t); E._visual(s); return s;
      }
      while (list.length >= SURF_CAP) E._removeSurface(list[0]);
      const s = { axis,kind,variant,pos,mark,source:o.source, r, t, t0: t, hot: !!o.hot, mesh: null, ring: null, fxT: 0, inside: new Set(), from: o.from ?? null, permanent: !!o.permanent };
      list.push(s); E._visual(s);
      try { ctx.events?.emit('surface', { kind, pos: s.pos, r }); } catch (err) {}
      return s;
    },
    clearSurface(pos, r = 3, kind = null) {
      const at=pos&&scenePoint(pos),h=Math.max(1,r);
      for(const s of [...list]){
        follow(s);
        if((!kind||s.kind===kind)&&(!at||inPatch(s,at,-h,h,s.r+r)))E._removeSurface(s);
      }
    },
    surfaceAt(pos, kind = null) {
      if (!pos) return null; let best = null;
      pos=scenePoint(pos);
      for(const s of list){
        if(kind&&s.kind!==kind)continue;
        follow(s);
        if(inPatch(s,pos))best=s;
      }
      return best;
    },
    _removeSurface(s) { const i = list.indexOf(s); if (i >= 0) list.splice(i, 1); if (s.mesh) { s.mesh.parent?.remove(s.mesh); s.mesh.material.dispose(); } if (s.ring) { s.ring.parent?.remove(s.ring); s.ring.material.dispose(); s.ring.geometry.dispose(); } s.mesh = null; s.ring = null; },
    _visual(s) {
      const R = root(); if (!R) return;
      geo ||= new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2);
      const def = SURFACES[s.kind], col = s.variant ? PAINT_COL[s.variant] : (s.hot && s.kind === 'updraft' ? 0xffc89a : def.color);
      if (!s.mesh) {
        s.mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: def.opacity, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
        s.mesh.renderOrder = 3; s.mesh.name = 'surface_' + s.kind; R.add(s.mesh);
        // lifetime ring: shrinks as time runs out (B3.7: makers / players can see time left)
        s.ring = new THREE.Mesh(new THREE.RingGeometry(0.94, 1, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, depthWrite: false }));
        s.ring.renderOrder = 4; R.add(s.ring);
      }
      s.mesh.material.color.setHex(col);
      s.mesh.scale.setScalar(s.r);s.ring.scale.setScalar(s.r);s.ring.visible=!s.permanent;
      lay(s);
    },
    // react(surface, element): the surface combos (B7.2)
    react(s, el) {
      if (!s || !el || !list.includes(s)) return;
      follow(s);
      const p=s.pos,k=s.kind,swap=(nk,t=8,o={})=>replace(s,nk,t,o);
      const burst=(kind,at,opts)=>emit(s,kind,at,opts);
      const steam=()=>{
        burst('smoke',p.clone().addScaledVector(s.axis,.5),{count:18,size:1.4,color:0xf0f6ff,speed:2});
        sfx('fire',p,{pitch:1.8,volume:.5});
        for(const x of foes(localPoint(p),s.r+.5))if((x.body?.radius??.5)<.6)lift(x,5);
      };
      if (el === 'fire') {
        if (k === 'oil' || k === 'bramble') { sfx('fire', p, { volume: 0.8 }); return swap('flame', 7, { k: k === 'oil' ? 1.4 : 1 }); }
        if (k === 'puddle' || k === 'charged') { steam(); return E._removeSurface(s); }
        if (k === 'ice') { burst('splash', p.clone(), { count: 12 }); return swap('puddle', 10); }
        if (k === 'mud') {
          E._removeSurface(s);
          const step=ctx.spawn?.('cb_temp_shape',{pos:localPoint(p).clone(),props:{shape:'disc',w:s.r*2,h:.2,color:0xb0704a,life:14,solid:true}});
          if(step){
            step.arenaMark=s.mark;
            step._colTilt=s.mark.rotation.toArray();
            ctx.world?._refreshOwner?.(step);
          }
          burst('debris',p.clone(),{count:10,color:0xb0704a});return;
        }
        if (k === 'updraft') { s.hot = true; E._visual(s); return; }
        if (k === 'paint') return;
      }
      if (el === 'water') { if (k === 'flame') { steam(); return swap('puddle', 8); } if (k === 'paint') { burst('splash', p.clone(), { count: 10, color: PAINT_COL[s.variant] }); return E._removeSurface(s); } if (k === 'puddle') { s.t = Math.max(s.t, 10); s.r = Math.min(8, s.r + 0.3); E._visual(s); return; } }
      if (el === 'ice') { if (k === 'puddle' || k === 'charged') { burst('ice', p.clone(), { count: 16 }); sfx('freeze', p); return swap('ice', 12); } if (k === 'flame') { steam(); return E._removeSurface(s); } }
      if (el === 'shock') { if (k === 'puddle') { burst('shock', p.clone().addScaledVector(s.axis,.2), { count: 14 }); sfx('zap', p); const n = swap('charged', 4); if (n) n._drain = true; return n; } }
      if (el === 'earth') { if (k === 'puddle') return swap('mud', 12); }
      if (el === 'wind') {
        if (k === 'flame') {
          const w=ctx.weather?.wind||ctx.player?.facing;
          const d=new THREE.Vector3(w?.x??1,w?.y??0,w?.z??0).projectOnPlane(s.axis);
          if(d.lengthSq()<1e-8)d.set(0,0,1).applyQuaternion(s.mark.rotation);
          const at=p.clone().addScaledVector(d.normalize(),s.r*1.6);
          E.surface(at,s.r*.8,'flame',s.t*.8,{mark:materialMark(at,s.mark.rotation,s.mark.field),from:s.from});
          return;
        }
        if (k === 'updraft') { s.t += 3; return; }
      }
      if (el === 'light' && k === 'shade') { burst('sparkle', p.clone(), { count: 14, color: 0xfff6c8 }); return E._removeSurface(s); }
      if (el === 'shadow' && k === 'glow') { burst('magic', p.clone(), { count: 14, color: 0x6a4a9e }); return E._removeSurface(s); }
    },
    // loadout.tuning(t) -> friction / speed from surfaces and the player's statuses
    tunePlayer(t) {
      const p = ctx.player; if (!p?.pos) return;
      const s = p.grounded !== false ? E.surfaceAt(p.pos) : null, es = p._es;
      if (s) {
        if (s.kind === 'ice' || (s.kind === 'paint' && s.variant === 'slick')) { t.groundGrip = Math.min(t.groundGrip ?? 75, 4); t.runSpeed *= 1.15; }
        else if (s.kind === 'puddle' || s.kind === 'charged') t.groundGrip = (t.groundGrip ?? 75) * 0.9;
        else if (s.kind === 'mud') t.runSpeed *= 0.55;
        else if (s.kind === 'oil') t.runSpeed *= 0.7;
        else if (s.kind === 'paint' && s.variant === 'sticky') t.runSpeed *= 0.6;
        else if (s.kind === 'bramble') t.runSpeed *= 0.8;
      }
      if (es?.chill > 0) t.runSpeed *= 0.6;
      if (es?.root > 0) t.runSpeed *= 0.05;
    },
    _tick8(dt) {
      const p = ctx.player, tt = now();
      // statuses on actors
      for(const e of roots)if(e.dead||e.alive===false||e._removed)removeRoots(e);
      for (const e of active) {
        const s = e._es; if (!s || e.dead || e.alive === false) continue;
        const pl = isP(e);
        if (s.chill > 0) { s.chill -= dt; if(!pl)traction(e,.85); if (Math.random() < dt * 6) burst('ice', center(e), { count: 1, size: 0.4, speed: 0.4 }); }
        if (s.loft > 0) {
          s.loft-=dt;
          const v=velocity(e),axis=actorUp(e),speed=v&&axis.dot(v);
          if(speed<0)addAxis(v,axis,speed*(Math.pow(.04,dt)-1));
          if(!pl&&e.body?.grounded&&s.loft<1.7)s.loft=0;
        }
        if (s.root > 0) {
          s.root-=dt;
          if(!pl&&e.body?.vel){
            traction(e,0);
            const axis=actorUp(e);
            if(e.flying&&axis.dot(e.body.vel)>-6)addAxis(e.body.vel,axis,-25*dt);
          }
          if(e._cbRootMesh)pinRoots(e);
          if(s.root<=0||s.burn>0){s.root=0;E._rootMesh(e,false)}
        }
        if (s.dazzle > 0) { s.dazzle -= dt; if (Math.random() < dt * 5) burst('sparkle', e.pos.clone().addScaledVector(actorUp(e),(e.body?.height??1)+.2), { count: 1, size: 0.4, color: 0xfff6c8 }); if (s.dazzle <= 0) { e.dazzled = false; e.blinded = false; } }
        if (s.hexed > 0) { s.hexed -= dt; if (Math.random() < dt * 4) burst('magic', center(e).clone(), { count: 1, size: 0.4, color: 0x9a6ad8 }); }
        if (s.brittle > 0) s.brittle -= dt;
      }
      // surfaces
      if(!list.length){
        if(p){p._cbShade=p._cbGlow=false;pAir=!p.grounded}
        return;
      }
      for (const s of [...list]) {
        const field=s.mark.field;
        if(field&&(field.alive===false||field.inactive)){E._removeSurface(s);continue}
        follow(s);
        if (!s.permanent) s.t -= dt;
        if (s.t <= 0) { if (s._drain)replace(s,'puddle',8,{permanent:!!s.source}); else E._removeSurface(s); continue; }
        if (s.mesh) { const f = s.permanent ? 1 : Math.min(1, s.t / 1.2); s.mesh.material.opacity = SURFACES[s.kind].opacity * f; if (s.ring) { s.ring.scale.setScalar(s.r * (s.permanent ? 1 : Math.max(0.05, s.t / s.t0))); s.ring.visible = !s.permanent; } }
        if ((s.fxT -= dt) <= 0) {
          s.fxT = 0.12; const a = Math.random() * Math.PI * 2, rr = Math.sqrt(Math.random()) * s.r; _p.set(s.pos.x + Math.cos(a) * rr, s.pos.y + 0.1, s.pos.z + Math.sin(a) * rr);
          if(s.axis&&s.mesh)_p.sub(s.pos).applyQuaternion(s.mesh.quaternion).add(s.pos);
          const burst=(kind,at,opts)=>emit(s,kind,at,opts);
          const k = s.kind;
          if (k === 'flame') burst('fire', _p.clone(), { count: 1, size: 0.8, speed: 1.6 });
          else if (k === 'charged') burst('shock', _p.clone(), { count: 1, size: 0.5 });
          else if (k === 'updraft') burst(s.hot ? 'ember' : 'sparkle', _p.clone(), { count: 1, size: 0.5, speed: 6, color: 0xe8fff8 });
          else if (k === 'glow') burst('sparkle', _p.clone().addScaledVector(s.axis,.3), { count: 1, size: 0.4, color: 0xfff2a8 });
          else if (k === 'shade') burst('smoke', _p.clone(), { count: 1, size: 0.6, color: 0x2a1a44 });
          else if (k === 'bramble' && Math.random() < 0.3) burst('leaf', _p.clone(), { count: 1, size: 0.4, color: 0x3f7a2a });
        }
        // player inside
        if (p?.pos && !p.dead) {
          const inside = E.surfaceAt(p.pos, s.kind) === s, was = s.inside.has(p);
          if (inside && !was) s.inside.add(p); else if (!inside && was) s.inside.delete(p);
          if (inside) E._onPlayer(s, p, !was, dt);
        }
      }
      const pIn = p?.pos && !p.dead ? E.surfaceAt(p.pos) : null;
      if (p) { p._cbShade = pIn?.kind === 'shade'; p._cbGlow = pIn?.kind === 'glow'; }
      if (p) pAir = !p.grounded;
      // enemies (5 Hz)
      if ((enemyT -= dt) <= 0) {
        enemyT = 0.2;
        for(const s of list){
          const r=s.kind==='updraft'?Math.hypot(s.r,8):s.r+.6;
          for(const x of foes(s.pos,r))if(inPatch(s,x.pos,-.6,s.kind==='updraft'?8:1))E._onFoe(s,x);
        }
      }
      // elemental projectiles crossing surfaces react them
      if ((sweepT2 -= dt) <= 0) {
        sweepT2 = 0.08;
        for (const pr of ctx.projectiles || []) {
          if (!pr || pr.alive === false) continue;
          const h = pr.hitOverride || pr.rec?.hit; const el = h ? (h.element ?? KIND_EL[h.kind]) : (E.infused && pr.fromPlayer ? E.infused.el : null);
          if (!el) continue;
          const s = E.surfaceAt(typeof pr.center==='function'?pr.center(_p):pr.pos); if (!s || s.kind === 'updraft') continue;
          const seen = (pr._sfHit ||= new Set()); if (seen.has(s)) continue; seen.add(s); E.react(s, el);
        }
      }
    },
    _onPlayer(s, p, enter, dt) {
      const k = s.kind, tt = now(), es = (p._es ||= { burn: 0, wet: 0, stun: 0, heat: 0, fxT: 0, dotT: 1, spreadT: 0.5 });
      const hurt = (n, kind) => { if ((p._cbSurfHurtT || 0) > tt) return; p._cbSurfHurtT = tt + 1.2; try { p.hurt?.(n, { kind, surface: k, pos: p.pos.clone() }); } catch (err) {} };
      const grounded = p.grounded !== false;
      if (k === 'flame' && grounded) hurt(1, 'fire');
      else if (k === 'puddle') { if (!(es.wet > 0)) burst('splash', p.pos.clone(), { count: 4 }); es.wet = Math.max(es.wet, 4); active.add(p); }
      else if (k === 'charged' && (enter||pAir) && grounded) { try { p.stun?.(0.6); } catch (err) {} emit(s,'shock',p.pos.clone().addScaledVector(actorUp(p),.6),{count:10}); }
      else if (k === 'bramble' && grounded) hurt(1, 'slash');
      else if (k==='updraft'&&p.vel&&!p.mounted) {
        const k=s.hot?1.5:1,speed=p.vel.dot(actorUp(p));
        lift(p,Math.max(grounded?4:-Infinity,Math.min(speed+60*k*dt,9*k)));
      }
      else if (k==='paint'&&s.variant==='bouncy'&&grounded&&pAir&&p.vel&&!p.mounted) {
        if(p.bounce)p.bounce(15);else lift(p,15);
        sfx('bounce',p.pos,{volume:.6});
      }
      else if (k === 'mud' && grounded && pAir) { es.root = Math.max(es.root || 0, 0.35); active.add(p); }
    },
    _onFoe(s, x) {
      const k = s.kind, xs = x._es;
      if (k === 'flame') E.ignite(x, 3);
      else if (k === 'puddle') { if (!(xs?.wet > 0)) E.soak(x, 4); }
      else if (k === 'charged') { if (!(xs?.stun > 0)) E.setStatus(x, 'stunned', 1.5); }
      else if (k === 'ice') { traction(x,1.25); if (Math.random() < 0.15 && 'stopT' in x) x.stopT = Math.max(x.stopT || 0, 0.4); }
      else if (k === 'oil' || (k === 'paint' && s.variant === 'sticky'))traction(x,.5);
      else if (k === 'mud') { if (!(xs?.root > 0) && Math.random() < 0.3) E.setStatus(x, 'rooted', 1); else traction(x,.5); }
      else if (k === 'bramble') { try { x.onHit?.({ kind: 'slash', damage: 0.25, knock: 0, from: s.from, _el: true, noHooks: true }, ctx); } catch (err) {} }
      else if (k === 'glow') { if (!(xs?.dazzle > 0)) E.setStatus(x, 'dazzled', 1.5); x._cbRevealed = 1; }
      else if (k === 'updraft') { if (!(xs?.loft > 0)) E.setStatus(x, 'lofted', 2); }
      else if (k === 'paint' && s.variant === 'bouncy'&&x.body?.grounded)lift(x,10);
    },
    _dispose8() { for(const s of [...list])E._removeSurface(s);for(const e of roots)removeRoots(e);geo?.dispose();geo=null; },
  });
  // elements reaching an area also react the surfaces in it
  const area0 = E.area.bind(E);
  E.area = (pos,r,el,info={})=>{
    area0(pos,r,el,info);
    if(!pos||!el)return;
    const at=scenePoint(pos);
    for(const s of [...list]){
      follow(s);
      if(inPatch(s,at,-2,2,s.r+r))E.react(s,el);
    }
  };
  // brittle: fire then ice (or reverse) within 3 s on the same target
  const post0 = E.postHit.bind(E);
  E.postHit = (e, hit, pre) => {
    post0(e, hit, pre);
    const el = pre?.el; if (!el || e.dead || isP(e)) return;
    const s = st(e), tt = now();
    if (el === 'fire') { if (tt - (s.iceAt ?? -9) < 3) E.setStatus(e, 'brittle', 3); s.fireAt = tt; }
    if (el === 'ice') { if (tt - (s.fireAt ?? -9) < 3) E.setStatus(e, 'brittle', 3); s.iceAt = tt; }
    if (el === 'light' && s.hexed > 0) s.hexed = 0;
  };
  // the hook captured the old functions: re-point it
  const hk = (ctx.hitHooks || []).find((x) => x.name === 'elements');
  if (hk) hk.post = (e, hit, pre) => { if (pre) E.postHit(e, hit, pre); };
}
