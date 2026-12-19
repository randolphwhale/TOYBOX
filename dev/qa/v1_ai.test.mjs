// Stream V1-10 (Behaviours). Headless tests for src/systems/behaviors.js ($ai presets, aggro, territories, formation,
// rule verbs) and the clockwork obstacle-course enemies (src/parts/enemies_more.js CLOCKWORK_DEFS).
//   node dev/qa/v1_ai.test.mjs [--json] [filter]
// Determinism metric (mech_combat.md D.3): every clockwork enemy and every $ai pattern mode is simulated 20 s at 30 / 60 / 144 fps;
// positions at each whole second must agree to 1 mm, and a restart must reproduce the run exactly.
import fs from 'fs';
import path from 'path';
import { engine, makeWorld, silence, finish, log, ROOT, FILTER, flag } from './lib.mjs';

import {nearbyActivity} from './clockwork_activity.mjs';
const E = await engine();
const results = []; let pass = 0, fail = 0;
const check = (name, ok, info = '') => { results.push({ name, ok, info }); if (ok) pass++; else fail++; if (!flag('json')) log(`  ${ok ? 'PASS' : 'FAIL'} ${name}${info ? '  (' + info + ')' : ''}`); };
const want = (name) => !FILTER || FILTER.toLowerCase().split(',').some(key=>name.toLowerCase().includes(key));
const floor = (extra = []) => [{ id: 'g', type: 'block', pos: [0, -1, 0], scale: [160, 1, 160] }, { id: 's', type: 'start', pos: [0, 0, -40], yaw: 0, props: {} }, ...extra];
const level = (parts, name = 'v1ai') => ({ version: 1, name, settings: { killY: -30 }, parts });
const S = silence();
let errs = [];
async function world(parts, name) { const w = await makeWorld(level(floor(parts), name)); return w; }
const step = (w, secs, fps = 60) => { const n = Math.round(secs * fps); for (let i = 0; i < n; i++) w.update(1 / fps); };
const byPart = (w, id) => w.entities.find((e) => e.part?.id === id);
const r3 = (v) => [+v.x.toFixed(3), +v.y.toFixed(3), +v.z.toFixed(3)];

// ------------------------------------------------------------------ 1. determinism
const MODES = [
  { mode: 'pace', range: 3 }, { mode: 'path', pts: [[0, 0, 0], [4, 0, 0], [4, 0, 4]], pause: 0.4 }, { mode: 'loop' }, { mode: 'circle', radius: 3, period: 5 },
  { mode: 'sentry', arc: 120, period: 3 }, { mode: 'timed', act: 'hop' }, { mode: 'timed', act: 'lunge' }, { mode: 'hop', hops: 2 },
];
const cwIds = E.registry.allDefs().filter((d) => d.clockwork && !d.hidden).map((d) => d.id);
function cases() {
  const out = [];
  cwIds.forEach((id) => out.push({ key: id, part: { type: id, props: {} } }));
  MODES.forEach((m, i) => out.push({ key: 'enemy_walker $ai ' + m.mode + (m.act ? ':' + m.act : ''), part: { type: 'enemy_walker', props: { $ai: m } } }));
  return out.filter((c) => want(c.key) || want('determinism'));
}
async function trace(c, fps, secs = 20) {
  const parts = [{ id: 'blk', type: 'block', pos: [20, 0, 0], scale: [4, 2, 4] }, { id: 'x', type: c.part.type, pos: c.part.type === 'cw_hemcrawler' ? [20, 2, 0] : [18, 0, 6], yaw: 0, scale: [1, 1, 1], props: structuredClone(c.part.props) }];
  const w = await world(parts, 'det');
  const samples = []; const n = secs * fps;
  const watch = () => w.entities.filter((e) => e.part?.id === 'x' || (e.ctrl && e.ctrl.part?.id === 'x') || (e.part?.spawned && e.isClockwork)).filter((e) => e.isActor);
  let moved = false, sig0 = null; // moved: any change of position, facing or body height (sentries turn, poppers grow)
  for (let i = 1; i <= n; i++) {
    w.update(1 / fps); if (i % fps === 0) samples.push(watch().map((e) => e.alive !== false && !e.dead ? r3(e.pos) : null));
    if (!moved) { const sig = watch().map((e) => [e.pos.x, e.pos.y, e.pos.z, e.yaw, e.body?.height].map((v) => v.toFixed(3)).join()).join('|'); if (sig0 === null) sig0 = sig; else if (sig !== sig0) moved = true; }
  }
  const again = []; w.restart(); for (let i = 1; i <= 5 * fps; i++) { w.update(1 / fps); if (i % fps === 0) again.push(watch().map((e) => e.alive !== false && !e.dead ? r3(e.pos) : null)); }
  w.dispose(); return { samples, again, moved };
}
const maxDiff = (A, B) => { let m = 0; for (let i = 0; i < Math.min(A.length, B.length); i++) { const a = A[i], b = B[i]; if (a.length !== b.length) return Infinity; for (let k = 0; k < a.length; k++) { if (!a[k] || !b[k]) { if (a[k] !== b[k]) return Infinity; continue; } m = Math.max(m, Math.hypot(a[k][0] - b[k][0], a[k][1] - b[k][1], a[k][2] - b[k][2])); } } return m; };
let detOk = 0, detN = 0, detWorst = 0;
if (!flag('nodet')) {
  if (!flag('json')) log('determinism (20 s at 30/60/144 fps, positions at whole seconds):');
  for (const c of cases()) {
    errs = S.errs.length;
    const a = await trace(c, 60), b = await trace(c, 30), d = await trace(c, 144);
    const diff = Math.max(maxDiff(a.samples, b.samples), maxDiff(a.samples, d.samples)), rest = maxDiff(a.samples.slice(0, 5), a.again);
    // Retain the full positional comparison. A static launcher, a swarm
    // controller or a sensor may animate only its children or its trigger.
    const response = !a.moved && cwIds.includes(c.key) ? await nearbyActivity(E.registry.getDef(c.key)) : '';
    const ok = diff <= 0.001 && rest <= 0.001 && (a.moved || !!response) && S.errs.length === errs; detN++; if (ok) detOk++; detWorst = Math.max(detWorst, Number.isFinite(diff) ? diff : 99);
    check('deterministic ' + c.key, ok, `fps diff ${Number.isFinite(diff) ? (diff * 1000).toFixed(3) : 'count'} mm, restart ${Number.isFinite(rest) ? (rest * 1000).toFixed(3) : 'count'} mm${a.moved ? '' : response ? ', nearby '+response : ', DID NOT MOVE'}${S.errs.length > errs ? ', errors: ' + S.errs.slice(errs, errs + 1)[0]?.slice(0, 120) : ''}`);
  }
}

// ------------------------------------------------------------------ 2. behaviour features
if (want('pace')) { // pace clips its range at ledges: never leaves an 8 m platform (block = 2 m per scale unit)
  const w = await world([{ id: 'plat', type: 'block', pos: [10, 0, 0], scale: [4, 2, 4] }, { id: 'e', type: 'enemy_walker', pos: [10, 2, 0], yaw: 0, props: { $ai: { mode: 'pace', range: 6 } } }]);
  const e = byPart(w, 'e'); let minZ = 9, maxZ = -9, minY = 9;
  for (let i = 0; i < 600; i++) { w.update(1 / 60); minZ = Math.min(minZ, e.pos.z); maxZ = Math.max(maxZ, e.pos.z); minY = Math.min(minY, e.pos.y); }
  check('pace stays on its 8 m platform (range 6 clipped at the ledges)', minY > 1.9 && maxZ < 4 && minZ > -4 && maxZ > 3 && minZ < -3, `z ${minZ.toFixed(2)}..${maxZ.toFixed(2)}, min y ${minY.toFixed(2)}`);
  w.dispose();
}
async function chaseTest(props, extra = [], playerAt = [3, 0, 3], name) {
  const w = await world([{ id: 'e', type: 'enemy_walker', pos: [30, 0, 0], yaw: 0, props }, ...extra]);
  const e = byPart(w, 'e'); w.player.pos.set(30 + playerAt[0], playerAt[1], playerAt[2]); let chased = false;
  for (let i = 0; i < 240; i++) { w.update(1 / 60); w.player.pos.set(30 + playerAt[0], playerAt[1], playerAt[2]); w.player.vel?.set?.(0, 0, 0); if (e.state === 'chase' || e.state === 'notice' || e.behavior?.state === 'chase') chased = true; }
  w.dispose(); return chased;
}
if (want('aggro')) {
  check('native walker chases a nearby hero (control)', await chaseTest({}));
  check('aggro never: native walker ignores the hero', !(await chaseTest({ $ai: { mode: 'native', aggro: 'never' } })));
  check('pattern + aggro native: pacer breaks ranks to chase', await chaseTest({ $ai: { mode: 'pace', aggro: 'native', sight: 6 } }));
  check('pattern default aggro never: pacer ignores the hero', !(await chaseTest({ $ai: { mode: 'pace' } })));
}
if (want('territory')) {
  const terr = { id: 't', type: 'territory', pos: [30, 0, 0], yaw: 0, scale: [1, 1, 1], props: { name: 'camp' } }; // 8 x 8 m
  check('territory: hero inside -> enemy chases', await chaseTest({}, [terr], [2, 0, 2]));
  check('territory: hero outside -> enemy stays calm', !(await chaseTest({}, [terr], [5, 0, 0])));
  const w = await world([terr, { id: 'e', type: 'enemy_walker', pos: [30, 0, 0], yaw: 0, props: {} }]);
  const e = byPart(w, 'e'); step(w, 0.3); w.player.pos.set(0, 0, -40);
  e.pos.set(38, 0, 0); e.body.vel.set(0, 0, 0); let back = false, t = 0;
  for (let i = 0; i < 480 && !back; i++) { w.update(1 / 60); t += 1 / 60; back = Math.abs(e.pos.x - 30) < 3.5 && Math.abs(e.pos.z) < 3.5; }
  check('territory: enemy pushed outside walks back in', back && !!e.behavior?.zone, `${t.toFixed(2)} s, auto-assigned ${!!e.behavior?.zone}`);
  const w2 = await world([{ ...terr, props: { name: 'pen', onExit: 'stuck' } }, { id: 'e', type: 'enemy_walker', pos: [30, 0, 0], yaw: 0, props: {} }]);
  const e2 = byPart(w2, 'e'); step(w2, 0.2); let maxOut = 0;
  for (let i = 0; i < 120; i++) { e2.body.vel.x = 12; w2.update(1 / 60); maxOut = Math.max(maxOut, e2.pos.x - 34); }
  check('territory stuck: cannot leave even when shoved', maxOut < 0.3, `max outside ${maxOut.toFixed(2)} m`);
  w.dispose(); w2.dispose();
}
if (want('formation') || want('parade')) {
  const w = await world([{ id: 'f', type: 'formation', pos: [20, 0, 10], yaw: 0, props: { enemy: 'enemy_walker', count: 4, shape: 'loop', width: 6, depth: 6, speed: 2 } }]);
  step(w, 3);
  const m = w.entities.filter((e) => e.part?.spawned && e.part.type === 'enemy_walker');
  const ph = m.map((e) => e.part.props.$ai.phase).sort();
  const d = []; for (let i = 0; i < m.length; i++) for (let k = i + 1; k < m.length; k++) d.push(m[i].pos.distanceTo(m[k].pos));
  const minD = Math.min(...d);
  check('formation spawns N evenly phased members', m.length === 4 && JSON.stringify(ph) === JSON.stringify([0, 0.25, 0.5, 0.75]) && minD > 4, `members ${m.length}, phases ${ph.join(',')}, min spacing ${minD.toFixed(2)} m`);
  w.dispose();
  const w2 = await world([{ id: 'f', type: 'formation', pos: [20, 0, 10], yaw: 0, props: { enemy: 'realm_gobbin', count: 3, shape: 'circle', radius: 4 } }]);
  step(w2, 2); const m2 = w2.entities.filter((e) => e.part?.spawned && e.part.type === 'realm_gobbin');
  check('formation works for a franchise enemy', m2.length === 3 && m2.every((e) => e.behavior?.mode === 'path'), `members ${m2.length}`);
  w2.dispose();
}
if (want('rule')) {
  const w = await world([{ id: 'e', type: 'cw_sidler', pos: [20, 0, 0], yaw: 0, props: {} }]);
  const e = byPart(w, 'e'); step(w, 1); e.onRuleAction('motionStop'); const p0 = e.pos.clone(); step(w, 1.5); const frozen = e.pos.distanceTo(p0) < 1e-6;
  e.onRuleAction('motionStart'); step(w, 0.5); const resumed = e.pos.distanceTo(p0) > 0.05;
  check('rule verbs motionStop / motionStart drive the clock', frozen && resumed);
  const w2 = await world([{ id: 'e', type: 'enemy_walker', pos: [20, 0, 0], yaw: 0, props: { $ai: { mode: 'circle' } } }]);
  const e2 = byPart(w2, 'e'); step(w2, 1); e2.onRuleAction('motionStop'); const q0 = e2.pos.clone(); step(w2, 1); const f2 = e2.pos.distanceTo(q0) < 1e-6;
  check('rule verbs work for any enemy with $ai', f2); w.dispose(); w2.dispose();
}
if (want('touch') || want('stomp')) {
  const w = await world([
    { id: 'tr', type: 'cw_trundle', pos: [10, 0, 0], props: {} }, { id: 'wh', type: 'cw_whirligig', pos: [20, 0, 10], props: {} }, { id: 'ra', type: 'cw_ramrail', pos: [30, 0, -10], props: { pause: 0.4 } },
    { id: 'st', type: 'cw_stackaroo', pos: [40, 0, 10], props: { segments: 3 } }, { id: 'bo', type: 'cw_bounder', pos: [10, 0, 20], props: {} }]);
  step(w, 0.5); const p = w.player; const stomp = (e) => { p.vel.y = -5; e.onPlayerContact(p, { kind: 'stomp' }, w.ctx); };
  const tr = byPart(w, 'tr'), wh = byPart(w, 'wh'), ra = byPart(w, 'ra'), st = byPart(w, 'st'), bo = byPart(w, 'bo');
  stomp(tr); check('Trundle (S) is defeated by a stomp', tr.dead);
  stomp(wh); check('Whirligig (B) springs the hero and survives', !wh.dead && p.vel.y > 10, `vy ${p.vel.y.toFixed(1)}`);
  stomp(bo); check('Bounder (B) springs the hero higher and survives', !bo.dead && p.vel.y > 12, `vy ${p.vel.y.toFixed(1)}`);
  let dashing = false; for (let i = 0; i < 120 && !dashing; i++) { w.update(1 / 60); dashing = ra.st === 'dash'; } stomp(ra); check('Ramrail (X while dashing) survives a stomp', dashing && !ra.dead);
  stomp(st); w.update(1 / 60); check('Stackaroo loses one drum per stomp', !st.dead && st.segs === 2, `drums ${st.segs}`);
  w.dispose();
}
if (want('physical') || want('stomp')) { // the real hero falling onto a springboard / walking into a visor
  const w = await world([{ id: 'wh', type: 'cw_whirligig', pos: [10, 0, 0], props: { a: 0, b: 0 } }, { id: 'sd', type: 'cw_sidler', pos: [30, 0, 0], props: { range: 0 } }]);
  step(w, 0.3); const p = w.player, wh = byPart(w, 'wh'); p.pos.set(10, 3.2, 0); p.vel.set(0, -2, 0); let maxVy = -99;
  for (let i = 0; i < 60; i++) { w.update(1 / 60); maxVy = Math.max(maxVy, p.vel.y); }
  check('hero landing on the Whirligig knob is sprung up (real contact)', maxVy > 10 && !wh.dead && p.hp === (p.maxHp ?? p.hp), `max vy ${maxVy.toFixed(1)}`);
  const sd = byPart(w, 'sd'); let hurts = 0; const off = w.ctx.events.on('playerHurt', () => hurts++);
  const touchAt = (sign) => { // stand against the Sidler on its back (-1) or visor (+1) side, relative to its facing
    hurts = 0; for (let i = 0; i < 20; i++) { const fx = Math.sin(sd.yaw), fz = Math.cos(sd.yaw);
      p.iframes = 0; p.pos.set(sd.pos.x + fx * 0.9 * sign, sd.pos.y, sd.pos.z + fz * 0.9 * sign); p.vel.set(0, 0, 0); w.update(1 / 60);
      sd.onPlayerContact(p, { kind: 'touch' }, w.ctx); }
    return hurts; };
  const back = touchAt(-1); const front = touchAt(1); off?.();
  check('Sidler: touching its back is harmless', back === 0, `hurts ${back}`);
  check('Sidler: touching its visor hurts (control)', front > 0, `hurts ${front}`);
  w.dispose();
}
if (want('gizmo')) { // editor previews (pure)
  const { aiGizmo, previewPoints } = await import('../../src/systems/behaviors.js');
  let ok = true, n = 0; for (const m of MODES) { try { const g = aiGizmo({ type: 'enemy_walker', pos: [1, 2, 3], yaw: 30, props: { $ai: m } }); const pts = previewPoints({ type: 'enemy_walker', pos: [1, 2, 3], yaw: 30, props: { $ai: m } }); if (!g || !(pts.length > 10) || !pts.every((q) => Number.isFinite(q.x + q.y + q.z))) ok = false; n += g.children.length; } catch (e) { ok = false; } }
  for (const d of E.registry.allDefs().filter((x) => x.clockwork && x.editorGizmo)) { try { if (!d.editorGizmo({ type: d.id, pos: [0, 0, 0], props: {} }, E.kit)) { ok = false; log("Empty gizmo "+d.id); } } catch (e) { ok = false; log(d.id+" "+e.message); } }
  check('editor previews: aiGizmo / previewPoints / clockwork gizmos build', ok, `${n} overlay objects`);
}
if (want('franchise')) { // generic modes on enemies from several franchises (any EnemyBase subclass)
  const ids = ['realm_gobbin', 'star_blip', 'enemy_charger', 'enemy_spiky', 'enemy_flyer', 'realm_bone_rattler'].filter((id) => E.registry.getDef(id));
  const parts = []; ids.forEach((id, i) => MODES.slice(0, 4).forEach((m, k) => parts.push({ id: id + k, type: id, pos: [10 + i * 6, 0, 10 + k * 6], props: { $ai: m } })));
  const e0 = S.errs.length; const w = await world(parts); step(w, 3);
  const moved = parts.filter((p) => { const e = byPart(w, p.id); return e && e.pos.distanceTo({ x: p.pos[0], y: p.pos[1], z: p.pos[2] }) > 0.3 || (e && e.behavior?.mode === 'sentry'); }).length;
  check('$ai patterns drive franchise enemies', S.errs.length === e0 && moved >= parts.length * 0.9, `${moved}/${parts.length} moving, errors ${S.errs.length - e0}`);
  w.dispose();
}
// ------------------------------------------------------------------ 3. static: no Math.random left in the owned enemy code
const owned = ['src/parts/enemies_base.js', 'src/parts/enemies_ai.js', 'src/parts/enemies_more.js', 'src/systems/behaviors.js', 'src/parts/volumes.js'];
let randCount = 0; for (const f of owned) { const src = fs.readFileSync(path.join(ROOT, f), 'utf8').split('\n').filter((l) => !/^\s*\/\//.test(l)); randCount += src.filter((l) => /Math\.random\(\)/.test(l.replace(/\/\/.*$/, '').replace(/_curRng = Math\.random/, ''))).length; }
check('no Math.random() calls in owned enemy code (seeded ctx.rng streams)', randCount === 0, `${randCount} calls`);

S.restore();
const status = fail ? 'FAIL' : 'PASS';
finish({ name: 'v1_ai', status, summary: `${pass} passed, ${fail} failed; clockwork determinism ${detOk}/${detN} (worst ${(detWorst * 1000).toFixed(3)} mm)`,
  metrics: { pass, fail, detOk, detN, detWorstMm: +(detWorst * 1000).toFixed(3), clockworkDefs: cwIds.length, mathRandomOwned: randCount }, offenders: results.filter((r) => !r.ok).map((r) => r.name + (r.info ? ' (' + r.info + ')' : '')) });
