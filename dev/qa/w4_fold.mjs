// Wave 4 stream w4_fold: headless checks for the Paperfold (fold) franchise layer.
//  1. every new fold def builds a mesh and survives 6 s of play next to the hero (no throw, no console error)
//  2. clockwork determinism: two runs give the same positions at t = 4 s
//  3. roster coverage: >= 10 clockwork types, every size class, >= 9 distinct roles, no (pattern, role) pair twice
//  4. parity counts (printed): enemies, clockwork, bosses, mechanisms, items, rides, land/shapes, townsfolk, suits, showcases
// Usage: node dev/qa/w4_fold.mjs [--json] [filter]
import { engine, makeWorld, silence, seedRandom, finish, flag, log, FILTER } from './lib.mjs';

const E = await engine();
const fr = (await import('../../src/franchises/fold/index.js')).default;
const defs = fr.defs;
const offenders = [], notes = [];
const NEW_PREFIX = /^fold_(cw_|paper_tiger|crease_golem|blotter|bookworm|empress_kirigami|kt_|shape_|w4_|crease_panel|popup_spread|flat_lane|ink_easel|wetdry|fuse_wall|tape_line|staple_rungs|dot_panel|guillotine|ink_refill|bone_folder|flat_charm|popup_card|matchbook|eraser_nub|royal_seal|blotting|suit_|vh_|npc_|desk_|quill|deco_|lady_vellum|tuck_tab|postmistress|smudge)|^mv_fold_/;
const fresh = defs.filter((d) => NEW_PREFIX.test(d.id) && !d.hidden && (!FILTER || d.id.includes(FILTER)));

function level(parts) { return { version: 1, name: 'w4 fold probe', settings: { sky: 'day', killY: -40 }, parts: [{ id: 'g', type: 'ground_slab', pos: [0, 0, 0], scale: [6, 1, 6], props: {} }, { id: 's', type: 'start', pos: [0, 1, -10], props: {} }, ...parts] }; }
async function run(parts, secs, sample) {
  const q = silence(); const rs = seedRandom(7); let w, out = {};
  try { w = await makeWorld(level(parts), { scene: false }); for (let f = 0; f < secs * 60; f++) { w.update(1 / 60); if (sample && f === sample * 60) out.snap = w.entities.filter((e) => e.part?.id?.startsWith?.('p')).map((e) => e.pos.toArray().map((v) => Math.round(v * 100) / 100).join(',')); } out.n = w.entities.length; }
  catch (e) { out.throw = String(e?.stack || e).slice(0, 300); }
  finally { try { w?.dispose(); } catch (e) {} q.restore(); rs(); }
  out.errors = q.errs.slice(0, 2); return out;
}

// 1 + 2
let built = 0;
for (const d of fresh) {
  try { const m = d.buildMesh?.({ type: d.id, props: {}, scale: [1, 1, 1] }, E.kit); if (!m) offenders.push(d.id + ': buildMesh returned nothing'); else built++; } catch (e) { offenders.push(d.id + ': buildMesh threw ' + String(e).slice(0, 120)); continue; }
  if (!d.create || d.category === 'vehicles') continue;
  const r = await run([{ id: 'p1', type: d.id, pos: [0, 1, 0], props: {} }], 6, d.clockwork ? 4 : 0);
  if (r.throw) offenders.push(d.id + ': play threw ' + r.throw);
  else if (r.errors.length) offenders.push(d.id + ': console error ' + String(r.errors[0]).slice(0, 160));
  if (d.clockwork && !r.throw) { const r2 = await run([{ id: 'p1', type: d.id, pos: [0, 1, 0], props: {} }], 4.1, 4); if (JSON.stringify(r.snap) !== JSON.stringify(r2.snap)) offenders.push(d.id + ': clockwork not deterministic ' + r.snap + ' vs ' + r2.snap); }
}
// 3
const cw = defs.filter((d) => d.clockwork && d.course);
const sizes = new Set(cw.map((d) => d.course.size)), roles = new Set(cw.map((d) => d.course.role)), pairs = new Set();
for (const d of cw) { const k = d.course.pattern + '|' + d.course.role; if (pairs.has(k)) offenders.push('duplicate pattern+role ' + k); pairs.add(k); }
if (cw.length < 10) offenders.push(`only ${cw.length} clockwork types (need 10)`);
for (const s of ['tiny', 'normal', 'large', 'giant']) if (!sizes.has(s)) offenders.push('no ' + s + ' clockwork enemy');
if (roles.size < 9) offenders.push(`only ${roles.size} course roles (need 9)`);
// 4
const vis = defs.filter((d) => !d.hidden);
const cat = (c) => vis.filter((d) => d.category === c).length;
const bosses = vis.filter((d) => d.category === 'enemies' && /boss/.test((d.tags || []).join(' ')));
const counts = { defs: vis.length, enemies: cat('enemies') - bosses.length, clockwork: cw.length, bosses: bosses.length, mechanisms: cat('contraptions'), items: cat('items') + cat('powerups'), land: cat('land'), rides: cat('mounts') + cat('vehicles'), roles: roles.size };
log('fold counts ' + JSON.stringify(counts));
finish({ name: 'w4_fold', status: offenders.length ? 'FAIL' : 'PASS', summary: `${fresh.length} new defs (${built} meshes), ${cw.length} clockwork, ${roles.size} roles, ${offenders.length} offenders`, metrics: counts, offenders, notes });
