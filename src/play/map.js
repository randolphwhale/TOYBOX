// ctx.map: the one map of a level. What he has seen of it, its pins, and the Wayposts he can travel between. It opens as a page of the journal
// (ui/hud/mapPage.js) and can stay in a corner of the screen (ui/hud/smallMap.js). With Map Rooms (the Exploration pieces) the rooms are drawn
// in place of the ground, and a room is seen when he has been in it.
//   on     cfg (core/map.js)     bounds     fog -> Uint8Array of seen cells, or null     seen(pos)     part() 0..1
//   reveal(metres | 'chests' | 'all')     pins() -> [{ kind, pos, label, icon? }]     posts() -> [{ key, label, pos?, level?, near }]
//   light(waypost) -> newly found?     lit(waypost)     mayTravel() -> null or why not     travel(post)     rev: goes up when it changes
// What he knows of a level never goes back when he dies, and is kept in the save (data.map: { level: { f, p: [wayposts] }, chests }).
import { asksForMap, mapBounds, mapOf } from '../core/map.js';
import { currentRoom, room as areaOf } from '../game/Areas.js';

const SIGHT = 15, POST = 'rpg_signpost';
const pack = (a) => { let s = ''; for (let i = 0; i < a.length; i += 6) { let v = 0; for (let k = 0; k < 6; k++) if (a[i + k]) v |= 1 << k; s += String.fromCharCode(48 + v); } return s; };
const unpack = (s, n) => { const a = new Uint8Array(n); for (let i = 0; i < n; i++) a[i] = ((s.charCodeAt((i / 6) | 0) - 48) >> (i % 6)) & 1; return a; };
export function createMap(ctx) {
  if (ctx.kits?.rpg) return null; // its own, until it goes
  const level = ctx.level || {}, cfg = mapOf(ctx.settings || level.settings, level), rooms = () => { const Q = ctx.kits?.quest; return Q?.cfg?.map !== false && Q?.rooms?.length && Q.drawMap ? Q : null; };
  const defOf = (t) => ctx.registry?.getDef?.(t) || null, on = cfg.on ?? (!!asksForMap({ ...level, settings: ctx.settings || level.settings }) || !!rooms());
  const here = (id = ctx.gameInfo?.levelId || level.name || 'level', l = level) => { let r = null; try { r = l.ext?.atlas ? currentRoom(l) : null; } catch (e) { /* one area */ } return r ? `${id}/${r}` : String(id); }, key = here(), mem = (ctx._mapMem ||= {});
  const store = () => { const d = ctx.save?.data || mem; return (d.map ||= {}); }, mine = () => (store()[key] ||= {});
  let box = null, fog = null, dirty = false, wait = 0, saveIn = 2, list = [], counted = -1;
  const touch = () => { M.rev++; }, keep = () => { if (!dirty || !fog) return; dirty = false; mine().f = `${box.nx}x${box.nz}:${pack(fog)}`; };
  const idOf = (e) => String(e.part?.$pid || e.part?.id || `${Math.round(e.pos.x)},${Math.round(e.pos.z)}`), postsIn = (k) => store()[k]?.p || [];
  const things = () => { const E = ctx.entities || []; if (E.length !== counted) { counted = E.length; list = E.filter((e) => e.isMapMarker || e.isWaypost || e.isChest || (e.isMember && !e.isPlayer)); } return list; };
  const M = {
    rewindSkip: true, on, cfg, key, level, rev: 0, get rooms() { return rooms(); }, get bounds() { return (box ||= mapBounds(level, defOf)); }, defOf,
    get fog() { if (!cfg.fog) return null; if (!fog) { const b = M.bounds, had = /^(\d+)x(\d+):(.*)$/s.exec(mine().f || ''); fog = had && +had[1] === b.nx && +had[2] === b.nz ? unpack(had[3], b.cells) : new Uint8Array(b.cells); } return fog; },
    seen(p) { const Q = rooms(); if (Q) return Q.knows(p); const f = M.fog; if (!f) return true; const b = M.bounds, x = Math.floor((p.x - b.x0) / b.cell), z = Math.floor((p.z - b.z0) / b.cell); return x >= 0 && z >= 0 && x < b.nx && z < b.nz && !!f[z * b.nx + x]; },
    part() { const Q = rooms(); if (Q) return Q.pct() / 100; const f = M.fog; return f ? f.reduce((a, v) => a + v, 0) / f.length : 1; },
    look(at, r) {
      const f = M.fog; if (!f || !at) return 0; const b = M.bounds, c = b.cell; let n = 0;
      for (let z = Math.max(0, Math.floor((at.z - r - b.z0) / c)); z <= Math.min(b.nz - 1, Math.floor((at.z + r - b.z0) / c)); z++) for (let x = Math.max(0, Math.floor((at.x - r - b.x0) / c)); x <= Math.min(b.nx - 1, Math.floor((at.x + r - b.x0) / c)); x++) {
        const i = z * b.nx + x; if (f[i] || Math.hypot(b.x0 + (x + 0.5) * c - at.x, b.z0 + (z + 0.5) * c - at.z) > r + c * 0.5) continue; f[i] = 1; n++;
      }
      if (n) { dirty = true; touch(); } return n;
    },
    reveal(v) { if (v === 'chests') { mine().c = 1; touch(); return; } const Q = rooms(); if (v === 'all') { Q?.revealArea('all'); if (M.fog) { M.fog.fill(1); dirty = true; touch(); } return; } if (Q && Q.room) Q.revealArea(Q.room.area); M.look(ctx.player?.pos, +v || 30); },
    pins() {
      const out = []; if (!on) return out; const step = ctx.quests?.targets?.() || []; for (const t of step) out.push({ kind: 'quest', pos: t.pos, label: t.label, always: true });
      for (const e of things()) { if (e.isWaypost && e.alive !== false && cfg.travel !== 'off') { const l = M.lit(e); if (l || M.seen(e.pos)) out.push({ kind: l ? 'post' : 'dark', pos: e.pos, label: e.label, always: l }); } else if (e.isMember && e.alive !== false) out.push({ kind: 'friend', pos: e.pos, label: e.displayName, always: true }); }
      if (!cfg.marks) return out;
      for (const e of ctx._npcHub?.npcs || []) if (e.alive !== false && e.rpgMarkerKind && M.seen(e.pos)) out.push({ kind: e.rpgMarkerKind === 'busy' ? 'busy' : e.rpgMarkerKind === 'ready' ? 'ready' : 'giver', pos: e.pos, label: e.displayName });
      const all = !!mine().c; for (const e of things()) { if (e.alive === false || e.inactive) continue; if (e.isMapMarker && e.showPin && M.seen(e.pos)) out.push({ kind: 'mark', icon: e.icon, pos: e.pos, label: e.label }); else if (e.isChest && !e.opened && (all || M.seen(e.pos))) out.push({ kind: 'chest', pos: e.pos, label: e.label, always: all }); }
      return out;
    },
    // ---- travel
    lit: (e) => postsIn(key).includes(idOf(e)), light(e) { const m = mine(), id = idOf(e); if ((m.p ||= []).includes(id)) return false; m.p.push(id); ctx.save?.touch?.(); touch(); return true; },
    atPost() { const p = ctx.player?.pos; return !!p && things().some((e) => e.isWaypost && e.pos.distanceTo(p) < 4.5); },
    posts() {
      if (!on || cfg.travel === 'off') return []; const p = ctx.player?.pos, out = things().filter((e) => e.isWaypost && e.alive !== false && M.lit(e)).map((e) => ({ key: idOf(e), label: e.label, pos: e.pos, yaw: e.yaw, near: !!p && e.pos.distanceTo(p) < 4.5 }));
      const R = ctx.gameInfo?.runner; if (R?.levelFor) for (const k of Object.keys(store())) { // those of the other levels of the game
        const [id, room] = k.split('/'); if (k === key || !postsIn(k).length || !R.levelExists?.(id) || !R.isUnlocked?.(id)) continue; const l = R.levelFor(id), parts = !room || currentRoom(l) === room ? l?.parts : areaOf(l, room)?.level?.parts;
        for (const q of parts || []) if (q?.type === POST && postsIn(k).includes(String(q.id))) out.push({ key: k + ':' + q.id, label: q.props?.name || 'Village Square', level: id, area: room || null, name: (room && room !== 'main' && areaOf(l, room)?.label) || R.levelName?.(id) || l.name, at: { pos: q.pos, yaw: ((+q.yaw || 0) * Math.PI) / 180 } });
      }
      return out;
    },
    mayTravel() { const p = ctx.player; if (!on || cfg.travel === 'off') return 'There is no travelling here'; if (!p || p.dead) return 'Not now'; if (p.mounted) return 'Get off first'; if (cfg.travel === 'post' && !M.atPost()) return 'Stand at a Waypost first'; return null; },
    travel(post) {
      const p = ctx.player; if (!post || M.mayTravel()) return false; const from = post.at || post, y = from.yaw || 0, q = Array.isArray(from.pos) ? { x: from.pos[0], y: from.pos[1], z: from.pos[2] } : from.pos, to = { x: q.x + Math.sin(y) * 1.8, y: q.y + 0.1, z: q.z + Math.cos(y) * 1.8 };
      if (post.level) return !!ctx.gameInfo.runner.travelTo('game:' + post.level, { ...(post.area ? { area: post.area, keepRun: post.level === ctx.gameInfo.levelId } : {}), spawn: { pos: [to.x, to.y, to.z], yaw: y } });
      const spot = p.pos.clone().set(to.x, to.y, to.z); ctx.particles?.burst?.('poof', p.pos.clone(), { count: 14 }); p.teleport(spot, y); ctx.particles?.burst?.('sparkle', spot.clone().setY(spot.y + 1), { count: 24 }); ctx.audio?.play?.('whoosh'); ctx.events?.emit?.('travel', { to: post.key }); return true;
    },
    update(dt) { if (!on) return; if ((wait -= dt) <= 0) { wait = 0.2; const p = ctx.player; if (p?.pos && !p.dead && cfg.fog && !rooms()) M.look(p.pos, SIGHT); } if ((saveIn -= dt) <= 0) { saveIn = 2; keep(); } },
    dispose: keep,
  };
  return M;
}
