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
// Doors, entrances and exits all lead somewhere the same way (game/doorways.js): '@here', 'area:<id>' or a level of the same game, and an
//   arrival. The editor offers only those (editor/leadsTo.js). The older forms above still play in the levels that have them.
// targetOptions() -> [{value,label}]: the areas of this level and, with {game:true}, the levels of its game.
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
//   targetOptions({game:true}) lists those levels (value = level id).
import * as THREE from 'three';
import { HERE, arrivalPart, arrivalPose } from '../game/doorways.js';
import { getShowcases, getSpecialShowcases, SPECIAL_SHOWCASE_KEYS } from '../franchises/showcaseAccess.js';
import { getFranchise } from '../core/constants.js';
import { findSavedLevel, listSavedLevels } from '../core/LevelStore.js';
import { hubUI } from '../ui/hud/hub.js';
import { ridesAlong } from '../play/rideMove.js';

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
// a level of the game that is running or being edited
const inGame = (id) => { const t = String(id || '').trim(); return !!((activeRunner()?.game || editingGame)?.levels || {})[t]; };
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
  if (!t) return { label: 'Leads nowhere', sub: '', franchise: null, ok: false };
  if (t === HERE) return { label: 'Door', sub: '', franchise: null, ok: true };
  const gt = gameTarget(t) || (inGame(t) ? { levelId: t } : null);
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

export function targetOptions({ blank = 'None', game = false } = {}) {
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
  if (g) for (const w of g.worlds || []) for (const id of [w.hub, ...w.levels].filter(Boolean)) out.push({ value: id, label: `${gameLevelName(g, id)}${id === w.hub ? ' (hub)' : ''}` });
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
    const ids = (eq.list || []).filter((id) => !ctx.wardrobe?.lent(id)), tot = {}, spare = eq.back && !ctx.wardrobe?.lent(eq.back) ? eq.back : null; // an outfit brings its own again
    for (const id of [...ids, spare].filter(Boolean)) { const a = safe(() => eq.ammo(id), Infinity), c = safe(() => eq.clip(id), 0); if (Number.isFinite(a)) tot[id] = a + (c || 0); }
    out.gear = { list: ids, back: spare, active: eq.activeIndex | 0, ammo: tot };
    const looks = [...ids, spare].filter((id) => id && eq.looks?.has(id)).map((id) => [id, clone(eq.looks.get(id))]); if (looks.length) out.gear.looks = Object.fromEntries(looks); // the colours its maker gave it
    const left = [...ids, spare].filter((id) => id && eq.uses?.has(id)).map((id) => [id, eq.uses.get(id)]); if (left.length) out.gear.left = Object.fromEntries(left); // how worn it is
    const dies = [...ids, spare].filter((id) => id && eq.notes?.get(id)?.dies).map((id) => [id, eq.notes.get(id).dies]); if (dies.length) out.gear.dies = Object.fromEntries(dies);
    const bag = (eq.bag || []).filter((x) => !ctx.wardrobe?.lent(x.id)); if (bag.length) { out.gear.bag = bag.map((x) => clone({ ...x, from: null })); for (const { id } of bag) if (Number.isFinite(eq.ammo(id))) tot[id] ??= eq.ammo(id) + (eq.clip(id) || 0); } // what waits in his menu
  }
  const S = ctx?.spells;
  if (S?.deck) out.deck = { cards: S.deck.filter((d) => !ctx.wardrobe?.lent(d.id, true)).map((d) => ({ id: d.id, level: d.level | 0 || 1 })), selected: S.selected | 0, mana: S.mana };
  const P = ctx?.pals;
  if (P?.list) for (const p of P.list) { if (!p || p.alive === false || p.released || !p.rec) continue; const r = clone(p.rec); if (r) out.pals.push(r); }
  for (const [k, c] of carriers) { try { const v = c.snapshot?.(ctx); if (v !== undefined) out.extra[k] = clone(v); } catch (e) { console.error('[hub carry ' + k + ']', e); } }
  return out;
}
export function carrySummary(snap) {
  if (!snap) return '';
  const g = (snap.gear?.list?.length || 0) + (snap.gear?.back ? 1 : 0), d = snap.deck?.cards?.length || 0, p = snap.pals?.length || 0;
  const bits = []; if (g) bits.push(`${g} gear`); if (d) bits.push(`${d} spell${d === 1 ? '' : 's'}`); if (p) bits.push(`${p} pal${p === 1 ? '' : 's'}`);
  return bits.join(' • ');
}
export function restoreCarry(ctx, snap) {
  if (!ctx || !snap) return 0; let n = 0;
  const eq = ctx.equipment;
  if (eq && snap.gear) {
    const g = snap.gear, his = [...(g.list || []), g.back].filter(Boolean).map((id) => ({ id, left: g.left?.[id], look: g.looks?.[id], dies: g.dies?.[id] }));
    n += eq.bring?.(his, g.bag || []) || 0;
    for (const [id, total] of Object.entries(snap.gear.ammo || {})) {
      if (!eq.has?.(id)) continue;
      const a = safe(() => eq.ammo(id), Infinity), c = safe(() => eq.clip(id), 0); if (!Number.isFinite(a)) continue;
      const diff = Math.max(-a, total - (a + c)); if (diff) { try { eq.addAmmo(id, diff); } catch (e) {} }
    }
    const want = snap.gear.list?.[snap.gear.active]; const i = want ? eq.list.indexOf(want) : -1; if (i >= 0) try { eq.select(i); } catch (e) {}
  }
  const S = ctx.spells;
  if (S && snap.deck?.cards) {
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
// riding, he comes out further from the door, so that the camera fits between them. Only as far as there is ground and no wall
const ROLL_OUT = 3.6;
function rollOut(ctx, to, yaw) {
  const w = ctx.world, dir = to.clone().set(Math.sin(yaw), 0, Math.cos(yaw)), down = to.clone().set(0, -1, 0), eye = to.clone(); eye.y += 0.8;
  if (!w?.raycast || w.raycast(eye, dir, ROLL_OUT + 1.6)) return;
  for (const d of [ROLL_OUT / 2, ROLL_OUT, ROLL_OUT + 1.2]) { const hit = w.raycast(eye.clone().addScaledVector(dir, d), down, 1.6); if (!hit) return; }
  to.addScaledVector(dir, ROLL_OUT);
}
// another door, an Entrance or Lad's start in the area he is in: nothing is loaded again
function goHere(ctx, key, defOf) {
  const parts = ctx.level?.parts || [], part = String(key || '').trim() ? arrivalPart(parts, key, defOf) : parts.find((p) => p.type === 'start');
  const at = part && ctx.worldRef?.entities?.find((e) => e.part?.id === part.id && e.alive !== false);
  if (!part || (!at && part.type !== 'start')) { sound(ctx, 'empty'); toast(ctx, 'Nowhere to come out: choose where this leads in the editor'); return false; }
  const pose = arrivalPose(part, defOf, at), p = ctx.player, to = p.pos.clone().fromArray(pose.pos);
  if (at?.def?.doorway?.front && ridesAlong(p.mounted)) rollOut(ctx, to, pose.yaw);
  sound(ctx, 'whoosh', { pos: p.pos }); try { ctx.particles?.burst('sparkle', p.pos.clone().setY(p.pos.y + 1), { count: 16 }); } catch (e) {}
  p.teleport(to, pose.yaw); if (at?.def?.doorway?.front && !p.mounted) ctx.camera?.snapFront?.(); at?.arrived?.();
  sound(ctx, 'door', { pos: to, pitch: 1.2 }); try { ctx.particles?.burst('sparkle', to.clone().setY(to.y + 1), { count: 20 }); } catch (e) {}
  return true;
}
// a door that led somewhere in the same area is still there, and can be used again
export const goneThrough = (went, target) => went !== false && target !== HERE;
// o: {carry, hub:{pos:Vector3, yaw}, title, color, entrance}
export function travelVia(ctx, target, o = {}) {
  // The registry loads pieces that import this module. Look up doors through the running world.
  const defOf = (type) => ctx.registry.getDef(type);
  if (target === HERE) return goHere(ctx, o.entrance, defOf);
  const gt = gameTarget(target); const R = activeRunner(ctx);
  if(String(target).startsWith('area:')){
    const [id,...tail]=target.slice(5).split('#'),name=tail.join('#')||o.entrance;
    if(R)return R.travelTo('area:'+id,{entrance:name,flight:o.flight});
    const app=appRef(),l=switchRoom(structuredClone(ctx.level),id);
    if(!app||!l||!ctx.journey){toast(ctx,'Area is missing or empty');return false}
    const e=arrivalPart(l.parts,name,defOf);
    if(name&&!e){toast(ctx,'Arrival entrance not found');return false}
    if(app._travelling||app._travelWait)return false;
    const pose=e&&arrivalPose(e,defOf),spawnAt=pose?ctx.player.pos.clone().fromArray(pose.pos):null;
    ctx.journey.capture();bringSystems(l,ctx.journey.source);
    return app.travel(l,{flight:o.flight,areaSave:ctx.journey.source,spawnAt,spawnYaw:pose?.yaw,spawnPart:e?.id,title:room(l).label,sub:l.name});
  }
  if (R && (gt || R.levelExists?.(String(target || '').trim()))) {
    const t = gt ? String(target).trim() : 'game:' + String(target).trim();
    const from = o.hub?.pos ? { pos: [o.hub.pos.x, o.hub.pos.y, o.hub.pos.z], yaw: o.hub.yaw ?? 0 } : null;
    return R.travelTo(t, { from, entrance:o.entrance, carry: o.carry ? snapshotCarry(ctx) : null });
  }
  if (gt || inGame(target)) { sound(ctx, 'empty'); toast(ctx, `“${describeTarget(target).label}” opens when the game is played: use Play from here`); return false; }
  const res = resolveTarget(target);
  if (!res) {
    sound(ctx, 'empty');
    const d = describeTarget(target);
    toast(ctx, !String(target || '').trim() ? 'This leads nowhere yet: choose where in the editor' : d.saved ? `“${d.label}” is not saved yet: save it in the editor first` : `${d.label}: coming soon!`);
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
