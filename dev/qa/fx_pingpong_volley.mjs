// fx_pingpong: "is it a real game?" audit of the shared volley engine (src/systems/volley.js) for the walk-around net sports
// (tennis, badminton, volleyball, old-style table tennis). A headless World with one court and a rival (skill 3) is played by a
// scripted HUMAN-LIKE hero through the real input (WASD + LMB): reaction delay, a misjudged spot per ball, swing timing
// spread. Measured per sport: the hero's share of points, rally length, how points end (hero errors vs rival errors vs
// winners). A balanced sport needs both sides to be able to win AND lose points by their own play.
// Usage: node dev/qa/fx_pingpong_volley.mjs [--points 60] [--sports tennis,badminton] [--json]
import * as THREE from 'three';
import { opt, finish, log } from './lib.mjs';
const { registry } = await import('../../src/registry.js');
const { kit } = await import('../../src/gfx/meshkit.js');
const { World } = await import('../../src/play/World.js');

const POINTS = +opt('points', 80), SPORTS = String(opt('sports', 'tennis,badminton,volleyball')).split(','); // walk-around table tennis (minigame off) is reported with --sports tabletennis
let pass = 0, fail = 0; const offenders = [], metrics = {};
const ok = (c, m) => { if (c) { pass++; log('  PASS ' + m); } else { fail++; offenders.push(m); log('  FAIL ' + m); } };
let seed = 12345; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647); const gauss = () => (rnd() + rnd() + rnd() + rnd() - 2) / 0.577;
Math.random = rnd; // deterministic engine randomness too

function play(sport, { skill = 'decent' } = {}) {
  const S = { decent: { react: 0.25, posErr: 0.45, pressSd: 0.12 } }[skill];
  const level = { version: 1, name: 'audit', settings: { killY: -30 }, parts: [
    { id: 'g', type: 'block', pos: [0, -1, 0], scale: [80, 1, 80] }, { id: 's', type: 'start', pos: [0, 0, -14] },
    { id: 'n', type: 'volley_net', pos: [0, 0, 0], props: { sport } },
    { id: 'c', type: 'volley_controller', pos: [12, 0, -14], props: { sport: 'auto', target: 999, winLevel: false, minigame: false, skill: 3 } } ] };
  const errs = []; const oe = console.error; console.error = (...a) => errs.push(a.join(' '));
  const w = new World(level, { scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(), dom: null, registry, kit, sfx: { play() {}, setListener() {} }, particles: { burst() {} }, hud: null, env: null, onExit() {} });
  const c = w.ctx; c.player.invincible = true; c.input.testPointerLock = true; // LMB = attack only with the pointer locked
  const net = c.volley.nets[0], court = net.court;
  for (let f = 0; f < 10; f++) w.update(1 / 60);
  c.player.teleport(court.fromCourt(-court.D.halfLen * 0.6, 0, 0.3), 0);
  const res = { pts: { player: 0, rival: 0 }, shots: [], why: {}, playerErr: 0, rivalErr: 0, playerWin: 0, rivalWin: 0, hits: { player: 0, rival: 0 } };
  c.events.on('volley', (e) => {
    if (e.kind === 'hit') res.hits[e.side]++;
    if (e.kind !== 'point') return;
    res.pts[e.side]++; res.shots.push(court.rallyHits); const k = e.side + ':' + e.why; res.why[k] = (res.why[k] || 0) + 1;
    const last = court.lastHitter; // who hit last when the point ended
    if (/OUT|NET|FAULT/.test(e.why)) { if (e.side === 'rival') res.playerErr++; else res.rivalErr++; } else { if (e.side === 'player') res.playerWin++; else res.rivalWin++; }
    void last;
  });
  let plan = null, lastHitT = -9, pressed = false, keys = new Set(), mouse = false, t = 0;
  const setKey = (k, on) => { if (on && !keys.has(k)) { c.input.simulateKey(k, true); keys.add(k); } else if (!on && keys.has(k)) { c.input.simulateKey(k, false); keys.delete(k); } };
  let frames = 0;
  while (res.pts.player + res.pts.rival < POINTS && frames < 60 * 60 * 30) {
    frames++; t += 1 / 60;
    if (mouse) { c.input.simulateMouse(0, false); mouse = false; }
    const p = c.player, b = court.ball;
    if (court.hitT !== lastHitT) { lastHitT = court.hitT; plan = null; pressed = false; }
    let tgt = court.fromCourt(-court.D.halfLen * (court.D.bounces ? 0.75 : 0.5), 0, p.pos.y, new THREE.Vector3());
    if (court.state === 'serve' && court.server === 'player') { if (court.stateT > 0.8 && !mouse) { c.input.simulateMouse(0, true); mouse = true; } }
    else if (court.state === 'rally' && court.lastHitter === 'rival' && b) {
      if (court.t - court.hitT > S.react) {
        if (!plan) plan = { ex: gauss() * S.posErr, ez: gauss() * S.posErr, pressD: court.D.reach * (0.45 + 0.75 * rnd()) }; // sometimes a touch early (the press waits armed), sometimes at full stretch
        tgt = new THREE.Vector3(court.pred.hit.x + plan.ex, p.pos.y, court.pred.hit.z + plan.ez);
        tgt.addScaledVector(court.A, -0.5);
      }
      const d = Math.hypot(b.pos.x - p.pos.x, b.pos.z - p.pos.z), dy = b.pos.y - p.pos.y;
      if (plan && !pressed && d < plan.pressD && dy > -0.5 && dy < 3.5) { pressed = true; c.input.simulateMouse(0, true); mouse = true; }
    }
    const dx = tgt.x - p.pos.x, dz = tgt.z - p.pos.z;
    setKey('KeyW', dz > 0.3); setKey('KeyS', dz < -0.3); setKey('KeyA', dx > 0.3); setKey('KeyD', dx < -0.3);
    w.update(1 / 60);
  }
  console.error = oe; w.dispose();
  const n = res.pts.player + res.pts.rival, avg = res.shots.reduce((a, b) => a + b, 0) / Math.max(1, res.shots.length);
  return { sport, share: res.pts.player / n, rally: +avg.toFixed(2), heroErrors: res.playerErr / n, rivalErrors: res.rivalErr / n, heroWinners: res.playerWin / n, rivalWinners: res.rivalWin / n, hits: res.hits, why: res.why, errors: errs.length, points: n };
}
log('-- walk-around net sports, decent scripted hero vs skill-3 rival');
for (const s of SPORTS) {
  const r = play(s); metrics[s] = r;
  log(`  ${s}: hero ${(r.share * 100).toFixed(0)}% of points, rally ${r.rally} hits, hero errors ${(r.heroErrors * 100).toFixed(0)}%, rival errors ${(r.rivalErrors * 100).toFixed(0)}%, hero winners ${(r.heroWinners * 100).toFixed(0)}%, rival winners ${(r.rivalWinners * 100).toFixed(0)}% (${r.points} points)`);
  log('     ' + Object.entries(r.why).sort((a, b) => b[1] - a[1]).map(([k, v]) => k + ' ' + v).join(', '));
  ok(r.share >= 0.3 && r.share <= 0.75, `${s}: a decent player vs a skill-3 rival is a contest (${(r.share * 100).toFixed(0)}% of points)`);
  ok(r.heroErrors >= 0.05, `${s}: the hero can lose points by their own error (${(r.heroErrors * 100).toFixed(0)}%)`);
  ok(r.rally >= 2.5, `${s}: real rallies (${r.rally} hits per point)`);
  ok(r.errors === 0, `${s}: no console errors`);
}
finish({ name: 'fx_pingpong_volley', status: fail ? 'FAIL' : 'PASS', summary: `${pass} passed, ${fail} failed`, metrics, offenders });
