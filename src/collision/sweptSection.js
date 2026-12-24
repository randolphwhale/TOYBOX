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
  out.push(section);
}


// A whole strip through a row of sections, as one smooth solid for every stretch that keeps going the same way across the ground (an
// arch is one, a round tunnel is a floor and a roof). Section by section, each joint is a hidden flat face inside the piece: Lad could
// stand on one in the middle of a slope, and the slope beside it measured too gentle.
export function sweptStrip(out, rings, flags) {
  const mid = (r) => [0, 2].map((k) => r.reduce((a, p) => a + p[k], 0) / r.length), runs = [];
  let run = null, dir = null, most = 0;
  for (let i = 1; i < rings.length; i++) {
    const a = mid(rings[i - 1]), b = mid(rings[i]), go = [b[0] - a[0], b[1] - a[1]], far = Math.hypot(...go);
    if (!run || dir && far > 1e-6 && go[0] * dir[0] + go[1] * dir[1] < -1e-6 * far) { runs.push(run = []); dir = null; most = 0; }
    // (the stretch's way is that of its longest step: where a loop turns back it drifts sideways for a moment, bit by bit)
    if (far > 1e-6 && far > most) { most = far; dir = [go[0] / far, go[1] / far]; }
    sweptSection(run, rings[i - 1], rings[i], flags);
  }
  for (const parts of runs) if (parts.length) out.push(joined(parts, flags));
}
function joined(parts, flags) {
  if (parts.length === 1) return parts[0];
  const B = parts.map((c) => { const { origin: o, w, h, d } = c.sweep; return { c, x0: o[0] - w / 2, x1: o[0] + w / 2, y0: o[1], y1: o[1] + h, z0: o[2] - d / 2, z1: o[2] + d / 2, w, h, d }; });
  const lo = (k) => Math.min(...B.map((b) => b[k])), hi = (k) => Math.max(...B.map((b) => b[k]));
  const x0 = lo('x0'), y0 = lo('y0'), z0 = lo('z0'), w = hi('x1') - x0, h = hi('y1') - y0, d = hi('z1') - z0;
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
  };
  return surface(w, h, d, (u, v) => { at(u, v); return (top - y0) / h; }, [x0 + w / 2, y0, z0 + d / 2], flags, (u, v) => { at(u, v); return (bot - y0) / h; });
}
