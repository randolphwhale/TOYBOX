// Stream 0D. Level compatibility snapshot (PLAN3 6): every showcase (specials + franchise) is built headless and run 5 s at
// 60 fps with no input and Math.random seeded; then entity counts per type and positions (part id -> pos, 0.01 m) are
// snapshotted. The first run (or --update) writes dev/qa/snapshots/level.compat.json; later runs diff against it:
//   FAIL  a showcase now throws / has console errors, entity type counts changed, or a level-placed entity moved > 0.5 m
//   Baseline runs build every level three times: entity ids / types that differ between those seeded runs are stored as
//   noisy (non-deterministic today: performance.now / module state) and ignored by later diffs. --self re-checks it.
// Usage: node dev/qa/level.compat.mjs [--json] [filter] [--update] [--self] [--secs 5]
import path from 'path';
import { showcases, makeWorld, silence, seedRandom, finish, flag, opt, log, FILTER, table, readJSON, writeJSON, QA_DIR } from './lib.mjs';

const SNAP = path.join(QA_DIR, 'snapshots/level.compat.json');
const SECS = +opt('secs', 5), MOVE_TOL = 0.5;

async function snapshot(sc) {
  const rs = seedRandom(1234); const q = silence(); let w, out;
  try {
    w = await makeWorld(sc.level, { scene: false });
    for (let f = 0; f < SECS * 60; f++) w.update(1 / 60);
    const counts = {}, pos = {};
    for (const e of w.entities) {
      const t = e.part?.type || '?'; counts[t] = (counts[t] || 0) + 1;
      if (e.part?.id != null && !e.part.spawned && e.pos) pos[e.part.id] = [t, ...e.pos.toArray().map((v) => Math.round(v * 100) / 100)];
    }
    const p = w.ctx.player;
    out = { n: w.entities.length, colliders: w.col.all.size, counts, pos, player: p?.pos ? p.pos.toArray().map((v) => Math.round(v * 100) / 100) : null, errors: q.errs.length, firstError: q.errs[0]?.slice(0, 160) };
  } catch (e) { out = { throw: String(e?.stack || e).slice(0, 200), errors: q.errs.length + 1 }; }
  finally { try { w?.dispose(); } catch (e) {} q.restore(); rs(); }
  return out;
}
function noisyIds(a, b) { const out = []; for (const id in a.pos || {}) { const p0 = a.pos[id], p1 = b.pos?.[id]; if (!p1 || Math.hypot(p1[1] - p0[1], p1[2] - p0[2], p1[3] - p0[3]) > MOVE_TOL) out.push(id); } return out; }
function diff(a, b) {
  const issues = [];
  if (b.throw) return [`throws: ${b.throw}`];
  if (b.errors && !a.errors) issues.push(`${b.errors} console errors (${b.firstError})`);
  const nt = new Set(a.noisyTypes || []);
  for (const t of new Set([...Object.keys(a.counts || {}), ...Object.keys(b.counts || {})])) if (!nt.has(t) && (a.counts?.[t] || 0) !== (b.counts?.[t] || 0)) issues.push(`count ${t} ${a.counts?.[t] || 0} -> ${b.counts?.[t] || 0}`);
  let moved = 0, worst = null; const noisy = new Set(a.noisy || []);
  for (const id in a.pos || {}) {
    if (noisy.has(id)) continue;
    const p0 = a.pos[id], p1 = b.pos?.[id]; if (!p1) { issues.push(`missing ${p0[0]}#${id}`); continue; }
    const d = Math.hypot(p1[1] - p0[1], p1[2] - p0[2], p1[3] - p0[3]);
    if (d > MOVE_TOL) { moved++; if (!worst || d > worst.d) worst = { d, id, t: p0[0] }; }
  }
  if (moved) issues.push(`${moved} entities moved > ${MOVE_TOL} m (worst ${worst.t}#${worst.id} ${worst.d.toFixed(2)} m)`);
  return issues;
}

const list = await showcases();
const old = flag('update') ? null : readJSON(SNAP);
const snap = { secs: SECS, at: new Date().toISOString(), levels: {} };
const rows = [], offenders = []; let bad = 0, nondet = 0;
for (const sc of list) {
  const s = await snapshot(sc); snap.levels[sc.key] = s;
  let issues = [];
  if (old?.levels?.[sc.key]) issues = diff(old.levels[sc.key], s);
  else if (s.throw) issues = ['throws: ' + s.throw];
  let selfIssues = [];
  if (flag('self') || !old) { const s2 = await snapshot(sc), s3 = await snapshot(sc); selfIssues = [...diff(s, s2), ...diff(s, s3)]; s.noisy = [...new Set([...noisyIds(s, s2), ...noisyIds(s, s3)])]; s.noisyTypes = Object.keys({ ...s.counts, ...s2.counts, ...s3.counts }).filter((t) => (s.counts?.[t] || 0) !== (s2.counts?.[t] || 0) || (s.counts?.[t] || 0) !== (s3.counts?.[t] || 0)); if (selfIssues.length) nondet++; } // baseline runs record non-deterministic ids (ignored by later diffs)
  if (issues.length) { bad++; offenders.push(`${sc.key}: ${issues.slice(0, 3).join('; ')}`); }
  rows.push({ showcase: sc.key.slice(0, 48), ents: s.n ?? '-', cols: s.colliders ?? '-', errs: s.errors || 0, diff: old ? (issues.length ? issues[0].slice(0, 60) : 'same') : 'new', self: flag('self') || !old ? (selfIssues[0] || 'deterministic').slice(0, 50) : '' });
}
log(table(rows));
const wrote = !old || flag('update');
if (wrote) { const prev = readJSON(SNAP) || { levels: {} }; writeJSON(SNAP, FILTER ? { ...snap, levels: { ...prev.levels, ...snap.levels } } : snap); } // a filtered run merges
const errs = Object.values(snap.levels).filter((s) => s.errors).length;
finish({
  name: 'level.compat', status: bad ? 'FAIL' : errs ? 'WARN' : 'PASS',
  summary: wrote ? `baseline snapshot of ${list.length} showcases written (${errs} with console errors; ${nondet} levels non-deterministic across three seeded runs, their noisy ids are ignored by later diffs)` : `${list.length - bad}/${list.length} showcases match the snapshot` + (flag('self') ? `; ${nondet} non-deterministic` : ''),
  // (baseline runs always self-check)
  metrics: { showcases: list.length, changed: bad, withErrors: errs, nondeterministic: flag('self') || wrote ? nondet : undefined },
  offenders: [...offenders, ...Object.entries(snap.levels).filter(([, s]) => s.errors).map(([k, s]) => `${k}: ${s.errors} console errors (${s.firstError || s.throw})`)],
});
