import * as THREE from 'three';
import { dress } from '../gfx/appearance.js';
import { rustleAt } from '../gfx/modelMaterial.js';
import { rimAt } from '../play/foliage.js';
import { npcHub } from './npc.js';
import { addFixture } from './fixtures.js';
import { insideOf, countOf, isCoin, holdsAny, REPEATS } from '../parts/insideRules.js';
import { rollPieces, sharedTable, itemOf, amounts } from '../parts/lootRules.js';
import { partGroups } from '../core/LevelStore.js';
// "Inside" in play: a piece that holds others gives them up at its moment (the setting: parts/insideRules.js).
//   ctx.inside.fire(e, when, at?, only?) -> true when something comes out. A piece calls it at its own moment; nothing happens unless
//     that is the moment its maker chose. `only` picks one slot (the Mystery Box gives what it is showing).
//   ctx.inside.reached(origin, yaw, range) -> the holders waiting for a hit that a swing touches, or a spin when yaw is null (systems/combat.js: big ones are out of its reach by their middle)
//   ctx.inside.used(e): Lad used it with the interact key (systems/npc.js, kits/home/index.js)
//   ctx.inside.toss(item, at?): a piece that a loot table gave elsewhere (a quest, a chest's own table) lands beside `at`, or beside Lad
//   ctx.inside.replacesLoot(e): its own loot table is given when it is beaten, so the usual RPG loot is not (kits/rpg/engine.js)
//   ctx.inside.of(e) -> { items, when, given, ... } or null. `e.onInside(out)` is told when it empties (true) and refills (false).
// What comes out is a picture of the piece until it lands: it cannot be touched, or touch Lad, on the way. The real piece is made
// where it lands, so Lad always goes and picks it up himself, coins too. Only the coins of a box he bumps from below jump out of its top
// and into his pocket. All state is plain fields of this system, so a checkpoint rewind puts it back.
const G = 26, GROW = 0.3, LIFT = 1.1, STAGGER = 0.14, HOLD = 0.45, CALM = 1; // m/s2; seconds to full size; metres over the higher end; seconds between pieces, of a coin's rise, of peace after landing
const DELAY = { leaves: 0.15, broken: 0.06, bumped: 0.08, defeated: 0.22, signal: 0.1, hit: 0.12, opened: 0, used: 0.15, talked: 0.1, won: 0.4, bought: 0.3, challenge: 0.1, timer: 0.1, cleared: 0.3 }; // the holder reacts first
const DROP = 40, NEAR = 3; // how far down it may land; how much lower or higher than the holder's own ground still counts as beside it
const TURNS = [0, 0.6, -0.6, 1.2, -1.2, 1.9, -1.9, Math.PI];
const ROUND = Array.from({ length: 12 }, (_, i) => (i * Math.PI) / 6); // every way a spin reaches
const V = THREE.Vector3, UP = new V(0, 1, 0), ID = new THREE.Quaternion();
const back = (k) => 1 + 2.4 * (k - 1) ** 3 + 1.4 * (k - 1) ** 2; // grows a touch past full size and settles

export function createInside(ctx) {
  const S = { list: [], queue: [], flying: [], landed: [], t: 0, ready: false };
  const w = () => ctx.world, play = (n, o) => { try { ctx.audio?.play(n, o); } catch (e) { /* no sound */ } }, fx = (k, at, o) => { try { ctx.particles?.burst(k, at, o); } catch (e) { /* no particles */ } };
  const sizeOf = (def, part) => { const s = def?.sizeFor?.(part) || def?.size || [1, 1, 1], k = part.scale || [1, 1, 1]; return s.map((v, i) => (+v || 1) * (k[i] || 1)); };
  const partOf = (it, pos, yaw) => {
    const def = ctx.registry.getDef(it.piece), props = {}; for (const k in def.props || {}) if (def.props[k]?.default !== undefined) props[k] = structuredClone(def.props[k].default);
    return { type: it.piece, pos, rot: 0, yaw, scale: it.scale || [1, 1, 1], props: { ...props, ...structuredClone(it.props || {}) } };
  };
  // what is certain to come out: [item, the slot it is in]
  const sure = (set) => { const t = typeof set.table === 'string' ? sharedTable(ctx.level, set.table) : set.table; return set.table ? (t?.guaranteed || []).filter((e) => e.piece).map((e) => [itemOf(e, amounts(e)[0]), e]) : set.items.map((it) => [it, it]); };
  const recOf = (e) => S.list.find((r) => r.e === e) || null;

  // ---- which way is down, and what is underfoot, there: on a planet both come from its gravity
  const frameAt = (pos) => { const g = ctx.worldRef?.gravity; if (!g) return null; try { const f = g.sample({ pos, height: 1 }); return f.field ? f : null; } catch (e) { return null; } };
  const upAt = (f) => (f ? UP.clone().applyQuaternion(f.q) : UP.clone());
  function ground(pos, f, drop, ignore) {
    if (!f) { const g = w().groundAt(pos.x, pos.z, pos.y, drop, { ignore }); return g && { pos: new V(pos.x, g.y, pos.z), c: g.collider }; }
    const g = ctx.worldRef.gravity.groundAt(f, pos, drop, { ignore }); if (!g) return null;
    const at = pos.clone().applyQuaternion(f.q.clone().invert()); at.y = g.y; return { pos: at.applyQuaternion(f.q), c: g.collider };
  }
  // A spot beside `base` where something of radius r and height h can stand and Lad can reach it. The side Lad is on comes first: the camera is behind him.
  // `taken`: where the others of the same lot come down, [{ pos, r }]. They land beside one another, not in a pile.
  function spot(base, up, facing, reach, r, h, ignore, near, leaves = false, taken = []) {
    let pile = null;
    const p = ctx.player, q = new THREE.Quaternion().setFromUnitVectors(UP, up);
    const dir = p?.pos ? p.pos.clone().sub(base) : new V(); dir.addScaledVector(up, -dir.dot(up));
    // He is right under it: to his right, where neither he nor the holder hides it from the camera behind him
    // on a tree: behind him, on the camera's side
    const yaw = p?.yaw || 0; if (leaves && p?.pos && dir.length() < 0.25) dir.set(-Math.sin(yaw), 0, -Math.cos(yaw)).applyQuaternion(q);
    else if (!leaves && dir.length() < 0.6 && p?.pos) dir.set(-Math.cos(yaw), 0, Math.sin(yaw)).applyQuaternion(q);
    else if (!p?.pos) dir.set(Math.sin(facing), 0, Math.cos(facing)).applyQuaternion(q);
    dir.normalize();
    for (const far of [reach, reach * 1.5 + 0.4, reach * 0.65, reach * 2 + 0.8]) for (const turn of TURNS) {
      const way = dir.clone().applyAxisAngle(up, turn), over = base.clone().addScaledVector(way, far).addScaledVector(up, near);
      const f = frameAt(over), g = ground(over, f, near * 2, ignore); if (!g || g.c?.flags?.hazard || g.c?.owner?.isActor) continue;
      const u = upAt(f); if (p?.pos && Math.abs(p.pos.clone().sub(g.pos).dot(u)) < 2 && p.pos.distanceTo(g.pos) < 0.75 + r) continue; // never into his arms unseen
      if (!f && (g.pos.y < w().killY + 1 || ctx.worldRef?.deathZones?.wallPast?.(g.pos)) || w().waterAt?.(g.pos.clone().addScaledVector(u, 0.1), 0)) continue;
      if (f ? ctx.worldRef.gravity.standBlocker(f, g.pos, r, h, { ignore }) : !w().canStand(g.pos, r, h, { ignore })) continue;
      const from = base.clone().addScaledVector(up, 0.6), to = g.pos.clone().addScaledVector(u, 0.6).sub(from); // no wall between
      if (w().raycast(from, to, to.length(), undefined, { ignore })) continue;
      if (taken.some((o) => o.pos.distanceTo(g.pos) < (o.r + r) * 1.15)) { pile ??= g.pos; continue; }
      return g.pos;
    }
    return pile;
  }

  // ---- giving
  function start(q) {
    if (q.loot) { const out = new V(), p = ctx.player, leafy = p?.pos && q.e.def?.foliage && rimAt(q.e, q.at, p.pos.clone().sub(q.e.pos), out); const at = leafy ? out : q.at; if (ctx.kits?.rpg) ctx.kits.rpg.spawnDrops(at, q.loot); else ctx.loot?.drop(at, q.loot); return true; }
    const def = ctx.registry?.getDef?.(q.item.piece); if (!def) { console.warn('[inside] unknown piece', q.item.piece); return true; }
    const p = ctx.player, alive = p?.pos && !p.dead, coin = q.pocket && alive;
    let part = partOf(q.item, [0, 0, 0], 0); const [sx, sy, sz] = sizeOf(def, part), r = Math.min(2, Math.max(0.3, Math.max(sx, sz) / 2)), h = Math.min(4, Math.max(0.6, sy));
    const m = { item: q.item, src: q.e, group: q.group, t: 0, coin, from: q.at.clone(), node: null, land: null, up: q.up.clone(), v: 0, T: HOLD, yaw: 0, turn: ['enemies', 'characters', 'mounts', 'vehicles'].includes(def.category) ? 0 : Math.PI * 2 };
    // Out of leaves: from the outside of the crown, on the side it goes to, so it is seen from the start however big the tree
    const leave = (way) => !!q.e.def?.foliage && rimAt(q.e, q.at, way, m.from); let leafy = coin && leave(p.pos.clone().sub(q.e.pos));
    if (!coin) {
      let land = null;
      if (!q.lost && !q.wide) land = spot(q.base, q.up, q.facing, q.reach + Math.max(0, r - 0.5), r * 0.85, h, q.skip, NEAR, !!q.e.def?.foliage, q.taken);
      // nowhere beside the holder: beside Lad instead, as soon as he stands somewhere good
      // so does what comes out of something wide, such as a cliff
      if (!land && alive && p.grounded) { const u = upAt(frameAt(p.pos)); land = spot(p.pos.clone(), u, p.yaw, 1.3 + r, r * 0.85, h, new Set([p]), NEAR, false, q.taken); if (land && !q.wide) m.from.copy(p.pos).addScaledVector(u, 1.2); if (land) m.up.copy(u); }
      if (!land) { q.lost = true; q.t = 0.4; return false; }
      if (!q.lost) leafy = leave(land.clone().sub(q.e.pos));
      m.land = land; q.taken.push({ pos: land, r }); const d = land.clone().sub(m.from), rise = d.dot(m.up), top = Math.max(0, rise) + LIFT;
      m.v = Math.sqrt(2 * G * top); m.T = m.v / G + Math.sqrt((2 * (top - rise)) / G);
      const look = alive ? p.pos.clone().sub(land) : d; look.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(m.up, UP)); m.yaw = Math.atan2(look.x, look.z);
    }
    let mesh = null; try { mesh = def.buildMesh?.(part, ctx.kit); if (mesh && part.props.$look) dress(mesh, part.props.$look, true, def, part); } catch (e) { console.error('[inside] ' + part.type, e); }
    m.node = new THREE.Group(); if (mesh) m.node.add(mesh); m.scale = part.scale.slice(); m.node.name = 'inside-flying'; pose(m); (ctx.root || ctx.scene)?.add(m.node);
    S.flying.push(m);
    const big = /star/.test(q.item.piece) && def.category === 'items'; m.big = big;
    if (leafy) { rustleAt(m.from, 1); const k = q.e.part?.scale?.[0] || 1; fx('leaves', m.from.clone(), { count: Math.min(30, 10 + 6 * k), size: Math.min(2, 0.8 + 0.3 * k), speed: 1.25, color: new THREE.Color(q.e.def.foliage(q.e.part)).getHex() }); }
    play('pop', { pos: m.from, pitch: isCoin(q.item.piece) ? 1.35 : 1 }); fx('sparkle', m.from.clone(), { count: big ? 16 : coin ? 3 : 7 }); if (big) { play('star', { pos: m.from }); fx('confetti', m.from.clone(), { count: 24 }); }
    return true;
  }
  function pose(m) {
    const n = m.node, k = Math.min(1, m.t / GROW), s = Math.max(0.15, back(k));
    if (m.coin) n.position.copy(m.at || m.from).addScaledVector(m.up, m.at ? 0 : 1.1 * Math.sin((Math.min(1, m.t / HOLD) * Math.PI) / 2));
    else { const u = Math.min(1, m.t / m.T), d = m.land.clone().sub(m.from), rise = d.dot(m.up), t = u * m.T; d.addScaledVector(m.up, -rise); n.position.copy(m.from).addScaledVector(d, u).addScaledVector(m.up, m.v * t - (G * t * t) / 2); }
    n.scale.set(m.scale[0] * s, m.scale[1] * s, m.scale[2] * s);
    n.quaternion.setFromUnitVectors(UP, m.up).multiply(new THREE.Quaternion().setFromAxisAngle(UP, m.yaw + (m.coin ? m.t * 14 : m.turn * (1 - Math.min(1, m.t / m.T)))));
  }
  function drop(m) { const n = m.node; n.parent?.remove(n); n.traverse((o) => { if (o.isMesh && !o.geometry?.userData?.shared && !o.userData?.sharedGeo) o.geometry?.dispose?.(); }); }
  function arrive(m, pos) {
    if (m.group) ctx.rules?.groups?.drop?.(m.group);
    const make = () => ctx.spawn(m.item.piece, { pos: [pos.x, pos.y, pos.z], yawRad: m.yaw, scale: m.item.scale, props: structuredClone(m.item.props || {}) }), e = m.src?.part && ctx.rewind ? ctx.rewind.stays.as(m.src, make) : make(); if (!e) return;
    if (m.coin) return;
    if (e.isActor) e._borrowGrace = ctx.time + CALM; // looks about before it acts, and cannot be bumped into on arrival
    S.landed.push({ e, t: 0 }); if (isCoin(m.item.piece)) fx('sparkle', pos.clone(), { count: 2 }); else fx('dust', pos.clone(), { count: 5, speed: 1.6 }); play('land', { pos, volume: isCoin(m.item.piece) ? 0.25 : 0.6 });
  }
  function fly(m, dt) {
    m.t += dt; const p = ctx.player;
    if (m.coin && m.t >= HOLD && p?.pos) { // the rest of the way in a rush, however fast he runs
      const to = p.pos.clone().addScaledVector(m.up, (p.height || 1.6) * 0.5), at = (m.at ??= m.node.position.clone()), d = to.sub(at), step = (7 + (m.t - HOLD) * 60) * dt;
      if (d.length() <= Math.max(0.35, step) || p.dead) { drop(m); arrive(m, p.pos); return false; }
      at.addScaledVector(d.normalize(), step);
    }
    if (!m.coin && m.t >= m.T) { drop(m); const g = ground(m.land.clone().addScaledVector(m.up, 0.8), frameAt(m.land), 1.6); arrive(m, g ? g.pos : m.land); return false; } // the ground may have moved on a little
    pose(m); return true;
  }

  // ---- the holders
  // where the side of e is that faces Lad, at his chest
  function front(e, up) {
    const p = ctx.player, at = p.pos.clone().addScaledVector(up, (p.height || 1.6) * 0.7), way = e.pos.clone().sub(at); way.addScaledVector(up, -way.dot(up)); const far = way.length(); way.normalize();
    for (let d = 0; d < far; d += 0.25) { if (touches(e, at, 0.1)) break; at.addScaledVector(way, 0.25); }
    return at;
  }
  const touches = (e, p, near) => (e.colliders || []).some((c) => c.sdf && (!c.flags?.sensor || c.flags.foliage) && c.sdf(p.x, p.y, p.z) < near);
  // Any piece can be hit: one that takes no notice of hits gets it here, only while something inside waits for one
  function hittable(e) {
    const was = e.onHit; e.poundable = true;
    e.onHit = function (hit, c) { const out = was?.call(this, hit, c); const r = recOf(e); if (r && !r.given && !e.inactive) { knock(r, e); S.fire(e, 'hit'); } return out; };
  }
  function knock(r, e) {
    if (e.def.foliage) { const [, h] = sizeOf(e.def, e.part), at = e.pos.clone(); at.y += h * 0.7; rustleAt(at, 1); } else if (!e._static) r.shake = 0.4;
    play('kick', { pos: e.pos, pitch: 0.7 });
  }
  // Lad can use it: a piece with nothing to use gets the prompt. One he can sit on, switch or read keeps its own
  function usable(e, r) {
    const hub = npcHub(ctx), others = () => e.interact?.when && e.interact.when() !== false || [...hub.inter].some((x) => x !== mine.proxy && (x === e || x.entity === e) && x.canInteract?.() !== false);
    const [sx, , sz] = sizeOf(e.def, e.part), mine = addFixture(e, ctx, { range: Math.min(8, Math.max(2.2, Math.max(sx, sz) / 2 + 1.3)), label: () => 'Look inside', when: () => !r.given && !others(), act: () => {} });
  }
  const give = (r, at, only) => {
    const e = r.e, f = frameAt(e.pos), up = upAt(f), [sx, sy, sz] = sizeOf(e.def, e.part), tall = e.isActor ? e.body?.height ?? sy : sy;
    const outer = r.set.when === 'hit' || r.set.when === 'used', half = Math.max(sx, sz) / 2, wide = outer && half > 2.4 && !!ctx.player?.pos;
    // out of its top when it is knocked or opened up; a wide one gives it where Lad is
    const from = at?.clone?.() || (wide ? front(e, up) : e.pos.clone().addScaledVector(up, outer && !e.isActor ? Math.min(tall, 5) : Math.min(tall, 6) * 0.6));
    const under = ground(e.pos.clone().addScaledVector(up, 0.3), f, DROP, new Set([e, ctx.player])), base = under ? under.pos : e.pos.clone(); // a flyer's things land below it
    const reach = e.def.foliage ? Math.min(12, Math.max(sx, sz) * 0.62 + 0.6) : Math.min(6, Math.max(1.1, Math.max(sx, sz) / 2 + 0.6)) /* clear of the widest leaves */, skip = new Set([e]), taken = [], jump = r.set.when === 'bumped' && !e.def.foliage;
    let items, loot = []; // [{ item, from }]: `from` is the slot it was in
    if (r.set.table) [items, loot] = rolled(e, r.set.table);
    else {
      items = only != null ? [r.set.items[only]] : r.set.items; if (only == null && r.set.pick === 'one' && items.length) items = [items[Math.min(items.length - 1, Math.floor((ctx.rng?.() ?? 0) * items.length))]];
      items = items.filter(Boolean).map((item) => ({ item, from: item }));
    }
    r.none = !items.length && !loot.length;
    let t = DELAY[r.set.when] ?? 0.1; if (loot.length) S.queue.push({ t, e, loot, at: from });
    for (const { item, from: slot } of items) for (let k = 0; k < countOf(item); k++, t += isCoin(item.piece) ? STAGGER / 2 : STAGGER) S.queue.push({ t, e, item, taken, wide, pocket: jump && isCoin(item.piece), at: from, base, up, facing: e.yaw || 0, reach, skip, group: r.waiting?.find((g) => g.slot === slot && !g.used && (g.used = true))?.m });
    if (r.waiting && r.set.pick === 'one') r.waiting = null;
  };
  // what a loot table gives this time: [its pieces, its RPG things]
  function rolled(e, table) {
    const rpg = ctx.kits?.rpg, t = typeof table === 'string' ? sharedTable(ctx.level, table) : table;
    if (!rpg?.rollInside && !ctx.loot) return [t ? rollPieces(t, ctx.level, ctx.rng, ctx.effects?.total('rareDrops') ?? 1).map((x) => ({ item: x.item, from: x.entry })) : [], []];
    const got = rpg?.rollInside ? rpg.rollInside(e, table) : ctx.loot.roll(typeof table === 'string' ? table : t); return [got.filter((d) => d.kind === 'piece').map((d) => ({ item: d.item, from: d.entry })), got.filter((d) => d.kind !== 'piece')];
  }
  Object.assign(S, {
    toss(item, at = null) {
      const p = ctx.player, e = at ? { pos: at.clone(), def: {}, yaw: 0 } : p, pos = at || p?.pos; if (!pos || !e) return; const f = frameAt(pos), up = upAt(f), under = ground(pos.clone().addScaledVector(up, 0.3), f, DROP, new Set([p]));
      const taken = []; for (let k = 0; k < countOf(item); k++) S.queue.push({ t: k * STAGGER, e, item, taken, wide: false, pocket: false, at: pos.clone().addScaledVector(up, 0.8), base: under ? under.pos : pos.clone(), up, facing: 0, reach: 1.2, skip: new Set([p]), group: undefined });
    },
    replacesLoot(e) { const s = e.part?.props?.$inside && insideOf(e.def, e.part.props); return !!s?.table && s.when === 'defeated'; },
    add(e) {
      const set = insideOf(e.def, e.part?.props); if (!set?.own || !holdsAny(set) || recOf(e)) return;
      const r = { e, set, given: false, t: 0, was: !!ctx.signals?.get?.(set.channel), hint: 2 + (S.list.length % 5) * 0.7, waiting: null }; S.list.push(r);
      if (set.when === 'hit') hittable(e); if (set.when === 'used') usable(e, r);
    },
    used(e) { const r = recOf(e); if (r?.set.when === 'used' && !r.given && !e.inactive) { if (!e._static && !e.isActor) r.shake = 0.4; S.fire(e, 'used'); } },
    reached(origin, yaw, range) {
      const out = []; for (const r of S.list) if (r.set.when === 'hit' && !r.given && !r.e.inactive && r.e.alive !== false) {
        const p = new V(); let on = false; for (const turn of yaw == null ? ROUND : [0, 0.5, -0.5]) for (const y of [0.4, 1, 1.6]) for (let d = 0.3; d <= range && !on; d += 0.3) on = touches(r.e, p.set(origin.x + Math.sin((yaw || 0) + turn) * d, origin.y + y, origin.z + Math.cos((yaw || 0) + turn) * d), 0.15);
        if (on) out.push(r.e);
      }
      return out;
    },
    of: (e) => { const r = recOf(e); return r && { ...r.set, given: r.given, none: !!r.none }; },
    fire(e, when, at = null, only = null) {
      const r = recOf(e); if (!r || r.given || r.set.when !== when || e.inactive) return false;
      r.given = true; r.t = r.set.again && REPEATS.has(when) ? r.set.again : 0; give(r, at, only); try { e.onInside?.(true); } catch (err) { console.error('[inside]', err); }
      return true;
    },
    update(dt) {
      if (!S.ready) { // what is still inside counts in its groups, so "all collected" waits for it
        S.ready = true; const groups = ctx.rules?.groups;
        for (const r of S.list) if (r.set.pick === 'all' && !r.set.again) for (const [it, slot] of sure(r.set)) { if (partGroups({ props: it.props || {} }).length) for (let k = 0; k < countOf(it); k++) { const m = { alive: true, inactive: true, held: true, def: ctx.registry.getDef(it.piece), part: { type: it.piece, props: it.props } }; groups?.add?.(m); (r.waiting ??= []).push({ slot, m, used: false }); } }
      }
      for (let i = S.list.length - 1; i >= 0; i--) {
        const r = S.list[i], e = r.e; if (e.alive === false) { S.list.splice(i, 1); continue; }
        if (r.t > 0 && (r.t -= dt) <= 0) { r.given = false; try { e.onInside?.(false); } catch (err) { console.error('[inside]', err); } }
        if (r.set.when === 'signal') { const on = !!ctx.signals?.get?.(r.set.channel); if (on && !r.was) S.fire(e, 'signal'); r.was = on; }
        if (r.set.hint && !r.given && !e.inactive && (r.hint -= dt) <= 0) { r.hint = 3.5; hint(e); }
        if (r.shake > 0) { r.shake = Math.max(0, r.shake - dt); const k = Math.sin(r.shake * 34) * r.shake * 0.22; e.visScale.set(1 + k, 1 - k, 1 + k); if (!r.shake) e.visScale.set(1, 1, 1); }
      }
      if (S.queue.length) for (const q of S.queue.splice(0)) { q.t -= dt; if (q.t > 0 || !start(q)) S.queue.push(q); }
      if (S.flying.length) S.flying = S.flying.filter((m) => fly(m, dt));
      if (S.landed.length) S.landed = S.landed.filter((l) => { // a little bounce on landing
        l.t += dt; const k = Math.min(1, l.t / 0.32), a = Math.sin(k * Math.PI * 2) * (1 - k) * 0.28; if (l.e.alive === false) return false; l.e.visScale?.set(1 + a, 1 - a, 1 + a); if (k >= 1) l.e.visScale?.set(1, 1, 1); return k < 1;
      });
    },
    // a death that puts back some things only (play/stays.js): what a holder that stays as it is has given, and what is still on its way out
    staying(keeps) {
      const recs = S.list.filter((r) => keeps(r.e)), used = recs.flatMap((r) => (r.waiting || []).filter((g) => g.used).map((g) => g.m)), queue = S.queue.filter((q) => q.e?.part && keeps(q.e)), flying = S.flying.filter((m) => m.src?.part && keeps(m.src));
      return { recs, after() { for (const m of used) ctx.rules?.groups?.drop?.(m); S.queue = [...S.queue.filter((q) => !queue.includes(q)), ...queue]; S.flying = [...S.flying.filter((m) => !flying.includes(m)), ...flying]; for (const m of flying) (ctx.root || ctx.scene)?.add(m.node); } };
    },
    dispose() { for (const m of S.flying) drop(m); S.list = []; S.queue = []; S.flying = []; S.landed = []; },
  });
  function hint(e) {
    const p = ctx.player; if (!p?.pos || p.pos.distanceTo(e.pos) > 14) return;
    if (e.def?.foliage) { const [, h] = sizeOf(e.def, e.part), at = e.pos.clone(); at.y += h * 0.7; rustleAt(at, 1); fx('leaves', at, { count: 2, color: new THREE.Color(e.def.foliage(e.part)).getHex() }); } else if (!e._static) recOf(e).shake = 0.4;
  }
  return S;
}
