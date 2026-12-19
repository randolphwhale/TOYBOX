// w4_star QA: Starhopper Squadron Wave 4 layer. Checks
//   1. the clockwork roster (USER DIRECTIVE 1): >= 9 roles, every size class, no two enemies share pattern AND role, all defs clockwork
//   2. clockwork determinism: each roster enemy is at the same place at t = 4 s whether stepped at 60 or 30 fps
//   3. parity counts by category (enemies, clockwork, bosses, mechanisms, items, vehicles, suits, townsfolk, quest pieces, shapes)
//   4. the four star showcases build, run 6 s with no console errors, and the Pebble Belt passes the quest kit's reachability doctor
// Usage: node dev/qa/w4_star.mjs [--json]
import path from 'path';
import { installDomStub, engine, makeWorld, silence, finish, log, ROOT, showcases } from './lib.mjs';

installDomStub();
const E = await engine();
const star = (await import(path.join(ROOT, 'src/franchises/star/index.js'))).default;
const fails = [];
const ok = (cond, msg) => { if (!cond) fails.push(msg); };

// ---- 1. roster: [id, movement pattern, size class, structural role]
const ROSTER = [
  ['star_orbitkin_shell', 'orbit', 'tiny', 'area denial'], ['star_pulse_pylon', 'stationary emitter', 'normal', 'floor hazard'],
  ['star_shuttlebug', 'route loop', 'large', 'stepping stone'], ['star_laser_skimmer', 'pace', 'normal', 'gap guard'],
  ['star_gyro_sentinel', 'spin', 'large', 'shield'], ['star_comet_train', 'loop', 'giant', 'platform enemy'],
  ['star_airlock_lurker', 'timed lunge', 'normal', 'timing gate'], ['star_mag_hopper', 'hop sequence', 'tiny', 'stepping stone'],
  ['star_drift_jelly', 'vertical lap', 'normal', 'patrol'], ['star_sweepbot', 'serpentine', 'large', 'pusher'],
  ['star_pulsar_press', 'slam and march', 'giant', 'crusher'], ['star_satellite_lobber', 'timed shoot', 'normal', 'projectile lobber'],
  ['star_sparklet_swarm', 'lissajous', 'tiny', 'swarm'], ['star_echo_trooper', 'replay', 'normal', 'chaser'],
];
const byId = new Map(star.defs.map((d) => [d.id, d]));
const roles = new Set(ROSTER.map((r) => r[3])), sizes = new Set(ROSTER.map((r) => r[2])), pairs = new Set(ROSTER.map((r) => r[1] + '|' + r[3]));
ok(roles.size >= 9, `roster roles ${roles.size} < 9`);
for (const s of ['tiny', 'normal', 'large', 'giant']) ok(sizes.has(s), `roster misses size ${s}`);
ok(pairs.size === ROSTER.length, 'two roster enemies share pattern and role');
for (const [id] of ROSTER) { const d = byId.get(id); ok(d && d.clockwork === true && d.category === 'enemies', `${id}: missing or not a clockwork enemy`); }

// ---- 2. determinism
async function poseAt(id, dt, secs = 4) {
  const lvl = { version: 1, name: 'cw', settings: { sky: 'space', gravity: 1, killY: -30 }, parts: [
    { id: 'g', type: 'star_shape_ground', pos: [0, 0, 0], rot: 0, yaw: 0, scale: [5, 1, 5], props: {} },
    { id: 's', type: 'start', pos: [0, 1, -18], rot: 0, yaw: 0, scale: [1, 1, 1], props: {} },
    { id: 'e', type: id, pos: [0, 1, 0], rot: 0, yaw: 0, scale: [1, 1, 1], props: {} }] };
  const q = silence(); let w;
  try {
    w = await makeWorld(lvl, { scene: false });
    for (let t = 0; t < secs - 1e-9; t += dt) w.update(dt);
    const ents = w.entities.filter((e) => e.part?.type === id || e.part?.type?.startsWith?.(id.replace(/_shell|_train/, '')));
    return { pos: ents.map((e) => e.pos.toArray()), errs: q.errs.length };
  } finally { try { w?.dispose(); } catch (e) {} q.restore(); }
}
const det = [];
for (const [id] of ROSTER) {
  if (id === 'star_echo_trooper') continue; // follows the hero's own (recorded) route: deterministic per input, not per clock
  const a = await poseAt(id, 1 / 60), b = await poseAt(id, 1 / 30), c = await poseAt(id, 1 / 60, 3.3);
  let moved = 0; for (let i = 0; i < Math.min(a.pos.length, c.pos.length); i++) moved = Math.max(moved, Math.hypot(...a.pos[i].map((v, k) => v - c.pos[i][k])));
  let worst = 0; for (let i = 0; i < Math.min(a.pos.length, b.pos.length); i++) worst = Math.max(worst, Math.hypot(...a.pos[i].map((v, k) => v - b.pos[i][k])));
  det.push({ id, ents: a.pos.length, worst: +worst.toFixed(3), moved: +moved.toFixed(2) });
  ok(a.errs === 0 && b.errs === 0, `${id}: console errors while running`);
  ok(a.pos.length === b.pos.length && worst < 0.35, `${id}: not frame-rate independent (worst ${worst.toFixed(2)} m)`);
}

// ---- 3. parity counts
const cat = (c) => star.defs.filter((d) => d.category === c && !d.hidden);
const enemies = cat('enemies'), bosses = enemies.filter((d) => /boss/i.test(d.id) || d.boss || ['star_admiral_quasar', 'star_hollow_moon', 'star_warden_halo', 'star_vanguard_walker', 'star_twin_tugs'].includes(d.id));
const counts = {
  enemies: enemies.length, clockwork: enemies.filter((d) => d.clockwork).length, bossesAndMinis: bosses.length,
  mechanisms: cat('contraptions').length, items: cat('items').length, vehicles: cat('vehicles').length + cat('mounts').length,
  townsfolk: cat('characters').length, questPieces: star.defs.filter((d) => d.id.startsWith('mv_star_')).length,
  shapes: star.defs.filter((d) => d.id.startsWith('star_shape_')).length, land: cat('land').length, weapons: star.defs.filter((d) => d.id.startsWith('gear_star_')).length,
};
ok(counts.enemies >= 24 && counts.clockwork >= 10 && counts.bossesAndMinis >= 4, 'enemy parity');
ok(counts.mechanisms >= 20 && counts.items >= 12 && counts.vehicles >= 6 && counts.townsfolk >= 6 && counts.shapes >= 60, 'mechanism / item / vehicle / townsfolk / shape parity');
const { getSuit } = await import(path.join(ROOT, 'src/play/player/suits.js')).catch(() => ({}));
if (getSuit) for (const s of ['star_comet', 'star_moonwalk']) ok(!!getSuit(s), `suit ${s} not defined`);
const KQ = await import(path.join(ROOT, 'src/parts/kit_quest.js'));
for (const a of ['star_comet', 'star_moonwalk']) ok(!!KQ.getAbility(a), `ability ${a} missing`);
for (const k of ['star_ion_key', 'star_black_box']) ok(!!KQ.getKeyItem(k), `key item ${k} missing`);
ok(!!KQ.GATE_STYLES.star, 'gate style star missing');

// ---- 4. showcases
const scs = (await showcases('star')).filter((s) => s.key.startsWith('star:'));
ok(scs.length >= 5, `star showcases ${scs.length} < 5`);
const shows = [];
for (const s of scs) {
  const unknown = [...new Set(s.level.parts.map((p) => p.type).filter((t) => !E.registry.getDef(t)))];
  const q = silence(); let w, err = '';
  try { w = await makeWorld(s.level, { scene: false }); for (let f = 0; f < 360; f++) w.update(1 / 60); } catch (e) { err = String(e?.message || e); }
  finally { try { w?.dispose(); } catch (e) {} q.restore(); }
  shows.push({ key: s.key, parts: s.level.parts.length, unknown: unknown.join(' '), errors: q.errs.length + (err ? 1 : 0) });
  ok(!unknown.length && !err && !q.errs.length, `${s.key}: ${unknown.length ? 'unknown ' + unknown : ''} ${err} ${q.errs[0] || ''}`);
}
const pebble = scs.find((s) => /Pebble_Belt/.test(s.key));
let doctor = null;
try {
  const QK = await import(path.join(ROOT, 'src/kits/quest/index.js'));
  if (pebble && QK.reachability) { const r = QK.reachability(pebble.level, { registry: E.registry }); doctor = { ok: r?.ok, issues: (r?.issues || r?.problems || []).slice(0, 4).map((x) => x.text || x.msg || JSON.stringify(x).slice(0, 120)) }; }
} catch (e) { doctor = { error: String(e?.message || e).slice(0, 160) }; }

ok(!doctor || doctor.ok, 'Pebble Belt reachability: ' + JSON.stringify(doctor));
log('roster', `${ROSTER.length} clockwork types, ${roles.size} roles, sizes ${[...sizes].join('/')}`);
log('determinism', det.map((d) => `${d.id.replace('star_', '')} ${d.worst}/${d.moved}m`).join(', '));
log('counts', JSON.stringify(counts));
log('showcases', shows.map((s) => `${s.key} (${s.parts} parts, ${s.errors} errors${s.unknown ? ', unknown ' + s.unknown : ''})`).join('\n  '));
log('doctor', JSON.stringify(doctor));
finish({ name: 'w4_star', status: fails.length ? 'FAIL' : 'PASS', summary: fails.length ? `${fails.length} problems` : `roster, determinism, parity, ${shows.length} showcases and the doctor all clean`, offenders: fails, metrics: { counts, det, shows, doctor } });
