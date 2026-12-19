// V2-01 (Editor core). Browser checks of the editor core in the real build (puppeteer, 1280x720).
//   node dev/qa/v2_core.test.mjs [--dist /tmp/v2-01/dist] [--shots] [--json]
// groups (create / rename rewrites rules / undo / ungroup / duplicate a whole group = new name + rule copy in ONE undo step),
// lock / unlock, hide / isolate / show all, layer hide + lock (ext.editor), marquee skips hidden + locked,
// multi-select scale (unified scaleLimits, "kept size" for parts that cannot scale), mirror, $pid auto-assign + dedupe,
// clipboard (localStorage, paste settings), play-from-here spawn search, the Preview clock (one clock shared with the Motion
// tool; a mover is never posed twice), and no page errors.
import { openApp, sleep, opt, flag, finish, log } from './lib.mjs';

const dist = opt('dist', process.env.QA_DIST || '/tmp/v2-01/dist');
const res = { name: 'v2_core', status: 'PASS', summary: '', metrics: {}, offenders: [], notes: [] };
const A = await openApp(dist, { width: 1280, height: 720 });
const { pg } = A;
await sleep(500);

const out = await pg.evaluate(async () => {
  const R = []; const ok = (c, m) => R.push([!!c, m]);
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const frames = (n = 2) => new Promise((r) => { const f = () => (n-- <= 0 ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); });
  const ed = app.editor; const S = ed.store;
  const P = (id, type, pos, props = {}, extra = {}) => ({ id, type, pos, rot: 0, yaw: 0, scale: [1, 1, 1], props, ...extra });
  const level = {
    version: 1, name: 'Core QA', settings: { sky: 'day', killY: -30 },
    parts: [
      P('g1', 'grass_block', [0, 0, 0], {}, { scale: [24, 1, 24] }),
      P('st', 'start', [0, 1, -10]),
      P('c1', 'coin', [0, 1.5, 0]), P('c2', 'coin', [2, 1.5, 0]), P('c3', 'coin', [4, 1.5, 0]), P('c4', 'coin', [6, 1.5, 0]),
      P('b1', 'block', [-4, 1, 4]), P('s1', 'spring', [-6, 1, 4]),
      P('m1', 'block', [6, 3, 6], { $motion: { kind: 'line', pts: [[0, 0, 0], [0, 0, 6]], speed: 3 } }),
      P('e1', 'enemy_walker', [-6, 1, -4], { $ai: { mode: 'pace', range: 3, speed: 2 } }),
      P('bs1', 'bonus_star', [8, 2, -6]), P('bs2', 'bonus_star', [9, 2, -6], { $pid: 'dup' }), P('bs3', 'bonus_star', [10, 2, -6], { $pid: 'dup' }),
      P('h1', 'spikes', [-8, 1, -8]),
    ],
    ext: { rules: [{ id: 'r1', when: { ev: 'collectedAll', group: 'Coins A' }, then: [{ do: 'toast', text: 'all' }] }] },
  };
  ed.store.load(level); ed.history.clear?.(); await frames(3);
  const lvl = () => S.getLevel(); const groupsOf = (id) => { const g = S.get(id)?.props?.$group; return g == null ? [] : Array.isArray(g) ? g : [g]; };

  // ---------------- $pid
  const pids = ['bs1', 'bs2', 'bs3'].map((id) => S.get(id)?.props?.$pid);
  if (!pids.every(Boolean)) { ed.ensurePids?.(); await frames(); }
  const pids2 = ['bs1', 'bs2', 'bs3'].map((id) => S.get(id)?.props?.$pid);
  ok(pids2.every(Boolean) && new Set(pids2).size === 3, '$pid: every bonus star has a unique saved id (' + pids2.join(',') + ')');

  // ---------------- groups
  ed.setSelection(['c1', 'c2', 'c3']);
  const gname = ed.groupSelection({ forceNew: true });
  ed.closeCorePop?.();
  ok(gname && ['c1', 'c2', 'c3'].every((id) => groupsOf(id).includes(gname)), 'group: Ctrl+G puts $group on every member (' + gname + ')');
  ok(/Coin/.test(gname || ''), 'group: auto name from the part type (' + gname + ')');
  ok(lvl().ext?.editor?.groups?.[gname]?.stick === true, 'group: ext.editor.groups meta with stick');
  ok(ed.history.undoStack?.length ? ed.history.undoStack[ed.history.undoStack.length - 1].label?.startsWith('Group') : true, 'group: one undo step');
  ed.history.undo(); await frames();
  ok(!groupsOf('c1').length && !lvl().ext?.editor?.groups, 'group: undo removes $group and the meta together');
  ed.history.redo(); await frames();
  ok(groupsOf('c2').includes(gname), 'group: redo');
  ok(ed.renameGroup(gname, 'Coins A'), 'rename returns true');
  ok(['c1', 'c2', 'c3'].every((id) => groupsOf(id).includes('Coins A')) && lvl().ext.editor.groups['Coins A'], 'rename: members + meta renamed');
  ok(lvl().ext.rules[0].when.group === 'Coins A', 'rename: rules that named the group follow (already Coins A)');
  ok(ed.renameGroup('Coins A', 'Coins B') && lvl().ext.rules[0].when.group === 'Coins B', 'rename: rule rewritten to the new name');
  ed.history.undo(); await frames();
  ok(lvl().ext.rules[0].when.group === 'Coins A' && groupsOf('c1').includes('Coins A'), 'rename: one undo restores rule + members');
  // stuck group: clicking one member selects the whole group
  ed.setSelection(['c1']); const exp = ed.expandStuck ? ed.expandStuck(new Set(['c1'])) : null;
  ok(exp && [...exp].length === 3, 'stuck group: one member expands to the whole group');
  ed.setSelection(['c1', 'c2', 'c3']); ok(ed.selectionGroup?.() === 'Coins A', 'selectionGroup() names the selected group (count badge)');
  await frames(3); ok(!ed.grpBadge.classList.contains('tb-hidden') && /3/.test(ed.grpBadge.textContent), 'count badge shown with the member count (' + ed.grpBadge.textContent.trim() + ')');
  // duplicate a whole group: new name, rule copy, ONE undo step
  const n0 = S.parts.length, r0 = lvl().ext.rules.length, u0 = ed.history.undoStack?.length;
  ed.duplicate(); await frames();
  const added = S.parts.slice(n0);
  const dupName = added.length ? groupsOf(added[0].id)[0] : null;
  ok(added.length === 3 && dupName && dupName !== 'Coins A', 'duplicate group: 3 copies in a new group (' + dupName + ')');
  ok(lvl().ext.rules.length === r0 + 1 && lvl().ext.rules.some((r) => r.when?.group === dupName), 'duplicate group: its rule is copied and points at the copy');
  ok(u0 == null || ed.history.undoStack.length === u0 + 1, 'duplicate group: one undo step');
  ed.history.undo(); await frames();
  ok(S.parts.length === n0 && lvl().ext.rules.length === r0, 'duplicate group: undo removes copies and the rule copy');
  // ungroup
  ed.setSelection(['c1', 'c2', 'c3']); ed.ungroupSelection(); await frames();
  ok(!groupsOf('c1').length && !lvl().ext?.editor?.groups?.['Coins A'], 'ungroup: $group + meta removed');
  ed.history.undo(); await frames(); ok(groupsOf('c1').includes('Coins A'), 'ungroup: undo');

  // ---------------- lock / hide / layers
  ed.setSelection(['b1']); ed.lockSelection(); await frames(2);
  ok(S.get('b1').props.$lock === true && !ed.selection.has('b1'), 'lock: $lock set and the part leaves the selection');
  ok(ed.scene3d.isLocked('b1') && !ed.scene3d.getPickables().includes(ed.scene3d.entries.get('b1').model), 'lock: not pickable');
  ed.selectAll(); ok(!ed.selection.has('b1'), 'lock: Select all skips locked parts');
  ed.unlockAll(); await frames(2); ok(!S.get('b1').props.$lock && !ed.scene3d.isLocked('b1'), 'unlock all');
  ed.setSelection(['s1']); ed.hideSelection(); await frames(2);
  ok(ed.scene3d.isHidden('s1') && !S.get('s1').props.$hidden, 'hide: editor-only (no $hidden written)');
  ed.setSelection(['b1']); ed.isolateSelection(); await frames(2);
  ok(ed.scene3d.isHidden('c4') && !ed.scene3d.isHidden('b1'), 'isolate: everything else hidden');
  ed.showAll(true); await frames(2); ok(!ed.scene3d.isHidden('c4') && !ed.scene3d.isHidden('s1'), 'show all');
  const lay = ed.layerOf(S.get('c4'));
  ed.setLayerHidden(lay, true); await frames(2); ok(ed.scene3d.isHidden('c4'), 'layer eye hides its parts (' + lay + ')');
  ed.setLayerHidden(lay, false); ed.setLayerLocked(lay, true); await frames(2);
  ok(lvl().ext?.editor?.layers?.[lay]?.locked === true && ed.scene3d.isLocked('c4'), 'layer lock -> ext.editor.layers[id].locked');
  ed.history.undo(); await frames(2); ok(!ed.scene3d.isLocked('c4'), 'layer lock undo');
  // marquee: whole view, skips hidden + locked
  ed.setSelection(['s1']); ed.hideSelection(); ed.setSelection(['b1']); ed.lockSelection(); await frames(2);
  const cv = ed.canvas.getBoundingClientRect();
  const mq = ed.marqueeIds(cv.left, cv.top, cv.right, cv.bottom, true);
  ok(mq.length > 3 && !mq.includes('s1') && !mq.includes('b1'), 'marquee skips hidden + locked parts (' + mq.length + ')');
  ed.unlockAll(); ed.showAll(true); await frames(2);
  // custom layer
  ed.setSelection(['c4']); ed.moveSelectionToLayer('Decor A'); ok(S.get('c4').props.$layer === 'Decor A' && ed.layerOf(S.get('c4')) === 'custom:Decor A', 'custom layer via $layer');

  // ---------------- multi-select scale
  ed.setSelection(['b1', 'c4']);
  ok(ed.canScaleSelection?.(), 'Size enabled for a multi-selection');
  const b0 = S.get('b1'), c40 = S.get('c4'); const d0 = Math.hypot(b0.pos[0] - c40.pos[0], b0.pos[2] - c40.pos[2]);
  ed.scaleSelectionBy(2); await frames();
  const b1s = S.get('b1'), c41 = S.get('c4'); const d1 = Math.hypot(b1s.pos[0] - c41.pos[0], b1s.pos[2] - c41.pos[2]);
  ok(Math.abs(d1 / d0 - 2) < 0.05, 'group scale ×2 spreads the parts about the pivot (' + (d1 / d0).toFixed(2) + ')');
  ok(b1s.scale[0] > 1.9, 'group scale ×2 scales the parts (block ' + b1s.scale.join(',') + ')');
  ed.history.undo(); await frames(); ok(S.get('b1').scale[0] === 1, 'group scale: one undo');
  ed.setSelection(['s1', 'b1']); const kept = ed.scaleSelectionBy(3); await frames();
  ok(S.get('b1').scale[0] > 2.5, 'block scaled ×3');
  ok(kept >= 0, 'scale reports parts that kept their size (' + kept + ')');
  ed.history.undo(); await frames();
  ed.setSelection(['b1', 'c4']); const bx = S.get('b1').pos[0]; ed.mirrorSelection('x'); await frames();
  ok(Math.abs(S.get('b1').pos[0] - bx) > 1, 'mirror X moves parts across the pivot'); ed.history.undo(); await frames();

  // ---------------- clipboard
  ed.setSelection(['c4']); ed.copy(); let clip = null; try { clip = JSON.parse(localStorage.getItem('toybox.clipboard.v1')); } catch (e) { clip = null; }
  ok(clip && clip.parts?.length === 1, 'copy mirrors to localStorage');
  const n1 = S.parts.length; ed.paste(true); await frames(); ok(S.parts.length === n1 + 1, 'paste in place adds the part'); ed.history.undo(); await frames();
  ed.setSelection(['e1']); ed.copySettings?.(); const ai0 = JSON.stringify(S.get('e1').props.$ai);
  const e2 = ed.addParts([P('e2', 'enemy_walker', [-2, 1, -4])])[0]; await frames();
  if (e2) { ed.setSelection([e2.id]); ed.pasteSettings(); await frames(); ok(JSON.stringify(S.get(e2.id).props.$ai) === ai0, 'paste settings copies $ai to the same type'); }
  else ok(false, 'addParts e2');

  // ---------------- play from here
  const sp = ed.findSpawn(new (ed.focus.constructor)(0, 0.5, 0));
  ok(sp && sp.y > 0.5 && sp.y < 2.5, 'findSpawn: on top of the ground (' + (sp ? [sp.x, sp.y, sp.z].map((v) => v.toFixed(1)).join(',') : null) + ')');
  const spH = ed.findSpawn(new (ed.focus.constructor)(-8, 1.5, -8));
  ok(spH && Math.hypot(spH.x + 8, spH.z + 8) > 0.4, 'findSpawn: never on the spikes (moved ' + (spH ? Math.hypot(spH.x + 8, spH.z + 8).toFixed(2) : '-') + ' m)');
  const spV = ed.findSpawn(new (ed.focus.constructor)(0, -50, 0));
  ok(spV == null || spV.y > -28, 'findSpawn: never below killY');

  // ---------------- preview: one clock, every mover posed once
  ed.setSelection([]); ed.setPreview(true); ed.preview.playing = false; ed.scrubPreview(1); await frames(3);
  const wp = (id) => { const e = ed.scene3d.entries.get(id); e.model.updateWorldMatrix(true, false); return e.model.getWorldPosition(new (ed.focus.constructor)()); };
  const m1 = wp('m1'); const expZ = 6 + 3; // line 0 -> 6 m at 3 m/s: z = 6 + 3 at t = 1
  ok(Math.abs(m1.z - expZ) < 0.15 && Math.abs(m1.x - 6) < 0.05, 'preview: mover at the play pose at t=1 (z ' + m1.z.toFixed(2) + ', want ' + expZ + ') - never posed twice');
  const e1p = wp('e1'); ok(Math.hypot(e1p.x + 6, e1p.z + 4) > 0.3, 'preview: clockwork enemy moves');
  ed.scrubPreview(1.5); await frames(2); const m1b = wp('m1'); ok(m1b.z > m1.z + 0.5 && m1b.z <= 12.01, 'preview: scrub to 1.5 s moves on along the line (z ' + m1b.z.toFixed(2) + ')');
  ed.scrubPreview(0.5); await frames(2); const sym = wp('m1'); ed.scrubPreview(1.5); await frames(2); ok(Math.abs((sym.z - 6) - (12 - wp('m1').z)) < 0.05, 'preview: eased line is symmetric (0.5 s / 1.5 s)');
  ok(!ed.pvBar.classList.contains('tb-hidden'), 'preview bar visible');
  // the Motion tool's clock drives this one
  ok(ed.preview.active === true, 'preview.active mirrors on for the Motion tool');
  ed.setPreview(false); await frames(2);
  const m1r = wp('m1'); ok(Math.abs(m1r.z - 6) < 1e-3, 'preview off: back to rest');
  ok(ed.pvBar.classList.contains('tb-hidden'), 'preview bar hidden when off');
  // Space tap toggles preview, Space+drag pans
  ed.canvas.focus?.();
  return R;
});

// Space tap: real key events
await pg.mouse.move(640, 360);
await pg.keyboard.down('Space'); await sleep(80); await pg.keyboard.up('Space'); await sleep(120);
const spaceOn = await pg.evaluate(() => app.editor.preview.on);
const t0 = await pg.evaluate(() => app.editor.preview.t); await sleep(400); const t1 = await pg.evaluate(() => app.editor.preview.t);
await pg.keyboard.down('Space'); await sleep(80); await pg.keyboard.up('Space'); await sleep(120);
const spaceOff = await pg.evaluate(() => app.editor.preview.on);
// Space + drag pans and does not toggle
const camA = await pg.evaluate(() => app.editor.cam.target.toArray());
await pg.keyboard.down('Space'); await pg.mouse.down(); for (let i = 0; i < 8; i++) { await pg.mouse.move(640 + i * 20, 360 + i * 6); await sleep(16); } await pg.mouse.up(); await pg.keyboard.up('Space'); await sleep(150);
const camB = await pg.evaluate(() => app.editor.cam.target.toArray());
const afterPan = await pg.evaluate(() => app.editor.preview.on);
out.push([spaceOn && t1 > t0, 'Space tap starts the preview and time runs (' + t0.toFixed(2) + ' -> ' + t1.toFixed(2) + ')']);
out.push([!spaceOff, 'second Space tap stops it']);
out.push([Math.hypot(camB[0] - camA[0], camB[2] - camA[2]) > 0.3 && !afterPan, 'Space + drag pans and does not toggle the preview']);

// Motion tool clock -> editor preview (the Motion tool's bar / Space drive the same clock)
const mc = await pg.evaluate(async () => {
  const ed = app.editor; if (!ed.motion) return null;
  ed.setSelection(['m1']); ed.setTool('motion'); await new Promise((r) => setTimeout(r, 200));
  const before = ed.preview.on;
  window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', key: ' ', bubbles: true }));
  window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Space', key: ' ', bubbles: true }));
  await new Promise((r) => setTimeout(r, 300));
  const on = ed.preview.on, myBarHidden = ed.pvBar.classList.contains('tb-hidden'), theirs = !!document.querySelector('.tbm-prev');
  ed.previewPlayPause(); await new Promise((r) => setTimeout(r, 150)); // pause, let both layers settle on the same t
  const e = ed.scene3d.entries.get('m1'); e.model.updateWorldMatrix(true, false); const p = e.model.getWorldPosition(new (ed.focus.constructor)());
  const a = ed.scene3d.previewList.find((x) => x.e.part.id === 'm1'); const want = ed.scene3d.motionPose(a, ed.preview.t, { pos: [0, 0, 0], yaw: 0, tilt: null }).pos[2];
  ed.setTool('select'); await new Promise((r) => setTimeout(r, 200));
  const bars = [ed.pvBar, ...document.querySelectorAll('.tbm-prev')].filter((b) => b && b.isConnected && !b.classList.contains('tb-hidden') && getComputedStyle(b).display !== 'none' && b.getClientRects().length > 0).length;
  ed.setPreview(false); await new Promise((r) => setTimeout(r, 120));
  const off = !ed.preview.on && !(ed.motion.layer.moved?.size);
  return { before, on, myBarHidden, theirs, z: p.z, want, bars, off };
});
if (mc) {
  out.push([!mc.before && mc.on, 'Space in the Motion tool starts the shared preview clock']);
  out.push([mc.theirs ? mc.myBarHidden : true, 'only one preview bar on screen in the Motion tool']);
  out.push([Math.abs(mc.z - mc.want) < 0.02, 'Motion tool preview: mover posed once (z ' + mc.z.toFixed(2) + ' want ~' + mc.want.toFixed(2) + ')']);
  out.push([mc.bars === 1, 'one preview bar after leaving the Motion tool (' + mc.bars + ')']);
  out.push([mc.off, 'preview off: the Motion layer puts its movers back too']);
} else res.notes.push('Motion tool not present: clock bridge not checked');

if (flag('shots')) await pg.screenshot({ path: '/tmp/v2-01/shots/core_test.png' });
await A.close();

let pass = 0;
for (const [c, m] of out) { if (c) pass++; else res.offenders.push(m); }
const errs = A.errors.filter((e) => !/favicon|404/.test(e));
if (errs.length) res.offenders.push(...errs.map((e) => 'page error: ' + e));
res.metrics = { checks: out.length, passed: pass, pageErrors: errs.length };
res.summary = `${pass}/${out.length} checks, ${errs.length} page errors`;
if (pass !== out.length || errs.length) res.status = 'FAIL';
log(res.summary);
finish(res);
