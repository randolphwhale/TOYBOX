// Every piece of the successor, wrecked and followed by a death, once with its own kind staying as it is while the rest goes back, and once the
// other way round (play/stays.js). What stays is there, or gone, as it was; what goes back is back; nothing is half there; no errors.
//   node dev/qa/successor/comeBack.sweep.test.mjs [1/3] [--only=id,id] [--verbose]        two minutes, or a third of that for each part
import { engine, makeWorld, stubInput, setInput, silence, finish, flag, opt, log } from '../lib.mjs';
import { GROUP_IDS, groupOf } from '../../../src/play/deathRule.js';
const E = await engine(), S = silence(), fails = []; let n = 0; const only = String(opt('only', '') || '').split(',').filter(Boolean);
const P = (type, id, pos, props = {}, scale = [1, 1, 1]) => ({ type, id, pos, rot: 0, yaw: 0, scale, props });
const [part, of] = (process.argv.slice(2).find((a) => /^\d+\/\d+$/.test(a)) || "1/1").split("/").map(Number);
const defaults = (d) => { const o = {}; for (const k in d.props || {}) if (d.props[k]?.default !== undefined) o[k] = structuredClone(d.props[k].default); return o; };
const COMPANY = ['coin', 'key', 'enemy_walker', 'wooden_crate', 'switch', 'gear_bow'];
const safe = (f) => { try { return f(); } catch (e) { return null; } };
for (const d of E.registry.allDefs().filter((x) => !x.hidden && E.registry.toypackOf(x.id) && (!only.length || only.includes(x.id))).filter((x, i) => i % of === part - 1)) for (const own of ['stay', 'back']) {
  const mine = groupOf(d), rule = Object.fromEntries(GROUP_IDS.map((k) => [k, (k === mine) === (own === 'stay') ? 'stay' : 'back'])), bad = (why) => fails.push(`${d.id}, its kind ${own === 'stay' ? 'stays' : 'goes back'}: ${why}`); n++;
  const parts = [P('block', 'floor', [0, -1, 0], {}, [120, 1, 120]), P('start', 's', [0, 0, 0]), ...COMPANY.map((t, i) => P(t, 'x' + i, [-12 + i * 4, 0, 14], defaults(E.registry.getDef(t)))), P(d.id, 'me', [0, 0, -9], defaults(d))].filter((p, i, a) => p.type !== 'start' || i === a.findIndex((q) => q.type === 'start'));
  S.errs.length = 0; let w; try { w = await makeWorld({ version: 1, name: 'sweep', settings: { killY: -40, comeBack: rule }, ext: {}, parts }); } catch (e) { bad('no world: ' + e.message); continue; }
  const inp = stubInput(); setInput(w, inp); const run = (k) => { for (let i = 0; i < k; i++) { inp.clearEdges?.(); w.update(1 / 60); } };
  try {
    run(30); if (w.player.dead || w.game.finished) continue; w.player.teleport({ x: 0, y: 0.05, z: 4 }); run(5); w.game.setCheckpoint(w.player.pos.clone(), 0); run(1); if (!w.rewind.ready) { bad('nothing recorded'); continue; }
    w.rewind.reached = w.rewind.save = () => {}; const before = w.entities.slice(); // a second checkpoint touched, or a star taken, on the way does not count here
    for (let death = 1; death <= 2; death++) {
      const hits = w.entities.filter((e) => e.part?.id && e.alive !== false && !['floor', 's'].includes(e.part.id));
      for (const e of hits) { w.player.iframes = 9; safe(() => w.player.teleport({ x: e.pos.x, y: e.pos.y + 0.6, z: e.pos.z })); for (const kind of ['spin', 'pound', 'melee', 'blast']) safe(() => e.onHit?.({ kind, dmg: 3, damage: 3, from: w.player }, w.ctx)); safe(() => e.collect?.(w.ctx)); if (e.isActor && !e.isProp) safe(() => e.die?.('poof')); run(3); }
      safe(() => w.signals.set('A', death === 1)); run(100); if (w.game.finished) { w.game.finished = w.finished = false; }
      if (w.player.mounted) safe(() => w.player.dismount?.(true)); w.game.checkpoint ||= { pos: w.player.pos.clone(), yaw: 0 };
      const now = new Map(before.map((e) => [e, e.alive !== false])), at = new Map(before.map((e) => [e, e.pos?.clone()])), mark = S.errs.length;
      w.player.dead = true; w._respawnPlayer();
      const stays = w.rewind.stays;
      for (const e of before) { const live = e.alive !== false, want = stays.keeps(e) ? now.get(e) : true; if (live !== want) bad(`${e.part.type} is ${live ? 'there' : 'gone'} after death ${death}`); else if (live && stays.keeps(e) && !e.mover && e.pos && at.get(e).distanceTo(e.pos) > 0.6) bad(`${e.part.type} moved ${at.get(e).distanceTo(e.pos).toFixed(1)} m`); }
      for (const e of w.entities) { if (e.alive === false) bad(`${e.part?.type} is gone but still listed`); else if (e.object3D && !e.object3D.parent && !e._batched) bad(`${e.part?.type} is not drawn`); else if (e.colliders?.some((c) => c.removed || !w.col.all.has(c))) bad(`${e.part?.type} has lost its solid shape`); }
      if (new Set(w.entities).size !== w.entities.length) bad('something is listed twice'); for (const c of w.col.all) if (c.owner?.part && c.owner.alive === false) { bad(`${c.owner.part.type} is gone but still solid`); break; }
      run(60); const err = S.errs.slice(mark)[0]; if (err) bad('error: ' + String(err).slice(0, 220)); if (Math.abs(w.player.pos.y) > 30 || !Number.isFinite(w.player.pos.x)) bad('the hero is lost');
    }
  } catch (e) { bad('threw ' + (e.stack || e).toString().split('\n').slice(0, 3).join(' | ')); } finally { safe(() => w.dispose()); }
  if (flag('verbose')) log(d.id, own);
}
S.restore?.();
finish({ name: 'comeBackSweep', status: fails.length ? 'FAIL' : 'PASS', summary: `${n} runs, ${fails.length} faults`, metrics: { runs: n }, offenders: [...new Set(fails)], notes: [] });
