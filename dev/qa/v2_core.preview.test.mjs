// V2-01 (Editor core). Preview clock == play (node, no browser).
// Builds the same level twice: once in the editor scene (src/editor/EditorScene.js Preview clock) and once as a real World
// (motion/Mover.js movers, systems/behaviors.js clockwork enemies), steps the World to time t and checks that every animated
// part sits at the same place in both. Also checks that the preview never moves the part holders (gizmos / frames stay put),
// that stopPreview() puts every model back exactly, and that hidden / locked state survives a rebuild.
// Usage: node dev/qa/v2_core.preview.test.mjs [--json]
import { engine, makeWorld, silence, finish, log, r2 } from './lib.mjs';

const E = await engine();
const THREE = E.THREE;
const { EditorScene } = await import('../../src/editor/EditorScene.js');
const res = { name: 'v2_core.preview', status: 'PASS', summary: '', metrics: {}, offenders: [], notes: [] };
let checks = 0, fails = 0;
const ok = (c, msg) => { checks++; if (!c) { fails++; res.offenders.push(msg); } };

const P = (id, type, pos, props = {}, extra = {}) => ({ id, type, pos, rot: 0, yaw: 0, scale: [1, 1, 1], props, ...extra });
const level = {
  version: 1, name: 'Preview equivalence', settings: { sky: 'day', killY: -30, timeLimit: 0 },
  parts: [
    P('p1', 'grass_block', [0, 0, 0], {}, { scale: [20, 1, 20] }),
    P('p2', 'start', [0, 1, -8]),
    P('m1', 'block', [4, 3, 0], { $motion: { kind: 'line', pts: [[0, 0, 0], [0, 0, 6]], speed: 3 } }),
    P('m2', 'block', [-4, 3, 0], { $motion: { kind: 'orbit', radius: 2, period: 5 } }),
    P('m3', 'coin', [0, 2, 4], { $motion: { kind: 'bob', amp: 0.6, period: 2, phase: 0.25 } }),
    P('m4', 'block', [8, 2, 6], { $motion: { kind: 'path', pts: [[0, 0, 0], [3, 0, 0], [3, 1, 3], [0, 0, 3]], closed: true, speed: 2, orient: 'follow' } }),
    P('m5', 'block', [-8, 2, -6], { $motion: { kind: 'swing', amp: 30, period: 3, radius: 2, axis: 'x' } }),
    P('m6', 'block', [-8, 4, 6], { $motion: { kind: 'spin', period: 4 } }),
    P('m7', 'block', [2, 5, -4], { $motion: { kind: 'wave', amp: 1, length: 6, wavelength: 3, speed: 2 } }),
    P('t1', 'path_track', [0, 1, 10], { name: 'Loop A', shape: 'circle', length: 8, width: 8 }),
    P('r1', 'coin', [0, 1.5, 10], { $motion: { track: 'Loop A' } }),
    P('r2', 'coin', [4, 1.5, 14], { $motion: { track: 'Loop A' } }),
    P('r3', 'coin', [-4, 1.5, 14], { $motion: { track: 'Loop A' } }),
    P('e1', 'enemy_walker', [6, 1, -6], { $ai: { mode: 'pace', range: 3, speed: 2 } }),
    P('e2', 'enemy_walker', [-6, 1, -2], { $ai: { mode: 'circle', radius: 2, period: 4 } }),
    P('mp', 'moving_platform', [0, 2, -4], { offset: [6, 0, 0], speed: 2 }),
  ],
};

// ---- editor scene
const s = silence();
let sc, world;
try {
  sc = new EditorScene(new THREE.Scene(), E.registry, E.kit);
  sc.reset(level.parts);
  world = await makeWorld(level, { noBatch: true });
} finally { s.restore(); }

const worldPos = (obj) => { obj.updateWorldMatrix(true, false); return new THREE.Vector3().setFromMatrixPosition(obj.matrixWorld); };
const restOf = new Map(); for (const [id, e] of sc.entries) restOf.set(id, { holder: e.holder.matrix.clone(), model: worldPos(e.model) });

// world entity per part id
const ent = new Map(); for (const e of world.entities || world.ctx.entities || []) if (e?.part?.id) ent.set(e.part.id, e);
const animated = ['m1', 'm2', 'm3', 'm4', 'm5', 'm7', 'r1', 'r2', 'r3', 'e1', 'e2'];
const times = [0.7, 1.9, 3.3, 5.05];
const errs = [];
let tPrev = 0;
const sil = silence();
try {
  for (const t of times) {
    // step the world with fixed substeps up to t
    const step = 1 / 100; while (world.ctx.time < t - 1e-6) world.update(Math.min(step, t - world.ctx.time));
    sc.setPreviewTime(world.ctx.time, { settings: level.settings });
    for (const id of animated) {
      const e = sc.entries.get(id), w = ent.get(id); if (!e || !w) { errs.push(`${id}: missing (${!!e} ${!!w})`); continue; }
      const pe = worldPos(e.model), pw = new THREE.Vector3(w.pos.x, w.pos.y, w.pos.z);
      // the editor model origin is the part origin; world entity pos is the part origin too
      const d = Math.hypot(pe.x - pw.x, pe.z - pw.z), dy = Math.abs(pe.y - pw.y);
      // walkers in play snap to the ground; the preview keeps the drawn height (compare xz for actors, xyz for the rest)
      const actor = id.startsWith('e');
      errs.push({ id, t: r2(world.ctx.time, 2), d: r2(d, 3), dy: r2(dy, 3), actor });
    }
    tPrev = t;
  }
} finally { sil.restore(); }
let worst = 0;
for (const x of errs) {
  if (typeof x === 'string') { ok(false, x); continue; }
  const bad = x.d > 0.05 || (!x.actor && x.dy > 0.05);
  worst = Math.max(worst, x.d, x.actor ? 0 : x.dy);
  ok(!bad, `${x.id} at t=${x.t}: preview vs play off by ${x.d} m (xz) / ${x.dy} m (y)`);
}
res.metrics.worstOffsetM = r2(worst, 3);
res.metrics.samples = errs.length;

// holders never move during preview; models moved
for (const [id, e] of sc.entries) ok(e.holder.matrix.equals(restOf.get(id).holder), `${id}: holder moved during preview`);
const m1At = (t) => { sc.setPreviewTime(t, { settings: level.settings }); return worldPos(sc.entries.get('m1').model).distanceTo(restOf.get('m1').model); };
ok(Math.max(m1At(0.5), m1At(1), m1At(1.5)) > 0.2, 'm1 did not move in preview');
ok(sc.previewCount() >= animated.length, `previewCount ${sc.previewCount()} < ${animated.length}`);
ok(sc.previewLength() >= 10, 'preview length below 10 s');
// legacy moving platform previews through legacyMotion
ok(worldPos(sc.entries.get('mp').model).distanceTo(restOf.get('mp').model) > 0.05, 'legacy moving_platform does not preview');
// skip set holds parts at rest
sc.setPreviewTime(2.2, { skip: new Set(['m1']) });
ok(worldPos(sc.entries.get('m1').model).distanceTo(restOf.get('m1').model) < 1e-4, 'skipped (dragged) part not at rest');
// ext (posed by the Motion tool's own layer) is left at rest here
sc.setPreviewTime(1.2, { ext: new Set(['m1']) });
ok(worldPos(sc.entries.get('m1').model).distanceTo(restOf.get('m1').model) < 1e-4 && worldPos(sc.entries.get('m2').model).distanceTo(restOf.get('m2').model) > 0.05, 'ext parts must stay at rest, others move');
// stop restores exactly
sc.stopPreview();
let maxBack = 0; for (const [id, e] of sc.entries) maxBack = Math.max(maxBack, worldPos(e.model).distanceTo(restOf.get(id).model));
ok(maxBack < 1e-4, `stopPreview left a model ${maxBack} m off`);
// triggered movers wait unless asked
const lvl2 = { parts: [P('a', 'block', [0, 1, 0], { $motion: { kind: 'line', pts: [[0, 0, 0], [6, 0, 0]], startOn: 'touch', speed: 3 } })] };
const sc2 = new EditorScene(new THREE.Scene(), E.registry, E.kit); sc2.reset(lvl2.parts);
const r0 = worldPos(sc2.entries.get('a').model);
sc2.setPreviewTime(1.5, {}); ok(worldPos(sc2.entries.get('a').model).distanceTo(r0) < 1e-4, 'startOn:touch mover moved without "Triggers"');
ok(sc2.previewWaiting() === 1, 'waiting count');
sc2.setPreviewTime(1.5, { triggered: true }); ok(worldPos(sc2.entries.get('a').model).distanceTo(r0) > 1, 'startOn:touch mover did not run with "Triggers"');
// tide preview
const sc3 = new EditorScene(new THREE.Scene(), E.registry, E.kit); sc3.reset([P('w', 'block', [0, 0, 0])]);
sc3.setPreviewTime(0, { settings: { tide: { low: -2, high: 3, period: 20 } } }); const y0 = sc3.tidePlane?.position.y;
sc3.setPreviewTime(10, { settings: { tide: { low: -2, high: 3, period: 20 } } }); const y1 = sc3.tidePlane?.position.y;
ok(Math.abs(y0 + 2) < 1e-3 && Math.abs(y1 - 3) < 1e-3, `tide preview ${y0} -> ${y1} (want -2 -> 3)`);
// hidden / locked state survives a rebuild (change -> add)
sc.setPartStates(new Map([['m1', { hidden: true }], ['m2', { locked: true }]]));
sc.add({ ...level.parts.find((p) => p.id === 'm1'), scale: [2, 1, 1] }); sc.add({ ...level.parts.find((p) => p.id === 'm2'), scale: [2, 1, 1] });
ok(sc.isHidden('m1') && !sc.entries.get('m1').holder.visible, 'hidden state lost on rebuild');
ok(sc.isLocked('m2') && !sc.getPickables().includes(sc.entries.get('m2').model), 'locked part pickable after rebuild');
// motion overlay builds without error for selection + all
let ovErr = null; try { sc.setMotionOverlay([level.parts.find((p) => p.id === 'm4')], { all: true }); } catch (e) { ovErr = e; }
ok(!ovErr && sc.motionGroup?.children.length > 0, 'motion overlay failed: ' + (ovErr?.message || 'empty'));

res.summary = `${checks - fails}/${checks} checks; preview vs play worst offset ${res.metrics.worstOffsetM} m over ${res.metrics.samples} samples`;
if (fails) res.status = 'FAIL';
log(res.summary);
finish(res);
