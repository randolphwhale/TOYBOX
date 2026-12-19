// Wave 4 stream w4_cloud (Cloudcastle Cadets) parity + behaviour harness.
// Run: node dev/qa/w4_cloud.mjs [--only=counts,roster,determinism,bosses,showcases,race] [--verbose]
//   counts       PLAN3 section 5 parity checklist for franchise 'cloud'
//   roster       clockwork roster rule: 10+ clockwork, 9+ roles, every size class, no two share pattern AND role
//   determinism  clockwork poses match across two Worlds of the same level (same clock, same place)
//   bosses       Captain Petrel (envelopes -> duel) and Headmaster Nimbostratus (3 trials, repeat a failed trial) state machines
//   showcases    the 4 cloud showcases build and run 10 s with no errors / NaN; archipelago installs RPG + quest kits, 6 quests
//   race         AI race on Jetstream Jubilee finishes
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

const CW = await import('../../src/franchises/cloud/clockwork.js');
const CLOUD = (await import('../../src/franchises/cloud/index.js'));
const TF = await import('../../src/franchises/cloud/townsfolk.js');
const API = await import('../../src/systems/api.js');
const VEH = await import('../../src/systems/vehicles/index.js');
const SUITS = await import('../../src/play/player/suits.js');
const KQ = await import('../../src/parts/kit_quest.js');
const defs = registry.allDefs().filter((d) => d.franchise === 'cloud');
const has = (id) => !!registry.getDef(id);

async function world(level) { const w = await L.makeWorld(level); L.setInput(w, L.stubInput()); return w; }
const step = (w, n, dt = 1 / 60) => { for (let i = 0; i < n; i++) w.update(dt); };
const errsDuring = (fn) => { const errs = []; const o = console.error; console.error = (...a) => errs.push(a.map(String).join(' ').slice(0, 200)); try { fn(); } finally { console.error = o; } return errs; };
const mini = (parts, extra = {}) => ({ version: 1, name: 'w4_cloud test', settings: { sky: 'day', killY: -60, ...extra.settings }, ext: extra.ext, parts: [
  { id: 'g', type: 'cloud_sky_island', pos: [0, -1, 0], rot: 0, yaw: 0, scale: [8, 1, 8], props: {} }, { id: 's', type: 'start', pos: [0, 0.2, -18], rot: 0, yaw: 0, scale: [1, 1, 1], props: {} },
  ...parts.map((p, i) => ({ id: 'p' + i, rot: 0, yaw: 0, scale: [1, 1, 1], props: {}, ...p }))] });

// ------------------------------------------------------------------ counts
if (want('counts')) {
  const vis = defs.filter((d) => !d.hidden);
  const shapes = vis.filter((d) => d.id.startsWith('cloud_shape_'));
  const land = vis.filter((d) => !d.id.startsWith('cloud_shape_') && ['land', 'terrain', 'decor', 'scenery'].includes(d.category));
  const enemies = vis.filter((d) => d.category === 'enemies' && !(d.tags || []).includes('boss'));
  const clock = vis.filter((d) => d.clockwork || (d.tags || []).includes('clockwork'));
  const minis = defs.filter((d) => (d.tags || []).includes('miniboss'));
  const bosses = defs.filter((d) => (d.tags || []).includes('boss') && !(d.tags || []).includes('miniboss') && !(d.tags || []).includes('boss part') && d.category === 'enemies' && !d.hidden);
  const mechs = vis.filter((d) => ['contraptions', 'mechanisms', 'gadgets'].includes(d.category) || (d.tags || []).includes('mechanism'));
  const items = vis.filter((d) => d.category === 'items' && !(d.tags || []).includes('npc'));
  const npcs = defs.filter((d) => (d.tags || []).includes('npc') || d.id.startsWith('cloud_npc_'));
  const rides = [...API.allMounts(), ...API.allCrafts(), ...VEH.allVehicles()].filter((r) => r.franchise === 'cloud' || String(r.id).startsWith('cloud_'));
  const kart = VEH.allVehicles().filter((v) => String(v.id).startsWith('cloud_') && (v.class === 'kart' || v.class?.id === 'kart'));
  const kt = defs.filter((d) => d.id.startsWith('cloud_kt_'));
  const suits = SUITS.SUIT_IDS.filter((id) => id.startsWith('cloud_'));
  const mv = defs.filter((d) => d.id.startsWith('mv_cloud_'));
  const W = API.allWeapons().filter((w) => w.franchise === 'cloud'); const S = API.allSpells().filter((s) => s.franchise === 'cloud');
  const row = { shapes: shapes.length, land: land.length, enemies: enemies.length, clockwork: clock.length, minibosses: minis.length, bosses: bosses.length, mechanisms: mechs.length, items: items.length, rides: rides.length, kart: kart.length, trackPieces: kt.length, townsfolk: npcs.length, suits: suits.length, questPieces: mv.length, weapons: W.length, spells: S.length };
  log(L.table([row])); metrics.counts = row;
  check(shapes.length >= 60, `60 universal shapes in cloud style (${shapes.length})`);
  check(land.length >= 40, `40+ signature land / decor (${land.length})`);
  check(enemies.length >= 24, `24+ enemies (${enemies.length})`); check(clock.length >= 10, `10+ clockwork (${clock.length})`);
  check(minis.length >= 2, `2 minibosses (${minis.map((d) => d.id)})`); check(bosses.length >= 2, `2 bosses (${bosses.map((d) => d.id)})`);
  check(mechs.length >= 20, `20+ mechanisms (${mechs.length})`); check(items.length >= 12, `12+ items (${items.length})`);
  check(rides.length >= 6, `6+ vehicles / mounts (${rides.map((r) => r.id).join(', ')})`); check(kart.length >= 1, 'a cloud kart');
  check(kt.length >= 8, `8 themed track pieces (${kt.length})`); check(npcs.length >= 6, `6 townsfolk (${npcs.length})`); check(suits.length >= 2, `2 power suits (${suits})`);
  check(TF.CHAIN.length === 6 && TF.CHAIN.every((q, i) => !i || q.requires === TF.CHAIN[i - 1].id), 'quest chain: 6 quests, each requires the previous');
  check(Object.keys(TF.DIALOGUES).length >= 6, 'six dialogue trees');
  for (const [type, dlg] of Object.entries(TF.NPC_DIALOGUE)) check(has(type) && TF.DIALOGUES[dlg], `${type} has its dialogue tree`);
  check(W.every((w) => w.family && w.family !== 'gadget' || ['cloud_signal_flags', 'cloud_wing_pack'].includes(w.id)), 'weapons re-homed into families');
  check(S.every((s) => s.school && s.type), 'spells re-homed (school + type)');
  check(mv.length >= 10 && KQ.GATE_STYLES.cloud && KQ.getAbility('cloud_galecape')?.suit === 'cloud_galecape', `quest-kit pieces (${mv.length}), gate style, suit abilities`);
  const sc = CLOUD.showcase(); check(Array.isArray(sc) && sc.length === 4 && sc[0].name === 'Cloudcastle Cadets', '4 showcases, the original first');
}

// ------------------------------------------------------------------ roster rule
if (want('roster')) {
  const R = CW.ROSTER; const roles = new Set(R.map((r) => r[3])); const sizes = new Set(R.map((r) => r[2]));
  check(R.length >= 10, `10+ clockwork in the roster (${R.length})`); check(roles.size >= 9, `9+ structural roles (${roles.size})`);
  for (const s of ['tiny', 'normal', 'large', 'giant']) check(sizes.has(s), `size class ${s} present`);
  const pr = new Set(); for (const r of R) { const k = r[1] + '|' + r[3]; check(!pr.has(k), `${r[0]}: pattern+role unique`); pr.add(k); check(has(r[0]), `${r[0]} registered`); }
  if (VERB) log(L.table(R.map(([id, pattern, size, role]) => ({ id, pattern, size, role }))));
}

// ------------------------------------------------------------------ tricks: the two hazard clockwork fall only to a blast / pound
if (want('roster')) {
  for (const id of ['cloud_cw_thunderhead_pacer', 'cloud_cw_broadside_battery']) {
    const w = await world(mini([{ type: id, pos: [0, 0, 0] }])); step(w, 30); const e = w.ctx.entities.find((x) => x.part?.type === id);
    const dir = new THREE.Vector3(0, 0, 1); for (let i = 0; i < 10; i++) { e.invuln = 0; e.onHit({ kind: 'slash', damage: 3, dir }); step(w, 6); }
    check(!e.dead && !e.dying, `${id}: blades bounce off`);
    for (let i = 0; i < 10 && !e.dead && !e.dying; i++) { e.invuln = 0; e.onHit({ kind: 'pound', damage: 3, dir }); step(w, 12); }
    check(e.dead || e.dying || e._removed, `${id}: a ground pound defeats it`); w.dispose?.();
  }
}

// ------------------------------------------------------------------ determinism
if (want('determinism')) {
  const parts = CW.ROSTER.map((r, i) => ({ type: r[0], pos: [((i % 5) - 2) * 9, 0, Math.floor(i / 5) * 12 - 6] }));
  const pose = async () => { const w = await world(mini(parts)); w.ctx.player?.pos.set(0, 0.2, -40); step(w, 240); const out = (w.ctx.entities || []).filter((e) => String(e.part?.type || '').startsWith('cloud_cw_')).map((e) => [e.part.type, +e.pos.x.toFixed(2), +e.pos.y.toFixed(2), +e.pos.z.toFixed(2)]); w.dispose?.(); return out; };
  const a = await pose(), b = await pose();
  check(a.length >= 13, `clockwork entities alive (${a.length})`);
  check(JSON.stringify(a) === JSON.stringify(b), 'clockwork poses identical across two Worlds after 4 s');
  check(a.every((r) => r.slice(1).every(Number.isFinite)), 'clockwork poses finite');
}

// ------------------------------------------------------------------ bosses
if (want('bosses')) {
  // Petrel: immune while envelopes fly; popping all three starts the duel
  {
    const w = await world(mini([{ type: 'cloud_captain_petrel', pos: [0, 0, 0], props: { radius: 10 } }]));
    const p = w.ctx.player; p.pos.set(0, 0.2, -12); let errs = errsDuring(() => step(w, 60));
    const cap = w.ctx.entities.find((e) => e.part?.type === 'cloud_captain_petrel');
    const envs = () => w.ctx.entities.filter((e) => e.part?.type === 'cloud_petrel_envelope' && e.alive !== false && !e.dead && !e.dying);
    const sloops = w.ctx.entities.filter((e) => e.part?.type === 'cloud_convoy_sloop');
    check(cap && sloops.length === 3 && envs().length === 3, `Petrel: 3 sloops + 3 envelopes (${sloops.length}/${envs().length})`);
    check(cap?.phase === 'convoy' && cap.immune({ kind: 'slash', dir: new THREE.Vector3(0, 0, -1) }), 'Petrel: shielded in the convoy phase');
    const e0 = envs()[0]; const s0 = sloops[0]; errs = errs.concat(errsDuring(() => step(w, 30)));
    check(e0 && s0 && Math.hypot(e0.pos.x - s0.pos.x, e0.pos.z - s0.pos.z) < 0.5, 'Petrel: envelopes ride their sloops');
    for (const e of envs()) { e.onHit({ kind: 'slash', damage: 5, dir: new THREE.Vector3(1, 0, 0) }); }
    errs = errs.concat(errsDuring(() => step(w, 90)));
    check(cap.phase === 'duel', `Petrel: duel after all envelopes pop (${cap.phase})`);
    cap.yaw = 0; const front = cap.immune({ kind: 'slash', dir: new THREE.Vector3(0, 0, -1) }), back = cap.immune({ kind: 'slash', dir: new THREE.Vector3(0, 0, 1) });
    check(front && !back, 'Petrel: sail-shield turns frontal blows only');
    check(!errs.length, `Petrel: no errors (${errs[0] || ''})`); w.dispose?.();
  }
  // Nimbostratus: trial 1 rings in order -> trial 2; falling repeats only that trial; trial 3 is the duel
  {
    const w = await world(mini([{ type: 'cloud_headmaster_nimbostratus', pos: [0, 0, 0], props: { arena: 10 } }]));
    const p = w.ctx.player; p.pos.set(0, 0.2, -12); let errs = errsDuring(() => step(w, 120));
    const hm = w.ctx.entities.find((e) => e.part?.type === 'cloud_headmaster_nimbostratus');
    check(hm && hm.trial === 0 && hm.markers.length === 5, `Nimbostratus: trial 1 places 5 rings (${hm?.markers.length})`);
    check(hm.immune(), 'Nimbostratus: untouchable during the trials');
    errs = errs.concat(errsDuring(() => { for (const m of hm.markers.slice()) { p.pos.set(m.pos.x, m.pos.y + 0.4, m.pos.z); p.vel?.set(0, 0, 0); step(w, 2); } step(w, 100); }));
    check(hm.trial === 1 && hm.markers.length === 4, `Nimbostratus: slalom passed -> crosswind beacons (${hm.trial}, ${hm.markers.length})`);
    p.pos.set(0, -20, 0); errs = errs.concat(errsDuring(() => step(w, 2)));
    check(hm.trial === 1 && hm.state === 'setup', 'Nimbostratus: a fall repeats the crosswind trial only');
    p.pos.set(0, 0.2, -12); p.vel?.set(0, 0, 0); errs = errs.concat(errsDuring(() => step(w, 100)));
    errs = errs.concat(errsDuring(() => { for (const m of hm.markers.slice()) { p.pos.set(m.pos.x, 0.2, m.pos.z); p.vel?.set(0, 0, 0); step(w, 2); } step(w, 100); }));
    check(hm.trial === 2 && !hm.immune(), `Nimbostratus: duel trial and hittable (${hm.trial})`);
    errs = errs.concat(errsDuring(() => { for (let i = 0; i < 20 && !hm.dead && !hm.dying; i++) { hm.invuln = 0; hm.onHit({ kind: 'slash', damage: 1, dir: new THREE.Vector3(1, 0, 0) }); step(w, 2); } step(w, 60); }));
    check(hm.dead || hm.dying || hm.alive === false, 'Nimbostratus: graduates you when beaten');
    check(!errs.length, `Nimbostratus: no errors (${errs[0] || ''})`); w.dispose?.();
  }
}

// ------------------------------------------------------------------ showcases
if (want('showcases')) {
  const rows = [];
  for (const lvl of CLOUD.showcase()) {
    let w = null; const errs = errsDuring(() => {}); const e2 = [];
    const o = console.error; console.error = (...a) => e2.push(a.map(String).join(' ').slice(0, 200));
    try { w = await world(lvl); step(w, 600); } catch (e) { e2.push('throw ' + e.message); } finally { console.error = o; }
    const p = w?.ctx.player; const ents = w?.ctx.entities || [];
    const nan = ents.filter((e) => e.pos && !Number.isFinite(e.pos.x + e.pos.y + e.pos.z)).length;
    rows.push({ level: lvl.name, parts: lvl.parts.length, entities: ents.length, errors: e2.length + errs.length, nan, playerY: p ? +p.pos.y.toFixed(1) : null });
    check(!e2.length, `${lvl.name}: no errors in 10 s (${e2[0] || ''})`); check(!nan, `${lvl.name}: no NaN positions`);
    check(p && Number.isFinite(p.pos.y) && p.pos.y > (lvl.settings.killY ?? -40) + 15, `${lvl.name}: hero is standing after 10 s idle (y ${p?.pos.y.toFixed(1)})`);
    for (const pt of lvl.parts) check(has(pt.type), `${lvl.name}: part type ${pt.type} exists`);
    if (lvl.name === 'The Archipelago Above') {
      const rpg = w.ctx.kits?.rpg, q = w.ctx.kits?.quest;
      check(!!rpg && !!q, 'archipelago: RPG and quest kits installed');
      if (rpg) { rpg.startQuest?.('cw_cadet_wings'); check(rpg.questState?.('cw_cadet_wings') === 'active', 'archipelago: quest 1 starts'); check(rpg.questState?.('cw_make_it_rain') === 'none', 'archipelago: quest 2 waits'); }
      if (q) { const gate = ents.find((e) => e.part?.type === 'mv_cloud_gale_door'); check(!!gate && gate.part.props.need === 'ability:cloud_galecape', `archipelago: Gale Door built, needs the Gale Cape (${gate?.part.props.need})`); check(!q.meets('ability:cloud_galecape').ok, 'archipelago: Gale Door shut without the cape');
        q.grant('cloud_galecape'); step(w, 5); check(q.has('cloud_galecape') && w.ctx.player?.suit?.id === 'cloud_galecape', `archipelago: the Gale Cape ability gives the suit (${w.ctx.player?.suit?.id})`); }
    }
    w?.dispose?.();
  }
  log(L.table(rows)); metrics.showcases = rows;
}

// ------------------------------------------------------------------ race
if (want('race')) {
  const { jetstreamJubilee } = await import('../../src/franchises/cloud/kart.js');
  const w = await world(jetstreamJubilee()); const K = w.ctx.kits?.kart;
  if (check(K?.race, 'Jubilee: kart kit installed')) {
    const R = K.race; step(w, 2); R.opts.playerKart = false; R.opts.intro = false; R.opts.laps = 2;
    if (w.ctx.player) w.ctx.player.pos.set(R.ctrl.pos.x + 60, R.ctrl.pos.y + 30, R.ctrl.pos.z + 60);
    const laps = []; w.ctx.events?.on?.('kartRace', (e) => { if (e.type === 'lap') laps.push(e); });
    const errs = []; const o = console.error; console.error = (...a) => errs.push(a.map(String).join(' ').slice(0, 200));
    R.start(); const T = R.track; check(T && T.L > 200, `Jubilee: track found (${T?.source} ${T?.L | 0} m)`);
    let t = 0; const par = T ? (R.opts.laps * T.L) / (R.baseTop * 0.45) + 25 : 60;
    while (t < par) { step(w, 30); t += 0.5; if (R.racers.every((r) => r.isPlayer || r.finished)) break; }
    console.error = o;
    const riv = R.racers.filter((r) => !r.isPlayer); const fin = riv.filter((r) => r.finished).length;
    metrics.race = { len: T?.L | 0, src: T?.source, racers: riv.length, finished: fin, secs: t, laps: laps.length, tows: riv.reduce((a, r) => a + (r.recoveries || 0), 0) };
    log(L.table([metrics.race]));
    check(fin === riv.length, `Jubilee: all ${riv.length} rivals finish (${fin})`);
    check(!errs.length, `Jubilee: no errors (${errs[0] || ''})`);
  }
  w.dispose?.();
}

const status = fails.length ? 'FAIL' : 'PASS';
log(fails.length ? fails.map((f) => '  x ' + f).join('\n') : '  all checks passed');
L.finish({ name: 'w4_cloud', status, summary: fails.length ? `${fails.length} failed: ${fails.slice(0, 4).join('; ')}` : 'cloud parity counts, clockwork roster + determinism, minibosses, 4 showcases, kart race', metrics, offenders: fails, notes });
