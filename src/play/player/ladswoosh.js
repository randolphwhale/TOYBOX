// The swipes of Lad's own attacks (successor model): two for the spin (ground and air), one behind each hand, and one behind a punch.
// w: plain white, no gradient, no see-through edges. They come and go by growing and thinning out, never by fading.
// The spin's swipes show the hitbox: their outer edge runs at exactly spinRadius from his middle, inside the 0.2 to 1.4 m band
// that _spinRing (moves.js) tests, and they are at full size only while that test runs (spinActive0..1, airSpinTime).
// One small mesh whose vertices are rewritten each frame it is visible; it hangs on the model root, so it follows the hero
// and his size, but not his squash and stretch.
import * as THREE from 'three';
import { clamp } from '../../core/math.js';

const SEG = 30, SWIPES = 3, ROW = (SEG + 1) * 3;
const smooth = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
const shape = (u) => Math.min(1, u / 0.22) ** 0.6 * (1 - u) ** 0.75; // a crescent: pointed at the hand, widest just behind it, a long thin tail

export class LadSwoosh {
  constructor(root) {
    const idx = []; this.pos = new Float32Array(SWIPES * ROW * 3);
    for (let r = 0; r < SWIPES; r++) for (let i = 0; i < SEG; i++) { const o = r * ROW + i * 3; for (let e = 0; e < 3; e++) { const a = o + e, b = o + (e + 1) % 3; idx.push(a, b, a + 3, b, b + 3, a + 3); } }
    const g = (this.geo = new THREE.BufferGeometry());
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage)); g.setIndex(idx);
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.8, 0), 3);
    this.mat = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, toneMapped: false, fog: false });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.name = 'ladSwoosh'; this.mesh.visible = false; this.mesh.userData.noBatch = true; this.mesh.castShadow = this.mesh.receiveShadow = false;
    root.add(this.mesh); this.root = root; this.k = 0; this.age = 0; this.ang = 0; this.fist = 0; this.R = 1.3;
  }
  hide(r) { this.pos.fill(0, r * ROW * 3, (r + 1) * ROW * 3); }
  // one swipe round him, a thin wedge so that it reads from above and from the side, near him and beyond him: head at angle `a` (0 = straight ahead, positive to his left), `span` behind it, outer edge at radius R (R1 at the tail)
  arc(r, a, span, R, R1, y0, y1, width, thick = 0.2) {
    const P = this.pos;
    for (let i = 0; i <= SEG; i++) {
      const u = i / SEG, q = a - span * u, w = width * shape(u), sx = Math.sin(q), sz = Math.cos(q), o = R + (R1 - R) * u, y = y0 + (y1 - y0) * u, k = (r * ROW + i * 3) * 3, h = w * thick;
      P[k] = sx * o; P[k + 1] = y; P[k + 2] = sz * o; P[k + 3] = P[k + 6] = sx * (o - w); P[k + 4] = y + h; P[k + 7] = y - h; P[k + 5] = P[k + 8] = sz * (o - w);
    }
  }
  update(dt, p, anim) {
    const st = p.state, s = p.stateTime || 0, t = p._t || {}, spin = st === 'spin' || st === 'airspin', a0 = st === 'spin' ? t.spinActive0 ?? 0.033 : 0, a1 = st === 'spin' ? t.spinActive1 ?? 0.2 : t.airSpinTime ?? 0.167;
    const on = spin && s >= a0 - 1e-4 && s <= a1 + 1e-4;
    if (on) { if (this.k < 0.99 || s < this.s) this.ang = anim.m.cur.spinY; this.k = 1; this.R = t.spinRadius ?? 1.3; this.age = Math.max(0, s - a0) + 1 / 60; } else this.k = Math.max(0, this.k - dt / 0.12);
    this.s = s;
    const P = anim.punch, jab = P && P.t >= P.a0 * 0.4 && P.t <= P.a1 + (P.n === 3 ? 0.02 : -0.03); this.fist = jab ? 1 : Math.max(0, this.fist - dt / 0.09);
    const show = this.k > 0 || this.fist > 0; this.mesh.visible = show; if (!show) return;
    this.mesh.scale.setScalar((p.scale || 1) / (this.root.scale.x || 1)); // the hitbox has his final size from the first frame of a power-up
    if (this.k > 0) {
      // He turns twice in a third of a second. Swipes that turn with him jump so far between two frames that the eye sees four or six
      // of them (w: "multiplied"). So each one is drawn once, round half of him, and then only drifts on until its tail runs in.
      if (!on) this.age += dt;
      const x = clamp(this.age / 0.12, 0, 1), go = 2.75 * x * (2 - x), a = this.ang + go + 4 * this.age, L = Math.min(go + 0.25, 2.7) * this.k, w = 0.5 * this.k * smooth(0.45 + this.age / 0.08);
      for (const r of [0, 1]) this.arc(r, a + (r ? -1 : 1) * (Math.PI / 2), L, this.R, this.R, 0.84, 0.66, w);
    } else { this.hide(0); this.hide(1); }
    if (this.fist > 0) {
      if (P) { this.fx ??= new THREE.Vector3(); this.fx.copy(anim.hands[P.n === 2 ? 0 : 1].last); if (this.fn !== P.n || P.t < this.ft) this.fg = 0; this.fn = P.n; this.ft = P.t; this.fa = anim.hookA || 0; }
      this.fg = Math.min(1, (this.fg || 0) + dt / 0.06);
      const f = this.fx, k = this.fist * smooth(0.3 + 0.7 * this.fg), far = Math.hypot(f.x, f.z);
      if (this.fn === 3) this.arc(2, this.fa, -1.6 * (this.fa < 0 ? -1 : 1) * k, far + 0.13, far + 0.13, f.y + 0.05, f.y + 0.05 - Math.min(1, f.y - 0.25) * k, 0.42 * this.fist);
      else this.arc(2, Math.atan2(f.x, f.z), (this.fn === 2 ? 1 : -1) * 1.5 * k, far + 0.16, 0.72, f.y + 0.02, f.y - 0.12, 0.34 * this.fist, 0.22); // in from the side he punches with
    } else this.hide(2);
    this.geo.attributes.position.needsUpdate = true;
  }
  dispose() { this.root.remove(this.mesh); this.geo.dispose(); this.mat.dispose(); }
}
