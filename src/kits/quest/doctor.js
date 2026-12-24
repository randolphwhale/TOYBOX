import { scheduleIssues } from '../../systems/calendar.js';
// w4_quest Reachability doctor: reads a level (no World needed) and walks its room graph the way a player would, collecting
// abilities, key items, upgrades and boss defeats as they become reachable. reachability(level, {baseOf}) -> report:
//   { ok, rooms, reached, issues: [{sev: 'error'|'warn'|'tip', code, text, ids: [part ids], room}], route: [{room, area, gets: [text]}],
//     abilities: {id: {placed, reachable, order}}, counts {...} }
// Model: mv_room parts are the nodes. Two rooms are linked when their boxes touch or overlap (1.5 m slack). A gate standing where two
// rooms meet guards that link with its need (Ability Gate need, Cracked Floor = Anvil Drop, Rush Panel = Comet Dash, Phase Veil =
// Veilstep, Mini Tunnel = Pocket Charm, Undertow = Tidefins, Hidden Ledge = Truesight). A room's own "Needs" guards every way in.
// Shortcut Doors pass from their front room to the back room, and back only once the front side has been reached.
// Checks: rooms / items nobody can reach, a gate that needs an ability whose only shrine lies behind that same need (softlock),
// needs nothing in the level can satisfy (no shrine / key / boss of that name), one-way traps (no way back to the start or a save
// lantern), gates that guard nothing the doctor can see (inside one room), ability shrines placed twice, no Start, no rooms.
import { ABILITIES, KEY_ITEMS, ROOM_SIZE, parseNeed, termLabel, norm, getAbility } from '../../parts/kit_quest.js';
import { registry } from '../../registry.js';

const FLOOR_GATES = new Set(['mv_crack_floor']); // gates that sit between stacked rooms; every other gate stands in a wall
const NEED_OF = { mv_crack_floor: 'ability:ground_pound', mv_rush_panel: 'ability:dash', mv_phase_veil: 'ability:phase', mv_mini_tunnel: 'ability:shrink', mv_undertow: 'ability:swim', mv_hidden_ledge: 'ability:reveal' };
const P = (p) => ({ x: +p.pos?.[0] || 0, y: +p.pos?.[1] || 0, z: +p.pos?.[2] || 0 });
const yawOf = (p) => ((+p.yaw || 0) * Math.PI) / 180 + ((+p.rot || 0) * Math.PI) / 2;

export function reachability(level, o = {}) {
  const parts = Array.isArray(level?.parts) ? level.parts : [];
  const baseOf = o.baseOf || ((t) => { try { return registry.getDef?.(t)?.questBase || t; } catch (e) { return t; } });
  const cfg = (level?.ext && typeof level.ext.quest === 'object' && level.ext.quest) || {};
  const issues = []; const add = (sev, code, text, ids = [], room = null) => issues.push({ sev, code, text, ids: ids.filter(Boolean).map(String), room });
  // ---- rooms
  const rooms = [];
  for (const p of parts) {
    if (p?.type !== 'mv_room' && p?.type !== 'vw_room_zone') continue; const size = p.type === 'mv_room' ? ROOM_SIZE : [20, 8, 14]; const s = Array.isArray(p.scale) ? p.scale : [1, 1, 1]; const c = P(p); const pr = p.props || {};
    const r = { id: String(p.id), name: String(pr.name || ''), area: String(pr.area || '').trim() || 'Area', ...c, yaw: yawOf(p), hx: size[0] * Math.abs(+s[0] || 1) / 2, h: size[1] * Math.abs(+s[1] || 1), hz: size[2] * Math.abs(+s[2] || 1) / 2, needs: String(pr.needs || '') };
    const cs = Math.cos(r.yaw), sn = Math.sin(r.yaw); const ex = Math.abs(r.hx * cs) + Math.abs(r.hz * sn), ez = Math.abs(r.hx * sn) + Math.abs(r.hz * cs);
    r.box = { x0: r.x - ex, x1: r.x + ex, z0: r.z - ez, z1: r.z + ez, y0: r.y - 2, y1: r.y + r.h }; rooms.push(r);
  }
  const an = {}; for (const r of rooms) { an[r.area] = (an[r.area] || 0) + 1; if (!r.name) r.name = r.area + ' ' + an[r.area]; }
  const start = parts.find((p) => p?.type === 'start');
  const report = { ok: true, rooms: rooms.length, reached: 0, issues, route: [], abilities: {}, counts: {} };
  if (!start) add('error', 'nostart', 'The level has no Lad: the doctor walks from where he starts.');
  if (!rooms.length) { add('tip', 'norooms', 'Add Map Room volumes (Quest panel ▸ Wizard ▸ Add room) over your rooms: the auto-map uses them, and the doctor needs them to follow gates between rooms.'); }
  const inside = (r, q, pad = 0) => { const dx = q.x - r.x, dz = q.z - r.z, c = Math.cos(r.yaw), s = Math.sin(r.yaw); const lx = dx * c - dz * s, lz = dx * s + dz * c; return Math.abs(lx) <= r.hx + pad && Math.abs(lz) <= r.hz + pad && q.y >= r.y - 2 - pad && q.y <= r.y + r.h + pad; };
  const roomsAt = (q, pad) => rooms.filter((r) => inside(r, q, pad));
  const homeOf = (q) => { const l = roomsAt(q, 0.5); if (!l.length) return roomsAt(q, 4).sort((a, b) => a.hx * a.hz - b.hx * b.hz)[0] || null; return l.sort((a, b) => a.hx * a.hz * a.h - b.hx * b.hz * b.h)[0]; };
  // how two rooms meet: 'side' (walls touch, assumed to have an opening), 'stack' (one sits on the other: the floor is
  // assumed solid, so they link only through a connector between them: a gate such as a cracked floor, a lift, an updraft)
  const ov = (a0, a1, b0, b1) => Math.min(a1, b1) - Math.max(a0, b0);
  const contact = (a, b, m = 1.5) => {
    const xo = ov(a.box.x0, a.box.x1, b.box.x0, b.box.x1), zo = ov(a.box.z0, a.box.z1, b.box.z0, b.box.z1), yo = ov(a.y, a.y + a.h, b.y, b.y + b.h);
    if (xo < -m || zo < -m || yo < -m || (xo <= 0 && zo <= 0)) return null;
    if (xo > 0.5 && zo > 0.5) return yo > 0.5 ? 'side' : 'stack';
    return yo > 0.5 ? 'side' : null;
  };
  // ---- edges
  const edges = new Map(); // key a|b -> {a, b, needs: [need strings], oneway: {from, to, id} | null, gates: [ids]}
  const ek = (a, b) => (a.id < b.id ? a.id + '|' + b.id : b.id + '|' + a.id);
  for (let i = 0; i < rooms.length; i++) for (let j = i + 1; j < rooms.length; j++) { const c = contact(rooms[i], rooms[j]); if (c) edges.set(ek(rooms[i], rooms[j]), { a: rooms[i], b: rooms[j], needs: [], oneway: null, gates: [], stack: c === 'stack', linked: c !== 'stack' }); }
  const items = []; // {kind, id, part, room, label}
  const bosses = []; const gatesInside = []; const placedAb = {};
  for (const p of parts) {
    if (!p?.type || p.type === 'mv_room') continue; const base = baseOf(p.type); const q = P(p); const pr = p.props || {};
    if (base === 'mv_ability_shrine') { const id = norm(pr.ability || 'double_jump'); items.push({ kind: 'ability', id, part: p, room: homeOf(q) }); (placedAb[id] ||= []).push(String(p.id)); continue; }
    if (base === 'mv_key_item') { items.push({ kind: 'item', id: norm(pr.item || 'brass_key'), part: p, room: homeOf(q) }); continue; }
    if (base === 'mv_heart_vessel' || base === 'mv_energy_cell') { items.push({ kind: 'upgrade', id: base === 'mv_heart_vessel' ? 'heart' : 'energy', part: p, room: homeOf(q) }); continue; }
    if (base === 'mv_shard') { const r = homeOf(q); items.push({ kind: 'shard', id: String(pr.area || '').trim() || r?.area || 'Area', part: p, room: r }); continue; }
    const def = (() => { try { return registry.getDef?.(p.type); } catch (e) { return null; } })();
    if (p.type === 'boss_core' || def?.boss || (def?.tags || []).includes('boss')) { bosses.push({ name: String(pr.name || def?.label || 'boss'), part: p, room: homeOf(q) }); continue; }
    if (base === 'mv_save_station' || base === 'mv_warp_gate') { items.push({ kind: base === 'mv_save_station' ? 'save' : 'warp', id: String(p.id), part: p, room: homeOf(q) }); continue; }
    const need = base === 'mv_gate' ? String(pr.need ?? 'ability:double_jump') : NEED_OF[base];
    if (base === 'mv_elevator' || base === 'mv_updraft') { const ext = base === 'mv_elevator' ? Math.max(1, +pr.rise || 8) : Math.max(2, +pr.height || 10); const lo = rooms.filter((r) => inside(r, q, 1.6)), hi = rooms.filter((r) => inside(r, { ...q, y: q.y + ext }, 1.6)); for (const a of lo) for (const b of hi) { const e = a !== b && edges.get(ek(a, b)); if (e) e.linked = true; } continue; }
    if (need == null && base !== 'mv_oneway_door') continue;
    // which link does it guard? the rooms whose padded box holds it
    const near = rooms.filter((r) => inside(r, q, base === 'mv_undertow' ? 3 : 1.6));
    let guarded = 0;
    for (let i = 0; i < near.length; i++) for (let j = i + 1; j < near.length; j++) {
      const e = edges.get(ek(near[i], near[j])); if (!e || e.stack !== FLOOR_GATES.has(base)) continue; guarded++; e.linked = true;
      if (base === 'mv_oneway_door') { const y = yawOf(p); const f = { x: q.x + Math.sin(y) * 2.2, y: q.y + 1, z: q.z + Math.cos(y) * 2.2 }; const front = inside(e.a, f, 0) && !inside(e.b, f, 0) ? e.a : inside(e.b, f, 0) && !inside(e.a, f, 0) ? e.b : null; if (front) e.oneway = { from: front, to: front === e.a ? e.b : e.a, id: String(p.id) }; }
      else { e.needs.push(need); e.gates.push(String(p.id)); }
    }
    if (!guarded && base !== 'mv_hidden_ledge' && rooms.length) gatesInside.push({ part: p, need, room: homeOf(q) });
    for (const t of parseNeed(need || '').flat()) {
      if (t.kind === 'item' && !parts.some((x) => baseOf(x?.type) === 'mv_key_item' && norm(x.props?.item || 'brass_key') === t.id)) add('error', 'nokey', `${labelOf(p)} needs ${termLabel(t)}, but no ${termLabel(t)} is placed in the level.`, [p.id]);
      if (t.kind === 'ability' && !ABILITIES[t.id]) add('warn', 'unknownability', `${labelOf(p)} needs an unknown ability "${t.id}".`, [p.id]);
    }
  }
  for (const [id, ids] of Object.entries(placedAb)) if (ids.length > 1) add('tip', 'dupability', `${getAbility(id)?.label || id} has ${ids.length} shrines: only the first one found matters.`, ids);
  // ---- walk
  const startAb = (Array.isArray(cfg.abilities) ? cfg.abilities : String(cfg.abilities || '').split(',')).map(norm).filter(Boolean);
  const S = { ab: new Set(startAb), items: new Set(), bosses: new Set(), up: 0, shards: { ...o.shards }, flags: true };
  const termOk = (t, st = S) => {
    switch (t.kind) {
      case 'ability': return st.ab.has(t.id);
      case 'item': return st.items.has(t.id);
      case 'boss': { const n = norm(t.id); return st.bosses.has(n); }
      case 'shards': { const [a, n] = String(t.id).includes(':') ? String(t.id).split(':') : ['', t.id]; const have = a ? (st.shards[a.trim()] || 0) : Object.values(st.shards).reduce((x, y) => x + y, 0); return have >= (+n || 1); }
      case 'upgrades': return st.up >= (+t.id || 1);
      default: return true; // flags, suits, moves: depend on rules / suits the doctor cannot see
    }
  };
  const needOk = (need, st = S) => { const g = parseNeed(need); return !g.length || g.some((grp) => grp.every((t) => termOk(t, st))); };
  const edgeOk = (e, from, to, st, reached) => {
    if (!e.needs.every((n) => needOk(n, st))) return false;
    if (to.needs && !needOk(to.needs, st)) return false;
    if (e.oneway && e.oneway.to === from && !reached.has(e.oneway.from.id)) return false; // entering from the back: only once opened from the front
    return true;
  };
  for (const [k, e] of edges) if (!e.linked) edges.delete(k); // stacked rooms with nothing between them
  const adj = new Map(rooms.map((r) => [r.id, []])); for (const e of edges.values()) { adj.get(e.a.id).push([e, e.b]); adj.get(e.b.id).push([e, e.a]); }
  const startRoom = start ? homeOf(P(start)) : null;
  if (start && rooms.length && !startRoom) add('warn', 'startoutside', 'The Start is not inside any Map Room: the doctor starts from the nearest room.', [start.id]);
  const startR = startRoom || rooms[0] || null;
  const reached = new Set(); const order = [];
  const flood = (st, set, from) => { const q = [...from]; while (q.length) { const r = q.shift(); for (const [e, n] of adj.get(r.id) || []) { if (set.has(n.id)) continue; if (!edgeOk(e, r, n, st, set)) continue; set.add(n.id); q.push(n); } } };
  const taken = new Set(); const rById = new Map(rooms.map((r) => [r.id, r]));
  if (startR) { reached.add(startR.id); order.push(startR.id); }
  let guard = 0, changed = true;
  while (changed && guard++ < 200) {
    changed = false;
    const before = reached.size; flood(S, reached, [...reached].map((id) => rById.get(id)));
    for (const id of reached) if (!order.includes(id)) order.push(id);
    if (reached.size !== before) changed = true;
    const gets = new Map();
    const free = !rooms.length; // no rooms: everything counts as reachable
    for (const it of items) {
      if (taken.has(it)) continue; if (!free && !(it.room && reached.has(it.room.id))) continue;
      taken.add(it); changed = true; const g = gets.get(it.room?.id || '*') || []; gets.set(it.room?.id || '*', g);
      if (it.kind === 'ability') { if (!S.ab.has(it.id)) { S.ab.add(it.id); g.push(getAbility(it.id)?.label || it.id); } }
      else if (it.kind === 'item') { S.items.add(it.id); g.push(KEY_ITEMS[it.id]?.label || it.id); }
      else if (it.kind === 'upgrade') { S.up++; } else if (it.kind === 'shard') { S.shards[it.id] = (S.shards[it.id] || 0) + 1; }
    }
    for (const b of bosses) { if (taken.has(b)) continue; if (!free && !(b.room && reached.has(b.room.id))) continue; taken.add(b); changed = true; S.bosses.add(norm(b.name)); S.bosses.add('boss'); const g = gets.get(b.room?.id || '*') || []; gets.set(b.room?.id || '*', g); g.push('defeat ' + b.name); }
    for (const [rid, g] of gets) if (g.length) { const r = rById.get(rid); report.route.push({ room: r?.name || 'the level', area: r?.area || '', gets: g }); }
  }
  report.reached = reached.size;
  // ---- results
  for (const r of rooms) if (!reached.has(r.id)) {
    const its = items.filter((i) => i.room === r && ['ability', 'item', 'upgrade', 'shard'].includes(i.kind));
    const blockers = [...(adj.get(r.id) || [])].filter(([e, n]) => reached.has(n.id)).map(([e]) => [...e.needs, r.needs].filter(Boolean)).flat();
    const why = blockers.length ? ' Blocked by: ' + [...new Set(blockers.map((n) => parseNeed(n).map((g) => g.map(termLabel).join(' + ')).join(' or ')))].join('; ') + '.' : (adj.get(r.id) || []).length ? '' : ' It touches no other room (rooms must touch or overlap to connect).';
    add(its.length ? 'error' : 'warn', 'unreachable', `${r.name} can never be reached${its.length ? ` (${its.length} item${its.length > 1 ? 's' : ''} inside)` : ''}.${why}`, its.map((i) => i.part.id), r.id);
  }
  // softlocks: an ability needed to reach its own shrine
  for (const [id, ids] of Object.entries(placedAb)) {
    const it = items.find((i) => i.kind === 'ability' && i.id === id); const ok = it && taken.has(it);
    report.abilities[id] = { placed: ids.length, reachable: !!ok, order: [...S.ab].indexOf(id) };
    if (ok || !it?.room) continue;
    const st2 = { ...S, ab: new Set([...S.ab, id]) }; const set2 = new Set(reached); flood(st2, set2, [...reached].map((x) => rById.get(x)));
    if (set2.has(it.room.id)) add('error', 'softlock', `Softlock: the ${getAbility(id)?.label || id} shrine sits behind a gate that needs ${getAbility(id)?.label || id} itself. Move the shrine before its gate, or give another way in.`, ids, it.room.id);
  }
  // needs nothing satisfies
  const allNeeds = new Map();
  for (const e of edges.values()) for (let i = 0; i < e.needs.length; i++) allNeeds.set(e.gates[i], e.needs[i]);
  for (const g of gatesInside) allNeeds.set(String(g.part.id), g.need || '');
  for (const r of rooms) if (r.needs) allNeeds.set(r.id, r.needs);
  for (const [pid, need] of allNeeds) for (const grp of parseNeed(need)) for (const t of grp) {
    if (t.kind === 'ability' && !placedAb[t.id] && !startAb.includes(t.id)) add('error', 'noshrine', `${labelOfId(parts, pid, rooms)} needs ${termLabel(t)}, but no ${termLabel(t)} shrine is placed (and the hero does not start with it).`, [pid]);
    if (t.kind === 'boss' && !bosses.some((b) => { const a = norm(b.name), n = norm(t.id); return a === n || n === 'boss'; })) add('error', 'noboss', `${labelOfId(parts, pid, rooms)} needs "${t.id}" defeated, but no boss of that name is placed.`, [pid]);
    if (t.kind === 'calendar') {
      const warnings = scheduleIssues(t.id, level);
      for (const msg of warnings) add('warn', 'calendar', labelOfId(parts, pid, rooms) + ' • ' + msg, [pid]);
      if (!warnings.length) add('tip', 'calendar', 'Visit ' + labelOfId(parts, pid, rooms) + ' during ' + t.id + '. Check the return route or provide an alternate key.', [pid]);
    }
    if (t.kind === 'flag') add('tip', 'flag', `${labelOfId(parts, pid, rooms)} opens on the rule flag "${t.id}": make sure a rule sets it.`, [pid]);
  }
  for (const g of gatesInside) add('tip', 'inside', `${labelOf(g.part)} stands inside ${g.room?.name || 'no room'}, not where two rooms meet, so the doctor cannot tell what it guards. Split the room at the gate.`, [g.part.id], g.room?.id);
  // one-way traps: from each reached room, with everything collected, can the hero get back to the start or a save lantern?
  if (startR) {
    const saves = new Set(items.filter((i) => (i.kind === 'save' || i.kind === 'warp') && i.room).map((i) => i.room.id)); saves.add(startR.id);
    for (const rid of reached) {
      if (saves.has(rid)) continue; const r = rById.get(rid); const set = new Set([rid]); flood(S, set, [r]);
      if (![...set].some((x) => saves.has(x))) add('warn', 'trap', `One-way trap: once in ${r.name} the hero cannot get back to the start or a save lantern${reached.size > 1 ? ' (check drops and Shortcut Doors)' : ''}.`, [], rid);
    }
  }
  report.counts = { rooms: rooms.length, reached: reached.size, items: items.filter((i) => ['ability', 'item', 'upgrade', 'shard'].includes(i.kind)).length, reachableItems: [...taken].filter((i) => i.kind && ['ability', 'item', 'upgrade', 'shard'].includes(i.kind)).length, abilities: Object.keys(placedAb).length, gates: allNeeds.size, bosses: bosses.length };
  report.ok = !issues.some((i) => i.sev === 'error');
  report.order = [...S.ab];
  return report;
}
function labelOf(p) { const pr = p?.props || {}; const n = String(pr.name || '').trim(); let def = null; try { def = registry.getDef?.(p.type); } catch (e) {} return (n ? `"${n}"` : 'A ' + (def?.label || p?.type || 'gate')) + ''; }
function labelOfId(parts, id, rooms) { const p = parts.find((x) => String(x?.id) === String(id)); if (p) return labelOf(p); const r = rooms.find((x) => x.id === String(id)); return r ? 'Room ' + r.name : 'Something'; }
