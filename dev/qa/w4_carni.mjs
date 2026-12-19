// w4_carni: Cogwork Carnival Wave 4 checks (headless).
//   roster    the clockwork roster table (>= 9 roles, every size class, no two share pattern + role, >= 10 clockwork)
//   parity    counts against the PLAN3 5 parity checklist (enemies, minibosses, mechanisms, items, rides, kart pieces, townsfolk...)
//   play      every carni showcase builds and runs 15 s with no console errors; the clockwork course is deterministic on restart
//   bosses    Maestro Metronome is stunned by four on-beat gongs and dies; Madame Auguri opens and dies; both drop the Goal Star
//   mechs     Beat Blocks swap colliders, meshed Gear Train cogs turn opposite ways, the Calliope tune opens its channel
//   suits     Mainspring zoom smashes a Poster Wall; Acrobat on-beat jumps beat off-beat jumps
// Usage: node dev/qa/w4_carni.mjs
import { engine, makeWorld, silence, log, stubInput, setInput } from './lib.mjs';

const E = await engine();
const fails = []; const ok = (name, cond, info = '') => { log((cond ? '  PASS ' : '  FAIL ') + name + (info ? '  (' + info + ')' : '')); if (!cond) fails.push(name); };
const defs = E.registry.allDefs().filter((d) => d.franchise === 'carni' || d.id.startsWith('carni_') || d.id.startsWith('mv_carni_'));
const P = (id, type, pos, props = {}, yaw = 0) => ({ id, type, pos, rot: 0, yaw, scale: [1, 1, 1], props });
const ground = (s = 10) => ({ ...P('g', 'ground_slab', [0, 0, 0]), scale: [s, 1, s] });

// ---------------------------------------------------------------- roster
log('roster');
const cw = defs.filter((d) => d.id.startsWith('carni_cw_') && !d.hidden);
const roles = new Set(cw.map((d) => d.role)), sizes = new Set(cw.map((d) => d.sizeClass)), pr = new Set(cw.map((d) => d.pattern + '|' + d.role));
ok('>= 10 visible clockwork enemies', cw.length >= 10, cw.length);
ok('>= 9 structural roles', roles.size >= 9, [...roles].join(', '));
ok('every size class (tiny normal large giant)', ['tiny', 'normal', 'large', 'giant'].every((s) => sizes.has(s)), [...sizes].join(','));
ok('no two share pattern + role', pr.size === cw.length);

// ---------------------------------------------------------------- parity
log('parity');
const cat = (c) => defs.filter((d) => d.category === c && !d.hidden);
const enemies = cat('enemies'), bosses = enemies.filter((d) => d.boss);
ok('>= 24 enemies', enemies.length >= 24, enemies.length);
ok('>= 4 bosses / minibosses', bosses.length >= 4, bosses.map((d) => d.id).join(','));
ok('>= 20 mechanisms', cat('contraptions').length >= 20, cat('contraptions').length);
ok('>= 12 items', cat('items').length >= 12, cat('items').length);
ok('>= 6 rides (mounts + vehicles)', cat('mounts').length + cat('vehicles').length >= 6, cat('mounts').length + '+' + cat('vehicles').length);
ok('a kart and a class-unique rail ride', defs.some((d) => d.vehicleClass === 'kart') && defs.some((d) => d.vehicleClass === 'rail'));
ok('>= 8 kart track pieces', defs.filter((d) => d.kartHazard).length >= 8, defs.filter((d) => d.kartHazard).length);
ok('>= 60 universal shapes', defs.filter((d) => d.id.startsWith('carni_shape_')).length >= 60, defs.filter((d) => d.id.startsWith('carni_shape_')).length);
ok('>= 40 signature land / decor', defs.filter((d) => d.category === 'land' && !d.id.startsWith('carni_shape_')).length >= 40, defs.filter((d) => d.category === 'land' && !d.id.startsWith('carni_shape_')).length);
ok('6 townsfolk', defs.filter((d) => d.id.startsWith('carni_npc_')).length >= 6);
ok('2 power-suit pickups', defs.filter((d) => d.id.startsWith('carni_suit_')).length === 2);
ok('quest-kit gates and pickups', defs.filter((d) => d.id.startsWith('mv_carni_')).length >= 10);

// ---------------------------------------------------------------- play
log('play');
const fr = await import('../../src/franchises/carni/index.js');
const levels = fr.showcase();
ok('4 showcases (original first)', levels.length === 4 && levels[0].name === 'Cogwork Carnival', levels.map((l) => l.name).join(' | '));
const ids = new Set(E.registry.allDefs().map((d) => d.id));
for (const lv of levels) {
  const miss = [...new Set(lv.parts.filter((p) => !ids.has(p.type)).map((p) => p.type))];
  const q = silence(); let w, err = null;
  try { w = await makeWorld(lv); for (let f = 0; f < 900; f++) w.update(1 / 60); } catch (e) { err = e; }
  q.restore();
  ok(`${lv.name}: builds, 15 s, no errors`, !miss.length && !err && !q.errs.length, miss.join(',') || err?.message || q.errs[0]?.slice(0, 160) || '');
  if (lv.name === 'Three-Ring Rhythm' && w && !err) {
    const snap = () => w.entities.filter((e) => e.part?.type?.startsWith('carni_cw_')).map((e) => e.pos.toArray().map((v) => v.toFixed(2)).join(',')).join('|');
    const a = snap(); const q2 = silence(); w.restart(); for (let f = 0; f < 900; f++) w.update(1 / 60); q2.restore();
    ok('clockwork course deterministic across restart', a === snap());
  }
  try { w?.dispose(); } catch (e) { /* */ }
}

// ---------------------------------------------------------------- bosses
log('bosses');
{
  const q = silence();
  const w = await makeWorld({ version: 1, name: 't', settings: { killY: -30, bpm: 120 }, parts: [ground(8), P('s', 'start', [0, 0.1, -14]), P('m', 'carni_maestro_metronome', [0, 0.1, 0]), P('a', 'carni_madame_auguri', [60, 0.1, 0])] });
  const inp = stubInput(); setInput(w, inp);
  const M = w.entities.find((e) => e.part?.type === 'carni_maestro_metronome'), A = w.entities.find((e) => e.part?.type === 'carni_madame_auguri');
  let stunned = false, f = 0;
  for (; f < 60 * 120 && !M.dead; f++) {
    inp.attack.pressed = false; const lit = M.lastBar >= 0 ? ((M.lastBar % 4) + 4) % 4 : 0, g = M.gongs[lit];
    if (M.state === 'stunned') { stunned = true; w.player.teleport([M.pos.x, M.pos.y + 5, M.pos.z]); if (f % 30 === 0) M.onHit({ kind: 'melee', damage: 1, from: w.player }, w.ctx); }
    else if (g) { w.player.teleport([g.pos.x, 0.2, g.pos.z + 0.5]); const B = M.beatPos, sg = M.sig, ib = B - Math.floor(B / sg) * sg; if (!M._struck && ib < 0.3 && f % 4 === 0) inp.attack.pressed = true; }
    w.update(1 / 60);
  }
  ok('Maestro stunned by on-beat gongs and defeated', stunned && M.dead, `${(f / 60).toFixed(0)} s`);
  ok('Maestro drops the Goal Star', w.entities.some((e) => e.part?.type === 'goal_star'));
  w.player.teleport([60, 0.2, -6]); let opened = false;
  for (let k = 0; k < 60 * 150 && !A.dead; k++) { if (A.state === 'open') { opened = true; if (k % 30 === 0) A.onHit({ kind: 'melee', damage: 1, from: w.player }, w.ctx); } w.update(1 / 60); }
  ok('Madame Auguri opens and is defeated', opened && A.dead);
  q.restore(); ok('boss fights: no console errors', !q.errs.length, q.errs[0]?.slice(0, 160));
  w.dispose();
}

// ---------------------------------------------------------------- mechs
log('mechs');
{
  const q = silence();
  const w = await makeWorld({ version: 1, name: 't', settings: { killY: -30, bpm: 120 }, parts: [ground(10), P('s', 'start', [0, 0.1, -30]),
    P('c1', 'carni_gear_cog', [0, 0.1, 0], { radius: 2.5, start: 2 }), P('c2', 'carni_gear_cog', [5.2, 0.1, 0], { radius: 2.5 }), P('c3', 'carni_gear_cog', [5.2, 0.1, 4.2], { radius: 1.5 }),
    P('bb', 'carni_beat_blocks', [-15, 0.1, 0], { pattern: 'AB' }), P('o', 'carni_calliope_organ', [0, 0.1, 15], { tune: '1324', channel: 'C' })] });
  const by = (t) => w.entities.filter((e) => e.part?.type === t);
  const cogs = by('carni_gear_cog'), bb = by('carni_beat_blocks')[0], org = by('carni_calliope_organ')[0];
  const seen = new Set(); for (let f = 0; f < 240; f++) { w.update(1 / 60); seen.add(bb.colliders.map((c) => (c.enabled ? 1 : 0)).join('')); }
  ok('Beat Blocks swap solid sets on the beat', seen.has('10') && seen.has('01'), [...seen].join(' '));
  ok('meshed cogs turn opposite ways at the radius ratio', cogs[0].omega > 0.3 && cogs[1].omega < -0.3 && Math.abs(cogs[2].omega / cogs[0].omega - 2.5 / 1.5) < 0.2, cogs.map((c) => c.omega.toFixed(2)).join(','));
  w.player.teleport([0, 0.4, 19]); let f = 0; for (; f < 600 && org.mode !== 'listen'; f++) w.update(1 / 60);
  for (const i of org.tune) { const x = (i - (org.n - 1) / 2) * 1.3; w.player.teleport([x, 0.4, 16.2]); for (let k = 0; k < 20; k++) w.update(1 / 60); w.player.teleport([x, 0.4, 18.5]); for (let k = 0; k < 10; k++) w.update(1 / 60); }
  ok('Calliope: replaying the tune opens its channel', org.done && !!w.ctx.signals?.get?.('C'));
  q.restore(); ok('mechs: no console errors', !q.errs.length, q.errs[0]?.slice(0, 160));
  w.dispose();
}

// ---------------------------------------------------------------- suits
log('suits');
{
  const q = silence();
  const w = await makeWorld({ version: 1, name: 't', settings: { killY: -30, bpm: 120 }, parts: [ground(8), P('s', 'start', [0, 0.1, 0]), P('pw', 'mv_carni_poster_wall', [0, 0.1, 8])] });
  const inp = stubInput(); setInput(w, inp); const p = w.player;
  for (let f = 0; f < 30; f++) w.update(1 / 60);
  p.giveSuit('carni_mainspring'); inp.action.pressed = true; inp.action.held = true; w.update(1 / 60); inp.action.pressed = false;
  for (let f = 0; f < 120; f++) w.update(1 / 60); inp.action.held = false; for (let f = 0; f < 60; f++) w.update(1 / 60);
  ok('Mainspring zoom smashes the Poster Wall', !!w.entities.find((e) => e.part?.type === 'mv_carni_poster_wall')?.open);
  p.teleport([0, 1, -5]); for (let f = 0; f < 30; f++) w.update(1 / 60); p.giveSuit('carni_acrobat');
  const ph = () => { const b = w.ctx.beat?.beatsAt?.() ?? w.ctx.time * 2; return b - Math.floor(b); };
  const jump = () => { inp.jump.pressed = true; inp.jump.held = true; w.update(1 / 60); inp.jump.pressed = false; let my = p.pos.y; for (let f = 0; f < 60; f++) { w.update(1 / 60); my = Math.max(my, p.pos.y); } inp.jump.held = false; for (let f = 0; f < 60; f++) w.update(1 / 60); return my; };
  while (!(ph() > 0.5 && ph() < 0.55)) w.update(1 / 60); const off = jump();
  while (!(ph() < 0.05)) w.update(1 / 60); const on = jump();
  ok('Acrobat: an on-beat jump is higher', on > off + 0.4, `${off.toFixed(2)} -> ${on.toFixed(2)}`);
  q.restore(); ok('suits: no console errors', !q.errs.length, q.errs[0]?.slice(0, 160));
  w.dispose();
}

log(fails.length ? `\n[w4_carni] FAIL: ${fails.length} check(s): ${fails.join('; ')}` : '\n[w4_carni] PASS');
process.exit(fails.length ? 1 : 0);
