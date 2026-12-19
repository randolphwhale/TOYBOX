// dune SIGNATURE MECHANIC part 2: FLOWING SAND (hourglass lift, sand chute basin, rotating hourglass chamber, sinking pillar,
// quicksand, sand river, sand geyser) + tomb mechanisms (tomb door, scarab lock, pressure glyph, spike floor, glyph dart wall,
// crumbling slab, sarcophagus, hourglass timer switch, sun-orb pedestal).
import * as THREE from 'three';
import { box, cyl, sensor } from '../../collision/shapes.js';
import { Mech, num, bool, str, chan, hurtPlayer, spawnPart, liveSet, chanColor, toLocal } from '../../parts/mech_util.js';
import { D, C, glyph, glyphBand, GLYPHS, sunDisc, ball, cylC, coneC, torusC, tombBlock, jackalHead, scarabBody, wrapBody } from './models.js';
import { mech, sig, setSig, toast, CH, CH0, NUM, BOOL, SEL, struckBy, linkInteract, unlinkInteract } from './common.js';

const _v = new THREE.Vector3(), _w = new THREE.Vector3();
const lerp = (a, b, k) => a + (b - a) * k;
const ease = (k) => 0.5 - 0.5 * Math.cos(Math.PI * Math.max(0, Math.min(1, k)));
// move one collider of a Mech (local offset) and refresh; riders are carried by the World's collider velocity
function moveCol(ent, i, x, y, z) { const h = ent.handle(i); if (!h?.desc) return; const o = h.desc.offset || (h.desc.offset = [0, 0, 0]); o[0] = x; o[1] = y; o[2] = z; }
const refresh = (ent) => { try { ent.ctx.world?._refreshOwner?.(ent); } catch (e) {} };
// hourglass ornament (glass + two sand cones named sandTop / sandBot + falling stream)
function hourglassMesh(kit, h = 1.2, r = 0.36) {
  const F = D(kit); const g = kit.group();
  for (const y of [0, h - 0.1]) { const p = F.panel(r * 2.4, 0.1, r * 2.4, 'gold', 0.03); p.position.y = y; g.add(p); }
  for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2; const rod = kit.cyl(0.03, 0.03, h - 0.1, F.m('lapis'), 6); rod.position.set(Math.sin(a) * r * 1.05, 0.1, Math.cos(a) * r * 1.05); g.add(rod); }
  const gm = kit.mat(0xdff8ff, { transparent: true, opacity: 0.32 });
  const top = coneC(kit, r, h * 0.42, gm, 14); top.rotation.x = Math.PI; top.position.y = h * 0.72; g.add(top);
  const bot = coneC(kit, r, h * 0.42, gm, 14); bot.position.y = h * 0.29; g.add(bot);
  const sT = kit.group(); sT.name = 'sandTop'; sT.position.y = h * 0.51; g.add(sT); const st = kit.cone(r * 0.85, h * 0.34, F.m('sand'), 12); st.rotation.x = Math.PI; st.position.y = h * 0.34; sT.add(st);
  const sB = kit.group(); sB.name = 'sandBot'; sB.position.y = 0.1; g.add(sB); const sb = kit.cone(r * 0.85, h * 0.34, F.m('sand'), 12); sB.add(sb);
  const stream = kit.cyl(0.025, 0.025, h * 0.42, F.m('sand'), 5); stream.name = 'stream'; stream.position.y = h * 0.1; g.add(stream);
  return g;
}
function setGlass(o, k) { // k = fraction of sand in the BOTTOM bulb
  const t = o.getObjectByName?.('sandTop'), b = o.getObjectByName?.('sandBot'), s = o.getObjectByName?.('stream');
  if (t) t.scale.setScalar(Math.max(0.02, 1 - k)); if (b) b.scale.setScalar(Math.max(0.02, k)); if (s) s.visible = k > 0.01 && k < 0.99;
}

// ============================================================ HOURGLASS LIFT
class HourglassLift extends Mech {
  constructor(part, ctx) { super(part, ctx); this.k = 0; this.dir = 0; this.holdT = 0; this.glass = this.object3D.getObjectByName('glass'); this.prev = false; }
  step(dt, ctx) {
    const trig = str(this.part, 'trigger', 'stand'); const T = Math.max(0.5, num(this.part, 'time', 4)); const ch = str(this.part, 'channel', '');
    let want = null;
    if (trig === 'channel') want = ch ? sig(ctx, ch) : false;
    else if (trig === 'cycle') { if (this.dir === 0 && this.holdT <= 0) this.dir = this.k < 0.5 ? 1 : -1; }
    else if (trig === 'stand') { const on = this.standing({ x: 0, z: 0, hx: 1.6, hz: 1.6, top: 0.5 }); if (on && this.k < 1 && this.dir === 0 && this.holdT <= 0) { this.dir = 1; this.sfx('switch', { pitch: 0.7 }); } }
    if (want !== null) this.dir = want ? (this.k < 1 ? 1 : 0) : (this.k > 0 ? -1 : 0);
    if (this.holdT > 0) { this.holdT -= dt; if (this.holdT <= 0 && trig !== 'channel') this.dir = this.k >= 1 ? -1 : 1; }
    if (this.dir) { this.k = Math.max(0, Math.min(1, this.k + (this.dir * dt) / T)); if ((this.dir > 0 && this.k >= 1) || (this.dir < 0 && this.k <= 0)) { this.dir = 0; this.holdT = trig === 'channel' ? 0 : trig === 'stand' && this.k <= 0 ? 0.6 : num(this.part, 'hold', 2); this.sfx('stomp', { pitch: 1.4, volume: 0.4 }); } if (Math.random() < dt * 8) this.burst('dust', this.world((Math.random() - 0.5) * 3, 0, (Math.random() - 0.5) * 3), { count: 1, color: 0xedcf8e }); }
    const rise = num(this.part, 'rise', 4) * (bool(this.part, 'down', false) ? -1 : 1);
    this.setPose(_v.set(this.home.x, this.home.y + rise * ease(this.k), this.home.z), this.yaw0);
    if (this.glass) setGlass(this.glass, this.k);
  }
}
export const hourglassLift = mech('dune_hourglass_lift', 'Hourglass Lift', 'FLOWING SAND: a sandstone platform driven by an hourglass. Stand on it (or pulse/cycle) and it rises as the sand drains, waits, then sinks back', [3.6, 1.8, 3.6],
  { tags: ['lift', 'elevator', 'moving platform', 'sand', 'hourglass', 'timer'], props: { rise: NUM('Rise (m)', 4, 0.5, 20, 0.5), time: NUM('Sand time (s)', 4, 0.5, 30, 0.5), hold: NUM('Wait at top (s)', 2, 0, 20, 0.5), trigger: SEL('Trigger', ['stand', 'cycle', 'channel'], 'stand'), channel: CH0, down: BOOL('Sinks instead of rising', false) } },
  (part, kit) => { const F = D(kit); const g = tombBlock(kit, 3.6, 0.5, 3.6, { band: false }); for (let i = 0; i < 4; i++) { const b = kit.box(3.62, 0.08, 0.1, F.m('lapis')); b.position.set(0, 0.2, i % 2 ? 1.75 : -1.75); b.rotation.y = i > 1 ? Math.PI / 2 : 0; g.add(b); }
    const gl = hourglassMesh(kit, 1.2, 0.3); gl.name = 'glass'; gl.position.set(1.35, 0.5, 1.35); g.add(gl); return g; },
  () => [box(3.6, 0.5, 3.6)], HourglassLift);

// ============================================================ SAND CHUTE (sandfall fills a basin: the floor rises / buries / reveals)
class SandChute extends Mech {
  constructor(part, ctx) { super(part, ctx); this.k = bool(part, 'startFull', false) ? 1 : 0; this.fillV = this.object3D.getObjectByName('fill'); if (this.fillV) this.fillV.visible = false; this.fall = this.object3D.getObjectByName('fall'); this.wasFull = null; this.floor = null; }
  step(dt, ctx) {
    if (!this.floor) this.floor = spawnPart(ctx, 'dune_sand_fill', this.pos, this.yaw, {}) || false;
    const ch = str(this.part, 'channel', ''); const T = Math.max(0.5, num(this.part, 'time', 5)); let pouring;
    if (ch) pouring = sig(ctx, ch) !== bool(this.part, 'invert', false);
    else { const per = num(this.part, 'period', 12); pouring = (this.t % per) < per / 2; }
    this.k = Math.max(0, Math.min(1, this.k + (pouring ? dt : -dt * num(this.part, 'drain', 1)) / T));
    const depth = num(this.part, 'depth', 3); const y = -depth + 0.25 + depth * ease(this.k);
    if (this.floor && this.floor.alive !== false) this.floor.setPose(this.world(0, y - 0.25, 0), this.yaw);
    if (this.fall) { this.fall.visible = pouring && this.k < 1; this.fall.scale.y = Math.max(0.05, (num(this.part, 'spout', 4) - y) / 4); this.fall.position.y = y; }
    if (pouring && this.k < 1 && Math.random() < dt * 10) this.burst('dust', this.world((Math.random() - 0.5), y + 0.2, (Math.random() - 0.5)), { count: 1, color: 0xedcf8e });
    const full = this.k >= 1; if (this.wasFull !== null && full !== this.wasFull) this.sfx('stomp', { pitch: 0.6, volume: 0.5 }); this.wasFull = full;
  }
  dispose() { try { if (this.floor && this.floor.alive !== false) this.ctx.despawn?.(this.floor); } catch (e) {} }
}
function fillMesh(kit) { const F = D(kit); const g = kit.group(); g.add(kit.box(4, 0.25, 4, F.m('sand'))); const mound = kit.blob(1.3, F.m('sand'), undefined, 1, 0.25, 1); mound.position.y = 0.25; g.add(mound); return g; }
class Fill extends Mech {}
export const sandFill = mech('dune_sand_fill', 'Sand Fill', 'Rising sand floor of a Sand Chute Basin (spawned by it)', [4, 0.25, 4], { hidden: true }, (part, kit) => fillMesh(kit), () => [box(4, 0.25, 4)], Fill);
export const sandChute = mech('dune_sand_chute', 'Sand Chute Basin', 'FLOWING SAND: a spout pours sand into a walled basin, raising its floor (or draining it to lower it). Channel or timer. Great for burying / revealing paths', [4, 1, 4],
  { tags: ['sand', 'lift', 'elevator', 'fill', 'hourglass', 'timer', 'moving platform'], props: { channel: CH0, invert: BOOL('Invert channel', false), time: NUM('Fill time (s)', 5, 0.5, 30, 0.5), drain: NUM('Drain speed x', 1, 0.2, 5, 0.1), period: NUM('Timer cycle when no channel (s)', 12, 2, 60, 1), depth: NUM('Basin depth (m)', 3, 1, 12, 0.5), spout: NUM('Spout height', 4, 1, 12, 0.5), startFull: BOOL('Starts full', false) } },
  (part, kit) => { const F = D(kit); const g = kit.group(); const depth = num(part, 'depth', 3);
    for (let i = 0; i < 4; i++) { const w = tombBlock(kit, i % 2 ? 0.4 : 4.4, depth + 0.6, i % 2 ? 4 : 0.4, { band: false }); w.position.set(i === 1 ? 2.2 : i === 3 ? -2.2 : 0, -depth, i === 0 ? 2.2 : i === 2 ? -2.2 : 0); g.add(w); }
    const fill = kit.group(); fill.name = 'fill'; fill.position.y = -depth + 0.25; g.add(fill); const top = kit.box(4, 0.25, 4, F.m('sand')); top.position.y = -0.25; fill.add(top); const mound = kit.blob(1.3, F.m('sand'), undefined, 1, 0.25, 1); fill.add(mound);
    const sp = num(part, 'spout', 4); const spout = kit.group(); spout.position.set(0, sp, -1.8); g.add(spout); const jh = jackalHead(kit, 0.9, 'stone'); jh.rotation.x = 0.5; spout.add(jh);
    const post = kit.cyl(0.18, 0.22, sp, F.m('stoneDark'), 8); post.position.set(0, 0, -2.35); g.add(post);
    const fall = kit.group(); fall.name = 'fall'; g.add(fall); const s = kit.cyl(0.22, 0.32, 4, kit.mat(0xedcf8e, { transparent: true, opacity: 0.85 }), 8); s.castShadow = false; s.position.z = -1.5; fall.add(s); fall.visible = false;
    return g; },
  (part) => { const depth = num(part, 'depth', 3); return [box(4.4, depth + 0.6, 0.4, [0, -depth, 2.2]), box(4.4, depth + 0.6, 0.4, [0, -depth, -2.2]), box(0.4, depth + 0.6, 4, [2.2, -depth, 0]), box(0.4, depth + 0.6, 4, [-2.2, -depth, 0]), box(4, 0.25, 4, [0, -depth - 0.25, 0])]; }, SandChute);

// ============================================================ ROTATING HOURGLASS CHAMBER (set-piece)
// Two sandstone pans ride a giant hourglass frame that flips end over end on a timer: the high pan swings down, the low one up.
class HourglassChamber extends Mech {
  constructor(part, ctx) { super(part, ctx); this.ang = 0; this.tgt = 0; this.wait = num(part, 'wait', 4); this.frame = this.object3D.getObjectByName('frame'); this.glass = this.object3D.getObjectByName('glass'); this.prev = false; this.sk = 0; this.pans = null; for (const n of ['preview1', 'preview2']) { const o = this.object3D.getObjectByName(n); if (o) o.visible = false; } }
  // the two pans are separate (hidden) platform entities so the World carries riders with their motion
  spawnPans(ctx) { this.pans = [0, 1].map(() => spawnPart(ctx, 'dune_hourglass_pan', this.pos, this.yaw, {})); }
  step(dt, ctx) {
    if (!this.pans) this.spawnPans(ctx);
    const R = num(this.part, 'radius', 4); const ch = str(this.part, 'channel', '');
    if (ch) { const on = sig(ctx, ch); if (on !== this.prev && Math.abs(this.ang - this.tgt) < 0.01) this.flip(); this.prev = on; }
    else if (Math.abs(this.ang - this.tgt) < 0.01 && (this.wait -= dt) <= 0) this.flip();
    const sp = Math.PI / Math.max(0.5, num(this.part, 'flipTime', 2.5));
    if (this.ang !== this.tgt) { this.ang += Math.sign(this.tgt - this.ang) * Math.min(Math.abs(this.tgt - this.ang), sp * dt); if (Math.abs(this.tgt - this.ang) < 1e-4) { this.ang = this.tgt; this.sfx('stomp', { pitch: 0.5 }); this.burst('dust', this.world(0, 0.2, 0), { count: 10, color: 0xedcf8e }); } }
    const c = R + 0.6, s = Math.sin(this.ang), co = Math.cos(this.ang);
    this.pans.forEach((pn, i) => { if (!pn || pn.alive === false) return; const k = i ? -1 : 1; pn.setPose(this.world(s * R * k, c - co * R * k - 0.5, 0), this.yaw); });
    if (this.frame) this.frame.rotation.z = this.ang;
    this.sk += ((((this.ang / Math.PI) % 2) + 2) % 2 < 1 ? -dt : dt) / Math.max(1, num(this.part, 'wait', 4)); this.sk = Math.max(0, Math.min(1, this.sk));
    if (this.glass) setGlass(this.glass, this.sk);
  }
  flip() { this.tgt += Math.PI; this.wait = num(this.part, 'wait', 4); this.sfx('whoosh', { pitch: 0.5 }); const p = this.player; if (p && p.pos.distanceTo(this.pos) < 14 && !this._told) { this._told = true; toast(this.ctx, 'The great hourglass turns!'); } }
  dispose() { for (const pn of this.pans || []) { try { if (pn && pn.alive !== false) this.ctx.despawn?.(pn); } catch (e) {} } }
}
function panMesh(kit) { const F = D(kit); const pn = kit.group(); pn.add(F.panel(3, 0.5, 3, 'stone', 0.08)); const b = glyphBand(kit, 2.8, 0.2); b.position.set(0, 0.15, 1.52); pn.add(b); const b2 = glyphBand(kit, 2.8, 0.2); b2.rotation.y = Math.PI; b2.position.set(0, 0.15, -1.52); pn.add(b2); return pn; }
class Pan extends Mech {}
export const hourglassPan = mech('dune_hourglass_pan', 'Hourglass Pan', 'Moving pan of the Rotating Hourglass Chamber (spawned by it)', [3, 0.5, 3], { hidden: true, tags: [] }, (part, kit) => panMesh(kit), () => [box(3, 0.5, 3)], Pan);
export const hourglassChamber = mech('dune_hourglass_chamber', 'Rotating Hourglass Chamber', 'SET-PIECE: a giant hourglass frame with a sandstone pan at each end. Every few seconds it flips end over end: the low pan sweeps up high and the high pan comes down', [3, 9, 3],
  { tier: 1, tags: ['hourglass', 'rotating', 'ferris', 'moving platform', 'sand', 'setpiece', 'timer'], props: { radius: NUM('Arm length (m)', 4, 2, 10, 0.5), wait: NUM('Wait between flips (s)', 4, 1, 30, 0.5), flipTime: NUM('Flip time (s)', 2.5, 0.5, 10, 0.5), channel: { ...CH0, label: 'Flip on channel change (overrides timer)' } } },
  (part, kit) => { const F = D(kit); const g = kit.group(); const R = num(part, 'radius', 4); const c = R + 0.6;
    for (const sz of [-2.0, 2.0]) { const p = kit.cyl(0.3, 0.4, c + 0.4, F.m('stone'), 10); p.position.set(0, 0, sz); g.add(p); const cap = sunDisc(kit, 0.4); cap.position.set(0, c, sz * 1.08); cap.rotation.y = sz > 0 ? 0 : Math.PI; g.add(cap); }
    g.add(F.panel(2.2, 0.3, 3.4, 'stoneDark', 0.06));
    const frame = kit.group(); frame.name = 'frame'; frame.position.y = c; g.add(frame); g.userData.refs={frame};
    for (const sx of [-1, 1]) { const arm = kit.box(0.25, R * 2 - 1.0, 0.25, F.m('gold')); arm.position.set(0, -R + 0.5, sx * 0.9); frame.add(arm); }
    const gl = hourglassMesh(kit, 2.4, 0.8); gl.name = 'glass'; gl.position.y = -1.2; frame.add(gl);
    const axle = cylC(kit, 0.18, 0.18, 4.2, F.m('lapis'), 10); axle.rotation.x = Math.PI / 2; frame.add(axle);
    // editor preview of the pans (the live ones are separate entities)
    { const p1 = panMesh(kit); p1.position.y = c - R - 0.5; p1.name = 'preview1'; g.add(p1); const p2 = panMesh(kit); p2.position.y = c + R - 0.5; p2.name = 'preview2'; g.add(p2); }
    return g; },
  part => {
    // Only the uprights and axle remain fixed while the pans carry riders.
    const c=num(part,'radius',4)+.6;
    return [box(2.2,.3,3.4),cyl(.35,c+.4,[0,0,-2]),cyl(.35,c+.4,[0,0,2]),box(.36,.36,4.2,[0,c-.18,0])];
  }, HourglassChamber);

// ============================================================ SINKING PILLAR (sinks into the sand while you stand on it)
class SinkPillar extends Mech {
  constructor(part, ctx) { super(part, ctx); this.d = 0; }
  step(dt) {
    const h = num(this.part, 'height', 3); const on = this.standing({ x: 0, z: 0, hx: 0.9, hz: 0.9, top: h - this.d });
    this.d = Math.max(0, Math.min(h - 0.1, this.d + (on ? num(this.part, 'sink', 0.8) : -num(this.part, 'rise', 1.5)) * dt));
    this.setPose(_v.set(this.home.x, this.home.y - this.d, this.home.z), this.yaw0);
    if (on && Math.random() < dt * 6) this.burst('dust', this.world((Math.random() - 0.5) * 2, this.d, (Math.random() - 0.5) * 2), { count: 1, color: 0xedcf8e });
  }
}
export const sinkPillar = mech('dune_sinking_pillar', 'Sinking Pillar', 'FLOWING SAND: a carved pillar that slowly sinks into the dunes while you stand on it, and rises back when you leave', [1.8, 3, 1.8],
  { tags: ['sinking', 'platform', 'sand', 'pillar', 'moving platform', 'timer'], props: { height: NUM('Height', 3, 1, 10, 0.5), sink: NUM('Sink speed', 0.8, 0.1, 5, 0.1), rise: NUM('Rise speed', 1.5, 0.1, 5, 0.1) } },
  (part, kit) => { const F = D(kit); const h = num(part, 'height', 3); const g = tombBlock(kit, 1.8, h, 1.8); const gl = glyph(kit, GLYPHS[(Math.abs(part?.pos?.[0] | 0)) % 8], 0.6, 'gold'); gl.position.set(0, h * 0.2, 0.92); g.add(gl); return g; },
  (part) => [box(1.8, num(part, 'height', 3), 1.8)], SinkPillar);

// ============================================================ QUICKSAND
class Quicksand extends Mech {
  constructor(part, ctx) { super(part, ctx); this.sink = 0; this.deepT = 0; this.swirl = this.object3D.getObjectByName('swirl'); }
  step(dt, ctx) {
    if (this.swirl) this.swirl.rotation.y += dt * 0.6;
    const p = this.player; let inside = false;
    if (p) { const l = this.playerLocal(); inside = Math.abs(l.x) < 2 && Math.abs(l.z) < 2 && l.y < 0.4 && l.y > -2; }
    const max = num(this.part, 'depth', 1.2);
    if (inside && p.grounded) { this.sink = Math.min(max, this.sink + dt * num(this.part, 'speed', 0.6)); const k = Math.max(0.15, 1 - this.sink / max); p.vel.x *= Math.pow(k, dt * 6); p.vel.z *= Math.pow(k, dt * 6); if (Math.random() < dt * 8) this.burst('dust', p.pos.clone(), { count: 1, color: 0xedcf8e }); }
    else this.sink = Math.max(0, this.sink - dt * 2.5);
    if (inside && this.sink >= max - 0.01) { this.deepT += dt; if (this.deepT > num(this.part, 'grace', 1.5)) { this.deepT = 0; this.sink = 0; hurtPlayer(ctx, this.pos); p.launch?.(_v.set(0, 14, 0), { lockMs: 200 }); toast(ctx, 'Pfah! Spat out by the quicksand. Keep jumping!'); } } else this.deepT = 0;
    moveCol(this, 0, 0, -2.3 - this.sink, 0); refresh(this);
  }
}
export const quicksand = mech('dune_quicksand', 'Quicksand', 'FLOWING SAND: swirling sand that drags you down and slows you while you stand in it. Keep hopping or get spat out (ouch)', [4, 0.3, 4],
  { scaleMode: 'xz', tags: ['sand', 'hazard', 'slow', 'sink', 'trap'], props: { speed: NUM('Sink speed', 0.6, 0.1, 3, 0.1), depth: NUM('Max depth', 1.2, 0.3, 1.8, 0.1), grace: NUM('Seconds fully sunk before ouch', 1.5, 0.2, 10, 0.1) } },
  (part, kit) => { const F = D(kit); const g = kit.group(); const base = kit.box(4, 0.06, 4, F.m('sandDark')); base.position.y = -0.06; g.add(base); const sw = kit.group(); sw.name = 'swirl'; g.add(sw);
    for (let i = 0; i < 4; i++) { const t = torusC(kit, 0.4 + i * 0.42, 0.06, F.m(i % 2 ? 'sand' : 'clay'), undefined, 20, Math.PI * 1.4); t.rotation.set(Math.PI / 2, 0, i * 1.7); t.position.y = 0.01; sw.add(t); }
    const eye = kit.cyl(0.3, 0.3, 0.03, F.m('obsidian'), 12); sw.add(kit.trim(eye,2)); return g; },
  () => [box(4, 2, 4, [0, -2.3, 0])], Quicksand);

// ============================================================ SAND RIVER (conveyor of flowing sand)
class SandRiver extends Mech {
  constructor(part, ctx) { super(part, ctx); this.stripes = this.object3D.getObjectByName('stripes'); }
  step(dt, ctx) {
    const sp = num(this.part, 'speed', 4) * (bool(this.part, 'reverse', false) ? -1 : 1); const ch = str(this.part, 'channel', ''); const on = !ch || sig(ctx, ch); const v = on ? sp : 0;
    if (this.stripes) { this.stripes.children.forEach((s) => { s.position.z = ((s.userData.z0 + this.t * v) % 6 + 6) % 6 - 3; }); }
    if (!v) return; const f = _w.set(Math.sin(this.yaw) * v, 0, Math.cos(this.yaw) * v);
    if (this.standing({ x: 0, z: 0, hx: 1.5, hz: 3, top: 0.3 })) this.player?.addExternalVelocity?.(f);
    for (const e of ctx.world?.entitiesInRadius?.(this.world(0, 0.5, 0), 3.5, (e) => (e.isProp || e.isEnemy) && e.body && !e.carriedBy && !e.dead) || []) { const l = toLocal(this, e.pos, _v); if (Math.abs(l.x) < 1.5 && Math.abs(l.z) < 3 && l.y > 0 && l.y < 0.8) { e.body.vel.x += (f.x - e.body.vel.x) * Math.min(1, dt * 4); e.body.vel.z += (f.z - e.body.vel.z) * Math.min(1, dt * 4); } }
  }
}
export const sandRiver = mech('dune_sand_river', 'Sand River', 'FLOWING SAND: a channel of streaming sand that carries you, props and foes along (conveyor). Optional channel to switch it', [3, 0.3, 6],
  { scaleMode: 'xz', tags: ['conveyor', 'sand', 'flow', 'river', 'push'], props: { speed: NUM('Speed', 4, 0.5, 12, 0.5), reverse: BOOL('Reverse', false), channel: { ...CH0, label: 'Flows while channel on (empty = always)' } } },
  (part, kit) => { const F = D(kit); const g = kit.group(); g.add(kit.box(3, 0.3, 6, F.m('sandDark'))); for (const sx of [-1, 1]) { const l = F.panel(0.25, 0.45, 6, 'stoneDark', 0.04); l.position.x = sx * 1.55; g.add(l); }
    const st = kit.group(); st.name = 'stripes'; g.add(st); for (let i = 0; i < 6; i++) { const s = kit.box(2.6, 0.03, 0.35, F.m(i % 2 ? 'sand' : 'light')); s.userData.z0 = i; s.position.set(0, 0.325, i - 3); s.castShadow = false; st.add(s); }
    const ar = coneC(kit, 0.25, 0.5, F.m('turq'), 3); ar.rotation.x = Math.PI / 2; ar.position.set(0, 0.36, 2.6); g.add(ar); return g; },
  () => [box(3, 0.3, 6), box(0.25, 0.45, 6, [-1.55, 0, 0]), box(0.25, 0.45, 6, [1.55, 0, 0])], SandRiver);

// ============================================================ SAND GEYSER
class SandGeyser extends Mech {
  constructor(part, ctx) { super(part, ctx); this.col = this.object3D.getObjectByName('col'); this.st = 'idle'; this.tt = num(part, 'offset', 0); }
  step(dt, ctx) {
    const per = num(this.part, 'period', 4); const ch = str(this.part, 'channel', ''); this.tt += dt;
    if (this.st === 'idle') { if ((ch ? sig(ctx, ch) : this.tt > per)) { this.st = 'rumble'; this.tt = 0; this.sfx('rumble', { volume: 0.4 }); } }
    else if (this.st === 'rumble') { if (Math.random() < dt * 20) this.burst('dust', this.world((Math.random() - 0.5), 0.2, (Math.random() - 0.5)), { count: 1, color: 0xedcf8e }); if (this.tt > 0.8) { this.st = 'blow'; this.tt = 0; this.sfx('whoosh', { pitch: 0.6 }); } }
    else if (this.st === 'blow') {
      const H = num(this.part, 'height', 7); const p = this.player;
      if (p) { const dx = p.pos.x - this.pos.x, dz = p.pos.z - this.pos.z; if (dx * dx + dz * dz < 1.1 && p.pos.y > this.pos.y - 0.3 && p.pos.y < this.pos.y + H) p.launch?.(_v.set(0, Math.sqrt(2 * 30 * H) * 0.9, 0), { lockMs: 150 }); }
      for (const e of ctx.world?.entitiesInRadius?.(this.pos, 1.3, (e) => (e.isProp || e.isEnemy) && e.body && !e.carriedBy && !e.isBoss) || []) { e.body.vel.y = Math.max(e.body.vel.y, 14); e.body.grounded = false; }
      if (Math.random() < dt * 25) this.burst('dust', this.world(0, Math.random() * H, 0), { count: 2, color: 0xedcf8e, speed: 4 });
      if (this.tt > num(this.part, 'duration', 1.2)) { this.st = 'idle'; this.tt = 0; }
    }
    if (this.col) { const tgt = this.st === 'blow' ? 1 : this.st === 'rumble' ? 0.08 : 0; this.col.scale.y += (tgt - this.col.scale.y) * Math.min(1, dt * 10); this.col.visible = this.col.scale.y > 0.02; this.col.rotation.y += dt * 5; }
  }
}
export const sandGeyser = mech('dune_sand_geyser', 'Sand Geyser', 'A vent that rumbles, then blasts a column of sand that launches you, props and foes skyward', [1.6, 0.4, 1.6],
  { tags: ['launcher', 'geyser', 'sand', 'updraft', 'spring'], props: { period: NUM('Interval (s)', 4, 0.5, 30, 0.5), duration: NUM('Blast (s)', 1.2, 0.2, 10, 0.1), height: NUM('Height', 7, 2, 25, 0.5), offset: NUM('Offset (s)', 0, 0, 30, 0.5), channel: CH0 } },
  (part, kit) => { const F = D(kit); const g = kit.group(); for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2; const r = kit.blob(0.32, F.m(i % 2 ? 'stone' : 'stoneDark'), undefined, 1, 0.7, 1); r.position.set(Math.sin(a) * 0.65, 0, Math.cos(a) * 0.65); g.add(r); }
    const hole = kit.cyl(0.45, 0.45, 0.05, F.m('obsidian'), 12); g.add(hole); const col = kit.group(); col.name = 'col'; col.scale.y = 0; col.visible = false; g.add(col);
    const H = num(part, 'height', 7); const c = kit.cyl(0.55, 0.4, H, kit.mat(0xedcf8e, { transparent: true, opacity: 0.7 }), 10); c.castShadow = false; col.add(c); const c2 = kit.cyl(0.25, 0.2, H, kit.mat(0xf4e7c8, { transparent: true, opacity: 0.8 }), 8); c2.castShadow = false; col.add(c2); return g; },
  () => [box(1.6, 0.15, 1.6)], SandGeyser);

// ============================================================ TOMB DOOR (sliding slab, channel)
class TombDoor extends Mech {
  constructor(part, ctx) { super(part, ctx); this.k = 0; this.slab = this.object3D.getObjectByName('slab'); this.was = false; }
  step(dt, ctx) {
    const open = sig(ctx, chan(this.part)) !== bool(this.part, 'invert', false); const T = num(this.part, 'time', 1.5);
    this.k = Math.max(0, Math.min(1, this.k + (open ? dt : -dt) / T));
    if (open !== this.was) { this.was = open; this.sfx('rumble', { volume: 0.6 }); }
    if (this.k > 0 && this.k < 1 && Math.random() < dt * 10) this.burst('dust', this.world((Math.random() - 0.5) * 3, 0.1, 0.5), { count: 1, color: 0xedcf8e });
    const y = (bool(this.part, 'sinks', false) ? -3.9 : 3.9) * ease(this.k); if (this.slab) this.slab.position.y = y;
    moveCol(this, 0, 0, y, 0); refresh(this); this.setColEnabled(0, this.k < 0.95);
  }
}
export const tombDoor = mech('dune_tomb_door', 'Tomb Door', 'Massive carved slab in a lintel frame: slides up (or sinks) while its channel is on', [4, 4.8, 1],
  { tags: ['door', 'gate', 'channel', 'tomb'], props: { channel: CH, invert: BOOL('Invert', false), sinks: BOOL('Sinks into the floor', false), time: NUM('Open time (s)', 1.5, 0.2, 10, 0.1) } },
  (part, kit) => { const F = D(kit); const g = kit.group(); for (const sx of [-1, 1]) { const j = tombBlock(kit, 0.6, 4.2, 1, { band: false }); j.position.x = sx * 2.1; g.add(j); } const lin = tombBlock(kit, 4.8, 0.6, 1.1); lin.position.y = 4.2; g.add(lin);
    const s = kit.group(); s.name = 'slab'; g.add(s); s.add(F.panel(3.6, 4.0, 0.6, 'stoneDark', 0.06)); const gl = glyph(kit, 'eye', 1.4, 'gold'); gl.position.set(0, 1.6, 0.32); s.add(gl);
    const cc = chanColor(chan(part)); const lampM = kit.mat(cc, { emissive: cc }); for (const sx of [-1, 1]) { const l = ball(kit, 0.12, lampM); l.position.set(sx * 2.1, 4.5, 0.56); g.add(l); } const b = glyphBand(kit, 3.4, 0.3); b.position.set(0, 0.5, 0.32); s.add(b); return g; },
  () => [box(3.6, 4.0, 0.6), box(0.6, 4.2, 1, [-2.1, 0, 0]), box(0.6, 4.2, 1, [2.1, 0, 0]), box(4.8, 0.6, 1.1, [0, 4.2, 0])], TombDoor);

// ============================================================ SCARAB LOCK (needs N scarab keys)
export const keyCount = (ctx) => ctx._duneKeys || 0;
export const addKey = (ctx, n = 1) => { ctx._duneKeys = Math.max(0, (ctx._duneKeys || 0) + n); };
class ScarabLock extends Mech {
  constructor(part, ctx) { super(part, ctx); this.open = false; this.k = 0; this.slots = []; for (let i = 0; i < 5; i++) this.slots.push(this.object3D.getObjectByName('slot' + i)); this.filled = 0; this.cd = 0; if (ctx.time < 0.1) ctx._duneKeys = 0; }
  step(dt, ctx) {
    const need = Math.round(num(this.part, 'need', 3)); if (this.cd > 0) this.cd -= dt;
    if (!this.open && this.player && this.player.pos.distanceTo(this.world(0, 0, 0.8)) < 2.4 && this.cd <= 0) {
      if (keyCount(ctx) > 0 && this.filled < need) { addKey(ctx, -1); this.filled++; this.cd = 0.35; this.sfx('unlock', { pitch: 0.8 + this.filled * 0.1 }); }
      else if (this.filled < need) { this.cd = 3; toast(ctx, `This lock needs ${need - this.filled} more Scarab Key${need - this.filled > 1 ? 's' : ''}`); }
      if (this.filled >= need) { this.open = true; setSig(ctx, str(this.part, 'channel', ''), true); this.sfx('rumble'); toast(ctx, 'The scarab seal opens!'); }
    }
    this.slots.forEach((s, i) => { if (s) s.visible = i < this.filled; });
    this.k = Math.min(1, this.k + (this.open ? dt / 1.5 : 0)); const y = 4 * ease(this.k); const sl = this.object3D.getObjectByName('slab'); if (sl) sl.position.y = y;
    moveCol(this, 0, 0, y, 0); refresh(this); this.setColEnabled(0, this.k < 0.95);
  }
}
export const scarabLock = mech('dune_scarab_lock', 'Scarab Seal Door', 'A sealed door with scarab-shaped slots: walk up carrying Scarab Keys to fill them. Opens when all slots glow (and switches its channel on)', [4, 4.8, 1],
  { tags: ['door', 'lock', 'key', 'gate'], props: { need: NUM('Keys needed', 3, 1, 5), channel: CH0 } },
  (part, kit) => { const F = D(kit); const g = kit.group(); for (const sx of [-1, 1]) { const j = tombBlock(kit, 0.6, 4.2, 1, { band: false }); j.position.x = sx * 2.1; g.add(j); } const lin = tombBlock(kit, 4.8, 0.6, 1.1); lin.position.y = 4.2; g.add(lin);
    const s = kit.group(); s.name = 'slab'; g.add(s); s.add(F.panel(3.6, 4.0, 0.6, 'lapisDark', 0.06)); const need = Math.round(num(part, 'need', 3));
    for (let i = 0; i < need; i++) { const x = (i - (need - 1) / 2) * 0.7; const hole = ball(kit, 0.22, F.m('obsidian')); hole.scale.set(1, 1.3, 0.2); hole.position.set(x, 1.8, 0.3); s.add(hole); const k = scarabBody(kit, 0.2, 'gold'); k.rotation.x = -Math.PI / 2; k.position.set(x, 1.85, 0.32); k.name = 'slot' + i; k.visible = false; s.add(k); }
    const sd = sunDisc(kit, 0.5); sd.position.set(0, 3.0, 0.32); s.add(sd); return g; },
  () => [box(3.6, 4.0, 0.6), box(0.6, 4.2, 1, [-2.1, 0, 0]), box(0.6, 4.2, 1, [2.1, 0, 0]), box(4.8, 0.6, 1.1, [0, 4.2, 0])], ScarabLock);

// ============================================================ PRESSURE GLYPH (plate)
class PressureGlyph extends Mech {
  constructor(part, ctx) { super(part, ctx); this.on = false; this.plate = this.object3D.getObjectByName('plate'); this.holdT = 0; this.latched = false; }
  step(dt, ctx) {
    let pressed = this.standing({ x: 0, z: 0, hx: 1, hz: 1, top: 0.2 });
    if (!pressed && bool(this.part, 'heavy', true)) pressed = (ctx.world?.entitiesInRadius?.(this.world(0, 0.3, 0), 1.1, (e) => (e.isProp || e.isEnemy) && !e.carriedBy && !e.dead && Math.abs(e.pos.y - this.pos.y) < 0.8) || []).length > 0;
    if (pressed) this.holdT = num(this.part, 'hold', 0); else if (this.holdT > 0) this.holdT -= dt;
    let on = pressed || this.holdT > 0 || this.latched; if (on && bool(this.part, 'latch', false)) this.latched = true;
    if (on !== this.on) { this.on = on; setSig(ctx, chan(this.part), on); this.sfx('switch', { pitch: on ? 1 : 0.7 }); }
    if (this.plate) this.plate.position.y += ((on ? 0.04 : 0.14) - this.plate.position.y) * Math.min(1, dt * 12);
  }
}
export const pressureGlyph = mech('dune_pressure_glyph', 'Pressure Glyph', 'Carved floor plate: channel on while you, a prop or a foe stands on it. Pick its glyph (Sphinx riddles!)', [2.2, 0.2, 2.2],
  { tags: ['switch', 'plate', 'button', 'floor', 'signal', 'glyph'], props: { channel: CH, glyph: SEL('Glyph', GLYPHS, 'sun'), hold: NUM('Stay on (s)', 0, 0, 30, 0.5), latch: BOOL('Stay on forever', false), heavy: BOOL('Props / foes press it', true) } },
  (part, kit) => { const F = D(kit); const g = kit.group(); g.add(F.panel(2.2, 0.08, 2.2, 'stoneDark', 0.03)); const pl = kit.group(); pl.name = 'plate'; pl.position.y = 0.14; g.add(pl);
    const t = F.panel(1.8, 0.1, 1.8, 'stone', 0.04); t.position.y = -0.1; pl.add(t); const gl = glyph(kit, str(part, 'glyph', 'sun', GLYPHS), 1.3, 'lapis'); gl.rotation.x = -Math.PI / 2; gl.position.set(0, 0.01, 0.6); pl.add(gl);
    const cc = chanColor(chan(part)); const e = kit.box(1.9, 0.03, 0.08, kit.mat(cc, { emissive: cc })); e.position.set(0, 0.06, 0.95); g.add(e); return g; },
  () => [box(2.2, 0.15, 2.2)], PressureGlyph);

// ============================================================ SPIKE FLOOR
class SpikeFloor extends Mech {
  constructor(part, ctx) { super(part, ctx); this.sp = this.object3D.getObjectByName('spikes'); this.k = 0; }
  up(ctx) { const ch = str(this.part, 'channel', ''); if (ch) return sig(ctx, ch) !== bool(this.part, 'invert', false); const per = num(this.part, 'period', 3); return ((this.t + num(this.part, 'offset', 0)) % per) > per * 0.5; }
  step(dt, ctx) {
    const up = this.up(ctx); const pk = this.k; this.k += ((up ? 1 : 0) - this.k) * Math.min(1, dt * (up ? 18 : 6)); if (pk < 0.5 && this.k >= 0.5) this.sfx('clang', { pitch: 1.5, volume: 0.4 });
    if (this.sp) { this.sp.position.y = -0.55 + this.k * 0.6; }
    if (this.k > 0.6) { const l = this.playerLocal(); if (l && Math.abs(l.x) < 1.1 && Math.abs(l.z) < 1.1 && l.y > -0.1 && l.y < 0.8) hurtPlayer(ctx, this.pos); }
    else if (this.k < 0.3 && Math.random() < dt * 0.6 && up) this.burst('dust', this.world(0, 0.2, 0), { count: 2, color: 0xedcf8e });
  }
}
export const spikeFloor = mech('dune_spike_floor', 'Obsidian Spike Floor', 'Tile riddled with holes: obsidian spikes jab up on a rhythm (or by channel)', [2, 0.2, 2],
  { scaleMode: 'xz', tags: ['spikes', 'trap', 'hazard', 'timer'], props: { period: NUM('Cycle (s)', 3, 0.5, 20, 0.5), offset: NUM('Offset (s)', 0, 0, 20, 0.25), channel: CH0, invert: BOOL('Invert', false) } },
  (part, kit) => { const F = D(kit); const g = kit.group(); g.add(F.panel(2, 0.2, 2, 'stone', 0.03)); const sp = kit.group(); sp.name = 'spikes'; sp.position.y = -0.55; g.add(sp);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { const s = kit.cone(0.1, 0.5, F.m('obsidian'), 5); s.position.set(-0.72 + i * 0.48, 0.2, -0.72 + j * 0.48); sp.add(s); const h = kit.cyl(0.11, 0.11, 0.01, F.m('dark'), 6); h.position.set(-0.72 + i * 0.48, 0.2, -0.72 + j * 0.48); g.add(kit.trim(h,2)); } return g; },
  () => [box(2, 0.2, 2)], SpikeFloor);

// ============================================================ GLYPH DART WALL
class DartWall extends Mech {
  constructor(part, ctx) { super(part, ctx); this.tt = num(part, 'offset', 0.5); this.prev = false; }
  step(dt, ctx) {
    const ch = str(this.part, 'channel', '');
    if (ch) { const on = sig(ctx, ch); if (on && !this.prev) this.fire(ctx); this.prev = on; }
    else if ((this.tt -= dt) <= 0) { this.tt = num(this.part, 'interval', 2); const p = this.player; if (p && p.pos.distanceTo(this.pos) < 30) this.fire(ctx); }
  }
  fire(ctx) { const d = _v.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)); for (const x of [-0.9, 0, 0.9]) ctx.combat?.fire?.('dune_glyph_dart', { from: this.world(x, 1.1, 0.5), dir: d, owner: this }); this.sfx('bow', { pitch: 1.3 }); this.burst('dust', this.world(0, 1.1, 0.5), { count: 4, color: 0xedcf8e }); }
}
export const dartWall = mech('dune_dart_wall', 'Glyph Dart Wall', 'Carved wall with three mouths that spit darts on a timer (or a channel pulse)', [3, 2.4, 0.8],
  { tags: ['trap', 'shooter', 'dart', 'turret', 'wall'], props: { interval: NUM('Interval (s)', 2, 0.4, 15, 0.1), offset: NUM('First delay', 0.5, 0, 10, 0.1), channel: CH0 } },
  (part, kit) => { const F = D(kit); const g = tombBlock(kit, 3, 2.4, 0.8); for (const x of [-0.9, 0, 0.9]) { const m = jackalHead(kit, 0.6, 'stone', 'lapis'); m.position.set(x, 1.0, 0.25); g.add(m); const h = kit.cyl(0.08, 0.08, 0.1, F.m('obsidian'), 8); h.rotation.x = Math.PI / 2; h.position.set(x, 1.1, 0.68); g.add(h); } return g; },
  () => [box(3, 2.4, 0.8)], DartWall);

// ============================================================ CRUMBLING SANDSTONE
class CrumbleSlab extends Mech {
  constructor(part, ctx) { super(part, ctx); this.st = 'idle'; this.tt = 0; this.vis = this.object3D.getObjectByName('vis'); }
  step(dt) {
    this.tt += dt;
    if (this.st === 'idle') { if (this.standing({ x: 0, z: 0, hx: 1.1, hz: 1.1, top: 0.6 })) { this.st = 'shake'; this.tt = 0; this.sfx('rumble', { pitch: 1.6, volume: 0.4 }); } }
    else if (this.st === 'shake') { if (this.vis) this.vis.position.x = Math.sin(this.tt * 50) * 0.04; if (Math.random() < dt * 20) this.burst('dust', this.world((Math.random() - 0.5) * 2, 0, (Math.random() - 0.5) * 2), { count: 1, color: 0xedcf8e }); if (this.tt > num(this.part, 'delay', 0.7)) { this.st = 'gone'; this.tt = 0; this.setColEnabled(0, false); this.sfx('break'); this.burst('dust', this.world(0, 0.3, 0), { count: 16, color: 0xd9a868 }); } }
    else if (this.st === 'gone') { if (this.vis) { this.vis.position.y -= dt * 8; this.vis.visible = this.tt < 0.6; } if (this.tt > num(this.part, 'respawn', 3)) { this.st = 'idle'; this.setColEnabled(0, true); if (this.vis) { this.vis.position.set(0, 0, 0); this.vis.visible = true; } } }
  }
}
export const crumbleSlab = mech('dune_crumble_slab', 'Crumbling Sandstone', 'Cracked sandstone slab: shakes when stepped on, then crumbles away (re-forms after a while)', [2.2, 0.6, 2.2],
  { tags: ['crumble', 'falling', 'platform', 'trap', 'sand'], props: { delay: NUM('Shake time', 0.7, 0.1, 5, 0.1), respawn: NUM('Re-forms after (s)', 3, 0.5, 30, 0.5) } },
  (part, kit) => { const F = D(kit); const g = kit.group(); const v = kit.group(); v.name = 'vis'; g.add(v); v.add(F.panel(2.2, 0.6, 2.2, 'stone', 0.05));
    for (let i = 0; i < 4; i++) { const c = kit.box(0.9 - i * 0.12, 0.02, 0.05, F.m('stoneDark')); c.position.set(-0.4 + i * 0.25, 0.61, -0.3 + i * 0.2); c.rotation.y = i * 0.9; v.add(c); } return g; },
  () => [box(2.2, 0.6, 2.2)], CrumbleSlab);

// ============================================================ SARCOPHAGUS
class Sarcophagus extends Mech {
  constructor(part, ctx) { super(part, ctx); this.open = false; this.k = 0; this.lid = this.object3D.getObjectByName('lid'); }
  pop(ctx) {
    if (this.open) return; this.open = true; this.sfx('rumble'); this.burst('dust', this.world(0, 1, 0), { count: 16, color: 0xedcf8e });
    const what = str(this.part, 'contains', 'dune_sun_coin');
    if (what && what !== 'nothing') { const n = what === 'dune_sun_coin' ? 5 : 1; for (let i = 0; i < n; i++) spawnPart(ctx, what, this.world((i - (n - 1) / 2) * 0.5, 1.2, 0.2), this.yaw, { pop: true, popHeight: 1.6 }); }
  }
  step(dt, ctx) {
    const ch = str(this.part, 'channel', ''); if (!this.open && ((ch && sig(ctx, ch)) || struckBy(this, ctx, 1.6, 0.8))) this.pop(ctx);
    if (this.open && this.k < 1) { this.k = Math.min(1, this.k + dt * 1.5); if (this.lid) { this.lid.position.x = ease(this.k) * 1.3; this.lid.rotation.z = -ease(this.k) * 0.5; this.lid.position.y = 1.0 - ease(this.k) * 0.6; } }
  }
  onHit() { this.pop(this.ctx); return true; }
}
export const sarcophagus = mech('dune_sarcophagus', 'Sarcophagus', 'Painted coffin of a forgotten noble: hit it (or power its channel) to slide the lid open. Holds treasure... or a wrapped surprise', [1.4, 1.4, 2.8],
  { tags: ['coffin', 'chest', 'treasure', 'loot', 'tomb'], props: { contains: SEL('Contains', ['dune_sun_coin', 'dune_lapis_gem', 'dune_scarab_key', 'dune_life_loop', 'dune_sun_shard', 'dune_bandage_dancer', 'dune_canopic_hopper', 'dune_token', 'nothing'], 'dune_sun_coin'), channel: CH0 } },
  (part, kit) => { const F = D(kit); const g = kit.group(); g.add(F.panel(1.3, 1.0, 2.7, 'gold', 0.12)); const b = kit.box(1.32, 0.18, 2.72, F.m('lapis')); b.position.y = 0.4; g.add(b);
    const lid = kit.group(); lid.name = 'lid'; lid.position.y = 1.0; g.add(lid); const l = F.panel(1.36, 0.35, 2.8, 'gold', 0.15); lid.add(l); const face = kit.blob(0.32, F.m('gold'), undefined, 1, 0.5, 1.1); face.position.set(0, 0.3, 0.9); lid.add(face);
    for (const sx of [-1, 1]) { const st = kit.box(0.14, 0.05, 1.5, F.m('lapis')); st.position.set(sx * 0.3, 0.36, 0.05); lid.add(st); } const hd = kit.box(0.9, 0.05, 0.35, F.m('lapis')); hd.position.set(0, 0.36, 0.95); lid.add(hd);
    const arms = kit.box(0.9, 0.06, 0.18, F.m('turq')); arms.position.set(0, 0.37, 0.2); lid.add(arms); return g; },
  () => [box(1.3, 1.35, 2.7)], Sarcophagus);

// ============================================================ HOURGLASS TIMER SWITCH (E/hit: channel on for N s)
class TimerSwitch extends Mech {
  constructor(part, ctx) { super(part, ctx); this.left = 0; this.glass = this.object3D.getObjectByName('glass'); this.talkRange = 2; this.bubbleY = 2.4; this.cd = 0; }
  interact() { this.flip(); }
  flip() { if (this.cd > 0) return; this.cd = 0.5; const T = num(this.part, 'time', 8); const toggle = T <= 0; const ch = chan(this.part);
    if (toggle) { setSig(this.ctx, ch, !sig(this.ctx, ch)); } else { this.left = T; setSig(this.ctx, ch, true); } this.sfx('switch'); this.burst('sparkle', this.world(0, 1.6, 0), { count: 8, color: 0xedcf8e }); }
  step(dt, ctx) {
    if (this.cd > 0) this.cd -= dt; linkInteract(this, ctx, dt, '⌛ Turn'); if (this.cd <= 0 && struckBy(this, ctx, 1.2, 1.0)) this.flip();
    const T = num(this.part, 'time', 8);
    if (this.left > 0) { this.left -= dt; if (Math.floor(this.left) !== Math.floor(this.left + dt) && this.left < 3) this.sfx('ui', { pitch: 2 }); if (this.left <= 0) { setSig(ctx, chan(this.part), false); this.sfx('switch', { pitch: 0.6 }); } }
    if (this.glass) { setGlass(this.glass, T > 0 ? 1 - Math.max(0, this.left) / T : sig(ctx, chan(this.part)) ? 1 : 0); this.glass.rotation.z += ((this.left > 0 ? Math.PI : 0) - this.glass.rotation.z) * Math.min(1, dt * 8); }
  }
  dispose() { unlinkInteract(this); }
}
export const timerSwitch = mech('dune_hourglass_switch', 'Hourglass Timer Switch', 'Turn the hourglass (E or hit): its channel stays ON until the sand runs out. Time 0 = plain toggle', [1.2, 2.2, 1.2],
  { tags: ['switch', 'lever', 'timer', 'hourglass', 'signal'], props: { channel: CH, time: NUM('Time (s, 0 = toggle)', 8, 0, 60, 0.5) } },
  (part, kit) => { const F = D(kit); const g = kit.group(); g.add(F.panel(1.1, 0.8, 1.1, 'stone', 0.06)); const cc = chanColor(chan(part)); const r = kit.box(1.12, 0.1, 1.12, kit.mat(cc, { emissive: cc })); r.position.y = 0.6; g.add(r);
    const piv = kit.group(); piv.position.y = 1.45; g.add(piv); const gl = hourglassMesh(kit, 1.2, 0.3); gl.position.y = -0.6; const w = kit.group(gl); w.name = 'glass'; piv.add(w);
    for (const sx of [-1, 1]) { const a = kit.box(0.08, 0.9, 0.08, F.m('gold')); a.position.set(sx * 0.45, 0.8, 0); g.add(a); } return g; },
  () => [box(1.1, 0.8, 1.1), cyl(0.4, 1.4, [0, 0.8, 0])], TimerSwitch);

// ============================================================ SUN-ORB PEDESTAL (place a carried Sun Orb -> channel on)
class OrbPedestal extends Mech {
  constructor(part, ctx) { super(part, ctx); this.has = false; this.orb = this.object3D.getObjectByName('orb'); this.cd = 0; }
  step(dt, ctx) {
    if (this.cd > 0) this.cd -= dt;
    if (!this.has && this.cd <= 0) {
      const top = this.world(0, 1.3, 0);
      for (const e of ctx.world?.entitiesInRadius?.(top, 1.4, (e) => e.rec?.id === 'dune_sun_orb' && e.alive !== false) || []) {
        if (e.carriedBy) { const p = this.player; if (p && p.pos.distanceTo(this.pos) < 1.8) { try { p.loadout?.carry?.drop?.(); } catch (er) {} } else continue; }
        try { e.destroy(); } catch (er) {} this.has = true; setSig(ctx, chan(this.part), true); this.sfx('unlock'); this.burst('sparkle', top, { count: 18, color: 0xffd65a }); toast(ctx, 'The Sun Orb settles into place!'); break;
      }
    }
    if (this.orb) { this.orb.visible = this.has; this.orb.position.y = 1.45 + Math.sin(this.t * 2) * 0.06; this.orb.rotation.y += dt; }
  }
}
export const orbPedestal = mech('dune_orb_pedestal', 'Sun-Orb Pedestal', 'Carry a Sun Orb here (drop it on top) to turn the channel on for good', [1.2, 1.4, 1.2],
  { tags: ['pedestal', 'socket', 'switch', 'deliver', 'orb', 'signal'], props: { channel: CH } },
  (part, kit) => { const F = D(kit); const g = kit.group(); g.add(F.panel(1.2, 0.3, 1.2, 'stoneDark', 0.05)); const c = kit.cyl(0.35, 0.42, 0.9, F.m('stone'), 10); c.position.y = 0.3; g.add(c); const cup = kit.cyl(0.5, 0.3, 0.2, F.m('gold'), 12); cup.position.y = 1.2; g.add(cup);
    const cc = chanColor(chan(part)); const b = kit.cyl(0.37, 0.37, 0.1, kit.mat(cc, { emissive: cc }), 10); b.position.y = 0.8; g.add(b);
    const orb = kit.group(); orb.name = 'orb'; orb.visible = false; g.add(orb); orb.add(ball(kit, 0.32, F.g('glow', 1))); const t = torusC(kit, 0.4, 0.03, F.m('gold')); t.rotation.x = Math.PI / 2; orb.add(t); return g; },
  () => [cyl(0.5, 1.3)], OrbPedestal);

export const MECHS = [hourglassLift, sandChute, sandFill, hourglassChamber, hourglassPan, sinkPillar, quicksand, sandRiver, sandGeyser, tombDoor, scarabLock, pressureGlyph, spikeFloor, dartWall, crumbleSlab, sarcophagus, timerSwitch, orbPedestal];
