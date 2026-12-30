// Doors, entrances and exits. Every piece that leads somewhere says so in its definition:
//   doorway: { prop, front, top, blank, unset }
//     prop   the setting that holds where it leads ('target' unless it says otherwise)
//     front  how far in front of the piece (m, along its own +Z) somebody arriving there stands; 0 = on the spot
//     top    how high above its foot he stands (a pad)
//     blank  what "leads nowhere" is called for this piece (default 'Nowhere')
//     unset  what an older piece without the setting leads to (the Toy Box Portal: 'meadow')
// Where it leads is two settings, the same for every piece:
//   target    '' nowhere · '@here' this area · 'area:<id>' another area of this level · '<level id>' another level of this game
//             (older levels also hold 'game:<id>#name', 'area:<id>#name', saved levels and showcases: they keep working)
//   entrance  where he arrives: '' = where Lad starts · '<name>' = an Entrance · '@<piece id>' = another door
// Node-safe: levels are plain JSON, `defOf(type)` gives a definition.
import { partYaw, rotY } from '../core/math.js';
import { currentRoom, room } from './Areas.js';

export const HERE = '@here';
export const doorwayOf = (part, defOf) => defOf?.(part?.type)?.doorway || (part?.type === 'progress_door' ? { front: 2.6 } : null);
const text = (v) => (typeof v === 'string' ? v.trim() : '');

// -> { kind: 'none'|'here'|'area'|'level'|'outside', id, arrive }.  isLevel(id): is it a level of this game?
export function linkOf(part, defOf, isLevel = () => false) {
  const d = doorwayOf(part, defOf); if (!d) return null;
  const p = part.props || {}, raw = text(p[d.prop || 'target'] ?? d.unset), arrive = text(p.entrance);
  if (!raw) return { kind: 'none', id: '', arrive: '' };
  if (raw === HERE) return { kind: 'here', id: HERE, arrive };
  const a = /^area:([\w-]+)(?:#(.*))?$/.exec(raw); if (a) return { kind: 'area', id: a[1], arrive: text(a[2]) || arrive };
  const g = /^game:([^#\s]+)(?:#(.+))?$/.exec(raw); if (g) return { kind: 'level', id: g[1], arrive: arrive || text(g[2]) };
  return { kind: isLevel(raw) ? 'level' : 'outside', id: raw, arrive };
}
// the pieces of the area a level opens in
export function entryParts(level) {
  const a = level?.ext?.atlas; if (!a || !a.entry || a.entry === currentRoom(level)) return level?.parts || [];
  return room(level, a.entry)?.level?.parts || [];
}
// a door's name in a list: the maker's label, else what it is, numbered when there are several
export function doorName(part, parts, defOf) {
  const own = text(part.props?.label); if (own) return own;
  const base = defOf?.(part.type)?.label || 'Door', all = parts.filter((p) => p.type === part.type && !text(p.props?.label));
  return all.length > 1 ? `${base} ${all.indexOf(part) + 1}` : base;
}
// every place in `parts` where somebody can arrive -> [{ value, label, part }]
export function arrivals(parts, defOf, skip = null) {
  const out = [];
  for (const p of parts || []) {
    if (p.id === skip && skip != null) continue;
    if (p.type === 'entry_point') { const n = text(p.props?.name) || 'entrance'; if (!out.some((o) => o.value === n)) out.push({ value: n, label: n + ' (Entrance)', part: p }); }
    else if (doorwayOf(p, defOf)) out.push({ value: '@' + p.id, label: doorName(p, parts, defOf), part: p });
  }
  return out;
}
export function arrivalPart(parts, key, defOf) {
  const k = text(key); if (!k) return null;
  if (k[0] === '@') { const p = parts?.find((q) => q.id === k.slice(1)); if (p && doorwayOf(p, defOf)) return p; }
  return parts?.find((p) => p.type === 'entry_point' && (text(p.props?.name) || 'entrance') === k) || null;
}
// where he stands when he arrives at `part` -> { pos: [x, y, z], yaw }.  at: the piece as it is now (an entity), when it can move
export function arrivalPose(part, defOf, at = null) {
  const d = doorwayOf(part, defOf) || {}, yaw = at ? at.yaw : partYaw(part), s = part.scale || [1, 1, 1];
  const pos = at ? [at.pos.x, at.pos.y, at.pos.z] : part.pos, [x, z] = rotY(0, (d.front || 0) * (s[2] ?? 1), yaw);
  return { pos: [pos[0] + x, pos[1] + (d.top || 0) * (s[1] ?? 1) + 0.15, pos[2] + z], yaw };
}
// copied doors that lead to each other lead to each other's copies; a door copied into another level forgets a door it cannot find there
export function relinkCopies(parts, sameLevel, newId) {
  const ids = new Map(), old = new Set(parts.map((p) => p.id));
  for (const p of parts) if (p.props?.entrance?.[0] === '@' && Object.values(p.props).includes(HERE)) {
    const to = p.props.entrance.slice(1);
    if (old.has(to)) { if (!ids.has(to)) ids.set(to, newId()); p.props.entrance = '@' + ids.get(to); }
    else if (!sameLevel) p.props.entrance = '';
  }
  for (const p of parts) if (ids.has(p.id)) p.freshId = ids.get(p.id); // Editor.addParts gives every other copy its id
  return parts;
}
