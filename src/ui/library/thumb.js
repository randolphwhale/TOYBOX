// fx_share. Level pictures without WebGL: a top-down map drawn on a 2D canvas from the level JSON alone (works for imported
// levels whose franchise chunks are not loaded yet, and costs nothing to keep). Used by the import preview and the Library.
//   levelThumb(level, { w = 320, h = 180, registry?, key? }) -> data URL ('' without a DOM). Cached by key (or a cheap fingerprint).
const SKY = { day: ['#8fd3ff', '#d9f1ff'], sunset: ['#ff9a6b', '#ffd59e'], night: ['#1b2456', '#3a4a8c'], space: ['#0b0f2a', '#28225a'], neon: ['#2a0f4f', '#5b1f7a'], storm: ['#4a5470', '#8b95ad'], undersea: ['#0f5f86', '#3fb0c9'], nebula: ['#1a1240', '#4b2a7a'], dawn: ['#ffb3c7', '#ffe3c2'] };
const CAT = { land: '#6cc26f', water: '#47a8f5', items: '#ffc533', powerups: '#ff7ad1', characters: '#ff8f4d', logic: '#9b8cff', enemies: '#ef5a5a', contraptions: '#33c3b6', obstacles: '#a0703f', vehicles: '#5d7cff', decor: '#b7c48a' };
const cache = new Map();
const hasDom = () => typeof document !== 'undefined' && !!document.createElement && !document.__qaStub;
function fingerprint(level) { const p = level?.parts || []; let h = p.length * 31 + (level?.name?.length || 0); for (let i = 0; i < p.length; i += Math.max(1, p.length >> 6)) { const q = p[i]; h = (h * 33 + ((q.pos?.[0] || 0) * 7 + (q.pos?.[2] || 0) * 13) | 0) >>> 0; } return (level?.name || '') + ':' + h; }
export function levelThumb(level, o = {}) {
  if (!hasDom() || !level) return '';
  const w = o.w || 320, hgt = o.h || 180; const key = (o.key || fingerprint(level)) + `@${w}x${hgt}`;
  const hit = cache.get(key); if (hit) return hit;
  let url = '';
  try { url = draw(level, w, hgt, o.registry); } catch (e) { url = ''; }
  cache.set(key, url); if (cache.size > 160) cache.delete(cache.keys().next().value);
  return url;
}
function draw(level, w, hgt, reg) {
  const c = document.createElement('canvas'); c.width = w; c.height = hgt; const x = c.getContext('2d'); if (!x) return '';
  const sky = SKY[level.settings?.sky] || SKY.day;
  const g = x.createLinearGradient(0, 0, 0, hgt); g.addColorStop(0, sky[0]); g.addColorStop(1, sky[1]); x.fillStyle = g; x.fillRect(0, 0, w, hgt);
  const parts = (level.parts || []).filter((p) => Array.isArray(p.pos));
  if (!parts.length) return c.toDataURL('image/png');
  const info = parts.map((p) => {
    let d = null; try { d = reg?.getDef?.(p.type) || null; } catch (e) {}
    const s = d?.size || [1, 1, 1]; const sc = p.scale || [1, 1, 1];
    return { p, bw: Math.max(0.5, (s[0] || 1) * (sc[0] || 1)), bd: Math.max(0.5, (s[2] || 1) * (sc[2] || 1)), ht: (s[1] || 1) * (sc[1] || 1), cat: d?.category || guessCat(p.type) };
  });
  // frame the busy middle: ignore far outliers (backdrops, kill planes) using the 3rd..97th percentile
  const xs = info.map((i) => i.p.pos[0]).sort((a, b) => a - b), zs = info.map((i) => i.p.pos[2]).sort((a, b) => a - b);
  const q = (a, f) => a[Math.min(a.length - 1, Math.max(0, Math.floor(f * (a.length - 1))))];
  let x0 = q(xs, 0.03) - 3, x1 = q(xs, 0.97) + 3, z0 = q(zs, 0.03) - 3, z1 = q(zs, 0.97) + 3;
  const spanX = Math.max(10, x1 - x0), spanZ = Math.max(10, z1 - z0);
  const turn = spanZ > spanX * 1.2; const fx = turn ? spanZ : spanX, fz = turn ? spanX : spanZ;
  const k = Math.min((w - 14) / fx, (hgt - 14) / fz);
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  const toS = (px, pz) => { const dx = px - cx, dz = pz - cz; return turn ? [w / 2 + dz * k, hgt / 2 - dx * k] : [w / 2 + dx * k, hgt / 2 + dz * k]; };
  const ys = info.map((i) => i.p.pos[1] + i.ht); const ymin = Math.min(...ys), ymax = Math.max(...ys); const yr = Math.max(1, ymax - ymin);
  info.sort((a, b) => (a.p.pos[1] + a.ht) - (b.p.pos[1] + b.ht));
  x.save(); x.shadowColor = 'rgba(20,30,60,.28)'; x.shadowBlur = 4; x.shadowOffsetY = 1.5;
  for (const i of info) {
    if (i.cat === 'items' || i.cat === 'enemies' || i.cat === 'characters' || i.cat === 'powerups') continue;
    const [sx, sy] = toS(i.p.pos[0], i.p.pos[2]); const yaw = ((i.p.yaw || 0) + (i.p.rot | 0) * 90) * Math.PI / 180;
    const bw = i.bw * k, bd = i.bd * k; if (bw < 0.4 && bd < 0.4) continue;
    x.save(); x.translate(sx, sy); x.rotate((turn ? -Math.PI / 2 : 0) - yaw);
    x.fillStyle = shade(CAT[i.cat] || CAT.land, ((i.p.pos[1] + i.ht - ymin) / yr) * 0.45 - 0.12);
    const r = Math.min(4, bw / 3, bd / 3); roundRect(x, -bw / 2, -bd / 2, bw, bd, r); x.fill(); x.restore();
  }
  x.restore();
  for (const i of info) {
    if (!(i.cat === 'items' || i.cat === 'enemies' || i.cat === 'characters' || i.cat === 'powerups')) continue;
    const [sx, sy] = toS(i.p.pos[0], i.p.pos[2]); const r = Math.max(1.6, Math.min(4, 0.5 * k));
    x.fillStyle = CAT[i.cat]; x.beginPath(); x.arc(sx, sy, r, 0, Math.PI * 2); x.fill();
  }
  const mark = (type, col, glyph) => { const p = parts.find((q2) => q2.type === type || (type === 'goal' && /goal|finish/.test(q2.type))); if (!p) return; const [sx, sy] = toS(p.pos[0], p.pos[2]); x.fillStyle = '#fff'; x.beginPath(); x.arc(sx, sy, 7.5, 0, Math.PI * 2); x.fill(); x.fillStyle = col; x.beginPath(); x.arc(sx, sy, 5.5, 0, Math.PI * 2); x.fill(); x.fillStyle = '#fff'; x.font = '900 8px system-ui'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(glyph, sx, sy + 0.5); };
  mark('start', '#2fbf55', '▶'); mark('goal', '#f2a900', '★');
  try { return c.toDataURL('image/webp', 0.8); } catch (e) { return c.toDataURL('image/png'); }
}
function guessCat(t) { return /coin|gem|key|star|heart|pickup/.test(t) ? 'items' : /enemy|foe|boss|_bot\b/.test(t) ? 'enemies' : /water|lake|river|sea/.test(t) ? 'water' : /npc|pal|folk/.test(t) ? 'characters' : 'land'; }
function shade(hex, f) { const n = parseInt(hex.slice(1), 16); let r = n >> 16, g = (n >> 8) & 255, b = n & 255; if (f >= 0) { r += (255 - r) * f; g += (255 - g) * f; b += (255 - b) * f; } else { r *= 1 + f; g *= 1 + f; b *= 1 + f; } return `rgb(${r | 0},${g | 0},${b | 0})`; }
function roundRect(x, a, b, w, h, r) { x.beginPath(); x.moveTo(a + r, b); x.arcTo(a + w, b, a + w, b + h, r); x.arcTo(a + w, b + h, a, b + h, r); x.arcTo(a, b + h, a, b, r); x.arcTo(a, b, a + w, b, r); x.closePath(); }
