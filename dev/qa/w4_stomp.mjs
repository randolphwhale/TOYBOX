// Wave 4 stream w4_stomp: headless checks for the stomp franchise expansion.
//   1. parity counts (PLAN3 section 5) printed as a table; 2. every new stomp def builds (scale 1) with no throw / NaN;
//   3. every clockwork enemy plays 6 s in a World with no error and is DETERMINISTIC (two runs, same poses at the same times);
//   4. every stomp showcase builds a World and runs 5 s with no error.
// Usage: node dev/qa/w4_stomp.mjs [--verbose]
import { engine, makeWorld, silence, log, flag, finish } from './lib.mjs';

const E = await engine();
const fr = (await import('../../src/franchises/stomp/index.js')).default;
const res = { fails: [] };
const fail = (m) => { res.fails.push(m); log('FAIL ' + m); };
const defs = fr.defs;
const by = (pred) => defs.filter((d) => !d.hidden && pred(d));
const counts = {
  shapes: by((d) => d.shape).length,
  landDecor: by((d) => d.category === 'land' && !d.shape).length,
  enemies: by((d) => d.category === 'enemies' && !d.isBoss && !/miniboss|boss/.test((d.tags || []).join(' '))).length,
  clockwork: by((d) => d.clockwork).length,
  bosses: by((d) => d.isBoss || (d.tags || []).includes('boss')).length,
  mechanisms: by((d) => d.category === 'contraptions').length,
  items: by((d) => d.category === 'items' && !d.npc).length,
  rides: by((d) => d.category === 'mounts' || d.category === 'vehicles').length,
  kartPieces: by((d) => (d.tags || []).includes('kart track')).length,
  npcs: by((d) => d.npc).length,
  explore: by((d) => (d.tags || []).includes('exploration')).length,
  suits: by((d) => (d.tags || []).includes('power suit')).length,
  showcases: (typeof fr.showcase === 'function' ? [].concat(fr.showcase()) : []).length + (fr.showcases ? [].concat(typeof fr.showcases === 'function' ? fr.showcases() : fr.showcases).length : 0),
};
log('stomp parity: ' + Object.entries(counts).map(([k, v]) => k + '=' + v).join('  '));

// 2. builds
const s = silence(); let built = 0;
try {
  for (const d of defs) {
    if (!d.buildMesh) continue;
    const part = { id: 'q', type: d.id, pos: [0, 0, 0], rot: 0, yaw: 0, scale: [1, 1, 1], props: Object.fromEntries(Object.entries(d.props || {}).map(([k, p]) => [k, p?.default])) };
    try { const o = d.buildMesh(part, E.kit); if (!o?.isObject3D) fail('build ' + d.id + ': no Object3D'); else { let bad = false; o.traverse((m) => { const a = m.geometry?.attributes?.position?.array; if (a) for (let i = 0; i < a.length; i++) if (!Number.isFinite(a[i])) { bad = true; break; } }); if (bad) fail('build ' + d.id + ': NaN vertex'); built++; } }
    catch (e) { fail('build ' + d.id + ': ' + e.message); }
  }
} finally { s.restore(); }
log('built ' + built + ' meshes');

// 3. clockwork determinism
const errs = []; const oe = console.error; console.error = (...a) => { errs.push(a.map(String).join(' ').slice(0, 200)); };
async function poses(type, props = {}, secs = 6) {
  const level = { version: 1, name: 'cw', settings: { sky: 'day', killY: -30, noBatch: true }, parts: [
    { id: 'g', type: 'ground_slab', pos: [0, 0, 0], rot: 0, yaw: 0, scale: [8, 1, 8], props: {} },
    { id: 's', type: 'start', pos: [0, 1, -20], rot: 0, yaw: 0, scale: [1, 1, 1], props: {} },
    { id: 'e', type, pos: [0, type === '__none' ? 6 : type === '__none' ? 2 : 1, 0], rot: 0, yaw: 0, scale: [1, 1, 1], props } ] };
  const w = await makeWorld(level, { noBatch: true }); const out = [];
  for (let f = 0; f < secs * 60; f++) { w.update(1 / 60); if (f % 30 === 29) { const e = w.entities.find((x) => x.part?.type === type); out.push(e ? [e.pos.x, e.pos.y, e.pos.z].map((v) => Math.round(v * 1000) / 1000).join(',') : 'gone'); } }
  try { w.dispose?.(); } catch (e) {}
  return out;
}
for (const d of defs.filter((x) => x.clockwork)) {
  errs.length = 0;
  const a = await poses(d.id), b = await poses(d.id);
  if (errs.length) fail('play ' + d.id + ': ' + errs[0]);
  if (d.id !== '__none' && a.join('|') !== b.join('|')) fail('determinism ' + d.id);
  const moved = new Set(a).size; if (flag('verbose')) log(d.id + ' poses ' + moved + ' distinct: ' + a.slice(0, 4).join(' '));
}
// 3b. every other placeable def plays 2 s next to the hero (no throw / console error)
for (const d of defs.filter((x) => !x.clockwork && !x.hidden && x.create && !x.shape)) {
  errs.length = 0;
  try { await poses(d.id, {}, 2); } catch (e) { errs.push(e.message); }
  if (errs.length) fail('play ' + d.id + ': ' + errs[0]);
}
console.error = oe;

// 4. showcases
const shows = [].concat(typeof fr.showcase === 'function' ? fr.showcase() : fr.showcase || [], fr.showcases ? [].concat(typeof fr.showcases === 'function' ? fr.showcases() : fr.showcases) : []);
for (const lvl of shows) {
  errs.length = 0; console.error = (...a) => { errs.push(a.map(String).join(' ').slice(0, 200)); };
  try { const { ensureKits } = await import('../../src/kits/load.js'); await ensureKits(lvl); const w = await makeWorld(lvl, { noBatch: true }); for (let f = 0; f < 300; f++) w.update(1 / 60); log('showcase ' + lvl.name + ': ' + w.entities.length + ' entities, ' + errs.length + ' errors'); if (errs.length) fail('showcase ' + lvl.name + ': ' + errs[0]); w.dispose?.(); }
  catch (e) { fail('showcase ' + lvl.name + ': ' + e.message); }
  console.error = oe;
}
for (const f of res.fails) log('  FAIL ' + f);
finish({ name: 'w4_stomp', status: res.fails.length ? 'FAIL' : 'PASS', summary: res.fails.length + ' failures; ' + Object.entries(counts).map(([k, v]) => k + '=' + v).join(' '), offenders: res.fails, metrics: counts });
