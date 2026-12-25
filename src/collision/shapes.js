// Collider descriptor helpers (stream A owns; Phase 0 seed). Pure data, local space, bottom-centre origin, unscaled.
// ColliderDesc = { shape:'box'|'cyl'|'surface', offset:[x,y,z] (footprint centre, base y), half:[hx,hz] | radius, h,
//   top?:(u,v)=>0..1 (surface only; u across x, v across z, both in [-1,1]; returns fraction of h),
//   bottom?:(u,v)=>0..1, flags:{ solid, oneWay, sensor, water, hazard:'spike'|'lava'|'fire', ice, conveyor:[vx,vz], bouncy, tag } }
const F = (flags) => ({ solid: true, ...flags });
export const box = (w, h, d, offset = [0, 0, 0], flags = {}) => ({ shape: 'box', offset, half: [w / 2, d / 2], h, flags: F(flags) });
export const cyl = (r, h, offset = [0, 0, 0], flags = {}) => ({ shape: 'cyl', offset, radius: r, h, flags: F(flags) });
// a remade model's own hitbox list ([{type: 'box'|'cylinder', size, pos, bouncy}], src/successor/models) as colliders. bounce: the speed a bouncy one gives
export const fromHitbox = (list, bounce = 9) => list.map((b) => { const f = b.bouncy ? { bouncy: bounce } : {}, at = [...(b.pos || [0, 0, 0])]; return b.type === 'cylinder' ? cyl(b.size[0], b.size[1], at, f) : box(...b.size, at, f); });
export const surface = (w, h, d, top, offset = [0, 0, 0], flags = {}, bottom = null) => ({ shape: 'surface', offset, half: [w / 2, d / 2], h, top, bottom, flags: F(flags) });
// ramp rising toward +Z (low edge at -Z)
export const ramp = (w, h, d, offset, flags) => surface(w, h, d, (u, v) => (v + 1) / 2, offset, flags);
// concave quarter pipe rising toward +Z, vertical at the +Z end
export const quarterPipe = (w, h, d, offset, flags) => surface(w, h, d, (u, v) => { const t = Math.min(1, (v + 1) / 2); return 1 - Math.sqrt(Math.max(0, 1 - t * t)); }, offset, flags);
// smooth hill (cosine bump) over the footprint
export const hill = (w, h, d, offset, flags) => surface(w, h, d, (u, v) => { const r = Math.min(1, Math.hypot(u, v)); return 0.5 + 0.5 * Math.cos(Math.PI * r); }, offset, flags);
// arch bridge along Z: walkable curved top, open underneath
export const arcBridge = (w, h, d, thickness = 0.4, offset, flags) => surface(w, h, d, (u, v) => Math.cos((v * Math.PI) / 2), offset, flags, (u, v) => Math.max(0, Math.cos((v * Math.PI) / 2) - thickness / h));
export const sensor = (w, h, d, offset = [0, 0, 0], flags = {}) => ({ shape: 'box', offset, half: [w / 2, d / 2], h, flags: { solid: false, sensor: true, ...flags } });
export const sensorCyl = (r, h, offset = [0, 0, 0], flags = {}) => ({ shape: 'cyl', offset, radius: r, h, flags: { solid: false, sensor: true, ...flags } });
// ---- stream A additions (same ColliderDesc format) ----
// thin platform you can jump through from below and land on from above
export const oneWay = (w, h, d, offset = [0, 0, 0], flags = {}) => box(w, h, d, offset, { oneWay: true, ...flags });
// swimmable water volume (non-solid); top = surface
export const waterVolume = (w, h, d, offset = [0, 0, 0], flags = {}) => ({ shape: 'box', offset, half: [w / 2, d / 2], h, flags: { solid: false, water: true, ...flags } });
// non-solid damaging volume (kind: 'spike'|'fire'|'lava'|'kill')
export const hazardVolume = (w, h, d, kind = 'fire', offset = [0, 0, 0], flags = {}) => ({ shape: 'box', offset, half: [w / 2, d / 2], h, flags: { solid: false, hazard: kind, ...flags } });
// steps: n boxes rising toward +Z inside a w x h x d footprint
export const stairs = (w, h, d, n = 4, offset = [0, 0, 0], flags = {}) => Array.from({ length: n }, (_, i) => box(w, (h * (i + 1)) / n, d / n, [offset[0], offset[1], offset[2] - d / 2 + (d / n) * (i + 0.5)], flags));
// ---- v3 (Collision stream V1-04): poly prisms, round volumes, generic non-solid volumes ----
// Extra collider flags understood by the collision world (all optional, copy-on-construct into collider.flags):
//   climb:'ladder'|'net'|'pole'|'bars'|'rope' (+ climbDir:[x,z] local facing), slick, grip, camIgnore (camera probes pass through),
//   water + waterMode:'pool'|'blob', current:[vx,vy,vz] (local m/s), vel:[vx,vy,vz] (local m/s, added to mover velocity),
//   trigger:'<zone name>', territory:'<zone name>', cam:{...cam_volume spec}
// solid extruded polygon (flat top). pts = [[x,z],...] local metres around offset (any winding, concave ok)
export const poly = (pts, h, offset = [0, 0, 0], flags = {}) => ({ shape: 'poly', offset, poly: pts, h, flags: F(flags) });
// flat ring you can see and fall through (a hoop's rim): n solid pieces around a hole, R = middle of the band, w = its width
export const rim = (R, w, h, offset = [0, 0, 0], flags = {}, n = 12) => Array.from({ length: n }, (_, i) => {
  const at = (k, r) => { const a = (k / n) * Math.PI * 2; return [Math.cos(a) * r, Math.sin(a) * r]; };
  return poly([at(i, R - w / 2), at(i + 1, R - w / 2), at(i + 1, R + w / 2), at(i, R + w / 2)], h, offset, { camIgnore: true, ...flags });
});
// solid round shapes (approximate through the height-field path: fine for bumpers / boulders, exact for queries)
export const sphere = (r, offset = [0, 0, 0], flags = {}) => ({ shape: 'sphere', offset, radius: r, h: 2 * r, flags: F(flags) });
export const capsule = (r, length, axis = 'y', offset = [0, 0, 0], flags = {}) => ({ shape: 'capsule', offset, radius: r, length, axis, h: axis === 'y' ? length : 2 * r, flags: F(flags) });
// non-solid overlap volumes (base at offset y, bottom-centre origin)
const NS = (flags) => ({ solid: false, ...flags });
export const sphereVolume = (r, offset = [0, 0, 0], flags = {}, radii = null) => ({ shape: 'sphere', offset, radius: r, radii, h: 2 * (radii ? radii[1] : r), flags: NS(flags) });
export const capsuleVolume = (r, length, axis = 'y', offset = [0, 0, 0], flags = {}) => ({ shape: 'capsule', offset, radius: r, length, axis, h: axis === 'y' ? length : 2 * r, flags: NS(flags) });
export const polyVolume = (pts, h, offset = [0, 0, 0], flags = {}) => ({ shape: 'poly', offset, poly: pts, h, flags: NS(flags) });
export const cylVolume = (r, h, offset = [0, 0, 0], flags = {}) => ({ shape: 'cyl', offset, radius: r, h, flags: NS(flags) });
export const boxVolume = (w, h, d, offset = [0, 0, 0], flags = {}) => ({ shape: 'box', offset, half: [w / 2, d / 2], h, flags: NS(flags) });
// one entry point: volume({shape:'box'|'cylinder'|'sphere'|'capsule'|'poly', size:[w,h,d], radius?, radii?, length?, axis?, poly?, offset?}, flags)
export function volume(spec = {}, flags = {}) {
  const [w, h, d] = Array.isArray(spec.size) ? spec.size.map((v) => +v || 1) : [2, 2, 2];
  const off = Array.isArray(spec.offset) ? spec.offset : [0, 0, 0];
  switch (spec.shape) {
    case 'sphere': return sphereVolume(+spec.radius || Math.min(w, d) / 2, off, flags, spec.radii || (spec.radius ? null : [w / 2, h / 2, d / 2]));
    case 'capsule': { const axis = spec.axis || 'y'; const r = +spec.radius || (axis === 'y' ? Math.min(w, d) / 2 : axis === 'x' ? Math.min(h, d) / 2 : Math.min(w, h) / 2); return capsuleVolume(r, +spec.length || (axis === 'x' ? w : axis === 'z' ? d : h), axis, off, flags); }
    case 'poly': return Array.isArray(spec.poly) && spec.poly.length >= 3 ? polyVolume(spec.poly, h, off, flags) : boxVolume(w, h, d, off, flags);
    case 'cyl': case 'cylinder': return cylVolume(+spec.radius || Math.min(w, d) / 2, h, off, flags);
    default: return boxVolume(w, h, d, off, flags);
  }
}
// climbable helpers: a non-solid grab volume (pole / rope: cylinder; ladder / net / bars: thin box facing +Z)
export const climbVolume = (kind, w, h, d, offset = [0, 0, 0], flags = {}) => (kind === 'pole' || kind === 'rope')
  ? cylVolume(Math.max(w, d) / 2, h, offset, { climb: kind, camIgnore: true, ...flags })
  : boxVolume(w, h, d, offset, { climb: kind, climbDir: [0, 1], ...flags });
// the ropes of a climbing net: solid from both sides, in the plane of its 'net' climb volume (same centre). Only a hero who is
// holding that net passes, when he turns round to its other side (ClimbMixin._weaveOf). List it after the climb volume.
export const netWeave = (w, h, offset = [0, 0, 0], flags = {}) => box(w, h, 0.14, offset, { weave: true, camIgnore: true, ...flags });
// ---- p1_collide: shells you can see the top of are solid on top, clear underneath ----
// Tunnel / arch along Z (offset = bottom centre): inner clear width wi, straight walls (thickness t) up to the spring line hs,
// then an elliptic vault rising `rise` more (inner crown hs + rise, outer crown hs + rise + t). Returns the two wall boxes (exact
// side distances for movers and karts) and ONE height-field roof whose top follows the outer curve and whose underside follows
// the inner curve: walk on the roof, drive / walk underneath. hs = 0 gives a plain half-ring arch (banner arches, gateways).
export function archShell(wi, hs, rise, d, t = 0.6, offset = [0, 0, 0], flags = {}) {
  const [ox, oy, oz] = offset; const ri = Math.max(0.05, wi / 2), ro = ri + t, H = rise + t;
  const out = [];
  if (hs > 0.01) for (const sx of [-1, 1]) out.push(box(t, hs, d, [ox + sx * (ri + t / 2), oy, oz], flags));
  const top = (u) => { const x = u * ro; return Math.sqrt(Math.max(0, 1 - (x / ro) ** 2)); }; // outer ellipse: radii ro x H
  const bottom = (u) => { const x = Math.abs(u * ro); return x >= ri ? 0 : (rise / H) * Math.sqrt(Math.max(0, 1 - (x / ri) ** 2)); };
  out.push(surface(2 * ro, H, d, top, [ox, oy + hs, oz], flags, bottom));
  return out;
}
// solid ellipsoid (radii rx, ry, rz) sitting on offset (its bottom at offset y): toadstool caps, domes, boulders
export const ellipsoid = (rx, ry, rz, offset = [0, 0, 0], flags = {}) => ({ shape: 'sphere', offset, radius: Math.max(rx, ry, rz), radii: [rx, ry, rz], h: 2 * ry, flags: F(flags) });
// Round hall: a wall ring (inner radius ri, thickness t, height wallH) under a dome rising `dome` above the wall top, as ONE
// height field over a circle: the outside follows the outer dome, the inside is hollow (inner dome as the ceiling), so you walk
// in through the door and stand on the roof. door = {w, h} cuts a doorway through the ring on the +Z side.
export function domeShell(ri, wallH, dome, t = 0.3, door = null, offset = [0, 0, 0], flags = {}) {
  const ro = ri + t, H = wallH + dome;
  const top = (u, v) => { const r = Math.min(1, Math.hypot(u, v)); return (wallH + dome * Math.sqrt(Math.max(0, 1 - r * r))) / H; };
  const bottom = (u, v) => {
    const x = u * ro, z = v * ro, r = Math.hypot(x, z);
    if (r < ri) return (wallH + Math.max(0, dome - t) * Math.sqrt(Math.max(0, 1 - (r / ri) ** 2))) / H;
    if (door && z > 0 && Math.abs(x) < door.w / 2) return Math.min(1, door.h / H);
    return 0;
  };
  return { shape: 'cyl', offset, radius: ro, h: H, top, bottom, flags: F(flags) };
}
