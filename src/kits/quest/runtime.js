import { divePressed, consumeDive } from '../../input/diveButton.js';
import { matchesSchedule } from '../../systems/calendar.js';
// w4_quest runtime: ctx.kits.quest (API in ./index.js). One service per World build: progress state (abilities, items, upgrades,
// shards, rooms, bosses, opened gates, warps), the hero layer (ability tuning + unlocked moves, energy, Comet Dash, Snaplash zips,
// Pocket Charm shrink, deep-water drag-back), room tracking for the auto-map (+ side-view rooms), the HUD and the map screen.
// Progress lives in ctx.save.data.quest inside a game; otherwise in memory per World (restarts keep it, a new test play starts fresh).
import * as THREE from 'three';
import { ABILITIES, KEY_ITEMS, GATED_MOVES, parseNeed, termLabel, needLabel, norm, ROOM_SIZE, areaColor, getAbility } from '../../parts/kit_quest.js';
import { createPart } from './parts.js';
import { createQuestHud } from '../../ui/quest/hud.js';
import { openWarpMenu } from '../../ui/quest/map.js';
import { drawQuestMap, knownBounds } from '../../ui/quest/draw.js';

const MEM = new WeakMap(); // World -> state (outside a game)
const _v = new THREE.Vector3(), _w = new THREE.Vector3();
export const emptyQuestState = () => ({ v: 1, abilities: [], items: {}, hearts: 0, energy: 0, got: [], shards: {}, rooms: {}, mapped: {}, bosses: [], opened: {}, warps: {}, lastSave: null, shrunk: false });
const DASH_SPEED = 17, DASH_TIME = 0.24, ZIP_SPEED = 24, SHRINK_SCALE = 0.42, SHRINK_HOLD = 0.6, AUTO_CELL = 20;

export function createQuest(ctx, world) {
  const level = ctx.level || world?.level || {};
  const parts = Array.isArray(level.parts) ? level.parts : [];
  const cfg = (level.ext && typeof level.ext.quest === 'object' && level.ext.quest) || {};
  const levelKey = String(ctx.gameInfo?.levelId || ctx.gameInfo?.level?.id || level.id || level.name || 'level');
  const inGame = !!ctx.save?.active;
  let S;
  if (inGame) { const d = ctx.save.data; S = d.quest && typeof d.quest === 'object' ? d.quest : (d.quest = emptyQuestState()); }
  else { const key = world || ctx; S = MEM.get(key); if (!S) { S = emptyQuestState(); MEM.set(key, S); } }
  for (const [k, v] of Object.entries(emptyQuestState())) if (S[k] === undefined) S[k] = structuredClone(v);
  const startAb = (Array.isArray(cfg.abilities) ? cfg.abilities : String(cfg.abilities || '').split(',')).map(norm).filter(Boolean);
  const offs = [];
  const on = (name, fn) => { try { const off = ctx.events?.on?.(name, fn); offs.push(typeof off === 'function' ? off : () => { try { ctx.events?.off?.(name, fn); } catch (e) {} }); } catch (e) {} };
  const emit = (kind, detail = {}) => { try { ctx.events?.emit?.('quest', { kind, ...detail }); } catch (e) {} };
  const fire = (trigger, payload = {}) => { try { ctx.rules?.fire?.(trigger, payload); } catch (e) {} };
  const sfx = (name, o) => { try { ctx.audio?.play?.(name, { volume: 0.7, ...(o || {}) }); } catch (e) {} };
  const toast = (t) => { try { ctx.game?.toast?.(t); } catch (e) {} };
  const commit = () => { if (inGame) { try { ctx.save.commit?.(); } catch (e) {} } };
  const gotKey = (id) => levelKey + ':' + id;

  // ------------------------------------------------------------------------------------------------ rooms (auto-map)
  const rooms = [];
  for (const p of parts) {
    if (p?.type !== 'mv_room' && p?.type !== 'vw_room_zone') continue;
    const size = p.type === 'mv_room' ? ROOM_SIZE : [20, 8, 14];
    const s = Array.isArray(p.scale) ? p.scale : [1, 1, 1]; const pr = p.props || {};
    const yaw = ((+p.yaw || 0) * Math.PI) / 180 + ((+p.rot || 0) * Math.PI) / 2;
    rooms.push({ id: String(p.id), name: String(pr.name || ''), area: String(pr.area || '').trim() || 'Area', color: pr.color ? new THREE.Color(String(pr.color)).getHex() : null,
      x: +p.pos[0] || 0, y: +p.pos[1] || 0, z: +p.pos[2] || 0, yaw, hx: size[0] * Math.abs(+s[0] || 1) / 2, h: size[1] * Math.abs(+s[1] || 1), hz: size[2] * Math.abs(+s[2] || 1) / 2,
      needs: String(pr.needs || ''), view: pr.view === 'side' ? 'side' : 'free', sideYaw: Number.isFinite(+pr.sideYaw) ? +pr.sideYaw : 90, auto: false });
  }
  if (!rooms.length) autoRooms(parts, rooms);
  const areaN = {}; for (const r of rooms) { areaN[r.area] = (areaN[r.area] || 0) + 1; if (!r.name) r.name = r.area + ' ' + areaN[r.area]; if (r.color == null) r.color = areaColor(r.area); }
  const roomById = new Map(rooms.map((r) => [r.id, r]));
  const inRoom = (r, p, pad = 0) => { const dx = p.x - r.x, dz = p.z - r.z, c = Math.cos(r.yaw), s = Math.sin(r.yaw); const lx = dx * c - dz * s, lz = dx * s + dz * c; return Math.abs(lx) <= r.hx + pad && Math.abs(lz) <= r.hz + pad && p.y >= r.y - 2 - pad && p.y <= r.y + r.h + pad; };
  const roomAt = (p, pad = 0) => { let best = null, bv = Infinity; for (const r of rooms) if (inRoom(r, p, pad)) { const v = r.hx * r.hz * r.h; if (v < bv) { bv = v; best = r; } } return best; };
  const visited = (S.rooms[levelKey] ||= []), mapped = (S.mapped[levelKey] ||= []);
  // items + gates of the level (static list: the map shows them for mapped rooms before their entities ever ran)
  const MARK_TYPES = { mv_ability_shrine: 'ability', mv_key_item: 'item', mv_heart_vessel: 'heart', mv_energy_cell: 'energy', mv_shard: 'shard', mv_save_station: 'save', mv_warp_gate: 'warp', mv_map_station: 'map' };
  const markers = [];
  const baseOf = (type) => { const d = ctx.registry?.getDef?.(type); return d?.questBase || type; };
  for (const p of parts) {
    if (!p?.type?.startsWith?.('mv_') || p.type === 'mv_room') continue;
    const base = baseOf(p.type); const pos = { x: +p.pos[0] || 0, y: +p.pos[1] || 0, z: +p.pos[2] || 0 };
    const r = roomAt(pos, 0.5); const pr = p.props || {};
    let kind = MARK_TYPES[base] || null, need = '';
    if (!kind) { if (base === 'mv_gate') { kind = 'gate'; need = String(pr.need ?? 'ability:double_jump'); } else if (base === 'mv_crack_floor') { kind = 'gate'; need = 'ability:ground_pound'; } else if (base === 'mv_rush_panel') { kind = 'gate'; need = 'ability:dash'; }
      else if (base === 'mv_phase_veil') { kind = 'gate'; need = 'ability:phase'; } else if (base === 'mv_mini_tunnel') { kind = 'gate'; need = 'ability:shrink'; } else if (base === 'mv_undertow') { kind = 'gate'; need = 'ability:swim'; }
      else if (base === 'mv_hidden_ledge') { kind = 'gate'; need = 'ability:reveal'; } else if (base === 'mv_oneway_door') kind = 'oneway'; else if (base === 'mv_elevator') kind = 'lift'; }
    if (!kind) continue;
    markers.push({ id: String(p.id), type: p.type, base, kind, need, pos, room: r?.id || null, area: kind === 'shard' ? String(pr.area || '').trim() || r?.area || 'Area' : r?.area || 'Area',
      ability: base === 'mv_ability_shrine' ? norm(pr.ability || 'double_jump') : '', item: base === 'mv_key_item' ? norm(pr.item || 'brass_key') : '', name: String(pr.name || ''), persist: pr.persist !== false });
  }
  for (const b of parts) if (b?.type === 'boss_core' || /boss/.test(String(ctx.registry?.getDef?.(b?.type)?.tags || ''))) {
    if (!b?.pos) continue; const pos = { x: +b.pos[0] || 0, y: +b.pos[1] || 0, z: +b.pos[2] || 0 }; const r = roomAt(pos, 0.5);
    markers.push({ id: String(b.id), type: b.type, base: b.type, kind: 'boss', need: '', pos, room: r?.id || null, area: r?.area || 'Area', name: String(b.props?.name || 'Boss') });
  }
  const COLLECT = new Set(['ability', 'item', 'heart', 'energy', 'shard']);

  const vessels = () => ctx.effects?.set('quest:hearts', [{ id: 'hearts', value: S.hearts }]);
  // ------------------------------------------------------------------------------------------------ the service
  const Q = {
    id: 'quest', ctx, world, S, cfg, levelKey, inGame, rooms, roomById, markers, room: null, area: null, disposed: false,
    anchors: new Set(), gates: new Set(), tunnels: new Set(), undertows: new Set(), entities: new Set(),
    energy: { cur: 0, max: 0 }, dashT: 0, dashing: false, zip: null, hint: null, _hintT: 0, version: 0,
    get player() { const p = ctx.player; return p && p.pos && !p.dead ? p : null; },
    create(part, c) { try { return createPart(part, c || ctx, Q); } catch (e) { console.error('[quest] create ' + part?.type, e); return undefined; } },
    // ---- abilities
    has(id) { id = norm(id); return S.abilities.includes(id) || startAb.includes(id) || !!ctx.effects?.has('ability:' + id); }, // found, there from the start, or lent by clothes or a rule
    owned() { return [...new Set([...startAb, ...S.abilities, ...Object.keys(ctx.effects?.amounts('ability:') || {})])].filter((id) => ABILITIES[id]); },
    grant(id, o = {}) {
      id = norm(id); const def = ABILITIES[id]; if (!def) return false;
      const had = Q.has(id); if (!S.abilities.includes(id)) S.abilities.push(id);
      Q.version++; applyHero(true, def);
      try { ctx.rules?.inventory?.add?.('ability:' + id, had ? 0 : 1); } catch (e) {}
      try { ctx.rules?.flags?.set?.('ability:' + id, true); } catch (e) {}
      if (!had) {
        if (def.suit) { try { Q.player?.giveSuit?.(def.suit); } catch (e) {} }
        if (!o.silent) { Q.hud?.gained(def); sfx('oneup'); }
        fire('abilityGained', { group: id, ability: id, entity: o.entity }); emit('ability', { id, def, from: o.from });
        commit();
      }
      return !had;
    },
    revoke(id) { id = norm(id); const i = S.abilities.indexOf(id); if (i < 0) return false; S.abilities.splice(i, 1); Q.version++; applyHero(false); try { ctx.rules?.flags?.set?.('ability:' + id, false); } catch (e) {} emit('ability', { id, lost: true }); return true; },
    // ---- items, upgrades, shards, bosses, flags
    hasItem(id) { return (S.items[norm(id)] || 0) > 0; },
    items() { return Object.keys(S.items).filter((k) => S.items[k] > 0); },
    giveItem(id, n = 1, o = {}) { id = norm(id); S.items[id] = (S.items[id] || 0) + n; Q.version++; try { ctx.rules?.inventory?.add?.(id, n); } catch (e) {} const d = KEY_ITEMS[id]; if (!o.silent) Q.hud?.gotItem(d?.label || id, d?.color, d?.icon || 'key', d?.blurb || 'A key item: it opens every gate marked with it.'); emit('item', { id }); commit(); return true; },
    addHeart(o = {}) { S.hearts++; const g = ctx.game; vessels(); if (g) g.hearts = g.maxHearts; Q.version++; if (!o.silent) Q.hud?.gotItem('Heart Vessel', 0xff5d73, 'heart', `+${g?.healthText?.() || '1 heart'} for good (${g?.maxHealth ?? g?.maxHearts ?? ''} now)`); emit('upgrade', { kind: 'heart' }); commit(); },
    addEnergy(o = {}) { S.energy++; Q.energy.max = baseEnergy() + S.energy; Q.energy.cur = Q.energy.max; Q.version++; if (!o.silent) Q.hud?.gotItem('Energy Cell', 0x5ad8ff, 'energy', `+1 energy for good (${Q.energy.max} now)`); emit('upgrade', { kind: 'energy' }); commit(); },
    addShard(area, pid) {
      area = area || 'Area'; const list = (S.shards[area] ||= []); if (pid && !list.includes(pid)) list.push(pid); else if (!pid) list.push('x' + list.length);
      Q.version++; const tot = markers.filter((m) => m.kind === 'shard' && m.area === area).length;
      Q.hud?.shard(area, list.length, tot, areaColor(area)); emit('shard', { area, n: list.length, of: tot });
      if (tot && list.length >= tot) { fire('areaComplete', { group: area }); Q.hud?.banner(area + ' complete!', 'Every shard found', areaColor(area), 'shard'); sfx('fanfare'); }
      commit();
    },
    shardCount(area) { if (!area) return Object.values(S.shards).reduce((s, l) => s + l.length, 0); return (S.shards[area] || []).length; },
    bossDown(name) { const n = norm(name); if (!n || S.bosses.includes(n)) return; S.bosses.push(n); Q.version++; emit('boss', { name }); commit(); },
    isBossDown(name) { const n = norm(name); return !!n && S.bosses.includes(n); },
    flag(name) { try { if (ctx.rules?.flags?.get?.(name)) return true; } catch (e) {} try { if (ctx.save?.getFlag?.(name)) return true; } catch (e) {} try { return !!ctx.signals?.get?.(name); } catch (e) { return false; } },
    termOk(t) {
      switch (t.kind) {
        case 'ability': return Q.has(t.id);
        case 'item': return Q.hasItem(t.id);
        case 'boss': return Q.isBossDown(t.id);
        case 'calendar': return matchesSchedule(t.id, ctx.clock, ctx.weather?.kind, ctx.save);
        case 'flag': return Q.flag(t.id);
        case 'suit': return Q.player?.suit?.id === norm(t.id) || Q.player?.hasSuit?.(norm(t.id)) === true;
        case 'move': return !!Q.player?.moveEnabled?.(t.id);
        case 'shards': { const [a, n] = String(t.id).includes(':') ? String(t.id).split(':') : ['', t.id]; return Q.shardCount(a.trim()) >= (+n || 1); }
        case 'upgrades': return S.hearts + S.energy >= (+t.id || 1);
        default: return false;
      }
    },
    meets(need) {
      const groups = parseNeed(need); if (!groups.length) return { ok: true, missing: [], text: 'Open' };
      let best = null;
      for (const g of groups) { const miss = g.filter((t) => !Q.termOk(t)); if (!miss.length) return { ok: true, missing: [], text: 'Open' }; if (!best || miss.length < best.length) best = miss; }
      return { ok: false, missing: best, text: 'Needs ' + best.map(termLabel).join(' + ') };
    },
    needLabel,
    // ---- energy
    spend(n) { if (n <= 0) return true; if (Q.energy.cur + 1e-6 < n) { Q.hud?.noEnergy(); sfx('buzz', { volume: 0.4 }); return false; } Q.energy.cur -= n; return true; },
    // ---- persistence of parts
    isGot(id) { return S.got.includes(gotKey(id)); }, markGot(id) { const k = gotKey(id); if (!S.got.includes(k)) S.got.push(k); Q.version++; },
    isOpened(id) { return (S.opened[levelKey] || []).includes(String(id)); }, markOpened(id) { const a = (S.opened[levelKey] ||= []); if (!a.includes(String(id))) a.push(String(id)); Q.version++; commit(); },
    // ---- rooms, map
    visit(id) { if (!visited.includes(id)) { visited.push(id); Q.version++; commit(); return true; } return false; },
    isVisited: (id) => visited.includes(id), isMapped: (id) => mapped.includes(id) || visited.includes(id),
    revealArea(area) { const a = String(area || 'all'); let n = 0; for (const r of rooms) if ((a === 'all' || r.area === a || norm(r.area) === norm(a)) && !mapped.includes(r.id)) { mapped.push(r.id); n++; } Q.version++; emit('map', { area: a, n }); commit(); return n; },
    pct() {
      const items = markers.filter((m) => COLLECT.has(m.kind)); const got = items.filter((m) => Q.isGot(m.id)).length;
      const tot = rooms.length + items.length; return tot ? Math.round((100 * (rooms.filter((r) => visited.includes(r.id)).length + got)) / tot) : 100;
    },
    areaStats(area) {
      const rs = rooms.filter((r) => r.area === area); const it = markers.filter((m) => COLLECT.has(m.kind) && m.area === area);
      return { rooms: rs.length, seen: rs.filter((r) => visited.includes(r.id)).length, items: it.length, got: it.filter((m) => Q.isGot(m.id)).length, shards: markers.filter((m) => m.kind === 'shard' && m.area === area).length, shardsGot: Q.shardCount(area) };
    },
    // what the map says beside the drawing
    tally() {
      const count = (k, of) => { const l = markers.filter((m) => m.kind === k); return l.length ? `${of} ${l.filter((m) => (k === 'boss' ? Q.isBossDown(m.name) : Q.isGot(m.id))).length} of ${l.length}` : null; }, placed = [...new Set([...markers.filter((m) => m.kind === 'ability').map((m) => m.ability), ...Q.owned()])].filter((id) => ABILITIES[id]), own = placed.filter((id) => Q.has(id));
      return { areas: Q.areas().map((id) => { const s = Q.areaStats(id), known = rooms.some((r) => r.area === id && Q.isMapped(r.id)); return { id, known, name: known ? Q.areaName(id) : null, text: `${s.seen} of ${s.rooms} rooms, ${s.got} of ${s.items} things` }; }),
        abilities: [...own.map((id) => ABILITIES[id].label), ...(placed.length > own.length ? [`${placed.length - own.length} more to find`] : [])], items: [...Q.items().filter((k) => KEY_ITEMS[k]).map((k) => KEY_ITEMS[k].label), count('heart', 'hearts'), count('energy', 'energy cells'), count('shard', 'shards'), count('boss', 'bosses')].filter(Boolean) };
    },
    areas() { return [...new Set(rooms.map((r) => r.area))]; },
    areaName(area) { const n = cfg.areaNames && typeof cfg.areaNames === 'object' ? cfg.areaNames[area] : null; return n ? String(n) : String(area || ''); },
    // the map itself is a page of the journal (ui/hud/mapPage.js); what is drawn there for Map Rooms is drawn here
    openMap(o = {}) { ctx.journal?.open?.('map', o); return null; }, closeMap() { if (ctx.journal?.at === 'map') ctx.journal.close(); }, drawMap: drawQuestMap, mapBounds: (area) => knownBounds(Q, area),
    knows: (p) => { const r = roomAt(p, 0.5); return !!r && Q.isMapped(r.id); },
    warpList() {
      const list = [...Q.entities].filter((e) => e.isWarp && (S.warps[levelKey] || []).includes(e.qid));
      const runner = ctx.gameInfo?.runner;
      if (runner) for (const [id, found] of Object.entries(S.warps)) {
        if (id === levelKey || !found.length || !runner.isUnlocked(id)) continue;
        const destination = runner.levelFor(id);
        for (const part of destination?.parts || []) {
          if (part.type !== 'mv_warp_gate' || !found.includes(String(part.id))) continue;
          list.push({ qid: id + ':' + part.id, levelId: id, warpId: String(part.id), area: destination.name,
            name: () => part.props?.name || destination.name });
        }
      }
      return list;
    },
    openWarps(from) { if (typeof document === 'undefined' || document.__qaStub) return null; return openWarpMenu(ctx, Q, from); },
    warpTo(e) {
      const p = Q.player; if (!p || !e) return false;
      if (e.levelId) {
        // Resolve the live ring on arrival, so moving and rotated stations use their actual front point.
        if (!Q.warpList().some((w) => w.levelId === e.levelId && w.warpId === e.warpId)) return false;
        S.arrival = { level: e.levelId, id: e.warpId };
        if (ctx.gameInfo.runner.travelTo('game:' + e.levelId)) return true;
        delete S.arrival;
        return false;
      }
      const f = e.frontPoint();
      try { ctx.particles?.burst?.('sparkle', p.pos.clone(), { count: 24, color: 0xb58cff }); } catch (err) {}
      p.teleport(f.pos, f.yaw); sfx('warp'); try { ctx.particles?.burst?.('sparkle', f.pos.clone(), { count: 24, color: 0xb58cff }); } catch (err) {}
      emit('warp', { to: e.warpId }); return true;
    },
    findWarp(id) { S.warps[levelKey] ||= []; if (!S.warps[levelKey].includes(id)) { S.warps[levelKey].push(id); Q.version++; commit(); return true; } return false; },
    saveAt(st) {
      const p = Q.player; const g = ctx.game; if (!p) return;
      if (g) { g.hearts = g.maxHearts; const f = st.frontPoint(); try { g.setCheckpoint?.(f.pos.clone(), f.yaw); } catch (e) {} }
      Q.energy.cur = Q.energy.max; S.lastSave = { level: levelKey, id: st.part.id }; Q.version++;
      try { ctx.save?.setAt?.(levelKey, null); } catch (e) {}
      commit(); emit('save', { id: st.part.id });
      Q.hud?.banner(inGame ? 'Game saved' : 'Rested', inGame ? 'Healed, energy refilled, you will start here' : 'Healed and refilled (saves stick inside a game project)', 0x6fe0a0, 'save');
      sfx('chime');
    },
    reset() { const fresh = emptyQuestState(); for (const k of Object.keys(S)) delete S[k]; Object.assign(S, fresh); S.rooms[levelKey] = visited; visited.length = 0; S.mapped[levelKey] = mapped; mapped.length = 0; commit(); try { world?.restart?.(); } catch (e) {} },
    hintAt(text, color, icon) { Q.hint = { text, color, icon }; Q._hintT = 0.25; },
    // telemetry for tests
    stats() { return { abilities: Q.owned(), items: Q.items(), hearts: S.hearts, energy: Q.energy.max, rooms: visited.length, of: rooms.length, pct: Q.pct() }; },
  };
  const baseEnergy = () => Math.max(0, Math.min(9, Number.isFinite(+cfg.energy) ? +cfg.energy : 3));
  Q.energy.max = baseEnergy() + S.energy; Q.energy.cur = Q.energy.max;
  try { for (const id of Q.owned()) ctx.rules?.inventory?.add?.('ability:' + id, 1); } catch (e) {}
  for (const [id, n] of Object.entries(S.items)) { try { if (n > 0) ctx.rules?.inventory?.add?.(id, n); } catch (e) {} }

  // ------------------------------------------------------------------------------------------------ hero layer
  // which gated moves start locked: 'all' none; 'basic' every GATED_MOVES; 'auto' (default) the moves some placed ability unlocks
  const placedAb = new Set(markers.filter((m) => m.kind === 'ability').map((m) => m.ability));
  const startMode = ['basic', 'all', 'auto'].includes(cfg.start) ? cfg.start : 'auto';
  const lockable = new Set(startMode === 'all' ? [] : startMode === 'basic' ? GATED_MOVES : [...placedAb].flatMap((id) => ABILITIES[id]?.moves || []));
  const moveUnlocked = (m) => Q.owned().some((id) => ABILITIES[id]?.moves?.includes(m));
  let lent = 0, P = null, hold = 0, holdLatch = false, dashUsed = false, dragT = 0, safeT = 0; const safe = new THREE.Vector3(); let haveSafe = false;
  const tuneMod = (t, p) => {
    for (const id of Q.owned()) { const d = ABILITIES[id]; if (d?.tune) { try { d.tune(t, p); } catch (e) {} } }
    if (S.shrunk) { t.scale = Math.min(t.scale, SHRINK_SCALE); t.runSpeed *= 0.85; }
  };
  function applyHero(coach, gainedDef) {
    const p = P; if (!p?.setMove) return;
    for (const m of lockable) { const on = moveUnlocked(m); const cur = p.knowsMove(m); if (on !== cur && !(on && p.suit?.def?.noMoves?.includes(m))) { if (on && !coach) { p._moves?.set?.(m, true); } else p.setMove(m, on); } }
    if (gainedDef && coach) for (const m of gainedDef.moves || []) if (!lockable.has(m) && !p.moveEnabled(m)) p.setMove(m, true);
  }
  function attach(p) {
    P = p; ctx.effects?.set('quest:abilities', [{ tune: tuneMod }]); lent = ctx.effects?.version; applyHero(false); dashUsed = false; Q.zip = null; Q.dashT = 0;
    if (S.shrunk && !Q.has('shrink')) S.shrunk = false;
  }
  const npcNear = () => { const h = ctx._npcHub; return !!(h && (h.near || h.panel)); };
  const freeAction = (p) => !p.mounted && !p.loadout?.carry?.item && !npcNear() && !(p.isClimbing) && p.state !== 'hurt' && p.state !== 'ledge';
  function heroStep(dt) {
    Q.t = (Q.t || 0) + dt;
    const p = ctx.player; if (!p || !p.pos) return;
    if (p !== P) attach(p); else if (ctx.effects && lent !== ctx.effects.version) { lent = ctx.effects.version; applyHero(false); }
    if (p.dead) { Q.zip = null; Q.dashT = 0; return; }
    const inp = ctx.input; const grounded = !!p.grounded;
    // energy refills on the ground / in water
    if ((grounded || p.water) && Q.energy.cur < Q.energy.max) Q.energy.cur = Math.min(Q.energy.max, Q.energy.cur + dt * 2.5);
    if (grounded || p.isClimbing || p.state === 'wallslide' || p.state === 'ledge' || p.water) dashUsed = false;
    // safe spot for deep-water drag back
    safeT -= dt; if (grounded && !p.water && safeT <= 0 && !p.groundCollider?.owner?.mover && p.vel.y > -1) { safe.copy(p.pos); haveSafe = true; safeT = 0.2; }
    // ---- Snaplash zip in progress
    if (Q.zip) { zipStep(p, dt); return; }
    // ---- Comet Dash in progress
    if (Q.dashT > 0) {
      Q.dashT -= dt; const d = Q._dashDir; p.vel.x = d.x * DASH_SPEED; p.vel.z = d.z * DASH_SPEED; if (p.vel.y < 0.4) p.vel.y = 0.4; p.controlLock = Math.max(p.controlLock || 0, 0.02);
      Q.dashing = true; if (Q.dashT <= 0 || grounded) { Q.dashT = 0; Q.dashing = false; p.vel.x *= 0.62; p.vel.z *= 0.62; }
    } else Q.dashing = false;
    const act = divePressed(inp);
    if (act && freeAction(p)) {
      // grapple first (an anchor in reach), then the air dash
      if (Q.has('grapple')) { const a = bestAnchor(p); if (a && (grounded || Q.spend(getAbility('grapple')?.cost ?? 1))) { startZip(p, a); consumeDive(inp); return; } }
      if (Q.has('dash') && !grounded && !dashUsed && p.stateClass === 'air' && p.state !== 'pound' && !p._launchFlight && Q.spend(getAbility('dash')?.cost ?? 1)) {
        dashUsed = true; consumeDive(inp); p.diveUsed = true;
        const f = p.forward; Q._dashDir = new THREE.Vector3(f.x, 0, f.z).normalize(); Q.dashT = DASH_TIME; Q.dashing = true;
        p.vel.y = Math.max(p.vel.y, 1.5); sfx('whoosh', { pitch: 1.3 }); try { ctx.particles?.burst?.('sparkle', p.pos.clone().add(_v.set(0, 0.8, 0)), { count: 14, color: 0xff8a2a, speed: 3 }); } catch (e) {}
        try { ctx.events?.emit?.('playerMove', { name: 'cometDash' }); } catch (e) {}
      }
    }
    // ---- Pocket Charm: stand still and hold crouch
    if (Q.has('shrink')) {
      const still = grounded && Math.hypot(p.vel.x, p.vel.z) < 0.6 && !(inp?.move && Math.hypot(inp.move.x, inp.move.z) > 0.2);
      if (inp?.crouch?.held && still && !holdLatch) { hold += dt; if (hold >= SHRINK_HOLD) { holdLatch = true; hold = 0; toggleShrink(p); } }
      else { hold = 0; if (!inp?.crouch?.held) holdLatch = false; }
      Q.shrinkHold = holdLatch ? 0 : hold / SHRINK_HOLD;
    } else if (S.shrunk) S.shrunk = false;
    // ---- deep water / undertow without Tidefins
    const swim = Q.has('swim');
    if (p.water && (!swim || Q.undertows.size)) {
      // an undertow with an extra need (its 'need' prop) keeps dragging until that is met too
      const deepUnder = [...Q.undertows].some((u) => (!swim || !u.extraOk()) && u.contains(p.pos));
      const deep = deepUnder || (!swim && cfg.deep && (p.water.depth ?? 0) > 1.6 && p.state === 'swim');
      if (deep) { dragT += dt; if (dragT > 0.45) { dragT = 0; dragBack(p); } } else dragT = 0;
    } else dragT = 0;
  }
  function toggleShrink(p) {
    if (S.shrunk) {
      const blocked = [...Q.tunnels].some((t) => t.blocksGrowth(p.pos));
      if (blocked) { Q.hud?.flash('No room to grow here', 0xff7ab8, 'shrink'); sfx('buzz', { volume: 0.4 }); return; }
      S.shrunk = false;
    } else S.shrunk = true;
    sfx('pop', { pitch: S.shrunk ? 1.6 : 0.8 }); try { ctx.particles?.burst?.('sparkle', p.pos.clone().add(_v.set(0, 0.5, 0)), { count: 18, color: 0xff7ab8 }); } catch (e) {}
    emit('shrink', { on: S.shrunk });
  }
  function dragBack(p) {
    Q.hud?.flash('The undertow drags you back! ' + needLabel('ability:swim'), 0x3a7dff, 'swim');
    try { ctx.particles?.burst?.('splash', p.pos.clone(), { count: 20 }); } catch (e) {}
    const to = haveSafe ? safe.clone() : (world?.spawnPoint?.pos?.clone?.() || p.pos.clone().add(_v.set(0, 3, 0)));
    p.teleport(to.add(_v.set(0, 0.2, 0))); sfx('splash');
  }
  // the anchor to lash: in reach, in front (the way the hero moves; standing still, also the way the camera looks),
  // never the one just used, so a chain of anchors carries the hero forward
  function bestAnchor(p) {
    let best = null, bs = Infinity; const cy = p.pos.y + (p.height || 1.6) * 0.6; const cam = ctx.camera;
    const sp = Math.hypot(p.vel.x, p.vel.z); const f = sp > 2 ? _w.set(p.vel.x / sp, 0, p.vel.z / sp) : p.forward;
    const cf = sp <= 2 && cam?.yaw != null ? { x: Math.sin(cam.yaw), z: Math.cos(cam.yaw) } : null; // camera look direction (yaw 0 = +Z)
    const recent = Q._lastAnchor && Q.t - Q._lastAnchorT < 1.2 ? Q._lastAnchor : null;
    for (const a of Q.anchors) {
      if (a.inactive || a.alive === false || a === recent) continue; const ap = a.ringWorld(); const dx = ap.x - p.pos.x, dy = ap.y - cy, dz = ap.z - p.pos.z; const d = Math.hypot(dx, dy, dz);
      if (d > a.reach || d < 1.2) continue; const hd = Math.hypot(dx, dz) || 1;
      const facing = (dx * f.x + dz * f.z) / hd; const front = cf ? Math.max(facing, (dx * cf.x + dz * cf.z) / hd) : facing;
      if (front < 0.15 && d > 4) continue;
      const s = d * (1.6 - front) - (dy > 0 ? 1 : 0); if (s < bs) { bs = s; best = a; }
    }
    return best;
  }
  function startZip(p, a) {
    Q.zip = { a, t: 0, last: Infinity, stuck: 0 }; Q._lastAnchor = a; Q._lastAnchorT = Q.t; p.grounded = false; if (p.body) p.body.grounded = false; p.setState?.('fall'); p.coyoteT = 1; p.airJumpsLeft = 0;
    sfx('whip', { pitch: 1.2 }); try { ctx.events?.emit?.('playerMove', { name: 'snaplash' }); } catch (e) {}
  }
  function zipStep(p, dt) {
    const z = Q.zip; z.t += dt; const tgt = z.a.ringWorld(); const hang = _v.set(tgt.x, tgt.y - (p.height || 1.6) * 0.75, tgt.z);
    const dx = hang.x - p.pos.x, dy = hang.y - p.pos.y, dz = hang.z - p.pos.z; const d = Math.hypot(dx, dy, dz);
    if (d < z.last - 0.02) { z.last = d; z.stuck = 0; } else z.stuck += dt;
    if (d < 0.9 || z.t > 1.6 || z.stuck > 0.25 || p.dead) {
      Q.zip = null; const h = Math.hypot(dx, dz) || 1; const f = p.forward;
      const fx = d < 0.9 ? f.x : dx / h, fz = d < 0.9 ? f.z : dz / h;
      p.launch?.({ x: fx * 7, y: 11, z: fz * 7 }, { lockMs: 120 }); p._launchFlight = false; dashUsed = false; sfx('pop', { pitch: 1.4 });
      return;
    }
    const k = ZIP_SPEED / d; p.vel.set(dx * k, dy * k + 0.6, dz * k); p.controlLock = Math.max(p.controlLock || 0, 0.03); p.airJumpsLeft = 0;
    if (Math.hypot(dx, dz) > 0.3) p.yaw = Math.atan2(dx, dz);
  }
  // ------------------------------------------------------------------------------------------------ rooms per substep
  let camHint = 0, camRoom = null, roomT = 0;
  function roomStep(dt) {
    const p = Q.player; if (!p) return; roomT -= dt; if (roomT > 0) return; roomT = 0.1;
    const r = roomAt(p.pos, Q.room ? 0 : -0.3);
    if (r && r !== Q.room) {
      const prevArea = Q.area; Q.room = r; Q.area = r.area;
      const fresh = Q.visit(r.id);
      fire('roomEntered', { group: r.name, room: r.name, area: r.area }); if (r.area !== prevArea) fire('roomEntered', { group: r.area, room: r.name, area: r.area });
      emit('room', { id: r.id, name: r.name, area: r.area, fresh });
      if (r.area !== prevArea && !r.auto) Q.hud?.area(Q.areaName(r.area), r.color, Q.areaStats(r.area));
      if (fresh && Q.pct() === 100) Q.hud?.banner('100% explored!', 'Every room and item found', 0xffd23f, 'map');
    } else if (!r && Q.room && !inRoom(Q.room, p.pos, 0.6)) Q.room = null;
    // side-view rooms (a camera hint like cam_volume side2d)
    const want = Q.room && Q.room.view === 'side' ? Q.room : null;
    if (want !== camRoom) {
      if (camHint) { try { ctx.camera?.clearHint?.(camHint); } catch (e) {} camHint = 0; }
      camRoom = want;
      if (want) { try { camHint = ctx.camera?.hint?.({ mode: 'side2d', priority: 2, blend: 0.6, yaw: (want.yaw * 180) / Math.PI + want.sideYaw, lane: 'line', size: want.hx * want.hz * want.h * 4, name: want.name, source: Q }) || 0; } catch (e) { camHint = 0; } }
    }
  }
  // ------------------------------------------------------------------------------------------------ bosses
  const bossNames = (e) => [e?.bossName, e?.part?.props?.name, e?.displayName, ...(Array.isArray(e?.part?.$group) ? e.part.$group : [e?.part?.$group]), e?.part?.type].filter(Boolean);
  on('bossDefeated', (p) => { const e = p?.entity; for (const n of bossNames(e)) Q.bossDown(n); Q.bossDown('boss'); });
  let groupsHooked = false;
  // ------------------------------------------------------------------------------------------------ system
  let started = false;
  const sys = {
    update(dt) {
      if (Q.disposed) return;
      if (!started) { started = true; firstFrame(); }
      if (!groupsHooked && ctx.rules?.groups?.onChange) { groupsHooked = true; try { const off = ctx.rules.groups.onChange((e, kind) => { if (kind === 'defeated' && (e?.isBoss || e?.def?.boss)) { for (const n of bossNames(e)) Q.bossDown(n); Q.bossDown('boss'); } }); if (typeof off === 'function') offs.push(off); } catch (e) {} }
      try { heroStep(dt); } catch (e) { if (!Q._herr) { Q._herr = true; console.error('[quest hero]', e); } }
      roomStep(dt);
      if (Q._hintT > 0) { Q._hintT -= dt; if (Q._hintT <= 0) Q.hint = null; }
    },
    frameUpdate(dt) { if (Q.disposed) return; lashFrame(); try { Q.hud?.frame(dt); } catch (e) { if (!Q._uerr) { Q._uerr = true; console.error('[quest hud]', e); } } },
    dispose() { Q.dispose(); },
  };
  // the Snaplash vine: a line from the hero's hand to the anchor while zipping
  let lash = null;
  function lashFrame() {
    const z = Q.zip, p = Q.player;
    if (!z || !p) { if (lash) lash.visible = false; return; }
    if (!lash) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3)); lash = new THREE.Line(g, new THREE.LineBasicMaterial({ color: 0x52d06a })); lash.frustumCulled = false; (ctx.root || ctx.scene)?.add(lash); }
    const a = z.a.ringWorld(); const arr = lash.geometry.attributes.position.array; arr[0] = p.pos.x; arr[1] = p.pos.y + (p.height || 1.6) * 0.75; arr[2] = p.pos.z; arr[3] = a.x; arr[4] = a.y; arr[5] = a.z;
    lash.geometry.attributes.position.needsUpdate = true; lash.visible = true;
  }
  function firstFrame() {
    const g = ctx.game; if (g && S.hearts > 0) { vessels(); g.hearts = g.maxHearts; }
    const arrival = S.arrival;
    delete S.arrival;
    if (arrival?.level === levelKey && Q.player) {
      const ring = [...Q.entities].find((e) => e.isWarp && e.qid === arrival.id);
      if (ring && Q.warpTo(ring)) { commit(); return; }
    }
    if (ctx.gameInfo?.entrance) return;
    // a restart (same World) or a game load brings the hero back to the last save lantern of this level
    if (S.lastSave?.level === levelKey && Q.player) { const st = [...Q.entities].find((e) => e.isSave && e.part?.id === S.lastSave.id); if (st) { const f = st.frontPoint(); try { Q.player.teleport(f.pos, f.yaw); g?.setCheckpoint?.(f.pos.clone(), f.yaw); } catch (e) {} } }
  }
  Q.dispose = () => {
    if (Q.disposed) return; Q.disposed = true;
    for (const f of offs) { try { f(); } catch (e) {} } offs.length = 0;
    if (camHint) { try { ctx.camera?.clearHint?.(camHint); } catch (e) {} }
    ctx.effects?.clear('quest:abilities');
    if (lash) { try { lash.parent?.remove(lash); lash.geometry.dispose(); lash.material.dispose(); } catch (e) {} }
    try { Q.hud?.dispose(); } catch (e) {} try { Q.closeMap(); } catch (e) {}
  };
  try { ctx.registerSystem?.(sys, { phase: 'pre', name: 'quest', pausable: true, builtin: true }); } catch (e) { console.error('[quest] registerSystem', e); }
  Q.system = sys;
  try { if (typeof document !== 'undefined' && document.body && !document.__qaStub) Q.hud = createQuestHud(ctx, Q); } catch (e) { console.error('[quest hud]', e); }
  ctx.rewind?.add({ name: 'quest', roots: [S, safe], get: () => [hold, holdLatch, dashUsed, dragT, safeT, haveSafe, camHint, camRoom, roomT, started, lash], set: (v) => { [hold, holdLatch, dashUsed, dragT, safeT, haveSafe, camHint, camRoom, roomT, started, lash] = v; } }); // checkpoint rewind (play/rewind.js)
  return Q;
}

// rooms for a level without mv_room parts: a 20 m grid over the cells that hold terrain (one area, 'auto' rooms)
function autoRooms(parts, rooms) {
  const cells = new Map();
  for (const p of parts) {
    if (!p?.pos || typeof p.type !== 'string' || p.type.startsWith('mv_') || /^(cam_|trigger|territory|rule|wire)/.test(p.type)) continue;
    const ix = Math.floor((+p.pos[0] || 0) / AUTO_CELL), iz = Math.floor((+p.pos[2] || 0) / AUTO_CELL); const k = ix + ',' + iz;
    const c = cells.get(k) || { ix, iz, y0: Infinity, y1: -Infinity }; c.y0 = Math.min(c.y0, +p.pos[1] || 0); c.y1 = Math.max(c.y1, (+p.pos[1] || 0) + 4); cells.set(k, c);
  }
  for (const c of cells.values()) rooms.push({ id: 'auto' + c.ix + '_' + c.iz, name: '', area: 'Level', color: null, x: (c.ix + 0.5) * AUTO_CELL, y: c.y0 - 2, z: (c.iz + 0.5) * AUTO_CELL, yaw: 0, hx: AUTO_CELL / 2, hz: AUTO_CELL / 2, h: Math.max(12, c.y1 - c.y0 + 12), needs: '', view: 'free', sideYaw: 90, auto: true });
}
