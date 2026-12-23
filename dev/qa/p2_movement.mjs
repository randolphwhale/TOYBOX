// P2 movement (polish round 2): infinite climbing and the triple-jump chain.
//  1. A single tall wall: wall kick + air spin (and wall kick + dive + rollout) used to climb it forever. By default the air
//     spin and the rollout lift are once per air time (landing / a bounce / a launch / a climbable / water refill them); the
//     level option ext.player.wallRefresh = true restores the old unlimited behaviour.
//  2. Jump chain: jump again within tripleWindow (0.14 s, was 0.2 s) of landing, faster than tripleMinSpeed (4.5 m/s, was 3);
//     a turn-around of more than 120 deg restarts the chain unless ext.player.tripleTurn = true.
//  3. Format: the options survive LevelStore validate / minify / share round trips; old levels (no keys) get the defaults;
//     the editor shows both options next to the other Hero moves settings.
// Run: node dev/qa/p2_movement.mjs [--json] [filter]
import fs from 'fs';
import path from 'path';
import { finish, FILTER, silence, log, ROOT } from './lib.mjs';
const s0 = silence();
const { mkWorld, P, flat } = await import('../A/movement.lib.mjs');
const { T0 } = await import('../../src/play/player/tuning.js');
const LS = await import('../../src/core/LevelStore.js');
s0.restore();

let pass = 0, fail = 0; const offenders = []; const metrics = {};
async function T(name, fn) {
  if (FILTER && !name.toLowerCase().includes(FILTER.toLowerCase())) return;
  const s = silence(); let r;
  try { r = await fn(); } catch (e) { r = { ok: false, msg: 'THROW ' + String(e.stack || e).split('\n').slice(0, 3).join(' | ') }; }
  s.restore();
  const ok = r === true || (r && r.ok); const msg = r && r.msg ? '  (' + r.msg + ')' : '';
  if (ok) { pass++; log('  PASS ' + name + msg); } else { fail++; offenders.push(name + msg); log('  FAIL ' + name + msg); }
}
const ok = (cond, msg) => ({ ok: !!cond, msg });
const rel = (i, keys) => { for (const k of keys) if (i[k].held) i.release(k); };

// ---------------------------------------------------------------- 1. climbing a single 60 m wall
// The bot holds toward the wall, kicks whenever it can, and after each kick turns back with an air spin (mode 'spin') or,
// when the spin is spent, a dive + rollout (mode 'mix'). Returns the highest point reached in 15 s.
function climb(player, mode) {
  const s = mkWorld([...flat(), P('block', [0, 0, 3], { scale: [12, 60, 1] })], [0, 0.05, 0], 0, { ext: player ? { player } : undefined, silent: true });
  s.settle(10); const y0 = s.p.pos.y; let maxY = 0, kicks = 0, spins = 0, rollouts = 0, last = '', did = false;
  s.run(900, (f, p, i) => {
    i.move.z = 1; i.move.x = 0; rel(i, ['jump', 'attack', 'action']);
    if (p.grounded && f % 20 === 5) i.press('jump');
    if (!p.grounded && (p.state === 'wallslide' || (p.wallT < 0.1 && p.state !== 'walljump' && p.stateTime > 0.06))) i.press('jump');
    if (p.state === 'walljump' && p.controlLock <= 0 && !did) { did = true; if (!p.airSpinUsed) i.press('attack'); else if (mode === 'mix' && !p.diveUsed) i.press('action'); }
    if (mode === 'mix' && p.state === 'dive' && p.stateTime > 0.12) i.press('jump');
    if (mode === 'mix' && p.state === 'rollout' && !p.airSpinUsed && p.stateTime > 0.05) i.press('attack');
    if (p.state !== last) { if (p.state === 'walljump') { kicks++; did = false; } if (p.state === 'airspin') spins++; if (p.state === 'rollout') rollouts++; last = p.state; }
    maxY = Math.max(maxY, p.pos.y - y0);
  });
  return { maxY: +maxY.toFixed(2), kicks, spins, rollouts };
}
log('climbing (single 60 m wall)');
for (const mode of ['spin', 'mix']) {
  await T(`wall kick + ${mode === 'spin' ? 'air spin' : 'air spin / dive + rollout'}: no infinite climb by default`, () => {
    const r = climb(null, mode); metrics['climb_' + mode + '_default'] = r.maxY;
    return ok(r.maxY < 12 && r.kicks >= 10, `top ${r.maxY} m after ${r.kicks} kicks, ${r.spins} spins, ${r.rollouts} rollouts`);
  });
  await T(`wall kick + ${mode === 'spin' ? 'air spin' : 'air spin / dive + rollout'}: option wallRefresh restores the climb`, () => {
    const r = climb({ wallRefresh: true }, mode); metrics['climb_' + mode + '_refresh'] = r.maxY;
    return ok(r.maxY > 55, `top ${r.maxY} m after ${r.kicks} kicks, ${r.spins} spins`);
  });
}
await T('the air spin is still once per jump and landing refills it', () => {
  const s = mkWorld(flat(), [0, 0.05, 0], 0, { silent: true }); s.settle(10); let spins = 0, last = '';
  s.run(160, (f, p, i) => { rel(i, ['jump', 'attack']); if (f === 5 || f === 90) i.press('jump'); if (f === 20 || f === 30 || f === 105) i.press('attack'); if (p.state !== last) { if (p.state === 'airspin') spins++; last = p.state; } });
  return ok(spins === 2, `${spins} air spins (one per jump)`);
});
await T('a bounce (spring / stomp) still refills the air spin mid-air', () => {
  const s = mkWorld(flat(), [0, 0.05, 0], 0, { silent: true }); s.settle(10); let spins = 0, last = '';
  s.run(120, (f, p, i) => { rel(i, ['jump', 'attack']); if (f === 5) i.press('jump'); if (f === 15 || f === 40) i.press('attack'); if (f === 30) p.bounce(12); if (p.state !== last) { if (p.state === 'airspin') spins++; last = p.state; } });
  return ok(spins === 2, `${spins} air spins`);
});
await T('wall kick -> dive away still works (dive is not a lift)', () => {
  const parts = [P('block', [0, -1, 0], { scale: [30, 1, 30] }), P('block', [0, 0, 3], { scale: [6, 8, 0.5] })];
  const s = mkWorld(parts, [0, 0.05, 0], 0, { silent: true }); s.settle(10); let dove = false, kicked = false;
  s.run(120, (f, p, i) => { rel(i, ['jump', 'action']); i.move.z = kicked ? -1 : 1; if (f === 3) i.press('jump'); if (p.state === 'wallslide' && !kicked) i.press('jump'); if (p.state === 'walljump') kicked = true; if (kicked && p.state === 'walljump' && p.controlLock <= 0 && !dove) i.press('action'); if (p.state === 'dive') dove = true; });
  return ok(kicked && dove, `kicked ${kicked}, dove ${dove}`);
});

// ---------------------------------------------------------------- 2. triple jump
// jump at run speed; after the landing press jump again `delay` frames later (negative: before landing, the input buffer).
function chainAfter(delay, o = {}) {
  const s = mkWorld(flat(80), [0, 0.05, -30], 0, { ext: o.player ? { player: o.player } : undefined, silent: true }); s.settle(10);
  let landF = -1, wasG = true, jumped = false, got = null, airF = -1;
  s.run(200, (f, p, i) => {
    i.move.z = o.mag ?? 1; i.move.x = 0;
    if (o.air && landF < 0 && airF >= 0 && f - airF > 8) { i.move.z = o.air[1]; i.move.x = o.air[0]; }
    if (o.ground && landF >= 0) { i.move.z = o.ground[1]; i.move.x = o.ground[0]; }
    if (f === 40) i.press('jump'); else if (i.jump.held && p.vel.y < -1) i.release('jump');
    if (!p.grounded && airF < 0 && f > 40) airF = f;
    if (airF >= 0 && p.grounded && !wasG && landF < 0) landF = f;
    wasG = p.grounded;
    if (delay < 0 && airF >= 0 && landF < 0 && !jumped && p.vel.y < 0) { // predict the landing frame: press -delay frames early
      const tl = (p.pos.y - 0.0) / Math.max(1e-3, -p.vel.y); if (tl * 60 <= -delay) { jumped = true; i.release('jump'); i.press('jump'); }
    }
    if (delay >= 0 && landF >= 0 && !jumped && f === landF + delay) { jumped = true; i.release('jump'); i.press('jump'); }
    if (jumped && got === null && !p.grounded && p.vel.y > 0 && /jump/.test(p.state) && (landF >= 0 ? f > landF : p.sinceLand < 0.1)) got = p.state;
  });
  return got;
}
log('triple jump chain');
const windowHist = () => { const hist = []; for (let d = 0; d <= 14; d++) hist.push(chainAfter(d) === 'jump2' ? 1 : 0); return hist; };
await T('window after landing: 0.14 s (was 0.2 s); speed > 4.5 m/s (was 3)', () => {
  const k = { w: T0.tripleWindow, v: T0.tripleMinSpeed };
  T0.tripleWindow = 0.2; T0.tripleMinSpeed = 3; const old = windowHist(); const oldSlow = chainAfter(2, { mag: 0.45 }); // the round-1 numbers
  T0.tripleWindow = k.w; T0.tripleMinSpeed = k.v; const hist = windowHist();
  const sum = (h) => h.reduce((a, b) => a + b, 0), win = sum(hist); metrics.windowAfterF = win; metrics.windowAfterF_old = sum(old);
  const contiguous = hist.join('').replace(/0+$/, '').indexOf('0') < 0;
  return ok(win >= 7 && win <= 9 && sum(old) > win && contiguous && oldSlow === 'jump2', `${win} f [${hist.join('')}], before ${sum(old)} f [${old.join('')}]; slow walk chained before: ${oldSlow === 'jump2'}`);
});
await T('a press just before landing (input buffer) still chains', () => {
  const r = [2, 5, 8].map((d) => chainAfter(-d)); return ok(r.every((x) => x === 'jump2'), r.join(','));
});
await T('speed: walking slowly (< 4.5 m/s) does not chain, a jog does', () => {
  const slow = chainAfter(2, { mag: 0.45 }), jog = chainAfter(2, { mag: 0.65 });
  return ok(slow === 'jump' && jog === 'jump2', `mag 0.45 -> ${slow}, mag 0.65 -> ${jog} (run ${T0.runSpeed} m/s)`);
});
await T('full chain jump, jump2, jump3 still works', () => {
  const s = mkWorld(flat(80), [0, 0.05, -35], 0, { silent: true }); s.settle(10); const kinds = [];
  s.run(320, (f, p, i) => { i.move.z = 1; if (f === 30 || (p.state === 'land' && p.stateTime < 0.02)) i.press('jump'); if (i.jump.held && !p.grounded && p.vel.y < -1) i.release('jump'); if (!p.grounded && /^jump/.test(p.state) && kinds[kinds.length - 1] !== p.state) kinds.push(p.state); });
  return ok(kinds.slice(0, 3).join() === 'jump,jump2,jump3', kinds.join(','));
});
await T('turn around in the air and jump on landing: chain restarts by default', () => {
  const r = chainAfter(2, { air: [0, -1], ground: [0, -1] }); return ok(r === 'jump', `got ${r}`);
});
await T('turn around with option tripleTurn: the chain goes on', () => {
  const r = chainAfter(2, { air: [0, -1], ground: [0, -1], player: { tripleTurn: true } }); return ok(r === 'jump2', `got ${r}`);
});
await T('a 90 deg turn keeps the chain (only reversals past 120 deg break it)', () => {
  const r = chainAfter(2, { air: [1, 0], ground: [1, 0] }); return ok(r === 'jump2', `got ${r}`);
});

// ---------------------------------------------------------------- 3. format / editor
log('format / editor');
await T('old level (no option keys) loads with both options off', () => {
  const s = mkWorld(flat(), [0, 0.05, 0], 0, { ext: { player: { moves: { dive: false } } }, silent: true });
  return ok(s.p._wallRefresh === false && s.p._tripleTurn === false, `wallRefresh ${s.p._wallRefresh}, tripleTurn ${s.p._tripleTurn}`);
});
await T('options survive validate / minify / unminify', () => {
  const lvl = { version: 1, name: 'x', settings: {}, parts: [], ext: { player: { wallRefresh: true, tripleTurn: true } } };
  const v = LS.LevelStore.validate(JSON.stringify(lvl)); const l1 = v.level;
  const back = LS.unminifyLevel(JSON.parse(JSON.stringify(LS.minifyLevel(l1))));
  const pl = back.ext?.player || {};
  return ok(pl.wallRefresh === true && pl.tripleTurn === true, JSON.stringify(pl));
});
await T("Pip's moves offers both options; the how-to describes the chain", () => {
  const src = fs.readFileSync(path.join(ROOT, 'src/editor/moves/MovesMenu.js'), 'utf8'), how = fs.readFileSync(path.join(ROOT, 'src/play/player/moveset.js'), 'utf8');
  return ok(/wallRefresh/.test(src) && /tripleTurn/.test(src) && /tripleJump: '[^']*land/.test(how), 'moves menu + how-to text');
});

finish({ name: 'p2_movement', status: fail ? 'FAIL' : 'PASS', summary: `${pass} passed, ${fail} failed`, metrics, offenders });
