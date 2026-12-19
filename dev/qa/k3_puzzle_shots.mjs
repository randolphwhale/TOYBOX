// k3_puzzle_shots: 1280x720 screenshots of the puzzle kit in the real build: The Twelve Doors (rooms, a real keyboard push, the
// HUD, beams, solved banner + open exit), Lightworks Yard (top-down, side view, hall of light) and the editor's Puzzle panel.
// Usage: node dev/qa/k3_puzzle_shots.mjs [--dist /tmp/k3_puzzle/dist] [--out /tmp/k3_puzzle/shots] [filter]
import fs from 'fs';
import path from 'path';
import { engine, openApp, sleep, opt, log, FILTER } from './lib.mjs';

const dist = opt('dist', '/tmp/k3_puzzle/dist'); const out = opt('out', '/tmp/k3_puzzle/shots'); fs.mkdirSync(out, { recursive: true });
await engine();
const K = await import('../../src/parts/kit_puzzle.js');
const [GALLERY, YARD] = K.puzzleShowcase();
let A; for (let i = 0; i < 3 && !A; i++) { try { A = await openApp(dist, { width: 1280, height: 720 }); } catch (e) { log('  launch retry: ' + e.message); } } const { pg } = A; pg.setDefaultTimeout(180000);
pg.on('pageerror', (e) => log('  [pageerror] ' + (e.stack || e.message).split('\n').slice(0, 5).join(' | ')));
const ev = (fn, ...a) => pg.evaluate(fn, ...a);
const shot = async (name) => { await pg.screenshot({ path: path.join(out, name + '.png') }); log('  shot ' + name); };
const SLOW = +opt('slow', 2);
const want = (n) => !FILTER || n.includes(FILTER);
async function play(level) {
  await ev(() => { if (app.mode === 'play') app.exitPlay(); }); await sleep(600);
  await ev((lvl) => app.editor.ui.loadShowcase({ franchise: 'meadow', level: lvl }), level); await sleep(500);
  await ev(() => app.editor.play());
  await pg.waitForFunction(() => app.mode === 'play' && !!app.world?.ctx?.kits?.puzzle, { timeout: 90000 }).catch(() => log('  play / kit never started'));
  await sleep(1500);
}
// stand the hero in cell (i, j) of room k, facing grid direction d (0 E, 1 S, 2 W, 3 N)
const standAt = (k, i, j, d) => ev((k, i, j, d) => {
  const w = app.world, p = w.ctx.player, P = w.ctx.kits.puzzle, R = P.rooms[k].R;
  const lx = (i - (R.cols - 1) / 2) * R.cell, lz = (j - (R.rows - 1) / 2) * R.cell, c = Math.cos(R.yaw), s = Math.sin(R.yaw);
  const x = R.x + lx * c + lz * s, z = R.z - lx * s + lz * c; const dx = [1, 0, -1, 0][d], dz = [0, 1, 0, -1][d];
  const fx = dx * c + dz * s, fz = -dx * s + dz * c; const yaw = Math.atan2(fx, fz);
  p.teleport([x, R.y + 0.1, z], yaw);
  return { room: R.name, yaw };
}, k, i, j, d);
// play n steps of the solver's line (the hint stone's answer) from the hero's current cell
const autoSteps = (k, n) => ev((k, n) => {
  const w = app.world, P = w.ctx.kits.puzzle, rr = P.rooms[k], R = rr.R, p = w.ctx.player; const out = [];
  for (let s = 0; s < n; s++) {
    const r = P.hint(R.name); if (!r?.step) break; const st = r.step; const i = st.hero % R.cols, j = (st.hero / R.cols) | 0;
    const lx = (i - (R.cols - 1) / 2) * R.cell, lz = (j - (R.rows - 1) / 2) * R.cell, c = Math.cos(R.yaw), sn = Math.sin(R.yaw);
    const dx = [1, 0, -1, 0][st.d ?? 3], dz = [0, 1, 0, -1][st.d ?? 3];
    p.teleport([R.x + lx * c + lz * sn, p.pos.y, R.z - lx * sn + lz * c], Math.atan2(dx * c + dz * sn, -dx * sn + dz * c));
    out.push(st.text + (st.kind === 'switch' ? P.tryMove('switch', st.cell, R.name) : P.tryMove(st.kind, st.d, R.name)));
  }
  return out;
}, k, n);
const state = () => ev(() => { const P = app.world.ctx.kits.puzzle; const r = P.room; return { room: r?.R.name, moves: r?.moves, solved: r?.solved, cell: P.heroCell(), blocks: r?.S.blocks.map((b) => b.kind[0] + b.i + ',' + b.j + ',' + b.z).join(' ') }; });
// hold a direction key in WORLD grid terms: we turn the camera so W points along d
async function holdDir(k, d, ms) {
  await ev((k, d) => { const w = app.world, R = w.ctx.kits.puzzle.rooms[k].R; const dx = [1, 0, -1, 0][d], dz = [0, 1, 0, -1][d]; const c = Math.cos(R.yaw), s = Math.sin(R.yaw); const yaw = Math.atan2(dx * c + dz * s, -dx * s + dz * c); w.camera.yaw = yaw; if (w.camera.rig) w.camera.rig.inputYaw = yaw; }, k, d);
  await sleep(250); // the rig holds the input frame through big yaw changes while a key is held (camera.md 9.1): settle first
  await pg.keyboard.down('KeyW'); await sleep(ms); await pg.keyboard.up('KeyW'); await sleep(500);
}

if (!FILTER || /gallery|0[0-9]|1[0-9]/.test(FILTER)) {
  await play(GALLERY);
  if (want('01_gallery_plaza')) { await ev(() => { const p = app.world.ctx.player; p.teleport([-30, 1.2, 6], Math.PI); }); await sleep(1800 * SLOW); await shot('01_gallery_plaza'); }
  // room 1: a real push with the keyboard
  if (want('02_first_push')) {
    log('  ' + JSON.stringify(await standAt(0, 1, 3, 3))); await sleep(1500);
    await holdDir(0, 3, 1100); await sleep(300);
    log('  after push ' + JSON.stringify(await state())); await shot('02_first_push_stance');
    await holdDir(0, 3, 1100); await sleep(1600);
    log('  after 2nd push ' + JSON.stringify(await state())); await shot('03_first_push_solved');
  }
  if (want('04_pull')) {
    await standAt(2, 0, 1, 3); await sleep(1200);
    await pg.keyboard.press('KeyE'); await sleep(400); await shot('04_pull_grab');
    await holdDir(2, 1, 700); await sleep(600); log('  pull ' + JSON.stringify(await state())); await shot('05_pulled');
    await pg.keyboard.press('KeyQ'); await sleep(900); log('  undo ' + JSON.stringify(await state())); await shot('06_undo');
  }
  if (want('07_fill_gap')) { await standAt(3, 2, 4, 3); await sleep(800); log('  fill steps ' + JSON.stringify(await autoSteps(3, 5))); await sleep(1500); log('  fill ' + JSON.stringify(await state())); await shot('07_fill_gap'); }
  if (want('08_heavy')) { await standAt(5, 2, 5, 3); await sleep(1800 * SLOW); await shot('08_heavy_matters'); }
  if (want('09_red_blue')) { await standAt(6, 2, 5, 3); await sleep(1800 * SLOW); await shot('09_red_blue'); }
  if (want('10_mirrors')) { await standAt(8, 2, 4, 3); await sleep(1500 * SLOW); await shot('10_hall_of_mirrors'); }
  if (want('11_split')) { await standAt(9, 2, 6, 3); await sleep(1500 * SLOW); await shot('11_split_decision'); }
  if (want('12_teleport')) { await standAt(10, 2, 6, 3); await sleep(1500 * SLOW); await shot('12_teleport_yard'); }
  if (want('13_grand')) { await standAt(11, 2, 5, 3); await sleep(800); log('  grand steps ' + JSON.stringify(await autoSteps(11, 1))); await sleep(1500 * SLOW); log('  grand ' + JSON.stringify(await ev(() => { const P = app.world.ctx.kits.puzzle; const r = P.rooms[11]; return { lit: [...r.D.lit], ch: r.D.channels, beams: r.D.beams.length }; }))); await shot('13_grand_works_beam_gate'); }
}
if (!FILTER || /yard|2[0-9]/.test(FILTER)) {
  await play(YARD);
  if (want('20_top')) { await standAt(0, 3, 5, 3); await sleep(2200 * SLOW); await shot('20_yard_topdown'); }
  if (want('21_side')) { await standAt(1, 0, 0, 0); await sleep(2200 * SLOW); await shot('21_yard_sideview'); await ev(() => app.world.ctx.kits.puzzle.tryMove('push', 0)); await sleep(1200); log('  side ' + JSON.stringify(await state())); await shot('22_yard_side_pushed'); }
  if (want('23_hall')) { await standAt(2, 5, 4, 0); await sleep(1500); log('  hall steps ' + JSON.stringify(await autoSteps(2, 6))); await sleep(1500 * SLOW); log('  hall ' + JSON.stringify(await ev(() => { const r = app.world.ctx.kits.puzzle.rooms[2]; return { beams: r.D.beams.length, lit: [...r.D.lit] }; }))); await shot('23_hall_of_light'); }
}
if (want('30_editor')) {
  await ev(() => { if (app.mode === 'play') app.exitPlay(); }); await sleep(1200);
  await ev(() => app.editor.ui.openPanel?.('puzzle')); await sleep(5000); await shot('30_editor_solver');
  await ev(() => { const b = [...document.querySelectorAll('.pz-ed button')].find((x) => /Sample rooms/i.test(x.textContent)); b?.click(); }); await sleep(700); await shot('31_editor_samples');
}
log('errors: ' + A.errors.length); for (const e of A.errors.slice(0, 12)) log('  ' + e);
await A.close();
