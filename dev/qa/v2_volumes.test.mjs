// Stream V2-07 (Volumes, behaviour and camera UI). Headless tests for src/editor/tools/volumeTool.js,
// src/editor/panels/behaviorPanel.js and src/editor/panels/cameraPanel.js (their pure halves), checked against the real game:
//   node dev/qa/v2_volumes.test.mjs [--json] [filter]
// 1. drawing maths: drag -> footprint -> part (flow direction, scale limits, round shapes), containment
// 2. Fence in: analytic islands / disc / ramp / open ground / no ground, then the fitted camps in a live World keep their enemies
// 3. Behaviour presets: every card gives a valid spec whose preview cycle equals the game's cycle; Sync-to sets the cycle
// 4. Make a parade: the formation follows the enemy's route; spawned in a World it builds `count` marchers on that route
// 5. Camera panel: the shot preview (shotPose / levelShot) lands where the game camera settles, per mode
// 6. undo: Batch / SetExtKey round-trip on a LevelStore; $ai / ext.camera survive validate + share-code minify
import * as THREE from 'three';
import { engine, makeWorld, silence, stubInput, setInput, log, flag, FILTER } from './lib.mjs';

const E = await engine();
const q0 = silence();
const V = await import('../../src/editor/tools/volumeTool.js');
const B = await import('../../src/editor/panels/behaviorPanel.js');
const C = await import('../../src/editor/panels/cameraPanel.js');
const { LevelStore, minifyLevel, unminifyLevel } = await import('../../src/core/LevelStore.js');
const { AddParts, PatchParts } = await import('../../src/editor/History.js');
const { normalizeAI, findTerritory } = await import('../../src/systems/behaviors.js');
const { ZOOM_PRESETS } = await import('../../src/play/camera/options.js');
q0.restore();

const results = []; let pass = 0, fail = 0;
const check = (name, ok, info = '') => { results.push({ name, ok: !!ok, info }); if (ok) pass++; else fail++; if (!flag('json')) log(`  ${ok ? 'PASS' : 'FAIL'} ${name}${info ? '  (' + info + ')' : ''}`); };
const section = (t) => { if (!flag('json')) log(t); };
const want = (s) => !FILTER || s.toLowerCase().includes(FILTER.toLowerCase());
const DEG = Math.PI / 180;
const P = (id, type, pos, props = {}, extra = {}) => ({ id, type, pos, rot: 0, yaw: 0, scale: [1, 1, 1], props, ...extra });
const kind = (id) => V.VOLUME_KINDS.find((k) => k.id === id);
const run = (w, secs, fps = 60, each) => { const q = silence(); try { const n = Math.round(secs * fps); for (let i = 0; i < n; i++) { each?.(i); w.update(1 / fps); } } finally { q.restore(); } };
async function world(parts, o = {}) {
  const q = silence();
  try {
    const w = await makeWorld({ version: 1, name: 'v2 volumes', settings: { killY: -30 }, ext: o.ext, parts }, { scene: false });
    const inp = stubInput(); setInput(w, inp); w.ctx.player.iframes = 1e9; return { w, inp, p: w.ctx.player, cam: w.camera };
  } finally { q.restore(); }
}
const ents = (w) => w.entities || w.ctx.entities || [];
const byPart = (w, id) => ents(w).find((e) => e.part?.id === id);
// analytic probe over axis-aligned blocks (bottom-centre origin): highest top at or below `top`
const blockProbe = (blocks) => (x, z, top) => { let best = null; for (const b of blocks) { const s = b.scale, t = b.pos[1] + s[1]; if (Math.abs(x - b.pos[0]) <= s[0] / 2 && Math.abs(z - b.pos[2]) <= s[2] / 2 && t <= top + 1e-6 && (best === null || t > best)) best = t; } return best; };

// ------------------------------------------------------------------ 1. drawing maths
if (want('draw')) {
  section('drawing: drag -> footprint -> part');
  const f = V.footprintFromDrag({ x: 1, z: 2 }, { x: 7, z: 5 });
  check('draw: box footprint centre and size', f.cx === 4 && f.cz === 3.5 && f.w === 6 && f.d === 3 && f.yawDeg === 0, JSON.stringify(f));
  const t = V.footprintFromDrag({ x: 3, z: 3 }, { x: 3.2, z: 3.1 }, { min: 1 });
  check('draw: a tiny drag keeps the 1 m minimum', t.w === 1 && t.d === 1, JSON.stringify(t));
  const s = V.footprintFromDrag({ x: 0.2, z: 0.4 }, { x: 5.8, z: 3.3 }, { snap: 1 });
  check('draw: grid snap rounds the corners', s.w === 6 && s.d === 3, JSON.stringify(s));
  const flows = [[{ x: 0, z: 0 }, { x: 10, z: 2 }, 90], [{ x: 10, z: 0 }, { x: 0, z: 2 }, -90], [{ x: 0, z: 0 }, { x: 2, z: 10 }, 0], [{ x: 0, z: 10 }, { x: 2, z: 0 }, 180]];
  let okFlow = true; const fl = [];
  for (const [a, b, yaw] of flows) {
    const r = V.footprintFromDrag(a, b, { flows: true }); fl.push(r.yawDeg);
    // local +Z (the flow) must point from a toward b; depth runs along it
    const dir = [Math.sin(r.yawDeg * DEG), Math.cos(r.yawDeg * DEG)], go = [b.x - a.x, b.z - a.z];
    if (r.yawDeg !== yaw || dir[0] * go[0] + dir[1] * go[1] <= 0 || r.d < r.w) okFlow = false;
  }
  check('draw: currents / wind flow along the drag, toward where it ended', okFlow, fl.join(','));
  const terr = E.registry.getDef('territory');
  const part = V.volumeSpecToPart(kind('territory'), { cx: 2, y: 1, cz: -3, w: 12, h: 3, d: 6, yawDeg: 30, round: true, name: 'Camp 1' }, terr, V.isEnemyDef ? {} : {});
  check('draw: territory part size = drag / def size, round = cyl, name set', part.type === 'territory' && part.scale[0] === 1.5 && part.scale[2] === 0.75 && part.props.shape === 'cyl' && part.props.name === 'Camp 1', JSON.stringify(part.scale) + ' ' + part.props.shape);
  check('draw: 30° turn splits into rot / yaw the store keeps', part.rot === 0 && part.yaw === 30, `rot ${part.rot} yaw ${part.yaw}`);
  const big = V.volumeSpecToPart(kind('trigger'), { cx: 0, y: 0, cz: 0, w: 4000, h: 3, d: 4, yawDeg: 0 }, E.registry.getDef('trigger_zone'));
  check('draw: absurd drags are clamped to the part\'s scale limits', big.scale[0] < 1000 && big.scale[0] > 1, String(big.scale[0]));
  for (const k of V.VOLUME_KINDS) {
    const def = E.registry.getDef(k.type);
    check(`draw: ${k.id} kind matches its part (${k.type})`, !!def && JSON.stringify(def.size) === JSON.stringify(k.size) && (!k.shapeProp || (def.props?.[k.shapeProp]?.options || []).map((o) => (o && typeof o === 'object' ? o.value : o)).includes(k.round)), def ? JSON.stringify(def.size) : 'missing');
  }
  const rp = { ...part, pos: [0, 0, 0], yaw: 0, props: { ...part.props, shape: 'cyl' } };
  check('draw: containment honours the round shape', V.volumeContains(rp, terr, { x: 5.5, y: 1, z: 0 }) && !V.volumeContains(rp, terr, { x: 5.5, y: 1, z: 2.5 }) && V.volumeContains({ ...rp, props: { shape: 'box' } }, terr, { x: 5.5, y: 1, z: 2.5 }));
  const n = V.uniqueName(['Camp 1', 'camp 2', 'Camp 4'], 'Camp');
  check('draw: new names never clash (case-insensitive)', n === 'Camp 3', n);
}

// ------------------------------------------------------------------ 2. Fence in
if (want('fence')) {
  section('Fence in: fit camps to the ground the enemies stand on');
  const blocks = [P('a', 'block', [0, -1, 0], {}, { scale: [10, 1, 6] }), P('b', 'block', [30, 1, 0], {}, { scale: [8, 1, 8] })];
  const probe = blockProbe(blocks);
  const regs = V.fitTerritories(probe, [{ x: 1, y: 0, z: 0, ref: 'e1' }, { x: -3, y: 0, z: 2, ref: 'e2' }, { x: 30, y: 2, z: 1, ref: 'e3' }]);
  check('fence: two islands -> two camps, enemies grouped by island', regs.length === 2 && regs[0].seeds.length === 2 && regs[1].seeds.length === 1, regs.map((r) => r.seeds.join('+')).join(' | '));
  const [r0, r1] = regs;
  check('fence: camp 1 hugs the 10 x 6 island (+ margin), grid-aligned box', r0.shape === 'box' && r0.yawDeg === 0 && Math.abs(r0.w - 11.5) < 0.6 && Math.abs(r0.d - 7.5) < 0.6 && Math.abs(r0.cx) < 0.3 && Math.abs(r0.cz) < 0.3, `${r0.w}x${r0.d} @${r0.cx},${r0.cz} ${r0.shape}`);
  check('fence: camp 2 sits on the raised island top (y = 2)', r1.y === 2 && Math.abs(r1.cx - 30) < 0.3 && !r1.open, `y ${r1.y} cx ${r1.cx}`);
  // a disc of ground -> a round camp
  const disc = (x, z, top) => (Math.hypot(x - 5, z + 4) <= 4 && top >= 0 ? 0 : null);
  const [rd] = V.fitTerritories(disc, [{ x: 5, y: 0, z: -4 }]);
  check('fence: a round platform gets a round camp', rd.shape === 'cyl' && Math.abs(rd.w - rd.d) < 0.6 && rd.w > 8 && rd.w < 11 && Math.abs(rd.cx - 5) < 0.3 && Math.abs(rd.cz + 4) < 0.3, `${rd.shape} ${rd.w}x${rd.d} @${rd.cx},${rd.cz}`);
  // a diagonal plank -> a turned box that saves real space
  const plank = (x, z, top) => { const u = (x + z) / Math.SQRT2, v = (x - z) / Math.SQRT2; return Math.abs(u) <= 9 && Math.abs(v) <= 1.5 && top >= 0 ? 0 : null; };
  const [rp] = V.fitTerritories(plank, [{ x: 0, y: 0, z: 0 }]);
  const area = rp.w * rp.d;
  check('fence: a diagonal plank gets a turned box (45°), not a huge square', Math.abs(Math.abs(rp.yawDeg) - 45) <= 5 && area < 90, `yaw ${rp.yawDeg} ${rp.w}x${rp.d}`);
  // a gentle ramp is one walkable surface; a cliff is not
  const ramp = (x, z, top) => { if (Math.abs(x) > 3 || z < -2 || z > 14) return null; const y = z <= 6 ? 0 : z <= 10 ? (z - 6) * 0.5 : 2; return y <= top + 1e-6 ? y : null; };
  const [rr] = V.fitTerritories(ramp, [{ x: 0, y: 0, z: 0 }]);
  check('fence: a walkable ramp joins its landing (camp covers both, tall enough)', rr.d > 15 && rr.h >= 3 + 2 - 0.01, `${rr.w}x${rr.d} h ${rr.h}`);
  const cliff = (x, z, top) => { if (Math.abs(x) > 3 || Math.abs(z) > 8) return null; const y = z > 0 ? 3 : 0; return y <= top + 1e-6 ? y : null; };
  const [rc] = V.fitTerritories(cliff, [{ x: 0, y: 0, z: -4 }]);
  check('fence: a cliff edge stops the camp (lower ledge only)', rc.d < 10 && rc.cz < -3, `${rc.w}x${rc.d} @z ${rc.cz}`);
  const [ro] = V.fitTerritories(() => 0, [{ x: 4, y: 0, z: 4 }, { x: 8, y: 0, z: 4 }].map((s, i) => ({ ...s, ref: i })));
  check('fence: open ground -> a round camp around the enemies (not the whole map)', ro.open && ro.shape === 'cyl' && ro.w >= 12 && ro.w <= 48 && Math.abs(ro.cx - 6) < 0.1, `${ro.w} open ${ro.open}`);
  const [rn] = V.fitTerritories(() => null, [{ x: 0, y: 5, z: 0 }]);
  check('fence: no ground (a flyer) -> still a sensible round camp', rn.noGround && rn.shape === 'cyl' && rn.w >= 12, `${rn.w}`);
  const t0 = performance.now(); V.fitTerritories(() => 0, [{ x: 0, y: 0, z: 0 }]); const ms = performance.now() - t0;
  check('fence: worst case (endless floor) stays snappy', ms < 150, ms.toFixed(1) + ' ms');

  // live: camps built from those fits keep native chasers on their island
  const terrDef = E.registry.getDef('territory');
  const camps = regs.map((r, i) => ({ id: 'T' + i, ...V.volumeSpecToPart(kind('territory'), { cx: r.cx, y: r.y, cz: r.cz, w: r.w, h: r.h, d: r.d, yawDeg: r.yawDeg, round: r.shape === 'cyl', name: 'Camp ' + (i + 1) }, terrDef, { onExit: 'turn', aggro: 'inside', autoAssign: true }) }));
  const ground = [P('g', 'block', [0, -6, 0], {}, { scale: [120, 1, 120] }), ...blocks, P('s', 'start', [-12, 0, 0], {})];
  const foes = [P('e1', 'enemy_chaser', [1, 0, 0], { $ai: { zone: 'Camp 1' } }), P('e2', 'enemy_walker', [-3, 0, 2], { $ai: { mode: 'pace', range: 3, zone: 'Camp 1', aggro: 'inZone' } }), P('e3', 'enemy_chaser', [30, 2, 1], { $ai: { zone: 'Camp 2' } })];
  const { w, p } = await world([...ground, ...camps, ...foes]);
  check('fence: the game finds both camps by name', !!findTerritory(w.ctx, 'Camp 1') && !!findTerritory(w.ctx, 'Camp 2'));
  // hero stands just off island A, then walks around it: chasers must not follow onto the low floor
  let maxOut = 0;
  run(w, 12, 60, (i) => {
    const a = i / 60 * 0.6; p.pos.set(Math.cos(a) * 9, -5, Math.sin(a) * 7); p.vel?.set?.(0, 0, 0);
    for (const [id, ci] of [['e1', 0], ['e3', 1]]) { const e = byPart(w, id); if (!e || e.dead) continue; const r = regs[ci]; maxOut = Math.max(maxOut, Math.abs(e.pos.x - r.cx) - r.w / 2, Math.abs(e.pos.z - r.cz) - r.d / 2); }
  });
  const ys = ['e1', 'e2', 'e3'].map((id) => byPart(w, id)?.pos.y ?? NaN);
  check('fence: fenced enemies stay inside their camps for 12 s while the hero circles', maxOut <= 0.6, 'worst ' + maxOut.toFixed(2) + ' m past the edge');
  check('fence: nobody fell off their island', ys[0] > -1 && ys[1] > -1 && ys[2] > 1, ys.map((v) => v.toFixed(2)).join(','));
}

// ------------------------------------------------------------------ 3. Behaviour presets
if (want('behav')) {
  section('Behaviour panel: preset cards, preview = game, Sync to');
  const foe = P('f', 'enemy_walker', [2, 0, -3], {}, { yaw: 30 });
  for (const card of B.AI_CARDS) {
    const ai = B.presetAI(card.mode, foe);
    if (card.mode === 'native') { check('behav: "Itself" clears the pattern (zero-cost enemy)', ai === undefined); continue; }
    const s = normalizeAI(ai);
    const prev = B.previewBehavior(foe, ai);
    check(`behav: ${card.label} preset is a valid ${card.mode} spec, cycle ${prev.cycle.toFixed(2)} s`, s.mode === card.mode && prev.cycle > 0.5 && prev.cycle < 30, `aggro ${s.aggro}`);
  }
  const keepFoe = { ...foe, props: { $ai: { mode: 'pace', zone: 'Camp 1', phase: 0.25, leash: 6 } } };
  const sw = B.presetAI('circle', keepFoe);
  check('behav: switching card keeps territory, start offset and leash', sw.zone === 'Camp 1' && sw.phase === 0.25 && sw.leash === 6 && sw.mode === 'circle');
  check('behav: "Itself" with a territory keeps the territory', B.presetAI('native', keepFoe)?.zone === 'Camp 1');
  check('behav: tidyAI drops a native spec that does nothing', B.tidyAI({ mode: 'native' }) === undefined && B.tidyAI({ mode: 'native', zone: 'A' })?.zone === 'A');
  // preview vs game: same pattern simulated in a World lands where evalPose says
  const floor = [P('g', 'block', [0, -1, 0], {}, { scale: [80, 1, 80] }), P('s', 'start', [0, 0, -30], {})];
  for (const mode of ['pace', 'path', 'loop', 'circle', 'hop']) {
    const ai = B.presetAI(mode, foe); const part = { ...foe, id: 'f', props: { $ai: ai } };
    const prev = B.previewBehavior(part, ai);
    const { w } = await world([...floor, part]);
    const e = byPart(w, 'f'); const errs = []; let tSim = 0;
    const T = prev.cycle * 1.5, fps = 60;
    const q = silence();
    try {
      for (let i = 0; i < Math.round(T * fps); i++) {
        w.update(1 / fps); tSim += 1 / fps;
        if (i % 15 === 14 && e?.behavior?.clock) {
          const pose = prev.b.evalPose(e.behavior.clock.now()); errs.push(Math.hypot(pose.x - e.pos.x, pose.z - e.pos.z));
        }
      }
    } finally { q.restore(); }
    const worst = errs.length ? Math.max(...errs) : NaN;
    check(`behav: ${mode} preview walks where the game walks (≤ 5 cm)`, errs.length > 4 && worst <= 0.05, errs.length ? worst.toFixed(3) + ' m over ' + errs.length + ' samples' : 'no ai clock on entity');
  }
  for (const [mode, T] of [['pace', 10], ['circle', 4.5], ['loop', 12], ['hop', 9], ['sentry', 5]]) {
    const part = { ...foe, props: { $ai: B.presetAI(mode, foe) } };
    const ai = B.syncAIToCycle(part, T); const c = B.previewBehavior(part, ai).cycle;
    check(`behav: Sync to ${T} s makes the ${mode} cycle last ${T} s`, Math.abs(c - T) < 0.05, c.toFixed(3) + ' s');
  }
  const mover = P('m', 'moving_platform', [0, 0, 0], { $motion: { kind: 'pingpong', to: [6, 0, 0], speed: 2, pause: 0.5 } });
  const mc = B.moverCycle(mover);
  check('behav: a moving part reports its lap time (for "In step with")', mc > 0, mc.toFixed(2) + ' s');
}

// ------------------------------------------------------------------ 4. Make a parade
if (want('parade')) {
  section('Make a parade: formation from an enemy\'s route');
  const formDef = E.registry.getDef('formation');
  const cases = [
    ['pace', { mode: 'pace', range: 4, speed: 2 }, 'line'],
    ['circle', { mode: 'circle', radius: 3, period: 6, dir: 1 }, 'circle'],
    ['loop (default square)', { mode: 'loop', speed: 2 }, 'loop'],
    ['patrol (drawn)', { mode: 'path', pts: [[0, 0, 0], [6, 0, 0], [6, 0, 6]], speed: 2 }, 'track'],
    ['loop (drawn)', { mode: 'loop', pts: [[0, 0, 0], [5, 0, 0], [5, 0, 5], [0, 0, 5]], speed: 2 }, 'track'],
    ['sentry', { mode: 'sentry' }, 'loop'],
  ];
  for (const [label, ai, shape] of cases) {
    const part = P('e', 'enemy_walker', [4, 0, 2], { $ai: ai });
    const r = V.paradeFromEnemy(part, { count: 5, formationDef: formDef, trackName: 'Parade route 1' });
    const f = r.formation;
    const okTrack = shape !== 'track' || (r.track?.type === 'path_track' && r.track.props.name === f.props.track && r.track.props.$path.pts.length === ai.pts.length);
    check(`parade: ${label} -> ${shape} formation of 5 ${f.props.enemy}`, f.type === 'formation' && f.props.shape === shape && f.props.count === 5 && f.props.enemy === 'enemy_walker' && okTrack, `${f.props.shape} ${r.note}`);
    // live: the formation builds its marchers, and they move
    const floor = [P('g', 'block', [0, -1, 0], {}, { scale: [80, 1, 80] }), P('s', 'start', [0, 0, -30], {})];
    const parts = [...floor, { id: 'F', ...f }]; if (r.track) parts.push({ id: 'T', ...r.track });
    const { w } = await world(parts);
    run(w, 0.2);
    const kids = ents(w).filter((e) => e.part?.type === 'enemy_walker' || e.def?.id === 'enemy_walker' || e.type === 'enemy_walker');
    const p0 = kids.map((e) => e.pos.clone()); run(w, 2);
    const moved = kids.filter((e, i) => e.pos.distanceTo(p0[i]) > 0.3).length;
    check(`parade: ${label}: live formation spawns 5 marchers that move`, kids.length === 5 && moved >= 4, `${kids.length} spawned, ${moved} moved`);
    if (label === 'circle') {
      const c = new THREE.Vector3(f.pos[0], 0, f.pos[2]); const d = kids.map((e) => Math.hypot(e.pos.x - c.x, e.pos.z - c.z));
      const start = Math.hypot(4 - c.x, 2 - c.z);
      check('parade: circle marchers ride the enemy\'s own circle (radius 3, through where it stood)', d.every((v) => Math.abs(v - 3) < 0.6) && Math.abs(start - 3) < 0.05, d.map((v) => v.toFixed(2)).join(','));
    }
    if (label === 'pace') {
      const yaw = 0; void yaw; const xs = kids.map((e) => e.pos.x);
      check('parade: pace marchers stay on the enemy\'s pacing line', xs.every((x) => Math.abs(x - 4) < 0.6), xs.map((v) => v.toFixed(2)).join(','));
    }
  }
}

// ------------------------------------------------------------------ 5. Camera panel: preview = game
if (want('camera')) {
  section('Camera panel: shot preview lands where the game camera settles');
  const floor = (extra) => [P('g', 'block', [0, -1, 0], {}, { scale: [200, 1, 200] }), P('s', 'start', [0, 0, 0], {}), ...extra];
  const modes = [
    ['zoom', { mode: 'zoom', dist: 15, pitch: 26, fov: 64, blend: 0.3, allowManual: 'none' }],
    ['tilt', { mode: 'tilt', pitch: 45, blend: 0.3, allowManual: 'none' }],
    ['hintYaw', { mode: 'hintYaw', yaw: 60, strength: 1, blend: 0.3, allowManual: 'none' }],
    ['side2d', { mode: 'side2d', yaw: 0, blend: 0.3 }],
    ['topdown', { mode: 'topdown', yaw: 0, blend: 0.3 }],
    ['fixed', { mode: 'fixed', camX: 6, camY: 7, camZ: -8, blend: 0.3 }],
    ['lookAt', { mode: 'lookAt', target: 'Bell', blend: 0.3, allowManual: 'none' }],
    ['rail', { mode: 'rail', track: 'Cam rail', lead: 1.5, blend: 0.3 }],
    ['tower', { mode: 'tower', blend: 0.3, allowManual: 'none' }],
  ];
  const hero = { x: 2, y: 0, z: 24 };
  for (const [mode, props] of modes) {
    const vol = P('v', 'cam_volume', [0, 0, 24], { name: 'Shot 1', ...props }, { scale: [3, 2, 3], yaw: 0 });
    const extra = [vol];
    if (mode === 'lookAt') extra.push(P('bell', 'block', [14, 0, 30], { name: 'Bell' }));
    if (mode === 'rail') extra.push(P('rail', 'path_track', [-8, 4, 14], { name: 'Cam rail', shape: 'custom', closed: false, curve: 'line', riders: 0, rider: '', show: 'dots', $path: { pts: [[0, 0, 0], [0, 0, 20]], closed: false } }));
    const { w, p, cam } = await world(floor(extra));
    const tp = () => { p.teleport ? p.teleport(new THREE.Vector3(hero.x, hero.y, hero.z), 0) : p.pos.set(hero.x, hero.y, hero.z); p.vel?.set?.(0, 0, 0); };
    run(w, 0.5); tp(); run(w, 0.2); tp(); cam.rig.manualT = 99; run(w, 4, 60, () => { p.pos.set(hero.x, p.pos.y, hero.z); p.vel?.set?.(0, 0, 0); });
    const z = ZOOM_PRESETS[cam.rig.settings?.zoom ?? 1] || ZOOM_PRESETS[1];
    const o = { presetDist: z.dist, presetPitch: z.pitch * DEG, fov: cam.rig.settings?.fov || 60 };
    if (mode === 'lookAt') o.target = [14, 1, 30];
    if (mode === 'rail') { const { trackPathOf } = await import('../../src/motion/tracks.js'); o.track = trackPathOf(extra[1]); }
    const shot = C.shotPose(vol, { x: p.pos.x, y: p.pos.y, z: p.pos.z }, o);
    const camPos = cam.camera.position; const err = Math.hypot(camPos.x - shot.pos[0], camPos.y - shot.pos[1], camPos.z - shot.pos[2]);
    const dirG = new THREE.Vector3(); cam.camera.getWorldDirection(dirG);
    const dirP = new THREE.Vector3(shot.look[0] - shot.pos[0], shot.look[1] - shot.pos[1], shot.look[2] - shot.pos[2]).normalize();
    const ang = Math.acos(Math.min(1, dirG.dot(dirP))) / DEG;
    const lim = mode === 'lookAt' || mode === 'tower' ? 2.5 : 1.5;
    check(`camera: ${mode} preview within ${lim} m / 12° of the game camera`, err <= lim && ang <= 12, `${err.toFixed(2)} m, ${ang.toFixed(1)}°`);
  }
  // level defaults: ext.camera style + start view
  for (const [label, ext] of [['far preset', { preset: 'far' }], ['side-on level', { style: 'side2d', styleYaw: 0 }], ['top-down level', { style: 'topdown', styleYaw: 0 }]]) {
    const { w, p, cam } = await world(floor([]), { ext: { v: 3, camera: ext } });
    run(w, 4);
    const shot = C.levelShot(ext, { x: p.pos.x, y: p.pos.y, z: p.pos.z }, 0);
    const c = cam.camera.position; const err = Math.hypot(c.x - shot.pos[0], c.y - shot.pos[1], c.z - shot.pos[2]);
    check(`camera: level default (${label}) preview within 1.5 m of the game start view`, err <= 1.5, err.toFixed(2) + ' m');
  }
  // local <-> world marker maths
  const vp = P('v', 'cam_volume', [3, 1, -2], {}, { rot: 1, yaw: 15 });
  const wpt = C.volLocalToWorld(vp, 2, 3, -4), back = C.worldToVolLocal(vp, ...wpt);
  check('camera: fixed-spot marker local <-> world round trip', Math.hypot(back[0] - 2, back[1] - 3, back[2] + 4) < 1e-9);
}

// ------------------------------------------------------------------ 6. undo + format
if (want('undo')) {
  section('undo + format');
  const store = new LevelStore(); store.load({ version: 1, name: 'u', settings: {}, parts: [P('e1', 'enemy_walker', [0, 0, 0], {})] });
  const before = JSON.stringify(store.toJSON ? store.toJSON() : store.level);
  const cmd = new V.Batch([new AddParts([P('t1', 'territory', [0, 0, 0], { name: 'Camp 1' })]), new PatchParts([{ id: 'e1', patch: { pos: [0, 0, 0], rot: 0, yaw: 0, scale: [1, 1, 1], props: {} } }], [{ id: 'e1', patch: { pos: [0, 0, 0], rot: 0, yaw: 0, scale: [1, 1, 1], props: { $ai: { zone: 'Camp 1' } } } }])], 'Fence in');
  let okDo = true;
  try { cmd.do(store); } catch (e) { okDo = false; }
  const mid = store.level.parts;
  check('undo: Fence in is one step that adds the camp and assigns the enemy', okDo && mid.length === 2 && mid.find((q) => q.id === 'e1')?.props?.$ai?.zone === 'Camp 1');
  cmd.undo(store);
  check('undo: one undo restores the level exactly', JSON.stringify(store.toJSON ? store.toJSON() : store.level) === before);
  const ex = new V.SetExtKey('camera', undefined, { preset: 'far', style: 'free' }, 'Camera defaults');
  ex.do(store); const got = store.getExt().camera?.preset; ex.undo(store);
  check('undo: level camera defaults are undoable', got === 'far' && !Object.keys(store.getExt().camera || {}).length);
  const lvl = { version: 1, name: 'fmt', settings: {}, ext: { v: 3, camera: { preset: 'close', startYaw: 45, pitchMax: 60 } }, parts: [P('e', 'enemy_walker', [1, 0, 1], { $ai: { mode: 'circle', radius: 3, period: 6, zone: 'Camp 1', phase: 0.5 } }), P('t', 'territory', [0, 0, 0], { name: 'Camp 1', shape: 'cyl' }, { yaw: 25 })] };
  const v = LevelStore.validate(lvl).level; const m = unminifyLevel(JSON.parse(JSON.stringify(minifyLevel(v))));
  check('format: $ai and ext.camera survive validate + share-code minify', m.parts[0].props.$ai?.phase === 0.5 && m.parts[1].yaw === 25 && (m.ext?.camera?.startYaw === 45), JSON.stringify(m.ext?.camera));
}

if (flag('json')) process.stdout.write(JSON.stringify({ pass, fail, results }, null, 1) + '\n');
else log(`\nv2_volumes: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
