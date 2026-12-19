// volt "Voltage City" shared model helpers: palette shortcuts, neon edge framing, canvas textures (lazy, cached).
import { fitLine } from '../../gfx/signText.js';
import * as THREE from 'three';
import { fkit } from '../_shared/fkit.js';

export const VF = (kit) => fkit(kit, 'volt');
export const C = { asphalt: 0x2a2a36, dark: 0x16161e, mid: 0x3a3a4c, light: 0xd8dce8, magenta: 0xff2fa8, cyan: 0x2ff3ff, acid: 0xe8ff3a, violet: 0x8a4dff, orange: 0xff8a1f, red: 0xff3355, white: 0xffffff, glass: 0x7fe9ff };
export const NEON = ['magenta', 'cyan', 'acid'];
export const neonOf = (v, d = 'magenta') => (typeof v === 'string' && ['magenta', 'cyan', 'acid', 'violet', 'orange', 'red'].includes(v) ? v : d);
export const hexOf = (name) => C[name] ?? C.magenta;

// emissive glow material for any colour name/hex (cached via kit.mat)
export const glowM = (kit, c, k = 1) => { const h = typeof c === 'number' ? c : hexOf(c); return kit.mat(h, { emissive: h, emissiveIntensity: k }); };
export const ghostM = (kit, c, o = 0.35) => { const h = typeof c === 'number' ? c : hexOf(c); return kit.mat(h, { emissive: h, emissiveIntensity: 0.7, transparent: true, opacity: o }); };

// a neon bar from A to B (Vector3s) of thickness t
const UP = new THREE.Vector3(0, 1, 0);
export function neonBar(kit, A, B, c, t = 0.06) {
  const d = B.clone().sub(A); const len = Math.max(0.01, d.length());
  const m = kit.box(t, len, t, glowM(kit, c)); m.castShadow = false; m.position.copy(A); m.quaternion.setFromUnitVectors(UP, d.normalize()); return m;
}
// emissive outline (12 edges) around a w x h x d box with bottom-centre origin
export function neonEdges(kit, w, h, d, c, t = 0.06, opts = {}) {
  const g = kit.group(); const x = w / 2, z = d / 2; const V = (a, b, cc) => new THREE.Vector3(a, b, cc);
  const bars = [];
  if (opts.top !== false) bars.push([V(-x, h, -z), V(x, h, -z)], [V(-x, h, z), V(x, h, z)], [V(-x, h, -z), V(-x, h, z)], [V(x, h, -z), V(x, h, z)]);
  if (opts.verts !== false) bars.push([V(-x, 0, -z), V(-x, h, -z)], [V(x, 0, -z), V(x, h, -z)], [V(-x, 0, z), V(-x, h, z)], [V(x, 0, z), V(x, h, z)]);
  if (opts.bottom) bars.push([V(-x, 0, -z), V(x, 0, -z)], [V(-x, 0, z), V(x, 0, z)], [V(-x, 0, -z), V(-x, 0, z)], [V(x, 0, -z), V(x, 0, z)]);
  for (const [a, b] of bars) g.add(neonBar(kit, a, b, c, t));
  return g;
}

// ---------- canvas textures (<=256 px, lazily created, cached) ----------
const texCache = new Map();
function canvasTex(key, w, h, draw, repeat = false) {
  if (texCache.has(key)) return texCache.get(key);
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const g = cv.getContext('2d'); draw(g, w, h);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 2; t.userData.shared = true; if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.userData.tileM = Array.isArray(repeat) ? repeat : [w / 32, h / 32]; t.userData.pattern = true; } // pattern: kit.box / cylinders map it isotropically (meshkit isoUV) // seamless patterns tile when a part is stretched (S3); tileM: metres one repeat covers (texPlane)
  texCache.set(key, t); return t;
}
const css = (h) => '#' + h.toString(16).padStart(6, '0');
// neon text sign (glowing letters on transparent/dark plate)
export function textTex(text, color) {
  const t0 = String(text || 'VOLT').toUpperCase(); const c = hexOf(color);
  return canvasTex('txt|' + t0 + '|' + c, 256, 64, (g, w, h) => {
    g.fillStyle = '#101018'; g.fillRect(0, 0, w, h);
    const t = fitLine(g, t0, w - 20, { size: 44, min: 16, weight: 900, family: 'Arial Black, Impact, sans-serif' }).text; // fx_signs: shrink, then "…" (was a silent 14-character cut)
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.shadowColor = css(c); g.shadowBlur = 14; g.fillStyle = css(c); g.fillText(t, w / 2, h / 2 + 2);
    g.shadowBlur = 0; g.fillStyle = 'rgba(255,255,255,0.85)'; g.fillText(t, w / 2, h / 2 + 2);
    g.globalCompositeOperation = 'source-atop'; g.fillStyle = css(c); g.globalAlpha = 0.55; g.fillText(t, w / 2, h / 2 + 2);
  });
}
// skyscraper window grid (tiles nicely)
export function windowTex() {
  return canvasTex('windows', 128, 128, (g, w, h) => {
    g.fillStyle = '#1c1c28'; g.fillRect(0, 0, w, h);
    const cols = ['#2ff3ff', '#ff2fa8', '#e8ff3a', '#3a3a52', '#3a3a52', '#2a2a3e', '#ffd9a0'];
    let s = 7; const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
    for (let y = 0; y < 8; y++) for (let x = 0; x < 4; x++) {
      g.fillStyle = cols[(rnd() * cols.length) | 0]; g.globalAlpha = 0.9; g.fillRect(x * 32 + 5, y * 16 + 3, 22, 10);
    }
  }, [4, 4]); // 4 window columns x 8 floors-of-panes per 4 m
}
// billboard ad art (abstract, original)
export function adTex(kind = 0) {
  return canvasTex('ad' + kind, 256, 128, (g, w, h) => {
    const grad = g.createLinearGradient(0, 0, w, h); const pairs = [['#ff2fa8', '#5a1d8a'], ['#2ff3ff', '#1d3a8a'], ['#e8ff3a', '#1d7a5a']][kind % 3];
    grad.addColorStop(0, pairs[0]); grad.addColorStop(1, pairs[1]); g.fillStyle = grad; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(255,255,255,0.9)'; g.font = '900 40px Arial Black, Impact, sans-serif'; g.textAlign = 'left'; g.textBaseline = 'top';
    g.fillText(['ZAP COLA', 'NEO NOODLE', 'BYTE BURGER'][kind % 3], 14, 14);
    g.font = '700 20px Arial, sans-serif'; g.fillText(['taste the static', 'slurp the future', 'now 99% pixels'][kind % 3], 16, 64);
    g.beginPath(); g.arc(w - 46, h - 40, 26, 0, Math.PI * 2); g.fillStyle = 'rgba(255,255,255,0.35)'; g.fill();
  });
}
// hazard chevrons (acid yellow / black)
export function hazardTex() {
  return canvasTex('hazard', 64, 64, (g, w, h) => {
    g.fillStyle = '#16161e'; g.fillRect(0, 0, w, h); g.fillStyle = '#e8ff3a';
    for (let i = -3; i < 3; i++) { g.beginPath(); g.moveTo(i * 32, 0); g.lineTo(i * 32 + 16, 0); g.lineTo(i * 32 + 16 + h, h); g.lineTo(i * 32 + h, h); g.closePath(); g.fill(); } // 32 px period: seamless
  }, true);
}
const basicCache = new Map();
export function basicMat(tex, opts = {}) {
  const k = (tex ? tex.uuid : 'none') + '|' + (opts.transparent ? 1 : 0) + '|' + (opts.color ?? 0xffffff);
  if (!basicCache.has(k)) { const m = new THREE.MeshBasicMaterial({ map: tex || null, color: opts.color ?? 0xffffff, transparent: !!opts.transparent, side: THREE.DoubleSide, toneMapped: false }); m.userData.shared = true; basicCache.set(k, m); }
  return basicCache.get(k);
}
// unlit (glowing) textured plane facing +Z, centred
export function texPlane(kit, w, h, tex, c = 0xffffff) {
  // p2_reds (p1_texture): a TILING texture repeats every tileM metres instead of stretching one copy over the whole plane (a
  // 24 m tower face used to show four giant window columns); one-off art (signs, ads) still fills the plane
  const geo = new THREE.PlaneGeometry(w, h); const tm = tex?.wrapS === THREE.RepeatWrapping && tex.userData?.tileM;
  if (tm) { const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * w) / tm[0], (uv.getY(i) * h) / tm[1]); uv.needsUpdate = true; }
  const mesh = new THREE.Mesh(geo, tex ? basicMat(tex) : glowM(kit, c)); mesh.castShadow = false; return mesh;
}
// glowing ring lying in XZ
export function neonRing(kit, R, r, c, seg = 28) { const g = new THREE.TorusGeometry(R, r, 6, seg); g.rotateX(Math.PI / 2); const m = new THREE.Mesh(g, glowM(kit, c)); m.castShadow = false; return m; }

// standard volt robot head: asphalt shell + visor
export function botHead(kit, w = 0.7, h = 0.55, d = 0.6, visor = 'cyan') {
  const F = VF(kit); const g = kit.group();
  g.add(F.panel(w, h, d, 'asphalt', 0.12));
  const v = kit.roundedBox(w * 0.8, h * 0.28, 0.08, 0.04, glowM(kit, visor)); v.position.set(0, h * 0.45, d / 2); v.castShadow = false; g.add(v);
  const ant = kit.cyl(0.025, 0.025, 0.3, 'metal', 6); ant.position.set(w * 0.3, h, 0); g.add(ant);
  const tip = kit.sphere(0.06, glowM(kit, 'magenta')); tip.position.set(w * 0.3, h + 0.28, 0); g.add(tip);
  return g;
}
