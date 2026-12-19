// W5a-SCHOOL S3 (V3_WAVE5 3.3): the Ghost Guide, a see-through hero that shows a move instead of telling it. It replays a recorded run
// (level.ext.ghosts[name] = { dt, pts: [[x, y, z], ...] }, positions every dt seconds) or, with no recording, walks the points typed in
// its Route prop. Loops with a pause; fades out while the real hero stands close (so it never hides the player). No colliders, no
// effect on play: a demo only. Deterministic: its clock is ctx.time.
// Registration: through the meadow parts index (W5a-INFRA, HOOKS3 "Wave 5 requests"); recording in the editor's Play writes
// ext.ghosts (requested from the play owner). Until then a maker types a Route, and Hero Camp uses Route.
import * as THREE from 'three';
import { Entity } from '../play/Entity.js';

const num = (v, d) => (Number.isFinite(+v) ? +v : d);
// "x y z; x y z; ..." (metres, relative to the part) -> [[x, y, z]]
export function parseRoute(s) {
  return String(s || '').split(/[;|]/).map((t) => t.trim().split(/[\s,]+/).map(Number)).filter((a) => a.length >= 3 && a.every(Number.isFinite)).map((a) => a.slice(0, 3));
}
function ghostMesh(part) {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: new THREE.Color(part?.props?.color || '#9fe6ff'), transparent: true, opacity: 0.45, depthWrite: false, emissive: new THREE.Color('#5fd0ff'), emissiveIntensity: 0.35 });
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.34, 0.6, 4, 10), mat); body.position.y = 0.66; g.add(body);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.3, 14, 10), mat); head.position.y = 1.38; g.add(head);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), mat); nose.position.set(0, 1.38, 0.3); g.add(nose);
  g.userData.mat = mat;
  return g;
}
class GhostGuide extends Entity {
  constructor(part, ctx) {
    super(part, ctx, { colliders: [] });
    const p = part.props || {}; const rec = ctx.level?.ext?.ghosts?.[p.ghost];
    const recorded = Array.isArray(rec?.pts) && rec.pts.length > 1 &&
      rec.pts.every(q => Array.isArray(q) && q.length === 3 && q.every(Number.isFinite));
    this.dt = recorded ? Math.max(1 / 60, num(rec.dt, 1 / 15)) : 0;
    const base = Array.isArray(part.pos) ? part.pos : [0, 0, 0];
    this.pts = recorded ? rec.pts.map((q) => [+q[0], +q[1], +q[2]])
      : parseRoute(p.route).map((q) => [base[0] + q[0], base[1] + q[1], base[2] + q[2]]);
    if (!this.dt) { this.dt = 0; this.speed = Math.max(0.5, num(p.speed, 4)); }
    if (this.pts.length < 2) this.pts = [base.slice(0, 3), base.slice(0, 3)];
    // a typed route: time per leg from the walking speed
    this.legT = []; let t = 0; for (let i = 0; i < this.pts.length; i++) { this.legT.push(t); const n = this.pts[i + 1]; if (n) t += this.dt || Math.hypot(n[0] - this.pts[i][0], n[1] - this.pts[i][1], n[2] - this.pts[i][2]) / this.speed; }
    this.total = t; this.pause = Math.max(0, num(p.pause, 1.5)); this.fade = 1;
  }
  sample(t) {
    const P = this.pts, T = this.legT; if (t >= this.total) return P[P.length - 1];
    let i = this.dt ? Math.min(T.length - 2, Math.floor(t / this.dt)) : 0; while (i < T.length - 2 && T[i + 1] <= t) i++;
    const a = P[i], b = P[i + 1], k = (t - T[i]) / Math.max(1e-6, T[i + 1] - T[i]);
    return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
  }
  update(dt, ctx) {
    const now = num(ctx?.time ?? this.ctx.time, 0); const cyc = this.total + this.pause; const t = cyc > 0 ? now % cyc : 0;
    const q = this.sample(Math.min(t, this.total)); const n = this.sample(Math.min(t + 0.1, this.total));
    const dx = n[0] - q[0], dz = n[2] - q[2]; if (Math.hypot(dx, dz) > 1e-3) this.yaw = Math.atan2(dx, dz);
    this.pos.set(q[0], q[1], q[2]);
    this.object3D.position.copy(this.pos); this.object3D.rotation.y = this.yaw;
    // fade while the hero is close, so the guide never hides the player
    const h = (ctx || this.ctx)?.player?.pos; const near = h ? Math.hypot(h.x - q[0], h.z - q[2]) < 1.8 : false;
    this.fade += ((near ? 0.12 : 1) - this.fade) * Math.min(1, dt * 6);
    const m = this.object3D.userData.mat; if (m) m.opacity = 0.45 * this.fade;
  }
}
const ghostGuide = {
  id: 'ghost_guide', category: 'logic', label: 'Ghost Guide', size: [0.8, 1.7, 0.8], scaleMode: 'none', noBatch: true,
  tags: ['ghost', 'guide', 'tutorial', 'demo', 'show', 'lesson', 'replay', 'school', 'hint'],
  description: 'A see-through hero that shows the way: it walks a recorded run (Ghost name) or the points of its Route, loops, and fades when you come close. No effect on play',
  props: {
    ghost: { type: 'text', label: 'Ghost name', default: '', tip: 'Name of a recorded run in this level (level ghosts). Blank: walk the Route instead' },
    route: { type: 'text', label: 'Route', default: '0 0 0; 0 0 4', tip: 'Points to walk, in metres from the guide: "x y z; x y z; ...". Used when there is no recorded run' },
    speed: { type: 'number', label: 'Walk speed', default: 4, min: 0.5, max: 12, step: 0.5, tip: 'Metres per second along the Route' },
    pause: { type: 'number', label: 'Pause between loops (s)', default: 1.5, min: 0, max: 10, step: 0.5, tip: 'How long it waits at the end before starting again' },
    color: { type: 'color', label: 'Colour', default: '#9fe6ff', tip: 'Tint of the see-through body' },
  },
  emits: [], accepts: ['appear', 'vanish'],
  buildMesh: (part) => ghostMesh(part),
  colliders: () => [],
  create: (part, ctx) => new GhostGuide(part, ctx),
};

export default [ghostGuide];
