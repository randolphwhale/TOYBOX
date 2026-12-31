// Checkpoint rewind, every piece (play/rewind.js). For each level: reach a checkpoint, watch the next seconds, wreck the level
// (hits, contacts, signals, pickups, the action key), die, and check that the same seconds play out exactly as before.
// The simulation is deterministic, so anything that did not go back shows up as a different pose, visibility, collider or counter.
//   node dev/qa/rewind.sweep.mjs                 every registered piece, one small level each
//   node dev/qa/rewind.sweep.mjs --shows [text]  showcase levels
//   --only a,b  franchise ids / id prefixes      --shard i/n      --slice  only the slice pieces      --verbose
import { engine, makeWorld, stubInput, setInput, silence, showcases, finish, opt, flag, defMatches, onlyTokens, log } from './lib.mjs';
const S = silence();
const E = await engine();
const F = 1 / 60, WATCH = +opt('watch', 90), CHAOS = +opt('chaos', 150);
const P = (type, id, pos, props = {}, scale = [1, 1, 1]) => ({ type, id, pos, rot: 0, yaw: 0, scale, props });
const r = (v) => Math.round((+v || 0) * 500) / 500;

function look(w) { // everything a player could notice, by entity
  const m = new Map();
  for (const e of w.entities) {
    const o = { x: r(e.pos.x), y: r(e.pos.y), z: r(e.pos.z), yaw: r(Math.sin(e.yaw)), dead: !!(e.dead || e.dying), off: !!e.inactive, got: !!e.collected, hp: r(e.hp) };
    o.col = (e.colliders || []).map((c) => (c.enabled ? 1 : 0) + ':' + r(c.minX) + ',' + r(c.maxY) + ',' + r(c.maxZ)).join(' ');
    if (!e._static && e.object3D) { let h = 0, n = 0; e.object3D.traverseVisible((k) => { if (k.userData?.actorBatch) return; n++; h += k.position.x * 3 + k.position.y * 5 + k.position.z * 7 + k.scale.x * 11 + k.scale.y * 13 + k.quaternion.x * 17 + k.quaternion.w * k.quaternion.w * 19; }); o.meshes = n; o.pose = Math.round(h * 50) / 50; o.shown = !!e.object3D.parent; }
    m.set((e.part?.type || '?') + '#' + (e.id ?? ''), o);
  }
  const g = w.game, sys = { coins: g.coins, keys: g.keys, stars: g.stars, found: g.found, maxHearts: g.maxHearts, sig: JSON.stringify(w.signals.active()), vars: JSON.stringify(w.ctx.rules?.vars?.all?.() || {}),
    ammo: (w.ctx.equipment?.list || []).map((x) => w.ctx.equipment.ammo?.(x) + '/' + w.ctx.equipment.clip?.(x)).join(' '), mana: r(w.ctx.spells?.mana), bag: JSON.stringify(w.ctx._satchelBag || {}), gear: JSON.stringify((w.ctx.equipment?.list || []).map((x) => x && (x.id || x))), deck: JSON.stringify((w.ctx.spells?.deck || []).map((x) => x && (x.id || x))), goals: JSON.stringify((w.ctx.objectives?.list || []).map((x) => x.n)), pow: JSON.stringify([...(w.player?.powerups?.keys?.() || [])]) };
  m.set('@game', sys);
  const p = w.player; m.set('@hero', { x: r(p.pos.x), y: r(p.pos.y), z: r(p.pos.z), state: p.state, hearts: g.hearts });
  return m;
}
function diff(a, b) {
  const out = [];
  for (const [k, v] of a) { const q = b.get(k); if (!q) { out.push(k + ' missing'); continue; } for (const f in v) if (!Object.is(v[f], q[f])) out.push(`${k}.${f} ${String(v[f]).slice(0, 60)} -> ${String(q[f]).slice(0, 60)}`); }
  for (const k of b.keys()) if (!a.has(k)) out.push(k + ' extra');
  return out;
}
const run = (w, n) => { for (let i = 0; i < n; i++) w.update(F); };
const back = (w) => { w.player.dead = false; w._respawnPlayer(); };

function chaos(w, inp) {
  const ents = w.entities.filter((e) => !e._static || e.onPlayerContact); const p = w.player; let k = 0;
  const safe = (f) => { try { f(); } catch (e) { /* the piece's own problem */ } };
  safe(() => w.game.addCoins(7)); safe(() => w.game.addKey()); safe(() => w.game.earnCoins(30));
  for (const ch of ['A', 'B', 'C', 'D']) safe(() => w.signals.set(ch, true));
  for (let i = 0; i < CHAOS; i++) {
    const e = ents[k % Math.max(1, ents.length)];
    if (e && e.alive !== false && i % 10 === 0) {
      k++;
      safe(() => p.teleport ? p.teleport({ x: e.pos.x, y: e.pos.y + 0.6, z: e.pos.z }) : p.pos.set(e.pos.x, e.pos.y + 0.6, e.pos.z));
      if (e.isActor || e.onHit) for (const kind of ['spin', 'pound', 'melee', 'blast']) safe(() => e.onHit?.({ kind, dmg: 3, damage: 3, from: p, dir: new E.THREE.Vector3(1, 0, 0) }, w.ctx));
      safe(() => e.collect?.(w.ctx)); safe(() => e.interact?.(p, w.ctx)); safe(() => e.onInteract?.(p, w.ctx));
      if (i % 30 === 0 && e.isActor) safe(() => e.die?.('poof'));
    }
    inp.action.pressed = i % 12 === 5; inp.action.held = i % 12 < 8 && i % 12 > 4; inp.attack.pressed = i % 17 === 3; inp.jump.pressed = i % 40 === 20; inp.jump.held = i % 40 > 20 && i % 40 < 30;
    inp.move.x = Math.sin(i / 11); inp.move.z = Math.cos(i / 17);
    if (i === 70) for (const ch of ['A', 'C']) safe(() => w.signals.set(ch, false));
    p.iframes = 1; w.game.hearts = w.game.maxHearts;
    w.update(F);
  }
  inp.move.x = inp.move.z = 0; for (const b of ['action', 'attack', 'jump']) inp[b].pressed = inp[b].held = false;
}
async function probe(level) {
  const w = await makeWorld({ ...structuredClone(level), settings: { ...level.settings, onDeath: 'checkpoint', timeLimit: 0 } });
  const inp = stubInput(); setInput(w, inp);
  try {
    for (const e of w.entities) if (e.isWaypost) e.activate(); // what he knows of the map stays when he dies, so it is found before the checkpoint
    run(w, 40);
    if (w.player.dead) return { skip: 'dead at start' };
    if (w.game.finished) return { skip: 'won at start' };
    w.game.setCheckpoint(w.player.pos.clone(), w.player.yaw); run(w, 1);
    if (!w.rewind.ready) return { skip: 'no image' };
    const st0 = w.rewind.stats.ms, objs = w.rewind.stats.objects;
    back(w); const a0 = look(w); run(w, WATCH); const a1 = look(w);
    if (w.game.finished) return { skip: 'wins by itself' };
    const reached = w.rewind.reached, keep = w.game.checkpoint, prev = [...w.game._cpPrev]; w.rewind.reached = () => {}; // a second checkpoint touched on the way does not count here
    chaos(w, inp); w.rewind.reached = reached; w.game.checkpoint = keep; w.game._cpPrev = prev;
    w.game.finished = w.finished = false;
    back(w); const b0 = look(w); run(w, WATCH); const b1 = look(w);
    const d0 = diff(a0, b0), d1 = d0.length ? [] : diff(a1, b1);
    return { d0, d1, ms: st0, apply: w.rewind.stats.applyMs, objs };
  } finally { try { w.dispose(); } catch (e) { /* ignore */ } }
}
const jobs = [];
if (flag('shows')) for (const s of await showcases()) jobs.push([s.key, s.level]);
else {
  const toks = onlyTokens(); let defs = E.registry.allDefs();
  if (flag('slice')) defs = defs.filter((d) => E.registry.toypackOf(d.id));
  for (const d of defs) if (defMatches(d, toks) && !['start', 'goal_star'].includes(d.id)) {
    const sz = Array.isArray(d.size) ? d.size : [2, 2, 2], props = {};
    for (const k in d.props || {}) if (d.props[k]?.default !== undefined) props[k] = structuredClone(d.props[k].default);
    if (d.id === 'bonus_star') props.$dies = 'back'; // a star saves progress when it is taken (play/rewind.js, save), unless it says this
    jobs.push([d.id, { version: 1, name: 'rw-' + d.id, settings: { killY: -60 }, ext: {}, parts: [P('block', 'floor', [0, -1, 0], {}, [80, 1, 80]), P('start', 's', [0, 0, 0]), P(d.id, 'it', [Math.max(5, sz[0] / 2 + 3), 0, 0], props), P('coin', 'c', [-4, 0, 0])] }]);
  }
}
const [si, sn] = (opt('shard', '0/1') + '').split('/').map(Number); const bad = [], notes = []; let ok = 0, skipped = 0, maxMs = 0, maxAp = 0;
for (let i = si; i < jobs.length; i += sn) {
  const [id, level] = jobs[i]; let q; S.errs.length = 0;
  try { q = await probe(level); } catch (e) { q = { d0: ['threw ' + (e.stack || e).toString().split('\n').slice(0, 3).join(' | ')], d1: [] }; }
  const errs = S.errs.filter((x) => x.includes('[rewind]'));
  if (q.skip) { skipped++; notes.push(id + ': ' + q.skip); continue; }
  maxMs = Math.max(maxMs, q.ms || 0); maxAp = Math.max(maxAp, q.apply || 0);
  if (q.d0.length || q.d1.length || errs.length) { bad.push(id); log(`${id}: ${errs.length ? 'ERR ' + errs[0].slice(0, 200) + ' ' : ''}${q.d0.length ? 'AT ONCE ' : 'LATER '}` + [...q.d0, ...q.d1].slice(0, flag('verbose') ? 40 : 4).join(' ; ')); } else ok++;
}
finish({ name: 'rewind.sweep', status: bad.length ? 'FAIL' : 'PASS', summary: `${ok} went back exactly, ${bad.length} did not, ${skipped} skipped; record ${maxMs.toFixed(1)} ms, rewind ${maxAp.toFixed(1)} ms at most`, metrics: { ok, bad: bad.length, skipped }, offenders: bad, notes });
process.exit(process.exitCode || 0);
