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
  // the same, standing upright beside or through him: head at angle `a` (0 = straight ahead, a quarter turn = overhead), a negative span for a swipe that comes down
  hoop(r, a, span, R, x, cy, width, thick = 0.2) {
    const P = this.pos;
    for (let i = 0; i <= SEG; i++) {
      const u = i / SEG, q = a - span * u, w = width * shape(u), c = Math.cos(q), s = Math.sin(q), k = (r * ROW + i * 3) * 3, h = w * thick;
      P[k] = P[k + 3] = P[k + 6] = x; P[k + 3] += h; P[k + 6] -= h; P[k + 1] = cy + s * R; P[k + 2] = c * R; P[k + 4] = P[k + 7] = cy + s * (R - w); P[k + 5] = P[k + 8] = c * (R - w);
    }
  }
  update(dt, p, anim) {
    const st = p.state, s = p.stateTime || 0, t = p._t || {}, spin = st === 'spin' || st === 'airspin', a0 = st === 'spin' ? t.spinActive0 ?? 0.033 : 0, a1 = st === 'spin' ? t.spinActive1 ?? 0.2 : t.airSpinTime ?? 0.167;
    const on = spin && s >= a0 - 1e-4 && s <= a1 + 1e-4;
    if (on) { if (this.k < 0.99 || s < this.s) this.ang = anim.m.cur.spinY; this.k = 1; this.R = t.spinRadius ?? 1.3; this.age = Math.max(0, s - a0) + 1 / 60; } else this.k = Math.max(0, this.k - dt / 0.12);
    this.s = s;
    this.move(dt, p, anim);
    this.mesh.position.y = p._squat ? -0.32 : p._skidKick ? -0.42 : p.state === 'crouch' ? this.mesh.position.y : 0; // begun in a crouch: the whole blow is lower
    const P = anim.punch?.kick ? null : anim.punch, jab = P && P.t >= P.a0 * 0.4 && P.t <= P.a1 + (P.n === 3 ? 0.02 : -0.03); this.fist = jab ? 1 : Math.max(0, this.fist - dt / 0.09);
    const show = this.k > 0 || this.fist > 0 || this.mk > 0; this.mesh.visible = show; if (!show) return;
    this.mesh.scale.setScalar((p.scale || 1) / (this.root.scale.x || 1)); // the hitbox has his final size from the first frame of a power-up
    if (this.k > 0) {
      // He turns twice in a third of a second. Swipes that turn with him jump so far between two frames that the eye sees four or six
      // of them (w: "multiplied"). So each one is drawn once, round half of him, and then only drifts on until its tail runs in.
      if (!on) this.age += dt;
      const x = clamp(this.age / 0.12, 0, 1), go = 2.75 * x * (2 - x), a = this.ang + go + 4 * this.age, L = Math.min(go + 0.25, 2.7) * this.k, w = 0.5 * this.k * smooth(0.45 + this.age / 0.08);
      for (const r of [0, 1]) this.arc(r, a + (r ? -1 : 1) * (Math.PI / 2), L, this.R, this.R, 0.84, 0.66, w);
    } else if (!(this.mk > 0)) { this.hide(0); this.hide(1); }
    if (this.fist > 0) {
      if (P) { this.fx ??= new THREE.Vector3(); this.fx.copy(anim.hands[P.hand === 2 ? 0 : 1].last); if (this.fn !== P.n || P.t < this.ft) this.fg = 0; this.fn = P.n; this.fs = P.hand === 2 ? 1 : -1; this.ft = P.t; this.fa = anim.hookA || 0; }
      this.fg = Math.min(1, (this.fg || 0) + dt / 0.06);
      const f = this.fx, k = this.fist * smooth(0.3 + 0.7 * this.fg), far = Math.hypot(f.x, f.z);
      if (this.fn === 3) this.arc(2, this.fa, -1.6 * (this.fa < 0 ? -1 : 1) * k, far + 0.13, far + 0.13, f.y + 0.05, f.y + 0.05 - Math.min(1, f.y - 0.25) * k, 0.42 * this.fist);
      else this.arc(2, Math.atan2(f.x, f.z), this.fs * 1.5 * k, far + 0.16, 0.72, f.y + 0.02, f.y - 0.12, 0.34 * this.fist, 0.22); // in from the side he punches with
    } else this.hide(2);
    if (this.mk > 0 && !(this.k > 0)) this.drawMove();
    this.geo.attributes.position.needsUpdate = true;
  }
  // The other moves (fight.js). Outer edge = the real reach (def.range), at the height of the real hit, only while it hits.
  move(dt, p, anim) {
    const S = p.strike || p._skidKick, K = anim.punch?.kick ? anim.punch : null, name = S ? S.name : K ? 'kick' : null, X = S || K;
    const a0 = S ? S.active[0] : K?.a0, a1 = S ? S.active[1] : K?.a1, on = X && X.t >= a0 * (name === 'whirl' ? 0.75 : name === 'kick' && K.n === 1 ? 1 : 0.5) && X.t <= a1 + 0.01;
    if (on) { if (this.mn !== name || X.t < this.mt) this.mg = 0; this.mn = name; this.mt = X.t; this.mu = clamp((X.t - a0 * 0.5) / Math.max(0.02, a1 - a0 * 0.5), 0, 1); this.mr = S ? S.def.range : K.range; this.ms = K?.n || 0; this.mk = 1; this.mg = Math.min(1, (this.mg || 0) + dt / 0.05); }
    else this.mk = Math.max(0, (this.mk || 0) - dt / 0.1);
  }
  drawMove() {
    const k = this.mk, g = smooth(0.35 + 0.65 * (this.mg || 0)), R = this.mr, u = this.mu; this.hide(1);
    if (this.mn === 'sweep') { const a = 1.35 + Math.PI * 2 * (u * (2 - u) * 0.35 + u * 0.65); this.arc(0, a, 4.4 * g * k, R, R, 0.16, 0.12, 0.42 * k, 0.12); }
    else if (this.mn === 'kick') { // the boot's path: round from the side it kicks with; the third goes all the way
      const s = this.ms === 2 ? 1 : -1, all = this.ms === 3; this.arc(0, all ? Math.PI * 2 * u : 0.12 * s, (all ? 3.6 : -1.7 * s) * g * k, R, all ? R : R * 0.75, 0.56, all ? 0.5 : 0.3, 0.38 * k, 0.24);
    } else if (this.mn === 'slidekick') { this.arc(0, 0.75, 1.5 * g * k, R, R, 0.16, 0.16, 0.22 * k, 0.2); }
    else if (this.mn === 'runpunch') { this.arc(0, -0.02, 1.5 * g * k, R, 0.62, 0.72, 0.5, 0.36 * k, 0.24); this.arc(1, -0.12, -1.3 * g * k, R, 0.62, 0.72, 0.5, 0.36 * k, 0.24); }
    else if (this.mn === 'standkick') this.arc(0, -0.1, -1.5 * g * k, R, R * 0.7, 0.72, 0.5, 0.36 * k, 0.24);
    else if (this.mn === 'burstkick') { this.arc(0, -0.05, 1.9 * g * k, R, 0.8, 0.62, 0.62, 0.5 * k, 0.26); this.arc(1, 0.05, -1.9 * g * k, R, 0.8, 0.62, 0.62, 0.5 * k, 0.26); }
    else if (this.mn === 'downpunch') this.hoop(0, 2.1 - 2.75 * smooth(u * 1.6), -2.2 * g * k, R, -0.2, 0.85, 0.5 * k, 0.3);
    else if (this.mn === 'flipkick' || this.mn === 'backkick') { const a = this.mn === 'flipkick' ? -0.5 + (Math.PI + 1.0) * u : -0.6 + Math.PI * 2 * u; this.hoop(0, a, 2.5 * g * k, R, -0.12, 0.85, 0.5 * k, 0.3); }
    else if (this.mn === 'flykick') { this.arc(0, -0.05, 1.3 * g * k, R, 0.6, 0.75, 0.75, 0.34 * k, 0.26); this.arc(1, 0.05, -1.3 * g * k, R, 0.6, 0.75, 0.75, 0.34 * k, 0.26); }
    else if (this.mn === 'bigpunch') { this.arc(0, -0.02, 1.9 * g * k, R, 0.6, 0.8, 0.45, 0.62 * k, 0.3); this.arc(1, -0.12, -1.7 * g * k, R, 0.6, 0.8, 0.45, 0.62 * k, 0.3); }
    else if (this.mn === 'skykick') this.hoop(0, -1.1 + 2.7 * smooth(u * 1.5), 2.2 * g * k, R, -0.14, 0.8, 0.6 * k, 0.3);
    else if (this.mn === 'tornado') { // one ring at the reach of his fists, wound up a little, and a small one at his feet; slow enough that neither is seen twice
      this.arc(0, 1.6 + 11 * this.mt, 4.4 * g * k, R, R, 0.92, 0.72, 0.4 * k, 0.2); this.arc(1, 4.4 + 11 * this.mt, 2.6 * g * k, R * 0.6, R * 0.6, 0.24, 0.16, 0.2 * k, 0.2); this.hide(2);
    } else if (this.mn === 'airwhirl') { // two, each drawn once round half of him and then drifting on, as for the spin
      const x = clamp(u * 1.9, 0, 1), go = 2.9 * x * (2 - x), a = go + 1.2 * u, L = Math.min(go + 0.3, 2.85) * k; for (const r of [0, 1]) this.arc(r, a + (r ? -1 : 1) * (Math.PI / 2), L, R, R, 0.88, 0.7, 0.62 * k * smooth(0.45 + u), 0.24);
    } else this.arc(0, -2.0 + 2.9 * smooth(u), 2.7 * g * k, R, R * 0.9, 0.86, 0.6, 0.62 * k, 0.24); // spin punch
  }
  dispose() { this.root.remove(this.mesh); this.geo.dispose(); this.mat.dispose(); }
}
