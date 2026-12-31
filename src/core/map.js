// The map's settings, and what a level looks like from above.
//   settings.map = { on?, fog?, marks?, travel? }   on: true | false, nothing = when something here needs a map
//     fog: false = the whole level is there from the start    marks: false = no pins    travel: '' anywhere | 'post' at a Waypost | 'off'
// The one map in play: play/map.js. How it is drawn: ui/hud/mapDraw.js. The small map in the corner is a display (game/systemsList.js, "map").
import { oldRpg } from './oldRpg.js';
export const POSTS = ['waypost', 'rpg_signpost']; // the Waypost, and the one from the legacy library
export const TRAVEL = [['', 'From anywhere'], ['post', 'From one Waypost to another'], ['off', 'Off']];
export function cleanMap(m) {
  if (!m || typeof m !== 'object') return null; const o = {};
  for (const k of ['on', 'fog', 'marks']) if (typeof m[k] === 'boolean') o[k] = m[k]; if (TRAVEL.some(([k]) => k === m.travel)) o.travel = m.travel;
  return Object.keys(o).length ? o : null;
}
// what this level says, for a level whose settings are already merged. An older RPG level had these in ext.rpg
export function mapOf(settings, level) { const x = level?.ext?.rpg, old = x ? cleanMap({ on: x.map === false ? false : undefined, fog: x.fog }) : null, m = { ...old, ...cleanMap(settings?.map) }; return { on: m.on, fog: m.fog !== false, marks: m.marks !== false, travel: m.travel || '' }; }
// what here asks for a map, in words, or false
export function asksForMap(level) {
  const P = level?.parts || []; if (P.some((p) => POSTS.includes(p?.type))) return 'a Waypost is placed'; if (P.some((p) => /^(rpg_)?map_marker$/.test(p?.type) && p.props?.pin !== false)) return 'a Map Marker is placed';
  if (level?.settings?.systems?.map?.on === true) return 'the small map is on screen'; return oldRpg(level);
}
export const mapHere = (settings, level) => { const m = mapOf(settings, level); return m.on ?? !!asksForMap(level); };

const r2 = (part, size) => { const s = Array.isArray(part.scale) ? part.scale : [1, 1, 1]; return [Math.abs((size?.[0] || 2) * (+s[0] || 1)), Math.abs((size?.[1] || 1) * (+s[1] || 1)), Math.abs((size?.[2] || 2) * (+s[2] || 1))]; };
const SKIP = /^(start|checkpoint|territory|formation|entry_point|map_marker|rpg_(map_marker|level_zone|drop)|mv_room|vw_|md_|logic_|wave_|cam_|light_|sound_|music_|sky_)|_zone$|_volume$|trigger/;
const ROUND = /tree|bush|shrub|rock|boulder|planet|round|disc|disk|cylinder|pillar|column|barrel|dome|island|mushroom|pond|stump|flower|cactus|fountain|well|ring|wheel/;
// what lies on the ground here, lowest first: [{ x, z, y (its top), w, d, yaw, look: 'land' | 'water' | 'danger' | 'wall' | 'tree', round }]
export function footprints(level, defOf) {
  const out = [];
  for (const p of level?.parts || []) {
    if (!p || !Array.isArray(p.pos) || SKIP.test(p.type || '')) continue; const d = defOf(p.type); if (!d || p.props?.$look === 'invisible' || p.props?.$hidden) continue;
    const c = d.category, tree = /tree|bush|shrub/.test(p.type), wall = /house|wall|tower|gate|fence|castle|hut|cabin/.test(p.type); if (!['land', 'water', 'obstacles', 'contraptions'].includes(c) && !tree && !wall) continue;
    const [w, h, l] = r2(p, d.size); if (w < 0.7 && l < 0.7) continue;
    out.push({ x: +p.pos[0] || 0, z: +p.pos[2] || 0, y: (+p.pos[1] || 0) + h, w, d: l, yaw: ((+p.yaw || 0) * Math.PI) / 180 + ((+p.rot || 0) * Math.PI) / 2, look: c === 'water' || /water|pool|lake|pond|river/.test(p.type) ? 'water' : c === 'obstacles' ? 'danger' : tree ? 'tree' : wall ? 'wall' : 'land', round: ROUND.test(p.type) });
  }
  return out.sort((a, b) => a.y - b.y);
}
// the square the map covers, in cells that are found one by one: 4 m, larger in a huge level (at most 96 by 96)
export function mapBounds(level, defOf = () => null) {
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const p of level?.parts || []) { if (!Array.isArray(p?.pos)) continue; const [w, , l] = r2(p, defOf(p.type)?.size), r = Math.hypot(w, l) / 2; x0 = Math.min(x0, p.pos[0] - r); x1 = Math.max(x1, p.pos[0] + r); z0 = Math.min(z0, p.pos[2] - r); z1 = Math.max(z1, p.pos[2] + r); }
  if (!Number.isFinite(x0)) { x0 = -32; x1 = 32; z0 = -32; z1 = 32; } const pad = 6; x0 -= pad; x1 += pad; z0 -= pad; z1 += pad;
  let cell = 4; while ((x1 - x0) / cell > 96 || (z1 - z0) / cell > 96) cell *= 2; const nx = Math.max(1, Math.ceil((x1 - x0) / cell)), nz = Math.max(1, Math.ceil((z1 - z0) / cell));
  return { x0, z0, x1: x0 + nx * cell, z1: z0 + nz * cell, cell, nx, nz, cells: nx * nz };
}
