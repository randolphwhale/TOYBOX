// Sweep S1 (Editor). Drives the whole level editor in the real build (puppeteer, swiftshader) and checks "does it work":
//   registry   every registered tool (and each of its modes) activates / deactivates, every panel opens / closes, without errors
//   commands   every editing command of the command registry, run on 1 / 3 / enemy selections: a change makes exactly ONE undo step,
//              undo gives the level back byte-identical (part order included), redo re-applies it identically; a no-op makes no step
//   order      Delete / Erase brush + undo keep level.parts order (the level JSON is identical)
//   keys       a held arrow / PgUp / Q (key repeat) folds into one undo step; 1 / 2 / 3 pick the Move / Rotate / Size gizmo
//   mouse      palette tile -> click places on the ground, drag paints a row, click selects, Shift+drag box-selects coins standing on
//              a ground slab (the slab stays out), Wire tool drag coin -> platform makes "collects all 6 -> appear with a poof",
//              and in play the platform is hidden until the 6th coin; Motion tool drag = back-and-forth, clicks + Enter = drawn
//              path, both on coins, and the coins move in play; editor -> play -> editor keeps the level identical
//   share      share code -> "Paste a code" -> Open gives the same level (positions to 3 decimals, ids renumbered)
//   props      Part panel for a sample of defs from every category and every Toy Set: every prop has a labelled row with a tip,
//              editing its control changes the prop in one undo step and undo restores it (--full: one def per category x set)
//   layout     at 1280x720 and 1920x1080, for the base view, a selection, a multi-selection, placing, menus, every tool and every
//              panel: icon buttons have tooltips, no control is cut off by its panel or the window, no floating bar sits on another,
//              no "undefined / null / NaN / [object Object]" text
//   tools      Terrain / Water / Volume: drag + Enter makes the shape in one undo step; hints never say Esc twice
//   game       Make this a game -> back in the editor the Game chip does not cover the gizmo bar
// Usage: node dev/qa/s1_editor.mjs [--json] [--build] [--dist /tmp/s1/dist] [--full] [--shots] [--only registry,commands,keys,mouse,game,share,props,layout]
import fs from 'fs';
import { ensureDist, puppeteer, serve, sleep, finish, flag, opt, log } from './lib.mjs';

const DIST = ensureDist({ rebuild: flag('build') });
const SHOTS = flag('shots'), OUT = opt('out', '/tmp/s1/shots'); if (SHOTS) fs.mkdirSync(OUT, { recursive: true });
const ONLY = opt('only', '') ? new Set(opt('only').split(',')) : null; const want = (s) => !ONLY || ONLY.has(s);
let pass = 0, fail = 0; const offenders = []; const metrics = {};
const ok = (c, m, extra = '') => { if (c) pass++; else { fail++; offenders.push(m + (extra ? ' (' + String(extra).slice(0, 300) + ')' : '')); log('  FAIL ' + m + (extra ? '  (' + String(extra).slice(0, 400) + ')' : '')); } return !!c; };

const P = await puppeteer(); const { srv, url } = serve(DIST);
const b = await P.launch({ headless: 'shell', protocolTimeout: 1800000, args: ['--webgl-antialiasing-mode=none', '--enable-unsafe-swiftshader', '--no-sandbox'] });
const pg = await b.newPage(); await pg.setViewport({ width: 1280, height: 720 });
const errors = []; pg.on('pageerror', (e) => errors.push(e.message.slice(0, 300))); pg.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)); });
await pg.goto(url, { waitUntil: 'load' }); await pg.waitForFunction(() => !!window.app?.editor, { timeout: 90000 }); await sleep(1200);
await pg.evaluate(() => document.querySelectorAll('button').forEach((x) => { if (/Got it/.test(x.textContent)) x.click(); }));
const ev = (f, ...a) => pg.evaluate(f, ...a);
const shot = async (n) => { if (SHOTS) await pg.screenshot({ path: `${OUT}/s1-${n}.png` }); };
// page helpers: warnings / errors caught per step, a fresh test level, world -> screen
await ev(() => {
  window.__s1 = { caught: [] };
  const ow = console.warn, oe = console.error;
  console.warn = (...a) => { window.__s1.caught.push('W ' + a.map((x) => x?.message || String(x)).join(' ').slice(0, 240)); ow(...a); };
  console.error = (...a) => { window.__s1.caught.push('E ' + a.map((x) => x?.message || String(x)).join(' ').slice(0, 240)); oe(...a); };
  window.addEventListener('error', (e) => window.__s1.caught.push('X ' + e.message));
  window.__s1.level = (parts, name = 'S1') => {
    const ed = app.editor;
    ed.replaceLevel({ version: 1, name, settings: { sky: 'day', killY: -30, timeLimit: 0 }, parts: [{ id: 'g', type: 'ground_slab', pos: [0, 0, 0], rot: 0, yaw: 0, scale: [8, 1, 8], props: {} }, { id: 'st', type: 'start', pos: [-10, 1, 6], rot: 0, yaw: 0, scale: [1, 1, 1], props: {} }, ...parts] }, 'S1 test level');
    ed.cam.goalTarget.set(0, 1, 0); ed.cam.goalDist = 32; ed.cam.goalYaw = 0; ed.cam.goalPitch = 0.9; ed.cam.snap(); ed.setTool('select'); ed.clearSelection();
    for (const p of window.__tbShell.listPanels()) ed.ui.closePanel(p.id);
  };
  window.__s1.scr = (x, y, z) => { const ed = app.editor; const V = ed.camera.position.constructor; const v = new V(x, y, z).project(ed.camera); const r = ed.canvas.getBoundingClientRect(); return [r.left + (v.x + 1) / 2 * r.width, r.top + (1 - v.y) / 2 * r.height]; };
  window.__s1.part = (id, type, pos, props = {}) => ({ id, type, pos, rot: 0, yaw: 0, scale: [1, 1, 1], props });
  window.__s1.idle = () => { const ed = app.editor; try { ed.ui.modal?.close?.(); ed.ui.closeCmdk?.(); ed.ui.setMode?.('level'); window.__tbGameBoard?.closeGameBoard?.(); for (const p of window.__tbShell.listPanels()) ed.ui.closePanel(p.id); ed.setTool('select'); ed.clearSelection(); ed.showAll?.(true); } catch (e) {} };
});
const drag = async (a, c, steps = 12, mods = []) => { for (const k of mods) await pg.keyboard.down(k); await pg.mouse.move(a[0], a[1]); await pg.mouse.down(); for (let i = 1; i <= steps; i++) { await pg.mouse.move(a[0] + (c[0] - a[0]) * i / steps, a[1] + (c[1] - a[1]) * i / steps); await sleep(25); } await pg.mouse.up(); for (const k of mods) await pg.keyboard.up(k); await sleep(350); };
const scr = (x, y, z) => ev(([x, y, z]) => window.__s1.scr(x, y, z), [x, y, z]);

// ------------------------------------------------------------------ registry: tools, modes, panels
if (want('registry')) {
  log('-- registry');
  await ev(() => app.editor.ui.loadShowcase(app.editor.ui.showcases()[0])); await sleep(1500);
  const r = await ev(async () => {
    const S = window.__tbShell, ed = app.editor, ui = ed.ui, wait = (ms) => new Promise((r) => setTimeout(r, ms)); const out = [];
    const enemy = ed.store.parts.find((p) => ed.def(p.type)?.category === 'enemies');
    for (const t of S.listTools()) {
      window.__s1.caught.length = 0; let tool = null;
      try { ed.setTool(t.id); await wait(150); tool = ed.tool; for (const m of t.modes || []) { t.setMode?.(m.id, ed); await wait(60); } ed.setTool('select'); await wait(60); window.__tbGameBoard?.closeGameBoard?.(); } catch (e) { window.__s1.caught.push('throw ' + e.message); }
      out.push({ kind: 'tool', id: t.id, ok: t.id === 'game' || tool === t.id, back: ed.tool === 'select', caught: window.__s1.caught.slice(0, 3), tip: !!(t.tip || t.label) });
    }
    for (const p of S.listPanels()) {
      window.__s1.caught.length = 0; if (p.id === 'behaviour' && enemy) ed.setSelection([enemy.id]); else ed.clearSelection(); await wait(60);
      let open = false; try { ui.openPanel(p.id); await wait(250); open = ui.panelOpen(p.id) || (p.dock === 'float' && !!document.querySelector('.tb-pfloat:not(.tb-hidden)')); ui.closePanel(p.id); await wait(80); } catch (e) { window.__s1.caught.push('throw ' + e.message); }
      out.push({ kind: 'panel', id: p.id, ok: open, back: !ui.panelOpen(p.id), caught: window.__s1.caught.slice(0, 3), tip: !!p.title });
    }
    window.__s1.idle(); return out;
  });
  for (const x of r) { ok(x.ok, `${x.kind} ${x.id} opens`); ok(x.back, `${x.kind} ${x.id} closes`); ok(!x.caught.length, `${x.kind} ${x.id} no warnings/errors`, x.caught.join(' | ')); }
  metrics.tools = r.filter((x) => x.kind === 'tool').length; metrics.panels = r.filter((x) => x.kind === 'panel').length;
}

// ------------------------------------------------------------------ commands: one undo step, exact undo / redo
if (want('commands')) {
  log('-- commands');
  await ev(() => app.editor.ui.loadShowcase(app.editor.ui.showcases()[0])); await sleep(1500);
  const r = await ev(async () => {
    const ed = app.editor, S = window.__tbShell, wait = (ms) => new Promise((r) => setTimeout(r, ms)); const snap = () => JSON.stringify(ed.store.level);
    // G0.5: lazy packs (kart track tools, ...) arriving in the middle of a command's undo / redo check made it flaky: load them first
    await ed.registry.ensureAll?.(); await wait(300);
    const skip = /^(edit\.undo|edit\.redo|file\.|play\.|browse\.|help\.|game\.|view\.find|view\.level|view\.sounds|view\.layers|view\.preview|camera\.lookThrough|edit\.stamp|behaviour\.open|camera\.open)/;
    const parts = ed.store.level.parts; const enemy = parts.filter((p) => ed.def(p.type)?.category === 'enemies').slice(0, 2).map((p) => p.id);
    const sels = { one: [parts[5].id], three: [parts[5].id, parts[6].id, parts[7].id], enemy };
    const out = []; let ran = 0;
    for (const c of S.listCommands()) {
      if (skip.test(c.id)) continue;
      for (const [sn, ids] of Object.entries(sels)) {
        if (!ids.length) continue;
        window.__s1.caught.length = 0; ed.history.undoStack.length = 0; ed.history.redoStack.length = 0; ed.setSelection(ids); await wait(30); // History.limit 200
        let en = true; try { en = !c.enabled || c.enabled(ed); } catch (e) { en = false; }
        if (!en) continue;
        const a = snap(), u0 = ed.history.undoStack.length; const r0 = ed.history.redoStack.length;
        try { c.run(ed, ed.ui); } catch (e) { window.__s1.caught.push('throw ' + e.message); } ran++;
        await wait(120);
        const bb = snap(), u1 = ed.history.undoStack.length; let issue = '';
        if (a !== bb) {
          if (u1 !== u0 + 1) issue += `changed the level with ${u1 - u0} undo steps; `;
          for (let i = u0; i < u1; i++) ed.undo(); await wait(60);
          if (snap() !== a) issue += 'undo is not exact; ';
          for (let i = u0; i < u1; i++) ed.redo(); await wait(60);
          if (snap() !== bb) issue += 'redo is not exact; ';
          for (let i = u0; i < u1; i++) ed.undo(); await wait(60);
        } else if (u1 > u0) { issue += 'undo step without a change; '; for (let i = u0; i < u1; i++) ed.undo(); await wait(30); }
        try { ed.ui.modal?.close?.(); ed.ui.closeCorePop?.(); ed.closeCorePop?.(); } catch (e) {}
        ed.showAll?.(true); ed.leaveGroup?.();
        out.push({ id: c.id, sel: sn, issue, caught: window.__s1.caught.slice(0, 2) });
      }
    }
    window.__s1.idle(); return { out, ran };
  });
  for (const x of r.out) { ok(!x.issue, `command ${x.id} (${x.sel}) undo/redo`, x.issue); ok(!x.caught.length, `command ${x.id} (${x.sel}) no warnings/errors`, x.caught.join(' | ')); }
  metrics.commandsRun = r.ran;
}

// ------------------------------------------------------------------ part order + key repeat + gizmo keys
if (want('keys')) {
  log('-- order / keys');
  const r = await ev(async () => {
    const ed = app.editor, wait = (ms) => new Promise((r) => setTimeout(r, ms)); const L = window.__s1;
    const parts = []; for (let i = 0; i < 8; i++) parts.push(L.part('b' + i, 'grass_block', [-7 + i * 2, 1, -4]));
    L.level(parts); await wait(400);
    const snap = () => JSON.stringify(ed.store.level); const out = {};
    let a = snap(); ed.setSelection(['b2', 'b5']); ed.deleteSelection(); await wait(50); ed.undo(); await wait(50); out.delOrder = snap() === a;
    ed.redo(); await wait(30); ed.undo(); await wait(30); out.delRedo = snap() === a;
    // erase brush (two parts removed one by one in one stroke)
    a = snap(); ed.setTool('erase'); ed.ptr = { kind: 'erase', removed: [] };
    for (const id of ['b6', 'b1']) { const p = ed.store.get(id); ed.ptr.removed.push(structuredClone(p)); (ed.ptr.at ||= []).push(ed.store.level.parts.indexOf(p)); ed.store.removeParts([id]); }
    ed.onUp({ button: 0, clientX: 0, clientY: 0, pointerId: 1, preventDefault() {} }); await wait(50); ed.undo(); await wait(50); out.eraseOrder = snap() === a; ed.setTool('select');
    // key repeat folds into one step
    ed.setSelection(['b3']); const u0 = ed.history.undoStack.length; const x0 = ed.store.get('b3').pos[0];
    const key = (code, repeat, mods = {}) => window.dispatchEvent(new KeyboardEvent('keydown', { code, key: code, repeat, bubbles: true, ...mods }));
    key('ArrowRight', false); for (let i = 0; i < 20; i++) { key('ArrowRight', true); await wait(8); }
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'ArrowRight', key: 'ArrowRight', bubbles: true })); await wait(50);
    out.nudgeSteps = ed.history.undoStack.length - u0; out.moved = +(ed.store.get('b3').pos[0] - x0).toFixed(2);
    ed.undo(); await wait(50); out.nudgeUndo = ed.store.get('b3').pos[0] === x0;
    const u1 = ed.history.undoStack.length; key('KeyQ', false); for (let i = 0; i < 10; i++) { key('KeyQ', true); await wait(8); } await wait(50); out.turnSteps = ed.history.undoStack.length - u1;
    window.__s1.idle(); return out;
  });
  ok(r.delOrder, 'Delete + undo keeps part order (level identical)'); ok(r.delRedo, 'Delete redo + undo identical'); ok(r.eraseOrder, 'Erase brush + undo keeps part order');
  ok(r.nudgeSteps === 1, 'held arrow key = one undo step', `${r.nudgeSteps} steps, moved ${r.moved}`); ok(r.moved > 0, 'held arrow moves the part', r.moved); ok(r.nudgeUndo, 'one undo puts the held-arrow nudge back');
  ok(r.turnSteps === 1, 'held Q = one undo step', `${r.turnSteps} steps`);
}

// ------------------------------------------------------------------ mouse: place, paint, select, gizmo keys, box select
if (want('mouse')) {
  log('-- mouse');
  await ev(() => window.__s1.level([])); await sleep(900);
  const tile = await pg.$('.tb-tile'); const tb = await tile.boundingBox(); await pg.mouse.click(tb.x + tb.width / 2, tb.y + tb.height / 2); await sleep(300);
  const t1 = await ev(() => ({ tool: app.editor.tool, type: app.editor.placeType, n: app.editor.store.parts.length }));
  ok(t1.tool === 'place' && !!t1.type, 'palette tile picks a part to place', JSON.stringify(t1));
  let a = await scr(0, 1, 0); await pg.mouse.move(a[0], a[1]); await sleep(150); await pg.mouse.click(a[0], a[1]); await sleep(400);
  const t2 = await ev(() => app.editor.store.parts.length); ok(t2 === t1.n + 1, 'click places one part', `${t1.n} -> ${t2}`);
  a = await scr(-6, 1, 4); const c = await scr(0, 1, 4); await drag(a, c, 14);
  const t3 = await ev(() => ({ n: app.editor.store.parts.length, top: app.editor.history.undoStack.at(-1)?.label })); ok(t3.n >= t2 + 3, 'drag paints a row in one go', JSON.stringify(t3));
  await pg.keyboard.press('Escape'); await sleep(200);
  a = await scr(0, 1.5, 0); await pg.mouse.click(a[0], a[1]); await sleep(300);
  const t4 = await ev(() => ({ tool: app.editor.tool, sel: app.editor.selection.size }));
  ok(t4.tool === 'select' && t4.sel === 1, 'Esc -> Select, click selects the part', JSON.stringify(t4));
  const gz = {}; for (const k of ['2', '3', '1']) { await pg.keyboard.press(k); await sleep(120); gz[k] = await ev(() => app.editor.gizmoMode); }
  ok(gz['1'] === 'translate' && gz['2'] === 'rotate' && gz['3'] === 'scale', 'keys 1 / 2 / 3 pick Move / Rotate / Size', JSON.stringify(gz));
  await shot('mouse-select');
  // Size gizmo shows the handles on a resizable block
  await pg.keyboard.press('Escape'); await sleep(150);
  // Shift+drag box-select coins standing on the slab
  await ev(() => { const L = window.__s1; const ps = []; for (let i = 0; i < 6; i++) ps.push(L.part('c' + i, 'coin', [-6 + i * 2, 1.5, 0])); ps.push(L.part('pl', 'block', [8, 3, -6])); L.level(ps, 'Coins'); }); await sleep(900);
  const c0 = await scr(-6, 1.8, 0), c5 = await scr(4, 1.8, 0);
  await drag([c0[0] - 30, c0[1] - 40], [c5[0] + 30, c5[1] + 30], 12, ['Shift']);
  const sel = await ev(() => [...app.editor.selection].map((id) => app.editor.store.get(id).type));
  ok(sel.length === 6 && sel.every((t) => t === 'coin'), 'Shift+drag over a slab box-selects exactly the 6 coins', sel.join(','));
  ok(await ev(() => app.editor.store.get('g').pos.join() === '0,0,0'), 'the slab under the box did not move');
  // Wire tool: drag a coin -> platform
  await pg.keyboard.press('KeyC'); await sleep(300); ok(await ev(() => app.editor.tool === 'wire'), 'C picks the Wire tool');
  const cc = await scr(-2, 1.8, 0), pl = await scr(8, 3.3, -6); await drag(cc, pl, 15); await sleep(400); await shot('wire-card');
  const rule = await ev(() => ({ r: app.editor.store.level.ext?.rules?.[0], pl: app.editor.store.get('pl').props, n: (app.editor.store.level.ext?.rules || []).length, top: app.editor.history.undoStack.at(-1)?.label }));
  ok(rule.n === 1 && rule.r?.when?.on === 'collectedAll' && rule.r.then?.[0]?.do === 'appear' && rule.r.then[0].fx === 'poof', 'wire coins -> block = "collects all -> appear with a poof"', JSON.stringify(rule.r));
  ok(rule.pl.$hidden === true, 'the platform starts hidden');
  await pg.keyboard.press('Escape'); await sleep(200); await pg.keyboard.press('Escape'); await sleep(200);
  const play = await ev(async () => {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms)); const ed = app.editor; const before = JSON.stringify(ed.store.level);
    ed.play(); await wait(1500); const w = app.world; if (!w) return { err: 'no world' };
    const R = w.ctx.rules; const rule = ed.store.level.ext.rules[0]; const coins = [...(R.groups.get(rule.when.group) || [])]; const plat = R.groups.get(rule.then[0].group)?.[0];
    const vis = (e) => !!e && e.alive !== false && !e.inactive; const hidden0 = !vis(plat); let early = false;
    for (let i = 0; i < coins.length; i++) { w.player.teleport(coins[i].pos.clone()); await wait(260); if (i === coins.length - 2) { await wait(300); early = vis(plat); } }
    await wait(1200); const shown = vis(plat); app.exitPlay(); await wait(500);
    return { n: coins.length, hidden0, early, shown, same: JSON.stringify(ed.store.level) === before, mode: app.mode };
  });
  ok(play.n === 6 && play.hidden0 && !play.early && play.shown, 'in play the platform poofs in after the 6th coin (not before)', JSON.stringify(play));
  ok(play.same && play.mode === 'edit', 'editor -> play -> editor keeps the level identical');
  // Motion tool on coins
  await ev(() => { const L = window.__s1; L.level([L.part('m0', 'coin', [-4, 1.5, 0]), L.part('m1', 'coin', [-4, 1.5, 4])], 'Motion'); }); await sleep(900);
  a = await scr(-4, 1.8, 0); await pg.mouse.click(a[0], a[1]); await sleep(300); await pg.keyboard.press('KeyM'); await sleep(300);
  await drag(await scr(-4, 1.6, 0), await scr(2, 1.5, 0), 12);
  const m0 = await ev(() => app.editor.store.get('m0').props.$motion);
  ok(m0?.kind === 'line' && Math.abs(m0.pts?.[1]?.[0] - 6) < 1.01, 'Motion: drag from a coin = back-and-forth to the drop point', JSON.stringify(m0));
  await pg.keyboard.press('Escape'); await sleep(200); await pg.keyboard.press('Escape'); await sleep(200);
  a = await scr(-4, 1.8, 4); await pg.mouse.click(a[0], a[1]); await sleep(300); await pg.keyboard.press('KeyM'); await sleep(300);
  for (const [x, z] of [[0, 4], [2, 0], [-2, -4]]) { const q = await scr(x, 1, z); await pg.mouse.click(q[0], q[1]); await sleep(250); }
  await pg.keyboard.press('Enter'); await sleep(500); await shot('motion-path');
  const m1 = await ev(() => app.editor.store.get('m1').props.$motion);
  ok(m1?.kind === 'path' && m1.pts?.length === 4, 'Motion: clicks + Enter = a drawn 4-point path on a coin', JSON.stringify(m1)?.slice(0, 200));
  await pg.keyboard.press('Escape'); await sleep(200);
  const lay = await ev(() => { const S = document.querySelectorAll('.tbm-prev, .tb-gizmobar:not(.tb-hidden), .tbpw-bar'); const bs = [...S].map((e) => e.getBoundingClientRect()).filter((r) => r.width > 4); let n = 0; for (let i = 0; i < bs.length; i++) for (let j = i + 1; j < bs.length; j++) { const p = bs[i], q = bs[j]; if (p.left < q.right - 2 && q.left < p.right - 2 && p.top < q.bottom - 2 && q.top < p.bottom - 2) n++; } return { bars: bs.length, n }; });
  ok(lay.n === 0, 'Motion preview bar never sits on the gizmo bar (mover selected, Select tool)', JSON.stringify(lay));
  const mv = await ev(async () => { const wait = (ms) => new Promise((r) => setTimeout(r, ms)); app.editor.play(); await wait(900); const w = app.world;
    const coins = w.entities.filter((e) => e.part?.type === 'coin'); const p0 = coins.map((e) => [e.pos.x, e.pos.z]); await wait(1500); const p1 = coins.map((e) => [e.pos.x, e.pos.z]); app.exitPlay(); await wait(400);
    return { n: coins.length, moved: p0.map((p, i) => Math.hypot(p[0] - p1[i][0], p[1] - p1[i][1])) }; });
  ok(mv.n === 2 && mv.moved.every((d) => d > 0.3), 'both coins move along their paths in play', JSON.stringify(mv));
  // shape tools: Terrain (draw land), Water (lake), Volume (trigger): drag a rectangle, Enter finishes, one undo step, exact undo
  for (const [tool, type, mode] of [['terrain', 'terrain_poly', 'land'], ['water', 'water_poly', null], ['volume', 'trigger_zone', 'trigger']]) {
    await ev(() => window.__s1.level([])); await sleep(700); const a0 = await ev(() => JSON.stringify(app.editor.store.level));
    await ev(([t, m]) => { app.editor.setTool(t); const T = window.__tbShell.listTools().find((x) => x.id === t); if (m) T.setMode?.(m, app.editor); }, [tool, mode]); await sleep(300);
    await drag(await scr(-6, 1, -6), await scr(-1, 1, -1), 14); await pg.keyboard.press('Enter'); await sleep(500);
    const r = await ev(() => ({ types: app.editor.store.parts.slice(2).map((p) => p.type), steps: app.editor.history.undoStack.at(-1)?.label, hint: document.querySelector('.tb-hint')?.textContent || '' }));
    ok(r.types.length === 1 && r.types[0] === type, `${tool} tool: drag + Enter makes a ${type}`, JSON.stringify(r));
    await pg.keyboard.press('Escape'); await sleep(200);
    const u = await ev(async (a0) => { app.editor.undo(); await new Promise((r) => setTimeout(r, 120)); return JSON.stringify(app.editor.store.level) === a0; }, a0);
    ok(u, `${tool} tool: one undo gives the level back exactly`);
  }
  // status hints never say Esc twice with two meanings
  await ev(() => window.__s1.level([])); await sleep(500); await ev(() => { app.editor.setTool('volume'); window.__tbShell.listTools().find((x) => x.id === 'volume').setMode?.('trigger', app.editor); }); await sleep(200);
  await pg.mouse.move(...(await scr(-6, 1, -6))); await pg.mouse.down(); await pg.mouse.move(...(await scr(-2, 1, -2)), { steps: 8 }); await pg.mouse.up(); await sleep(300);
  const hint = await ev(() => document.querySelector('.tb-hint')?.textContent || '');
  ok((hint.match(/Esc/g) || []).length <= 1, 'status hint mentions Esc once (no "Esc cancel • Esc done")', hint);
  await pg.keyboard.press('Escape'); await sleep(150);
  await ev(() => window.__s1.idle());
}

// ------------------------------------------------------------------ game level: the Game chip and the gizmo bar share the top
if (want('game')) {
  log('-- game');
  const r = await ev(async () => {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms)); const ed = app.editor; const GB = window.__tbGameBoard; if (!GB) return { err: 'no game board' };
    ed.ui.loadShowcase(ed.ui.showcases()[0]); await wait(1200); GB.makeLevelAGame(ed); await wait(1200); const open = GB.boardOpen?.();
    GB.closeGameBoard(); await wait(600); ed.setSelection([ed.store.parts[5].id]); await wait(500);
    const rc = (s) => { const e = document.querySelector(s); if (!e || e.classList.contains('tb-hidden')) return null; const q = e.getBoundingClientRect(); return q.width ? q : null; };
    const a = rc('.gb-chip'), g = rc('.tb-gizmobar'); const hit = !!(a && g && a.left < g.right - 2 && g.left < a.right - 2 && a.top < g.bottom - 2 && g.top < a.bottom - 2);
    const out = { open, chip: !!a, giz: !!g, hit, editing: GB.editingLevel?.() };
    try { GB.closeGame?.(); } catch (e) {} window.__s1.idle(); await wait(300); return out;
  });
  ok(r.open && r.chip && r.giz, 'Make this a game: board opens, back in the editor the Game chip and gizmo bar show', JSON.stringify(r));
  ok(!r.hit, 'the Game chip does not cover the Move / Rotate / Size bar', JSON.stringify(r));
}

// ------------------------------------------------------------------ share code round trip
if (want('share')) {
  log('-- share');
  const r = await ev(async () => {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms)); const ed = app.editor, ui = ed.ui; const out = [];
    const list = [...ui.specialShowcases().slice(0, 3), ...ui.showcases()];
    const norm = (l) => JSON.stringify(l.parts.map((p) => ({ ...p, id: 0, pos: p.pos.map((v) => +(+v).toFixed(3)), yaw: +(+p.yaw || 0).toFixed(3), scale: (p.scale || [1, 1, 1]).map((v) => +(+v).toFixed(3)) }))) + JSON.stringify(l.settings) + l.name;
    for (const s of list) {
      ui.loadShowcase(s); await wait(900); const a = norm(ed.store.toJSON());
      // fx_share dialogs: export (code on window.__tbShare.current().code) -> import (paste) -> preview card -> Open in editor
      const S = () => window.__tbShare;
      ui.openShare('export'); let code = ''; for (let i = 0; i < 100 && !/^TB/.test(code); i++) { await wait(100); code = S()?.current()?.code || ''; }
      try { S()?.current()?.close?.(); } catch (e) {} await wait(150);
      ui.openShare('import'); let ta = null; for (let i = 0; i < 30 && !ta; i++) { await wait(100); ta = document.querySelector('.tbs-paste'); }
      let go = null;
      if (ta) { ta.value = code; ta.dispatchEvent(new Event('input')); for (let i = 0; i < 80; i++) { await wait(100); go = document.querySelector('.tbs-dialog [data-act="edit"]'); if (go) break; } }
      go?.click(); await wait(500); const bb = norm(ed.store.toJSON());
      out.push({ name: ed.store.level.name, ok: !!go && a === bb, len: code.length });
    }
    window.__s1.idle(); return out;
  });
  for (const x of r) ok(x.ok, `share code round trip: ${x.name}`, `code ${x.len} chars`);
}

// ------------------------------------------------------------------ props panel
if (want('props')) {
  log('-- props');
  const r = await ev(async (full) => {
    const ed = app.editor, ui = ed.ui, reg = ed.registry, wait = (ms) => new Promise((r) => setTimeout(r, ms));
    await reg.ensureAll(); await wait(300);
    const all = reg.allDefs().filter((d) => !d.hidden && Object.keys(d.props || {}).length);
    const pick = new Map(); const key = (d) => (full ? d.category + '/' + d.franchise : null);
    if (full) { for (const d of all) if (!pick.has(key(d))) pick.set(key(d), d); }
    else { for (const d of all) { if (!pick.has('c:' + d.category)) pick.set('c:' + d.category, d); } for (const d of all) { if (!pick.has('f:' + d.franchise) && ![...pick.values()].includes(d)) pick.set('f:' + d.franchise, d); } }
    // plus one def for every prop type that is not covered yet
    const types = new Set(); for (const d of pick.values()) for (const s of Object.values(d.props)) types.add(s?.type || 'number');
    for (const d of all) for (const s of Object.values(d.props)) { const t = s?.type || 'number'; if (!types.has(t)) { types.add(t); pick.set('t:' + t, d); } }
    const sample = [...new Set(pick.values())]; window.__s1.level([]); await wait(200);
    const out = []; let rows = 0, edits = 0;
    for (const d of sample) {
      window.__s1.caught.length = 0; const issues = [];
      // History keeps the last 200 steps (History.limit): with ~2 steps per def (add + delete) a long sample filled it and every
      // later edit read as 'undo steps 0'; start each def on an empty history
      ed.history.undoStack.length = 0; ed.history.redoStack.length = 0;
      ed.addParts([{ type: d.id, pos: [0, 1, 0], rot: 0, yaw: 0, scale: [1, 1, 1], props: ed.defaultProps ? ed.defaultProps(d) : {} }], 'add');
      const part = ed.store.parts[ed.store.parts.length - 1]; ed.setSelection([part.id]); ui.schedulePanel?.(true); await wait(150);
      for (const [k, s] of Object.entries(d.props || {})) {
        const body = ui.propsScroll; const row = body.querySelector(`.tb-row[data-key="${CSS.escape(k)}"]`);
        if (!row) { let hid = false; try { hid = (s.hideIf && s.hideIf(part)) || (s.showIf && !s.showIf(part)); } catch (e) {} if (!hid && !s.hidden) issues.push('no row ' + k); continue; }
        rows++; const lab = row.querySelector('label'); if (!lab?.textContent.trim()) issues.push('no label ' + k); if (!lab?.dataset.tip && !lab?.dataset.sub) issues.push('no tip ' + k);
        const before = JSON.stringify(ed.store.get(part.id).props[k]); const u0 = ed.history.undoStack.length; const t = s.type || 'number';
        try {
          if (t === 'bool') row.querySelector('.tb-toggle').click();
          else if (t === 'select' || t === 'parttype') { const sel = row.querySelector('select'); if (sel.options.length < 2) continue; sel.selectedIndex = (sel.selectedIndex + 1) % sel.options.length; sel.dispatchEvent(new Event('change')); }
          else if (t === 'number') { const n = row.querySelector('.tb-num'); const cur = +(n.value || 0); const st = s.step || 1; n.value = String(s.max !== undefined && cur + st > s.max ? +(cur - st).toFixed(4) : +(cur + st).toFixed(4)); n.dispatchEvent(new Event('change')); }
          else if (t === 'color') { const sw = row.querySelectorAll('.tb-swatches button'); (sw[2] || sw[0]).click(); }
          else if (t === 'channel') { const bs = [...row.querySelectorAll('.tb-channels button')]; (bs.find((x) => !x.classList.contains('on')) || bs[0]).click(); }
          else if (t === 'vec3') { const i = row.querySelector('.tb-vec input'); i.value = String((+i.value || 0) + 1); i.dispatchEvent(new Event('change')); }
          else { const i = row.querySelector('input'); if (!i) { issues.push('no input ' + k); continue; } i.value = (i.value || '') + 'x'; i.dispatchEvent(new Event('change')); }
        } catch (e) { issues.push('control ' + k + ': ' + e.message); continue; }
        await wait(20); const after = JSON.stringify(ed.store.get(part.id)?.props?.[k]);
        if (after === before) issues.push('no change ' + k + ':' + t);
        else { edits++; if (ed.history.undoStack.length !== u0 + 1) issues.push('undo steps ' + (ed.history.undoStack.length - u0) + ' ' + k); ed.undo(); await wait(15); if (JSON.stringify(ed.store.get(part.id)?.props?.[k]) !== before) issues.push('undo ' + k); }
        await wait(25);
      }
      ed.setSelection([part.id]); ed.deleteSelection(); await wait(20);
      if (window.__s1.caught.length) issues.push(...window.__s1.caught.slice(0, 2));
      out.push({ id: d.id, cat: d.category, fr: d.franchise, issues });
    }
    window.__s1.idle(); return { out, rows, edits };
  }, flag('full'));
  for (const x of r.out) ok(!x.issues.length, `props ${x.id} (${x.cat}/${x.fr})`, x.issues.join(' | '));
  metrics.propDefs = r.out.length; metrics.propRows = r.rows; metrics.propEdits = r.edits;
}

// ------------------------------------------------------------------ layout audit
if (want('layout')) {
  log('-- layout');
  await pg.evaluate(() => {
    window.__audit = () => {
      const clipRect = (el) => { let r = { l: 0, t: 0, r: innerWidth, b: innerHeight }; let p = el.parentElement; while (p && p !== document.body) { const cs = getComputedStyle(p); if (/(auto|scroll|hidden|clip)/.test(cs.overflowX + cs.overflowY)) { const q = p.getBoundingClientRect(); r = { l: Math.max(r.l, q.left), t: Math.max(r.t, q.top), r: Math.min(r.r, q.right), b: Math.min(r.b, q.bottom) }; } p = p.parentElement; } return r; };
      const shown = (el) => { const r = el.getBoundingClientRect(); if (r.width < 2 || r.height < 2) return false; if (el.closest('details:not([open]) > :not(summary)')) return false; let e = el; while (e && e !== document.body) { const cs = getComputedStyle(e); if (cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity < 0.05) return false; e = e.parentElement; } return true; };
      const name = (el) => (typeof el.className === 'string' && el.className ? el.className.split(' ').slice(0, 2).join('.') : el.tagName) + (el.dataset.tip ? '[' + el.dataset.tip + ']' : '') + '"' + (el.textContent || el.value || '').trim().slice(0, 18) + '"';
      const noTip = [], offscreen = [], clipped = [], badText = [];
      for (const el of [...document.querySelectorAll('button, [role=button], [role=tab], input:not([type=hidden]), select')].filter(shown)) {
        const r = el.getBoundingClientRect(); const c = clipRect(el);
        if (Math.min(r.right, c.r) - Math.max(r.left, c.l) < 2 || Math.min(r.bottom, c.b) - Math.max(r.top, c.t) < 2) continue; // scrolled away inside its panel
        const txt = (el.textContent || '').replace(/\s+/g, ' ').trim();
        if ((el.tagName === 'BUTTON' || el.getAttribute('role')) && txt.length < 2 && !(el.dataset.tip || el.title || el.getAttribute('aria-label') || el.closest('[data-tip]'))) noTip.push(name(el));
        if (r.right > innerWidth + 1 || r.left < -1 || r.top < -1) offscreen.push(name(el) + ' ' + [r.left, r.top, r.right, r.bottom].map(Math.round));
        if (r.right > c.r + 2 || r.left < c.l - 2) { let p = el.parentElement, scroller = false; while (p && p !== document.body) { const cs = getComputedStyle(p); if (/(auto|scroll)/.test(cs.overflowX) && p.scrollWidth > p.clientWidth + 1) { scroller = true; break; } p = p.parentElement; } if (!scroller) clipped.push(name(el) + ' ' + Math.round(r.right) + '>' + Math.round(c.r)); }
      }
      const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let n;
      while ((n = w.nextNode())) { const pe = n.parentElement; if (/\b(undefined|null|NaN)\b|\[object Object\]/.test(n.textContent) && pe && !pe.closest('script,style,textarea') && shown(pe)) badText.push(n.textContent.trim().slice(0, 60)); }
      // top-centre floating bars must not overlap each other
      const bars = [...document.querySelectorAll('.tb-gizmobar, .tb-toolmodes, .tbm-prev, .tbpw-bar, .v7-lookbar, .gb-chip, .tb-core-banner')].filter(shown).map((e) => [e.className.split(' ')[0], e.getBoundingClientRect()]);
      const barHits = []; for (let i = 0; i < bars.length; i++) for (let j = i + 1; j < bars.length; j++) { const p = bars[i][1], q = bars[j][1]; if (p.left < q.right - 2 && q.left < p.right - 2 && p.top < q.bottom - 2 && q.top < p.bottom - 2) barHits.push(bars[i][0] + ' x ' + bars[j][0]); }
      const hint = document.querySelector('.tb-hint'); const hintCut = hint && shown(hint) && hint.scrollWidth > hint.clientWidth + 2 ? hint.textContent.slice(-50) : '';
      return { noTip: [...new Set(noTip)], offscreen, clipped: [...new Set(clipped)], badText: [...new Set(badText)], barHits, hintCut };
    };
  });
  await ev(() => app.editor.ui.loadShowcase(app.editor.ui.showcases()[0])); await sleep(1500);
  await ev(() => { const ed = app.editor; const p = ed.store.parts.find((q) => q.type === 'coin') || ed.store.parts[3]; ed.store.patchParts([{ id: p.id, patch: { props: { ...p.props, $motion: { kind: 'line', pts: [[0, 0, 0], [4, 0, 0]], speed: 3 } } } }]); window.__s1.mover = p.id; });
  const states = {
    base: () => {}, sel: () => { const ed = app.editor; ed.setSelection([ed.store.parts.find((p) => !['ground_slab', 'start'].includes(p.type)).id]); },
    multi: () => { const ed = app.editor; ed.setSelection(ed.store.parts.slice(1, 5).map((p) => p.id)); }, place: () => app.editor.pickType('coin'),
    menu: () => app.editor.ui.toggleMainMenu(), cmdk: () => app.editor.ui.openCmdk(''), help: () => app.editor.ui.openHelp(), mover: () => { app.editor.setSelection([window.__s1.mover]); app.editor.ui.openPanel('motion'); },
  };
  const tools = await ev(() => window.__tbShell.listTools().filter((t) => t.id !== 'game').map((t) => t.id));
  const panels = await ev(() => window.__tbShell.listPanels().filter((p) => p.id !== 'game').map((p) => p.id));
  let n = 0;
  for (const [W, H] of [[1280, 720], [1920, 1080]]) {
    await pg.setViewport({ width: W, height: H }); await sleep(700);
    const names = [...Object.keys(states), ...tools.map((t) => 'tool:' + t), ...panels.map((p) => 'panel:' + p)];
    for (const nm of names) {
      await ev((nm, src) => {
        window.__s1.idle(); const ed = app.editor;
        if (nm.startsWith('tool:')) ed.setTool(nm.slice(5));
        else if (nm.startsWith('panel:')) { const id = nm.slice(6); const enemy = ed.store.parts.find((p) => ed.def(p.type)?.category === 'enemies'); const npc = ed.store.parts.find((p) => ed.def(p.type)?.category === 'characters');
          if (id === 'behaviour' && enemy) ed.setSelection([enemy.id]); if (id === 'motion') ed.setSelection([window.__s1.mover]); if (id === 'talk' && npc) ed.setSelection([npc.id]); ed.ui.openPanel(id); }
        else (0, eval)('(' + src + ')')();
      }, nm, states[nm] ? states[nm].toString() : ''); await sleep(450);
      const a = await ev(() => window.__audit()); n++;
      ok(!a.noTip.length, `${W}: ${nm} icon buttons have tooltips`, a.noTip.join(' | '));
      ok(!a.offscreen.length, `${W}: ${nm} nothing outside the window`, a.offscreen.join(' | '));
      ok(!a.clipped.length, `${W}: ${nm} nothing cut off by its panel`, a.clipped.join(' | '));
      ok(!a.badText.length, `${W}: ${nm} no undefined/null/NaN text`, a.badText.join(' | '));
      ok(!a.barHits.length, `${W}: ${nm} floating bars do not overlap`, a.barHits.join(' | '));
      ok(!a.hintCut, `${W}: ${nm} status hint fits`, a.hintCut);
      if (SHOTS && (W === 1280 || nm === 'base')) await shot(`layout-${W}-${nm.replace(':', '-')}`);
      await pg.keyboard.press('Escape'); await sleep(80);
    }
  }
  await pg.setViewport({ width: 1280, height: 720 }); metrics.layoutStates = n;
  await ev(() => window.__s1.idle());
}

ok(!errors.length, 'no page errors', errors.slice(0, 4).join(' | ')); metrics.pageErrors = errors.length;
await b.close(); srv.close();
log(`\ns1_editor: ${pass} passed, ${fail} failed`);
finish({ name: 's1_editor', status: fail ? 'FAIL' : 'PASS', summary: `${pass} passed, ${fail} failed (${Object.entries(metrics).map(([k, v]) => k + ' ' + v).join(', ')})`, metrics, offenders });
