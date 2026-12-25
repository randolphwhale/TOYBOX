// Playing on a 2D Path (vw_path): who is on it, where along it, and the camera that travels with him.
// runtime.js keeps one straight lane (makeLane) as the source of truth for steering, holding the depth, aiming and doors. On a path that
// lane is laid afresh every substep along the line where Lad stands, so all of it follows the bends without knowing about them.
// Gravity (play/gravity.js): the path is a sheet standing upright, and any pull is taken along that sheet. So "up" is one angle in it, `tilt`:
// 0 = the world's up, a quarter turn = the way the path runs, half a turn = on the ceiling. His frame turns about the line of sight only,
// so planets are walked round in the picture. The picture stays level, or rolls with him (path setting `turns`; `roll` then follows `tilt`).
//   createBandPlay(V, ctx) -> { hold: { path, s } | null, track(p, fresh), drop(), take(path, x, z), lane(makeLane), probe(pos), actors(dt), pose(...) }
import * as THREE from 'three';
import { landTopAt } from '../../gfx/bandLand.js';
import { registry } from '../../registry.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const damp = (a, b, tau, dt) => (tau <= 0 ? b : a + (b - a) * (1 - Math.exp(-dt / tau)));
const GRAB = 1.6;    // m either side of the line within which he starts on it (level start, checkpoint, pipe)
const JUMPED = 6;    // m moved in one substep that mean he was carried, not walked
const EASE = 5;      // m of path either side whose heading the camera averages: corners ease in before he reaches them
const LENS = 34 * Math.PI / 180, WIDEST = 58 * Math.PI / 180;

export function createBandPlay(V, ctx) {
  const B = { hold: null }, last = new THREE.Vector3(), q = {}, c = {};
  let known = false, yaw = null, dist = null, fov = LENS;
  const lane = (band, s, make) => { const p = band.pos(s, 0, q); return make(band.heading(s), p.x, p.z); };

  // ---------------------------------------------------------------- gravity
  const _t = new THREE.Vector3(), _u = new THREE.Vector3(), _ax = new THREE.Vector3(), TURN = Math.PI * 2;
  const onOf = (e) => (e === ctx.player ? B.hold : e.pathSpot || e._band || null);
  const about = (heading, tilt, out) => out.setFromAxisAngle(_ax.set(Math.cos(heading), 0, -Math.sin(heading)), tilt);
  // The frame a pull q gives whoever is on a path: { q, was: his last frame, carried along the bend }. Null for anyone else.
  B.frame = (e, q0) => {
    const on = onOf(e); if (!on?.path?.band) return null;
    const a = on.path.band.heading(on.s), old = on.tilt || 0; _t.set(Math.sin(a), 0, Math.cos(a)); _u.set(0, 1, 0).applyQuaternion(q0);
    const x = _u.dot(_t), y = _u.y; let to = Math.hypot(x, y) < 0.2 ? old : Math.atan2(x, y); // pulled straight at or away from the lens: as he was
    to += TURN * Math.round((old - to) / TURN); if (Math.abs(to) < 1e-6) to = 0;
    const was = about(a, old, new THREE.Quaternion()); if (!e.pathSpot) on.tilt = to;
    if (e === ctx.player && Math.abs(to - old) > 0.1) flipped = to - old;
    return { q: to ? about(a, to, new THREE.Quaternion()) : new THREE.Quaternion(), was };
  };
  // Gravity has turned under him at once: what BodyTurn.tumble needs to draw it as one roll in the picture. `sight` is the line it turns about,
  // `by` how far he has turned, `lens` the way that faces the camera, `about` whether he also has to turn round to go on the same way.
  let flipped = 0, leapt = false;
  B.rolled = () => {
    const by = flipped, h = B.hold; flipped = 0; if (!by || !h) return null; leapt = true;
    const a = h.path.band.heading(h.s), look = yaw ?? a;
    return { by, sight: new THREE.Vector3(Math.cos(a), 0, -Math.sin(a)), lens: Math.atan2(-Math.cos(look), Math.sin(look)), path: a, about: Math.cos(by) < -0.35 };
  };
  const tilted = () => !!B.hold && !!ctx.player?.gravityFrame && (Math.abs(Math.sin(B.hold.tilt || 0)) > 0.02 || Math.cos(B.hold.tilt || 0) < 0 || !!ctx.player.gravityFrame.orbit);
  // how fast he goes to the right of the picture
  B.along = (p) => { const h = B.hold, a = h.path.band.heading(h.s), k = h.tilt || 0; return (p.vel.x * Math.sin(a) + p.vel.z * Math.cos(a)) * Math.cos(k) - p.vel.y * Math.sin(k); };
  B.roll = 0; let rollV = 0;
  // the picture rolls after him: at a capped speed that builds up gently, like the ordinary gravity camera (gravityView.js)
  B.rollStep = (dt, turn, snap) => {
    const to = B.hold?.path.turns ? B.hold.tilt || 0 : 0, by = to - B.roll;
    if (snap || !turn || Math.abs(by) < 1e-6) { B.roll = to; rollV = 0; } else { rollV = Math.min(turn.speed * 1.2, Math.abs(by) * turn.gain, rollV + turn.build * dt); B.roll += Math.sign(by) * Math.min(Math.abs(by), rollV * dt); }
    if (Math.abs(B.roll) > TURN && Math.abs(to) > TURN) { const n = TURN * Math.trunc(to / TURN); B.roll -= n; if (B.hold) B.hold.tilt -= n; }
    return B.roll;
  };
  // Which way along the ground a push means, seen in the picture: +1 is his own right. On a wall, up and down work as well. Whoever keeps
  // holding goes on the way he was going, round a planet or over onto the ceiling, until he lets go or pushes another way.
  let held = null;
  B.steer = (x, up) => {
    const len = Math.hypot(x, up), tilt = B.hold?.tilt || 0; if (len < 0.16) { held = null; return 0; }
    if (B.seek && Math.abs(x) < 0.3) { held = null; return B.seek * Math.min(1, len); }
    if (held && x * held.x + up * held.up > 0.9 * len) {
      const by = Math.cos(tilt - held.tilt); if (Math.abs(tilt - held.tilt) > 0.35 && by < -0.35) held.way = -held.way;
      held.tilt = tilt; return held.way * Math.min(1, len);
    }
    const k = tilt - B.roll, c = Math.cos(k), s = -Math.sin(k), wall = Math.abs(s) > 0.6; let d = x * c + (wall ? up * s : 0);
    if (Math.abs(d) < 0.35 * len) d = Math.abs(x) > 0.3 ? x : 0; if (!d) { held = null; return 0; }
    held = { x: x / len, up: up / len, way: Math.sign(d), tilt }; return held.way * Math.min(1, len);
  };
  B.visual = (out) => about(yaw ?? 0, B.roll, out);

  // ---------------------------------------------------------------- on or off
  // Beyond an open end, or before it: how far past the end line, and how far to the side
  const beyond = (band, s) => (band.closed ? 0 : s < 0 ? -s : s > band.length ? s - band.length : 0);
  // Which stretch, where the path passes over itself: the one whose ground is under his feet. Pieces built on a path say where on it they
  // stand (land: $band.s, anything else: $on.s).
  const lands = new Map();
  function landsOf(path) {
    let L = lands.get(path); if (L) return L;
    lands.set(path, L = []);
    for (const part of ctx.level?.parts || []) {
      const pr = part?.props; if ((pr?.$band || pr?.$on)?.path !== path.name) continue;
      if (pr.$band) { L.push((s) => landTopAt(part, s)); continue; }
      const def = registry.getDef?.(part.type); if (def?.category !== 'land' || !def.size) continue;
      const half = (def.size[0] * Math.abs(part.scale?.[0] || 1)) / 2 + 0.4, top = part.pos[1] + def.size[1] * Math.abs(part.scale?.[1] || 1);
      L.push((s) => (Math.abs(path.band.delta(+pr.$on.s, s)) > half ? null : top));
    }
    return L;
  }
  const under = (path, s, y) => { let d = 30; for (const top of landsOf(path)) { const t = top(s); if (t != null) d = Math.min(d, t > y + 0.6 ? 4 + t - y : Math.abs(y - t)); } return d; };
  function strand(path, pos, within) {
    const all = path.band.strands(pos.x, pos.z, within).filter((n) => beyond(path.band, n.s) < 0.5); if (all.length < 2) return all[0] || null;
    let best = null, d = Infinity; for (const n of all) { const v = under(path, n.s, pos.y) + Math.abs(n.side) * 0.2; if (v < d) { d = v; best = n; } } return best;
  }
  function closest(pos, within) {
    let best = null, d = within;
    for (const path of V.bands) if (path.enabled) { const n = strand(path, pos, within); if (n && Math.abs(n.side) < d) { d = Math.abs(n.side); best = { path, s: clamp(n.s, 0, path.band.length) }; } }
    return best;
  }
  B.drop = () => { if (B.hold) B.left = B.hold.tilt || 0; B.hold = null; };
  B.take = (path, pos) => { B.hold = { path, tilt: B.left || 0, s: (strand(path, pos, 1) || path.band.nearest(pos.x, pos.z)).s }; };
  B.near = (path, pos) => { const n = path.band.nearest(pos.x, pos.z); return strand(path, pos, Math.abs(n.side) + 0.6) || n; };
  B.moved = (p) => { last.copy(p.pos); known = true; };
  B.probe = (pos) => closest(pos, 0.5);
  // fresh: he has just been put here (start, checkpoint, pipe), so anywhere along a path will do. Otherwise only its open ends let him on.
  B.track = (p, fresh) => {
    if (!known || last.distanceToSquared(p.pos) > JUMPED * JUMPED) { fresh = true; known = true; }
    last.copy(p.pos);
    if (B.hold && !B.hold.path.enabled) B.hold = null;
    if (fresh) B.hold = closest(p.pos, GRAB);
    const h = B.hold;
    if (h) {
      const band = h.path.band, n = band.nearest(p.pos.x, p.pos.z, h.s, 4); h.s = n.s;
      const end = band.closed ? -1 : n.s < 0.4 ? 0 : n.s > band.length - 0.4 ? 1 : -1, out = end < 0 ? 0 : (p.vel.x * Math.sin(band.heading(n.s)) + p.vel.z * Math.cos(band.heading(n.s))) * (end ? 1 : -1);
      const next = !fresh && out > 0.4 && p.grounded && !tilted() ? onward(h, end) : null;
      if (next) { B.hold = next; held = null; B.swing = 1.1; }
      else if (h.path.ends === 'open' && beyond(band, n.s) > 0.3) B.hold = null;
      // he has come down on another stretch of it (off a bridge, down a lap): that is the one he is on now
      else if (p.grounded && !tilted() && under(h.path, h.s, p.pos.y) > 1.2) { const m = strand(h.path, p.pos, 1.2); if (m && Math.abs(band.delta(m.s, h.s)) > 3 && under(h.path, m.s, p.pos.y) < 0.7) h.s = m.s; }
      return B.hold;
    }
    for (const path of V.bands) if (path.enabled && !path.band.closed && path.ends === 'open') {
      const band = path.band;
      for (const end of [0, 1]) {
        const a = band.heading(end ? band.length : 0), o = band.pos(end ? band.length : 0, 0, q), dx = p.pos.x - o.x, dz = p.pos.z - o.z, sign = end ? -1 : 1;
        const into = sign * (dx * Math.sin(a) + dz * Math.cos(a)), side = -dx * Math.cos(a) + dz * Math.sin(a), go = sign * (p.vel.x * Math.sin(a) + p.vel.z * Math.cos(a));
        if (into > 0 && into < 1.6 && Math.abs(side) < path.gate && go > 0.4) return (B.hold = { path, s: end ? band.length - into : into });
      }
    }
    return null;
  };
  // ---- doors between paths: { path, s, at: feet } where a Layer Door on his path lets him out, or null
  B.beyondDoor = (door) => {
    const h = B.hold; if (!h || tilted() || Math.abs(h.path.band.nearest(door.pos.x, door.pos.z, h.s, 6).side) > 1.6) return null;
    let best = null; for (const path of V.bands) if (path.enabled && path !== h.path && (door.path ? path.name === door.path : true)) { const n = path.band.nearest(door.pos.x, door.pos.z); if (!best || n.dist < best.n.dist) best = { path, n }; }
    if (!best || (!door.path && best.n.dist > 40)) return null; const { path } = best;
    // at the door that leads back, where there is one; otherwise straight across
    let s = path.band.closed ? best.n.s : clamp(best.n.s, 0.5, path.band.length - 0.5), y = door.pos.y, near = Infinity;
    for (const d of V.doors) if (d !== door && d.alive !== false && (!d.path || d.path === h.path.name)) { const n = path.band.nearest(d.pos.x, d.pos.z), far = Math.abs(path.band.delta(n.s, s)) + Math.abs(d.pos.y - door.pos.y); if (Math.abs(n.side) < 1.6 && far < near) { near = far; best.back = { s: n.s, y: d.pos.y }; } }
    if (best.back) { s = best.back.s; y = best.back.y; }
    const o = path.band.pos(s, 0, {}), g = ctx.world?.groundAt?.(o.x, o.z, y + 1.6, 5); return g ? { path, s, at: new THREE.Vector3(o.x, g.y, o.z) } : { path, s, at: null };
  };
  B.arrive = (p, to) => { B.hold = { path: to.path, s: to.s, tilt: 0 }; B.moved(p); held = null; B.swing = 0; };

  // ---- crossings: where another stretch, or another path, runs through the spot he stands on, Up takes the way that goes into the picture
  // and Down the way that comes out of it. The key may be held on the way there, and from a few steps away it walks him to the turning.
  // `ways` = { up, down } while there is something to take, each with `ahead`, the metres along his own path to it.
  const MEET = 0.7, REACH = 2.6, STEPS = [1.5, 3.2]; let wants = 0, spent = 0, clock = 0; B.ways = null; B.swing = 0;
  // ground of its own that way, or any ground that goes on for longer than the piece he stands on is deep
  const leads = (path, s, dir, y) => {
    const { band } = path, room = band.closed ? Infinity : dir > 0 ? band.length - s : s; if (room < STEPS[0]) return false;
    return under(path, band.wrap(s + dir * STEPS[0]), y) < 0.9 || STEPS.every((d) => { const o = band.pos(s + dir * Math.min(d, room), 0, q); return !!ctx.world?.groundAt?.(o.x, o.z, y + 0.8, 1.6); });
  };
  function waysAt(p) {
    const h = B.hold; if (!h.path.choose || !p.grounded || tilted()) return null;
    const a = h.path.band.heading(h.s), ix = Math.cos(a), iz = -Math.sin(a), out = {};
    for (const path of V.bands) if (path.enabled && path.choose) for (const n of path.band.strands(p.pos.x, p.pos.z, REACH)) {
      if (path === h.path && Math.abs(path.band.delta(n.s, h.s)) < 3) continue;
      const b = path.band.heading(n.s), into = Math.sin(b) * ix + Math.cos(b) * iz; if (Math.abs(into) < 0.35) continue;
      // where the two lines meet, seen from here, and whether the other path really passes there
      const o = path.band.pos(n.s, 0, q), dx = o.x - p.pos.x, dz = o.z - p.pos.z, tx = Math.sin(a), tz = Math.cos(a), bx = Math.sin(b), bz = Math.cos(b), k = tx * bz - tz * bx;
      const ahead = (dx * bz - dz * bx) / k, at = path.band.wrap(n.s + (dx * tz - dz * tx) / k); if (Math.abs(ahead) > REACH) continue;
      const m = path.band.pos(at, 0, q); if (Math.hypot(m.x - p.pos.x - tx * ahead, m.z - p.pos.z - tz * ahead) > MEET) continue;
      for (const dir of [1, -1]) { const key = into * dir > 0 ? 'up' : 'down'; if ((!out[key] || Math.abs(into) > out[key].into) && leads(path, at, dir, p.pos.y)) out[key] = { path, ahead, s: clamp(at, 0, path.band.closed ? Infinity : path.band.length), dir, into: Math.abs(into) }; }
    }
    return out.up || out.down ? out : null;
  }
  function go(p, w, move) {
    const v = p.vel, run = Math.hypot(v.x, v.z), a = w.path.band.heading(w.s), len = Math.hypot(move.x, move.z) || 1; // he keeps his speed round the corner
    B.hold = { path: w.path, s: w.s, tilt: 0 }; v.x = Math.sin(a) * run * w.dir; v.z = Math.cos(a) * run * w.dir; p.yaw = a + (w.dir < 0 ? Math.PI : 0);
    held = { x: move.x / len, up: move.z / len, way: w.dir, tilt: 0 }; B.ways = null; B.swing = 1.1; B.turned = (B.turned || 0) + 1;
  }
  B.cross = (p, move, dt) => {
    if (!B.hold || !move) { B.ways = null; B.seek = wants = 0; return; }
    const up = move.z > 0.5 ? 1 : move.z < -0.5 ? -1 : 0; clock += dt;
    if (!up) spent = 0; else if (up !== spent) wants = up; // one press takes one turning
    if (up) B.asked = clock; else if (clock - (B.asked || 0) > 0.2) wants = 0;
    B.ways = waysAt(p); const w = wants && B.ways?.[wants > 0 ? 'up' : 'down']; B.seek = 0; if (!w) return;
    if (Math.abs(w.ahead) > MEET) { if (up && Math.abs(move.x) < 0.3) B.seek = Math.sign(w.ahead); return; }
    spent = wants; wants = 0; go(p, w, up ? move : { x: 0, z: spent });
  };
  // the end of a path that runs into another one: he goes on along that one
  function onward(h, end) {
    const o = h.path.band.pos(end ? h.path.band.length : 0, 0, {}), y = ctx.player.pos.y;
    for (const path of V.bands) if (path.enabled) for (const n of path.band.strands(o.x, o.z, 0.8)) {
      if (path === h.path && Math.abs(path.band.delta(n.s, h.s)) < 3) continue;
      if (beyond(path.band, n.s) < 0.3 && [1, -1].some((d) => leads(path, n.s, d, y))) return { path, s: clamp(n.s, 0, path.band.length), tilt: 0 };
    }
    return null;
  }

  B.lane = (make) => lane(B.hold.path.band, B.hold.s, make);
  // An end that is a wall: no way on past it
  B.stop = (p) => {
    const h = B.hold; if (!h || h.path.ends !== 'wall' || h.path.band.closed) return;
    const band = h.path.band, end = h.s <= 0.35 ? 0 : h.s >= band.length - 0.35 ? 1 : -1; if (end < 0) return;
    const a = band.heading(h.s); _t.set(Math.sin(a), 0, Math.cos(a)); if (p.gravityFrame) _t.applyQuaternion(p.gravityFrame.inv); // called in his own frame
    const go = p.vel.dot(_t); if (end ? go > 0 : go < 0) p.vel.addScaledVector(_t, -go);
  };

  // ---------------------------------------------------------------- foes and shots
  // Everyone steers in a straight line. A foe or a shot that belongs to the path is turned with it as it goes, and kept on it.
  const fits = (e) => {
    if (e.isProjectile && !B.hold) return null;
    let best = null, d = e.isProjectile ? 1.6 : 1.1;
    for (const path of e.isProjectile ? [B.hold.path] : V.bands) if (path.enabled) {
      const n = e.isProjectile ? path.band.nearest(e.pos.x, e.pos.z, B.hold.s, 14) : strand(path, e.pos, d);
      if (n && Math.abs(n.side) < d && !beyond(path.band, n.s)) { d = Math.abs(n.side); best = { path, s: n.s, y: e.pos.y, tilt: 0, toPlayer }; }
    }
    return best;
  };
  // the way to Lad along the path, for a foe on the same one: { x, z, d }
  const way = { x: 0, z: 0, d: 0 };
  function toPlayer() {
    const h = B.hold; if (!h || h.path !== this.path) return null;
    const run = this.path.band.delta(this.s, h.s), rise = (ctx.player.pos.y - this.y) || 0, a = this.path.band.heading(this.s);
    const by = this.tilt ? run * Math.cos(this.tilt) - rise * Math.sin(this.tilt) : run, k = by < 0 ? -1 : 1;
    way.x = Math.sin(a) * k; way.z = Math.cos(a) * k; way.d = Math.abs(by); return way;
  }
  B.actors = (dt) => {
    if (!V.bands.length) return;
    for (const e of ctx.entities || []) {
      if (!(e.isEnemy || e.isProjectile) || e.dead || e.alive === false || !e.body?.vel) continue;
      if (e._band === undefined) e._band = e.part?.props?.offPath ? null : fits(e);
      const on = e._band; if (!on) continue;
      if (!on.path.enabled || e.mounted || e._borrowed) { e._band = undefined; continue; }
      const band = on.path.band, n = band.nearest(e.pos.x, e.pos.z, on.s, 2.5);
      if (beyond(band, n.s) > 0 || Math.abs(n.side) > 3) { e._band = null; continue; }
      const da = band.heading(on.s + band.delta(on.s, n.s)) - band.heading(on.s); on.s = n.s; on.y = e.pos.y;
      if (Math.abs(da) > 1e-6) {
        const cs = Math.cos(da), sn = Math.sin(da), turn = (v) => { const x = v.x; v.x = x * cs + v.z * sn; v.z = -x * sn + v.z * cs; };
        turn(e.body.vel); if (e.dir?.isVector3) turn(e.dir);
        e.yaw += da; if (Number.isFinite(e.homeYaw)) e.homeYaw += da; if (Number.isFinite(e.turnTarget)) e.turnTarget += da;
      }
      const pull = -n.side * (1 - Math.exp(-dt * (e.isProjectile ? 30 : 9))), a = band.heading(n.s);
      e.pos.x += -Math.cos(a) * pull; e.pos.z += Math.sin(a) * pull;
    }
  };

  // ---------------------------------------------------------------- camera
  // It looks across the path at a point ahead of him, square to the path averaged over a few metres, so it swings early and softly.
  // Where the path bends round the camera it cannot stand its full distance back without running into the path on the other side, so
  // it comes closer and widens the lens by the same measure: Lad stays the same size on the screen.
  // With gravity turned (`free` goes to 1) there is no level ground to frame by: it looks at a point beside and above him, in his own directions.
  // The pull turns at once, and his feet with it, so it follows his middle, and everything that would jump is eased by springs: where it
  // looks from there (`off`), how far it trails him as he falls and lands (`lag`), and what is left of the picture before (`slip`).
  let free = 0, lastTilt = 0, wasX = null, wasY = 0; const off = { x: 0, y: 0 }, offV = { x: 0, y: 0 }, lag = { x: 0, y: 0 }, lagV = { x: 0, y: 0 }, slip = { x: 0, y: 0 }, slipV = { x: 0, y: 0 }, mid0 = { s: 0, y: 0 }, went = { x: 0, y: 0 };
  // critically damped: from a to b in about `time` seconds, with no jolt at either end
  const spring = (at, v, key, to, time, dt) => {
    const w = 2 / time, x = w * dt, e = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x), d = at[key] - to, k = (v[key] + w * d) * dt;
    v[key] = (v[key] - w * k) * e; at[key] = to + (d + k) * e;
  };
  const still = (...all) => { for (const v of all) v.x = v.y = 0; };
  B.pose = (cam, focusY, height, snap, dt, k, pos, look) => {
    const { path, tilt = 0 } = B.hold, band = path.band, p = ctx.player, s = band.nearest(p.pos.x, p.pos.z, B.hold.s, 4).s, turned = tilted(), half = (p.height || 1.6) / 2, sn = Math.sin(tilt), cs = Math.cos(tilt);
    const ms = s + sn * half, my = p.pos.y + cs * half, by = tilt - lastTilt, jump = !snap && (leapt ? Math.abs(by) > 0.1 : Math.abs(by) > 0.35) && Math.abs(Math.abs(by) - TURN) > 0.35; lastTilt = tilt; leapt = false;
    // turned right over, his right is the picture's left: what he was looking ahead at stays where it is
    if (jump && Math.cos(by) < -0.35) { cam.la = -cam.la; cam.laDir = -cam.laDir; }
    const lead = cam.la * cs, ox = lead + (height - half) * sn, oy = -cam.la * sn + (height - half) * cs;
    if (snap || (!free && !turned)) { free = turned ? 1 : 0; off.x = ox; off.y = oy; still(offV, lag, lagV); if (snap) still(slip, slipV); }
    else {
      // until he has landed the right way up again it goes on following him, not the ground he left
      free = clamp(free + (turned || !p.grounded ? dt : -dt) / 0.6, 0, 1); spring(off, offV, 'x', ox, 0.34, dt); spring(off, offV, 'y', oy, 0.34, dt);
      // it trails only what he does along his own up: falling, jumping, landing
      const ds = band.delta(mid0.s, ms), dy = my - mid0.y, up = ds * sn + dy * cs; if (Math.hypot(ds, dy) > JUMPED) still(lag, lagV); else { lag.x -= up * sn; lag.y -= up * cs; }
      spring(lag, lagV, 'x', 0, 0.2, dt); spring(lag, lagV, 'y', 0, 0.2, dt);
    }
    mid0.s = ms; mid0.y = my;
    const f = free * free * (3 - 2 * free); let at = s + lead + (ms + off.x + lag.x - s - lead) * f; const high0 = my + off.y + lag.y; focusY += (high0 - focusY) * f;
    if (!snap && wasX != null) {
      if (jump) { slip.x = band.delta(at, wasX) + went.x * dt; slip.y = wasY + went.y * dt - focusY; } // on as it was going
      spring(slip, slipV, 'x', 0, 0.3, dt); spring(slip, slipV, 'y', 0, 0.3, dt); if (Math.hypot(slip.x, slip.y) < 1e-4) still(slip, slipV); if (Math.hypot(slip.x, slip.y) > 12) still(slip, slipV);
    }
    at += slip.x; focusY += slip.y; if (!(dt > 0)) /* paused */; else if (wasX != null && !snap) { went.x = band.delta(wasX, at) / dt; went.y = (focusY - wasY) / dt; } else still(went);
    wasX = at; wasY = focusY; if (free === 1) { cam.focusY = focusY; cam.groundY = p.pos.y; }
    const mid = s + (at - s) * 0.6;
    const goal = band.mean(mid, EASE);
    if (snap || yaw == null) yaw = goal;
    else {
      const from = yaw + Math.PI * 2 * Math.round((goal - yaw) / (Math.PI * 2)), to = damp(from, goal, 0.16, dt); B.swing = Math.max(0, B.swing - dt);
      // he has turned off at a crossing: the picture swings round at an even pace instead of whipping after him
      const most = B.swing > 0 ? (0.6 + 2.6 * Math.min(1, (1.1 - B.swing) / 0.25)) * dt : Infinity; yaw = from + clamp(to - from, -most, most);
    }
    const full = path.dist * k, curl = Math.max(band.curl(mid, EASE), band.curl(mid, EASE * 2));
    const room = curl > 0.005 ? Math.max(8, 0.9 / curl) : Infinity, want = Math.min(full, room);
    dist = snap || dist == null ? want : damp(dist, want, 0.45, dt);
    fov = Math.min(WIDEST, 2 * Math.atan((full / dist) * Math.tan(LENS / 2)));
    band.pos(band.closed ? at : clamp(at, 0, band.length), 0, c);
    const nx = -Math.cos(yaw), nz = Math.sin(yaw);
    const high = dist * Math.tan(7 * Math.PI / 180), over = high * Math.sin(B.roll); // a little above him, whichever way that is
    look.set(c.x, focusY, c.z); pos.set(c.x + nx * dist + Math.sin(yaw) * over, focusY + high * Math.cos(B.roll), c.z + nz * dist + Math.cos(yaw) * over);
    // how far toward the lens the path itself comes within the picture: that much is always shown, and the ground's own depth with it
    let near = 0; for (let d = -12; d <= 12; d += 4) { const n = band.pos(band.closed ? at + d : clamp(at + d, 0, band.length), 0, q); near = Math.max(near, (n.x - c.x) * nx + (n.z - c.z) * nz); }
    B.keep = snap || !B.keep ? near + 5.5 : damp(B.keep, near + 5.5, 0.4, dt);
    B.fov = (fov * 180) / Math.PI; B.yaw = yaw; B.dist = dist;
  };
  // Ground he is on that comes out toward the lens further than that is not in his way: it stays whole, up to the height of his feet.
  let sunk = 1; const DEEP = 40;
  B.floor = (p, y, dt) => {
    if (tilted()) { sunk = 0; return ctx.player.gravityFrame.orbit ? 1e4 : -1e4; } // a planet he walks on stays whole
    const n = B.keep + 1, wide = ctx.world?.groundAt?.(p.pos.x - Math.cos(yaw) * n, p.pos.z + Math.sin(yaw) * n, y + 0.5, 1);
    sunk = clamp(sunk + (wide ? -dt : dt) / 0.35, 0, 1); return y - DEEP * sunk * sunk;
  };
  B.forget = (path) => { if (B.hold?.path === path) B.hold = null; };
  B.state = { get: () => [known, yaw, dist, fov, last.toArray(), free, lastTilt, wasX, wasY, [off, offV, lag, lagV, slip, slipV, mid0, went].map((v) => ({ ...v }))], set: (v) => { [known, yaw, dist, fov] = v; last.fromArray(v[4]); free = v[5]; lastTilt = v[6]; wasX = v[7]; wasY = v[8]; [off, offV, lag, lagV, slip, slipV, mid0, went].forEach((o, i) => Object.assign(o, v[9][i])); flipped = 0; } };
  return B;
}
