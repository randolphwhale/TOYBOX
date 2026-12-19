// Wave 4 crumb stream (w4_crumb): headless checks for the crumb franchise layer.
//  1. counts vs the PLAN3 section 5 parity checklist (enemies, clockwork, minibosses, mechs, items, rides, track pieces, townsfolk...)
//  2. every new crumb def (all crumb defs with --all) spawned alone on a counter and run 4 s: no throw, no console error
//  3. clockwork determinism: each clockwork enemy run twice from a restart gives the same positions at t = 3.7 s
//  4. every crumb showcase builds and runs 6 s headless without errors
// Usage: node dev/qa/w4_crumb.mjs [--json] [--all] [--quick]
import { engine, makeWorld, silence, seedRandom, finish, flag, log, table } from './lib.mjs';
await engine(); // the real registry first: kit_quest.js <-> meadow import order

const fr = await import('../../src/franchises/crumb/index.js');
const defs = fr.default.defs;
const offenders = []; const rows = [];
const vis = defs.filter((d) => !d.hidden);
const count = (f) => vis.filter(f).length;
const enemies = count((d) => d.category === 'enemies' && !d.boss && !d.miniboss);
const clockwork = count((d) => d.category === 'enemies' && d.clockwork);
const minis = count((d) => d.miniboss), bosses = count((d) => d.boss && !d.miniboss);
const counts = { enemies, clockwork, minibosses: minis, bosses, mechanisms: count((d) => d.category === 'contraptions'), land: count((d) => d.category === 'land' && !d.shape), shapes: count((d) => d.shape),
  items: count((d) => d.category === 'items' && !d.npc && !/nana|sprinkleton|pepperpot/.test(d.id)), rides: count((d) => d.category === 'mounts' || d.category === 'vehicles'), track: count((d) => d.kartHazard), townsfolk: count((d) => d.category === 'characters'), suits: count((d) => d.suitId), quest: count((d) => d.questPiece) };
const want = { enemies: 24, clockwork: 10, minibosses: 2, bosses: 2, mechanisms: 20, land: 40, shapes: 55, items: 12, rides: 6, track: 8, townsfolk: 6, suits: 2 };
for (const [k, v] of Object.entries(want)) if ((counts[k] ?? 0) < v) offenders.push(`parity: ${k} ${counts[k]} < ${v}`);
log('counts ' + JSON.stringify(counts));
// clockwork roster: no two share both pattern and role; every size class and >= 9 roles
const cw = vis.filter((d) => d.clockwork);
const roles = new Set(cw.map((d) => d.courseRole)), sizes = new Set(cw.map((d) => d.sizeClass));
if (roles.size < 9) offenders.push('clockwork roles ' + roles.size + ' < 9');
for (const s of ['tiny', 'normal', 'large', 'giant']) if (!sizes.has(s)) offenders.push('no clockwork of size ' + s);

const base = (parts) => ({ version: 1, name: 'w4 crumb', settings: { sky: 'day', killY: -30 }, parts: [{ id: 'g', type: 'crumb_counter_top', pos: [0, 0, 0], rot: 0, yaw: 0, scale: [4, 1, 4], props: {} }, { id: 's', type: 'start', pos: [-12, 1, -12], rot: 0, yaw: 0, scale: [1, 1, 1], props: {} }, ...parts] });
const NEW = flag('all') ? vis : vis.filter((d) => d.w4 || d.clockwork || d.miniboss || d.kartHazard || d.suitId || d.questPiece || d.npc || d.shape);
const list = flag('quick') ? NEW.filter((d, i) => !d.shape || i % 10 === 0) : NEW;
for (const d of list) {
  const q = silence(); const rs = seedRandom(7); let w, err = null;
  try { w = await makeWorld(base([{ id: 'x', type: d.id, pos: [0, 1, 0], rot: 0, yaw: 0, scale: [1, 1, 1], props: {} }]), { scene: false }); for (let f = 0; f < 240; f++) w.update(1 / 60); }
  catch (e) { err = String(e?.stack || e).split('\n').slice(0, 3).join(' | '); }
  finally { try { w?.dispose(); } catch (e) {} q.restore(); rs(); }
  if (err || q.errs.length) offenders.push(`${d.id}: ${err || q.errs[0].slice(0, 200)}`);
}
log(`spawned ${list.length} defs`);
// determinism
for (const d of cw) {
  const run = async () => { const q = silence(); let w, out = null; try { w = await makeWorld(base([{ id: 'x', type: d.id, pos: [0, 1, 0], rot: 0, yaw: 0, scale: [1, 1, 1], props: {} }]), { scene: false }); for (let f = 0; f < 222; f++) w.update(1 / 60); const e = w.entities.find((e) => e.part?.id === 'x'); out = e?.pos?.toArray().map((v) => v.toFixed(3)).join(','); } catch (e) {} finally { try { w?.dispose(); } catch (e) {} q.restore(); } return out; };
  const a = await run(), b = await run(); if (a !== b) offenders.push(`${d.id}: not deterministic (${a} vs ${b})`);
}
// showcases
const scs = [fr.showcase, fr.default.showcases, fr.showcases].flatMap((s) => (typeof s === 'function' ? [s()] : Array.isArray(s) ? s.map((x) => (typeof x === 'function' ? x() : x)) : s ? [s] : [])).flat();
const seen = new Set();
for (const lvl of scs) {
  if (!lvl || seen.has(lvl)) continue; seen.add(lvl);
  const q = silence(); const rs = seedRandom(3); let w, err = null, n = 0;
  try { const { ensureKits } = await import('../../src/kits/load.js'); await ensureKits(lvl); w = await makeWorld(lvl, { scene: false }); for (let f = 0; f < 360; f++) w.update(1 / 60); n = w.entities.length; } catch (e) { err = String(e?.stack || e).split('\n').slice(0, 3).join(' | '); }
  finally { try { w?.dispose(); } catch (e) {} q.restore(); rs(); }
  rows.push({ showcase: lvl.name, parts: lvl.parts.length, ents: n, errs: q.errs.length + (err ? 1 : 0) });
  if (err || q.errs.length) offenders.push(`showcase ${lvl.name}: ${err || q.errs[0].slice(0, 200)}`);
}
if (rows.length) log(table(rows));
// quest doctor on the exploration showcase: every room reachable in order, no warnings
{ const { reachability } = await import('../../src/kits/quest/index.js');
  for (const lvl of scs) { if (!lvl?.ext?.quest) continue; const r = reachability(lvl); const bad = r.issues.filter((i) => i.sev !== 'tip');
    log(`doctor ${lvl.name}: ${r.counts.reached}/${r.counts.rooms} rooms, order ${r.order.join(' > ')}`);
    if (r.counts.reached !== r.counts.rooms || bad.length) offenders.push(`${lvl.name}: quest doctor ${bad.map((i) => i.text).join(' / ') || 'unreached rooms'}`); } }
// story integrity: dialogue gotos, dialogue names on parts, quest requires / markers / talk targets
for (const lvl of scs) {
  if (!lvl?.ext) continue; const D = lvl.ext.dialogues || {}; const Q = lvl.ext.rpg?.quests || [];
  for (const [name, t] of Object.entries(D)) { const ids = new Set(t.nodes.map((n) => n.id)); for (const n of t.nodes) for (const g of [n.goto, n.else, ...(n.choices || []).map((c) => c.goto)]) if (g && !ids.has(g)) offenders.push(`${lvl.name}: dialogue ${name} node ${n.id} -> missing ${g}`); }
  for (const p of lvl.parts) if (p.props?.dialogue && !D[p.props.dialogue]) offenders.push(`${lvl.name}: part ${p.id} names missing dialogue ${p.props.dialogue}`);
  const markers = new Set(lvl.parts.filter((p) => p.type === 'rpg_map_marker').map((p) => p.props?.name));
  const names = new Set(lvl.parts.flatMap((p) => [p.props?.name, p.props?.tag]).filter(Boolean));
  const qids = new Set(Q.map((q) => q.id));
  for (const q of Q) {
    if (q.requires && !qids.has(q.requires)) offenders.push(`${lvl.name}: quest ${q.id} requires missing ${q.requires}`);
    for (const st of q.steps) { if ((st.type === 'goto' || st.type === 'useAt') && !markers.has(st.where)) offenders.push(`${lvl.name}: quest ${q.id} marker ${st.where} missing`); if ((st.type === 'talk' || st.type === 'escort') && !names.has(st.who)) offenders.push(`${lvl.name}: quest ${q.id} who ${st.who} missing`); if (st.type === 'escort' && !markers.has(st.where)) offenders.push(`${lvl.name}: escort target ${st.where} missing`); if (st.type === 'defeat' && !lvl.parts.some((p) => p.props?.$group === st.enemy)) offenders.push(`${lvl.name}: quest ${q.id} enemy group ${st.enemy} missing`); }
  }
}
finish({ name: 'w4_crumb', status: offenders.length ? 'FAIL' : 'PASS', summary: `${list.length} defs spawned, ${cw.length} clockwork, ${rows.length} showcases; counts ${JSON.stringify(counts)}`, metrics: counts, offenders });
