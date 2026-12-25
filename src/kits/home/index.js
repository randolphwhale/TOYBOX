// Wave 3 kit 'home' entry (chunk assets/kit-home.js). Contract: CONTRACTS3.md section 17. Stream W3-07 (w3_home).
// install(ctx, world) -> ctx.kits.home (the Home service). Parts in src/parts/kit_home.js call ctx.kits.home.attach(kind, entity)
// and get a controller back (update / dispose / interaction); meshes come from partMesh() (meshes.js) and buildFurniture().
//
// Home service (H):
//   state: H.home (save object, state.js), H.bag (add/take/count/list), H.day, H.hour, H.phase ('dawn'|'day'|'dusk'|'night'),
//          H.weatherKind, H.coins / earnCoins / spend, H.commit()
//   things: H.things[kind] -> Set of controllers (plot, room, furniture, pond, bugs, dig, garden, shop, museum, tank, vivarium,
//          plinth, villager, spot, board, mailbox)
//   time:  a plot's dayMinutes drives ctx.clock (6:00 rolls the day), sleeping in a bed jumps to 7:00 next day; newDay() grows
//          crops, refills cracks, rotates shops, makes requests, delivers mail, rolls tomorrow's weather.
//   tools: Fishing Rod, Bug Net, Shovel, Watering Can (gear_home_*): while one is the active hand item its activity reads
//          attack (press / hold / release) and move (steer) through ctx.input, i.e. through the player's bindings.
//   interact: every controller may expose interact {range, label(), act(), when?()}: the nearest shows a glyph prompt
//          ('{action} Decorate'), interact presses it (runs before the hero moves, so the press never also dives).
//   ui: src/ui/home/hud.js (status strip, prompt, tool meters, catch card), src/ui/home/panels.js (shop, museum, villager talk,
//          storage, seed picker, collection log, noticeboard, mail).
// Events (ctx.events): 'homeCatch' {id, kind, size}, 'homeDay' {day}, 'homeDonate' {id}, 'homePlace' {id}, 'homeSell' {id, price}.
// Rules: triggers 'caught', 'harvested', 'placedFurniture', 'donated', 'newDay', 'slept' fire through ctx.rules.fire when present.
import { startTown } from './town.js';
import * as THREE from 'three';
import { openHome, createBag, kindOf, hash, seeded } from './state.js';
import { partMesh } from './meshes.js';
import { buildFurniture } from './models/furniture.js';
import { finishMat } from './finishes.js';
import { FURNITURE, furn } from '../../parts/kit_home.js';
import { itemInfo, FISH, BUGS, FINDS, CROPS, HABITAT_LABEL, BUG_HOST_LABEL, RARITY_LABEL, PATTERNS } from './data/nature.js';
import { REQUEST_LABEL, ACTIVITIES } from './data/folk.js';
import { finishSwatch } from './finishes.js';
import { createHomeHud } from '../../ui/home/hud.js';
import { attachHomePanels } from '../../ui/home/panels.js';
import { attachActivities } from './activities.js';
import { attachVillage } from './village.js';
import { attachDecor } from './decorate.js';
import { intoBody } from '../../play/actorFrame.js';

export const id = 'home';
export { partMesh, buildFurniture, finishMat };
export const phaseOf = (h) => { h = ((h % 24) + 24) % 24; return h >= 5 && h < 7.5 ? 'dawn' : h >= 7.5 && h < 17 ? 'day' : h >= 17 && h < 19.5 ? 'dusk' : 'night'; };
const _v = new THREE.Vector3();
export const TOOL_IDS = { home_rod: 'rod', home_net: 'net', home_shovel: 'shovel', home_can: 'can' };

export function install(ctx, world) {
  const store = openHome(ctx); const home = store.home;
  const H = {
    id, ctx, world, home, store, persistent: store.persistent, things: {}, ctl: new Map(), disposed: false, time: 0,
    get day() { return home.day; },
    get hour() { return ctx.clock?.active ? ctx.clock.hours : home.hour; },
    get phase() { return phaseOf(H.hour); },
    get weatherKind() { return ctx.weather?.kind || 'clear'; },
    get coins() { return ctx.game?.coins ?? home.sparks; },
    rng: (key) => seeded(String(ctx.level?.name || 'lvl') + '|' + key + '|' + home.day),
    hash,
  };
  H.data = { FISH, BUGS, FINDS, CROPS, HABITAT_LABEL, BUG_HOST_LABEL, RARITY_LABEL, PATTERNS, itemInfo, REQUEST_LABEL, ACTIVITIES, finishSwatch, kindOf }; // for src/ui/home (app chunk)
  const emit = (n, p) => { try { ctx.events?.emit?.(n, p); } catch (e) {} };
  const rule = (n, p) => { try { ctx.rules?.fire?.(n, p); } catch (e) {} };
  H.emit = emit; H.rule = rule;
  H.toast = (t) => { try { H.hud?.toast(t); } catch (e) {} };
  H.sfx = (n, o) => { try { ctx.audio?.play?.(n, { volume: 0.6, ...(o || {}) }); } catch (e) {} };
  H.fx = (k, pos, o) => { try { ctx.particles?.burst?.(k, pos, o || {}); } catch (e) {} };
  H.bag = createBag(home, (op, idd, n) => { H.hud?.dirty(); emit('homeBag', { op, id: idd, n }); });
  H.commit = () => { if (ctx.game && Number.isFinite(ctx.game.coins)) home.sparks = ctx.game.coins; home.hour = H.hour; store.commit(); };
  // ---- purse: coins live on ctx.game (GameState) while playing; mirrored into the save (home.sparks, its name from when shops took sparks) so they persist inside a game
  if (ctx.game && store.persistent && home.sparks > 0 && !ctx.game._homeLoaded) { ctx.game._homeLoaded = true; try { ctx.game.earnCoins(home.sparks, 'home'); } catch (e) { ctx.game.coins = (ctx.game.coins || 0) + home.sparks; } }
  H.earnCoins = (n, why) => { n = Math.round(n); if (ctx.game?.earnCoins) ctx.game.earnCoins(n, why || 'home'); else home.sparks = Math.max(0, home.sparks + n); home.sparks = ctx.game ? ctx.game.coins : home.sparks; H.hud?.dirty(); };
  H.spend = (n) => { n = Math.round(n); if (ctx.game?.spendCoins) { const ok = ctx.game.spendCoins(n); if (ok) home.sparks = ctx.game.coins; H.hud?.dirty(); return ok; } if (home.sparks < n) return false; home.sparks -= n; H.hud?.dirty(); return true; };
  H.heal = (n = 1) => { try { const g = ctx.game; if (g && g.hearts < g.maxHearts) { if (g.heal) g.heal(n); else g.hearts = Math.min(g.maxHearts, g.hearts + n); return true; } } catch (e) {} return false; };
  H.canAfford = (n) => (H.coins || 0) >= n;
  // ---- registry of controllers
  H.attach = (kind, ent) => {
    const set = H.things[kind] || (H.things[kind] = new Set());
    const make = H.factories[kind]; if (!make) return null;
    let c = null; try { c = make(ent); } catch (e) { console.error('[home] attach ' + kind, e); return null; }
    if (!c) return null;
    c.kind = kind; c.ent = ent; set.add(c); H.ctl.set(ent, c);
    const off = c.dispose; c.dispose = () => { set.delete(c); H.ctl.delete(ent); try { off?.call(c); } catch (e) {} };
    return c;
  };
  H.list = (kind) => [...(H.things[kind] || [])];
  H.first = (kind) => H.list(kind)[0] || null;
  H.factories = {}; H.onStart = [];
  H.nearest = (kind, pos, max = Infinity, pred) => { let b = null, bd = max * max; for (const c of H.things[kind] || []) { if (!c.ent?.pos || c.ent.alive === false || (pred && !pred(c))) continue; const d = c.ent.pos.distanceToSquared(pos); if (d < bd) { bd = d; b = c; } } return b; };
  // ---- items: names and records
  H.infoOf = (idd) => { if (String(idd).startsWith('f:')) { const f = furn(String(idd).slice(2)); return f ? { id: idd, name: f.label, kind: 'furniture', value: Math.round(f.price / 4), f } : null; } if (String(idd).startsWith('w:')) { const fi = H.finishInfo?.(String(idd).slice(2)); return fi ? { id: idd, name: fi.name, kind: 'finish', value: Math.round(fi.price / 4), fi } : null; } return itemInfo(idd); };
  H.nameOf = (idd) => H.infoOf(idd)?.name || String(idd);
  H.record = (idd, size) => { const r = home.rec[idd] || (home.rec[idd] = { n: 0, big: 0 }); const isNew = r.n === 0; r.n++; if (size && size > r.big) { const was = r.big; r.big = size; return { isNew, best: was > 0 }; } return { isNew, best: false }; };
  H.stat = (k, d = 1) => { home.stats[k] = (home.stats[k] || 0) + d; };
  // ---- time and days
  let lastHour = null;
  H.newDay = (why = 'clock') => {
    const own = ctx.sky?.owns; // the level's Sky settings run time: they announce the day and pick the weather
    home.day++; if (!own) home.hour = 7; lastHour = null;
    try { for (const fn of H.onDay) fn(home.day, why); } catch (e) { console.error('[home] newDay', e); }
    emit('homeDay', { day: home.day }); if (!own) rule('newDay', { day: home.day });
    H.applyWeather(); H.commit(); H.hud?.dirty();
    if (!own) H.hud?.banner(`Day ${home.day}`, H.forecastLine());
  };
  H.onDay = [];
  H.rollWeather = (day) => { const plot = H.first('plot'); const clim = plot?.climate || 'mild'; const r = seeded(String(ctx.level?.name) + '|wx|' + day)(); if (clim === 'snowy') return r < 0.5 ? 'snow' : r < 0.7 ? 'clear' : r < 0.85 ? 'fog' : 'storm'; if (clim === 'dry') return r < 0.85 ? 'clear' : r < 0.95 ? 'wind' : 'storm'; return r < 0.52 ? 'clear' : r < 0.76 ? 'rain' : r < 0.84 ? 'fog' : r < 0.92 ? 'wind' : 'storm'; };
  H.todayWeather = () => ctx.sky?.ownsWeather ? ctx.weather?.kind || 'clear' : home.wxToday || H.rollWeather(home.day);
  H.applyWeather = () => {
    if (ctx.sky?.ownsWeather) return;
    const plot = H.first('plot'); if ((!plot && !H.town) || (plot && plot.weatherMode !== 'daily') || !ctx.weather?.set) return;
    const k = home.wxDay === home.day && home.wxToday || home.wxNext || H.rollWeather(home.day); home.wxDay = home.day; home.wxNext = null; home.wxToday = k;
    try { ctx.weather.set(k, { intensity: k === 'storm' ? 1 : 0.8 }); } catch (e) {}
  };
  H.forecastLine = () => { const k = ctx.sky?.ownsWeather ? ctx.sky.forecast() : home.wxNext || H.rollWeather(home.day + 1); return 'Tomorrow: ' + ({ clear: 'sunny', rain: 'rain', storm: 'storms', fog: 'fog', snow: 'snow', wind: 'breezy' }[k] || k); };
  function syncCalendar() {
    const day=ctx.clock.calendar.serviceDay;
    if(!Number.isFinite(day))return;
    if(home.lastServiceDay==null){ home.lastServiceDay=day; H.commit(); }
    // One welcome-back day, including after long absences. Never duplicate
    // a gift when the operating system clock moves backwards.
    if(day>home.lastServiceDay){home.lastServiceDay=day;H.newDay('calendar');}
  }
  H.chooseWeather = (k) => { if (!ctx.sky?.ownsWeather || !ctx.sky.setNext(k)) home.wxNext = k; };
  H.sleep = (o = {}) => {
    if (ctx.sky?.owns) { // a rest always heals; time moves only if the level lets sleep move it
      const rest = () => { const moved = ctx.sky.sleep(o); home.hour = H.hour; if (!o.hours) { rule('slept', {}); H.heal(99); } H.commit(); H.toast(o.hours ? 'A lovely nap' : moved ? 'Good morning!' : 'Rested.'); };
      if (H.hud?.fade) H.hud.fade(rest); else rest(); return;
    }
    const cal=ctx.clock?.calendar;
    if(cal){
      if(cal.source==='computer'){
        H.heal(99); H.toast('Rested. The calendar follows your computer.'); return;
      }
      cal.advance(o.hours || (H.hour<cal.reset ? 7-H.hour : 31-H.hour));
      syncCalendar();
      if(!o.hours){rule('slept',{});H.heal(99);}
      H.commit(); H.toast(o.hours?'A lovely nap':'Good morning!'); return;
    }
    if (o.hours) { const h = (H.hour + o.hours) % 24; if (H.hour + o.hours >= 24 + 6) H.newDay('nap'); if (ctx.clock?.active) ctx.clock.set(h); else home.hour = h; H.toast('A lovely nap'); return; }
    H.hud?.fade(() => { if (ctx.clock?.active) ctx.clock.set(7); H.newDay('sleep'); rule('slept', {}); H.heal(99); });
  };
  // ---- interaction (nearest wins, facing breaks ties), runs in the 'world' phase: after entities, before the player
  H.near = null;
  H.nearBlocks = () => false; // tools read attack, interact reads action: a prompt nearby never blocks a tool
  const _to = new THREE.Vector3();
  const pickInteract = () => {
    const p = ctx.player; if (!p || p.dead || p.mounted || H.busy()) return null;

    let best = null, bs = Infinity; const fx = Math.sin(p.yaw || 0), fz = Math.cos(p.yaw || 0);
    for (const c of H.ctl.values()) {
      const it = c.interact; if (!it || c.ent?.alive === false || c.ent?.inactive) continue;
      if (it.when && !it.when()) continue;
      const pos = it.pos ? it.pos() : c.ent.pos; if (!pos) continue;
<<<<<<< HEAD
      const dx = pos.x - p.pos.x, dz = pos.z - p.pos.z, dy = p.pos.y - pos.y; const r = it.range ?? 1.8;
      if (dy < -2 || dy > 2.6) continue; const side = ctx.kits?.view?.sideReach?.(dx, dz), d2 = side != null ? side * side : dx * dx + dz * dz; if (d2 > r * r) continue;
=======
      const to = intoBody(ctx, p, _to.copy(pos).sub(p.pos)), dx = to.x, dz = to.z, dy = -to.y; const r = it.range ?? 1.8;
      if (dy < -2 || dy > 2.6) continue; const d2 = dx * dx + dz * dz; if (d2 > r * r) continue;
>>>>>>> origin/claude/project-thread-esdiiy
      const d = Math.sqrt(d2) || 1e-3; const facing = (dx * fx + dz * fz) / d; const s = d - facing * 0.6 + (it.priority || 0);
      if (s < bs) { bs = s; best = c; }
    }
    // a person, a sign or a plain piece in front of Lad has the prompt, unless a home piece is nearer (fixtures.js gives way then)
    const other = ctx._npcHub?.near;
    if (other && (!best || best.interact.ambient || !other.isFixture || other.pos.distanceTo(p.pos) <= best.ent.pos.distanceTo(p.pos))) return null;
    return best;
  };
  H.busy = () => !!(H.panelOpen || H.decor?.active || H.act?.locked());
  // ---- the per-substep system
  const sys = {
    name: 'home',
    update(dt) {
      if (H.disposed) return;
      H.time += dt;
      // clock rollover
      if (ctx.sky?.owns) home.hour = H.hour;
      else if(ctx.clock?.calendar){if(H.started)syncCalendar();home.hour=H.hour;}
      else if (ctx.clock?.active) { const h = ctx.clock.hours; if (lastHour != null && lastHour < 6 && h >= 6 && lastHour > 3) H.newDay('clock'); lastHour = h; home.hour = h; }
      try { H.act?.update(dt); } catch (e) { console.error('[home act]', e); }
      try { H.village?.update(dt); } catch (e) { console.error('[home village]', e); }
      try { H.decor?.update(dt); } catch (e) { console.error('[home decor]', e); }
      for (const c of H.ctl.values()) if (c.tick) { try { c.tick(dt); } catch (e) { console.error('[home tick ' + c.kind + ']', e); c.tick = null; } }
      const inp = ctx.input;
      H.near = pickInteract();
      if (H.near && inp?.action?.pressed && !(ctx._npcHub?.near) && !ctx._npcHub?.panel) {
        inp.action.pressed = false; if (inp.attack) inp.attack.pressed = false; if (inp.spin) inp.spin.pressed = false;
        const used = H.near.ent; try { H.near.interact.act(); } catch (e) { console.error('[home interact]', e); }
        ctx.inside?.used(used);
      }
    },
    frameUpdate(dt) { if (!H.disposed) { try { H.decor?.frame(dt); } catch (e) { console.error('[home decor frame]', e); } try { H.hud?.frame(dt); } catch (e) { console.error('[home hud]', e); } } },
    dispose() { H.dispose(); },
  };
  H.dispose = () => { if (H.disposed) return; H.disposed = true; try { H.decor?.dispose(); } catch (e) {} try { H.act?.dispose(); } catch (e) {} try { H.village?.dispose(); } catch (e) {} try { H.hud?.dispose(); } catch (e) {} try { H.panels?.closeAll?.(); } catch (e) {} H.commit(); };
  // sub-systems (each adds factories, onDay hooks and its own update)
  H.act = attachActivities(H); H.village = attachVillage(H); H.decor = attachDecor(H);
  try { H.hud = createHomeHud(H); } catch (e) { console.error('[home] hud', e); H.hud = null; }
  try { attachHomePanels(H); } catch (e) { console.error('[home] panels', e); H.panels = null; }
  try { ctx.registerSystem?.(sys, { phase: 'world', name: 'home', pausable: true, builtin: true }); } catch (e) { console.error('[home] registerSystem', e); }
  // first frame after the level is built: plots configure the clock, the world gets today's state
  H.started = false;
  H.start = () => {
    if (H.started) return; H.started = true;
    const plot = H.first('plot');
    if (plot) plot.begin?.();
    startTown(H, H.first('board'));
    for (const fn of H.onStart) { try { fn(); } catch (e) { console.error('[home start]', e); } }
    H.hud?.dirty();
  };
  return H;
}
export default { id, install, partMesh, buildFurniture, finishMat };
export { FURNITURE };
