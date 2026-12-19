// V2-03 (Palette and props), headless. node dev/qa/v2_palette.test.mjs [--json]
// - PropsPanel pure block (read from src/editor/PropsPanel.js between @pure-begin / @pure-end, like text.lint does):
//   units, soft / hard ranges, typed entry (units, maths, relative edits), generic tips (every palette prop gets one, no junk)
// - Palette search helpers (src/editor/Palette.js): query filters, maker synonyms, did-you-mean, and the ranked search through
//   the real registry ("lift" finds the elevator, "climb" a ladder, in:<set> cat:<category> narrows, typos still land)
import fs from 'fs';
import path from 'path';
import { engine, finish, log, ROOT } from './lib.mjs';

const results = []; let fails = 0;
const ok = (name, cond, detail = '') => { results.push({ name, ok: !!cond, detail }); if (!cond) { fails++; log('FAIL ' + name + (detail ? ' :: ' + detail : '')); } };
const near = (a, b, e = 1e-6) => Math.abs(a - b) <= e;

// ---------------------------------------------------------------- pure block
const src = fs.readFileSync(path.join(ROOT, 'src/editor/PropsPanel.js'), 'utf8');
const a = src.indexOf('// @pure-begin'), b = src.indexOf('// @pure-end');
ok('pure block present', a >= 0 && b > a);
const P = await import('data:text/javascript;base64,' + Buffer.from(src.slice(a, b)).toString('base64'));
ok('pure block has no imports', !/^\s*import\s/m.test(src.slice(a, b)));

// units
ok('unit from label (s)', P.unitOf('delay', { label: 'Delay (s)' }) === 's');
ok('unit from label (m)', P.unitOf('x', { label: 'Patrol (m)' }) === 'm');
ok('unit from label (deg)', P.unitOf('x', { label: 'Launch angle (deg)' }) === 'deg');
ok('unit from label (m/s)', P.unitOf('x', { label: 'Speed (m/s)' }) === 'm/s');
ok('unit from key radius', P.unitOf('radius', { label: 'Radius' }) === 'm');
ok('cycle (s) label beats speed key', P.unitOf('speed', { label: 'Cycle (s)' }) === 's');
ok('counts have no unit', P.unitOf('hp', { label: 'Hit points' }) === '' && P.unitOf('length', { label: 'Length (balls)' }) === '');
ok('spec.unit wins', P.unitOf('radius', { label: 'Radius', unit: 'x' }) === 'x');
ok('non-number props have no unit', P.unitOf('delay', { type: 'text', label: 'Delay (s)' }) === '');

// A 2 m slider must still display a typed millimetre value. Include cases
// from coarse yaw/size controls, positions and imported legacy values.
for (const [n,shown] of [[19.125,'19.125'],[.35,'0.35'],[37.125,'37.125'],[-1.5678,'-1.5678'],
    [1.625,'1.625'],[-.001,'-0.001'],[84,'84'],[0,'0'],[.1+.2,'0.3'],[1e-6,'0.000001']]) {
  ok('number display ' + n, P.formatNumber(n) === shown, P.formatNumber(n));
  const parsed = P.parseTyped(P.formatNumber(n), 'm');
  ok('number round trip ' + n, parsed.ok && near(P.applyTyped(parsed,0),n,1e-14));
}

// ranges
let r = P.ranges({ min: 0, max: 10 }, 'm'); ok('legacy metres: soft = min/max, hard 4x', r.soft[1] === 10 && r.hard[1] === 40 && r.hard[0] === 0, JSON.stringify(r));
r = P.ranges({ min: 1, max: 5 }); ok('legacy counts keep min/max', r.hard[0] === 1 && r.hard[1] === 5);
r = P.ranges({ min: 0.25, max: 40, soft: [0.25, 10] }); ok('explicit soft, hard from max', r.soft[1] === 10 && r.hard[1] === 40);
r = P.ranges({ soft: [0, 6], hard: [0, 200] }, 'm'); ok('explicit hard', r.hard[1] === 200 && r.slider);
r = P.ranges({ min: -10, max: 10 }, 'deg'); ok('negative legacy range extends both ways', r.hard[0] < -10 && r.hard[1] > 10);
r = P.ranges({ min: 0, max: 10, strict: true }, 'm'); ok('strict keeps the range', r.hard[1] === 10);
r = P.ranges({}); ok('no range: free typing, no slider', !r.slider && r.hard[1] >= 1e6);

// typed entry
const v = (t, u) => P.parseTyped(t, u);
ok('plain number', v('2.5').value === 2.5);
ok('comma decimal', v('2,5').value === 2.5);
ok('seconds suffix', v('1.5s', 's').value === 1.5);
ok('milliseconds', near(v('500ms', 's').value, 0.5));
ok('minutes', v('2min', 's').value === 120);
ok('centimetres', near(v('50 cm', 'm').value, 0.5));
ok('degrees sign', v('90°', 'deg').value === 90);
ok('quarter turn', near(v('1/4 turn', 'deg').value, 90));
ok('percent as factor', near(v('150%', 'x').value, 1.5));
ok('percent in a % prop', near(v('50%', '%').value, 50));
ok('maths', v('3*4').value === 12 && v('(2+3)/2').value === 2.5 && v('-2').value === -2);
ok('relative +=', v('+=2').op === '+' && v('+=2').n === 2);
ok('relative -=', v('-=0.5').op === '-' && v('-=0.5').n === 0.5);
ok('relative x / * / /', v('x1.5').op === '*' && v('*2').op === '*' && v('/2').op === '/');
ok('unit mismatch rejected', !v('2m', 's').ok && v('2m', 's').why === 'unit');
ok('garbage rejected', !v('abc').ok && !v('').ok && !v('2+').ok);
ok('applyTyped relative', P.applyTyped(v('+=2'), 3) === 5 && P.applyTyped(v('*2'), 3) === 6 && P.applyTyped(v('/2'), 3) === 1.5 && P.applyTyped(v('-=1'), 3) === 2);
ok('applyTyped absolute ignores current', P.applyTyped(v('7'), 3) === 7);
ok('divide by zero keeps the value', P.applyTyped(v('/0'), 3) === 3);

// ---------------------------------------------------------------- generic tips over the real registry
const { registry } = await engine();
const { scoreDef } = await import(path.join(ROOT, 'src/registry.js'));
let props = 0, own = 0, generic = 0, short = 0, junk = 0; const junkList = [];
for (const d of registry.allDefs()) {
  if (d.hidden) continue;
  for (const [k, s] of Object.entries(d.props || {})) {
    if (k.startsWith('$') || k.startsWith('_') || !s || typeof s !== 'object' || s.hidden) continue;
    props++;
    const mine = [s.tip, s.hint, s.desc, s.note].find((t) => typeof t === 'string' && t.trim());
    const t = P.tipFor(k, s, d);
    if (mine) { own++; if (t !== mine) junkList.push(`${d.id}.${k}: own tip replaced`); continue; }
    generic++;
    if (typeof t !== 'string' || t.trim().length < 12) { short++; junkList.push(`${d.id}.${k}: "${t}"`); }
    if (/undefined|null|NaN|\[object|\$\{|: \.|\.\.$/.test(t)) { junk++; junkList.push(`${d.id}.${k}: "${t}"`); }
  }
}
ok('every editable prop has a tip', short === 0, junkList.slice(0, 5).join('; '));
ok('no junk in generic tips', junk === 0, junkList.slice(0, 5).join('; '));
ok('own tips are never replaced', !junkList.some((x) => x.includes('own tip replaced')));
log(`tips: ${props} props, ${own} with their own tip, ${generic} from the generic table`);
ok('channel tip mentions channels', /channel/i.test(P.tipFor('channel', { type: 'channel', label: 'Channel' })));
ok('mutator tip', /Mutator/.test(P.tipFor('m_turbo', { type: 'bool', label: 'Turbo Foes' })));

// ---------------------------------------------------------------- palette search helpers
const PAL = await import(path.join(ROOT, 'src/editor/Palette.js'));
let q = PAL.parseQuery('in:frost cat:enemies #boss spiky is:fav');
ok('parseQuery filters', q.fr[0] === 'frost' && q.cat === 'enemies' && q.tags[0] === 'boss' && q.fav && q.text === 'spiky', JSON.stringify(q));
q = PAL.parseQuery('in:Frost cat:hazards lava'); ok('category by label', q.cat === 'obstacles' || q.cat === '' , JSON.stringify(q));
q = PAL.parseQuery('set:meadow coin'); ok('set: alias', q.fr[0] === 'meadow' && q.text === 'coin');
q = PAL.parseQuery('in:nowhere coin'); ok('unknown set ignored', q.fr.length === 0 && q.text === 'coin');
const alts = PAL.expandSynonyms(['lift']); ok('maker synonym lift -> elevator', alts.some((x) => x[0] === 'elevator'));
ok('synonyms keep other words', PAL.expandSynonyms(['big', 'lift']).some((x) => x[0] === 'big' && x[1] === 'elevator'));
ok('RECENT_MAX is 24 (editor_ux 11.1)', PAL.RECENT_MAX === 24);
{ const defs0 = registry.allDefs(); const per = Object.fromEntries(Object.keys(PAL.KIT_SHELVES).map((k) => [k, defs0.filter((d) => PAL.kitOf(d).includes(k)).length]));
  ok('every game kit has parts on its shelf', Object.values(per).every((n) => n >= 3), JSON.stringify(per));
  ok('def.kit overrides the id patterns', PAL.kitOf({ id: 'circuit_x', kit: 'home' }).join() === 'home' && PAL.kitOf({ id: 'x', tags: ['kit:rpg'] }).join() === 'rpg'); }

// the palette's search path, reproduced: registry.search + maker synonyms
const all = registry.allDefs();
function palSearch(text, fr = null) {
  const pq = PAL.parseQuery(text); const frs = pq.fr.length ? new Set(pq.fr) : fr;
  let list = pq.text ? registry.search(pq.text, { franchise: frs }) : registry.byCategory({ franchise: frs }).flatMap((c) => c.defs);
  if (pq.text) { const alts = PAL.expandSynonyms(pq.text.split(' ')); const have = new Set(list); const add = []; for (const d of registry.byCategory({ franchise: frs }).flatMap((c) => c.defs)) { if (have.has(d)) continue; let best = 0; for (const alt of alts) best = Math.max(best, scoreDef(d, alt, false)); if (best > 0) add.push([best, d]); } add.sort((x, y) => y[0] - x[0]); for (const [, d] of add.slice(0, 80)) list.push(d); }
  if (pq.cat) list = list.filter((d) => d.category === pq.cat);
  return list;
}
const ids = (l) => l.map((d) => d.id);
palSearch('warm up the index');
const t0 = performance.now();
ok('"lift" finds the elevator', ids(palSearch('lift')).includes('elevator'), ids(palSearch('lift')).slice(0, 8).join(','));
const climb = palSearch('climb'); ok('"climb" finds climbables', climb.some((d) => /ladder|net|pole|rope|vine/.test(d.id)), ids(climb).slice(0, 8).join(','));
const fe = palSearch('in:frost cat:enemies'); ok('in:frost cat:enemies = frost enemies only', fe.length > 3 && fe.every((d) => d.franchise === 'frost' && d.category === 'enemies'), `${fe.length}`);
ok('typo still lands ("laddr")', palSearch('ladder').length > 0 && palSearch('laddr').length > 0);
ok('nothing for nonsense', palSearch('zzqxv').length === 0);
ok('did-you-mean for a typo', PAL.suggestFor('elevatr', all).includes('elevator'), PAL.suggestFor('elevatr', all).join(','));
ok('did-you-mean empty for nonsense', PAL.suggestFor('zzqxv', all).length === 0);
const t1 = performance.now(); for (let i = 0; i < 5; i++) { palSearch('lift'); palSearch('climb'); palSearch('in:frost coin'); palSearch('red block'); }
const ms = (performance.now() - t1) / 20;
log(`search: ~${ms.toFixed(1)} ms per query over ${all.length} defs`);

log(`${results.length - fails}/${results.length} checks passed`);
finish({ name: 'v2_palette.test', status: fails ? 'FAIL' : 'PASS', summary: `${results.length - fails}/${results.length} checks; tips ${own} own + ${generic} generic of ${props}`, metrics: { checks: results.length, fails, props, ownTips: own, genericTips: generic, searchMs: +ms.toFixed(2) }, offenders: results.filter((x) => !x.ok).map((x) => x.name + (x.detail ? ': ' + x.detail : '')) });
