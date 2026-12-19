// W5a-INFRA (V3_WAVE5 1.5): authoring asserts for built-in games (DEV ONLY: nothing shipped imports this file, so it never reaches a
// build chunk). Pure: the engine pieces are passed in by the caller (dev/qa/g_authoring.mjs; game streams may call it in their tests).
//   checkLevel(level, deps, { levelId, minNotes = 2 }) -> [{ severity: 'error' | 'warn', msg }]
//     deps = { registry, propRange(spec) -> {hard}, scaleLimitsOf(def) -> [lo, hi], normalizeRule(rule) -> rule|null }
//   Rules of V3_WAVE5 section 0 / 1.5: every part type exists and is palette-visible (no `hidden` def), number props inside their hard
//   range, scale inside scaleLimitsOf, every rule keeps its trigger and all its actions through normalizeRule, every $pid unique and
//   authored (a readable name with a '-' or '_', never an index or a random id), >= minNotes maker notes (ext.editor.notes), named
//   groups / paths (no empty names), parts with a `dialogue` prop name a dialogue that exists.
export const PID_RE = /^[a-z][a-z0-9]*([-_][a-z0-9]+)+$/i;
export function checkLevel(level, deps, o = {}) {
  const out = []; const E = (msg) => out.push({ severity: 'error', msg }); const W = (msg) => out.push({ severity: 'warn', msg });
  const { registry, propRange, scaleLimitsOf, normalizeRule } = deps; const pids = new Set();
  const dialogues = { ...(level?.ext?.dialogues || {}), ...(o.gameDialogues || {}) };
  for (const p of level?.parts || []) {
    const def = registry.getDef(p.type); const where = `${p.type}@${(p.pos || []).map((v) => Math.round(v * 10) / 10).join(',')}`;
    if (!def) { E(`unknown part type ${p.type}`); continue; }
    if (def.hidden) E(`${where}: part is not palette-visible (hidden def)`);
    for (const [k, v] of Object.entries(p.props || {})) {
      if (k.startsWith('$')) continue;
      const spec = def.props?.[k]; if (!spec || typeof spec !== 'object') continue;
      if (spec.type === 'number' && typeof v === 'number') { const { hard } = propRange(spec); if (v < hard[0] - 1e-9 || v > hard[1] + 1e-9) E(`${where}: ${k} = ${v} outside [${hard[0]}, ${hard[1]}]`); }
    }
    const [lo, hi] = scaleLimitsOf(def); if ((p.scale || [1, 1, 1]).some((s) => !(s >= lo - 1e-9 && s <= hi + 1e-9))) E(`${where}: scale ${p.scale} outside [${lo}, ${hi}]`);
    const pid = p.props?.$pid;
    if (pid != null && pid !== '') { const s = String(pid); if (pids.has(s)) E(`duplicate $pid ${s}`); pids.add(s); if (!PID_RE.test(s)) E(`${where}: $pid "${s}" is not an authored name (e.g. w1-c2-star-b)`); }
    const g = p.props?.$group; for (const n of Array.isArray(g) ? g : g == null ? [] : [g]) if (!String(n).trim()) E(`${where}: empty $group name`);
    if (p.type === 'path_track' && !String(p.props?.name || '').trim()) E(`${where}: unnamed path track`);
    if (p.props?.dialogue && !(p.props.dialogue in dialogues)) E(`${where}: dialogue "${p.props.dialogue}" does not exist`);
  }
  for (const [i, r] of (level?.ext?.rules || []).entries()) {
    const n = normalizeRule(r, i); const name = r?.name || r?.id || '#' + (i + 1);
    if (!n) { E(`rule ${name}: unknown trigger ${r?.when?.on}`); continue; }
    if ((n.then?.length || 0) !== (Array.isArray(r.then) ? r.then.length : r.then ? 1 : 0)) E(`rule ${name}: an action verb is unknown`);
    if ((n.else?.length || 0) !== (Array.isArray(r.else) ? r.else.length : r.else ? 1 : 0)) E(`rule ${name}: an else action verb is unknown`);
    if (!String(r.name || '').trim()) W(`rule ${r.id}: unnamed (makers read rule names)`);
  }
  const notes = level?.ext?.editor?.notes || [];
  if (notes.length < (o.minNotes ?? 2)) E(`${notes.length} maker note(s), needs >= ${o.minNotes ?? 2} (ext.editor.notes)`);
  return out;
}
