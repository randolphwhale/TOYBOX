// Wave 4 stream w4_gloom (Gloomwick Hollow) parity + behaviour harness.
// Run: node dev/qa/w4_gloom.mjs [--only=counts,roster,determinism,light,stealth,kart,showcases,race] [--verbose]
//   counts       PLAN3 section 5 parity checklist for franchise 'gloom'
//   roster       enemy roster rule: 10+ clockwork, 9+ roles, every size class, no two share pattern AND role, structural flags
//   determinism  clockwork poses match across two Worlds of the same level (same clock, same place)
//   light        light rules: a Dark Floor is solid only while a candle lights it; snuffing removes it; hero candle counts
//   stealth      a Gallery Gazer spots a hero standing in light (stealth event) and not one in the dark
//   kart         the hazard track pieces answer kartHit on their beat
//   showcases    the 5 gloom showcases build and run 10 s with no errors / NaN; the Manor installs RPG + quest kits,
//                Moonbeam Gallery installs the view (rooms), mode (stealth) and puzzle kits
//   race         AI race on Midnight Manor finishes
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

const CW = await import('../../src/franchises/gloom/cw.js');
const GLOOM = await import('../../src/franchises/gloom/index.js');
const TOWN = await import('../../src/franchises/gloom/town.js');
const KART = await import('../../src/franchises/gloom/kart.js');
const LIGHT = await import('../../src/franchises/gloom/light.js');
const API = await import('../../src/systems/api.js');
const VEH = await import('../../src/systems/vehicles/index.js');
const SUITS = await import('../../src/play/player/suits.js');
const KQ = await import('../../src/parts/kit_quest.js');
const KD = await import('../../src/systems/kitdata.js').catch(() => ({}));
const defs = registry.allDefs().filter((d) => d.franchise === 'gloom');
const has = (id) => !!registry.getDef(id);

async function world(level) { const w = await L.makeWorld(level); L.setInput(w, L.stubInput()); return w; }
const step = (w, n, dt = 1 / 60) => { for (let i = 0; i < n; i++) w.update(dt); };
const errsDuring = (fn) => { const errs = []; const o = console.error; console.error = (...a) => errs.push(a.map(String).join(' ').slice(0, 200)); try { fn(); } finally { console.error = o; } return errs; };
const P = (type, pos, o = {}) => ({ type, pos, rot: 0, yaw: o.yaw || 0, scale: [1, 1, 1], props: o.props || {} });
const mini = (parts, extra = {}) => ({ version: 1, name: 'w4_gloom test', settings: { sky: 'night', killY: -60, ...extra.settings }, ext: extra.ext, parts: [
  { id: 'g', type: 'gloom_grave_ground', pos: [0, -1, 0], rot: 0, yaw: 0, scale: [10, 1, 10], props: {} }, { id: 's', type: 'start', pos: [0, 0.2, -30], rot: 0, yaw: 0, scale: [1, 1, 1], props: {} },
  ...parts.map((p, i) => ({ id: 'p' + i, rot: 0, yaw: 0, scale: [1, 1, 1], props: {}, ...p }))] });
const ents = (w, type) => (w.ctx.entities || []).filter((e) => e.part?.type === type);
const vget = (w, k) => +(w.ctx.rules?.vars?.get?.(k) || 0);

// ------------------------------------------------------------------ counts
if (want('counts')) {
  const vis = defs.filter((d) => !d.hidden);
  const shapes = vis.filter((d) => d.id.startsWith('gloom_shape_'));
  const land = vis.filter((d) => !d.id.startsWith('gloom_shape_') && ['land', 'terrain', 'decor', 'scenery'].includes(d.category));
  const enemies = vis.filter((d) => d.category === 'enemies' && !(d.tags || []).includes('boss') && !(d.tags || []).includes('miniboss'));
  const clock = vis.filter((d) => d.category === 'enemies' && d.clockwork);
  const minis = defs.filter((d) => (d.tags || []).includes('miniboss') && !d.hidden);
  const bosses = defs.filter((d) => (d.tags || []).includes('boss') && !(d.tags || []).includes('miniboss') && !(d.tags || []).includes('boss part') && d.category === 'enemies' && !d.hidden);
  const mechs = vis.filter((d) => ['contraptions', 'mechanisms', 'gadgets', 'logic'].includes(d.category) || (d.tags || []).includes('mechanism') || d.id === 'gloom_dark_floor');
  const sig = mechs.filter((d) => (d.tags || []).includes('signature'));
  const items = vis.filter((d) => ['items', 'powerups'].includes(d.category) && !d.id.startsWith('npc_') && !d.homeFurniture);
  const npcs = defs.filter((d) => d.id.startsWith('npc_gloom_'));
  const rides = [...API.allMounts(), ...API.allCrafts(), ...VEH.allVehicles()].filter((r) => r.franchise === 'gloom' || String(r.id).startsWith('gloom_'));
  const kart = VEH.allVehicles().filter((v) => String(v.id).startsWith('gloom_') && (v.class === 'kart' || v.class?.id === 'kart'));
  const kt = defs.filter((d) => d.id.startsWith('gloom_kt_'));
  const suits = SUITS.SUIT_IDS.filter((id) => id.startsWith('gloom_'));
  const mv = defs.filter((d) => d.id.startsWith('mv_gloom_'));
  const furn = defs.filter((d) => d.homeFurniture);
  const W = API.allWeapons().filter((w) => w.franchise === 'gloom'); const S = API.allSpells().filter((s) => s.franchise === 'gloom');
  const legends = (KD.LEGEND_CARDS || []).filter((c) => c.fr === 'gloom');
  const row = { shapes: shapes.length, land: land.length, enemies: enemies.length, clockwork: clock.length, minibosses: minis.length, bosses: bosses.length, mechanisms: mechs.length, signature: sig.length, items: items.length, rides: rides.length, kart: kart.length, trackPieces: kt.length, npcs: npcs.length, suits: suits.length, quest: mv.length, furniture: furn.length, legends: legends.length, weapons: W.length, spells: S.length };
  log(L.table([row])); metrics.counts = row;
  check(shapes.length >= 60, `60 universal shapes in gloom style (${shapes.length})`);
  check(land.length >= 40, `40+ signature land / decor (${land.length})`);
  check(enemies.length >= 24, `24+ enemies (${enemies.length})`); check(clock.length >= 10, `10+ clockwork (${clock.length})`);
  check(minis.length >= 2, `2 minibosses (${minis.map((d) => d.id)})`); check(bosses.length >= 2, `2 bosses (${bosses.map((d) => d.id)})`);
  check(mechs.length >= 20, `20+ mechanisms (${mechs.length})`); check(sig.length >= 6, `6+ signature mechanisms (${sig.length})`); check(items.length >= 12, `12+ items (${items.length})`);
  check(rides.length >= 6, `6+ vehicles / mounts (${rides.map((r) => r.id).join(', ')})`); check(kart.length >= 1, 'a gloom kart');
  check(VEH.allVehicles().some((v) => v.id === 'gloom_vh_possessed_armchair' && (v.class === 'mech' || v.class?.id === 'mech')), 'class-unique ride: Possessed Armchair (mech)');
  check(kt.length >= 8, `8 themed track pieces (${kt.length})`); check(npcs.length >= 6, `6 townsfolk (${npcs.length})`); check(suits.length >= 2, `2 power suits (${suits})`);
  check(furn.length >= 6, `6 signature furniture pieces (${furn.length})`);
  check(TOWN.CHAIN.length === 6 && TOWN.CHAIN.every((q, i) => !i || q.requires === TOWN.CHAIN[i - 1].id), 'quest chain: 6 quests, each requires the previous');
  check(Object.keys(TOWN.DIALOGUES).length >= 6, 'six dialogue trees');
  for (const [type, dlg] of Object.entries(TOWN.NPC_DIALOGUE)) check(has(type) && TOWN.DIALOGUES[dlg], `${type} has its dialogue tree`);
  check(legends.length >= 6, `6 legend cards (${legends.length})`);
  check(W.length >= 10 && W.every((w) => w.family && w.archetype), `weapons re-homed into families (${W.filter((w) => !w.family || !w.archetype).map((w) => w.id)})`);
  check(S.length >= 6 && S.every((s) => s.school && s.type), `spells re-homed (school + type) (${S.filter((s) => !s.school || !s.type).map((s) => s.id)})`);
  check(mv.length >= 10 && KQ.GATE_STYLES?.gloom && KQ.getAbility('gloom_lamplighter')?.suit === 'gloom_lamplighter', `quest-kit pieces (${mv.length}), gate style, suit abilities`);
  const sc = GLOOM.showcase(); check(Array.isArray(sc) && sc.length === 5 && /Lanterns/.test(sc[0].name), `5 showcases, the original first (${sc.map((l) => l.name)})`);
}

// ------------------------------------------------------------------ roster rule
if (want('roster')) {
  const R = CW.ROSTER; const roles = new Set(R.map((r) => r[3])); const sizes = new Set(R.map((r) => r[2]));
  check(R.filter((r) => registry.getDef(r[0])?.clockwork).length >= 10, `10+ clockwork in the roster`); check(roles.size >= 9, `9+ roles (${roles.size})`);
  check(R.every((r) => typeof r[4] === 'string' && r[4].length > 12), 'every roster row says why to pick it');
  for (const s of ['tiny', 'normal', 'large', 'giant']) check(sizes.has(s), `size class ${s} present`);
  const pr = new Set(); for (const r of R) { const k = r[1] + '|' + r[3]; check(!pr.has(k), `${r[0]}: pattern+role unique`); pr.add(k); check(has(r[0]), `${r[0]} registered`); }
  for (const id of ['gloom_cw_candle_procession', 'gloom_cw_falling_chandelier', 'gloom_cw_rocking_chair']) check(!!registry.getDef(id)?.structural && !!registry.getDef(id)?.clockwork, `${id}: structural clockwork`);
  for (const r of R) if (!registry.getDef(r[0])?.structural) check(!registry.getDef(r[0])?.invulnerable, `${r[0]}: defeatable`);
  for (const [id, props] of [['gloom_cw_cobweb_shuttle', {}], ['gloom_snuffer', {}], ['gloom_statue_knight', {}]]) {
    const w = await world(mini([P(id, [0, 0, 0], { props })])); step(w, 30); const e = ents(w, id)[0];
    for (let i = 0; i < 4 && e && !e.dead && !e.dying; i++) { e.invuln = 0; e.onHit?.({ kind: 'stomp', damage: 3, dir: new THREE.Vector3(0, -1, 0) }); step(w, 10); }
    check(e && (e.dead || e.dying || e._removed || e.alive === false), `${id}: a stomp defeats it`); w.dispose?.(); }
  if (VERB) log(L.table(R.map(([id, pattern, size, role]) => ({ id, pattern, size, role }))));
}

// ------------------------------------------------------------------ determinism
if (want('determinism')) {
  const ids = CW.ROSTER.map((r) => r[0]).filter((id) => registry.getDef(id)?.clockwork);
  const parts = ids.map((id, i) => P(id, [((i % 4) - 1.5) * 12, 0, Math.floor(i / 4) * 14 - 10]));
  parts.push(P('gloom_candle_stand', [20, 0, 0]));
  const pose = async () => { const w = await world(mini(parts)); w.ctx.player?.pos.set(0, 0.2, -45); step(w, 240); const out = (w.ctx.entities || []).filter((e) => String(e.part?.type || '').startsWith('gloom_cw_')).map((e) => [e.part.type, +e.pos.x.toFixed(2), +e.pos.y.toFixed(2), +e.pos.z.toFixed(2), +(e.object3D?.rotation.y || 0).toFixed(2)]); w.dispose?.(); return out; };
  const a = await pose(), b = await pose();
  check(a.length >= 10, `clockwork entities alive (${a.length})`);
  check(JSON.stringify(a) === JSON.stringify(b), 'clockwork poses identical across two Worlds after 4 s');
  check(a.every((r) => r.slice(1).every(Number.isFinite)), 'clockwork poses finite');
}

// ------------------------------------------------------------------ light rules
if (want('light')) {
  const w = await world(mini([P('gloom_dark_floor', [0, 0, 0]), P('gloom_dark_floor', [10, 0, 0]), P('gloom_candle_stand', [2, 0, 0], { props: { radius: 3.5, startLit: true } })]));
  w.ctx.player?.pos.set(0, 0.2, -30); let errs = errsDuring(() => step(w, 20));
  const [lit, dark] = ents(w, 'gloom_dark_floor').sort((a, b) => a.pos.x - b.pos.x); const cs = ents(w, 'gloom_candle_stand')[0];
  check(lit?.solid === true, 'light: a Dark Floor beside a lit candle is solid');
  check(dark?.solid === false, 'light: a Dark Floor in the dark is a pit');
  if (cs) { cs.setLit?.(false); errs = errs.concat(errsDuring(() => step(w, 20))); check(lit?.solid === false, 'light: snuffing the candle drops the floor'); }
  check(LIGHT.lightSet(w.ctx).size >= 1, 'light: the candle is in the light set');
  // the hero's carried candle lights the dark one
  const p = w.ctx.player; if (p && LIGHT.carryCandle) { LIGHT.carryCandle(w.ctx, true, 3); p.pos.set(10, 0.5, 1.5); errs = errs.concat(errsDuring(() => step(w, 20))); check(dark?.solid === true, 'light: a carried candle firms up the Dark Floor round the hero'); }
  check(!errs.length, `light: no errors (${errs[0] || ''})`); w.dispose?.();
}

// ------------------------------------------------------------------ stealth (watchers + light rule)
if (want('stealth')) {
  for (const litCase of [true, false]) {
    const parts = [P('gloom_cw_gallery_gazer', [0, 0, 8], { yaw: 180, props: { range: 12, fov: 60, sweep: 0, period: 4 } })];
    if (litCase) parts.push(P('gloom_candle_stand', [1.5, 0, 2], { props: { radius: 4, startLit: true } }));
    const w = await world(mini(parts)); const p = w.ctx.player; const seen = [];
    w.ctx.events?.on?.('stealth', (e) => seen.push(e?.state));
    p.pos.set(0, 0.2, 2); p.vel?.set(0, 0, 0);
    const errs = errsDuring(() => step(w, 240));
    const spotted = seen.some((s) => s === 'alert' || s === 'spotted' || s === '!') || (w.ctx.stealth?.stateOf?.(ents(w, 'gloom_cw_gallery_gazer')[0]) || '') === 'alert';
    check(litCase ? spotted : !spotted, `stealth: the Gallery Gazer ${litCase ? 'spots a hero in candlelight' : 'cannot see a hero in the dark'} (${seen.join(',') || 'no events'})`);
    check(!errs.length, `stealth: no errors (${errs[0] || ''})`); w.dispose?.();
  }
}

// ------------------------------------------------------------------ kart hazard pieces
if (want('kart')) {
  const w = await world(mini([P('gloom_kt_hallway_doors', [0, 0, 0], { props: { period: 3 } }), P('gloom_kt_ballroom_floor', [40, 0, 0], { props: { period: 5 } }), P('gloom_kt_graveyard_chicane', [-40, 0, 0], { props: { period: 3 } })]));
  step(w, 5);
  const hd = ents(w, 'gloom_kt_hallway_doors')[0], br = ents(w, 'gloom_kt_ballroom_floor')[0], gc = ents(w, 'gloom_kt_graveyard_chicane')[0];
  check([hd, br, gc].every((e) => e?.def?.hazard && typeof e.kartHit === 'function'), 'kart: doors, ballroom and chicane are hazard ribbons');
  const scan = (e, l) => { const seen = new Set(); for (let i = 0; i < 360; i++) { w.update(1 / 60); const r = e.kartHit(l); if (r) seen.add(r); } return [...seen]; };
  const a = hd ? scan(hd, { x: -3, y: 0.4, z: 30 * 0.2 }) : [], b = br ? scan(br, { x: 6, y: 0.4, z: 14 }) : [];
  const c = gc ? scan(gc, { x: gc.deco?.spots?.[0] ? 0 : 0, y: 0.4, z: 0 }) : [];
  check(a.includes('spin'), `kart: a slamming door spins a kart (${a})`);
  check(b.includes('tumble'), `kart: the waltzing ghosts tumble a kart (${b})`);
  check(hd ? !hd.kartHit({ x: 0, y: 0.4, z: 1 }) : false, 'kart: the hallway is safe away from the doors');
  void c; w.dispose?.();
}

// ------------------------------------------------------------------ showcases
if (want('showcases')) {
  const rows = [];
  for (const lvl of GLOOM.showcase()) {
    let w = null; const e2 = [];
    const o = console.error; console.error = (...a) => e2.push(a.map(String).join(' ').slice(0, 200));
    try { w = await world(lvl); step(w, 600); } catch (e) { e2.push('throw ' + e.message); } finally { console.error = o; }
    const p = w?.ctx.player; const es = w?.ctx.entities || [];
    const nan = es.filter((e) => e.pos && !Number.isFinite(e.pos.x + e.pos.y + e.pos.z)).length;
    rows.push({ level: lvl.name, parts: lvl.parts.length, entities: es.length, errors: e2.length, nan, playerY: p ? +p.pos.y.toFixed(1) : null });
    check(!e2.length, `${lvl.name}: no errors in 10 s (${e2[0] || ''})`); check(!nan, `${lvl.name}: no NaN positions`);
    check(p && Number.isFinite(p.pos.y) && p.pos.y > (lvl.settings.killY ?? -40) + 8, `${lvl.name}: hero is standing after 10 s idle (y ${p?.pos.y.toFixed(1)})`);
    for (const pt of lvl.parts) check(has(pt.type), `${lvl.name}: part type ${pt.type} exists`);
    if (/Manor and Grounds/.test(lvl.name)) {
      const rpg = w.ctx.kits?.rpg, q = w.ctx.kits?.quest;
      check(!!rpg && !!q, 'manor: RPG and quest kits installed');
      if (rpg) { rpg.startQuest?.('th_stopped'); check(rpg.questState?.('th_stopped') === 'active', 'manor: quest 1 starts'); check(rpg.questState?.('th_candles') === 'none', 'manor: quest 2 waits'); }
      if (q) { const gate = es.find((e) => e.part?.type === 'mv_gloom_wick_seal'); check(!!gate && q.meets('ability:gloom_lamplighter')?.ok === false, 'manor: Wick Seal built and closed');
        q.grant('gloom_lamplighter'); step(w, 5); check(q.has('gloom_lamplighter') && w.ctx.player?.suit?.id === 'gloom_lamplighter', `manor: the Lamplighter ability gives the suit (${w.ctx.player?.suit?.id})`); }
    }
    if (/Moonbeam/.test(lvl.name)) {
      const V = w.ctx.kits?.view, M = w.ctx.kits?.mode, Z = w.ctx.kits?.puzzle;
      check(!!V && !!M && !!Z, `gallery: view, mode and puzzle kits installed (${!!V} ${!!M} ${!!Z})`);
      check(M?.cfg?.spotted === 'life' && M?.cfg?.lives === 3, `gallery: stealth card (spotted costs a life, 3 lives: ${M?.cfg?.spotted}/${M?.cfg?.lives})`);
      check(es.filter((e) => e.vision).length >= 3, `gallery: 3+ watchers with vision cones (${es.filter((e) => e.vision).length})`);
    }
    w?.dispose?.();
  }
  log(L.table(rows)); metrics.showcases = rows;
}

// ------------------------------------------------------------------ race
if (want('race')) {
  const w = await world(KART.midnightManor()); const K = w.ctx.kits?.kart;
  if (check(K?.race, 'Midnight Manor: kart kit installed')) {
    const R = K.race; step(w, 2); R.opts.playerKart = false; R.opts.intro = false; R.opts.laps = 2;
    if (w.ctx.player) w.ctx.player.pos.set(R.ctrl.pos.x + 60, R.ctrl.pos.y + 30, R.ctrl.pos.z + 60);
    const errs = []; const o = console.error; console.error = (...a) => errs.push(a.map(String).join(' ').slice(0, 200));
    R.start(); const T = R.track; check(T && T.L > 200, `Midnight Manor: track found (${T?.source} ${T?.L | 0} m)`);
    let t = 0; const par = T ? (R.opts.laps * T.L) / (R.baseTop * 0.45) + 25 : 60;
    while (t < par) { step(w, 30); t += 0.5; if (R.racers.every((r) => r.isPlayer || r.finished)) break; }
    console.error = o;
    const riv = R.racers.filter((r) => !r.isPlayer); const fin = riv.filter((r) => r.finished).length;
    metrics.race = { len: T?.L | 0, src: T?.source, racers: riv.length, finished: fin, secs: t, tows: riv.reduce((a, r) => a + (r.recoveries || 0), 0) };
    log(L.table([metrics.race]));
    check(fin === riv.length, `Midnight Manor: all ${riv.length} rivals finish (${fin})`);
    check(!errs.length, `Midnight Manor: no errors (${errs[0] || ''})`);
  }
  w.dispose?.();
}

const status = fails.length ? 'FAIL' : 'PASS';
log(fails.length ? fails.map((f) => '  x ' + f).join('\n') : '  all checks passed');
L.finish({ name: 'w4_gloom', status, summary: fails.length ? `${fails.length} failed: ${fails.slice(0, 4).join('; ')}` : 'gloom parity counts, roster + determinism, light rules, stealth watchers, kart hazards, 5 showcases, kart race', metrics, offenders: fails, notes });
