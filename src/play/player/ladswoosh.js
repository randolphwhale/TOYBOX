// The swooshes of Lad's own attacks (successor model): the spin (ground and air) and the streaks behind his fists.
// The spin swoosh IS the hitbox: its outer edge runs at exactly spinRadius from his middle and its ribbons sweep through the
// 0.2 to 1.4 m band that _spinRing (moves.js) tests, and it is only solid while that test runs (spinActive0..1, airSpinTime).
// One small mesh whose vertices are rewritten each frame it is visible; it hangs on the model root, so it follows the hero
// and his size, but not his squash and stretch.
import * as THREE from 'three';
import { clamp } from '../../core/math.js';

const SEG = 30, ACROSS = 4, RIBBONS = 5, TAU = Math.PI * 2;
const EDGE = [0.16, 0.6, 0.93], CORE = [1, 1, 1], TINT = [0.6, 0.9, 1]; // a blue rim keeps it readable on snow and sky
const smooth = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };

export class LadSwoosh {
  constructor(root) {
    const n = RIBBONS * (SEG + 1) * ACROSS, idx = [];
    this.pos = new Float32Array(n * 3); this.col = new Float32Array(n * 4);
    for (let r = 0; r < RIBBONS; r++) for (let i = 0; i < SEG; i++) for (let a = 0; a < ACROSS - 1; a++) { const o = (r * (SEG + 1) + i) * ACROSS + a; idx.push(o, o + 1, o + ACROSS, o + 1, o + ACROSS + 1, o + ACROSS); }
    const g = (this.geo = new THREE.BufferGeometry());
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('color', new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage)); g.setIndex(idx);
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.8, 0), 3);
    this.mat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.name = 'ladSwoosh'; this.mesh.visible = false; this.mesh.userData.noBatch = true; this.mesh.castShadow = this.mesh.receiveShadow = false; this.mesh.renderOrder = 3;
    root.add(this.mesh); this.root = root; this.k = 0; this.grow = 0; this.ang = 0; this.fist = 0; this.R = 1.3;
  }
  // place(ribbon, step 0..1 from head to tail) -> outer edge and the way the ribbon is wide
  put(r, i, x, y, z, wx, wy, wz, alpha) {
    const P = this.pos, C = this.col, o = (r * (SEG + 1) + i) * ACROSS, across = [0, 0.11, 0.42, 1], al = [1, 1, 0.9, 0.05], c = [EDGE, CORE, CORE, TINT];
    for (let a = 0; a < ACROSS; a++) { const k = (o + a) * 3, q = (o + a) * 4; P[k] = x + wx * across[a]; P[k + 1] = y + wy * across[a]; P[k + 2] = z + wz * across[a]; C[q] = c[a][0]; C[q + 1] = c[a][1]; C[q + 2] = c[a][2]; C[q + 3] = al[a] * alpha; }
  }
  hide(r) { this.pos.fill(0, r * (SEG + 1) * ACROSS * 3, (r + 1) * (SEG + 1) * ACROSS * 3); }
  // arc ribbon: head at angle `a` (0 = straight ahead, positive to his left), `span` behind it, outer edge at radius R
  arc(r, a, span, R, y0, y1, width, tilt, alpha) {
    for (let i = 0; i <= SEG; i++) {
      const u = i / SEG, q = a - span * u, w = width * Math.min(1, u * 9 + 0.15) * (1 - u) ** 0.7, sx = Math.sin(q), sz = Math.cos(q);
      this.put(r, i, sx * R, y0 + (y1 - y0) * u, sz * R, -sx * w, w * tilt, -sz * w, alpha * (1 - u ** 3 * 0.8));
    }
  }
  streak(r, x, y, z, len, w, up) { for (let i = 0; i <= SEG; i++) { const u = i / SEG, q = w * Math.min(1, u * 6 + 0.1) * (1 - u) ** 0.8; this.put(r, i, x + (up ? 0 : q / 2), y + (up ? q / 2 : 0), z - len * u, up ? 0 : -q, up ? -q : 0, 0, this.fist * (1 - u)); } }
  update(dt, p, anim) {
    const st = p.state, s = p.stateTime || 0, t = p._t || {}, spin = st === 'spin' || st === 'airspin', a0 = st === 'spin' ? t.spinActive0 ?? 0.033 : 0, a1 = st === 'spin' ? t.spinActive1 ?? 0.2 : t.airSpinTime ?? 0.167;
    const on = spin && s >= a0 - 1e-4 && s <= a1 + 1e-4;
    if (on) { if (this.k < 0.99 || s < this.s) this.grow = 0; this.k = 1; this.R = t.spinRadius ?? 1.3; this.grow = smooth((s - a0) / 0.09 + 0.35); } else this.k = Math.max(0, this.k - dt / 0.14);
    this.s = s;
    const P = anim.punch, jab = P && P.t >= P.a0 * 0.4 && P.t <= P.a1 + 0.02; this.fist = jab ? 1 : Math.max(0, this.fist - dt / 0.07);
    const show = this.k > 0 || this.fist > 0; this.mesh.visible = show; if (!show) return;
    this.mesh.scale.setScalar((p.scale || 1) / (this.root.scale.x || 1)); // the hitbox has his final size from the first frame of a power-up
    if (this.k > 0) {
      if (spin) this.ang = anim.m.cur.spinY; else this.ang += dt * 9;
      const R = this.R, L = 3.7 * this.grow * (0.45 + 0.55 * this.k), a = this.k;
      this.arc(0, this.ang + Math.PI / 2 + 0.25, L, R, 0.86, 0.4, 0.72, 0.42, a); this.arc(1, this.ang - Math.PI / 2 + 0.25, L, R, 0.86, 1.3, 0.72, -0.36, a); // one from each mitten, winding down and up
      this.arc(2, this.ang + 0.6, L * 0.75, R * 0.97, 0.3, 0.42, 0.26, 0.5, a * 0.9); // low skirt
    } else for (let r = 0; r < 3; r++) this.hide(r);
    if (this.fist > 0) {
      if (P) { this.fx ??= new THREE.Vector3(); this.fx.copy(anim.hands[P.n === 2 ? 0 : 1].last); this.fn = P.n; this.fa = anim.hookA || 0; }
      const f = this.fx;
      if (this.fn === 3) { this.arc(3, this.fa, -1.6 * (this.fa < 0 ? -1 : 1), Math.hypot(f.x, f.z) + 0.13, f.y + 0.05, Math.max(0.3, f.y - 1.05), 0.46, 0.1, this.fist); this.hide(4); }
      else { const len = Math.max(0.1, f.z - 0.1); this.streak(3, f.x, f.y, f.z + 0.06, len, 0.5, true); this.streak(4, f.x, f.y, f.z + 0.06, len, 0.5, false); }
    } else { this.hide(3); this.hide(4); }
    this.geo.attributes.position.needsUpdate = this.geo.attributes.color.needsUpdate = true;
  }
  dispose() { this.root.remove(this.mesh); this.geo.dispose(); this.mat.dispose(); }
}
