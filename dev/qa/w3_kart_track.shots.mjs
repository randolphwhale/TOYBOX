// fx_kart: real-build screenshots (puppeteer, 1280x720) of the kart starter circuit and the toy crane.
//   node dev/qa/w3_kart_track.shots.mjs [--dist /tmp/fx_kart/dist] [--build] [--out /tmp/fx_kart/shots] [--json]
// 1. editor: "New kart track" (command palette) places the starter circuit; a top view shows it closes cleanly (no pieces folded
//    over each other), then a Straight dragged across it is outlined in red (overlap warning).
// 2. play: the starter circuit raised over the void, the hero in the kart; driven off a bend, the crane fetches it: frames of the
//    claw dropping, the lift, the carry and the set-down; the run asserts the kart never goes below the road it is carried over.
import fs from 'fs';
import path from 'path';
import { ROOT, installDomStub, openApp, ensureDist, sleep, finish, log, opt } from './lib.mjs';

installDomStub();
const K = await import(path.join(ROOT, 'src/parts/kit_kart_track.js'));
const OUT = opt('out', '/tmp/fx_kart/shots'); fs.mkdirSync(OUT, { recursive: true });
const dist = ensureDist();
const res = { name: 'w3_kart_track.shots', status: 'PASS', summary: '', metrics: {}, offenders: [], notes: [] };
const bad = (m) => { res.offenders.push(m); res.status = 'FAIL'; log('  FAIL ' + m); };
const app = await openApp(dist, { width: 1280, height: 720 });
const { pg } = app;
const shot = async (n, ms = 250) => { await sleep(ms); await pg.screenshot({ path: `${OUT}/${n}.png` }); log('  shot ' + n); };
try {
  // ---------------------------------------------------------------- 1. editor: starter circuit + overlap outline
  await pg.evaluate(() => { app.editor.ui.openCmdk?.(); });
  await sleep(400); await pg.keyboard.type('New kart track', { delay: 15 }); await sleep(300); await pg.keyboard.press('Enter');
  await sleep(2500);
  const ed = await pg.evaluate(() => { const ps = app.editor.store.parts.filter((p) => /^kt_|kart_racer|ladmobile/.test(p.type)); return { n: ps.length, types: ps.map((p) => p.type) }; });
  res.metrics.editorPieces = ed.n; if (ed.n < 10) bad(`starter circuit not placed from the palette (${ed.n} pieces)`);
  const top = await pg.evaluate(() => { const ps = app.editor.store.parts.filter((p) => /^kt_/.test(p.type)); const xs = ps.map((p) => p.pos[0]), zs = ps.map((p) => p.pos[2]); return [(Math.min(...xs) + Math.max(...xs)) / 2 + 30, ps[0].pos[1], (Math.min(...zs) + Math.max(...zs)) / 2 + 10]; });
  await pg.evaluate((c) => { const cam = app.editor.cam; if (cam?.goalTarget) { cam.goalTarget.set(c[0], c[1], c[2]); if (cam.target) cam.target.copy(cam.goalTarget); cam.goalDist = cam.dist = 120; cam.goalPitch = cam.pitch = 1.15; } app.editor.setSelection?.([]); }, top);
  await shot('01_editor_starter_top', 1200);
  // a straight dragged across the circuit by hand: the red overlap outline appears
  await pg.evaluate((c) => { app.editor.addParts([{ type: 'kt_straight_long', pos: [c[0], c[1], c[2] - 30], rot: 0, yaw: 0, scale: [1, 1, 1], props: { length: 60 } }], 'qa overlap'); }, top);
  await sleep(900);
  const red = await pg.evaluate(() => { const g = app.editor.scene3d?.overlay?.getObjectByName('kt-overlaps'); return g ? g.children.length : -1; });
  res.metrics.redOutline = red; if (!(red > 0)) bad('no red overlap outline after dragging a straight across the circuit');
  await shot('02_editor_overlap_red', 400);
  await pg.evaluate(() => { app.editor.history?.undo?.(); });
  await sleep(600);
  // ---------------------------------------------------------------- 2. play: drive off the starter circuit, the crane
  const parts = K.starterTrack([0, 14, 0], 0); const kp = parts.find((p) => ['kart_racer', 'ladmobile'].includes(p.type));
  const lvl = { version: 1, name: 'Starter + crane', settings: { sky: 'day', killY: -60, kits: { kart: true } }, parts: [...parts, { id: 'st', type: 'start', pos: [kp.pos[0] + 4, kp.pos[1] + 0.5, kp.pos[2]], rot: 0, yaw: 0, scale: [1, 1, 1], props: {} }] };
  await pg.evaluate((l) => app.enterPlay({ level: l }), lvl);
  await pg.waitForFunction(() => app.world?.entities?.some((e) => e.isKart), { timeout: 60000 }); await sleep(1500);
  await pg.evaluate(() => { const w = app.world; const k = w.entities.find((e) => e.isKart); w.player.mount(k); });
  await sleep(600);
  await shot('03_play_starter_chase', 600);
  // drive up the grid and into the first bend's outside: off the edge
  await pg.keyboard.down('w'); await sleep(1700); await pg.keyboard.down('a'); await sleep(900); await pg.keyboard.up('a');
  await pg.waitForFunction(() => app.world.entities.find((e) => e.isKart)?.kb?.mode === 'crane', { timeout: 15000 }).catch(() => null);
  await pg.keyboard.up('w');
  const started = await pg.evaluate(() => app.world.entities.find((e) => e.isKart)?.kb?.mode === 'crane');
  if (!started) bad('the crane never came after driving off the starter circuit');
  // watch from a fixed side camera while sampling the kart against the road below it
  await pg.evaluate(() => {
    const w = app.world, k = w.entities.find((e) => e.isKart), c = k.kb.crane; window.__cr = { below: 0, worst: 0, maxStep: 0, prev: null, n: 0 };
    const mid = c.from.clone().add(c.to).multiplyScalar(0.5); const d = Math.max(26, c.from.distanceTo(c.to) * 1.1);
    w.__camUpd = w.camera.update; w.camera.update = () => {}; app.camera.position.set(mid.x + d * 0.75, Math.max(c.from.y, c.to.y) + d * 0.45, mid.z + d * 0.75); app.camera.lookAt(mid.x, (c.from.y + c.to.y) / 2 + 3, mid.z); app.camera.updateMatrixWorld();
    const T = k.kb.track; const roadUnder = (p) => { let m = null; T._near([p.x, 0, p.z], 16, (si, i) => { const sg = T.segs[si], q = sg.P[i]; const dx = p.x - q[0], dz = p.z - q[2]; const al = dx * sg.T[i][0] + dz * sg.T[i][2], ac = dx * sg.L[i][0] + dz * sg.L[i][2]; if (Math.abs(al) < 0.6 && Math.abs(ac) < sg.W[i] / 2 - 0.3 && sg.U[i][1] > 0.7) { const y = q[1]; if (m == null || Math.abs(y - p.y) < Math.abs(m - p.y)) m = y; } }); return m; };
    const tick = () => { const kb = k.kb; const s = window.__cr; if (kb.mode !== 'crane') { s.done = true; s.final = { mode: kb.mode, y: k.pos.y }; return; } const cc = kb.crane; if (cc.t >= cc.tCarry) { if (s.prev) s.maxStep = Math.max(s.maxStep, k.pos.distanceTo(s.prev)); s.prev = k.pos.clone(); const ry = roadUnder(k.pos); if (ry != null && k.pos.y < ry - 0.05) { s.below++; s.worst = Math.max(s.worst, ry - k.pos.y); } s.n++; } requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
  });
  const at = async (name, frac) => { await pg.waitForFunction((f) => { const k = app.world.entities.find((e) => e.isKart); const c = k?.kb?.crane; return !c || c.t >= c.D * f; }, { timeout: 8000 }, frac).catch(() => null); await shot(name, 0); };
  await at('04_crane_claw_drops', 0.12); await at('05_crane_grab_lift', 0.4); await at('06_crane_carry', 0.62); await at('07_crane_lower', 0.85);
  await pg.waitForFunction(() => window.__cr?.done, { timeout: 8000 }).catch(() => null);
  await shot('08_crane_set_down', 300);
  const cr = await pg.evaluate(() => { const s = window.__cr; const w = app.world; if (w.__camUpd) w.camera.update = w.__camUpd; return { below: s.below, worst: s.worst, maxStep: s.maxStep, frames: s.n, final: s.final }; });
  res.metrics.crane = cr; log('  crane', JSON.stringify(cr));
  if (cr.below) bad(`the crane carried the kart ${cr.worst.toFixed(2)} m below the road (${cr.below} frames)`);
  if (cr.final?.mode !== 'track') bad(`the crane did not set the kart on the road (${JSON.stringify(cr.final)})`);
  await sleep(800); await shot('09_after_crane_chase', 300);
} catch (e) { bad('run threw ' + e.message); }
if (app.errors.length) { res.notes.push(...app.errors.slice(0, 8)); if (app.errors.some((e) => /kart|crane|track/i.test(e))) bad('page errors: ' + app.errors.slice(0, 3).join(' | ')); }
await app.close();
res.summary = `starter ${res.metrics.editorPieces} parts, red outline ${res.metrics.redOutline}, crane below ${res.metrics.crane?.below} frames, shots in ${OUT}`;
finish(res);
