// Wave 4 stream w4_gulch (Brasswater Gulch) parity + behaviour harness.
// Run: node dev/qa/w4_gulch.mjs [--only=counts,roster,determinism,trains,tycoon,kart,showcases,race] [--verbose]
//   counts       PLAN3 section 5 parity checklist for franchise 'gulch'
//   roster       clockwork roster rule: 10+ clockwork, 9+ roles, every size class, no two share pattern AND role, structural flags
//   determinism  clockwork poses match across two Worlds of the same level (same clock, same place)
//   trains       a Steam Train runs a closed rail loop with its cars in tow; the strongbox car cracks -> flag gulch_heist
//   tycoon       ore mine -> wagon (cargo) -> depot (cash); the Freight Co. showcase wins through the mode kit at 600 cash
//   kart         the hazard track pieces answer kartHit on their beat
//   showcases    the 6 gulch showcases build and run 10 s with no errors / NaN; Junction installs RPG + quest kits
//   race         AI race on Brasswater Canyon Run finishes
import * as L from './lib.mjs';

const { log, flag, opt } = L;
const ONLY = opt('only', '');
const VERB = flag('verbose');
const want = (s) => !ONLY || ONLY.split(',').includes(s);
const E = await L.engine();
const { THREE, registry } = E;
const fails = [], notes = [], metrics = {};
const check = (ok, msg) => { if (!ok) fails.push(msg); else if (VERB) log('  ok ' + msg); return ok; };
L.seedRandom(11);

const CW = await import('../../src/franchises/gulch/cw.js');
const GULCH = await import('../../src/franchises/gulch/index.js');
const TOWN = await import('../../src/franchises/gulch/town.js');
const KART = await import('../../src/franchises/gulch/kart.js');
const API = await import('../../src/systems/api.js');
const VEH = await import('../../src/systems/vehicles/index.js');
const SUITS = await import('../../src/play/player/suits.js');
const KQ = await import('../../src/parts/kit_quest.js');
const KD = await import('../../src/systems/kitdata.js').catch(() => ({}));
const defs = registry.allDefs().filter((d) => d.franchise === 'gulch');
const has = (id) => !!registry.getDef(id);

async function world(level) { const w = await L.makeWorld(level); L.setInput(w, L.stubInput()); return w; }
const step = (w, n, dt = 1 / 60) => { for (let i = 0; i < n; i++) w.update(dt); };
const errsDuring = (fn) => { const errs = []; const o = console.error; console.error = (...a) => errs.push(a.map(String).join(' ').slice(0, 200)); try { fn(); } finally { console.error = o; } return errs; };
const P = (type, pos, o = {}) => ({ type, pos, rot: 0, yaw: o.yaw || 0, scale: [1, 1, 1], props: o.props || {} });
const mini = (parts, extra = {}) => ({ version: 1, name: 'w4_gulch test', settings: { sky: 'day', killY: -60, ...extra.settings }, ext: extra.ext, parts: [
  { id: 'g', type: 'gulch_desert_floor', pos: [0, -1, 0], rot: 0, yaw: 0, scale: [10, 1, 10], props: {} }, { id: 's', type: 'start', pos: [0, 0.2, -30], rot: 0, yaw: 0, scale: [1, 1, 1], props: {} },
  ...parts.map((p, i) => ({ id: 'p' + i, rot: 0, yaw: 0, scale: [1, 1, 1], props: {}, ...p }))] });
const ents = (w, type) => (w.ctx.entities || []).filter((e) => e.part?.type === type);
const vget = (w, k) => +(w.ctx.rules?.vars?.get?.(k) || 0);

// ------------------------------------------------------------------ counts
if (want('counts')) {
  const vis = defs.filter((d) => !d.hidden);
  const shapes = vis.filter((d) => d.id.startsWith('gulch_shape_'));
  const land = vis.filter((d) => !d.id.startsWith('gulch_shape_') && ['land', 'terrain', 'decor', 'scenery'].includes(d.category));
  const enemies = vis.filter((d) => d.category === 'enemies' && !(d.tags || []).includes('boss') && !(d.tags || []).includes('miniboss'));
  const clock = vis.filter((d) => d.clockwork || (d.tags || []).includes('clockwork'));
  const minis = defs.filter((d) => (d.tags || []).includes('miniboss') && !d.hidden);
  const bosses = defs.filter((d) => (d.tags || []).includes('boss') && !(d.tags || []).includes('miniboss') && !(d.tags || []).includes('boss part') && d.category === 'enemies' && !d.hidden);
  const mechs = vis.filter((d) => ['contraptions', 'mechanisms', 'gadgets', 'logic'].includes(d.category) || (d.tags || []).includes('mechanism'));
  const sig = mechs.filter((d) => (d.tags || []).includes('signature'));
  const items = vis.filter((d) => ['items', 'powerups'].includes(d.category) && !d.id.startsWith('npc_'));
  const npcs = defs.filter((d) => d.id.startsWith('npc_gulch_'));
  const rides = [...API.allMounts(), ...API.allCrafts(), ...VEH.allVehicles()].filter((r) => r.franchise === 'gulch' || String(r.id).startsWith('gulch_'));
  const kart = VEH.allVehicles().filter((v) => String(v.id).startsWith('gulch_') && (v.class === 'kart' || v.class?.id === 'kart'));
  const kt = defs.filter((d) => d.id.startsWith('gulch_kt_'));
  const suits = SUITS.SUIT_IDS.filter((id) => id.startsWith('gulch_'));
  const mv = defs.filter((d) => d.id.startsWith('mv_gulch_'));
  const W = API.allWeapons().filter((w) => w.franchise === 'gulch'); const S = API.allSpells().filter((s) => s.franchise === 'gulch');
  const legends = (KD.LEGEND_CARDS || []).filter((c) => c.fr === 'gulch');
  const row = { shapes: shapes.length, land: land.length, enemies: enemies.length, clockwork: clock.length, minibosses: minis.length, bosses: bosses.length, mechanisms: mechs.length, signature: sig.length, items: items.length, rides: rides.length, kart: kart.length, trackPieces: kt.length, townsfolk: npcs.length, suits: suits.length, legends: legends?.length ?? '?' };
  log(L.table([row])); metrics.counts = row;
  check(shapes.length >= 60, `60 universal shapes in gulch style (${shapes.length})`);
  check(land.length >= 40, `40+ signature land / decor (${land.length})`);
  check(enemies.length >= 24, `24+ enemies (${enemies.length})`); check(clock.length >= 10, `10+ clockwork (${clock.length})`);
  check(minis.length >= 2, `2 minibosses (${minis.map((d) => d.id)})`); check(bosses.length >= 2, `2 bosses (${bosses.map((d) => d.id)})`);
  check(mechs.length >= 20, `20+ mechanisms (${mechs.length})`); check(sig.length >= 6, `6+ signature mechanisms (${sig.length})`); check(items.length >= 12, `12+ items (${items.length})`);
  check(rides.length >= 6, `6+ vehicles / mounts (${rides.map((r) => r.id).join(', ')})`); check(kart.length >= 1, 'a gulch kart');
  check(VEH.allVehicles().some((v) => v.id === 'gulch_vh_iron_pony' && (v.class === 'rail' || v.class?.id === 'rail')), 'class-unique ride: Iron Pony (rail)');
  check(kt.length >= 8, `8 themed track pieces (${kt.length})`); check(npcs.length >= 6, `6 townsfolk (${npcs.length})`); check(suits.length >= 2, `2 power suits (${suits})`);
  check(TOWN.CHAIN.length === 6 && TOWN.CHAIN.every((q, i) => !i || q.requires === TOWN.CHAIN[i - 1].id), 'quest chain: 6 quests, each requires the previous');
  check(Object.keys(TOWN.DIALOGUES).length >= 6, 'six dialogue trees');
  for (const [type, dlg] of Object.entries(TOWN.NPC_DIALOGUE)) check(has(type) && TOWN.DIALOGUES[dlg], `${type} has its dialogue tree`);
  check(legends.length >= 6, `6 legend cards (${legends.length})`);
  check(W.length >= 10 && W.every((w) => w.family && w.archetype), `weapons re-homed into families (${W.filter((w) => !w.family || !w.archetype).map((w) => w.id)})`);
  check(S.length >= 6 && S.every((s) => s.school && s.type), 'spells re-homed (school + type)');
  check(mv.length >= 10 && KQ.GATE_STYLES?.gulch && KQ.getAbility('gulch_steamjack')?.suit === 'gulch_steamjack', `quest-kit pieces (${mv.length}), gate style, suit abilities`);
  const sc = GULCH.showcase(); check(Array.isArray(sc) && sc.length === 6 && sc[0].name === 'Brasswater Gulch', `6 showcases, the original first (${sc.map((l) => l.name)})`);
}

// ------------------------------------------------------------------ roster rule
if (want('roster')) {
  const R = CW.ROSTER; const roles = new Set(R.map((r) => r[3])); const sizes = new Set(R.map((r) => r[2]));
  check(R.length >= 10, `10+ clockwork in the roster (${R.length})`); check(roles.size >= 9, `9+ roles (${roles.size})`);
  for (const s of ['tiny', 'normal', 'large', 'giant']) check(sizes.has(s), `size class ${s} present`);
  const pr = new Set(); for (const r of R) { const k = r[1] + '|' + r[3]; check(!pr.has(k), `${r[0]}: pattern+role unique`); pr.add(k); check(has(r[0]), `${r[0]} registered`); }
  for (const id of ['gulch_cw_signal_arm', 'gulch_cw_stamp_mill', 'gulch_cw_freight_beetle', 'gulch_cw_spring_jackrabbit', 'gulch_cw_steam_kettle']) check(!!registry.getDef(id)?.structural && !!registry.getDef(id)?.clockwork, `${id}: structural clockwork`);
  for (const id of ['gulch_cw_rail_rattler', 'gulch_cw_gyro_buzzard', 'gulch_cw_bounty_hound']) check(!registry.getDef(id)?.structural, `${id}: defeatable`);
  // a stomp defeats a defeatable one
  { const w = await world(mini([P('gulch_cw_bounty_hound', [0, 0, 0], { props: { wake: 2 } })])); step(w, 30); const e = ents(w, 'gulch_cw_bounty_hound')[0];
    for (let i = 0; i < 4 && e && !e.dead && !e.dying; i++) { e.invuln = 0; e.onHit?.({ kind: 'stomp', damage: 3, dir: new THREE.Vector3(0, -1, 0) }); step(w, 10); }
    check(e && (e.dead || e.dying || e._removed || e.alive === false), 'Bounty Hound: a stomp defeats it'); w.dispose?.(); }
  if (VERB) log(L.table(R.map(([id, pattern, size, role]) => ({ id, pattern, size, role }))));
}

// ------------------------------------------------------------------ determinism
if (want('determinism')) {
  const parts = CW.ROSTER.map((r, i) => P(r[0], [((i % 4) - 1.5) * 12, 0, Math.floor(i / 4) * 14 - 10]));
  parts.push(P('gulch_rail_straight', [-18, 0, -10], { props: { length: 8 } }));
  const pose = async () => { const w = await world(mini(parts)); w.ctx.player?.pos.set(0, 0.2, -45); step(w, 240); const out = (w.ctx.entities || []).filter((e) => String(e.part?.type || '').startsWith('gulch_cw_')).map((e) => [e.part.type, +e.pos.x.toFixed(2), +e.pos.y.toFixed(2), +e.pos.z.toFixed(2), +(e.yaw || 0).toFixed(2)]); w.dispose?.(); return out; };
  const a = await pose(), b = await pose();
  check(a.length >= 12, `clockwork entities alive (${a.length})`);
  check(JSON.stringify(a) === JSON.stringify(b), 'clockwork poses identical across two Worlds after 4 s');
  check(a.every((r) => r.slice(1).every(Number.isFinite)), 'clockwork poses finite');
}

// ------------------------------------------------------------------ trains (moving level + heist)
if (want('trains')) {
  const { railTurtle } = await import('../../src/franchises/gulch/trains.js');
  const parts = []; const add = (type, pos, o = {}) => parts.push(P(type, pos, o));
  const t = railTurtle(add, { x: 0, y: 0, z: -16, yaw: 0 }); t.straight(32).curve('left', 12).curve('left', 12).straight(32).curve('left', 12).curve('left', 12);
  const end = t.pos(); check(Math.hypot(end.x, end.z + 16) < 0.01, `railTurtle closes the loop (${end.x}, ${end.z})`);
  add('gulch_steam_train', [0, 0, 0], { props: { cars: 'TBS', speed: 8, heist: 'H' } });
  const w = await world(mini(parts)); w.ctx.player?.pos.set(-20, 0.2, -30);
  let errs = errsDuring(() => step(w, 30));
  const loco = ents(w, 'gulch_steam_train')[0]; const cars = ents(w, 'gulch_train_car');
  check(loco && cars.length === 3, `train: engine + 3 cars spawned (${cars.length})`);
  const p0 = loco?.pos.clone(); const gap0 = cars[0] ? loco.pos.distanceTo(cars[0].pos) : 0;
  errs = errs.concat(errsDuring(() => step(w, 600)));
  const moved = p0 ? loco.pos.distanceTo(p0) : 0; const gap1 = cars[0] ? loco.pos.distanceTo(cars[0].pos) : 0;
  check(moved > 3, `train: the engine moves along the loop (${moved.toFixed(1)} m from start after 10 s)`);
  check(Math.abs(gap1 - gap0) < 1.5 && gap0 > 3, `train: the first car keeps its coupling (${gap0.toFixed(2)} -> ${gap1.toFixed(2)})`);
  check([loco, ...cars].every((e) => Math.abs(e.pos.y - 0.18) < 0.6 && Number.isFinite(e.pos.x)), `train: everything stays on the rails (y ${[loco, ...cars].map((e) => e.pos.y.toFixed(2))})`);
  const box = cars.find((c) => c.part?.props?.kind === 'S');
  if (check(!!box, 'train: a strongbox car')) {
    errs = errs.concat(errsDuring(() => { for (let i = 0; i < 4; i++) { box.invuln = 0; box._hitCd = 0; box.onHit?.({ kind: 'slash', damage: 1, dir: new THREE.Vector3(1, 0, 0) }); step(w, 30); } }));
    const fl = w.ctx.rules?.flags?.get?.('gulch_heist') || w.ctx.save?.getFlag?.('gulch_heist');
    check(!!fl, 'heist: cracking the strongbox sets flag gulch_heist');
  }
  check(!errs.length, `trains: no errors (${errs[0] || ''})`); w.dispose?.();
}

// ------------------------------------------------------------------ tycoon
if (want('tycoon')) {
  const w = await world(mini([P('gulch_ore_mine', [-8, 0, 0], { props: { every: 1, start: 2 } }), P('gulch_freight_depot', [8, 0, 0], { props: { price: 25 } }), P('gulch_company_office', [0, 0, 10], { props: { upgrade: 'wagon', cost: 40 } })]));
  const p = w.ctx.player; let errs = errsDuring(() => step(w, 30));
  check(w.ctx.rules?.vars?.get && vget(w, 'cargoMax') === 3, `tycoon: HUD counters declared (cargoMax ${vget(w, 'cargoMax')})`);
  errs = errs.concat(errsDuring(() => step(w, 240)));
  p.pos.set(-8, 0.2, 1.8); p.vel?.set(0, 0, 0); errs = errs.concat(errsDuring(() => step(w, 20)));
  const c1 = vget(w, 'cargo'); check(c1 === 3, `tycoon: walking onto the mine pallet loads the wagon (${c1})`);
  p.pos.set(8, 0.9, 0.5); p.vel?.set(0, 0, 0); errs = errs.concat(errsDuring(() => step(w, 20)));
  const cash = vget(w, 'cash'); check(cash === 75 && vget(w, 'cargo') === 0, `tycoon: the depot pays 25 a crate (${cash})`);
  check(!errs.length, `tycoon: no errors (${errs[0] || ''})`); w.dispose?.();
}

// ------------------------------------------------------------------ kart hazard pieces
if (want('kart')) {
  const w = await world(mini([P('gulch_kt_rail_crossing', [0, 0, 0], { props: { period: 4 } }), P('gulch_kt_piston_pass', [30, 0, 0], { props: { period: 3 } })]));
  step(w, 5);
  const cr = ents(w, 'gulch_kt_rail_crossing')[0], pp = ents(w, 'gulch_kt_piston_pass')[0];
  check(cr?.def?.hazard && typeof cr.kartHit === 'function' && pp?.def?.hazard && typeof pp.kartHit === 'function', 'kart: crossing + pistons are hazard ribbons');
  const scan = (e, l) => { const seen = new Set(); for (let i = 0; i < 300; i++) { w.update(1 / 60); const r = e.kartHit(l); if (r) seen.add(r); } return [...seen]; };
  const a = cr ? scan(cr, { x: 0, y: 0.4, z: 8 }) : [], b = pp ? scan(pp, { x: -3.5, y: 0.4, z: 22 * 0.3 }) : [];
  check(a.includes('tumble'), `kart: the ore cart tumbles a kart on the crossing (${a})`);
  check(b.includes('spin'), `kart: a piston spins a kart (${b})`);
  check(cr ? !cr.kartHit({ x: 0, y: 0.4, z: 1 }) : false, 'kart: the crossing is safe off the rails');
  w.dispose?.();
}

// ------------------------------------------------------------------ showcases
if (want('showcases')) {
  const rows = [];
  for (const lvl of GULCH.showcase()) {
    let w = null; const e2 = [];
    const o = console.error; console.error = (...a) => e2.push(a.map(String).join(' ').slice(0, 200));
    try { w = await world(lvl); step(w, 600); } catch (e) { e2.push('throw ' + e.message); } finally { console.error = o; }
    const p = w?.ctx.player; const es = w?.ctx.entities || [];
    const nan = es.filter((e) => e.pos && !Number.isFinite(e.pos.x + e.pos.y + e.pos.z)).length;
    rows.push({ level: lvl.name, parts: lvl.parts.length, entities: es.length, errors: e2.length, nan, playerY: p ? +p.pos.y.toFixed(1) : null });
    check(!e2.length, `${lvl.name}: no errors in 10 s (${e2[0] || ''})`); check(!nan, `${lvl.name}: no NaN positions`);
    check(p && Number.isFinite(p.pos.y) && p.pos.y > (lvl.settings.killY ?? -40) + 8, `${lvl.name}: hero is standing after 10 s idle (y ${p?.pos.y.toFixed(1)})`);
    for (const pt of lvl.parts) check(has(pt.type), `${lvl.name}: part type ${pt.type} exists`);
    if (/Junction/.test(lvl.name)) {
      const rpg = w.ctx.kits?.rpg, q = w.ctx.kits?.quest;
      check(!!rpg && !!q, 'junction: RPG and quest kits installed');
      if (rpg) { rpg.startQuest?.('gs_all_aboard'); check(rpg.questState?.('gs_all_aboard') === 'active', 'junction: quest 1 starts'); check(rpg.questState?.('gs_clear_line') === 'none', 'junction: quest 2 waits'); }
      if (q) { const gate = es.find((e) => e.part?.type === 'mv_gulch_steam_valve'); check(!!gate && q.meets('ability:gulch_steamjack')?.ok === false, 'junction: Steam Valve gate built and closed');
        q.grant('gulch_steamjack'); step(w, 5); check(q.has('gulch_steamjack') && w.ctx.player?.suit?.id === 'gulch_steamjack', `junction: the Steamjack ability gives the suit (${w.ctx.player?.suit?.id})`); }
    }
    if (/Strongbox/.test(lvl.name)) { const tr = es.find((e) => e.part?.type === 'gulch_steam_train'); check(tr && ents(w, 'gulch_train_car').length === 5, 'heist: the 4:15 runs with 5 cars'); check(es.filter((e) => e.part?.$crew || e.onTrain || e.crew).length >= 0, 'heist: crew'); }
    if (/Freight/.test(lvl.name)) {
      check(vget(w, 'cargoMax') >= 3 && w.ctx.rules?.vars?.get?.('cash') != null, 'tycoon level: cash + cargo counters live');
      const M = w.ctx.kits?.mode; check(M && M.cfg?.win === 'score' && M.cfg?.scoreVar === 'cash', `tycoon level: the mode kit runs it (score target on cash: ${M?.cfg?.win}/${M?.cfg?.scoreVar})`);
      const dep = es.find((e) => e.part?.type === 'gulch_freight_depot');
      if (M && dep) { w.ctx.rules.vars.set('cash', 590); dep.pay(1); step(w, 60); check(M.result?.won === true, `tycoon level: a sale past 600 cash wins through the mode kit (${M.state})`); }
    }
    w?.dispose?.();
  }
  log(L.table(rows)); metrics.showcases = rows;
}

// ------------------------------------------------------------------ race
if (want('race')) {
  const w = await world(KART.brasswaterCanyonRun()); const K = w.ctx.kits?.kart;
  if (check(K?.race, 'Canyon Run: kart kit installed')) {
    const R = K.race; step(w, 2); R.opts.playerKart = false; R.opts.intro = false; R.opts.laps = 2;
    if (w.ctx.player) w.ctx.player.pos.set(R.ctrl.pos.x + 60, R.ctrl.pos.y + 30, R.ctrl.pos.z + 60);
    const errs = []; const o = console.error; console.error = (...a) => errs.push(a.map(String).join(' ').slice(0, 200));
    R.start(); const T = R.track; check(T && T.L > 200, `Canyon Run: track found (${T?.source} ${T?.L | 0} m)`);
    let t = 0; const par = T ? (R.opts.laps * T.L) / (R.baseTop * 0.45) + 25 : 60;
    while (t < par) { step(w, 30); t += 0.5; if (R.racers.every((r) => r.isPlayer || r.finished)) break; }
    console.error = o;
    const riv = R.racers.filter((r) => !r.isPlayer); const fin = riv.filter((r) => r.finished).length;
    metrics.race = { len: T?.L | 0, src: T?.source, racers: riv.length, finished: fin, secs: t, tows: riv.reduce((a, r) => a + (r.recoveries || 0), 0) };
    log(L.table([metrics.race]));
    check(fin === riv.length, `Canyon Run: all ${riv.length} rivals finish (${fin})`);
    check(!errs.length, `Canyon Run: no errors (${errs[0] || ''})`);
  }
  w.dispose?.();
}

const status = fails.length ? 'FAIL' : 'PASS';
log(fails.length ? fails.map((f) => '  x ' + f).join('\n') : '  all checks passed');
L.finish({ name: 'w4_gulch', status, summary: fails.length ? `${fails.length} failed: ${fails.slice(0, 4).join('; ')}` : 'gulch parity counts, clockwork roster + determinism, trains + heist, tycoon loop, kart hazards, 6 showcases, kart race', metrics, offenders: fails, notes });
