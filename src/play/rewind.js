// Checkpoint rewind. When Lad dies the level goes back to how it was when the active checkpoint was first reached (or to the
// level start): coins and the coin count, enemies, item boxes, switches, doors, movers, pushed props, goals, gear, spells...
//
// How it works. An "image" records the state of the running level: every dynamic entity, the hero, and the shared systems. It is
// taken at the end of the frame in which a checkpoint is first reached, and once at level start. Rewinding writes the recorded
// values back into the SAME objects, so references between pieces stay valid, coins that were collected return, and
// things spawned since are removed. Pieces and systems need no code of their own as long as their state lives in object
// fields, arrays, Maps or Sets that can be reached from an entity, the hero, ctx or a registered system.
//
// State the walk cannot reach (variables captured in a closure, module-level tables) is declared by its owner:
//   ctx.rewind?.add({ name, roots: [obj, map...], get: () => [a, b], set: ([x, y]) => { a = x; b = y; }, after: () => {} })
//     roots  objects / Maps / Sets / arrays walked like everything else (contents restored in place)
//     get    returns a fresh array or object holding the closure's variables; set receives it on rewind
//     keep   returns what must NOT go back (tries left...); put receives it right after everything was restored
//     after  runs once everything is restored (redraw a sign, refresh a panel). Returns nothing.
//   add() returns a function that removes the hook. Hooks added before an image was taken are part of it.
// Module-level tables keyed by ctx or by an entity (const live = new WeakMap()) are declared where they are made:
//   const live = rewindTable(new WeakMap())      from './rewindOrder.js'
//   rewindKeep(data)  records and profile data an entity or system points at: never entered, never put back
// An object with captureRewind() handles itself: the method returns a function that puts it back.
// An object with rewindSkip === true is never entered (the reference to it is still restored).
// A display is never entered either, and one that was made since the image stays with its owner (ui/handheld/shown.js).
// object3D.userData.keepOnRewind = true: a mesh pool added to the play root after the image was taken stays there.
//
// Setting: level.settings.onDeath
//   settings.comeBack and props.$dies   what differs from that, by kind of thing or for one piece: stays.js puts it back as it was now
//   'checkpoint' everything goes back      'keep' only the hero goes back (the behaviour up to Build 42)
//   absent       'checkpoint', except in match-like modes (matchLike below), where a death is part of one running match
//
// Never rewound: death counters, tries / lives, playtime and records, options, hearts (a respawn is always at full health),
// rule variables marked "keep", achievements he has earned, the player's profile outside the level (card binder, toy tokens, tamed pals, garage, best times).
import * as THREE from 'three';
import { Collider } from '../collision/Collider.js';
import { CollisionWorld } from '../collision/CollisionWorld.js';
import { orderedClear, isKept, REWIND_TABLES } from './rewindOrder.js';
import { isDisplay, afterRewind } from '../ui/handheld/shown.js';
import { deathRule, groupOf } from './deathRule.js';
import { createStays } from './stays.js';
export { DEATH_RULES, deathRule, matchLike } from './deathRule.js';

const KEEP_IMAGES = 3; // checkpoints whose image is kept (older ones fall back to the nearest newer image)
const STD = new Set([THREE.Object3D, THREE.Mesh, THREE.Group, THREE.Points, THREE.Line, THREE.LineSegments, THREE.Bone].flatMap((C) => Object.keys(new C()))
  .concat(Object.keys(new THREE.Sprite()), Object.keys(new THREE.InstancedMesh(undefined, undefined, 1)), Object.keys(new THREE.SkinnedMesh())));
for (const k of ['isObject3D', 'updateMatrixWorld', 'onBeforeRender', '_listeners']) STD.add(k);
const typed = (o) => ArrayBuffer.isView(o) && !(o instanceof DataView);
const isPlainVec = (o) => o.isVector3 || o.isQuaternion || o.isVector2 || o.isMatrix4 || o.isColor || o.isEuler || o.isVector4;
// own fields the walk never follows (the reference itself is restored)
const NO_FOLLOW = new Set(['def', '_motionRecord']);

// (a proxy or a derived copy of ctx / its registry / its world queries is a service too)
const service = (o) => !!o.worldRef || typeof o.getDef === 'function' || typeof o.entitiesInRadius === 'function';
const opaque = (o) => service(o) || o.rewindSkip === true || isDisplay(o) || typeof o.nodeType === 'number' || o.isBufferGeometry || o.isTexture || o.isBufferAttribute || o.isInterleavedBuffer
  || o.isRenderTarget || o.isWebGLRenderer || o.isCamera || o.isScene || o.isSkeleton
  || o instanceof Promise || o instanceof RegExp || o instanceof ArrayBuffer
  || (typeof o.dispatchEvent === 'function' && !o.isObject3D && !o.isMaterial) || typeof o.connect === 'function' && !!o.context;

class Image {
  constructor(world, skip) {
    this.world = world; this.skip = skip; this.seen = new Set();
    this.objs = []; this.maps = []; this.sets = []; this.arrs = []; this.typed = []; this.nodes = []; this.mats = []; this.cols = []; this.colWorlds = []; this.selfs = []; this.hooks = []; this.rngs = []; this.weaks = []; this.weakVals = [];
    this.stack = [];
  }
  visit(o) {
    if (typeof o === 'function') { if (o.setState && o.state && !this.seen.has(o)) { this.seen.add(o); this.rngs.push(o, o.state()); } return; } // a forked random stream
    if (o === null || typeof o !== 'object' || this.seen.has(o) || this.skip.has(o) || isKept(o)) return;
    this.seen.add(o); this.stack.push(o);
  }
  drain() { const s = this.stack; while (s.length) this.record(s.pop()); }
  record(o) {
    if (typeof o.captureRewind === 'function') { const f = o.captureRewind(); if (typeof f === 'function') this.selfs.push(f); return; }
    if (Array.isArray(o)) { this.arrs.push(o, o.slice()); for (let i = 0; i < o.length; i++) this.visit(o[i]); return; }
    if (typed(o)) { if (o.length <= 65536) this.typed.push(o, o.slice()); return; }
    if (o instanceof Map) { const e = [...o]; this.maps.push(o, e); for (const [k, v] of e) { this.visit(k); this.visit(v); } return; }
    if (o instanceof Set) { const e = [...o]; this.sets.push(o, e); for (const v of e) this.visit(v); return; }
    if (o instanceof WeakMap || o instanceof WeakSet) { this.weaks.push(o); return; }
    if (o._static && o.part) return; // static scenery is recorded by capture() directly
    if (o instanceof CollisionWorld) { this.colWorld(o); return; }
    if (o.isMaterial) { this.material(o); return; }
    if (opaque(o)) return;
    if (o.isObject3D) { this.node(o); return; }
    const keys = Object.keys(o), vals = new Array(keys.length);
    const col = o instanceof Collider;
    for (let i = 0; i < keys.length; i++) {
      let v; try { v = o[keys[i]]; } catch (e) { v = undefined; }
      vals[i] = v;
      if (v !== null && (typeof v === 'object' || typeof v === 'function') && !NO_FOLLOW.has(keys[i]) && !(col && keys[i] === '_cells')) this.visit(v);
    }
    if (col) this.cols.push(o, keys, vals); else this.objs.push(o, keys, vals);
  }
  // A WeakMap / WeakSet cannot be listed, so it is asked about everything it can sensibly be keyed by (the hero, ctx, each piece).
  weakTables(keys) {
    for (let i = 0; i < this.weaks.length; i++) {
      const w = this.weaks[i], isMap = w instanceof WeakMap, r = []; this.weakVals.push(r);
      for (const k of keys) if (w.has(k)) { const v = isMap ? w.get(k) : true; r.push(k, v); this.visit(v); }
      this.drain();
    }
    this.weakKeys = keys;
  }
  node(o) {
    const extra = []; for (const k of Object.keys(o)) if (!STD.has(k)) { let v; try { v = o[k]; } catch (e) { continue; } extra.push(k, v); this.visit(v); }
    const r = o.rotation, q = o.quaternion;
    const kids = []; for (const c of o.children) if (!c.userData?.actorBatch) kids.push(c);
    const rec = {
      o, x: o.position.x, y: o.position.y, z: o.position.z, rx: r._x, ry: r._y, rz: r._z, ro: r._order, qx: q._x, qy: q._y, qz: q._z, qw: q._w,
      sx: o.scale.x, sy: o.scale.y, sz: o.scale.z, visible: o.visible, parent: o.parent, kids, material: o.material, geometry: o.geometry, order: o.renderOrder,
      auto: o.matrixAutoUpdate, matrix: o.matrixAutoUpdate ? null : o.matrix.elements.slice(), extra, udKeys: null, udVals: null, inst: null,
    };
    const ud = o.userData; rec.ud = ud;
    if (ud) { rec.udKeys = Object.keys(ud); rec.udVals = rec.udKeys.map((k) => ud[k]); for (const v of rec.udVals) this.visit(v); }
    if (o.isInstancedMesh && !ud?.instanceSet && o.instanceMatrix) rec.inst = [o.count, o.instanceMatrix.array.slice(), o.instanceColor ? o.instanceColor.array.slice() : null];
    if (o.isLight) rec.light = [o.intensity, o.color?.getHex?.() ?? null, o.distance];
    this.nodes.push(rec);
    if (Array.isArray(o.material)) for (const m of o.material) this.visit(m); else if (o.material) this.visit(o.material);
    for (const c of kids) this.visit(c);
  }
  material(m) {
    const u = [];
    if (m.uniforms) for (const k in m.uniforms) { const v = m.uniforms[k]?.value; if (typeof v === 'number' || typeof v === 'boolean') u.push(m.uniforms[k], v, null); else if (v && isPlainVec(v)) u.push(m.uniforms[k], v, v.toArray()); }
    this.mats.push([m, m.color ? m.color.toArray() : null, m.emissive ? m.emissive.toArray() : null, m.emissiveIntensity, m.opacity, m.transparent, m.visible, m.map, m.depthWrite, u]);
  }
  // colliders that belong to nothing or to a dynamic owner; static owners are covered by the statics pass
  colWorld(cw) {
    const list = []; for (const c of cw.all) { if (c.owner?._static) continue; list.push(c); this.visit(c); }
    this.colWorlds.push(cw, list);
  }
  // ---------------------------------------------------------------- write back
  apply() {
    const put = (o, keys, vals) => {
      const now = Object.keys(o);
      if (now.length !== keys.length || now.some((k, i) => k !== keys[i])) {
        const had = new Set(keys); // newest first: V8 keeps fast objects when the last-added field goes
        for (let i = now.length - 1; i >= 0; i--) if (!had.has(now[i]) && afterRewind(o[now[i]], undefined) === undefined) { try { delete o[now[i]]; } catch (e) { /* sealed */ } }
      }
      for (let i = 0; i < keys.length; i++) { const v = o[keys[i]]; if (Object.is(v, vals[i])) continue; const to = afterRewind(v, vals[i]); if (!Object.is(v, to)) Reflect.set(o, keys[i], to); }
    };
    for (let i = 0; i < this.objs.length; i += 3) put(this.objs[i], this.objs[i + 1], this.objs[i + 2]);
    for (let i = 0; i < this.arrs.length; i += 2) { const a = this.arrs[i], b = this.arrs[i + 1]; a.length = b.length; for (let k = 0; k < b.length; k++) if (!Object.is(a[k], b[k])) a[k] = b[k]; }
    for (let i = 0; i < this.typed.length; i += 2) this.typed[i].set(this.typed[i + 1]);
    for (let i = 0; i < this.maps.length; i += 2) orderedClear(this.maps[i], this.maps[i + 1], true);
    for (let i = 0; i < this.sets.length; i += 2) orderedClear(this.sets[i], this.sets[i + 1], false);
    for (const r of this.nodes) this.putNode(r, put);
    // meshes that joined a recorded node since are out of its list now: drop their back reference
    for (const [m, c, em, ei, op, tr, vi, map, dw, u] of this.mats) {
      if (c) m.color.fromArray(c); if (em) m.emissive.fromArray(em);
      if (ei !== undefined) m.emissiveIntensity = ei; m.opacity = op; m.visible = vi; m.depthWrite = dw;
      if (m.transparent !== tr) { m.transparent = tr; m.needsUpdate = true; }
      if (m.map !== map) { if (!m.map !== !map) m.needsUpdate = true; m.map = map; }
      for (let i = 0; i < u.length; i += 3) { if (u[i + 2]) { u[i].value = u[i + 1]; u[i + 1].fromArray(u[i + 2]); } else u[i].value = u[i + 1]; }
    }
    this.weaks.forEach((w, i) => {
      const r = this.weakVals[i], was = new Set(); for (let k = 0; k < r.length; k += 2) { was.add(r[k]); if (w instanceof WeakMap) w.set(r[k], r[k + 1]); else w.add(r[k]); }
      for (const k of this.weakKeys) if (!was.has(k)) w.delete(k);
    });
    for (let i = 0; i < this.rngs.length; i += 2) this.rngs[i].setState(this.rngs[i + 1]);
    for (let i = 0; i < this.colWorlds.length; i += 2) this.putColliders(this.colWorlds[i], this.colWorlds[i + 1]);
  }
  putNode(r, put) {
    const o = r.o;
    o.position.set(r.x, r.y, r.z); o.scale.set(r.sx, r.sy, r.sz);
    const e = o.rotation, q = o.quaternion; // raw fields: the Euler angles and the quaternion are each restored exactly
    e._x = r.rx; e._y = r.ry; e._z = r.rz; e._order = r.ro; q._x = r.qx; q._y = r.qy; q._z = r.qz; q._w = r.qw;
    if (o.visible !== r.visible) o.visible = r.visible;
    if (o.material !== r.material) o.material = r.material; if (o.geometry !== r.geometry) o.geometry = r.geometry;
    o.renderOrder = r.order; o.matrixAutoUpdate = r.auto; if (r.matrix) o.matrix.fromArray(r.matrix); o.matrixWorldNeedsUpdate = true;
    if (o.userData !== r.ud) o.userData = r.ud; if (r.ud) put(r.ud, r.udKeys, r.udVals);
    const had = new Set(); for (let i = 0; i < r.extra.length; i += 2) had.add(r.extra[i]);
    for (const k of Object.keys(o)) if (!STD.has(k) && !had.has(k)) { try { delete o[k]; } catch (err) { /* sealed */ } }
    for (let i = 0; i < r.extra.length; i += 2) if (!Object.is(o[r.extra[i]], r.extra[i + 1])) Reflect.set(o, r.extra[i], r.extra[i + 1]);
    if (r.inst && o.instanceMatrix?.array.length === r.inst[1].length) { o.count = r.inst[0]; o.instanceMatrix.array.set(r.inst[1]); o.instanceMatrix.needsUpdate = true; if (r.inst[2] && o.instanceColor) { o.instanceColor.array.set(r.inst[2]); o.instanceColor.needsUpdate = true; } }
    if (r.light) { o.intensity = r.light[0]; if (r.light[1] !== null) o.color.setHex(r.light[1]); if (r.light[2] !== undefined) o.distance = r.light[2]; }
    o.parent = r.parent;
    const kids = r.kids; let same = o.children.length === kids.length; for (let i = 0; same && i < kids.length; i++) same = o.children[i] === kids[i];
    if (!same) { const keep = new Set(kids); for (const c of o.children) if (!keep.has(c) && c.parent === o) c.parent = null; o.children.length = 0; for (const c of kids) { o.children.push(c); c.parent = o; } }
  }
  putColliders(cw, list) {
    const had = new Set(list);
    for (const c of [...cw.all]) if (!had.has(c) && !c.owner?._static) { cw._unbucket(c); cw.all.delete(c); c.removed = true; c.enabled = false; }
    for (const c of list) { cw._unbucket(c); cw.all.delete(c); }
  }
  finishColliders() {
    for (let i = 0; i < this.cols.length; i += 3) {
      const c = this.cols[i], keys = this.cols[i + 1], vals = this.cols[i + 2];
      for (let k = 0; k < keys.length; k++) { const n = keys[k]; if (n === '_cells' || n === '_lvl' || n === '_big' || n === '_stamp') continue; if (!Object.is(c[n], vals[k])) Reflect.set(c, n, vals[k]); }
    }
    for (let i = 0; i < this.colWorlds.length; i += 2) for (const c of this.colWorlds[i + 1]) { if (c.removed) continue; this.colWorlds[i].all.add(c); this.colWorlds[i]._insert(c); }
  }
}

// World fields that are plain values
const W_FIELDS = ['timeScale', '_hitstop', '_hsStart', '_hsLen', '_actT', '_subN', '_phN', '_acc', '_lavaCd', '_spawnN', 'gravityScale', 'finished'];
const SAVE_KEEP = ['stats', 'playtime', 'fails', 'skipped', 'assist', 'created', 'savedAt', 'modeBest', 'at', 'finished', 'challengeRecords', 'kartGhosts', 'kartCups', 'scorecardBest', 'puzzle', 'map', 'lives', 'lifeBonus', 'owed', 'achieved', 'shares', 'stable', 'pals', 'athletics', 'dogfight', 'fusions', 'heroLook'];

export function createRewind(world) {
  const hooks = new Set(); const images = new Map(); let start = null, latest = null, pending = null, saving = false, wantStart = true;
  const stats = { captures: 0, rewinds: 0, ms: 0, applyMs: 0, objects: 0 };
  const now = () => (typeof performance !== 'undefined' ? performance.now() : 0); // determinism-ok: timing statistics only

  // things that are never entered: engine services, the page, the saved level itself
  const skipSet = () => {
    const ctx = world.ctx, d = world.deps || {};
    const s = new Set([world, ctx, ctx.world, ctx.kit, ctx.registry, ctx.scene, ctx.root, ctx.level, ctx.settings, ctx.audio, ctx.particles, ctx.input, ctx.camera, ctx.hud, ctx.events, ctx.signals, ctx.save, ctx.sky,
      ctx.collection, ctx.music, ctx.beat, ctx.musicDirector, ctx.blobShadows, ctx.gameInfo, ctx.journey, ctx.rewind, world.entities, world._live, world._batch, world._actorBatch, world.col, world.camera, world.input, world._ownInput, world.sim, world.events, world.signals, world.root]);
    for (const k of Object.keys(d)) if (d[k] && typeof d[k] === 'object') s.add(d[k]);
    for (const v of Object.values(ctx.level || {})) if (v && typeof v === 'object') s.add(v);
    s.delete(null); s.delete(undefined); return s;
  };
  // A system made after an image was taken (the bag that appears with the first material, a kit that finished loading) has no
  // place in it. Its state at birth is recorded instead, so a rewind past its birth leaves it as new rather than half used.
  const births = []; let seq = 0;
  const stays = createStays(world, { Image, skipSet, hooks }); // what does not go back while the rest does
  function born(sys, h) {
    if (!start) return;
    const skip = skipSet(); for (const e of world.entities) skip.add(e); skip.add(world.player); skip.add(world.player?.body);
    const b = new Image(world, skip); b.seq = ++seq; b.h = h || null;
    try {
      if (sys) b.visit(sys);
      if (h) { for (const o of typeof h.roots === 'function' ? h.roots() : h.roots || []) b.visit(o); if (h.get) { b.v = h.get(); b.visit(b.v); } }
      b.drain(); b.weakTables([world.ctx, world, ...world.entities]);
    } catch (e) { console.error('[rewind] born', e); return; }
    births.push(b);
  }
  const plainData = (v) => { if (v === null || typeof v !== 'object') return typeof v !== 'function'; const P = Object.getPrototypeOf(v); return Array.isArray(v) || v instanceof Set || v instanceof Map || v instanceof WeakMap || ((P === Object.prototype || P === null) && !Object.values(v).some((x) => typeof x === 'function')); };
  const saveData = () => { const s = world.ctx.journey?.source || world.ctx.save; return s?.data || null; };

  function capture() {
    const t0 = now(), ctx = world.ctx, im = new Image(world, skipSet()); im.seq = ++seq; im.pace = world.pace; // how fast the world ran (World.pace)
    im.entities = world.entities.slice(); im.byId = [...world.byId]; im.proj = world._projList.slice(); im.fields = W_FIELDS.map((k) => world[k]);
    im.places = new Map(world.entities.filter((e) => e.mountable && e.pos).map((e) => [e, { pos: e.pos.clone(), yaw: e.yaw }]));
    im.passages = [...(world._passages || [])];
    im.rootKids = world.root.children.slice();
    im.statics = [];
    for (const e of world.entities) {
      if (e._static) im.statics.push({ e, inactive: !!e.inactive, look: e.object3D?.visible, vis: e._actVis, act: e._actCol ? e._actCol.slice() : null, on: e.colliders.map((c) => [c, c.enabled]) });
      else im.visit(e);
    }
    // ctx: everything systems hang on it (getters excluded)
    im.ctxKeys = []; im.ctxVals = [];
    const ds = Object.getOwnPropertyDescriptors(ctx);
    for (const k of Object.keys(ds)) { if (!('value' in ds[k])) continue; const v = ds[k].value; if (typeof v === 'function') continue; im.ctxKeys.push(k); im.ctxVals.push(v); im.visit(v); }
    if (world.player) im.visit(world.player);
    im.seen.delete(world.game); im.visit(world.game); // (ctx.game is the same object)
    im.sys = Object.fromEntries(Object.entries(world._sys).map(([k, v]) => [k, v.slice()]));
    for (const list of Object.values(world._sys)) for (const r of list) im.visit(r.sys);
    for (const s of world._systems || []) im.visit(s);
    for (const k of ['gravity', 'pipes', 'borrow']) if (world[k]) im.visit(world[k]);
    im.colWorld(world.col);
    for (const s of im.passages) im.visit(s[1]);
    // signals: levels are state, listeners are merged (see below)
    const S = world.signals;
    im.sig = { state: { ...S.state }, vals: { ..._own(S._vals) }, seen: [...S._seen], subs: [...S._subs], vsubs: [...S._vsubs], ch: [...S._ch].map(([k, v]) => [k, [...v]]) };
    im.events = [...world.events.map].map(([k, v]) => [k, [...v]]);
    const data = saveData();
    if (data) { im.save = { data, keys: Object.keys(data).filter((k) => !SAVE_KEEP.includes(k)) }; im.save.vals = im.save.keys.map((k) => data[k]); for (const v of im.save.vals) im.visit(v); }
    try { im.sky = ctx.sky?.snapshot?.() ?? null; } catch (e) { console.error('[rewind] sky', e); }
    for (const h of hooks) {
      const r = { h, v: undefined }; im.hooks.push(r);
      try { for (const o of typeof h.roots === 'function' ? h.roots() : h.roots || []) im.visit(o); if (h.get) { r.v = h.get(); im.visit(r.v); } } catch (e) { console.error('[rewind] capture ' + (h.name || ''), e); }
    }
    for (const t of REWIND_TABLES) im.visit(t);
    im.drain(); stays.mark(im);
    im.weakTables([ctx, world, world.player, world.player?.body, ...world.entities].filter(Boolean));
    stats.captures++; stats.ms = now() - t0; stats.objects = im.seen.size;
    return im;
  }

  function apply(im) {
    const ctx = world.ctx, t0 = now(), mix = stays.mixed ? stays.before(im) : null;
    try { world._actorBatch?.release?.(); } catch (e) { console.error('[rewind] actor batch', e); }
    // 1. what appeared since goes away properly (listeners, instances, sounds), what left since comes back below
    const had = new Set(im.entities);
    world._rulesTearing = true;
    for (const e of world.entities.concat(world._spawnQ)) if (!had.has(e) && !mix?.holds(e)) { try { world._remove(e); } catch (err) { console.error('[rewind] remove', err); } }
    world._spawnQ = []; world._despawnQ = [];
    // systems that started since: shared ones (reachable from ctx, or built in) stay and go back to their first state below;
    // a run that belongs to a piece (waves, a match) ends
    const shared = new Set(Object.values(Object.getOwnPropertyDescriptors(ctx)).map((d) => d.value).filter((v) => v && typeof v === 'object'));
    const extra = {}; const known = new Set(Object.values(im.sys).flat().map((r) => r.sys));
    for (const [ph, list] of Object.entries(world._sys)) extra[ph] = list.filter((r) => {
      if (known.has(r.sys) || im.seen.has(r.sys)) return false;
      if (r.builtin || shared.has(r.sys)) return true;
      try { r.sys.dispose?.(); } catch (e) { console.error('[rewind] end ' + r.name, e); } return false;
    });
    const later = births.filter((b) => b.seq > im.seq);
    const kept = []; for (const h of hooks) if (h.keep) { try { kept.push([h, h.keep()]); } catch (e) { console.error('[rewind] keep ' + (h.name || ''), e); } }
    const back = im.entities.filter((e) => e.alive === false);
    // 2. values
    for (let i = later.length - 1; i >= 0; i--) { const b = later[i]; b.apply(); b.finishColliders(); for (const f of b.selfs) f(); if (b.h?.set) { try { b.h.set(b.v); } catch (e) { console.error('[rewind] first state ' + (b.h.name || ''), e); } } }
    im.apply(); world.pace = im.pace;
    im.finishColliders();
    for (let i = 0; i < im.ctxKeys.length; i++) if (ctx[im.ctxKeys[i]] !== im.ctxVals[i]) Reflect.set(ctx, im.ctxKeys[i], im.ctxVals[i]);
    { const was = new Set(im.ctxKeys), ds = Object.getOwnPropertyDescriptors(ctx); for (const k of Object.keys(ds)) if (k[0] === '_' && 'value' in ds[k] && !was.has(k) && plainData(ds[k].value) && !later.some((b) => b.seen.has(ds[k].value))) delete ctx[k]; }
    W_FIELDS.forEach((k, i) => { world[k] = im.fields[i]; });
    world._sys = Object.fromEntries(Object.entries(im.sys)
      .map(([k, v]) => [k, v.concat(extra[k] || [])]));
    world._projList.length = 0; world._projList.push(...im.proj);
    world._pauseFlag = false; world._dlgOpen = false; world._inSubstep = false;
    // 3. listeners: those of returned pieces are added again, those of panels opened since are left alone
    for (const [k, fns] of im.events) { let s = world.events.map.get(k); if (!s) world.events.map.set(k, (s = new Set())); for (const f of fns) s.add(f); }
    const S = world.signals, g = im.sig;
    for (const k of Object.keys(S.state)) if (!(k in g.state)) delete S.state[k]; Object.assign(S.state, g.state);
    for (const k of Object.keys(S._vals)) if (!(k in g.vals)) delete S._vals[k]; Object.assign(S._vals, g.vals);
    S._seen.clear(); for (const [k, n] of g.seen) S._seen.set(k, n);
    for (const f of g.subs) S._subs.add(f); for (const f of g.vsubs) S._vsubs.add(f);
    for (const [k, fns] of g.ch) { let s = S._ch.get(k); if (!s) S._ch.set(k, (s = new Set())); for (const f of fns) s.add(f); }
    // 4. static scenery: only presence can change
    for (const r of im.statics) {
      const e = r.e;
      if (back.includes(e)) { e.alive = true; e.colliders.length = 0; for (const [c, on] of r.on) { c.removed = false; c.enabled = on; if (!world.col.all.has(c)) { world.col.all.add(c); world.col._insert(c); } e.colliders.push(c); } if (e.object3D) e.object3D.visible = !r.inactive; }
      if (!!e.inactive !== r.inactive) world.setEntityActive(e, !r.inactive, { fx: false });
      for (const [c, on] of r.on) if (!c.removed && c.enabled !== on) { c.enabled = on; world.col.refresh(c); }
    }
    // 5. lists and caches
    world.entities = im.entities.slice(); world.byId = new Map(im.byId);
    if (world._passages) { world._passages.clear(); for (const [e, s] of im.passages) world._passages.set(e, s); }
    world._partition = null; world._dynSrc = null; world._acSrc = null; world._egDirty = true; world._egList = null; world._prevOverlaps.clear(); world._pBody = null; world._pContacts.length = 0; world._pOverlaps.clear();
    // play root: returned pieces are attached again, leftovers of the undone stretch are dropped, shared pools stay
    const kids = world.root.children, was = new Set(im.rootKids), infra = (o) => o.userData?.instanceSet || o.userData?.keepOnRewind || o.userData?.batch || o.name === 'static-batches';
    for (const o of kids.slice()) if (!was.has(o) && !infra(o)) world.root.remove(o);
    const inRoot = new Set(world.root.children);
    for (const o of im.rootKids) if (!inRoot.has(o) && !infra(o)) { const e = o.parent; if (!e || e === world.root) { o.parent = world.root; world.root.children.push(o); } }
    if (im.save) { const d = im.save.data; const keep = new Set([...im.save.keys, ...SAVE_KEEP]); for (const k of Object.keys(d)) if (!keep.has(k)) delete d[k]; im.save.keys.forEach((k, i) => { if (d[k] !== im.save.vals[i]) d[k] = im.save.vals[i]; }); }
    for (const f of im.selfs) { try { f(); } catch (e) { console.error('[rewind] self', e); } }
    for (const r of im.hooks) { if (r.h.set) { try { r.h.set(r.v); } catch (e) { console.error('[rewind] restore ' + (r.h.name || ''), e); } } }
    for (const [h, v] of kept) { try { h.put?.(v); } catch (e) { console.error('[rewind] put ' + (h.name || ''), e); } }
    if (im.sky) { try { ctx.sky?.restore?.(im.sky); } catch (e) { console.error('[rewind] sky', e); } }
    try { mix?.after(); } catch (e) { console.error('[rewind] stays', e); }
    world._rulesTearing = false;
    try { mix?.spawn(); } catch (e) { console.error('[rewind] stays', e); }
    // 6. displays
    for (const h of hooks) if (h.after) { try { h.after(); } catch (e) { console.error('[rewind] after ' + (h.name || ''), e); } }
    stats.rewinds++; stats.applyMs = now() - t0;
    world.events.emit('rewind', {});
  }

  const api = {
    rewindSkip: true, stats, hooks,
    get rule() { return deathRule(world.level); },
    get active() { return stays.any; },
    stays,
    get ready() { return !!start; },
    add(h) { if (!h) return () => {}; hooks.add(h); born(null, h); return () => hooks.delete(h); },
    started: (sys) => born(sys), // World.registerSystem
    // GameState.setCheckpoint: a checkpoint was reached (first touch, or an explicit save); recorded at the end of this frame
    reached(cp) { if (cp) pending = cp; },
    // Progress is saved where he is, but he still comes back at the checkpoint: a star was taken (GameState.addStar). Recorded at the end of
    // this frame, for the checkpoint and for the older ones he may fall back to
    save() { saving = true; },
    // end of every World.update
    frame() {
      if (!wantStart && !pending && !saving) return;
      if (!api.active) { pending = null; saving = false; return; }
      if (world.player?.dead || world.game.finished || world._disposed) return;
      if (wantStart) { wantStart = false; saving = false; start = latest = capture(); if (!pending) return; images.set(pending, start); pending = null; return; }
      const cp = pending, was = images.get(world.game.checkpoint) || latest; pending = null; latest = capture();
      if (saving) { // what he rides stands at the checkpoint again, where he is: not where the star was
        saving = false; const e = world.player?.mounted, from = e && was.places.get(e);
        if (from) { latest.ride = { e, ...from }; latest.places.set(e, from); }
        latest.taken = world.entities.filter((x) => x.collected && !x.ghost && groupOf(x.def) === 'stars');
        for (const k of images.keys()) images.set(k, latest); if (!images.size) start = latest;
        if (!cp) return;
      }
      images.delete(cp); images.set(cp, latest);
      while (images.size > KEEP_IMAGES) images.delete(images.keys().next().value);
    },
    // Put the level back for a respawn. Returns false when nothing was recorded (then only the hero moves).
    rewind() {
      if (!api.active || !start || world.game.finished) return false;
      const g = world.game, cp = g.checkpoint, prev = (g._cpPrev || []).slice();
      const im = cp ? images.get(cp) || latest : start;
      if (!im) return false;
      const mode = world.ctx.kits?.mode; if (mode && mode.running === false) return false; // the round is over: its result stands
      const deaths = g.deaths, timeUp = world._timeDeath, clock = g.time;
      apply(im); saving = false; for (const e of im.taken || []) if (e.alive !== false) e.gone?.(); // it was still vanishing then: not once more
      if (im.ride && im.ride.e.alive !== false) { im.ride.e.pos.copy(im.ride.pos); im.ride.e.yaw = im.ride.yaw; im.ride.e.body?.pos?.copy?.(im.ride.pos); }
      if (!(+world.level.settings?.timeLimit > 0)) g.time = clock; // a countdown goes back, a stopwatch keeps the record honest
      g.deaths = deaths; g.checkpoint = cp; g._cpPrev = prev; world._timeDeath = timeUp;
      return true;
    },
    capture, apply, // tests
    imageFor: (cp) => images.get(cp) || null, get startImage() { return start; },
    reset() { stays.reset(); hooks.clear(); images.clear(); births.length = 0; start = latest = pending = null; saving = false; wantStart = true; },
  };
  return api;
}
const _own = (o) => { const r = Object.create(null); for (const k in o) r[k] = o[k]; return r; };
