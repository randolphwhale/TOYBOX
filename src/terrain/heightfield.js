// V1-08 Terrain. terrain_patch heightfield data + sculpt brushes (pure, no three.js; the Sculpt tool and the part share it).
//
// Layout: n x n height SAMPLES (vertices) spread over a w x d footprint centred on the part origin; sample (i, j) sits at
//   x = -w/2 + w * i/(n-1), z = -d/2 + d * j/(n-1), index j*n + i. Stored as Int8 (props.h base64, CONTRACTS3), metres = v * step.
// Surface height above the part base = base + v*step (clamped >= MIN_TOP); the mesh and the collider both interpolate on the
//   same triangles (quad split along (i,j)-(i+1,j+1)) so you stand exactly on what you see.
//
// patchSpec(props) -> {n, w, d, step, base, q: Int8Array, paint: Uint8Array|null}
// metresOf(q, step) -> Float32Array            quantize(hm, step) -> Int8Array (clamped to -128..127)
// sampleHeight(hm, n, w, d, x, z) -> metres (local, before base)       gridPos(n, w, d, i, j) -> [x, z]
// applyBrush(hm, n, w, d, brush, paint?) -> number of samples changed.  brush = {mode, x, z, radius, strength, falloff,
//   target, from:[x,z,h], to:[x,z,h], terrace, seed, guardDeg, mirror, layer, limit}
//   modes: raise | lower | smooth | flatten (to brush.target) | ramp (straight slope from..to, brush-wide) | terrace | noise | paint
//   strength: metres per application for raise/lower/noise, 0..1 blend for smooth/flatten/ramp/terrace.
//   falloff: 'sharp' | 'round' (default) | 'soft'.  mirror: 'x' | 'z' | 'both'.  guardDeg: keep slopes walkable (e.g. 46).
// resample(q, n0, n1) -> Int8Array(n1*n1) (bilinear)      encodePaint / decodePaint: Uint8 layer per sample (0..3), base64.
// createSculpt(props) -> {n, w, d, step, hm, paint, apply(brush), heightAt(x, z), toProps() -> {h, paint?}}  (float working copy
//   during a stroke; quantised once in toProps so tiny per-frame increments are not lost).
export const PATCH_MAX_N = 64;
export const PATCH_MIN_TOP = 0.05;
export const PAINT_LAYERS = 4;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const fin = (v, d) => (typeof v === 'number' && Number.isFinite(v) ? v : d);

function b64enc(u8) { let s = ''; for (let i = 0; i < u8.length; i += 4096) s += String.fromCharCode.apply(null, u8.subarray(i, i + 4096)); return typeof btoa === 'function' ? btoa(s) : Buffer.from(s, 'binary').toString('base64'); }
function b64dec(b64, len) { const out = new Uint8Array(len); try { const s = typeof atob === 'function' ? atob(String(b64 || '')) : Buffer.from(String(b64 || ''), 'base64').toString('binary'); for (let i = 0; i < Math.min(len, s.length); i++) out[i] = s.charCodeAt(i); } catch (e) {} return out; }

export function patchSpec(props = {}) {
  const n = clamp(Math.round(fin(+props.n, 33)), 2, PATCH_MAX_N);
  const size = Array.isArray(props.size) ? props.size : [props.w ?? props.size ?? 16, props.d ?? props.size ?? 16];
  const w = clamp(fin(+size[0], 16), 1, 512), d = clamp(fin(+size[1], 16), 1, 512);
  const step = clamp(fin(+props.step, 0.25), 0.01, 4);
  const base = clamp(fin(+props.base, 2), 0.1, 512);
  const q = new Int8Array(n * n);
  const raw = b64dec(props.h, n * n); for (let i = 0; i < q.length; i++) q[i] = (raw[i] << 24) >> 24;
  const paint = props.paint ? decodePaint(props.paint, n) : null;
  return { n, w, d, step, base, q, paint };
}
export function metresOf(q, step) { const out = new Float32Array(q.length); for (let i = 0; i < q.length; i++) out[i] = q[i] * step; return out; }
export function quantize(hm, step) { const out = new Int8Array(hm.length); for (let i = 0; i < hm.length; i++) out[i] = clamp(Math.round(hm[i] / step), -128, 127); return out; }
export const gridPos = (n, w, d, i, j) => [-w / 2 + (w * i) / (n - 1), -d / 2 + (d * j) / (n - 1)];

export function sampleHeight(hm, n, w, d, x, z) {
  const fx = clamp(((x + w / 2) / w) * (n - 1), 0, n - 1), fz = clamp(((z + d / 2) / d) * (n - 1), 0, n - 1);
  let i = Math.floor(fx), j = Math.floor(fz); if (i >= n - 1) i = n - 2; if (j >= n - 1) j = n - 2;
  const u = fx - i, v = fz - j;
  const h00 = hm[j * n + i], h10 = hm[j * n + i + 1], h01 = hm[(j + 1) * n + i], h11 = hm[(j + 1) * n + i + 1];
  // triangles (00,11,10) when u >= v, (00,01,11) otherwise: same split as the mesh
  return u >= v ? h00 + (h10 - h00) * u + (h11 - h10) * v : h00 + (h11 - h01) * u + (h01 - h00) * v;
}

const falloffK = (r, f) => (r >= 1 ? 0 : f === 'sharp' ? 1 : f === 'soft' ? (1 - r * r) * (1 - r * r) : 0.5 + 0.5 * Math.cos(Math.PI * r));
function hash2(i, j, seed) { let h = (i * 374761393 + j * 668265263 + (seed | 0) * 2147483647) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
function vnoise(x, z, seed) {
  const i = Math.floor(x), j = Math.floor(z), u = x - i, v = z - j; const s = (t) => t * t * (3 - 2 * t);
  const a = hash2(i, j, seed), b = hash2(i + 1, j, seed), c = hash2(i, j + 1, seed), e = hash2(i + 1, j + 1, seed);
  return (a + (b - a) * s(u)) * (1 - s(v)) + (c + (e - c) * s(u)) * s(v);
}

export function applyBrush(hm, n, w, d, brush = {}, paint = null) {
  const mode = brush.mode || 'raise';
  const R = Math.max(0.05, fin(+brush.radius, 2)), S = fin(+brush.strength, 0.25);
  const centres = [[fin(+brush.x, 0), fin(+brush.z, 0)]];
  const m = brush.mirror; if (m === 'x' || m === 'both') centres.push([-centres[0][0], centres[0][1]]);
  if (m === 'z' || m === 'both') centres.push([centres[0][0], -centres[0][1]]); if (m === 'both') centres.push([-centres[0][0], -centres[0][1]]);
  const cw = w / (n - 1), cd = d / (n - 1);
  const src = mode === 'smooth' ? hm.slice() : hm;
  const touched = new Set(); let changed = 0;
  const from = brush.from, to = brush.to;
  for (const [bx, bz] of centres) {
    const i0 = clamp(Math.floor(((bx - R + w / 2) / w) * (n - 1)), 0, n - 1), i1 = clamp(Math.ceil(((bx + R + w / 2) / w) * (n - 1)), 0, n - 1);
    const j0 = clamp(Math.floor(((bz - R + d / 2) / d) * (n - 1)), 0, n - 1), j1 = clamp(Math.ceil(((bz + R + d / 2) / d) * (n - 1)), 0, n - 1);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const x = -w / 2 + i * cw, z = -d / 2 + j * cd; const k = falloffK(Math.hypot(x - bx, z - bz) / R, brush.falloff);
      if (k <= 0) continue; const idx = j * n + i; const h = hm[idx]; let nh = h;
      switch (mode) {
        case 'raise': nh = h + S * k; break;
        case 'lower': nh = h - S * k; break;
        case 'flatten': nh = h + (fin(+brush.target, 0) - h) * clamp(S, 0, 1) * k; break;
        case 'smooth': {
          let s = 0, c = 0; for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const ii = i + di, jj = j + dj; if (ii < 0 || jj < 0 || ii >= n || jj >= n) continue; s += src[jj * n + ii]; c++; }
          nh = h + (s / c - h) * clamp(S, 0, 1) * k; break;
        }
        case 'terrace': { const t = Math.max(0.05, fin(+brush.terrace, 0.5)); nh = h + (Math.round(h / t) * t - h) * clamp(S, 0, 1) * k; break; }
        case 'noise': nh = h + (vnoise(x / Math.max(0.5, R * 0.5), z / Math.max(0.5, R * 0.5), brush.seed ?? 1) - 0.5) * 2 * S * k; break;
        case 'ramp': {
          if (!from || !to) break; const ax = to[0] - from[0], az = to[1] - from[1]; const L2 = ax * ax + az * az || 1;
          const t = clamp(((x - from[0]) * ax + (z - from[1]) * az) / L2, 0, 1); const px = from[0] + ax * t, pz = from[1] + az * t;
          const wk = falloffK(Math.hypot(x - px, z - pz) / R, brush.falloff === 'soft' ? 'soft' : 'sharp');
          if (wk <= 0) continue; const target = from[2] + (to[2] - from[2]) * t;
          nh = h + (target - h) * clamp(S, 0, 1) * wk; break;
        }
        case 'paint': if (paint) { const L = clamp(brush.layer | 0, 0, PAINT_LAYERS - 1); if (k > 0.35 && paint[idx] !== L) { paint[idx] = L; changed++; } } continue;
        default: break;
      }
      if (nh !== h) { hm[idx] = nh; touched.add(idx); }
    }
  }
  // steepness guard: keep touched samples within a walkable slope of their 4 neighbours
  const g = fin(+brush.guardDeg, 0);
  if (g > 0 && (mode === 'raise' || mode === 'lower' || mode === 'noise')) {
    const lim = Math.tan((Math.min(85, g) * Math.PI) / 180);
    for (let pass = 0; pass < 2; pass++) for (const idx of touched) {
      const i = idx % n, j = (idx / n) | 0; let lo = -Infinity, hi = Infinity;
      for (const [di, dj, c] of [[1, 0, cw], [-1, 0, cw], [0, 1, cd], [0, -1, cd]]) { const ii = i + di, jj = j + dj; if (ii < 0 || jj < 0 || ii >= n || jj >= n) continue; const nb = hm[jj * n + ii]; lo = Math.max(lo, nb - lim * c); hi = Math.min(hi, nb + lim * c); }
      if (lo <= hi) hm[idx] = clamp(hm[idx], lo, hi);
    }
  }
  const lim = Math.abs(fin(+brush.limit, 1e6)); // metres (createSculpt passes the Int8 x step range)
  for (const idx of touched) hm[idx] = clamp(hm[idx], -lim, lim);
  return changed + touched.size;
}

export function resample(q, n0, n1) {
  const out = new Int8Array(n1 * n1);
  for (let j = 0; j < n1; j++) for (let i = 0; i < n1; i++) {
    const fx = (i / Math.max(1, n1 - 1)) * (n0 - 1), fz = (j / Math.max(1, n1 - 1)) * (n0 - 1);
    const a = Math.min(n0 - 2, Math.floor(fx)), b = Math.min(n0 - 2, Math.floor(fz)), u = fx - a, v = fz - b;
    const h = q[b * n0 + a] * (1 - u) * (1 - v) + q[b * n0 + a + 1] * u * (1 - v) + q[(b + 1) * n0 + a] * (1 - u) * v + q[(b + 1) * n0 + a + 1] * u * v;
    out[j * n1 + i] = clamp(Math.round(h), -128, 127);
  }
  return out;
}
export const encodePaint = (u8) => b64enc(u8);
export const decodePaint = (b64, n) => { const p = b64dec(b64, n * n); for (let i = 0; i < p.length; i++) p[i] = Math.min(PAINT_LAYERS - 1, p[i]); return p; };

export function createSculpt(props = {}) {
  const sp = patchSpec(props); const hm = metresOf(sp.q, sp.step);
  const paint = sp.paint || new Uint8Array(sp.n * sp.n); let painted = !!sp.paint;
  return {
    ...sp, hm, paint,
    apply(brush) { if (brush?.mode === 'paint') painted = true; return applyBrush(hm, sp.n, sp.w, sp.d, { limit: 127 * sp.step, ...brush }, paint); },
    heightAt: (x, z) => sp.base + sampleHeight(hm, sp.n, sp.w, sp.d, x, z),
    toProps() { const q = quantize(hm, sp.step); const u = new Uint8Array(q.buffer); const o = { h: b64enc(u) }; if (painted) o.paint = b64enc(paint); return o; },
  };
}
// a gentle starting shape for new patches (seeded hills), as Int8 samples
export function starterHeights(n, step = 0.25, seed = 7, amp = 1.2) {
  const q = new Int8Array(n * n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = i / (n - 1), z = j / (n - 1); const edge = Math.min(1, 6 * Math.min(x, 1 - x, z, 1 - z));
    const h = (vnoise(x * 3, z * 3, seed) - 0.35) * 2 * amp + (vnoise(x * 7, z * 7, seed + 3) - 0.5) * 0.4 * amp;
    q[j * n + i] = clamp(Math.round((Math.max(0, h) * edge) / step), -128, 127);
  }
  return q;
}
