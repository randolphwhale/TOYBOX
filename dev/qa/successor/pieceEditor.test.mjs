// Every piece of the successor's toysets in the real editor: placed, moved, turned, resized, copied, undone all the way, redone, saved and
// opened again. Nothing may throw, undo must give back exactly the level before, and saving must keep the piece as it was.
//   node dev/qa/successor/pieceEditor.test.mjs [--dist <folder>] [--only=coin,tree]
import { openApp, onlyTokens, finish, log, sleep } from '../lib.mjs';
const { pg, errors, close } = await openApp(process.env.QA_DIST, { width: 1280, height: 720 });
let bad = 0, n = 0; const toks = onlyTokens();
try {
  const ids = await pg.evaluate(async (toks) => {
    document.querySelectorAll('button').forEach((x) => { if (/Got it/.test(x.textContent)) x.click(); });
    const R = app.editor.registry; await R.ensureAll?.(); return R.allDefs().filter((d) => R.toypackOf(d.id) && !d.hidden && (!toks?.length || toks.some((t) => d.id.includes(t)))).map((d) => d.id);
  }, toks);
  for (let i = 0; i < ids.length; i += 12) {
    const out = await pg.evaluate(async (ids) => {
      const ed = app.editor, res = [], keep = () => JSON.stringify(ed.store.getLevel().parts), seen = console.error; let said = null; console.error = (...a) => { said ??= a.map((x) => x?.message || String(x)).join(' ').slice(0, 200); };
      try {
        for (const id of ids) {
          const fail = []; said = null;
          try {
            ed.setTool('select'); ed.replaceLevel({ version: 1, name: 'rules', settings: { sky: 'day', killY: -40 }, parts: [{ id: 'g', type: 'terrain_block', pos: [0, -1, 0], rot: 0, yaw: 0, scale: [4, 1, 4], props: {} }] }, 'test');
            const def = ed.registry.getDef(id), before = keep(), h0 = 0; ed.history.undoStack.length = 0; // it keeps 200 steps at most
            const [made] = ed.addParts([{ type: id, pos: [0, 0, 0], rot: 0, yaw: 0, scale: [1, 1, 1], props: {} }], 'Place'), p = { id: made?.id ?? made }; if (!made) { fail.push('was not placed'); } else {
              const part = () => ed.store.getLevel().parts.find((x) => x.id === p.id);
              ed.setSelection([p.id]); if (!ed.scene3d.entries.get(p.id)?.model) fail.push('has no model');
              const a = JSON.stringify(part()); ed.rotateSel(1); if (JSON.stringify(part()) === a && def.scaleMode !== 'xyz') fail.push('did not turn');
              if (def.scaleMode && def.scaleMode !== 'none') { const s = JSON.stringify(part().scale); ed.scaleSelectionBy(1.5); if (JSON.stringify(part().scale) === s) fail.push('did not resize'); }
              const n0 = ed.store.getLevel().parts.length; ed.duplicate(); const n1 = ed.store.getLevel().parts.length; if (n1 !== n0 + 1 && !/^(start|sky_controller|home_plot)$/.test(id)) fail.push(`a copy made ${n1 - n0} pieces`);
              const after = keep(), json = JSON.stringify(ed.store.getLevel()); let steps = 0; while (ed.history.undoStack.length > h0 && steps++ < 20) ed.undo();
              if (keep() !== before) fail.push('undo does not give the level back'); while (steps-- > 0) ed.redo(); if (keep() !== after) fail.push('redo does not repeat it');
              ed.replaceLevel(JSON.parse(json), 'open again'); if (keep() !== after) fail.push('saving and opening changed it');
            }
          } catch (e) { fail.push('threw ' + (e.stack || e).toString().split('\n').slice(0, 2).join(' ')); }
          if (said) fail.push('said: ' + said); res.push([id, fail]);
        }
      } finally { console.error = seen; }
      return res;
    }, ids.slice(i, i + 12));
    for (const [id, fail] of out) { n++; if (fail.length) { bad++; log(`FAIL ${id}: ${fail.join('; ')}`); } }
    if (errors.length) { bad++; log('FAIL page error near ' + ids[i] + ': ' + String(errors.splice(0)[0]).slice(0, 200)); } await sleep(30);
  }
} finally { await close(); }
finish({ name: 'pieceEditor', status: bad || !n ? 'FAIL' : 'PASS', summary: `${n} pieces placed, turned, resized, copied, undone, redone and saved, ${bad} with a fault` });
process.exit(process.exitCode || 0);
