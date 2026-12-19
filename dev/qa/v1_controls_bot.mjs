// V1-02 Controls stream: scheme parity bot. Plays the built-in sample level "Sunny Summit" start to finish (meadow -> ramp hill ->
// lake bridge -> moving platform over lava -> spinner -> crumble steps -> fort switch + gate -> cannon -> summit boss -> Goal Star)
// through the REAL play/Input.js, once per control scheme, pressing only that scheme's keys:
//   km : Keys + Mouse forced. W A S D + Space, camera turned ONLY by mouse movement, LMB attack, E interact.
//   th : Two Hands forced (mouse ignored by Input). W A S D + Space, camera turned ONLY by the arrow keys (with their ramp), / attack.
// The bot reads the world like a player reads the screen (positions, the spinner's angle) and steers by aligning the camera with
// where it wants to go. The hero is invulnerable to contact damage (iframes), so the run tests controls, not combat luck; falls into
// lava still cost a retry from the checkpoint. Passes when both schemes win the level and finish within 25 % of each other.
//   node dev/qa/v1_controls_bot.mjs [--json] [--v] [km|th]
import { makeWorld, silence, finish, flag, log, FILTER } from './lib.mjs';

const { sampleLevel } = await import('../../src/sampleLevel.js');
const { createBindings } = await import('../../src/input/Bindings.js');
const V = flag('v');
const DT = 1 / 60, MAX_T = 420; // seconds of game time per run
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

async function run(scheme) {
  const q = silence();
  const w = await makeWorld(sampleLevel, { scene: false });
  const inp = w.input; const p = w.player;
  inp.bindings = createBindings({ scheme }); inp._map = null; inp.player = p; inp.camera = w.camera;
  if (scheme === 'km') inp.testPointerLock = true;
  const keyOf = (a, ctx = 'foot') => inp.bindings.codesFor(a, ctx).find((c) => !/^Mouse|^Wheel/.test(c));
  const K = { up: keyOf('up'), down: keyOf('down'), left: keyOf('left'), right: keyOf('right'), jump: keyOf('jump'), action: keyOf('action'),
    attack: scheme === 'th' ? keyOf('attack') : null, lookL: keyOf('lookLeft'), lookR: keyOf('lookRight') };
  const held = new Set();
  const hold = (code, on) => { if (!code) return; if (on && !held.has(code)) { held.add(code); inp.simulateKey(code, true); } else if (!on && held.has(code)) { held.delete(code); inp.simulateKey(code, false); } };
  const releaseAll = () => { for (const c of [...held]) hold(c, false); };
  let mouseDown = false;
  const press = { jumpT: 0, jumpHold: 0, attackT: 0 };
  const stats = { t: 0, deaths: 0, jumps: 0, mousePx: 0, keyOrbitT: 0, mouseClicks: 0, stomps: 0, phase: '' };
  let t = 0;
  p.iframes = 1e9;

  // ---- steering: align the camera toward the target, then run with the WASD combination closest to the wanted heading
  function steer(tx, tz, o = {}) {
    const dx = tx - p.pos.x, dz = tz - p.pos.z, dist = Math.hypot(dx, dz);
    const want = Math.atan2(dx, dz); const cam = w.camera.yaw;
    const d = wrap(want - cam);
    if (o.align !== false && dist > 0.6) {
      if (scheme === 'km') {
        // mouse: the legacy camera turns yaw -= dx * 0.0025 * sens; ease toward the target like a hand would (~0.12 s)
        const px = Math.max(-260, Math.min(260, (-d / 0.0025) * Math.min(1, DT / 0.12)));
        if (Math.abs(px) > 0.5) { inp.simulateMouseMove(px, 0); stats.mousePx += Math.abs(px); }
      } else {
        // orbit keys: lookRight lowers yaw. Hold until the remaining angle is what the ramp-down will cover.
        const rate = Math.abs(inp.lookKeys.yawRate) || 0.9; const stop = rate * 0.05 + 0.05;
        hold(K.lookR, d < -stop); hold(K.lookL, d > stop);
        if (Math.abs(d) > stop) stats.keyOrbitT += DT;
      }
    } else { hold(K.lookL, false); hold(K.lookR, false); }
    // 8-way keys relative to the CURRENT camera: W = cam, A = cam + 90, D = cam - 90, S = cam + 180
    const stopR = o.stopR ?? 0.35;
    if (dist < stopR || o.still) { hold(K.up, false); hold(K.down, false); hold(K.left, false); hold(K.right, false); return dist; }
    const sector = Math.round(d / (Math.PI / 4)); // -4..4
    const s = ((sector % 8) + 8) % 8; // 0 W, 1 W+A, 2 A, 3 S+A, 4 S, 5 S+D, 6 D, 7 W+D
    const slow = o.slow && dist < o.slow;
    hold(K.up, !slow && (s === 0 || s === 1 || s === 7) || slow && s === 0 && (t * 60 | 0) % 3 === 0);
    hold(K.down, !slow && (s === 3 || s === 4 || s === 5));
    hold(K.left, !slow && (s === 1 || s === 2 || s === 3));
    hold(K.right, !slow && (s === 5 || s === 6 || s === 7));
    return dist;
  }
  function jump(frames = 14) { if (press.jumpT <= 0) { press.jumpT = frames; press.jumpHold = frames; stats.jumps++; } }
  function attack() {
    if (scheme === 'km') { if (!mouseDown) { inp.simulateMouse(0, true); mouseDown = true; stats.mouseClicks++; press.attackT = 4; } }
    else if (press.attackT <= 0) { hold(K.attack, true); press.attackT = 4; }
  }
  const ent = (type) => w.entities.find((e) => e.part?.type === type && e.alive !== false);
  const ents = (type) => w.entities.filter((e) => e.part?.type === type);
  const near = (x, z, r) => Math.hypot(p.pos.x - x, p.pos.z - z) < r;

  // ---- route: phases with their own small controllers
  const plat = ent('moving_platform'), rotor = ent('rotating_platform'), sw = ent('switch');
  const route = [
    { name: 'meadow', go: [[0, 12], [0, 19.5]] },
    { name: 'ramp hill', go: [[0, 26], [3, 31]] },
    { name: 'lake bridge', go: [[3, 36], [3, 44], [2, 49], [0.3, 53.2]] },
    { name: 'moving platform', custom: movingPlatform },
    { name: 'spinner + crumble', custom: spinner },
    { name: 'fort switch', go: [[4.5, 84.5], [6, 86]], hold: 0.4 },
    { name: 'gate + cannon', custom: cannon },
    { name: 'boss', custom: boss },
    { name: 'goal star', custom: goal },
  ];
  let phase = 0, sub = 0, ph = {}; const phaseLog = [];
  const setPhase = (i) => { phase = i; sub = 0; ph = { t: 0 }; stats.phase = route[i]?.name; phaseLog.push(`${route[i]?.name}@${t.toFixed(1)}s`); if (V) log(`  [${scheme}] ${t.toFixed(1)}s -> ${route[i]?.name} at ${p.pos.toArray().map((v) => v.toFixed(1))}`); };
  function goPhase(r) {
    const [x, z] = r.go[sub];
    const d = steer(x, z, { stopR: 0.5 });
    if (d < 0.6) { if (sub < r.go.length - 1) sub++; else { ph.hold = (ph.hold || 0) + DT; if (ph.hold >= (r.hold || 0)) return true; } }
    return false;
  }
  function movingPlatform() {
    // wait at the edge until the platform is at its near end and coming back, jump on, ride, step off onto the fire-bar block
    const pz = plat.pos.z;
    if (sub === 0) { steer(0, 53.3, { stopR: 0.25 }); if (ph.prev !== undefined && pz < ph.prev && pz < 59.2 && near(0, 53.3, 0.5)) sub = 1; ph.prev = pz; return false; }
    if (sub === 1) { steer(0, pz + 0.3, { stopR: 0.1 }); if (p.pos.z > 54.3 && p.grounded === false) {} if (p.pos.z > 53.6) jump(16); if (p.pos.z > 56.2 && p.grounded) sub = 2; return false; }
    if (sub === 2) { steer(0, pz, { stopR: 0.2, slow: 0.6 }); if (pz > 62.2) sub = 3; return false; }
    if (sub === 3) { steer(0, 66.4, { stopR: 0.4 }); return p.pos.z > 65.6 && p.pos.z < 68 && p.grounded; }
    return false;
  }
  function spinner() {
    // the cross spins at 35 deg/s: an arm lines up with the path every ~2.6 s. Jump on when it is close to lined up, cross the hub,
    // jump to the first crumble step and run over both before they fall.
    const ang = ((rotor.ang % (Math.PI / 2)) + Math.PI / 2) % (Math.PI / 2); const off = Math.min(ang, Math.PI / 2 - ang);
    if (sub === 0) { steer(0, 67.7, { stopR: 0.2 }); if (near(0, 67.7, 0.4) && off < 0.18 && ang > Math.PI / 4) sub = 1; return false; }
    if (sub === 1) { steer(0, 72, { stopR: 0.1 }); if (!ph.j1) { jump(10); ph.j1 = true; } if (p.pos.z > 71.4) sub = 2; return false; }
    if (sub === 2) { steer(0, 80.5, { stopR: 0.3 }); if (p.grounded && p.pos.z > 71.6 && p.pos.z < 74.5 && !ph.j2) { jump(16); ph.j2 = true; } if (p.pos.z > 80.2 && p.grounded) return true; return false; }
    return false;
  }
  function cannon() {
    if (sub === 0) { const d = steer(0, 92.5, { stopR: 0.4 }); if (d < 0.5) sub = 1; return false; }
    if (sub === 1) { steer(0, 98, { stopR: 0.1 }); if (p.mounted || p.object3D?.visible === false || p.pos.y > 6) sub = 2; return false; }
    if (sub === 2) { steer(0, 112, { stopR: 0.4, align: true, still: !p.grounded }); return p.grounded && p.pos.z > 104 && p.pos.y > 8.5; }
    return false;
  }
  function boss() {
    const b = w.entities.find((e) => e.part?.type === 'enemy_boss');
    if (!b || b.alive === false || b.dead || (b.hp ?? 1) <= 0) { releaseAll(); return true; }
    if (ph.hp === undefined) ph.hp = b.hp; if (b.hp < ph.hp) { stats.stomps++; ph.hp = b.hp; }
    // run at it; jump from ~2.6 m and steer onto the crown; attack too when close (scheme's attack button)
    const d = steer(b.pos.x, b.pos.z, { stopR: 0.05 });
    if (p.grounded && d < 3.2 && d > 0.8) jump(18);
    if (d < 2.2) attack();
    return false;
  }
  function goal() {
    const g = w.entities.find((e) => /goal/.test(e.part?.type || '') && e.alive !== false);
    if (w.game?.finished) return true;
    if (!g) { steer(0, 118, { stopR: 0.5 }); return false; }
    steer(g.pos.x, g.pos.z, { stopR: 0.05 }); if (Math.hypot(g.pos.x - p.pos.x, g.pos.z - p.pos.z) < 1.2 && p.grounded && (t * 60 | 0) % 30 === 0) jump(8);
    return !!w.game?.finished;
  }
  function phaseFromPos() {
    const z = p.pos.z;
    if (z > 104) return route.findIndex((r) => r.name === 'boss');
    if (z > 79) return route.findIndex((r) => r.name === 'fort switch');
    if (z > 64) return route.findIndex((r) => r.name === 'spinner + crumble');
    if (z > 47) return route.findIndex((r) => r.name === 'lake bridge');
    return 0;
  }

  setPhase(0);
  let wasDead = false, doneAt = -1, stuckT = 0, lastP = p.pos.clone();
  try {
    for (; t < MAX_T; t += DT) {
      if (p.dead && !wasDead) { stats.deaths++; releaseAll(); }
      wasDead = !!p.dead;
      if (!p.dead) {
        const r = route[phase];
        if (r) { ph.t += DT; const done = r.custom ? r.custom() : goPhase(r); if (done) { if (phase + 1 >= route.length) { doneAt = t; break; } setPhase(phase + 1); } }
        // respawned at a checkpoint: pick the phase from where we stand
        if (Math.abs(p.pos.z - lastP.z) > 6 && !p.mounted && route[phase]?.name !== 'gate + cannon') { releaseAll(); setPhase(phaseFromPos()); }
        // stuck safety: hop
        if (p.grounded && p.pos.distanceTo(lastP) < 0.002 && [...held].some((c) => /Key[WASD]/.test(c))) { stuckT += DT; if (stuckT > 0.8) { jump(12); stuckT = 0; } } else stuckT = 0;
      }
      lastP.copy(p.pos);
      // button timers
      if (press.jumpT > 0) { hold(K.jump, press.jumpHold > 0); press.jumpHold--; press.jumpT--; if (press.jumpT <= 0) hold(K.jump, false); }
      if (press.attackT > 0 && --press.attackT <= 0) { if (mouseDown) { inp.simulateMouse(0, false); mouseDown = false; } hold(K.attack, false); }
      p.iframes = Math.max(p.iframes, 1e9);
      w.update(DT);
      if (w.game?.finished && doneAt < 0) { doneAt = t; break; }
    }
  } catch (e) { q.errs.push('THROW ' + (e?.stack || e)); }
  const won = !!w.game?.finished && (w.game?.won ?? w.game?.result !== 'lose');
  const out = { scheme, won, time: doneAt > 0 ? +doneAt.toFixed(1) : null, reached: stats.phase, deaths: stats.deaths, jumps: stats.jumps, stomps: stats.stomps,
    mousePx: Math.round(stats.mousePx), keyOrbitS: +stats.keyOrbitT.toFixed(1), clicks: stats.mouseClicks, pos: p.pos.toArray().map((v) => +v.toFixed(1)), errors: q.errs.length, firstError: q.errs[0]?.slice(0, 200), phases: phaseLog };
  try { w.dispose(); } catch (e) {}
  q.restore();
  return out;
}

const schemes = ['km', 'th'].filter((s) => !FILTER || s === FILTER);
const rows = [];
for (const s of schemes) { const r = await run(s); rows.push(r); log(`${s}: ${r.won ? 'WON' : 'did not finish'} in ${r.time ?? '-'} s, reached "${r.reached}", deaths ${r.deaths}, jumps ${r.jumps}, boss stomps ${r.stomps}, mouse ${r.mousePx} px, orbit keys ${r.keyOrbitS} s, clicks ${r.clicks}${r.errors ? ', errors ' + r.errors + ' ' + r.firstError : ''}`); if (V) log('   ' + r.phases.join(' | ')); }
const allWon = rows.every((r) => r.won);
const times = rows.filter((r) => r.time).map((r) => r.time);
const spread = times.length === 2 ? Math.abs(times[0] - times[1]) / Math.min(...times) : 0;
const ok = allWon && spread <= 0.25 && rows.every((r) => !r.errors) && (rows.find((r) => r.scheme === 'th')?.mousePx ?? 0) === 0;
finish({ name: 'v1_controls_bot', status: ok ? 'PASS' : 'FAIL',
  summary: rows.map((r) => `${r.scheme} ${r.won ? 'won ' + r.time + 's' : 'stuck at ' + r.reached}`).join(', ') + (times.length === 2 ? `, spread ${(spread * 100).toFixed(0)}%` : ''),
  metrics: Object.fromEntries(rows.map((r) => [r.scheme, r])), offenders: rows.filter((r) => !r.won).map((r) => `${r.scheme} stopped at ${r.reached} (${r.pos})`) });
