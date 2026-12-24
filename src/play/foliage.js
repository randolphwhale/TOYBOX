import * as THREE from 'three';
import { burst } from '../gfx/partkit.js';
import { rustleAt } from '../gfx/modelMaterial.js';
// Leaves that Lad passes through: they shake, and a few drop ONCE, when he goes from outside the leaves to inside, at the spot where he
// crosses into them. No sound. Any piece without its own behaviour gets this by declaring def.foliage: (part) => leaf colour, and
// flagging sensors shaped like its leaves {foliage: true}. A piece may have several: they count as one. Leaves are never solid.
const OUT = 0.5, SHAKE = 0.4, BRUSH = 1.2; // seconds out of the leaves before going in counts again; seconds between shakes while moving faster than BRUSH m/s inside
const _at = new THREE.Vector3(), _c = new THREE.Color();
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
export function attachFoliage(e, def) {
  const s = newBrush(); s.deep = -9;
  e.onPlayerContact = (p, k, ctx) => {
    if (!k.collider?.flags.foliage) return;
    brush(s, p, k, ctx, def.foliage(e.part));
    // What is inside waits until he is properly in: his chest, not just his hat from the ground under a low tree
    if (!e.part.props?.$inside || k.kind !== 'overlap') return;
    _at.copy(p.pos); _at.y += (p.height || 1.6) * 0.6; if (k.collider.sdf(_at.x, _at.y, _at.z) > 0) return;
    const now = ctx.time; if (s.deep > now) s.deep = -9; if (now - s.deep > OUT) ctx.inside?.fire(e, 'leaves', _at); s.deep = now;
  };
}
