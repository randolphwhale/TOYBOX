import {bringSystems,rooms,room,currentRoom,switchRoom} from '../game/Areas.js';
// W7-01 The Attic hub + Level Links runtime (parts in franchises/_base/w7_hub.js, overlay in ui/hud/hub.js, travel in App.js).
//
// Targets (hub_portal props.showcase, link_door props.target) resolve through resolveTarget(str) -> {level, label, sub, franchise,
//   kind:'showcase'|'saved', key} | null. Accepted forms (stable across builds, unlike the index-based showcase keys):
//     'meadow' / 'meadow#2'          first / 2nd showcase of a franchise
//     'mode:stableShowcase' / '#2'   a special (game-mode) showcase by its export name
//     'meadow:3', 'mode:x:12'         raw getShowcases()/getSpecialShowcases() keys
//     'slot:My Level' or a bare name  a level saved in the editor (core/LevelStore.js findSavedLevel)
//     '@latest'                       your most recently saved level
// targetOptions() -> [{value,label}] for the editor select (live getter on the def props).
//
// Carry-over (Level Links): snapshotCarry(ctx) -> plain JSON {gear, deck, pals, extra}; restoreCarry(ctx, snap) re-gives gear
//   (ammo totals kept), rebuilds the spell deck with levels, respawns pals next to the player. Other systems can join with
//   registerCarrier(name, {snapshot(ctx) -> json, restore(ctx, json)}).
// travelVia(ctx, target, {carry, hub, from, title}) asks the App (window.app.travel) to swap levels behind a curtain;
//   hub:true records the Attic trip (return spot in front of the portal) so a win / pause-menu exit brings you back.
// ensureHub(ctx): per-world system that shows the "walk in" prompt for the nearest portal / door.
// V1-09 games (src/game/GameRunner.js): targets 'game:<levelId>#<entrance>' resolve to the running game's levels; travelVia hands
//   them to runner.travelTo (unlock checks, entrances, return spot, save). activeRunner(ctx?) -> the running GameRunner or null.
//   setEditingGame(game|null): the game editor names the game being edited so door / link pickers list its levels.
//   targetOptions({game:true}) lists those levels first ('Game: <name>', value = level id).
import * as THREE from 'three';
import { getShowcases, getSpecialShowcases, SPECIAL_SHOWCASE_KEYS } from '../franchises/showcaseAccess.js';
import { getFranchise, FRANCHISES } from '../core/constants.js';
import { findSavedLevel, listSavedLevels } from '../core/LevelStore.js';
import { hubUI } from '../ui/hud/hub.js';

// (franchises/index.js imports us through w7_hub.js: read its exports lazily, never at module evaluation)
const modeLabel = (m) => { try { return (SPECIAL_SHOWCASE_KEYS.find((k) => k[0] === m) || [])[1] || m; } catch (e) { return m; } };
const safe = (f, d) => { try { return f(); } catch (e) { return d; } };
const toast = (ctx, t) => { try { ctx?.game?.toast?.(t); } catch (e) {} };
const sound = (ctx, n, o) => { try { ctx?.audio?.play(n, o); } catch (e) {} };

// ------------------------------------------------------------------ games (V1-09)
let editingGame = null;
export function setEditingGame(g) { editingGame = g || null; }
export function activeRunner(ctx = null) {
  const R = ctx?.gameInfo?.runner||appRef()?.runner;
  if (!R || R.disposed || !R.game) return null;
  if (ctx?.save && ctx.save.active && R.save && ctx.journey?.source!==R.save && ctx.save.gameId !== R.game.id) return null;
  return R;
}
const GAME_RE = /^game:([^#\s]+)(?:#(.+))?$/;
function gameTarget(t) { const m = GAME_RE.exec(String(t || '').trim()); return m ? { levelId: m[1], entrance: m[2] || null } : null; }
function gameLevelName(game, id) { const e = game?.levels?.[id]; return e ? e.name || e.min?.n || id : null; }

// ------------------------------------------------------------------ target resolution
const frShows = (fr) => safe(() => getShowcases().filter((s) => s.franchise === fr), []);
const modeShows = (m) => safe(() => getSpecialShowcases().filter((s) => s.mode === m), []);
function nth(str) { const m = /^(.*?)#(\d+)$/.exec(str); return m ? [m[1], Math.max(1, +m[2])] : [str, 1]; }
function fromShowcase(sc, key) {
  if (!sc?.level) return null;
  const f = getFranchise(sc.franchise);
  const sub = sc.mode ? (sc.modeLabel || modeLabel(sc.mode)) : (f?.label || sc.franchise);
  return { level: sc.level, label: sc.level.name || sub, sub, franchise: sc.franchise, mode: sc.mode || null, kind: 'showcase', key: key || sc.key };
}
export function resolveTarget(target) {
  let t = String(target ?? '').trim(); if (!t) return null;
  const gt = gameTarget(t);
  if (gt) { const R = activeRunner(); const lvl = R?.levelFor?.(gt.levelId); return lvl ? { level: lvl, label: gameLevelName(R.game, gt.levelId), sub: R.game.title, franchise: null, kind: 'game', key: t, game: gt } : null; }
  if (t === '@latest') { const s = listSavedLevels(readSlotsSafe())[0]; return s ? resolveTarget('slot:' + s.name) : null; }
  if (/^slot:/i.test(t)) { const name = t.slice(5); const lvl = findSavedLevel(name, readSlotsSafe()); return lvl ? { level: lvl, label: lvl.name || name, sub: 'Your level', franchise: null, kind: 'saved', key: t } : null; }
  // raw keys
  const all = safe(() => [...getShowcases(), ...getSpecialShowcases()], []);
  const raw = all.find((s) => s.key === t); if (raw) return fromShowcase(raw, t);
  const [base, n] = nth(t);
  if (/^mode:/.test(base)) { const sc = modeShows(base.slice(5))[n - 1]; if (sc) return fromShowcase(sc, t); }
  if (getFranchise(base)?.id === base) { const list = frShows(base); const sc = list[n - 1] || null; if (sc) return fromShowcase(sc, t); }
  // a saved level by name, then a showcase by level name
  const lvl = findSavedLevel(t, readSlotsSafe()); if (lvl) return { level: lvl, label: lvl.name || t, sub: 'Your level', franchise: null, kind: 'saved', key: 'slot:' + t };
  const lc = t.toLowerCase(); const byName = all.find((s) => String(s.level?.name || '').toLowerCase() === lc); if (byName) return fromShowcase(byName, t);
  return null;
}
// label-only preview (used by buildMesh in the editor: no level needed, cheap)
export function describeTarget(target) {
  const t = String(target ?? '').trim();
  if(t.startsWith('area:')){
    const a=appRef(),l=a?.mode==='play'?a?.world?.level:a?.store?.getLevel?.();
    const r=room(l,t.slice(5).split('#')[0]);
    return {ok:true,label:r?.label||'Linked area',sub:'Within this level',franchise:null};
  }
  if (!t) return { label: 'Pick a level', sub: 'Set its target in the editor', franchise: null, ok: false };
  const gt = gameTarget(t);
  if (gt) { const g = activeRunner()?.game || editingGame; const n = gameLevelName(g, gt.levelId); return { label: n || gt.levelId, sub: n ? (g.title || 'Game level') + (gt.entrance ? ' · ' + gt.entrance : '') : 'Game level: opens in the game', franchise: null, ok: !!n || !g, game: true }; }
  if (t === '@latest') { const s = listSavedLevels(readSlotsSafe())[0]; return { label: s ? s.name : 'Your newest level', sub: s ? 'Your newest saved level' : 'Save a level first', franchise: null, ok: !!s, saved: true }; }
  const r = resolveTarget(t);
  if (r) return { label: r.label, sub: r.sub, franchise: r.franchise, ok: true, mode: r.mode, saved: r.kind === 'saved' };
  const [base] = nth(t);
  if (/^mode:/.test(base)) return { label: modeLabel(base.slice(5)), sub: 'Coming soon', franchise: null, ok: false };
  const f = getFranchise(base); if (f?.id === base) return { label: f.label, sub: 'Coming soon', franchise: f.id, ok: false };
  return { label: t.replace(/^slot:/i, ''), sub: 'Not saved yet', franchise: null, ok: false, saved: true };
}
let slotsReader = null; // set lazily (editor/Storage.js sees the in-memory fallback too)
function readSlotsSafe() { try { return slotsReader ? slotsReader() : undefined; } catch (e) { return undefined; } }
import('../editor/Storage.js').then((m) => { slotsReader = m.readSlots; }).catch(() => {});

export function targetOptions({ saved = true, blank = 'None', game = false } = {}) {
  const out = blank ? [{ value: '', label: blank }] : [];
  const l=appRef()?.store?.getLevel?.();
  for(const r of rooms(l)){
    const target='area:'+r.id;
    out.push({value:target,label:'Area · '+r.label});
    for(const p of (r.id===currentRoom(l)?l:r.level)?.parts||[]){
      if(p.type==='entry_point'&&p.props?.name)out.push({value:target+'#'+p.props.name,label:'↳ '+r.label+' / '+p.props.name});
    }
  }
  const g = game ? activeRunner()?.game || editingGame : null;
  if (g) for (const w of g.worlds || []) for (const id of [w.hub, ...w.levels].filter(Boolean)) out.push({ value: id, label: `Game: ${gameLevelName(g, id)}${id === w.hub ? ' (hub)' : ''}` });
  if (saved) {
    out.push({ value: '@latest', label: 'My newest saved level' });
    for (const s of safe(() => listSavedLevels(readSlotsSafe()), [])) out.push({ value: 'slot:' + s.name, label: 'Saved: ' + s.name });
  }
  for (const f of FRANCHISES) frShows(f.id).forEach((sc, i) => out.push({ value: i ? f.id + '#' + (i + 1) : f.id, label: (() => { const n = sc.level?.name || 'Showcase'; return `${f.glyph || ''} ${n.toLowerCase().startsWith(f.label.toLowerCase()) ? n : f.label + ': ' + n}`; })() }));
  const seen = new Map();
  for (const sc of safe(() => getSpecialShowcases(), [])) {
    if (sc.mode === 'hubShowcase') continue;
    const k = (seen.get(sc.mode) || 0) + 1; seen.set(sc.mode, k);
    out.push({ value: 'mode:' + sc.mode + (k > 1 ? '#' + k : ''), label: `${sc.modeLabel || sc.mode}: ${sc.level?.name || ''}` });
  }
  return out;
}

// ------------------------------------------------------------------ carry-over
const carriers = new Map();
export function registerCarrier(name, c) { if (name && c) carriers.set(name, c); return () => carriers.delete(name); }
const clone = (o) => { try { return structuredClone(o); } catch (e) { try { return JSON.parse(JSON.stringify(o)); } catch (e2) { return null; } } };
export function snapshotCarry(ctx) {
  const out = { v: 1, gear: null, deck: null, pals: [], extra: {} };
  const eq = ctx?.equipment;
  if (eq) {
    const stock=eq.portable?.()??{list:eq.list,back:eq.back,active:eq.activeIndex};
    const ids = [...(stock.list || [])], ammo = {}, clips = {}, tuning = {};
    for (const id of [...ids, stock.back].filter(Boolean)) {
      const a = safe(() => eq.ammo(id), Infinity), c = safe(() => eq.clip(id), 0);
      if (Number.isFinite(a)) ammo[id] = a + (c || 0);
      if (Number.isFinite(c)) clips[id] = c;
      const tune = eq.tune?.(id);
      if (tune) tuning[id] = tune;
    }
    // Keep the v1 total for older receivers. Optional per-slot details
    // preserve an empty or partially spent magazine on newer builds.
    out.gear = { list: ids, back: stock.back || null, active: stock.active | 0, ammo, clips, tuning };
    const pending = new Map();
    for (const item of eq.recovery?.pending() || []) {
      const {id, rounds} = item;
      // A copy picked up during a theft legitimately supplies additional
      // rounds. Combine them once in the snapshot without changing play.
      if (eq.has(id)) {
        if (Number.isFinite(ammo[id]) && Number.isFinite(rounds.total)) ammo[id] += rounds.total;
        if (!tuning[id] && item.tune) {
          tuning[id] = item.tune;
          // Restoring to a narrower magazine puts any excess in reserve.
        }
        continue;
      }
      const old = pending.get(id);
      if (!old) pending.set(id, item);
      else if (Number.isFinite(rounds.total)) old.rounds.total += rounds.total;
    }
    if (pending.size) out.gear.stowed = [...pending.values()];
  }
  const S = ctx?.spells;
  if (S?.snapshot) out.deck = S.snapshot();
  else if (S?.deck) out.deck = { cards: S.deck.map((d) => ({ id: d.id, level: d.level | 0 || 1 })), selected: S.selected | 0, mana: S.mana };
  const P = ctx?.pals;
  if (P?.list) for (const p of P.list) { if (!p || p.alive === false || p.released || !p.rec) continue; const r = clone(p.rec); if (r) out.pals.push(r); }
  for (const [k, c] of carriers) { try { const v = c.snapshot?.(ctx); if (v !== undefined) out.extra[k] = clone(v); } catch (e) { console.error('[hub carry ' + k + ']', e); } }
  return out;
}
export function carrySummary(snap) {
  if (!snap) return '';
  const g = (snap.gear?.list?.length || 0) + (snap.gear?.back ? 1 : 0) + (snap.gear?.stowed?.length || 0), d = (snap.deck?.cards?.length || 0) + (snap.deck?.stowed?.length || 0), p = snap.pals?.length || 0;
  const bits = []; if (g) bits.push(`${g} gear`); if (d) bits.push(`${d} spell${d === 1 ? '' : 's'}`); if (p) bits.push(`${p} pal${p === 1 ? '' : 's'}`);
  return bits.join(' • ');
}
export function restoreCarry(ctx, snap) {
  if (!ctx || !snap) return 0; let n = 0;
  const eq = ctx.equipment;
  if (eq && snap.gear) {
    const saved = snap.gear, list = Array.isArray(saved.list) ? saved.list : [];
    const received = new Set();
    function receive(id, back, item) {
      if (!id || typeof id !== 'string' || received.has(id)) return;
      const rec = eq.record?.(id);
      if (eq.record && (!rec || (rec.slot === 'back') !== back)) return;
      received.add(id);
      const owned = eq.has?.(id);
      const total = item ? item.rounds?.total : saved.ammo?.[id];
      const clip = item ? item.rounds?.clip : saved.clips?.[id];
      if (eq.restore) {
        const payload = { rounds: { total, clip }, tune: item ? item.tune : saved.tuning?.[id] };
        if (!eq.restore(id, payload)) eq.recovery?.store(id, payload);
        else if (!owned) n++;
      } else {
        if (!owned && (back ? eq.back : (eq.list?.length || 0) >= (eq.slots || 4))) return;
        // Older equipment adapters have no independent magazine setter.
        if (!owned && eq.give(id)) n++;
        const a = eq.ammo?.(id), c = eq.clip?.(id) || 0;
        if (eq.has?.(id) && Number.isFinite(a) && Number.isSafeInteger(total)) {
          const diff = Math.max(-a, total - a - c);
          if (diff) eq.addAmmo?.(id, diff);
        }
      }
    }
    for (const id of list) receive(id, false);
    receive(saved.back, true);
    if (Array.isArray(saved.stowed)) {
      for (const item of saved.stowed) {
        if (item?.id && eq.record) receive(item.id, eq.record(item.id)?.slot === 'back', item);
      }
    }
    const i = eq.list.indexOf(list[saved.active]);
    if (i >= 0) eq.select?.(i);
  }
  const S = ctx.spells;
  if (S?.restore && snap.deck?.cards) n += S.restore(snap.deck);
  else if (S && snap.deck?.cards) {
    for (const c of snap.deck.cards) {
      if (!c?.id) continue;
      const have = S.deck.find((d) => d.id === c.id);
      if (!have && S.deck.length >= 5) continue;
      let cur = have ? have.level : 0; let guard = 4;
      while (cur < (c.level || 1) && guard--) { try { if (!S.add(c.id)) break; } catch (e) { break; } cur++; n += cur === 1 ? 1 : 0; }
    }
    try { S.select(Math.min(snap.deck.selected | 0, Math.max(0, S.deck.length - 1))); } catch (e) {}
    if (Number.isFinite(snap.deck.mana)) { try { S.addMana(snap.deck.mana - S.mana); } catch (e) {} }
  }
  // pals come back a few substeps later: the pal system first respawns its own session pals (restart), then we fill the gaps
  if (snap.pals?.length && typeof ctx.registerSystem === 'function') {
    let k = 0; const gen = ctx.combat; // one-shot (stays registered as a no-op; never unregister while World iterates systems)
    const sys = { update() { if (k < 0 || ++k < 4) return; k = -1; if (ctx.combat === gen) restorePals(ctx, snap.pals); } };
    try { ctx.registerSystem(sys, { phase: 'post', name: 'hubCarryPals', pausable: false }); } catch (e) { restorePals(ctx, snap.pals); }
  } else if (snap.pals?.length) n += restorePals(ctx, snap.pals);
  for (const [k, c] of carriers) { if (snap.extra && k in snap.extra) { try { c.restore?.(ctx, snap.extra[k]); } catch (e) { console.error('[hub carry ' + k + ']', e); } } }
  return n;
}
function restorePals(ctx, pals) {
  let n = 0; const P = ctx.pals, pl = ctx.player;
  if (P && pl?.pos && pals?.length && typeof P._spawn === 'function') {
    const v = new THREE.Vector3(); let k = 0;
    for (const rec of pals) {
      if ((P.count ?? P.list?.length ?? 0) >= (P.max ?? 3)) break;
      if (P.list?.some((p) => p.rec && p.rec.name === rec.name && p.rec.src === rec.src)) continue;
      const a = pl.yaw + Math.PI + (k++ - 1) * 0.7;
      v.set(pl.pos.x + Math.sin(a) * 1.8, pl.pos.y + 0.3, pl.pos.z + Math.cos(a) * 1.8);
      try { if (P._spawn(clone(rec), v, pl.yaw)) { n++; try { ctx.particles?.burst('sparkle', v.clone().setY(v.y + 0.6), { count: 12, color: 0xff7ab8 }); } catch (e) {} } } catch (e) { console.error('[hub pals]', e); }
    }
  }
  return n;
}

// ------------------------------------------------------------------ travel
export const appRef = () => { try { return globalThis.window?.app || null; } catch (e) { return null; } };
// o: {carry, hub:{pos:Vector3, yaw}, title, color}
export function travelVia(ctx, target, o = {}) {
  const gt = gameTarget(target); const R = activeRunner(ctx);
  if(String(target).startsWith('area:')){
    const [id,...tail]=target.slice(5).split('#'),name=tail.join('#')||o.entrance;
    if(R)return R.travelTo('area:'+id,{entrance:name,flight:o.flight});
    const app=appRef(),l=switchRoom(structuredClone(ctx.level),id);
    if(!app||!l||!ctx.journey){toast(ctx,'Area is missing or empty');return false}
    const e=name&&l.parts.find(p=>p.type==='entry_point'&&p.props?.name?.trim()===name);
    if(name&&!e){toast(ctx,'Arrival entrance not found');return false}
    if(app._travelling||app._travelWait)return false;
    const spawnAt=e?ctx.player.pos.clone().fromArray(e.pos):null;
    if(spawnAt)spawnAt.y+=.15;
    ctx.journey.capture();bringSystems(l,ctx.journey.source);
    return app.travel(l,{flight:o.flight,areaSave:ctx.journey.source,spawnAt,spawnYaw:e?((e.rot||0)*90+(e.yaw||0))*Math.PI/180:undefined,title:room(l).label,sub:l.name});
  }
  if (R && (gt || R.levelExists?.(String(target || '').trim()))) {
    const t = gt ? String(target).trim() : 'game:' + String(target).trim();
    const from = o.hub?.pos ? { pos: [o.hub.pos.x, o.hub.pos.y, o.hub.pos.z], yaw: o.hub.yaw ?? 0 } : null;
    return R.travelTo(t, { from, entrance:o.entrance, carry: o.carry ? snapshotCarry(ctx) : null });
  }
  if (gt) { sound(ctx, 'empty'); toast(ctx, 'This door leads into a game level: it opens when the game is played'); return false; }
  const res = resolveTarget(target);
  if (!res) {
    sound(ctx, 'empty');
    const d = describeTarget(target);
    toast(ctx, !String(target || '').trim() ? 'This door is not linked yet: pick a level for it in the editor' : d.saved ? `“${d.label}” is not saved yet: save it in the editor first` : `${d.label}: coming soon!`);
    return false;
  }
  const app = appRef();
  if (!app?.travel) { toast(ctx, `${res.label}: travel works in the full game`); return false; }
  const carry = o.carry ? snapshotCarry(ctx) : null;
  let trip = null;
  if (o.hub && !app.trip) {
    let hubLevel = null; try { hubLevel = app.store?.toJSON?.() || clone(ctx.level); } catch (e) { hubLevel = clone(ctx.level); }
    trip = { hubLevel, spawn: o.hub.pos ? [o.hub.pos.x, o.hub.pos.y, o.hub.pos.z] : null, yaw: o.hub.yaw ?? 0, carry: snapshotCarry(ctx), label: res.label };
  }
  sound(ctx, 'whoosh', { pos: ctx.player?.pos }); sound(ctx, 'door', { pos: ctx.player?.pos, pitch: 1.2 });
  return app.travel(res.level, { carry, trip, title: o.title || res.label, sub: o.sub || res.sub, color: o.color ?? colorFor(res.franchise), from: o.from || 'link' });
}
export function colorFor(fr) { const f = fr && getFranchise(fr); return f ? f.color : 0xffb21a; }

// Keep nearby floating labels readable without letting an arch behind
// the player cover the playfield. Limit this draw only. A distant label,
// another camera and an editor selection still use the authored size.
export function fitHubLabel(sprite) {
  const base=sprite.matrixWorld.clone();
  let scaled=false;
  sprite.onBeforeRender=function(renderer,scene,camera) {
    scaled=false;
    if (!camera?.isPerspectiveCamera) return;
    const m=this.matrixWorld.elements, v=camera.matrixWorldInverse.elements;
    const z=-(v[2]*m[12]+v[6]*m[13]+v[10]*m[14]+v[14]);
    const width=Math.hypot(m[0],m[1],m[2]);
    const height=Math.hypot(m[4],m[5],m[6]);
    if (!(width>0 && height>0)) return;
    const proj=camera.projectionMatrix.elements;
    // The native sprite shader takes the length of the first two columns.
    // A foreground sign shrinks away before crossing the near plane.
    const near=Math.min(1,Math.max(0,(z-1.6)/2.2));
    const k=Math.min(1,.49*z/(width*proj[0]),.235*z/(height*proj[5]))*near*near*(3-2*near);
    if (k>=1) return;
    base.copy(this.matrixWorld); scaled=true;
    for (let j=0;j<3;j++) {m[j]*=k;m[j+4]*=k;}
  };
  sprite.onAfterRender=function() {if(scaled)this.matrixWorld.copy(base);scaled=false;};
  return sprite;
}

export function nearestDoor(gates,player) {
  if (!player?.pos || player.dead || player.state==='ledge' || player.state==='climb') return null;
  let best=null,dist=Infinity;
  for(const g of gates) {
    if(g.dead || !g.pos || g.alive===false || g.used || g.inactive) continue;
    const d=g.pos.distanceToSquared(player.pos);
    if(d>=dist || d>=(g.promptR||5.5)**2) continue;
    if(g.promptHeight!=null) {
      const y=g.playerLocal()?.y;
      if(!(y>-.6 && y<g.promptHeight))continue;
    }
    best=g;dist=d;
  }
  return best;
}

// ------------------------------------------------------------------ per-world system: nearest portal prompt
export function ensureHub(ctx) {
  if (!ctx) return null;
  if (ctx.hub && ctx.hub._gen === ctx.combat && !ctx.hub.disposed) return ctx.hub;
  try { ctx.hub?.dispose?.(); } catch (e) {}
  const ui = hubUI();
  const gates = new Set();
  const H = {
    _gen: ctx.combat, disposed: false, gates,
    add(g) { gates.add(g); }, remove(g) { gates.delete(g); },
    update() {},
    frameUpdate() {
      if (H.disposed) return;
      ui.prompt(nearestDoor(gates,ctx.player)?.promptInfo?.()??null);
    },
    dispose() { H.disposed = true; ui.prompt(null); gates.clear(); },
  };
  ctx.hub = H;
  try { ctx.registerSystem?.(H, { phase: 'post', name: 'hub', pausable: false }); } catch (e) {}
  return H;
}
