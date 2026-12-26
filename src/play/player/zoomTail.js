// The red tail of speed behind Lad in the Zoom Boots. It lies along the path he really took, so it bends when he turns, arcs when he
// jumps and shrinks into him when he slows down. One solid shape and one draw: a thick tongue from his back with two thin ones beside
// it, each round, drawn out to a point and clear at the very end.
//   const t = new ZoomTail(); t.update(dt, body, speed, parent, scale, opacity)   once a frame, when he is where he is drawn; body: his root
//   t.paint('#rrggbb')   t.reset()   t.showing   t.dispose()
import * as THREE from 'three';

const V3 = THREE.Vector3, RINGS = 18, SIDES = 8, KEPT = 96;
export const TAIL_FROM = 10, TAIL_FULL = 16; // m/s: no tail below the first, all of it from the second
const SECS = 0.27; // it reaches back to where he was this long ago
// [across, height, half width, half height, how much of the length, first second of path]: metres beside his feet
const TONGUES = [[0, 0.72, 0.34, 0.48, 1, 0.012], [-0.42, 0.4, 0.07, 0.09, 0.75, 0.02], [0.42, 0.95, 0.07, 0.09, 0.6, 0.02]];
const sat = (x) => Math.min(1, Math.max(0, x)), smooth = (a, b, x) => { const t = sat((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const _a = new V3(), _b = new V3(), _dir = new V3(), _up = new V3(), _side = new V3(), _u = new V3(), _p = new V3(), _m = new THREE.Matrix4(), _hot = new THREE.Color(), _c = new THREE.Color();

export class ZoomTail {
  constructor() {
    const n = TONGUES.length * RINGS * SIDES, g = this.geo = new THREE.BufferGeometry(), idx = [];
    this.pos = new Float32Array(n * 3); this.col = new Float32Array(n * 4);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('color', new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage));
    for (let t = 0; t < TONGUES.length; t++) for (let r = 0; r < RINGS - 1; r++) for (let s = 0; s < SIDES; s++) { const o = (t * RINGS + r) * SIDES, a = o + s, b = o + (s + 1) % SIDES; idx.push(a, b, a + SIDES, b, b + SIDES, a + SIDES); }
    g.setIndex(idx);
    this.mat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.FrontSide, fog: true });
    const m = this.mesh = new THREE.Mesh(g, this.mat); m.name = 'zoomTail'; m.frustumCulled = false; m.renderOrder = 2; m.visible = false; m.userData.noBatch = true; m.userData.keepOnRewind = true;
    this.pts = Array.from({ length: KEPT }, () => new V3()); this.ups = Array.from({ length: KEPT }, () => new V3()); this.at = new Float64Array(KEPT);
    this.colour = new THREE.Color(); this.paint('#f02a24'); this.reset();
  }
  paint(hex) { this.colour.set(hex); }
  get showing() { return this.mesh.visible; }
  reset() { this.n = 0; this.head = 0; this.t = 0; this.k = 0; this.mesh.visible = false; }
  // where he was `ago` seconds back, and which way was up
  _was(ago, p, up) {
    const t = this.t - ago; let i = this.head, left = this.n - 1; while (left > 0 && this.at[(i + KEPT - 1) % KEPT] > t) { i = (i + KEPT - 1) % KEPT; left--; }
    if (left <= 0) { p.copy(this.pts[i]); up.copy(this.ups[i]); return; }
    const j = (i + KEPT - 1) % KEPT, f = sat((this.at[i] - t) / Math.max(1e-9, this.at[i] - this.at[j])); p.lerpVectors(this.pts[i], this.pts[j], f); up.lerpVectors(this.ups[i], this.ups[j], f).normalize();
  }
  update(dt, body, speed, parent, scale = 1, opacity = 1) {
    this.t += dt; this.head = (this.head + 1) % KEPT; this.n = Math.min(KEPT, this.n + 1);
    this.pts[this.head].copy(body.position); this.ups[this.head].set(0, 1, 0).applyQuaternion(body.quaternion); this.at[this.head] = this.t;
    const want = smooth(TAIL_FROM, TAIL_FULL, speed); this.k += (want - this.k) * (1 - Math.exp(-dt / (want > this.k ? 0.09 : 0.14)));
    const m = this.mesh; if (this.k < 0.03 || this.n < 3 || !parent) { m.visible = false; return; }
    if (m.parent !== parent) parent.add(m); m.visible = true;
    const span = Math.min(SECS * this.k, this.t - this.at[(this.head + KEPT - this.n + 1) % KEPT]);
    _hot.copy(this.colour).lerp(_c.set('#ffd27a'), 0.42);
    TONGUES.forEach(([x, y, w, h, long, first], q) => {
      for (let r = 0; r < RINGS; r++) {
        const f = r / (RINGS - 1), ago = first + f * f * 0.35 * span * long + f * 0.65 * span * long; // rings are closest behind his back, where it is roundest
        this._was(ago, _p, _up); this._was(Math.max(0, ago - 0.02), _a, _u); this._was(ago + 0.02, _b, _u);
        _dir.subVectors(_a, _b); if (_dir.lengthSq() < 1e-7) _dir.set(0, 0, 1).applyQuaternion(body.quaternion); _dir.normalize();
        _side.crossVectors(_up, _dir); if (_side.lengthSq() < 1e-4) _side.set(1, 0, 0).applyQuaternion(body.quaternion); _side.normalize(); _u.crossVectors(_dir, _side);
        const fat = scale * smooth(0, 0.16, f + 0.05) * Math.pow(1 - f, 0.75) * (0.5 + 0.5 * this.k), flick = 1 + 0.05 * Math.sin(this.t * 22 - f * 9 + q * 2);
        _p.addScaledVector(_side, x * scale * (1 - 0.35 * f)).addScaledVector(_up, y * scale); const o = (q * RINGS + r) * SIDES;
        for (let s = 0; s < SIDES; s++) {
          const a = s / SIDES * Math.PI * 2, c = Math.cos(a) * w * fat * flick, d = Math.sin(a) * h * fat * flick, i = o + s;
          this.pos[i * 3] = _p.x + _side.x * c + _u.x * d; this.pos[i * 3 + 1] = _p.y + _side.y * c + _u.y * d; this.pos[i * 3 + 2] = _p.z + _side.z * c + _u.z * d;
          _c.copy(this.colour).lerp(_hot, sat(Math.sin(a)) * 0.8 * (1 - f)); this.col[i * 4] = _c.r; this.col[i * 4 + 1] = _c.g; this.col[i * 4 + 2] = _c.b;
          this.col[i * 4 + 3] = opacity * this.k * (q ? 0.8 : 0.86) * (1 - smooth(0.45, 1, f));
        }
      }
    });
    this.geo.attributes.position.needsUpdate = this.geo.attributes.color.needsUpdate = true;
  }
  dispose() { this.mesh.removeFromParent(); this.geo.dispose(); this.mat.dispose(); }
}
