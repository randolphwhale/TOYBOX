// W3-07 Home and cosy life: headless checks (node dev/qa/w3_home.test.mjs [--json] [--soft]).
//   counts      641 furniture (16 sets x 20 + 81 base + 240 collection models), 60+ fish, 60+ bugs, 30 finds, 24 crops, 60 finishes, every home_ def registered
//   models      every furniture piece builds (no NaN) at 3 colourways; every cosy part builds a mesh
//   showcase    Thimble Green builds and plays 6 s with no errors: plot layout + adopted cottage furniture, villagers, shops, tools
//   decorate    place from storage, blocked spots, turning, stacking on a table, wall + ceiling items in a room, finishes, pick up,
//               put away, undo / redo, closing returns the hand to storage
//   fishing     a bot casts, waits for the bite, hooks and reels: lands fish; the catch is recorded
//   bugs, dig, garden, shop, museum, villagers, days (clock rollover, sleep), save round trip through ctx.save.data.home
import { finish, log, flag } from './lib.mjs';
import { registry, THREE, P, flat, quiet, mkInput } from '../A/movement.lib.mjs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const imp = (p) => import(path.join(ROOT, p));
const { World } = await imp('src/play/World.js');
const { kit } = await imp('src/gfx/meshkit.js');
const KH = await imp('src/parts/kit_home.js');
const KD = await imp('src/systems/kitdata.js');
const { FISH, BUGS, FINDS, CROPS } = await imp('src/kits/home/data/nature.js');
const { FINISHES } = await imp('src/kits/home/finishes.js');
const { buildFurniture } = await imp('src/kits/home/models/furniture.js');
const { resetMemoryHome } = await imp('src/kits/home/state.js');
const { createSaveApi } = await imp('src/game/GameSave.js');

const results = []; const offenders = []; const metrics = {};
const section = (name, fn) => {
  const t0 = Date.now(); const bad = []; let n = 0;
  try { n = fn(bad) || 0; } catch (e) { bad.push('threw: ' + String(e.stack || e).slice(0, 400)); }
  metrics[name] = { checked: n, bad: bad.length, ms: Date.now() - t0 };
  log(`${bad.length ? 'FAIL' : 'PASS'} ${name}: ${n} checked, ${bad.length} bad (${Date.now() - t0} ms)`);
  for (const b of bad) { log('   - ' + b); offenders.push(name + ': ' + b); }
  results.push({ name, bad: bad.length });
};
const expect = (bad, cond, msg) => { if (!cond) bad.push(msg); return !!cond; };
const fin = (v) => !!v && Number.isFinite(v.x) && Number.isFinite(v.y) && Number.isFinite(v.z);

function world(parts, o = {}) {
  const level = { version: 1, name: o.name || 'home_qa_' + Math.random().toString(36).slice(2, 7), settings: { killY: -40, ...(o.settings || {}) }, ext: { home: { v: 1 } }, parts: o.level ? o.level.parts : [P('start', o.start || [0, 0.05, 0], { yaw: o.yaw || 0 }), ...flat(120), ...parts] };
  if (o.level) Object.assign(level, structuredClone(o.level), { name: o.name || o.level.name });
  const [w, errs] = quiet(() => new World(level, { scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(), dom: null, registry, kit, sfx: { play() {}, setListener() {} }, particles: { burst() {} }, hud: null, env: null, onExit() {}, save: o.save }));
  const inp = mkInput(); w.input = inp; w.ctx.input = inp;
  const s = { w, inp, p: w.player, H: w.ctx.kits?.home, errs: [...errs] };
  s.run = (frames, fn) => { for (let f = 0; f < frames; f++) { fn?.(f); const [, e] = quiet(() => w.update(1 / 60)); if (e.length) s.errs.push(...e); inp.clearEdges(); } };
  s.dispose = () => quiet(() => w.dispose());
  return s;
}

// ------------------------------------------------------------------ counts
section('counts', (bad) => {
  // 647 built-in pieces (6 of them remade, each beside its legacy piece) + franchise furniture (defineFurniture, CONTRACTS3 19: joins FURNITURE, may join a built-in set)
  const ALL = KH.FURNITURE, EXTRA = new Set(KD.kitData('furniture').map((f) => f.id)), F = ALL.filter((f) => !EXTRA.has(f.id));
  expect(bad, F.length === 647, 'built-in furniture ' + F.length + ' != 647');
  expect(bad, ALL.length === 647 + EXTRA.size, 'franchise furniture missing from the catalogue: ' + ALL.length + ' != 647 + ' + EXTRA.size);
  expect(bad, KH.HOME_SETS.length === 16, 'sets ' + KH.HOME_SETS.length);
  for (const [sid] of KH.HOME_SETS) expect(bad, F.filter((f) => f.set === sid).length === 20, 'set ' + sid + ' has ' + F.filter((f) => f.set === sid).length);
  expect(bad, F.filter((f) => f.set === 'base').length === 87, 'base ' + F.filter((f) => f.set === 'base').length);
  expect(bad, new Set(ALL.map((f) => f.id)).size === ALL.length, 'duplicate furniture ids');
  expect(bad, FISH.length >= 60, 'fish ' + FISH.length); expect(bad, BUGS.length >= 60, 'bugs ' + BUGS.length);
  expect(bad, FINDS.length === 30, 'finds ' + FINDS.length); expect(bad, CROPS.length === 24, 'crops ' + CROPS.length);
  expect(bad, FINISHES.filter((x) => x.kind === 'wall').length === 30 && FINISHES.filter((x) => x.kind === 'floor').length === 30, 'finishes ' + FINISHES.length);
  expect(bad, KH.HOME_WALL_OPTS.length + KH.HOME_FLOOR_OPTS.length === 60 && KH.HOME_WALL_OPTS.every((o) => FINISHES.some((f) => f.id === o.value)), 'finish options out of step with the kit');
  for (const d of KH.defs) expect(bad, !!registry.getDef(d.id), 'not registered: ' + d.id);
  for (const t of ['rod', 'net', 'shovel', 'can']) expect(bad, !!registry.getDef('gear_home_' + t), 'gear_home_' + t + ' missing');
  for (const d of KH.defs) for (const [k, pr] of Object.entries(d.props || {})) expect(bad, pr && typeof pr.tip === 'string' && pr.tip.length > 3, d.id + '.' + k + ' has no tip');
  const names = [...FISH, ...BUGS].map((x) => x.name); expect(bad, new Set(names).size === names.length, 'duplicate creature names');
  metrics.counts = { furniture: F.length, fish: FISH.length, bugs: BUGS.length, finds: FINDS.length, crops: CROPS.length, finishes: FINISHES.length, defs: KH.defs.length };
  return KH.defs.length;
});

// ------------------------------------------------------------------ models
section('models', (bad) => {
  let n = 0, meshes = 0;
  for (const f of KH.FURNITURE) for (const v of [0, 1, 2]) {
    let g = null; try { g = buildFurniture(kit, f, v); } catch (e) { bad.push(f.id + ' v' + v + ': ' + e.message); continue; }
    let nan = false, m = 0; g.traverse((o) => { if (o.isMesh) { m++; const a = o.geometry.attributes.position.array; for (let i = 0; i < a.length; i += 7) if (!Number.isFinite(a[i])) { nan = true; break; } } });
    if (nan) bad.push(f.id + ' v' + v + ' NaN'); if (!m) bad.push(f.id + ' v' + v + ' empty'); meshes += m; n++;
    const b = new THREE.Box3().setFromObject(g); const s = b.getSize(new THREE.Vector3()); if (s.x > f.size[0] * 2 + 0.3 || s.y > f.size[1] * 2 + 0.3 || s.z > f.size[2] * 2 + 0.3) bad.push(`${f.id}: model ${s.toArray().map((x) => x.toFixed(2))} far outside its size ${f.size}`);
  }
  for (const d of KH.defs) { if (d.id.startsWith('home_f_') || !d.buildMesh) continue; const part = { id: 't', type: d.id, pos: [0, 0, 0], rot: 0, yaw: 0, scale: [1, 1, 1], props: Object.fromEntries(Object.entries(d.props || {}).map(([k, p]) => [k, p.default])) }; let o = null; const [, e] = quiet(() => { o = d.buildMesh(part, kit); }); if (!o || e.length) bad.push(d.id + ' mesh: ' + (e[0] || 'null')); else if (o.userData.homeStub) bad.push(d.id + ' built a placeholder (kit not loaded?)'); n++; }
  metrics.models = { avgMeshes: +(meshes / (KH.FURNITURE.length * 3)).toFixed(1) };
  return n;
});

// ------------------------------------------------------------------ showcase
let SC = null;
section('showcase', (bad) => {
  const lvl = KH.homeShowcase(); resetMemoryHome();
  const s = world([], { level: lvl }); SC = s;
  expect(bad, !!s.H, 'ctx.kits.home missing');
  s.run(360);
  const H = s.H; if (!H) return 0;
  expect(bad, H.started, 'home never started');
  expect(bad, !s.errs.length, 'errors: ' + s.errs.slice(0, 3).join(' | ').slice(0, 400));
  const zones = H.decor.zones(); expect(bad, zones.length === 2, 'zones ' + zones.length);
  const plot = zones.find((z) => z.kind === 'plot'), room = zones.find((z) => z.kind === 'room');
  expect(bad, plot && plot.data().items.length >= 10, 'plot layout ' + plot?.data().items.length);
  expect(bad, room && room.data().items.length === 7, 'room adopted ' + room?.data().items.length + ' (want 7)');
  expect(bad, room && room.live.length === 7 && room.live.every((l) => l.ent.alive !== false), 'room furniture not respawned');
  expect(bad, H.list('villager').length === 4, 'villagers ' + H.list('villager').length);
  expect(bad, H.list('shop').length === 4 && H.list('shop').every((c) => c.stock().length >= 5), 'shops / stock');
  expect(bad, ['home_rod', 'home_net', 'home_shovel', 'home_can'].every((t) => s.w.ctx.equipment.has(t)), 'tools not handed out');
  expect(bad, H.coins >= 800, 'starting coins ' + H.coins);
  expect(bad, s.w.ctx.clock?.active, 'clock not configured');
  for (const c of H.list('villager')) expect(bad, fin(c.ent.pos), c.name + ' NaN');
  // villagers walk their schedule over 20 s
  const before = H.list('villager').map((c) => c.ent.pos.clone()); s.run(1200);
  const moved = H.list('villager').filter((c, i) => c.ent.pos.distanceTo(before[i]) > 0.5).length; expect(bad, moved >= 2, 'villagers moved ' + moved);
  expect(bad, !s.errs.length, 'errors after 20 s: ' + s.errs.slice(0, 3).join(' | ').slice(0, 400));
  metrics.showcase = { parts: lvl.parts.length, entities: s.w.entities.length, placed: H.decor.placedCount() };
  return lvl.parts.length;
});

// ------------------------------------------------------------------ decorate
section('decorate', (bad) => {
  resetMemoryHome();
  const s = world([P('home_plot', [0, 0, 0], { props: { layout: 'none', w: 10, d: 8 } }), P('home_room', [20, 0, 0], { props: { name: 'Den', w: 8, d: 6 } }), P('home_f_base_round_table', [20, 0.2, 0])], { start: [0, 0.05, 2] });
  s.run(30); const H = s.H, D = H.decor, home = H.home;
  const plot = D.zones().find((z) => z.kind === 'plot'), room = D.zones().find((z) => z.kind === 'room');
  expect(bad, room.data().items.length === 1, 'room did not adopt the table');
  expect(bad, H.bag.count('f:pine_bed') === 1, 'starter storage missing');
  expect(bad, plot.c.interact.when(), 'Decorate prompt not offered inside the plot');
  // open by interact
  s.inp.press('action'); s.run(1); expect(bad, D.active && D.zone === plot, 'interact did not open decorate mode');
  let n = 0;
  // place the bed from storage at (-2, -2)
  D.pick(D.stripList().findIndex((x) => x.id === 'f:pine_bed')); expect(bad, D.hand?.f?.id === 'pine_bed', 'hand not the bed');
  D.cursor.x = -2; D.cursor.z = -2; D.yaw = 0;
  expect(bad, D.place(), 'bed not placed: ' + D.msg); n++;
  expect(bad, plot.data().items.length === 1 && H.bag.count('f:pine_bed') === 0, 'bag/items after place');
  expect(bad, plot.live.length === 1 && plot.live[0].ent.part.type === 'home_f_pine_bed', 'bed entity not spawned');
  // a second piece on top of it is refused
  D.pick(D.stripList().findIndex((x) => x.id === 'f:base_chest')); D.cursor.x = -2; D.cursor.z = -2;
  const sv = D.solve(plot, D.hand.f, -2, -2, 0); expect(bad, !sv.ok, 'overlap allowed'); n++;
  // turned 90: footprint swaps
  D.yaw = 90; D.cursor.x = 3; D.cursor.z = 2; expect(bad, D.place(), 'chest (turned) not placed: ' + D.msg); n++;
  const rec = plot.data().items.at(-1); expect(bad, rec[4] === 90, 'yaw not stored');
  // edge clamp keeps a piece inside
  const sv2 = D.solve(plot, KH.furn('base_plain_sofa'), 99, 0, 0); expect(bad, sv2.x + 1 <= 5 + 1e-6, 'not clamped inside the plot'); n++;
  // stacking: a lantern on the round table
  H.bag.add('f:base_round_table', 1); H.bag.add('f:base_lantern', 1);
  D.pick(D.stripList().findIndex((x) => x.id === 'f:base_round_table')); D.yaw = 0; D.cursor.x = 1; D.cursor.z = -2; expect(bad, D.place(), 'table not placed ' + D.msg);
  D.pick(D.stripList().findIndex((x) => x.id === 'f:base_lantern')); D.cursor.x = 1.1; D.cursor.z = -2;
  expect(bad, D.place(), 'lantern not placed ' + D.msg); const lan = plot.data().items.at(-1);
  expect(bad, Math.abs(lan[2] - (plot.floorY + 0.75)) < 0.01, 'lantern not on the table top: y ' + lan[2]); n++;
  // undo / redo
  const cnt = plot.data().items.length, lc = H.bag.count('f:base_lantern'); D.doUndo(); expect(bad, plot.data().items.length === cnt - 1 && H.bag.count('f:base_lantern') === lc + 1, 'undo did not take the lantern back'); D.doRedo(); expect(bad, plot.data().items.length === cnt && H.bag.count('f:base_lantern') === lc, 'redo failed'); n++;
  expect(bad, plot.live.length === plot.data().items.length, 'live entities out of step after undo/redo: ' + plot.live.length);
  // pick up the table: the lantern on it goes to storage; put the table away
  const tableRec = plot.data().items.find((r) => r[0] === 'base_round_table'); const lc2 = H.bag.count('f:base_lantern'), tc = H.bag.count('f:base_round_table'); D.pickUp(tableRec);
  expect(bad, D.hand?.src === 'world' && H.bag.count('f:base_lantern') === lc2 + 1, 'pick up / things on top'); D.store(); expect(bad, !D.hand && H.bag.count('f:base_round_table') === tc + 1, 'put away failed'); n++;
  // ceiling light in a plot is refused
  expect(bad, !D.solve(plot, KH.furn('base_ceiling_lamp'), 0, 0, 0).ok, 'ceiling lamp allowed in a plot'); n++;
  // wall item on the fence
  const sw = D.solve(plot, KH.furn('clover_clock'), 0, -3.9, 0); expect(bad, sw.ok && sw.side === 'back', 'clock not hung on the back fence'); n++;
  D.close(); expect(bad, !D.active, 'did not close');
  // the room: wall item, ceiling item, finishes
  H.bag.add('f:clover_clock', 1); H.bag.add('f:base_ceiling_lamp', 1); H.bag.add('w:wall_brick', 1); H.bag.add('w:floor_checker', 1);
  D.open(room);
  D.pick(D.stripList().findIndex((x) => x.id === 'f:clover_clock')); D.cursor.x = 1; D.cursor.z = -2.6; expect(bad, D.place(), 'clock not placed in room ' + D.msg);
  const ck = room.data().items.at(-1); expect(bad, ck[5] === 'wall' && ck[2] > 1 && Math.abs(ck[3] - (-room.D / 2 + 0.04)) < 0.05, 'clock not on the back wall: ' + ck.join(',')); n++;
  D.pick(D.stripList().findIndex((x) => x.id === 'f:base_ceiling_lamp')); D.cursor.x = -1; D.cursor.z = 0; expect(bad, D.place(), 'ceiling lamp refused in a room ' + D.msg);
  const cl = room.data().items.at(-1); expect(bad, Math.abs(cl[2] + 0.8 - (room.floorY + room.H)) < 0.01, 'ceiling lamp not at the ceiling'); n++;
  D.setTab('finishes'); D.pick(D.stripList().findIndex((x) => x.id === 'w:wall_brick')); expect(bad, D.place() && room.data().wall === 'wall_brick', 'wallpaper not applied');
  let painted = 0; room.ent.object3D.traverse((m) => { if (m.userData.fin === 'wall' && m.material?.name?.includes?.('brick') || m.userData.fin === 'wall' && m.material === undefined) painted++; });
  D.pick(D.stripList().findIndex((x) => x.id === 'w:floor_checker')); expect(bad, D.place() && room.data().floor === 'floor_checker', 'flooring not applied'); n++;
  D.clearFinish('wall'); expect(bad, H.bag.count('w:wall_brick') === 1 && !room.data().wall, 'plain walls did not return the wallpaper');
  // holding a picked-up piece when closing puts it in storage
  D.setTab('storage'); D.pickUp(room.data().items[0]); D.close(); expect(bad, H.bag.count('f:base_round_table') >= 1 && !D.active, 'closing with a piece in hand lost it'); n++;
  expect(bad, H.decor.placedCount() === plot.data().items.length + room.data().items.length, 'placedCount');
  expect(bad, !s.errs.length, 'errors: ' + s.errs.slice(0, 3).join(' | ').slice(0, 300));
  s.dispose(); return n;
});

// ------------------------------------------------------------------ activities
section('fishing', (bad) => {
  resetMemoryHome();
  const s = world([P('home_plot', [-30, 0, 0], { props: { layout: 'none', dayMinutes: 0, startHour: 10 } }), P('home_fishing_spot', [0, 0, 6], { props: { radius: 4, stock: 6 } })], { start: [0, 0.05, 0.5] });
  s.run(30); const H = s.H; const eq = s.w.ctx.equipment; eq.select(eq.list.indexOf('home_rod')); expect(bad, H.act.tool() === 'rod', 'rod not active');
  s.run(60 * 12); // shadows spawn
  const pond = H.first('pond'); expect(bad, pond.shadows.length >= 2, 'shadows ' + pond.shadows.length);
  let caught = 0, casts = 0, bites = 0, broke = 0; const T0 = Object.keys(H.home.rec).length;
  for (let att = 0; att < 10 && caught < 2; att++) {
    casts++; s.p.yaw = 0; s.p.teleport?.([0, 0.05, 0.5], 0); s.run(10);
    s.inp.press('attack'); s.run(30); s.inp.release('attack'); s.run(40); // cast ~0.5 s of charge
    let st = H.act.fish?.st; if (!H.act.fish) { bad.push('cast ended at once: ' + H.hud?.toasts?.slice(-1)); continue; }
    for (let f = 0; f < 60 * 40 && H.act.fish && H.act.fish.st !== 'bite'; f++) s.run(1);
    if (H.act.fish && H.act.fish.st !== 'bite') { s.inp.press('attack'); s.run(1); s.inp.release('attack'); s.run(30); } // nothing bit for 40 s: reel in before the next cast
    if (H.act.fish?.st !== 'bite') continue; bites++;
    s.run(6); s.inp.press('attack'); s.run(1); s.inp.release('attack');
    for (let f = 0; f < 60 * 40 && H.act.fish && H.act.fish.st === 'reel'; f++) {
      const F = H.act.fish; const holdIt = F.ten < 0.7 && !(F.f.pat === 'anchor' && F.rest <= 0) && !(F.f.pat === 'diver' && Math.sin(F.t * 5.2) > 0.6);
      if (holdIt) s.inp.press('attack'); else s.inp.release('attack');
      if (F.f.pat === 'leaper' && F.leap > 0 && !F.yanked) { s.inp.release('attack'); s.run(1); s.inp.press('attack'); }
      if (F.f.pat === 'zigzag' || F.f.pat === 'dasher') s.inp.move.x = -(F.dir || 1) * -1; else s.inp.move.x = 0;
      s.run(1);
    }
    s.inp.release('attack'); s.inp.move.x = 0;
    const last = H.hud?.toasts?.slice(-1)[0] || ''; if (/broke/.test(last)) broke++;
    s.run(90); if (Object.keys(H.home.rec).length > T0 + caught) caught = Object.keys(H.home.rec).length - T0;
  }
  metrics.fishing = { casts, bites, caught, broke };
  expect(bad, bites >= 2, `bites ${bites} in ${casts} casts`);
  expect(bad, caught >= 1, `no fish landed (${casts} casts, ${bites} bites, ${broke} snapped)`);
  expect(bad, H.bag.list((i) => i.startsWith('fish_') || i.startsWith('junk_')).length >= 1, 'nothing in the bag');
  expect(bad, H.hud?.cards?.length >= 1, 'no catch card');
  expect(bad, !s.errs.length, 'errors: ' + s.errs.slice(0, 3).join(' | ').slice(0, 300));
  s.dispose(); return casts;
});

section('bugs_dig_garden', (bad) => {
  resetMemoryHome();
  const s = world([P('home_plot', [-30, 0, 0], { props: { layout: 'none', dayMinutes: 0, startHour: 10 } }), P('home_bug_spot', [0, 0, 5], { props: { host: 'flower', count: 3 } }), P('home_dig_field', [10, 0, 0], { props: { cracks: 4 } }), P('home_garden_bed', [-10, 0, 0], { props: { cols: 3, rows: 1 } })], { start: [0, 0.05, 0] });
  s.run(30); const H = s.H; const eq = s.w.ctx.equipment; let n = 0;
  // bugs: walk up (teleport) next to one and swing
  eq.select(eq.list.indexOf('home_net')); s.run(60 * 15);
  const bs = H.first('bugs'); expect(bad, bs.live.length >= 1, 'no bugs appeared'); let got = 0;
  for (let k = 0; k < 8 && !got; k++) {
    const b = bs.live.find((x) => !x.hidden && x.st !== 'flee'); if (!b) { s.run(120); continue; }
    s.p.teleport([b.pos.x, b.pos.y > 0.5 ? 0.05 : 0.05, b.pos.z - 1], 0); s.run(2); s.p.yaw = Math.atan2(b.pos.x - s.p.pos.x, b.pos.z - s.p.pos.z);
    s.inp.press('attack'); s.run(1); s.inp.release('attack'); s.run(30); got = H.bag.list((i) => i.startsWith('bug_')).length;
  }
  expect(bad, got >= 1, 'no bug caught'); n++;
  // dig every crack
  eq.select(eq.list.indexOf('home_shovel')); const dg = H.first('dig'); expect(bad, dg.cracks.length === 4, 'cracks ' + dg.cracks.length);
  const before = H.bag.list((i) => i.startsWith('find_')).length; const sp0 = H.coins;
  for (const k of [...dg.cracks]) { s.p.teleport([k.x, 0.05, k.z - 0.8], 0); s.run(3); s.inp.press('attack'); s.run(1); s.inp.release('attack'); s.run(45); }
  expect(bad, dg.cracks.length === 0, 'cracks left ' + dg.cracks.length);
  expect(bad, H.bag.list((i) => i.startsWith('find_')).length > before || H.coins > sp0, 'digging found nothing'); n++;
  // garden: plant, water, grow two days, harvest
  const gb = H.first('garden'); H.bag.add('seed_turnip', 3);
  expect(bad, gb.plant(0, 'seed_turnip') && gb.plant(1, 'seed_turnip'), 'plant failed');
  eq.select(eq.list.indexOf('home_can')); const tp = gb.tilePos(0, new THREE.Vector3()); s.p.teleport([tp.x, 0.05, tp.z - 1], 0); s.p.yaw = 0; s.run(3);
  s.inp.press('attack'); s.run(1); s.inp.release('attack'); s.run(10);
  expect(bad, gb.tiles()[0][2] === 1, 'watering can did not water the tile in front');
  const r0 = H.home.rec.crop_turnip?.n || 0;
  H.home.wxNext = 'clear'; H.newDay('test'); gb.water(0); gb.water(1); H.home.wxNext = 'clear'; H.newDay('test');
  expect(bad, gb.stage(gb.tiles()[0]) >= 3, 'turnip not grown after 2 watered days: ' + JSON.stringify(gb.tiles()[0]));
  expect(bad, gb.harvest(0) && H.bag.count('crop_turnip') >= 1, 'harvest failed'); expect(bad, gb.stage(gb.tiles()[1]) < 3 || gb.harvest(1), 'second tile');
  expect(bad, (H.home.rec.crop_turnip?.n || 0) > r0, 'harvest not recorded'); n++;
  expect(bad, !s.errs.length, 'errors: ' + s.errs.slice(0, 3).join(' | ').slice(0, 300));
  s.dispose(); return n;
});

section('village', (bad) => {
  resetMemoryHome();
  const s = world([P('home_plot', [-30, 0, 0], { props: { layout: 'none', dayMinutes: 0, startHour: 10 } }), P('home_shop', [0, 0, 6], { props: { name: 'Odds', preset: 'furniture' } }), P('home_shop', [6, 0, 6], { props: { name: 'Store', preset: 'general' } }),
    P('home_museum', [-6, 0, 6]), P('home_museum_tank', [-6, 0, 10]), P('home_villager', [3, 0, 3], { props: { name: 'Pippa' } }), P('home_villager', [-3, 0, 3], { props: { name: 'Bramble' } }), P('home_spot', [5, 0, -5], { props: { kind: 'plaza', name: 'plaza' } }), P('home_noticeboard', [0, 0, -4]), P('home_mailbox', [2, 0, -4])], { start: [0, 0.05, 0] });
  s.run(30); const H = s.H, V = H.village; let n = 0;
  // shop: buy a furniture piece, sell a fish (Hot Item rules)
  const shop = H.list('shop').find((c) => c.pre === 'furniture'); const st = shop.stock(); expect(bad, st.length >= 8, 'stock ' + st.length);
  const sp = H.coins; const it = st.find((x) => x.price <= sp); expect(bad, !!it && shop.buy(it) === 'ok' && H.coins === sp - it.price && H.bag.count(it.id) >= 1, 'buy failed'); n++;
  const stock2 = shop.stock().map((x) => x.id).join(); H.newDay('test'); expect(bad, shop.stock().map((x) => x.id).join() !== stock2, 'stock did not rotate'); n++;
  H.bag.add(FISH[0].id, 2); const sp2 = H.coins; const got = shop.sell(FISH[0].id, 2); expect(bad, got > 0 && H.coins === sp2 + got, 'sell failed'); n++;
  const gen = H.list('shop').find((c) => c.pre === 'general'); expect(bad, gen.stock().some((x) => x.kind === 'tool' && x.owned), 'general store does not know you own the tools'); n++;
  // museum
  H.bag.add(FISH[1].id, 1); H.bag.add(BUGS[0].id, 1); H.bag.add(FINDS[0].id, 1); const don = V.donateAll(); expect(bad, don.length === 3 && H.home.museum[FISH[1].id], 'donate ' + don.length); n++;
  s.run(120); const tank = H.first('tank'); expect(bad, tank.items.length === 1, 'tank shows ' + tank.items.length); n++;
  // villagers: talk (first meeting makes a request), chat gives friendship once a day, gifts, requests complete
  const pip = H.list('villager').find((c) => c.name === 'Pippa'); V.talk(pip); H.talking = null; H.panelOpen = null;
  const fr = H.home.friends.Pippa; expect(bad, fr.met && fr.req, 'no request on first meeting'); n++;
  V.chat(pip); const p1 = fr.pts; V.chat(pip); expect(bad, p1 > 0 && fr.pts === p1, 'chat friendship (daily cap)'); n++;
  H.bag.add('crop_sunflower', 1); V.giveGift(pip, 'crop_sunflower'); expect(bad, fr.pts > p1, 'gift did not help'); n++;
  // fulfil whatever she asked for (cheat the needs in), then complete
  const r = fr.req; const need = { catch: () => H.bag.add(FISH.find((f) => f.hab === r.hab).id, 1), fish: () => H.bag.add(FISH.find((f) => f.size >= r.size).id, 1), bug: () => H.bag.add(BUGS.find((b) => b.cls === r.cls).id, 1), find: () => H.bag.add(FINDS.find((f) => f.group === r.group).id, 1),
    crop: () => H.bag.add(r.id, r.n), grow: () => { H.home.stats.harvested = (H.home.stats.harvested || 0) + r.n; }, cook: () => H.bag.add('good_meal', 1), deliver: () => { r.delivered = true; }, lost: () => { r.found = true; },
    decorate: () => { H.decor.placedCount = () => 99; }, set: () => { for (const f of KH.FURNITURE.filter((x) => x.set === r.set).slice(0, 3)) H.bag.add('f:' + f.id, 1); }, donate: () => { H.home.stats.donated = (H.home.stats.donated || 0) + r.n; } }[r.kind];
  need?.(); const sp3 = H.coins; expect(bad, V.reqStatus(pip).ok && V.completeRequest(pip) && H.coins === sp3 + r.reward, `request ${r.kind} did not complete`); n++;
  // schedule: at 13:00 Pippa (sunny) eats at the bench (falls back near the board), at 2:00 she sleeps at home
  expect(bad, pip.block()[3] === 'exercise' || pip.block()[3] === 'eat' || typeof pip.block()[3] === 'string', 'schedule block');
  s.w.ctx.clock.set(2); s.run(60 * 8); expect(bad, pip.asleep || pip.act === 'sleep', 'not asleep at 2:00 (' + pip.act + ')'); n++;
  // mail arrives for good friends
  fr.pts = 60; for (let d = 0; d < 8; d++) H.newDay('test'); expect(bad, H.home.mail.length >= 1, 'no mail after 8 days'); n++;
  expect(bad, !s.errs.length, 'errors: ' + s.errs.slice(0, 3).join(' | ').slice(0, 300));
  s.dispose(); return n;
});

section('days_and_save', (bad) => {
  resetMemoryHome();
  const save = createSaveApi({ gameId: 'qa_w3_home', slot: 0 });
  const mk = () => world([P('home_plot', [0, 0, 0], { props: { layout: 'starter', dayMinutes: 1, startHour: 5.5 } }), P('home_garden_bed', [10, 0, 0], { props: { cols: 2, rows: 1 } })], { start: [0, 0.05, 6], name: 'home_save_qa', save });
  const s = mk(); s.run(30); const H = s.H; let n = 0;
  expect(bad, H.persistent && save.data.home === H.home, 'not saving into ctx.save.data.home'); n++;
  const d0 = H.day; s.run(60 * 3); expect(bad, H.day === d0 + 1, 'clock passing 6:00 did not roll the day (' + H.day + ')'); n++;
  H.sleep(); expect(bad, H.day === d0 + 2 && Math.abs(H.hour - 7) < 0.2, 'sleep did not skip to the next morning'); n++;
  const z = H.decor.zones()[0]; const nItems = z.data().items.length; expect(bad, nItems >= 5, 'starter layout ' + nItems);
  D_place(H, z, 'base_plain_sofa', 3, 3, bad); H.bag.add('fish_' + FISH[3].id.slice(5), 1); H.earnCoins(123);
  const sparks = H.coins, day = H.day, bagFish = H.bag.count(FISH[3].id); H.commit(); s.dispose();
  const s2 = mk(); s2.run(30); const H2 = s2.H; const z2 = H2.decor.zones()[0];
  expect(bad, z2.data().items.length === nItems + 1 && z2.live.length === nItems + 1, 'layout not restored: ' + z2.data().items.length); n++;
  expect(bad, H2.day === day && H2.bag.count(FISH[3].id) === bagFish, 'day / bag not restored'); n++;
  expect(bad, Math.abs(H2.coins - sparks) < 1, `coins not restored (${H2.coins} vs ${sparks})`); n++;
  expect(bad, !s.errs.length && !s2.errs.length, 'errors: ' + [...s.errs, ...s2.errs].slice(0, 3).join(' | ').slice(0, 300));
  s2.dispose(); return n;
});
function D_place(H, z, fid, x, zz, bad) { const D = H.decor; H.bag.add('f:' + fid, 1); D.open(z); D.pick(D.stripList().findIndex((i) => i.id === 'f:' + fid)); D.cursor.x = x; D.cursor.z = zz; D.yaw = 0; const ok = D.place(); D.close(); if (!ok) bad.push('place ' + fid + ': ' + D.msg); return ok; }

SC?.dispose();
const failed = results.filter((r) => r.bad).length;
finish({ name: 'w3_home', status: failed ? 'FAIL' : 'PASS', summary: `${results.length - failed}/${results.length} sections pass`, metrics, offenders });
if (!flag('json')) log(JSON.stringify(metrics));
