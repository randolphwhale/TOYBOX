// What the new kart's driving looks and sounds like: sparks at the back wheels in the colour of the boost they are building,
// flames and streaks of wind on a boost, dust off the road, and an engine that climbs through its gears.
import * as THREE from 'three';
import { SPARKS } from '../../../play/kartFeel.js';

const spark = () => { // a jagged four-pointed star, lying back from the wheel
  const p = []; for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2, r = i % 2 ? 0.1 : i % 4 ? 0.3 : 0.55; p.push([Math.cos(a) * r, Math.sin(a) * r]); }
  const v = []; for (let i = 0; i < 8; i++) { const q = p[(i + 1) % 8]; v.push(0, 0, 0, p[i][0], p[i][1], 0, q[0], q[1], 0); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); return g;
};
const flameShape = () => new THREE.ConeGeometry(0.17, 0.95, 9, 1).rotateX(-Math.PI / 2).translate(0, 0, -0.47);
const glow = (color, opacity = 0.95) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, side: THREE.DoubleSide, depthWrite: false, toneMapped: false });
const puff = (ctx, kind, pos, o) => { try { ctx?.particles?.burst?.(kind, pos, o); } catch (e) { /* */ } };
// wings that fold out of the kart's sides: cloth over a bent spar, in the kart's own paint with a cream band, a light tail to each tip
const PAINT = { red: 0xee3b34, blue: 0x3b7df0, green: 0x3fb850, yellow: 0xffc928 };
class Wings {
  constructor(paint, at = [0.55, 0.72, -0.1]) {
    this.group = new THREE.Group(); this.group.name = 'kartWings'; this.open = 0; this.v = 0; this.sides = []; this.flex = 0;
    const cloth = new THREE.MeshStandardMaterial({ color: PAINT[paint] || paint || PAINT.red, roughness: 0.7, side: THREE.DoubleSide }), band = new THREE.MeshStandardMaterial({ color: 0xfff3dc, roughness: 0.7, side: THREE.DoubleSide }), bar = new THREE.MeshStandardMaterial({ color: 0xffc928, roughness: 0.5 }); this.trail = glow(0xffffff, 0.4); this.mats = [cloth, band, bar, this.trail];
    const n = 8, edge = (q) => ({ x: 2.7 * q, y: 0.62 * Math.sin(q * 1.9), lead: 0.5 - 0.85 * q * q, chord: 1.55 - 0.85 * q - (q > 0.9 ? 0.25 : 0) }), sheet = (a, b) => {
      const p = [], idx = []; for (let i = 0; i <= n; i++) { const q = a + ((b - a) * i) / n, e = edge(q); for (let j = 0; j <= 4; j++) { const c = j / 4, scallop = j === 4 ? 0.13 * Math.abs(Math.sin(q * Math.PI * 4)) : 0; p.push(e.x, e.y + 0.16 * Math.sin(c * Math.PI) - 0.05 * c, e.lead - e.chord * c + scallop); if (i && j) { const k = i * 5 + j; idx.push(k - 6, k - 1, k - 5, k - 5, k - 1, k); } } }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(idx); g.computeVertexNormals(); return g; };
    const curve = new THREE.CatmullRomCurve3([0, 0.25, 0.5, 0.75, 1].map((q) => { const e = edge(q); return new THREE.Vector3(e.x, e.y, e.lead); })); this.shapes = [sheet(0, 0.62), sheet(0.62, 0.84), sheet(0.84, 1), new THREE.TubeGeometry(curve, 14, 0.055, 7), new THREE.SphereGeometry(0.1, 10, 8), new THREE.BoxGeometry(0.05, 0.05, 1).translate(0, 0, -0.5)];
    for (const s of [1, -1]) {
      const h = new THREE.Group(); h.position.set(s * at[0], at[1], at[2]); const f = new THREE.Group(); f.scale.x = s; h.add(f); const tip = edge(1);
      this.shapes.slice(0, 4).forEach((g, i) => { const m = new THREE.Mesh(g, [cloth, band, cloth, bar][i]); m.castShadow = true; f.add(m); }); const knob = new THREE.Mesh(this.shapes[4], bar); knob.position.set(tip.x, tip.y, tip.lead); f.add(knob);
      const tail = new THREE.Mesh(this.shapes[5], this.trail); tail.position.set(tip.x, tip.y, tip.lead - 0.6); f.add(tail); this.group.add(h); this.sides.push({ s, h, f, tail });
    }
    this.group.visible = false;
  }
  update(dt, k) {
    const want = k.gliding ? 1 : 0, stiff = k.gliding ? 210 : 320, step = Math.min(dt, 1 / 30); // springs open past its mark and settles
    for (let left = dt; left > 1e-5; left -= step) { const h = Math.min(left, step); this.v += (stiff * (want - this.open) - (k.gliding ? 17 : 34) * this.v) * h; this.open += this.v * h; }
    this.open = Math.max(0, Math.min(1.15, this.open)); this.group.visible = this.open > 0.03; if (!this.group.visible) return;
    this.flex += (Math.max(-0.25, Math.min(0.3, -k.v3.y * 0.025)) - this.flex) * (1 - Math.exp(-dt * 8)); const o = this.open;
    for (const { s, h, f, tail } of this.sides) { h.rotation.z = s * ((1 - o) * 1.35 + this.flex + 0.02 * Math.sin(k.t * 21 + s) + 0.1 * s * k.bank); h.rotation.x = -k.nose * 0.18; f.scale.set(s * (0.15 + 0.85 * o), 0.4 + 0.6 * o, 0.45 + 0.55 * o); tail.scale.z = 0.01 + 1.7 * Math.max(0, o - 0.5) * Math.min(1.6, k.speed / 16); }
    this.trail.opacity = 0.42 * Math.min(1, o);
  }
  dispose() { this.group.removeFromParent(); for (const g of this.shapes) g.dispose(); for (const m of this.mats) m.dispose(); }
}
const _r = new THREE.Vector3(), _p = new THREE.Vector3();

export class DriveFx {
  constructor(kart) {
    this.kart = kart; this.t = 0; this.next = 0; this.group = new THREE.Group(); this.group.name = 'driveFx'; kart.vis?.add(this.group);
    const own = kart.refs?.fx || {}, [px, py, pz] = own.pipes || [0.24, 0.42, -1.05], [sx, sy, sz] = this.at = own.sparks || [0.72, 0.2, -0.95]; // a kart may say where its pipes and tyres are
    const star = spark(), flame = flameShape(); this.shapes = [star, flame];
    this.hot = glow(SPARKS[1]); this.white = glow(0xffffff); this.orange = glow(0xff8a1e, 0.9); this.yellow = glow(0xffe27a);
    this.sparks = []; for (const x of [-sx, sx]) for (let i = 0; i < 2; i++) { const m = new THREE.Mesh(star, i ? this.white : this.hot); m.position.set(x, sy, sz - i * 0.02); m.renderOrder = 3; this.group.add(m); this.sparks.push(m); }
    this.flames = []; for (const x of [-px, px]) for (let i = 0; i < 2; i++) { const m = new THREE.Mesh(flame, i ? this.yellow : this.orange); m.position.set(x, py, pz); m.renderOrder = 3; this.group.add(m); this.flames.push([m, i ? 0.6 : 1]); }
    // wind: thin streaks standing round the way ahead, passing back over the kart
    const n = 16; this.wind = new THREE.InstancedMesh(new THREE.BoxGeometry(0.014, 0.014, 1.9), glow(0xffffff, 0.5), n); this.wind.frustumCulled = false; this.wind.renderOrder = 3; this.lanes = Array.from({ length: n }, (_, i) => [((i * 0.618) % 1) * Math.PI * 1.25 - 0.12 * Math.PI, 2.5 + ((i * 0.37) % 1) * 1.7, (i * 0.53) % 1]); this.group.add(this.wind); this.m = new THREE.Matrix4(); this.gust = 0;
    // slipstream: the air behind the kart ahead, closing round this one as pale blue streaks that thicken until the boost
    const c = 20; this.air = new THREE.InstancedMesh(new THREE.OctahedronGeometry(1).scale(0.042, 0.042, 1.9), glow(0xd8f2ff, 0.7), c); this.air.frustumCulled = false; this.air.renderOrder = 3; this.air.visible = false; this.pull = 0; this.group.add(this.air);
    this.flow = Array.from({ length: c }, (_, i) => { const n = i >> 1, a = -0.15 + ((n * 0.618) % 1) * 1.25; return [i % 2 ? Math.PI - a : a, 1.15 + ((n * 0.41) % 1) * 0.6, (n / 10 + (i % 2) * 0.45 + ((n * 0.27) % 1) * 0.1) % 1]; }); // as many on each side, none across the driver
  }
  update(dt, ctx) {
    const e = this.kart, k = e.kb, sp = Math.abs(k.speed); this.t += dt; this.next -= dt;
    if (!this.wings && k.gliding) { this.wings = new Wings(e.refs?.fx?.color || e.part?.props?.paint, e.refs?.fx?.wings); e.vis?.add(this.wings.group); } this.wings?.update(dt, k);
    const slide = k.mode === 'rail' && k.railHop <= 0, wall = k.mode === 'wall', drifting = (!!k.driftDir && k.hopT <= 0 && !k.airborne) || slide || wall || k.coping || (k.jumpT > 0 && k.tier > 0), n = k.tier, boost = k.boostT > 0;
    this.hot.color.setHex(SPARKS[n]); const grow = n ? 0.75 + n * 0.22 : 0;
    this.sparks.forEach((m, i) => { m.visible = drifting && n > 0; const q = 0.75 + 0.35 * Math.sin(this.t * 61 + i * 2.1); m.scale.setScalar(grow * q * (i % 2 ? 0.5 : 1)); m.rotation.z = this.t * (i % 2 ? -23 : 19) + i; });
    const f = boost ? Math.min(1, k.boostT * 5) * (0.8 + k.boostK) : 0; this.flames.forEach(([m, s], i) => { m.visible = f > 0; m.scale.set(s, s, s * f * (0.85 + 0.3 * Math.sin(this.t * 53 + i * 1.7))); });
    const draft = boost ? 0 : k.slipAt || 0; this.pull += (draft - this.pull) * (1 - Math.exp(-dt * (draft > this.pull ? 10 : 6))); this.air.visible = e.ridden && this.pull > 0.04;
    if (this.air.visible) {
      this.air.material.opacity = 0.2 + 0.6 * this.pull; const thick = 0.5 + 0.9 * this.pull; this.rush = (this.rush || 0) + dt * (1.1 + 1.5 * this.pull);
      this.flow.forEach(([a, r, p], i) => { const u = (this.rush + p) % 1, z = 8 - u * 11.5, near = Math.min(1, Math.abs(z) / 5), w = (0.45 + (r - 0.45) * (1 - near * 0.55)) * 1.15, s = thick * Math.min(1, u * 5, (1 - u) * 5); // narrow at the kart ahead, wide round this one
        this.m.makeScale(s, s, 0.6 + 0.5 * this.pull).setPosition(Math.cos(a) * w, 0.55 + Math.sin(a) * w, z); this.air.setMatrixAt(i, this.m); }); this.air.instanceMatrix.needsUpdate = true;
    }
    this.gust += ((boost ? 1 : 0) - this.gust) * (1 - Math.exp(-dt * 7)); const on = e.ridden && this.gust > 0.03; this.wind.visible = on;
    if (on) { this.wind.material.opacity = 0.5 * this.gust; this.lanes.forEach(([a, r, p], i) => { const z = 14 - (((this.t * 2.4 + p) % 1) * 17); this.m.makeTranslation(Math.cos(a) * r, 0.9 + Math.sin(a) * r, z); this.wind.setMatrixAt(i, this.m); }); this.wind.instanceMatrix.needsUpdate = true; }
    if (this.next <= 0) {
      this.next = 0.045; const right = _r.crossVectors(k.fwd, k.upV), at = (x, z) => _p.copy(e.pos).addScaledVector(right, x).addScaledVector(k.fwd, z).addScaledVector(k.upV, 0.1 + k.lift).clone();
      if (slide) { puff(ctx, 'sparkle', at(0, -0.3), { count: 2, color: n ? SPARKS[n] : 0xffe27a, speed: 4.5 }); puff(ctx, 'sparkle', at(0, 0.5), { count: 1, color: 0xffffff, speed: 3 }); }
      else if (drifting) for (const x of [-this.at[0], this.at[0]]) puff(ctx, n ? 'sparkle' : 'dust', at(x, this.at[2] + 0.05), { count: n ? 1 + (n > 1) : 1, color: n ? SPARKS[n] : 0xeef2f6, speed: n ? 3 : 1, size: n ? undefined : 0.35 });
      if (!k.airborne && sp > 6 && (k.surface.offroad || k.surface.powder)) puff(ctx, 'dust', at(Math.random() < 0.5 ? -0.6 : 0.6, -0.8), { count: 1, color: k.surface.dust, size: 0.3 });
      if (k.underwater && Math.random() < 0.3) puff(ctx, 'bubble', at(0, 0), { count: 1 });
    }
    this._heart(dt, ctx); this._sound(ctx, k, sp, boost);
  }
  // the heart that Lass blows: it swells as it leaves her hand and drifts back past the camera
  kiss(e) {
    if (!this.heart) { const s = new THREE.Shape(); s.moveTo(0, -0.5); s.bezierCurveTo(-0.95, 0.12, -0.5, 0.78, 0, 0.32); s.bezierCurveTo(0.5, 0.78, 0.95, 0.12, 0, -0.5); const g = new THREE.ExtrudeGeometry(s, { depth: 0.12, bevelEnabled: true, bevelSize: 0.09, bevelThickness: 0.09, bevelSegments: 3, curveSegments: 10 }).translate(0, 0, -0.06); this.shapes.push(g); this.pink = new THREE.MeshStandardMaterial({ color: 0xff4f8b, emissive: 0xff2f70, emissiveIntensity: 0.35, roughness: 0.35, transparent: true }); this.heart = new THREE.Mesh(g, this.pink); this.heart.name = 'kiss'; }
    this.heartT = 0; e.object3D?.parent?.add(this.heart);
    // Start just in front of the painted lips, on the side of the blowing hand.
    // Use the rider's head so the launch follows the hop and the rider's scale.
    const k = e.kb, head = e.rider.model.head;
    head.localToWorld(this.heart.position.set(-0.12, 0.18, 0.6));
    const r = _r.crossVectors(k.fwd, k.upV);
    this.heartV = k.v3.clone().addScaledVector(k.fwd, -2.2).addScaledVector(k.upV, 1.1).addScaledVector(r, -1.45);
  }
  _heart(dt, ctx) {
    const h = this.heart; if (!h?.parent) return; this.heartT += dt; const q = this.heartT / 0.9; if (q >= 1) { h.removeFromParent(); return; }
    h.position.addScaledVector(this.heartV, dt); h.scale.setScalar(0.22 * Math.min(1, q * 9) * (1 + 0.08 * Math.sin(this.heartT * 22))); this.pink.opacity = Math.min(1, (1 - q) * 3); const c = ctx.camera?.camera; if (c) { h.quaternion.copy(c.quaternion); h.rotateZ(0.2 * Math.sin(this.heartT * 9)); }
  }
  _sound(ctx, k, sp, boost) {
    const a = ctx.audio; if (typeof a?.engine !== 'function') return;
    if (!this.kart.ridden || k.mode === 'crane') { this.quiet(); return; }
    const q = Math.min(1.35, sp / Math.max(1, k.topBase())), gear = q < 0.33 ? 0 : q < 0.66 ? 1 : 2, within = Math.min(1.4, (q - gear * 0.33) / 0.34); // each gear climbs, then drops back into the next
    if (k.mode === 'rail' && k.railHop <= 0 && !(this.t < this.nextGrind)) { this.nextGrind = this.t + 0.28; a.play?.('rail_grind', { pos: k.pos, pitch: 0.8 + q * 0.35 + k.tier * 0.12, volume: 0.7 }); }
    a.engine(true, { pitch: 0.75 + gear * 0.28 + within * 0.62 + (boost ? 0.35 : 0) - (k.gliding ? 0.3 : 0), hold: 0.25 }); this.audio = a;
  }
  quiet() { if (this.audio) { try { this.audio.engine(false); } catch (e) { /* */ } this.audio = null; } }
  dispose() { this.quiet(); this.wings?.dispose(); this.heart?.removeFromParent(); this.pink?.dispose(); this.group.removeFromParent(); for (const g of this.shapes) g.dispose(); this.air.geometry.dispose(); this.air.material.dispose(); this.air.dispose(); this.wind.geometry.dispose(); this.wind.material.dispose(); this.wind.dispose(); for (const m of [this.hot, this.white, this.orange, this.yellow]) m.dispose(); }
}
