import { surface } from './shapes.js';

// A ribbon can cross itself, stand vertically or roll upside down. Split it into
// short closed sections so each can supply its own floor and underside. Intersect
// vertical columns with the swept faces in part coordinates, before yaw/scale.
// A column outside the sweep returns coincident heights (no solid).
export function sweptSection(out, start, end, flags) {
  const pts = [...start, ...end], n = start.length;
  const bounds = [0,1,2].map(k => pts.map(p => p[k]));
  const [x,y,z] = bounds.map(a => Math.min(...a));
  const [w,h,d] = bounds.map((a,i) => Math.max(...a) - [x,y,z][i]);
  if (Math.min(w,h,d) < 1e-5) return;
  const faces = [];
  function tri(a,b,c) {
    const X = b[0]-a[0], Z = b[2]-a[2], U = c[0]-a[0], V = c[2]-a[2];
    const det = X*V-Z*U;
    if (Math.abs(det) < 1e-10) return;
    faces.push([a[0],a[2],V/det,-U/det,-Z/det,X/det,a[1]-y,b[1]-a[1],c[1]-a[1]]);
  }
  for (let i=0;i<n;i++) {
    const j=(i+1)%n;
    tri(start[i],end[i],start[j]); tri(start[j],end[i],end[j]);
    if(i>0 && j>0) {tri(start[0],start[i],start[j]);tri(end[0],end[i],end[j]);}
  }
  let lastU, lastV, hi, lo;
  function height(u,v,upper) {
    if (u!==lastU || v!==lastV) {
      const px=x+(u+1)*w/2,pz=z+(v+1)*d/2;
      hi=-Infinity; lo=Infinity;
      for(let i=0;i<faces.length;i++) {
        const t=faces[i],dx=px-t[0],dz=pz-t[1];
        const a=dx*t[2]+dz*t[3],b=dx*t[4]+dz*t[5];
        if (a < -1e-7 || b < -1e-7 || a+b>1.0000001) continue;
        const f=(t[6]+a*t[7]+b*t[8])/h;
        if(f>hi) hi=f;
        if(f<lo) lo=f;
      }
      if(hi < lo) hi=lo=0;
      lastU=u; lastV=v;
    }
    return upper ? hi : lo;
  }
  const section=surface(w,h,d,(u,v)=>height(u,v,true),[x+w/2,y,z+d/2],flags,(u,v)=>height(u,v,false));
  section.sweep={start,end,origin:[x+w/2,y,z+d/2],w,h,d};
  section.along=stretches([section],[x,y,z],[w,h,d]);
  out.push(section);
}

// The same solid met by any straight line, for a piece that lies on its side under a turned gravity: Collider then needs what is over
// one spot of the piece as it lies, which is a slanting line through it here. Looked up from the faces themselves, once and exactly;
// feeling along the line for it took dozens of looks at the heights above, thousands of times a frame, and slowed the game to a crawl.
// -> (ox,oy,oz, dx,dy,dz, out): the line in the collider's own terms (u and v from -1 to 1, height from 0 to 1). Fills out with
// [from, to, from, to, ...] along the line, in order, and returns how many stretches there are.
const JOINT = 1e-4; // stretches this close are one: the sections of a strip touch
// A section that is hollowed itself (raised lips, a wall and its floor in one) or twisted far round can be met twice. There the way in
// and the way out are counted face by face, and -1 is the answer when the count does not come out (the line runs along an edge).
const BENT = .1; // metres a corner may stand out from a face
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], less = (a, b) => a.map((v, k) => v - b[k]), dot = (a, b) => a.reduce((t, v, k) => t + v * b[k], 0);
function bulges({ start, end }) {
  const all = [...start, ...end], n = start.length, one = (a, b, c) => { // every corner on one side of the face
    const N = cross(less(b, a), less(c, a)), l = Math.hypot(...N); if (l < 1e-9) return true;
    let lo = 0, hi = 0; for (const p of all) { const t = dot(less(p, a), N) / l; lo = Math.min(lo, t); hi = Math.max(hi, t); } return Math.min(-lo, hi) <= BENT; };
  return start.every((_, i) => { const j = (i + 1) % n; return one(start[i], end[i], start[j]) && one(start[j], end[i], end[j]); });
}
// flat: the sections as so many planes each, which is much quicker and up to BENT off: for a strip whose ends are then moved onto its curve
function stretches(parts, [x0, y0, z0], [w, h, d], flat = false) {
  const own = (p) => [(p[0] - x0) / w * 2 - 1, (p[1] - y0) / h, (p[2] - z0) / d * 2 - 1];
  const solids = parts.map(({ sweep }) => {
    const A = sweep.start.map(own), B = sweep.end.map(own), n = A.length, faces = [], lo = [0, 1, 2].map((k) => Math.min(...A.map((p) => p[k]), ...B.map((p) => p[k])) - 1e-7), hi = [0, 1, 2].map((k) => Math.max(...A.map((p) => p[k]), ...B.map((p) => p[k])) + 1e-7);
    const tri = (a, b, c) => faces.push(...a, ...b.map((v, k) => v - a[k]), ...c.map((v, k) => v - a[k]));
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; tri(A[i], B[i], A[j]); tri(A[j], B[i], B[j]); if (i > 0 && j > 0) { tri(A[0], A[j], A[i]); tri(B[0], B[i], B[j]); } }
    const whole = bulges(sweep), planes = [];
    if (flat && whole) {
      const all = [...A, ...B], mid = [0, 1, 2].map((k) => all.reduce((t, p) => t + p[k], 0) / all.length);
      const plane = (N) => { const l = Math.hypot(...N); if (l < 1e-9) return; let U = N.map((v) => v / l), t = Math.max(...all.map((p) => dot(U, p))); planes.push(...U, t + 1e-7); };
      const side = (N, p) => dot(N, less(p, mid)) < 0 ? N.map((v) => -v) : N;
      for (let i = 0; i < n; i++) { const j = (i + 1) % n; plane(side(cross(less(B[j], A[i]), less(A[j], B[i])), A[i])); }
      for (const R of [A, B]) { let N = [0, 0, 0]; for (let i = 1; i < n - 1; i++) N = cross(less(R[i], R[0]), less(R[i + 1], R[0])).map((v, k) => v + N[k]); plane(side(N, R[0])); }
    }
    return { lo, hi, faces: new Float64Array(faces), whole, planes: planes.length ? new Float64Array(planes) : null };
  });
  const outside = (o, v, lo, hi, was) => { // clips the line to one pair of sides
    if (Math.abs(v) < 1e-12) return o < lo || o > hi;
    const p = (lo - o) / v, q = (hi - o) / v; was[0] = Math.max(was[0], Math.min(p, q)); was[1] = Math.min(was[1], Math.max(p, q)); return was[0] > was[1];
  };
  // Boxes round a few neighbours at a time: most lines miss most of a strip
  const groups = []; for (let i = 0; i < solids.length; i += 7) { const all = solids.slice(i, i + 7); groups.push({ all, lo: [0, 1, 2].map((k) => Math.min(...all.map((s) => s.lo[k]))), hi: [0, 1, 2].map((k) => Math.max(...all.map((s) => s.hi[k]))) }); }
  const clip = [0, 0], met = [];
  const add = (out, n, from, to) => { let i = n; for (; i > 0 && out[i * 2 - 2] > from; i--) { out[i * 2] = out[i * 2 - 2]; out[i * 2 + 1] = out[i * 2 - 1]; } out[i * 2] = from; out[i * 2 + 1] = to; };
  return (ox, oy, oz, dx, dy, dz, out) => {
    let n = 0;
    for (const group of groups) {
      clip[0] = -Infinity; clip[1] = Infinity;
      if (outside(ox, dx, group.lo[0], group.hi[0], clip) || outside(oy, dy, group.lo[1], group.hi[1], clip) || outside(oz, dz, group.lo[2], group.hi[2], clip)) continue;
      for (const { lo, hi, faces: F, whole, planes: P } of group.all) {
      clip[0] = -Infinity; clip[1] = Infinity;
      if (outside(ox, dx, lo[0], hi[0], clip) || outside(oy, dy, lo[1], hi[1], clip) || outside(oz, dz, lo[2], hi[2], clip)) continue;
      if (P) {
        let a = clip[0], b = clip[1];
        for (let i = 0; i < P.length && a < b; i += 4) { const v = dx * P[i] + dy * P[i + 1] + dz * P[i + 2], t = P[i + 3] - ox * P[i] - oy * P[i + 1] - oz * P[i + 2]; if (v > 1e-12) { if (t / v < b) b = t / v; } else if (v < -1e-12) { if (t / v > a) a = t / v; } else if (t < 0) a = Infinity; }
        if (b - a > 1e-6) add(out, n++, a, b); continue;
      }
      let from = Infinity, to = -Infinity; met.length = 0;
      for (let i = 0; i < F.length; i += 9) {
        const ax = F[i + 3], ay = F[i + 4], az = F[i + 5], bx = F[i + 6], by = F[i + 7], bz = F[i + 8];
        const px = dy * bz - dz * by, py = dz * bx - dx * bz, pz = dx * by - dy * bx, det = ax * px + ay * py + az * pz; if (Math.abs(det) < 1e-12) continue;
        const sx = ox - F[i], sy = oy - F[i + 1], sz = oz - F[i + 2], a = (sx * px + sy * py + sz * pz) / det; if (a < -1e-7 || a > 1.0000001) continue;
        const qx = sy * az - sz * ay, qy = sz * ax - sx * az, qz = sx * ay - sy * ax, b = (dx * qx + dy * qy + dz * qz) / det; if (b < -1e-7 || a + b > 1.0000001) continue;
        const t = (bx * qx + by * qy + bz * qz) / det; if (t < from) from = t; if (t > to) to = t; if (!whole) met.push([t, det > 0 ? 1 : -1]);
      }
      if (to - from < 1e-6) continue;
      if (whole) { add(out, n++, from, to); continue; }
      met.sort((a, b) => a[0] - b[0]); let depth = 0, since = 0;
      for (const [t, way] of met) { if (!depth) since = t; depth += way; if (!depth && t - since > 1e-6) add(out, n++, since, t); }
      if (depth) return -1;
    } }
    let m = 0;
    for (let i = 0; i < n; i++) { if (m && out[i * 2] <= out[m * 2 - 1] + JOINT) out[m * 2 - 1] = Math.max(out[m * 2 - 1], out[i * 2 + 1]); else { out[m * 2] = out[i * 2]; out[m * 2 + 1] = out[i * 2 + 1]; m++; } }
    return m;
  };
}


// A whole strip through a row of sections, as one smooth solid for every stretch that keeps going the same way across the ground (an
// arch is one, a round tunnel is a floor and a roof). Section by section, each joint is a hidden flat face inside the piece: Lad could
// stand on one in the middle of a slope, and the slope beside it measured too gentle.
// skin: {k, most, meet} when the strip is a curve cut into flat faces: the sizes it is scaled by, how far the curve can stand off the
// faces (metres), and what moves a point on a line from the faces onto the curve (play/planetShapes.js, onSkin)
export function sweptStrip(out, rings, flags, skin = null) {
  const mid = (r) => [0, 2].map((k) => r.reduce((a, p) => a + p[k], 0) / r.length), runs = [];
  let run = null, dir = null, most = 0, first = null;
  for (let i = 1; i < rings.length; i++) {
    const a = mid(rings[i - 1]), b = mid(rings[i]), go = [b[0] - a[0], b[1] - a[1]], far = Math.hypot(...go);
    if (!run || dir && far > 1e-6 && go[0] * dir[0] + go[1] * dir[1] < -1e-6 * far) { runs.push(run = []); dir = null; most = 0; }
    // (the stretch's way is that of its longest step: where a loop turns back it drifts sideways for a moment, bit by bit)
    if (far > 1e-6 && far > most) { most = far; dir = [go[0] / far, go[1] / far]; if (runs.length === 1) first = dir; }
    sweptSection(run, rings[i - 1], rings[i], flags);
  }
  // A closed strip begins somewhere in the middle of a stretch: that one goes on over the start, or there would be a joint right there
  if (runs.length > 1 && first && dir && first[0] * dir[0] + first[1] * dir[1] > 0 && rings[0].every((p, i) => Math.hypot(...p.map((v, k) => v - rings.at(-1)[i][k])) < 1e-6)) runs[0].unshift(...runs.pop());
  const some = runs.filter((parts) => parts.length), made = some.map((parts) => joined(parts, flags, skin));
  // Lying on its side it needs no such parting, and where two stretches meet would be a joint underfoot: there it is met whole (play/gravity.js)
  if (made.length > 1 && skin) { const whole = joined(some.flat(), flags, skin); for (const c of made) c.whole = whole; }
  out.push(...made);
}
function joined(parts, flags, skin) {
  if (parts.length === 1 && !skin) return parts[0];
  const B = parts.map((c) => { const { origin: o, w, h, d } = c.sweep; return { c, x0: o[0] - w / 2, x1: o[0] + w / 2, y0: o[1], y1: o[1] + h, z0: o[2] - d / 2, z1: o[2] + d / 2, w, h, d }; });
  const lo = (k) => Math.min(...B.map((b) => b[k])), hi = (k) => Math.max(...B.map((b) => b[k]));
  const over = skin ? skin.most / skin.k[1] : 0; // room for the curve above and below the faces
  const x0 = lo('x0'), y0 = lo('y0') - over, z0 = lo('z0'), w = hi('x1') - x0, h = hi('y1') + over - y0, d = hi('z1') - z0;
  const N = 48, bin = (x) => Math.max(0, Math.min(N - 1, Math.floor((x - x0) / w * N))), bins = Array.from({ length: N }, () => []);
  for (const b of B) for (let i = bin(b.x0 - 1e-6); i <= bin(b.x1 + 1e-6); i++) bins[i].push(b);
  let lastU, lastV, top = 0, bot = 0;
  const at = (u, v) => {
    if (u === lastU && v === lastV) return; lastU = u; lastV = v;
    const x = x0 + (u + 1) * w / 2, z = z0 + (v + 1) * d / 2; top = -Infinity; bot = Infinity;
    for (const b of bins[bin(x)]) {
      if (x < b.x0 - 1e-7 || x > b.x1 + 1e-7 || z < b.z0 - 1e-7 || z > b.z1 + 1e-7) continue;
      const p = Math.max(-1, Math.min(1, (x - b.x0) / b.w * 2 - 1)), q = Math.max(-1, Math.min(1, (z - b.z0) / b.d * 2 - 1));
      const t = b.y0 + b.c.top(p, q) * b.h, s = b.y0 + b.c.bottom(p, q) * b.h;
      if (t > s) { if (t > top) top = t; if (s < bot) bot = s; }
    }
    if (top < bot) top = bot = y0;
    else if (skin) { const [i, j, k] = skin.k, on = (y) => skin.meet(x * i, 0, z * k, 0, j, 0, y, skin.most); const t = on(top), s = on(bot); if (t > s) { top = t; bot = s; } }
  };
  const strip = surface(w, h, d, (u, v) => { at(u, v); return (top - y0) / h; }, [x0 + w / 2, y0, z0 + d / 2], flags, (u, v) => { at(u, v); return (bot - y0) / h; });
  strip.along = stretches(parts, [x0, y0, z0], [w, h, d], !!skin);
  // Moves one end of a stretch, t, from the faces onto the curve
  if (skin) { const [i, j, k] = skin.k; strip.gap = skin.gap; strip.exact = (ox, oy, oz, dx, dy, dz, t) => skin.meet((x0 + (ox + 1) * w / 2) * i, (y0 + oy * h) * j, (z0 + (oz + 1) * d / 2) * k, dx * w / 2 * i, dy * h * j, dz * d / 2 * k, t, skin.most); }
  return strip;
}
