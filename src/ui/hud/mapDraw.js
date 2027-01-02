// How the map is drawn (play/map.js), for the journal's page and the small map: cut paper, seen from above, the way he looks when he starts: up is
// +Z and right is -X. drawMap(g, map, { x, z, k (steps to a metre), w, h }, { small, t, hero, focus })
import { footprints } from '../../core/map.js';
import { FAMILY } from '../handheld/font.js';
import { icon } from '../itemIcons.js';

const LOOK = { water: ['#58b4e0', '#8ad6f2'], danger: ['#a8433c', '#e0766a'], tree: ['#3f8f45', '#6cc265'], wall: ['#8d6f58', '#d9c0a0'] }, LAND = [[92, 160, 84], [158, 214, 120], [232, 236, 180]], INK = '#5b3a2b', PAPER = '#f4e3bc';
const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t)), rgb = (c, m = 1) => `rgb(${c.map((v) => Math.round(v * m)).join()})`;
const kept = new WeakMap();
// the ground is painted once, then only laid down
function ground(map) {
  const had = kept.get(map); if (had) return had; const b = map.bounds, W = b.x1 - b.x0, D = b.z1 - b.z0, k = Math.max(0.5, Math.min(6, 1500 / Math.max(W, D))), c = document.createElement('canvas'); c.width = Math.ceil(W * k); c.height = Math.ceil(D * k);
  const g = c.getContext('2d'), all = footprints(map.level, map.defOf), tops = all.filter((p) => p.look === 'land').map((p) => p.y), low = tops[0] ?? 0, high = Math.max(low + 6, tops[tops.length - 1] ?? 0);
  const path = (p, more) => { const w = p.w * k + more, d = p.d * k + more; g.save(); g.translate((b.x1 - p.x) * k, (b.z1 - p.z) * k); g.rotate(-p.yaw); g.beginPath(); if (p.round) g.ellipse(0, 0, w / 2, d / 2, 0, 0, Math.PI * 2); else g.rect(-w / 2, -d / 2, w, d); g.fill(); g.restore(); };
  // pieces of one height are one sheet of paper: their edges first, then what is on them
  const sheets = new Map(); for (const p of all) { const h = Math.round(p.y * 2) + (p.look === 'land' || p.look === 'water' ? '' : 'o'); if (!sheets.has(h)) sheets.set(h, []); sheets.get(h).push(p); }
  for (const list of sheets.values()) {
    const tone = (p) => { const t = Math.max(0, Math.min(1, (p.y - low) / (high - low))); return t < 0.5 ? mix(LAND[0], LAND[1], t * 2) : mix(LAND[1], LAND[2], t * 2 - 1); }, edge = Math.max(2, k * 0.55);
    for (const p of list) { g.fillStyle = p.look === 'land' ? rgb(tone(p), 0.68) : LOOK[p.look][0]; path(p, edge); } for (const p of list) { g.fillStyle = p.look === 'land' ? rgb(tone(p)) : LOOK[p.look][1]; path(p, 0); }
  }
  const out = { c, k, b }; kept.set(map, out); return out;
}
// what he has not seen: plain paper, with a soft edge
const veils = new WeakMap();
function veil(map) {
  let v = veils.get(map); const b = map.bounds; if (!v) veils.set(map, v = { c: document.createElement('canvas'), rev: -1 }); if (v.rev === map.rev) return v.c; v.rev = map.rev; v.c.width = b.nx + 2; v.c.height = b.nz + 2;
  const g = v.c.getContext('2d'), im = g.createImageData(b.nx + 2, b.nz + 2), f = map.fog; for (let z = -1; z <= b.nz; z++) for (let x = -1; x <= b.nx; x++) { const i = ((b.nz - z) * (b.nx + 2) + (b.nx - x)) * 4, seen = x >= 0 && z >= 0 && x < b.nx && z < b.nz && f[z * b.nx + x]; im.data[i] = 244; im.data[i + 1] = 227; im.data[i + 2] = 188; im.data[i + 3] = seen ? 0 : 255; }
  g.putImageData(im, 0, 0); return v.c;
}
const pics = new Map(); // the pins' pictures, from the journal's own
const picture = (name) => { let p = pics.get(name); if (!p) { p = new Image(); p.src = 'data:image/svg+xml;utf8,' + encodeURIComponent(icon(name, 48).replace(/<svg(?![^>]*xmlns=)/, '<svg xmlns="http://www.w3.org/2000/svg"')); pics.set(name, p); } return p.complete && p.naturalWidth ? p : null; };
export const PIN = { quest: ['#35b35a', 'flag'], ready: ['#35b35a', '!'], giver: ['#ffc93c', '!'], busy: ['#fffaf0', '\u2026'], post: ['#4aa8e8', 'signpost'], dark: ['#b9a48c', 'signpost'], mark: ['#ff7a5c', 'pin'], chest: ['#ffb84d', 'chest'], friend: ['#ff8fc8', 'person'] }, ORDER = ['busy', 'chest', 'dark', 'mark', 'friend', 'post', 'giver', 'ready', 'quest'];
export function drawMap(g, map, v, { small = false, t = 0, hero = null, focus = null } = {}) {
  const X = (x) => v.w / 2 - (x - v.x) * v.k, Y = (z) => v.h / 2 - (z - v.z) * v.k, Q = map.rooms; g.lineJoin = 'round';
  if (Q) Q.drawMap(g, Q, { cx: v.x, cz: v.z, scale: v.k, w: v.w, h: v.h }, { mini: small, t, focusArea: focus?.area });
  else {
    const G = ground(map), b = G.b, W = (b.x1 - b.x0) * v.k, D = (b.z1 - b.z0) * v.k; g.fillStyle = map.fog ? PAPER : '#bfe8f7'; g.fillRect(0, 0, v.w, v.h); g.fillStyle = '#bfe8f7'; g.fillRect(X(b.x1), Y(b.z1), W, D);
    g.imageSmoothingEnabled = true; g.drawImage(G.c, X(b.x1), Y(b.z1), W, D); if (map.fog) { const c = b.cell * v.k; g.drawImage(veil(map), X(b.x1) - c, Y(b.z1) - c, W + 2 * c, D + 2 * c); }
  }
  const s = small ? 8 : 13, names = [], pins = map.pins().map((p) => ({ ...p, at: ORDER.indexOf(p.kind) })).sort((a, b) => a.at - b.at);
  for (const p of pins) {
    let x = X(p.pos.x), y = Y(p.pos.z); const out = x < s || y < s || x > v.w - s || y > v.h - s; if (out) { if (p.kind !== 'quest' && !(small && p.kind === 'ready')) continue; const a = Math.atan2(y - v.h / 2, x - v.w / 2), r = Math.min((v.w / 2 - s) / Math.abs(Math.cos(a) || 1e-6), (v.h / 2 - s) / Math.abs(Math.sin(a) || 1e-6)); x = v.w / 2 + Math.cos(a) * r; y = v.h / 2 + Math.sin(a) * r; }
    const [col, sign] = PIN[p.kind], r = s * (focus && focus.pos === p.pos ? 1.3 : 1) * (p.kind === 'quest' ? 1 + Math.sin(t * 5) * 0.08 : 1); g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fillStyle = col; g.fill(); g.lineWidth = small ? 1.6 : 2.4; g.strokeStyle = INK; g.stroke();
    if (sign.length > 1 || !/^[!\u2026]$/.test(sign)) { const pic = picture(p.icon && p.kind === 'mark' ? p.icon : sign) || picture(sign); if (pic) g.drawImage(pic, x - r * 0.78, y - r * 0.78, r * 1.56, r * 1.56); } else { g.font = `800 ${r * 1.7}px "${FAMILY}", system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = p.kind === 'busy' || p.kind === 'giver' ? INK : '#fff'; g.fillText(sign, x, y + 1); g.textBaseline = 'alphabetic'; }
    if (!small && !out && p.label && p.kind !== 'busy') names.push({ t: p.label, x, y: y - r - 5, at: p.at });
  }
  g.font = `700 17px "${FAMILY}", system-ui, sans-serif`; g.textAlign = 'center'; const used = []; // the most important name first; one that would lie on another is left out
  for (const n of names.sort((a, b) => b.at - a.at)) { const w = g.measureText(n.t).width / 2 + 4; if (used.some((u) => Math.abs(u.x - n.x) < u.w + w && Math.abs(u.y - n.y) < 19)) continue; used.push({ x: n.x, y: n.y, w }); g.lineWidth = 5; g.strokeStyle = '#fffaf0'; g.strokeText(n.t, n.x, n.y); g.fillStyle = INK; g.fillText(n.t, n.x, n.y); }
  if (hero?.pos && !(Q && !small)) { const r = small ? 7 : 11; g.save(); g.translate(X(hero.pos.x), Y(hero.pos.z)); g.rotate(-(hero.yaw || 0)); g.beginPath(); g.moveTo(0, -r * 1.3); g.lineTo(r, r); g.lineTo(0, r * 0.4); g.lineTo(-r, r); g.closePath(); g.lineWidth = small ? 3.5 : 5; g.strokeStyle = '#fffaf0'; g.stroke(); g.fillStyle = '#e8394a'; g.fill(); g.restore(); }
}
// the part of the level worth looking at first: what he has seen
export function seenBox(map) {
  const Q = map.rooms; if (Q) { const b = Q.mapBounds(); return b; } const b = map.bounds, f = map.fog; if (!f) return b; let x0 = b.nx, x1 = -1, z0 = b.nz, z1 = -1; for (let i = 0; i < f.length; i++) if (f[i]) { const x = i % b.nx, z = (i / b.nx) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
  return x1 < 0 ? b : { x0: b.x0 + x0 * b.cell, x1: b.x0 + (x1 + 1) * b.cell, z0: b.z0 + z0 * b.cell, z1: b.z0 + (z1 + 1) * b.cell };
}
