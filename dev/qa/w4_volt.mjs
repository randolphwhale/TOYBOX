// Wave 4 stream w4_volt (Voltage City) parity + behaviour harness.
// Run: node dev/qa/w4_volt.mjs [--only=counts,roster,determinism,rails,kart,showcases,race] [--verbose]
//   counts       PLAN3 section 5 parity checklist for franchise 'volt'
//   roster       clockwork roster rule: 10+ clockwork, 9+ roles, every size class, no two share pattern AND role, structural flags
//   determinism  clockwork poses match across two Worlds of the same level (same clock, same place)
//   rails        grind ribbon mounts and hands over to the next ribbon; wall-run tower carries you up; beat tiles swap on the beat
//   kart         the hazard track pieces answer kartHit on their beat
//   showcases    the 5 volt showcases build and run 10 s with no errors / NaN; Central installs RPG + quest kits; Bassline runs the
//                side view + the mode kit's beat judge
//   race         AI race on Rush Hour Ring finishes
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

const CW = await import('../../src/franchises/volt/cw.js');
const VOLT = await import('../../src/franchises/volt/index.js');
const TOWN = await import('../../src/franchises/volt/town.js');
const KART = await import('../../src/franchises/volt/kart.js');
const API = await import('../../src/systems/api.js');
const VEH = await import('../../src/systems/vehicles/index.js');
const SUITS = await import('../../src/play/player/suits.js');
const KQ = await import('../../src/parts/kit_quest.js');
const KD = await import('../../src/systems/kitdata.js').catch(() => ({}));
const defs = registry.allDefs().filter((d) => d.franchise === 'volt');
const has = (id) => !!registry.getDef(id);

async function world(level) { const w = await L.makeWorld(level); L.setInput(w, L.stubInput()); return w; }
const step = (w, n, dt = 1 / 60) => { for (let i = 0; i < n; i++) w.update(dt); };
const errsDuring = (fn) => { const errs = []; const o = console.error; console.error = (...a) => errs.push(a.map(String).join(' ').slice(0, 200)); try { fn(); } finally { console.error = o; } return errs; };
const P = (type, pos, o = {}) => ({ type, pos, rot: 0, yaw: o.yaw || 0, scale: [1, 1, 1], props: o.props || {} });
const mini = (parts, extra = {}) => ({ version: 1, name: 'w4_volt test', settings: { sky: 'neon', killY: -60, bpm: 120, ...extra.settings }, ext: extra.ext, parts: [
  { id: 'g', type: 'volt_shape_ground', pos: [0, -1, 0], rot: 0, yaw: 0, scale: [10, 1, 10], props: {} }, { id: 's', type: 'start', pos: [0, 0.2, -30], rot: 0, yaw: 0, scale: [1, 1, 1], props: {} },
  ...parts.map((p, i) => ({ id: 'p' + i, rot: 0, yaw: 0, scale: [1, 1, 1], props: {}, ...p }))] });
const ents = (w, type) => (w.ctx.entities || []).filter((e) => e.part?.type === type);

// ------------------------------------------------------------------ counts
if (want('counts')) {
  const vis = defs.filter((d) => !d.hidden);
  const shapes = vis.filter((d) => d.id.startsWith('volt_shape_'));
  const land = vis.filter((d) => !d.id.startsWith('volt_shape_') && ['land', 'terrain', 'decor', 'scenery'].includes(d.category));
  const enemies = vis.filter((d) => d.category === 'enemies' && !(d.tags || []).includes('boss') && !(d.tags || []).includes('miniboss'));
  const clock = vis.filter((d) => d.clockwork || (d.tags || []).includes('clockwork'));
  const minis = defs.filter((d) => (d.tags || []).includes('miniboss') && !d.hidden);
  const bosses = defs.filter((d) => (d.tags || []).includes('boss') && !(d.tags || []).includes('miniboss') && !(d.tags || []).includes('boss part') && d.category === 'enemies' && !d.hidden);
  const mechs = vis.filter((d) => ['contraptions', 'mechanisms', 'gadgets', 'logic'].includes(d.category) || (d.tags || []).includes('mechanism'));
  const sig = mechs.filter((d) => (d.tags || []).includes('signature'));
  const items = vis.filter((d) => ['items', 'powerups'].includes(d.category) && !d.id.startsWith('npc_'));
  const npcs = defs.filter((d) => d.id.startsWith('npc_volt_'));
  const rides = [...API.allMounts(), ...API.allCrafts(), ...VEH.allVehicles()].filter((r) => r.franchise === 'volt' || String(r.id).startsWith('volt_'));
  const kart = VEH.allVehicles().filter((v) => String(v.id).startsWith('volt_') && (v.class === 'kart' || v.class?.id === 'kart'));
  const kt = defs.filter((d) => d.id.startsWith('volt_kt_') && d.id !== 'volt_kt_plaza_grid');
  const suits = SUITS.SUIT_IDS.filter((id) => id.startsWith('volt_'));
  const mv = defs.filter((d) => d.id.startsWith('mv_volt_'));
  const W = API.allWeapons().filter((w) => w.franchise === 'volt'); const S = API.allSpells().filter((s) => s.franchise === 'volt');
  const legends = (KD.LEGEND_CARDS || []).filter((c) => c.fr === 'volt');
  const furn = (KD.FURNITURE_EXTRA || []).filter((f) => String(f.id || '').includes('volt'));
  const row = { shapes: shapes.length, land: land.length, enemies: enemies.length, clockwork: clock.length, minibosses: minis.length, bosses: bosses.length, mechanisms: mechs.length, signature: sig.length, items: items.length, rides: rides.length, kart: kart.length, trackPieces: kt.length, townsfolk: npcs.length, suits: suits.length, legends: legends?.length ?? '?', furniture: furn.length };
  log(L.table([row])); metrics.counts = row;
  check(shapes.length >= 60, `60 universal shapes in volt style (${shapes.length})`);
  check(land.length >= 40, `40+ signature land / decor (${land.length})`);
  check(enemies.length >= 24, `24+ enemies (${enemies.length})`); check(clock.length >= 10, `10+ clockwork (${clock.length})`);
  check(minis.length >= 2, `2 minibosses (${minis.map((d) => d.id)})`); check(bosses.length >= 2, `2 bosses (${bosses.map((d) => d.id)})`);
  check(mechs.length >= 20, `20+ mechanisms (${mechs.length})`); check(sig.length >= 6, `6+ signature mechanisms (${sig.length})`); check(items.length >= 12, `12+ items (${items.length})`);
  check(rides.length >= 6, `6+ vehicles / mounts (${rides.map((r) => r.id).join(', ')})`); check(kart.length >= 1, 'a volt kart');
  check(VEH.allVehicles().some((v) => v.id === 'volt_vh_grid_glider' && (v.traits || []).includes('maglev')), 'class-unique ride: Grid Glider (mag-lev hover)');
  check(kt.length >= 8, `8 themed track pieces (${kt.length})`); check(npcs.length >= 6, `6 townsfolk (${npcs.length})`); check(suits.length >= 2, `2 power suits (${suits})`);
  check(TOWN.CHAIN.length === 6 && TOWN.CHAIN.every((q, i) => !i || q.requires === TOWN.CHAIN[i - 1].id), 'quest chain: 6 quests, each requires the previous');
  check(Object.keys(TOWN.DIALOGUES).length >= 6, 'six dialogue trees');
  for (const [type, dlg] of Object.entries(TOWN.NPC_DIALOGUE)) check(has(type) && TOWN.DIALOGUES[dlg], `${type} has its dialogue tree`);
  check(legends.length >= 6, `6 legend cards (${legends.length})`);
  check(W.length >= 10 && W.every((w) => w.family && (w.archetype || ['rig', 'gadget'].includes(w.family))), `weapons re-homed into families (${W.filter((w) => !w.family || !(w.archetype || ['rig', 'gadget'].includes(w.family))).map((w) => w.id)})`);
  check(S.length >= 5 && S.every((s) => s.school && s.type), `spells re-homed (school + type) (${S.filter((s) => !s.school || !s.type).map((s) => s.id)})`);
  check(mv.length >= 10 && KQ.GATE_STYLES?.volt && KQ.getAbility('volt_circuit')?.suit === 'volt_circuit', `quest-kit pieces (${mv.length}), gate style, suit abilities`);
  const sc = VOLT.showcase(); check(Array.isArray(sc) && sc.length === 5 && /Rooftop Run/.test(sc[0].name), `5 showcases, the original first (${sc.map((l) => l.name)})`);
  for (const d of defs.filter((d) => d.category === 'enemies' && d.clockwork)) check(!!d.whyPick || !d.id.startsWith('volt_cw_'), `${d.id}: a why-pick line`);
}

// ------------------------------------------------------------------ roster rule
if (want('roster')) {
  const R = CW.ROSTER; const roles = new Set(R.map((r) => r[3])); const sizes = new Set(R.map((r) => r[2]));
  check(R.length >= 10, `10+ clockwork in the roster (${R.length})`); check(roles.size >= 9, `9+ roles (${roles.size})`);
  for (const s of ['tiny', 'normal', 'large', 'giant']) check(sizes.has(s), `size class ${s} present`);
  const pr = new Set(); for (const r of R) { const k = r[1] + '|' + r[3]; check(!pr.has(k), `${r[0]}: pattern+role unique`); pr.add(k); check(has(r[0]), `${r[0]} registered`); }
  const structural = R.map((r) => r[0]).filter((id) => registry.getDef(id)?.structural);
  for (const id of structural) check(!!registry.getDef(id)?.clockwork, `${id}: structural clockwork`);
  for (const id of ['volt_cw_mirror_mime', 'volt_cw_beat_bouncer', 'volt_cw_glitch_swapper', 'volt_cw_ping_pong']) check(!registry.getDef(id)?.structural, `${id}: defeatable`);
  log('  structural: ' + structural.join(', '));
  // the Beat Bouncer: off-beat hits bounce off, on-beat hits count
  { const w = await world(mini([P('volt_cw_beat_bouncer', [0, 0, 0])], { settings: { bpm: 120 } })); step(w, 30); const e = ents(w, 'volt_cw_beat_bouncer')[0];
    let hits = 0; for (let i = 0; i < 400 && e && !e.dead && !e.dying; i++) { const b = CW.beatsOf(w.ctx); const ph = b - Math.round(b); if (Math.abs(ph) < 0.05) { e.invuln = 0; e._hitCd = 0; e.onHit?.({ kind: 'slash', damage: 1, dir: new THREE.Vector3(0, 0, 1) }); hits++; step(w, 12); } else step(w, 1); }
    check(e && (e.dead || e.dying || e._removed || e.alive === false), `Beat Bouncer: on-beat hits defeat it (${hits} swings)`); w.dispose?.(); }
  { const w = await world(mini([P('volt_cw_mirror_mime', [0, 0, 0])])); step(w, 30); const e = ents(w, 'volt_cw_mirror_mime')[0];
    for (let i = 0; i < 4 && e && !e.dead && !e.dying; i++) { e.invuln = 0; e.onHit?.({ kind: 'stomp', damage: 3, dir: new THREE.Vector3(0, -1, 0) }); step(w, 10); }
    check(e && (e.dead || e.dying || e._removed || e.alive === false || e.glitched), 'Mirror Mime: a stomp defeats it'); w.dispose?.(); }
  if (VERB) log(L.table(R.map(([id, pattern, size, role]) => ({ id, pattern, size, role }))));
}

// ------------------------------------------------------------------ determinism
if (want('determinism')) {
  const parts = CW.ROSTER.map((r, i) => P(r[0], [((i % 4) - 1.5) * 12, 0, Math.floor(i / 4) * 14 - 10]));
  const pose = async () => { const w = await world(mini(parts)); w.ctx.player?.pos.set(0, 0.2, -45); step(w, 240); const out = (w.ctx.entities || []).filter((e) => String(e.part?.type || '').startsWith('volt_cw_')).map((e) => [e.part.type, +e.pos.x.toFixed(2), +e.pos.y.toFixed(2), +e.pos.z.toFixed(2), +(e.yaw || 0).toFixed(2)]); w.dispose?.(); return out; };
  const a = await pose(), b = await pose();
  check(a.length >= 11, `clockwork entities alive (${a.length})`);
  check(JSON.stringify(a) === JSON.stringify(b), 'clockwork poses identical across two Worlds after 4 s');
  check(a.every((r) => r.slice(1).every(Number.isFinite)), 'clockwork poses finite');
  const sw = a.filter((r) => r[0] === 'volt_cw_courier_swarm').length; check(sw >= 4, `courier swarm spawns its flight (${sw})`);
}

// ------------------------------------------------------------------ rails / wall-run / beat
if (want('rails')) {
  // two ribbons end to end: ride the first and get handed to the second
  const w = await world(mini([P('volt_grind_ribbon', [0, 0, 0], { props: { shape: 'line', length: 10, speed: 10 } }), P('volt_grind_ribbon', [0, 0, 10.5], { props: { shape: 'line', length: 10, speed: 10 } })]));
  const p = w.ctx.player; let errs = errsDuring(() => step(w, 10));
  const [r1, r2] = ents(w, 'volt_grind_ribbon');
  p.pos.set(0, 1.4, 1); p.vel?.set(0, -1, 0); errs = errs.concat(errsDuring(() => step(w, 30)));
  const onFirst = p.mounted === r1 || p.mount === r1 || p.riding === r1 || r1?.rider === p;
  check(onFirst || p.pos.z > 2, `ribbon: jumping onto a ribbon mounts it (z ${p.pos.z.toFixed(1)})`);
  errs = errs.concat(errsDuring(() => step(w, 120)));
  check(p.pos.z > 12, `ribbon: the grind carries you onto the second ribbon (z ${p.pos.z.toFixed(1)}, rider ${!!r2})`);
  check(!errs.length, `rails: no errors (${errs[0] || ''})`); w.dispose?.();
  // beat tiles alternate on the beat
  const w2 = await world(mini([P('volt_beat_tiles', [0, 0, 0], { props: { tiles: 4, beats: 1 } })], { settings: { bpm: 120 } })); step(w2, 5);
  const bt = ents(w2, 'volt_beat_tiles')[0]; const snap = () => (bt?.colliders || []).map((c) => c.enabled !== false).join('');
  const seen = new Set(); for (let i = 0; i < 120; i++) { step(w2, 1); seen.add(snap()); }
  check(seen.size >= 2, `beat tiles: the solid set swaps on the beat (${[...seen].join(' / ')})`); w2.dispose?.();
  // wall-run tower: a running jump alongside a face climbs
  const w3 = await world(mini([P('volt_wallrun_tower', [0, 0, 0], { props: { width: 6, floors: 4 } })])); const p3 = w3.ctx.player; step(w3, 5);
  p3.pos.set(3.6, 1.5, -2); p3.vel?.set(0, 2, 8.5); const y0 = p3.pos.y; const e3 = errsDuring(() => step(w3, 40));
  check(p3.pos.y > y0 - 0.5 && Number.isFinite(p3.pos.y), `wall-run tower: running alongside does not drop you (y ${y0.toFixed(1)} -> ${p3.pos.y.toFixed(1)})`);
  check(!e3.length, `wall-run: no errors (${e3[0] || ''})`); w3.dispose?.();
}

// ------------------------------------------------------------------ kart hazard pieces
if (want('kart')) {
  const w = await world(mini([P('volt_kt_laser_toll', [0, 0, 0], { props: { every: 2 } }), P('volt_kt_rush_hour', [30, 0, 0], { props: { traffic: 6 } })]));
  step(w, 5);
  const lt = ents(w, 'volt_kt_laser_toll')[0], rh = ents(w, 'volt_kt_rush_hour')[0];
  check(lt?.def?.hazard && typeof lt.kartHit === 'function' && rh?.def?.hazard && typeof rh.kartHit === 'function', 'kart: laser toll + rush hour are hazard ribbons');
  const scan = (e, l) => { const seen = new Set(); for (let i = 0; i < 300; i++) { w.update(1 / 60); seen.add(e.kartHit(l) || 'clear'); } return [...seen]; };
  const a = lt ? scan(lt, { x: -5, y: 0.4, z: 16 * 0.55 }) : [], b = rh ? scan(rh, { x: -3.5, y: 0.4, z: 20 }) : [];
  check(a.includes('spin') && a.includes('clear'), `kart: the laser toll spins a kart in a closed lane and lets it through the open one (${a})`);
  check(b.includes('spin') && b.includes('clear'), `kart: a holo-taxi spins a kart, then the lane clears (${b})`);
  check(lt ? !lt.kartHit({ x: 0, y: 0.4, z: 2 }) : false, 'kart: the toll is safe away from the gantry');
  w.dispose?.();
}

// ------------------------------------------------------------------ showcases
if (want('showcases')) {
  const rows = [];
  for (const lvl of VOLT.showcase()) {
    let w = null; const e2 = [];
    const o = console.error; console.error = (...a) => e2.push(a.map(String).join(' ').slice(0, 200));
    try { w = await world(lvl); step(w, 600); } catch (e) { e2.push('throw ' + e.message); } finally { console.error = o; }
    const p = w?.ctx.player; const es = w?.ctx.entities || [];
    const nan = es.filter((e) => e.pos && !Number.isFinite(e.pos.x + e.pos.y + e.pos.z)).length;
    rows.push({ level: lvl.name, parts: lvl.parts.length, entities: es.length, errors: e2.length, nan, playerY: p ? +p.pos.y.toFixed(1) : null });
    check(!e2.length, `${lvl.name}: no errors in 10 s (${e2[0] || ''})`); check(!nan, `${lvl.name}: no NaN positions`);
    check(p && Number.isFinite(p.pos.y) && p.pos.y > (lvl.settings.killY ?? -40) + 8, `${lvl.name}: hero is standing after 10 s idle (y ${p?.pos.y.toFixed(1)})`);
    for (const pt of lvl.parts) check(has(pt.type), `${lvl.name}: part type ${pt.type} exists`);
    if (/Central/.test(lvl.name)) {
      const rpg = w.ctx.kits?.rpg, q = w.ctx.kits?.quest;
      check(!!rpg && !!q, 'central: RPG and quest kits installed');
      if (rpg) { rpg.startQuest?.('lo_rush_hour'); check(rpg.questState?.('lo_rush_hour') === 'active', 'central: quest 1 starts'); check(rpg.questState?.('lo_hold_the_line') === 'none', 'central: quest 2 waits'); }
      if (q) { const gate = es.find((e) => e.part?.type === 'mv_volt_circuit_lock'); check(!!gate && q.meets('ability:volt_circuit')?.ok === false, 'central: Circuit Lock built and closed');
        q.grant('volt_circuit'); step(w, 5); check(q.has('volt_circuit') && w.ctx.player?.suit?.id === 'volt_circuit', `central: the Circuit ability gives the suit (${w.ctx.player?.suit?.id})`); }
    }
    if (/Bassline/.test(lvl.name)) {
      const V = w.ctx.kits?.view, M = w.ctx.kits?.mode;
      check(V && (V.preset?.() === 'side' || V.kind === 'side'), `bassline: the side-scroller view is on (${V?.kind})`);
      check(M && M.cfg?.beat?.on && M.cfg.beat.key === 'jump', `bassline: the mode kit judges Jump on the beat (${JSON.stringify(M?.cfg?.beat)})`);
      if (M?.judgeBeat) { const g = M.judgeBeat(); check(g && ['perfect', 'good', 'miss'].includes(g.grade), `bassline: judgeBeat answers (${g?.grade})`); }
    }
    w?.dispose?.();
  }
  log(L.table(rows)); metrics.showcases = rows;
}

// ------------------------------------------------------------------ race
if (want('race')) {
  const w = await world(KART.rushHourRing()); const K = w.ctx.kits?.kart;
  if (check(K?.race, 'Rush Hour Ring: kart kit installed')) {
    const R = K.race; step(w, 2); R.opts.playerKart = false; R.opts.intro = false; R.opts.laps = 2;
    if (w.ctx.player) w.ctx.player.pos.set(R.ctrl.pos.x + 60, R.ctrl.pos.y + 30, R.ctrl.pos.z + 60);
    const errs = []; const o = console.error; console.error = (...a) => errs.push(a.map(String).join(' ').slice(0, 200));
    R.start(); const T = R.track; check(T && T.L > 200, `Rush Hour Ring: track found (${T?.source} ${T?.L | 0} m)`);
    let t = 0; const par = T ? (R.opts.laps * T.L) / (R.baseTop * 0.45) + 25 : 60;
    while (t < par) { step(w, 30); t += 0.5; if (R.racers.every((r) => r.isPlayer || r.finished)) break; }
    console.error = o;
    const riv = R.racers.filter((r) => !r.isPlayer); const fin = riv.filter((r) => r.finished).length;
    metrics.race = { len: T?.L | 0, src: T?.source, racers: riv.length, finished: fin, secs: t, tows: riv.reduce((a, r) => a + (r.recoveries || 0), 0) };
    log(L.table([metrics.race]));
    check(fin === riv.length, `Rush Hour Ring: all ${riv.length} rivals finish (${fin})`);
    check(!errs.length, `Rush Hour Ring: no errors (${errs[0] || ''})`);
  }
  w.dispose?.();
}

const status = fails.length ? 'FAIL' : 'PASS';
log(fails.length ? fails.map((f) => '  x ' + f).join('\n') : '  all checks passed');
L.finish({ name: 'w4_volt', status, summary: fails.length ? `${fails.length} failed: ${fails.slice(0, 4).join('; ')}` : 'volt parity counts, clockwork roster + determinism, rails / beat tiles / wall-run, kart hazards, 5 showcases, kart race', metrics, offenders: fails, notes });
