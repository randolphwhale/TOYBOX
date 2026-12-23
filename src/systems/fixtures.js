// Things in the world Pip can use with the interact key: sit on it, lie down on it, read it. None of this knows about furniture
// or the home system, so any piece can have it. World calls attachFixtures(entity, ctx) for every entity it registers.
//
// A part def opts in with plain data:
//   def.seat  : true | { n: seats side by side, y: seat height, z: how far forward, yaw: turn in degrees }   e.g. a park bench
//               Leave y out and the height is measured from the model, so a new model needs no new numbers.
//               Props read: canSit (default true)
//   def.bed   : true | { y, hours }   hours: a nap of that length instead of a whole night
//               Props read: sleepable (default false), restHeals (default true)
//   def.books : 'shelf' | 'single'    readable books (src/systems/books.js). Props read: readable (default false), $books
// An entity that manages itself (ent.homeManaged: furniture inside the home system) is skipped here, and calls sitOn / sleepOn /
// readBooks itself.
//
// API: attachFixtures(ent, ctx), addTick(ctx, fn), addFixture(ent, ctx, {range, label(), act(), when()}) -> {remove()}, sitOn(ent, ctx, seat, {onSit}),
//      sleepOn(ent, ctx, {asleep, onDone}), readBooks(ent, ctx), seatCount(def, part)
// Rules: 'satDown' GROUP, 'bookRead' GROUP + title, 'slept'. Events: 'sat' {entity}, 'bookRead' {entity, book, index}.
import * as THREE from 'three';
import { npcHub } from './npc.js';
import { booksOf, hasContent, isReadable, bookTitle } from './books.js';
import { registerTriggers } from '../logic/vocab.js';

registerTriggers({
  satDown: { fam: 'Story', label: 'the hero sits on GROUP', slots: ['group'] },
  bookRead: { fam: 'Story', label: 'the hero reads a book on GROUP', slots: ['group'] },
}, ['satDown', 'bookRead']);

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _q = new THREE.Quaternion(), _box = new THREE.Box3(), _ray = new THREE.Raycaster();
const hasDom = () => typeof document !== 'undefined' && !!document.createElement && !document.__qaStub;
const P = (ent) => ent?.part?.props || {};
const spec = (v) => (v && typeof v === 'object' ? v : {});
const say = (ctx, t) => { try { ctx.game?.toast?.(t); } catch (e) {} };
const fire = (ctx, name, payload) => { try { ctx.rules?.fire?.(name, payload); } catch (e) { console.error('[fixtures]', e); } };
const emit = (ctx, name, payload) => { try { ctx.events?.emit?.(name, payload); } catch (e) {} };

// ------------------------------------------------------------------ interactables
export function addFixture(ent, ctx, o) {
  const proxy = {
    isFixture: true, entity: ent, def: ent.def, part: ent.part, color: 0xc98a4b, bubble: null, emoteKind: null,
    get pos() { return ent.pos; }, get alive() { return ent.alive; }, get inactive() { return ent.inactive; }, get gravityFrame() { return ent.gravityFrame; }, get _act() { return ent._act; },
    get prompt() { return typeof o.label === 'function' ? o.label() : o.label; },
    talkRange: o.range ?? 2.2, bubbleY: o.bubbleY ?? topOf(ent) + 0.35,
    canInteract: () => ent.alive !== false && !ent.inactive && (o.when ? !!o.when() : true) && within(ent, ctx, o.range ?? 2.2),
    interact: () => o.act(),
  };
  const sys = fixtureSystem(ctx); sys.list.add(proxy); npcHub(ctx).add(proxy);
  return { proxy, remove() { sys.list.delete(proxy); try { ctx._npcHub?.remove(proxy); } catch (e) {} } };
}
const _up = new THREE.Vector3(), _hero = new THREE.Vector3(), _from = new THREE.Vector3(), _to = new THREE.Vector3(), _uq = new THREE.Quaternion();
const frameOf = (ctx) => ctx.worldRef?.gravity?.inFrame || ctx.player?.gravityFrame || null;
// how far the piece's own up and the hero's agree: 1 the same, 0 sideways, -1 upside down
function agree(ent, ctx) {
  const f = frameOf(ctx); if (ent.object3D) ent.object3D.getWorldQuaternion(_uq); else _uq.identity();
  _up.set(0, 1, 0).applyQuaternion(_uq); _hero.set(0, 1, 0); if (f?.q) _hero.applyQuaternion(f.q);
  return _up.dot(_hero);
}
const UPRIGHT = 0.7;
// close enough, the right way up, nothing solid in between, and no nearer piece of the home system asking for the same key
function within(ent, ctx, range) {
  const p = ctx.player; if (!p?.pos) return false;
  const d = p.pos.distanceTo(ent.pos); if (d > range + 3) return false;
  if (agree(ent, ctx) < UPRIGHT) return false;
  const home = ctx.kits?.home?.near; if (home?.ent && !home.interact?.ambient && home.ent.pos.distanceTo(p.pos) < d) return false;
  const s = p.scale || 1; _from.copy(p.pos).addScaledVector(_hero, 1.05 * s); _to.copy(ent.pos).addScaledVector(_hero, Math.min(1.3, Math.max(0.6, topOf(ent) * 0.8))).sub(_from);
  const far = _to.length(); if (far < 0.4) return true;
  const block = ctx.world?.raycast?.(_from, _to, far - 0.35, undefined, { skipOneWay: true, ignore: ent });
  return !block;
}
// one per world: keeps the shared interact hub running even when no villager or sign is about, and drops fixtures that are gone
function fixtureSystem(ctx) {
  if (ctx._fixtures) return ctx._fixtures;
  const sys = {
    name: 'fixtures', list: new Set(), ticks: new Set(), open: null,
    update(dt) {
      const hub = npcHub(ctx);
      if (sys.hub !== hub) { sys.hub = hub; for (const f of sys.list) hub.add(f); }
      if (sys.list.size) hub.tick(dt);
      for (const fn of sys.ticks) fn(dt);
      for (const f of sys.list) if (f.entity.alive === false) { sys.list.delete(f); hub.remove(f); }
    },
    dispose() { sys.list.clear(); sys.ticks.clear(); try { sys.open?.close?.(); } catch (e) {} sys.open = null; sys.fade?.remove?.(); sys.fade = null; if (ctx._fixtures === sys) ctx._fixtures = null; },
  };
  ctx._fixtures = sys;
  try { ctx.registerSystem?.(sys, { phase: 'post', name: 'fixtures', builtin: true }); } catch (e) {}
  return sys;
}
// fn(dt) every play step, without making the piece itself a moving thing
export function addTick(ctx, fn) { const sys = fixtureSystem(ctx); sys.ticks.add(fn); return { remove() { sys.ticks.delete(fn); } }; }
const sizeOf = (ent) => (typeof ent.def?.sizeFor === 'function' ? ent.def.sizeFor(ent.part) : ent.def?.size) || [1, 1, 1];
const topOf = (ent) => sizeOf(ent)[1] * Math.abs(ent.scale?.y || 1);
export const reachOf = (ent) => { const s = sizeOf(ent); return Math.max(1.6, Math.max(s[0] * Math.abs(ent.scale?.x || 1), s[2] * Math.abs(ent.scale?.z || 1)) * 0.6 + 1.1); };

export function attachFixtures(ent, ctx) {
  const def = ent?.def; if (!def || !ctx || ent._fixtures) return;
  if (def.seat) seatsOf(ent); if (def.bed) bedOf(ent); // measured now: later the model may be merged with the scenery around it
  if (ent.homeManaged) return;
  if (typeof ent.fixtures === 'function') ent.fixtures(ctx); // a piece with uses of its own adds them here
  if (!(def.seat || def.bed || def.books)) return;
  const list = ent._fixtures = [];
  if (def.books && isReadable(ent.part)) list.push(addFixture(ent, ctx, { range: reachOf(ent), label: () => readLabel(ent), act: () => readBooks(ent, ctx) }));
  if (def.seat && P(ent).canSit !== false) list.push(addFixture(ent, ctx, { range: reachOf(ent), label: 'Sit', act: () => sitOn(ent, ctx) }));
  if (def.bed && P(ent).sleepable === true) list.push(addFixture(ent, ctx, { range: reachOf(ent), label: spec(def.bed).hours ? 'Take a nap' : 'Sleep', act: () => sleepOn(ent, ctx) }));
}

// ------------------------------------------------------------------ resting places
// height of the surface at (x, z) in the piece's own space, measured on the model from just above `from` downwards
function surfaceAt(ent, x, z, fallback) {
  const o = ent.object3D; if (!o) return fallback;
  try {
    o.updateWorldMatrix(true, true);
    _a.set(x, sizeOf(ent)[1] + 0.5, z).applyMatrix4(o.matrixWorld); _b.set(x, -0.5, z).applyMatrix4(o.matrixWorld).sub(_a);
    const far = _b.length(); _ray.set(_a, _b.normalize()); _ray.near = 0; _ray.far = far;
    const hit = _ray.intersectObject(o, true).find((h) => h.object.visible !== false && !h.object.isSprite);
    if (!hit) return fallback;
    return o.worldToLocal(_a.copy(hit.point)).y;
  } catch (e) { return fallback; }
}
export function seatCount(def, part) {
  const s = spec(def?.seat); if (s.n) return s.n;
  const w = (typeof def?.sizeFor === 'function' ? def.sizeFor(part) : def?.size)?.[0] || 1; return Math.max(1, Math.floor((w + 0.05) / 0.75));
}
// seat positions in the piece's own space
function seatsOf(ent) {
  if (ent._seats) return ent._seats;
  const s = spec(ent.def?.seat), [w, h, d] = sizeOf(ent), n = seatCount(ent.def, ent.part), span = n > 1 ? w * 0.8 : 0;
  return ent._seats = Array.from({ length: n }, (_, i) => {
    const x = n > 1 ? -span / 2 + (span / n) * (i + 0.5) : 0, z = s.z ?? d * 0.12;
    const y = s.y ?? surfaceAt(ent, x, z, Math.max(0.35, h * 0.45));
    return { x, y, z, yaw: ((s.yaw || 0) * Math.PI) / 180 };
  });
}
function bedOf(ent) {
  const b = spec(ent.def?.bed), [w, h, d] = sizeOf(ent), across = w > d * 1.3; // a hammock is slung sideways
  const x = across ? w * 0.09 : 0, z = across ? 0 : d * 0.09;
  return ent._bed ||= { x, z, yaw: across ? Math.PI / 2 : 0, y: b.y ?? surfaceAt(ent, x, z, Math.max(0.35, h * 0.45)) };
}
// A resting place is a ride that never moves: the hero controller already knows how to hold the hero on one, let go of them on
// death and respawn, and keep them on it when it moves or turns. isSeat lets the few places that care tell it from a vehicle.
const DROP = { seat: 0.2, sleep: 0.47 }; // from the surface down to the feet of the pose, at Pip's normal size
function makeRest(ent, ctx, at, pose) {
  const rest = {
    isSeat: true, mountable: true, entity: ent, part: null, riderPose: pose, seatOffset: [0, 0, 0], colliders: ent.colliders, vel: { x: 0, y: 0, z: 0 },
    yaw: 0, pos: new THREE.Vector3(), exitHop: 3.2, leaving: null, t: 0, awake: true,
    get alive() { return ent.alive !== false && !ent.inactive; },
    rideHint: () => (rest.canExit === false ? [] : [['action', 'get up'], ['jump', 'jump off']]),
    // where the hero's feet belong, in whatever frame the hero is being simulated in
    seatRider() {
      const p = ctx.player; if (!p) return;
      const f = ctx.worldRef?.gravity?.inFrame, s = p.scale || 1;
      if (ent.object3D) ent.object3D.getWorldQuaternion(_q); else _q.identity();
      const drop = DROP[pose] * s;
      _a.set(at.x * ent.scale.x, at.y * ent.scale.y, at.z * ent.scale.z).applyQuaternion(_q).add(ent.pos);
      _b.set(Math.sin(at.yaw), 0, Math.cos(at.yaw)).applyQuaternion(_q);
      if (f) { _a.applyQuaternion(f.inv); _b.applyQuaternion(f.inv); }
      rest.pos.copy(_a); rest.pos.y -= drop; rest.yaw = Math.atan2(_b.x, _b.z);
      p.pos.copy(rest.pos); p.yaw = rest.yaw;
    },
    drive(input, dt) {
      const p = ctx.player;
      if (p && agree(ent, ctx) < UPRIGHT * 0.8) { rest.tipped = true; p.dismount(true); return; } // gravity turned: nobody stays on a seat on the ceiling
      rest.t += dt; rest.seatRider();
      if (!rest.awake || !p) return;
      const m = input?.move, push = Math.hypot(m?.x || 0, m?.z || 0) > 0.35;
      rest.push = push ? (rest.push || 0) + dt : 0;
      if (rest.t > 0.25 && input?.jump?.pressed) { rest.exitHop = 12; p.dismount(); }
      else if (rest.t > 0.35 && rest.push > 0.08) p.dismount(true);
    },
    onMount() { rest.seatRider(); },
    onDismount(p) { exitTo(ent, ctx, at, p, pose); if (p.hurtT || p.state === 'hurt') rest.exitHop = 0; rest.onLeave?.(); },
  };
  return rest;
}
// step off to the nearest clear spot with ground under it: in front first, then the sides, behind, and last of all on top
function exitTo(ent, ctx, at, p, pose) {
  if (agree(ent, ctx) < UPRIGHT * 0.8) { // let go where the head was, so the body hangs into the room and not through the floor
    const f0 = ctx.worldRef?.gravity?.inFrame; if (ent.object3D) ent.object3D.getWorldQuaternion(_q); else _q.identity();
    _a.set(at.x * ent.scale.x, at.y * ent.scale.y, at.z * ent.scale.z).applyQuaternion(_q).add(ent.pos).addScaledVector(_up, (p.height || 1.6) + 0.15);
    if (f0) _a.applyQuaternion(f0.inv); p.pos.copy(_a); return;
  }
  const [w, , d] = sizeOf(ent), sx = Math.abs(ent.scale.x), sz = Math.abs(ent.scale.z), r = (p.radius || 0.4) + 0.12, s = p.scale || 1;
  const f = ctx.worldRef?.gravity?.inFrame, W = ctx.world;
  if (ent.object3D) ent.object3D.getWorldQuaternion(_q); else _q.identity();
  const side = at.x * sx;
  const front = [side, (d / 2) * sz + r], back = [side, (-d / 2) * sz - r], left = [(-w / 2) * sx - r, 0], right = [(w / 2) * sx + r, 0];
  for (const [x, z] of pose === 'sleep' && !at.yaw ? [left, right, front, back] : [front, left, right, back]) {
    _a.set(x, 0, z).applyQuaternion(_q).add(ent.pos); if (f) _a.applyQuaternion(f.inv);
    let ground = null, blocked = null;
    try { ground = W?.raycast?.(_b.copy(_a).setY(_a.y + 0.6), { x: 0, y: -1, z: 0 }, 2.2); blocked = W?.overlapCylinder?.(_b.copy(_a).setY(_a.y + 0.4 * s), r * 0.8, (p.height || 1.6) - 0.45 * s); } catch (e) { continue; }
    if (!ground || (blocked && [...blocked].some((c) => !c.flags?.oneWay && !c.sensor))) continue;
    p.pos.copy(_a); if (ground.point) p.pos.y = ground.point.y; return;
  }
  p.pos.y += DROP[pose] * s + 0.05;
}

export function sitOn(ent, ctx, o = {}) {
  const p = ctx.player; if (!p || p.dead || p.mounted) return false;
  const seats = seatsOf(ent);
  // the seat nearest the hero, measured along the piece
  ent.object3D?.updateWorldMatrix?.(true, false);
  _a.copy(p.pos); const f = ctx.worldRef?.gravity?.inFrame || p.gravityFrame; if (f && ctx.worldRef?.gravity?.inFrame) _a.applyQuaternion(f.q);
  if (ent.object3D) ent.object3D.worldToLocal(_a);
  const seat = seats.reduce((b, s) => (Math.abs(s.x - _a.x) < Math.abs(b.x - _a.x) ? s : b), seats[0]);
  const rest = makeRest(ent, ctx, seat, 'seat');
  if (!p.mount(rest)) return false;
  o.onSit?.();
  emit(ctx, 'sat', { entity: ent }); fire(ctx, 'satDown', { entity: ent });
  return true;
}

// Lie down, fade to dark, let time pass, wake up. `asleep` replaces what happens in the dark (the home system skips to its next
// morning there); left out, the level's own sky decides whether any time passes (ctx.sky.sleep returns false when it does not).
export function sleepOn(ent, ctx, o = {}) {
  const p = ctx.player; if (!p || p.dead || p.mounted) return false;
  const b = spec(ent.def?.bed), at = bedOf(ent);
  const rest = makeRest(ent, ctx, at, 'sleep'); rest.awake = false; rest.canExit = false;
  if (!p.mount(rest)) return false;
  const inTheDark = () => {
    if (o.asleep) { o.asleep(); return; }
    let passed = false; try { if (ctx.sky?.sleep) passed = !!ctx.sky.sleep({ part: ent.part, hours: b.hours || 0 }); else if (ctx.clock?.active && ctx.clock.calendar?.source !== 'computer') { ctx.clock.set(b.hours ? (ctx.clock.hours + b.hours) % 24 : 7); passed = true; } } catch (e) { console.error('[sleep]', e); }
    if (P(ent).restHeals !== false) { try { const g = ctx.game; if (g?.heal) g.heal(b.hours ? 1 : 99); } catch (e) {} }
    emit(ctx, 'slept', { entity: ent, passed }); if (!b.hours) fire(ctx, 'slept', { entity: ent });
  };
  const wake = () => { rest.awake = true; rest.canExit = true; rest.t = 0; o.onDone?.(); };
  if (o.ownFade) { inTheDark(); later(ctx, 1.4, wake); return true; }
  later(ctx, 0.7, () => { if (p.mounted === rest) fadeTo(ctx, 1); });
  later(ctx, 1.5, () => { if (p.mounted === rest) inTheDark(); });
  later(ctx, 2.0, () => { fadeTo(ctx, 0); wake(); });
  return true;
}
// a pause measured in play time, so it waits while the game is paused and dies with the world
function later(ctx, seconds, fn) {
  let t = seconds, off = null; const sys = { name: 'later', update(dt) { t -= dt; if (t > 0) return; t = Infinity; try { off?.(); } catch (e) {} fn(); } };
  off = ctx.registerSystem?.(sys, { phase: 'post', name: 'later', builtin: true, pausable: true });
}
function fadeTo(ctx, v) {
  if (!hasDom()) return; const sys = fixtureSystem(ctx);
  if (!sys.fade) { const el = sys.fade = document.createElement('div'); el.style.cssText = 'position:fixed;inset:0;background:#120a1a;opacity:0;transition:opacity .55s;pointer-events:none;z-index:25'; (document.getElementById('ui') || document.body).appendChild(el); void el.offsetWidth; }
  sys.fade.style.opacity = String(v);
}

// ------------------------------------------------------------------ reading
const readLabel = (ent) => { const l = booksOf(ent.part).filter(hasContent); return l.length === 1 ? `Read “${short(bookTitle(l[0]))}”` : 'Look at the books'; };
const short = (s) => (s.length > 34 ? s.slice(0, 32).trimEnd() + '…' : s);
export { readLabel };
export function readBooks(ent, ctx) {
  const sys = fixtureSystem(ctx); if (sys.open || sys.loading) return false;
  const books = booksOf(ent.part).filter(hasContent); if (!books.length) return false;
  const single = ent.def?.books === 'single';
  const onOpenBook = (book, i) => {
    emit(ctx, 'bookRead', { entity: ent, book, index: i }); fire(ctx, 'bookRead', { entity: ent, title: book.title });
    const seen = ent._read ||= new Set();
    if (!seen.has(book.id)) { seen.add(book.id); if (book.signal) { try { ctx.signals?.set?.(book.signal, true); } catch (e) { console.error('[book signal]', e); } } }
  };
  if (!hasDom()) { if (single) onOpenBook(books[0], 0); return true; }
  sys.loading = true;
  import('../ui/books/reader.js').then((m) => {
    sys.loading = false; if (ctx.worldRef?._disposed || ent.alive === false || ctx.player?.dead) return;
    sys.open = m.openReader({ ctx, books: single ? books.slice(0, 1) : books, mode: single ? 'book' : 'shelf', title: ent.def?.label, onOpenBook, onClose: () => { sys.open = null; } });
  }).catch((e) => { sys.loading = false; console.error('[books]', e); say(ctx, 'The book is stuck shut'); });
  return true;
}
