// What the new kart's driving looks and sounds like: sparks at the back wheels in the colour of the boost they are building,
// flames and streaks of wind on a boost, dust off the road, and an engine that climbs through its gears.
import * as THREE from 'three';
import { SPARKS } from './feel.js';

const spark = () => { // a jagged four-pointed star, lying back from the wheel
  const p = []; for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2, r = i % 2 ? 0.1 : i % 4 ? 0.3 : 0.55; p.push([Math.cos(a) * r, Math.sin(a) * r]); }
  const v = []; for (let i = 0; i < 8; i++) { const q = p[(i + 1) % 8]; v.push(0, 0, 0, p[i][0], p[i][1], 0, q[0], q[1], 0); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); return g;
};
const flameShape = () => new THREE.ConeGeometry(0.17, 0.95, 9, 1).rotateX(-Math.PI / 2).translate(0, 0, -0.47);
const glow = (color, opacity = 0.95) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, side: THREE.DoubleSide, depthWrite: false, toneMapped: false });
const puff = (ctx, kind, pos, o) => { try { ctx?.particles?.burst?.(kind, pos, o); } catch (e) { /* */ } };
const _r = new THREE.Vector3(), _p = new THREE.Vector3();

export class DriveFx {
  constructor(kart) {
    this.kart = kart; this.t = 0; this.next = 0; this.group = new THREE.Group(); this.group.name = 'driveFx'; kart.vis?.add(this.group);
    const star = spark(), flame = flameShape(); this.shapes = [star, flame];
    this.hot = glow(SPARKS[1]); this.white = glow(0xffffff); this.orange = glow(0xff8a1e, 0.9); this.yellow = glow(0xffe27a);
    this.sparks = []; for (const x of [-0.72, 0.72]) for (let i = 0; i < 2; i++) { const m = new THREE.Mesh(star, i ? this.white : this.hot); m.position.set(x, 0.2, -0.95 - i * 0.02); m.renderOrder = 3; this.group.add(m); this.sparks.push(m); }
    this.flames = []; for (const x of [-0.24, 0.24]) for (let i = 0; i < 2; i++) { const m = new THREE.Mesh(flame, i ? this.yellow : this.orange); m.position.set(x, 0.42, -1.05); m.renderOrder = 3; this.group.add(m); this.flames.push([m, i ? 0.6 : 1]); }
    // wind: thin streaks standing round the way ahead, passing back over the kart
    const n = 16; this.wind = new THREE.InstancedMesh(new THREE.BoxGeometry(0.014, 0.014, 1.9), glow(0xffffff, 0.5), n); this.wind.frustumCulled = false; this.wind.renderOrder = 3; this.lanes = Array.from({ length: n }, (_, i) => [((i * 0.618) % 1) * Math.PI * 1.25 - 0.12 * Math.PI, 2.5 + ((i * 0.37) % 1) * 1.7, (i * 0.53) % 1]); this.group.add(this.wind); this.m = new THREE.Matrix4(); this.gust = 0;
  }
  update(dt, ctx) {
    const e = this.kart, k = e.kb, sp = Math.abs(k.speed); this.t += dt; this.next -= dt;
    const drifting = !!k.driftDir && k.hopT <= 0 && !k.airborne, n = k.tier, boost = k.boostT > 0;
    this.hot.color.setHex(SPARKS[n]); const grow = n ? 0.75 + n * 0.22 : 0;
    this.sparks.forEach((m, i) => { m.visible = drifting && n > 0; const q = 0.75 + 0.35 * Math.sin(this.t * 61 + i * 2.1); m.scale.setScalar(grow * q * (i % 2 ? 0.5 : 1)); m.rotation.z = this.t * (i % 2 ? -23 : 19) + i; });
    const f = boost ? Math.min(1, k.boostT * 5) * (0.8 + k.boostK) : 0; this.flames.forEach(([m, s], i) => { m.visible = f > 0; m.scale.set(s, s, s * f * (0.85 + 0.3 * Math.sin(this.t * 53 + i * 1.7))); });
    this.gust += ((boost ? 1 : 0) - this.gust) * (1 - Math.exp(-dt * 7)); const on = e.ridden && this.gust > 0.03; this.wind.visible = on;
    if (on) { this.wind.material.opacity = 0.5 * this.gust; this.lanes.forEach(([a, r, p], i) => { const z = 14 - (((this.t * 2.4 + p) % 1) * 17); this.m.makeTranslation(Math.cos(a) * r, 0.9 + Math.sin(a) * r, z); this.wind.setMatrixAt(i, this.m); }); this.wind.instanceMatrix.needsUpdate = true; }
    if (this.next <= 0) {
      this.next = 0.045; const right = _r.crossVectors(k.fwd, k.upV), at = (x, z) => _p.copy(e.pos).addScaledVector(right, x).addScaledVector(k.fwd, z).addScaledVector(k.upV, 0.1 + k.lift).clone();
      if (drifting) for (const x of [-0.72, 0.72]) puff(ctx, n ? 'sparkle' : 'dust', at(x, -0.9), { count: n ? 1 + (n > 1) : 1, color: n ? SPARKS[n] : 0xeef2f6, speed: n ? 3 : 1, size: n ? undefined : 0.35 });
      if (!k.airborne && sp > 6 && (k.surface.offroad || k.surface.powder)) puff(ctx, 'dust', at(Math.random() < 0.5 ? -0.6 : 0.6, -0.8), { count: 1, color: k.surface.dust, size: 0.3 });
      if (k.underwater && Math.random() < 0.3) puff(ctx, 'bubble', at(0, 0), { count: 1 });
    }
    this._sound(ctx, k, sp, boost);
  }
  _sound(ctx, k, sp, boost) {
    const a = ctx.audio; if (typeof a?.engine !== 'function') return;
    if (!this.kart.ridden || k.mode === 'crane') { this.quiet(); return; }
    const q = Math.min(1.35, sp / Math.max(1, k.topBase())), gear = q < 0.33 ? 0 : q < 0.66 ? 1 : 2, within = Math.min(1.4, (q - gear * 0.33) / 0.34); // each gear climbs, then drops back into the next
    a.engine(true, { pitch: 0.75 + gear * 0.28 + within * 0.62 + (boost ? 0.35 : 0) }); this.audio = a;
    clearTimeout(this.hush); this.hush = setTimeout(() => this.quiet(), 250); // paused, or play is over
  }
  quiet() { clearTimeout(this.hush); if (this.audio) { try { this.audio.engine(false); } catch (e) { /* */ } this.audio = null; } }
  dispose() { this.quiet(); this.group.removeFromParent(); for (const g of this.shapes) g.dispose(); this.wind.geometry.dispose(); this.wind.material.dispose(); this.wind.dispose(); for (const m of [this.hot, this.white, this.orange, this.yellow]) m.dispose(); }
}
