// What being hit looks like, for every kart (w, 30 December 2026: "1, 2, 4, and possibly 7 are the only getting hit animations that
// seem needed"): spin out, tumble, squashed, bump. The body says what a hit costs (HITS); this only moves the kart you see and
// whoever sits in it. A cause from before that has none of its own shows the nearest of the four.
import * as THREE from 'three';

const SHOWS = { spin: 'spin', tumble: 'tumble', launch: 'tumble', squash: 'squash', bump: 'bump', wobble: 'bump', stuck: 'bump' };
const PIVOT = 0.55, TAU = Math.PI * 2, POP = 0.55; // it turns about its middle; seconds it takes to spring back from flat
const _q = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ');
const sat = (x) => Math.max(0, Math.min(1, x)), hump = (x) => (x > 0 && x < 1 ? 4 * x * (1 - x) : 0);

export class HitLook {
  constructor() { this.kind = null; this.t = this.dur = 0; this.side = 1; this.q = new THREE.Quaternion(); this.y = 0; this.wide = this.tall = 1; }
  start(kind, secs, side = 0) { this.kind = SHOWS[kind] || null; this.t = 0; this.dur = this.kind === 'bump' ? 0.5 : secs; this.side = Math.sign(side) || -this.side; this._shape(0); }
  stop() { this.kind = null; this.t = 0; this.q.identity(); this.y = 0; this.wide = this.tall = 1; }
  // moves on by dt; says 'land' or 'pop' in the step where that happens
  update(dt) {
    if (!this.kind) return null; const was = this.t; this.t += dt; if (this.t >= this.dur) { this.stop(); return null; }
    this._shape(this.t); const at = this.kind === 'tumble' ? this.dur * 0.62 : this.kind === 'squash' ? this.dur - POP : Infinity;
    return was < at && this.t >= at ? (this.kind === 'tumble' ? 'land' : 'pop') : null;
  }
  _shape(t) {
    const u = t / this.dur, s = this.side; let rx = 0, ry = 0, rz = 0; this.y = 0; this.wide = this.tall = 1;
    if (this.kind === 'spin') { // twice round, fast and then slower, tipped outwards on two wheels, and a last rock as it stops
      ry = s * TAU * 2 * (1 - (1 - sat(u / 0.86)) ** 2); rz = s * (0.3 * Math.sin(Math.PI * sat(u / 0.8)) - 0.1 * Math.sin(Math.PI * 2 * sat((u - 0.8) / 0.2))); this.y = 0.35 * hump(u / 0.32);
    } else if (this.kind === 'tumble') { // up and twice over backwards with a twist, down hard, one small bounce
      const a = sat(u / 0.62), b = (u - 0.62) / 0.2, c = sat((u - 0.62) / 0.38); rx = -TAU * 2 * (a * a * (3 - 2 * a) * 0.35 + a * 0.65); rz = s * (0.5 * Math.sin(Math.PI * a) + 0.2 * Math.sin(c * Math.PI * 3) * (1 - c));
      this.y = 1.8 * hump(a) + 0.4 * hump(b); const dent = u >= 0.62 ? 0.32 * Math.exp(-c * 9) * Math.cos(c * 15) : 0; this.tall = 1 - dent; this.wide = 1 + dent * 0.5;
    } else if (this.kind === 'squash') { // flat as a pancake at once, quivering, then it springs back past its own height
      const pop = t - (this.dur - POP), down = sat(t / 0.08); this.tall = pop < 0 ? 1 - 0.8 * down + 0.025 * down * Math.sin(t * 38) : 1 - 0.8 * Math.exp(-pop * 8) * Math.cos(pop * 17);
      this.wide = 1 + (1 - this.tall) * (this.tall < 1 ? 0.55 : 0.4); this.y = pop > 0 ? 0.4 * hump(pop / 0.4) : 0;
    } else { const d = Math.exp(-u * 3.2); rz = -s * 0.42 * d * Math.sin(u * Math.PI * 3); ry = s * 0.22 * d * Math.sin(u * Math.PI * 2); this.y = 0.25 * hump(u / 0.45); } // knocked onto two wheels and back
    this.q.setFromEuler(_e.set(rx, ry, rz));
  }
  // the same for a point on the kart, in the kart's own directions
  move(v) { if (!this.kind) return v; v.x *= this.wide; v.z *= this.wide; v.y = v.y * this.tall - PIVOT * this.tall; v.applyQuaternion(this.q); v.y += PIVOT * this.tall + this.y; return v; }
  // on top of how the kart already stands: `vis` has been set for this frame
  wear(vis) {
    if (!this.kind) return; const lift = _v.set(0, 0, 0); this.move(lift).applyQuaternion(vis.quaternion); vis.position.add(lift);
    vis.quaternion.multiply(this.q); vis.scale.x *= this.wide; vis.scale.y *= this.tall; vis.scale.z *= this.wide;
  }
  // and for whoever sits in it, once their model has been posed for this frame
  wearRider(root) { if (!this.kind) return; root.quaternion.multiply(this.q); root.scale.x *= this.wide; root.scale.y *= this.tall; root.scale.z *= this.wide; }
}
const _v = new THREE.Vector3();
