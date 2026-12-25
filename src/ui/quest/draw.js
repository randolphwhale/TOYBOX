// w4_quest: map drawing shared by the HUD minimap and the map screen. drawQuestMap(g, Q, view, o)
//   view = { cx, cz (world centre), scale (px per metre), w, h (canvas px) }; o = { mini, hero, focusArea, t }
//   Orientation: as seen from above facing +Z (the way the Start faces): +Z is up and +X is to the left, so the map matches
//   the hero's first view. Rooms stacked over / under the hero's level are drawn faint and first.
// Rooms: visited = filled in their area colour, mapped (map lectern) = outline + faint fill, unknown = not drawn. The hero's room
// gets a white border. Markers (items, gates, saves, warps, bosses) show only inside visited / mapped rooms, in their need colour.
import { FAMILY } from '../handheld/font.js';
import { QUEST_ICONS, needColor, needIcon, ABILITIES, KEY_ITEMS, MV_COLORS, hexCss, areaColor } from '../../parts/kit_quest.js';

const P2D = new Map();
const path = (id) => { if (typeof Path2D === 'undefined') return null; let p = P2D.get(id); if (!p) { p = new Path2D(QUEST_ICONS[id] || QUEST_ICONS.move); P2D.set(id, p); } return p; };
export function drawIcon(g, id, x, y, size, color, bg) {
  if (bg) { g.beginPath(); g.arc(x, y, size * 0.62, 0, Math.PI * 2); g.fillStyle = bg; g.fill(); g.lineWidth = Math.max(1, size * 0.08); g.strokeStyle = '#5b3a2b'; g.stroke(); }
  const p = path(id); if (!p) return;
  g.save(); g.translate(x - size * 0.4, y - size * 0.4); g.scale((size * 0.8) / 24, (size * 0.8) / 24); g.fillStyle = color; g.fill(p, 'evenodd'); g.restore();
}
const corners = (r) => { const c = Math.cos(r.yaw), s = Math.sin(r.yaw); return [[-r.hx, -r.hz], [r.hx, -r.hz], [r.hx, r.hz], [-r.hx, r.hz]].map(([x, z]) => [r.x + x * c + z * s, r.z - x * s + z * c]); };
export function markerStyle(Q, m) {
  switch (m.kind) {
    case 'ability': return { icon: ABILITIES[m.ability]?.icon || 'move', col: ABILITIES[m.ability]?.color ?? 0xffd23f, done: Q.isGot(m.id) || Q.has(m.ability) };
    case 'item': return { icon: KEY_ITEMS[m.item]?.icon || 'key', col: KEY_ITEMS[m.item]?.color ?? MV_COLORS.item, done: Q.isGot(m.id) };
    case 'heart': return { icon: 'heart', col: MV_COLORS.heart, done: Q.isGot(m.id) };
    case 'energy': return { icon: 'energy', col: MV_COLORS.energy, done: Q.isGot(m.id) };
    case 'shard': return { icon: 'shard', col: areaColor(m.area), done: Q.isGot(m.id) };
    case 'save': return { icon: 'save', col: MV_COLORS.save, done: false };
    case 'warp': return { icon: 'warp', col: MV_COLORS.warp, done: false, dim: !(Q.S.warps[Q.levelKey] || []).includes(m.id) };
    case 'map': return { icon: 'map', col: MV_COLORS.map, done: false };
    case 'gate': return { icon: needIcon(m.need), col: needColor(m.need), done: Q.isOpened(m.id), gate: true };
    case 'oneway': return { icon: 'oneway', col: 0x6fe0a0, done: Q.isOpened(m.id), gate: true };
    case 'lift': return { icon: 'lift', col: 0xffc61a, done: false };
    case 'boss': return { icon: 'boss', col: MV_COLORS.boss, done: Q.isBossDown(m.name) };
    default: return { icon: 'move', col: 0xffffff, done: false };
  }
}
export function drawQuestMap(g, Q, view, o = {}) {
  const { w, h, scale } = view; const W2 = w / 2, H2 = h / 2;
  const X = (x) => W2 - (x - view.cx) * scale, Y = (z) => H2 - (z - view.cz) * scale;
  g.clearRect(0, 0, w, h);
  // grid
  if (!o.mini) { g.strokeStyle = '#5b3a2b14'; g.lineWidth = 1; const step = 10 * scale; if (step > 8) { const ox = X(0) % step, oy = Y(0) % step; g.beginPath(); for (let x = ox; x < w; x += step) { g.moveTo(x, 0); g.lineTo(x, h); } for (let y = oy; y < h; y += step) { g.moveTo(0, y); g.lineTo(w, y); } g.stroke(); } }
  const t = o.t || 0;
  const hy = (Q.player || o.hero)?.pos?.y; const other = (r) => Number.isFinite(hy) && Number.isFinite(r.h) && (hy < r.y - 0.5 || hy > r.y + r.h + 0.5);
  const order = Q.rooms.filter((r) => other(r)).concat(Q.rooms.filter((r) => !other(r)));
  for (const r of order) {
    const vis = Q.isVisited(r.id), map = Q.isMapped(r.id); if (!vis && !map) continue; const far = other(r);
    const pts = corners(r); g.beginPath(); pts.forEach(([x, z], i) => (i ? g.lineTo(X(x), Y(z)) : g.moveTo(X(x), Y(z)))); g.closePath();
    const c = hexCss(r.color);
    g.globalAlpha = (vis ? (o.focusArea && o.focusArea !== r.area ? 0.45 : 0.85) : 0.18) * (far ? 0.4 : 1); g.fillStyle = c; g.fill(); g.globalAlpha = 1;
    g.lineWidth = r === Q.room ? Math.max(2, 3) : 1.5; g.strokeStyle = r === Q.room ? '#fffdf6' : vis ? '#5b3a2b' : c; if (!vis) g.setLineDash([5, 4]); g.stroke(); g.setLineDash([]);
    if (!o.mini && scale * Math.min(r.hx, r.hz) > 26) { g.font = `${Math.max(20, Math.min(26, scale * 2.4))}px "${FAMILY}", system-ui, sans-serif`; g.textAlign = 'center'; g.fillStyle = vis ? '#5b3a2b' : c; g.fillText(r.name, X(r.x), Y(r.z) - scale * r.hz + 21, scale * r.hx * 1.9); }
  }
  // markers
  const sz = o.mini ? 13 : Math.max(20, Math.min(30, scale * 2));
  for (const m of Q.markers) {
    if (m.room ? !Q.isMapped(m.room) : !Q.rooms.some((r) => Q.isVisited(r.id))) continue;
    const st = markerStyle(Q, m); if (st.done && !st.gate && m.kind !== 'boss') continue;
    if (o.mini && (m.kind === 'lift' || m.kind === 'oneway')) continue;
    const x = X(m.pos.x), y = Y(m.pos.z); if (x < -sz || y < -sz || x > w + sz || y > h + sz) continue;
    if (st.gate && st.done) { g.globalAlpha = 0.4; drawIcon(g, st.icon, x, y, sz * 0.8, '#ffffff', '#a48a78'); g.globalAlpha = 1; continue; }
    if (m.kind === 'boss' && st.done) { g.globalAlpha = 0.5; drawIcon(g, 'boss', x, y, sz, '#ffffff', '#a48a78'); g.globalAlpha = 1; continue; }
    g.globalAlpha = st.dim ? 0.45 : 1; drawIcon(g, st.icon, x, y, sz, '#ffffff', hexCss(st.col)); g.globalAlpha = 1;
    if (st.gate && !o.mini) { g.strokeStyle = '#5b3a2b88'; g.lineWidth = 1.5; g.beginPath(); g.arc(x, y, sz * 0.75, 0, Math.PI * 2); g.stroke(); }
  }
  // hero
  const p = Q.player || o.hero; if (p?.pos) {
    const x = X(p.pos.x), y = Y(p.pos.z), a = p.yaw || 0; const R = o.mini ? 6 : 9; const k = 1 + Math.sin(t * 6) * 0.12;
    g.save(); g.translate(x, y); g.rotate(-a); g.beginPath(); g.moveTo(0, -R * 1.4 * k); g.lineTo(R * k, R * k); g.lineTo(0, R * 0.45); g.lineTo(-R * k, R * k); g.closePath();
    g.fillStyle = '#ffffff'; g.fill(); g.lineWidth = 2; g.strokeStyle = '#c4283f'; g.stroke(); g.restore();
  }
}
// bounds of what is known (visited + mapped), or of everything when nothing is known yet
export function knownBounds(Q, area) {
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  const list = Q.rooms.filter((r) => (area ? r.area === area : Q.isMapped(r.id)));
  for (const r of list.length ? list : Q.rooms) for (const [x, z] of corners(r)) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
  if (!Number.isFinite(x0)) return { x0: -20, x1: 20, z0: -20, z1: 20 };
  return { x0, x1, z0, z1 };
}
