// Where water ends, for a swimmer: one answer for every shape (pool, block, ball, tube, drawn outline) and for waters that touch or overlap.
//   const E = createEdges(collision, () => gravityFrame | null)
//   E.gather(p, r)        picks out the water within r of p; call it once, then ask as often as you like
//   E.at(p, out)     ->   out { d: metres from p to the open air, positive in the water, n: the way out (unit), body: collider or tube | null }
//   E.along(p, dir, max)  metres from p to the open air in a direction, or Infinity when there is water all the way
// Points and directions are in the player's own frame, where up is +y; the frame turns them into the world, so sideways gravity and planets need nothing extra.
// Two waters that touch are one: the seam between them is not an edge.
import * as THREE from 'three';

const TOUCH = 0.04; // m: a smaller gap than twice this does not part two waters
const NEAR = 0.6;   // m: how far out a joined edge is looked for
const _n = new THREE.Vector3(), _w = new THREE.Vector3(), _q = new THREE.Vector3(), _d = new THREE.Vector3(), _m = new THREE.Vector3();
const _cs = { dist: 0, n: { x: 0, y: 1, z: 0 } };
const AROUND = [[0, 1, 0], [0, -1, 0]];
for (let i = 0; i < 8; i++) AROUND.push([Math.sin(i * Math.PI / 4), 0, Math.cos(i * Math.PI / 4)]);

// metres inside one body of water (negative outside), in the world
function within(b, x, y, z) {
  if (b.chainSample) { b.chainSample(x, y, z, _cs); return _cs.dist; }
  if (b.shape === 'sphere') { // Collider.sdf is cautious for a stretched ball; near the edge this is the true distance
    const l = b.toLocal(x, z, []), u = l[0] / b.rx, v = (y - b.cy) / b.ry, w = l[1] / b.rz, k = Math.hypot(u, v, w), g = Math.hypot(u / b.rx, v / b.ry, w / b.rz);
    return g > 1e-6 ? k * (1 - k) / g : Math.min(b.rx, b.ry, b.rz);
  }
  return -b.sdf(x, y, z);
}
function outward(b, x, y, z, out) {
  if (b.chainSample) { b.chainSample(x, y, z, _cs); return out.set(_cs.n.x, _cs.n.y, _cs.n.z); }
  return b.outwardNormal(x, y, z, out);
}

export function createEdges(col, frame = () => null) {
  const near = [];
  let top = null; // the body the last `most` was deepest in
  const most = (x, y, z) => { let d = -Infinity; top = null; for (let i = 0; i < near.length; i++) { const v = within(near[i], x, y, z); if (v > d) { d = v; top = near[i]; } } return d; };
  // from a point in the water to the air along a world direction
  const march = (p, d, max) => {
    let t = 0, was = 0, v0 = 0;
    for (let i = 0; i < 40 && was <= max; i++) { const v = most(p.x + d.x * t, p.y + d.y * t, p.z + d.z * t); if (v < -TOUCH) return i && v0 > v ? Math.max(0, Math.min(t, was + (t - was) * v0 / (v0 - v))) : 0; was = t; v0 = v; t += v < 0.02 ? 0.05 : v; }
    return Infinity;
  };
  const E = {
    near,
    gather(p, r) {
      near.length = 0; const f = frame(), q = f ? _w.copy(p).applyQuaternion(f.q) : p, list = col?.query?.(q.x - r, q.z - r, q.x + r, q.z + r) || [];
      for (let i = 0; i < list.length; i++) {
        const c = list[i]; if (!c.enabled || !c.flags.water || typeof c.sdf !== 'function' || c.minY > q.y + r || c.maxY < q.y - r) continue;
        const b = c.owner?.cfg?.chain && c.owner.chainSample ? c.owner : c; if (!near.includes(b)) near.push(b);
      }
      return near.length;
    },
    at(p, out) {
      const f = frame(), q = f ? _q.copy(p).applyQuaternion(f.q) : _q.copy(p); out.n ||= new THREE.Vector3();
      out.d = most(q.x, q.y, q.z); out.body = top;
      if (!top) { out.n.set(0, 1, 0); return out; }
      outward(top, q.x, q.y, q.z, out.n);
      if (near.length > 1 && out.d < NEAR) { // is there more water where this one ends?
        const first = top, t = Math.max(0, out.d) + TOUCH + 0.02, n = out.n;
        if (most(q.x + n.x * t, q.y + n.y * t, q.z + n.z * t) > -TOUCH) {
          let best = NEAR, hit = null; _n.copy(n);
          const look = (d) => { const far = march(q, d, best); if (far < best) { const b = top; outward(b, q.x + d.x * far, q.y + d.y * far, q.z + d.z * far, _m); const c = _m.dot(d); if (c > 0.3) { best = far * c; n.copy(_m); hit = b; } } };
          for (const a of AROUND) { _d.set(a[0], a[1], a[2]); if (f) _d.applyQuaternion(f.q); look(_d); }
          for (let i = 0; i < near.length; i++) { const b = near[i]; if (within(b, q.x, q.y, q.z) > -NEAR) { outward(b, q.x, q.y, q.z, _d); look(_d); } }
          out.d = Math.max(out.d, best); out.body = first; if (!hit) n.copy(_n);
          if (!hit) out.d = Math.max(out.d, NEAR);
        }
      }
      if (f) out.n.applyQuaternion(f.inv);
      return out;
    },
    along(p, dir, max = 1) {
      const f = frame(); _q.copy(p); _d.copy(dir); if (f) { _q.applyQuaternion(f.q); _d.applyQuaternion(f.q); }
      const t = march(_q, _d, max); return t <= max ? t : Infinity;
    },
  };
  return E;
}
