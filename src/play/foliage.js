import * as THREE from 'three';
import { burst } from '../gfx/partkit.js';
import { rustleAt } from '../gfx/modelMaterial.js';
// Leaves that Lad passes through: they shake, and a few drop ONCE, when he goes from outside the leaves to inside, at the spot where he
// crosses into them. No sound. Any piece without its own behaviour gets this by declaring def.foliage: (part) => leaf colour, and
// flagging sensors shaped like its leaves {foliage: true}. A piece may have several: they count as one. Leaves are never solid.
const OUT = 0.5, SHAKE = 0.4, BRUSH = 1.2; // seconds out of the leaves before going in counts again; seconds between shakes while moving faster than BRUSH m/s inside
const _ray = new THREE.Raycaster(), _way = new THREE.Vector3(), _eye = new THREE.Vector3(), _at = new THREE.Vector3(), _c = new THREE.Color();
export const newBrush = () => ({ inside: -9, shook: -9 });
// Where a body crosses into a round sensor: through its underside, its top or its side, whichever it has only just passed.
export function crossing(p, c, out = _at) {
  const x = p.pos.x - c.cx, z = p.pos.z - c.cz, d = Math.hypot(x, z), h = p.height || 1.6, head = p.pos.y + h, y1 = c.y0 + c.h, r = c.r, near = Math.max(0, r + (p.radius || 0.38) - d);
  const under = Math.max(0, head - c.y0), over = Math.max(0, y1 - p.pos.y);
  if (near < under && near < over) { const k = d > 1e-3 ? r / d : 0; return out.set(c.cx + x * k, Math.min(y1, Math.max(c.y0, p.pos.y + h * 0.6)), c.cz + z * k); }
  const k = d > r ? r / d : 1; return out.set(c.cx + x * k, under <= over ? c.y0 : y1, c.cz + z * k);
}
// Call for every contact with a foliage collider. Returns true on the one step where Lad goes in.
export function brush(s, p, k, ctx, color) {
  const now = ctx.time; if (Math.max(s.inside, s.shook) > now) Object.assign(s, newBrush()); // rewound
  if (k.kind !== 'overlap' || !k.collider.flags.sensor) return false;
  const enter = now - s.inside > OUT; s.inside = now;
  if (enter) { s.shook = now; crossing(p, k.collider); rustleAt(_at, 1); burst(ctx, 'leaves', _at, { count: 7, color: _c.set(color).getHex() }); }
  else if (now - s.shook > SHAKE && p.vel.length() > BRUSH) { s.shook = now; _at.copy(p.pos); _at.y += (p.height || 1.6) * 0.55; rustleAt(_at, 0.6); }
  return enter;
}
// Where something leaves the crown of `e` when it comes out of it at `at`, going `dir` (level, any length): on the outside of the leaves, never
// in the middle of a big crown where nobody sees it. False when the piece has no leaves.
export function rimAt(e, at, dir, out) {
  let best = null, near = Infinity; for (const c of e.colliders || []) if (c.flags?.foliage) { const d = c.sdf(at.x, at.y, at.z); if (d < near) { near = d; best = c; } }
  if (!best) return false;
  const l = Math.hypot(dir.x, dir.z), x = l > 1e-3 ? dir.x / l : 0, z = l > 1e-3 ? dir.z / l : 1, pad = best.h / 3;
  out.set(best.cx, Math.min(best.y0 + best.h - pad, Math.max(best.y0 + pad, at.y)), best.cz);
  // the drawn leaves bulge out past the sensor, differently for every shape: look at them from outside, over the height it hops through
  let r = best.r; _way.set(-x, 0, -z); _ray.far = best.r * 1.2; e.object3D?.updateWorldMatrix?.(true, true);
  for (let i = 0; e.object3D && i < 3; i++) { _eye.copy(out).addScaledVector(_way, -best.r * 2); _eye.y += i * 0.4; _ray.set(_eye, _way); const hit = _ray.intersectObject(e.object3D, true)[0]; if (hit) r = Math.max(r, best.r * 2 - hit.distance + 0.15); }
  out.addScaledVector(_way, -r); return true;
}
// He is properly in when his chest is, or in a bush lower than that his middle: then what is inside comes out
export function deepIn(s, e, p, k, ctx) {
  const c = k.collider; _at.copy(p.pos); _at.y = Math.max(Math.min(_at.y + (p.height || 1.6) * 0.6, c.y0 + c.h - 0.05), p.pos.y); if (c.sdf(_at.x, _at.y, _at.z) > 0) return;
  const now = ctx.time; if (!(s.deep <= now)) s.deep = -9; if (now - s.deep > OUT) ctx.inside?.fire(e, 'leaves', _at); s.deep = now;
}
export function attachFoliage(e, def) {
  const s = newBrush(); s.deep = s.top = -9;
  // Dropping onto the very top is getting into the leaves too: his weight shakes them, and what is inside pops out just below his feet
  const land = (p, k, ctx) => {
    let top = -Infinity; for (const c of e.colliders || []) if (c.flags?.foliage) top = Math.max(top, c.y0 + c.h); if (p.pos.y < top - 0.1) return;
    const now = ctx.time; if (s.top > now) s.top = -9; const fresh = now - s.top > OUT && now - s.inside > OUT; s.top = now; if (!fresh) return;
    _at.copy(p.pos); rustleAt(_at, 1); burst(ctx, 'leaves', _at, { count: 7, color: _c.set(def.foliage(e.part)).getHex() }); ctx.inside?.fire(e, 'leaves', _at);
  };
  e.onPlayerContact = (p, k, ctx) => {
    if (p.climb || p.state === 'polePerch') s.top = ctx.time; // already up there: letting go of the top is not a landing
    if (!k.collider?.flags.foliage) { if (k.kind === 'ground') land(p, k, ctx); return; }
    brush(s, p, k, ctx, def.foliage(e.part));
    // What is inside waits until he is properly in: his chest, not just his hat from the ground under a low tree
    if (!e.part.props?.$inside || k.kind !== 'overlap') return;
    deepIn(s, e, p, k, ctx);
  };
}
