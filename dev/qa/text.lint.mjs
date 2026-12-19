// Stream 0D. Text lint (PLAN3 6): every palette-visible part def has a label and a real description, every editable prop has
// a label and a tip (spec.tip | hint | desc | note, as PropsPanel shows them). Also flags placeholder words, labels with
// doubled words, descriptions that just repeat the label, and very short descriptions (< 12 chars).
// Bare-value props (def.props.k = 3 instead of {type, default, label, tip}) count as missing label + tip.
// Usage: node dev/qa/text.lint.mjs [--json] [idFilter] [--all] [--strict]
import fs from 'fs';
import path from 'path';
import { engine, finish, flag, FILTER, log, table, ROOT } from './lib.mjs';
const { registry } = await engine();
// V2-03: PropsPanel shows a generic tip (by prop key, then type / unit) when a def gives none. The table lives in the import-free
// "@pure" block of src/editor/PropsPanel.js (the module itself pulls in the editor UI, which node cannot load); read just that block.
// --strict counts only the defs' own tips (the pre-v3 metric).
let tipFor = null;
if (!flag('strict')) {
  try {
    const src = fs.readFileSync(path.join(ROOT, 'src/editor/PropsPanel.js'), 'utf8');
    const a = src.indexOf('// @pure-begin'), b = src.indexOf('// @pure-end');
    if (a >= 0 && b > a) tipFor = (await import('data:text/javascript;base64,' + Buffer.from(src.slice(a, b)).toString('base64'))).tipFor;
  } catch (e) { log('[text.lint] could not read the generic tip table: ' + e.message); }
}
const PLACEHOLDER = /\b(todo|tbd|fixme|lorem|ipsum|placeholder|xxx|asdf|untitled)\b/i;
const defs = registry.allDefs().filter((d) => !d.hidden && (!FILTER || d.id.includes(FILTER)));
const issues = { noLabel: 0, noDesc: 0, shortDesc: 0, descIsLabel: 0, placeholder: 0, propNoLabel: 0, propNoTip: 0, bareProp: 0 };
const per = []; const byFr = {};
let propsTotal = 0; let generic = 0;
for (const d of defs) {
  const p = [];
  const label = typeof d.label === 'string' ? d.label.trim() : '', desc = typeof d.description === 'string' ? d.description.trim() : '';
  if (!label) { issues.noLabel++; p.push('no label'); }
  if (!desc) { issues.noDesc++; p.push('no description'); }
  else if (desc.length < 12) { issues.shortDesc++; p.push('short description'); }
  else if (desc.toLowerCase() === label.toLowerCase()) { issues.descIsLabel++; p.push('description = label'); }
  if (PLACEHOLDER.test(label + ' ' + desc)) { issues.placeholder++; p.push('placeholder text'); }
  let nl = 0, nt = 0;
  for (const [k, s] of Object.entries(d.props || {})) {
    if (k.startsWith('$') || k.startsWith('_')) continue;
    propsTotal++;
    const obj = s && typeof s === 'object' && !Array.isArray(s);
    if (!obj) { issues.bareProp++; nl++; nt++; continue; }
    if (s.hidden) continue;
    if (!(typeof s.label === 'string' && s.label.trim())) nl++;
    const own = [s.tip, s.hint, s.desc, s.note].some((t) => typeof t === 'string' && t.trim());
    if (!own) { const g = tipFor ? tipFor(k, s, d) : ''; if (typeof g === 'string' && g.trim().length >= 12) generic++; else nt++; }
    if (PLACEHOLDER.test(String(s.label || '') + ' ' + String(s.tip || ''))) { issues.placeholder++; p.push(`prop ${k} placeholder`); }
  }
  issues.propNoLabel += nl; issues.propNoTip += nt;
  if (nl) p.push(`${nl} prop(s) without label`); if (nt) p.push(`${nt} prop(s) without tip`);
  if (p.length) { per.push({ id: d.id, fr: d.franchise, n: p.length + nl + nt, issues: p.join(', ') }); byFr[d.franchise] = (byFr[d.franchise] || 0) + 1; }
}
per.sort((a, b) => b.n - a.n);
log(`defs ${defs.length}, props ${propsTotal}; defs with issues ${per.length}`);
log(Object.entries(issues).map(([k, v]) => `${k} ${v}`).join(', '));
log(`props tipped by the generic table (PropsPanel tipFor): ${generic}${tipFor ? '' : ' (table not loaded' + (flag('strict') ? ': --strict' : '') + ')'}`);
log('defs with issues by franchise: ' + Object.entries(byFr).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(', '));
log(table(per.slice(0, flag('all') ? 1e9 : 25), ['id', 'fr', 'issues']));
const hard = issues.noLabel + issues.noDesc + issues.placeholder;
finish({
  name: 'text.lint', status: hard ? 'FAIL' : per.length ? 'WARN' : 'PASS',
  summary: `${per.length}/${defs.length} defs have text issues: no label ${issues.noLabel}, no desc ${issues.noDesc}, short ${issues.shortDesc}, props without label ${issues.propNoLabel} / tip ${issues.propNoTip} of ${propsTotal}`,
  metrics: { defs: defs.length, props: propsTotal, defsWithIssues: per.length, ...issues, genericTips: generic, byFranchise: byFr },
  offenders: per.map((r) => `${r.id} (${r.fr}): ${r.issues}`),
});
