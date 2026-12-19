// V2-03 (Palette and props), real build in a browser. node dev/qa/v2_palette.browser.mjs [--json] [--dist DIR] [--build] [--shots DIR]
// Drives the editor UI like a person (clicks, typing, right-clicks) and checks the results in the store; saves 1280x720 shots.
// - palette: 6,500 parts (synthetic defs top the registry up), open / switch / search / scroll timings, DOM tile count, maker words,
//   filters, did-you-mean, keyboard walk + Enter, right-click favourite, Recent 24 + its rail entry, Toy Set chunk loading pill
// - props: typed units, limit feedback (shake + reason, never a silent clamp), relative multi-edit (+=), "only some parts" rows,
//   reset to default, $-sections (Motion preset, Behaviour preset, Group as, Starts hidden) with undo
// - thumbnails: rendered / empty / ms per thumbnail; persistent cache status
import fs from 'fs';
import path from 'path';
import { ensureDist, openApp, finish, log, opt, sleep } from './lib.mjs';

const dist = ensureDist();
const SHOTS = opt('shots', '/tmp/V2-03/shots');
fs.mkdirSync(SHOTS, { recursive: true });
const app = await openApp(dist, { width: 1280, height: 720 });
const { pg } = app;
const results = []; let fails = 0;
const ok = (name, cond, detail = '') => { results.push({ name, ok: !!cond, detail }); log((cond ? 'ok   ' : 'FAIL ') + name + (detail ? ' :: ' + detail : '')); if (!cond) fails++; };
const ev = (fn, ...a) => pg.evaluate(fn, ...a);
const shot = (n) => pg.screenshot({ path: path.join(SHOTS, `v2_palette_${n}.png`) });
// headless swiftshader can drop to ~1 fps: wait for the UI (rAF-scheduled panel renders) instead of fixed sleeps
const waitFor = async (fn, arg, ms = 10000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await pg.evaluate(fn, arg)) return true; await sleep(60); } return false; };
const panelHas = (text) => waitFor((t) => !!document.querySelector('.tb-props') && document.querySelector('.tb-props').textContent.includes(t), text);
await sleep(800);

// ---------------------------------------------------------------- Toy Set chunk loading
const lazy = await ev(async () => {
  const reg = app.editor.registry, ui = app.editor.ui; const id = reg.franchises().map((f) => f.id).find((f) => f !== 'meadow' && reg.isLoaded && !reg.isLoaded(f));
  if (!id) return { skipped: true };
  ui.setFrFilter([id]); const shown = ui.loadPill.classList.contains('show'); const text = ui.loadPill.textContent;
  const t0 = performance.now(); while (!reg.isLoaded(id) && performance.now() - t0 < 15000) await new Promise((r) => setTimeout(r, 50));
  await new Promise((r) => setTimeout(r, 200));
  return { id, shown, text, loaded: reg.isLoaded(id), hidden: !ui.loadPill.classList.contains('show'), ms: Math.round(performance.now() - t0), stubs: ui.vDefs.filter((d) => d.stub).length };
});
ok('a Toy Set chip loads its chunk with a pill', lazy.skipped || (lazy.shown && lazy.loaded && lazy.hidden && lazy.stubs === 0), JSON.stringify(lazy));
await sleep(1500); await shot('4_toyset_loaded');
await ev(() => app.editor.ui.setFrFilter([]));

// ---------------------------------------------------------------- palette at 6,500 parts
const perf = await ev(async () => {
  const reg = app.editor.registry, ui = app.editor.ui, kit = app.editor.kit;
  const FR = reg.franchises().map((f) => f.id); const CATS = ['land', 'items', 'enemies', 'contraptions', 'obstacles', 'gear', 'spells', 'sports', 'mounts', 'vehicles', 'characters', 'logic'];
  const have = reg.allDefs().filter((d) => !d.hidden).length; const n = Math.max(0, 6500 - have); const syn = [];
  const W = ['Crate', 'Robot', 'Tower', 'Blaster', 'Wand', 'Ball', 'Horse', 'Lantern', 'Bridge', 'Cannon'];
  for (let i = 0; i < n; i++) syn.push({ id: 'qa_syn_' + i, category: CATS[i % CATS.length], label: 'Test ' + W[i % W.length] + ' ' + i, description: 'synthetic part for the palette load test', tags: ['qa'], size: [1, 1, 1], scaleMode: 'none', props: {}, franchise: FR[i % FR.length], buildMesh: () => kit.box(1, 1, 1, 0x88aaff) });
  reg.addDefs(syn);
  const raf = () => new Promise((r) => requestAnimationFrame(() => r()));
  const t = (fn) => { const t0 = performance.now(); fn(); return +(performance.now() - t0).toFixed(1); };
  const res = { total: reg.allDefs().filter((d) => !d.hidden).length };
  res.open = t(() => ui.renderGrid());
  const cats = [...ui.rail.querySelectorAll('.tb-cat')];
  res.switch = Math.max(...cats.slice(2, 10).map((b) => t(() => b.click())));
  res.chip = t(() => ui.chips.children[2].click()); res.chipBack = t(() => ui.chips.children[0].click());
  ui.searchInput.value = 'robot'; ui.search = 'robot'; res.search = t(() => ui.renderGrid()); res.searchN = ui.vDefs.length;
  ui.search = 'blastr'; res.typo = t(() => ui.renderGrid()); res.typoN = ui.vDefs.length;
  ui.search = 'lift'; res.syn = t(() => ui.renderGrid());
  // pure search cost (no DOM): the part that grows with the part count
  const med = (fn, k = 7) => { const a = []; for (let i = 0; i < k; i++) a.push(t(fn)); a.sort((x, y) => x - y); return a[k >> 1]; };
  res.searchJs = med(() => ui.searchDefs('robot')); res.synJs = med(() => { ui.synCache?.clear(); ui.searchDefs('lift'); }); res.filterJs = med(() => ui.searchDefs('in:frost cat:enemies'));
  ui.searchInput.value = ''; ui.search = ''; ui.cat = 'items'; ui.renderGrid();
  res.domTiles = ui.vWin.children.length;
  const win = []; for (let i = 0; i < 40; i++) win.push(t(() => { ui.grid.scrollTop += 220; ui.renderWindow(false); })); win.sort((a, b) => a - b); res.scrollMedian = win[20]; res.scrollMax = win[39];
  ui.grid.scrollTop = 0; ui.renderWindow(true); await raf();
  return res;
});
log('palette perf ' + JSON.stringify(perf));
ok('palette holds 6,500 parts', perf.total >= 6500, String(perf.total));
// headless swiftshader shares 4 cores with the GPU process: DOM timings are noisy (the pre-v3 palette measures the same
// within noise: open ~25-60 ms, scroll ~8-43 ms). Thresholds catch real regressions (an O(n) DOM build) not jitter.
const load = await ev(async () => { const t0 = performance.now(); let x = 0; for (let i = 0; i < 2e6; i++) x += Math.sqrt(i); return +(performance.now() - t0).toFixed(1); });
// calibration: 2e6 sqrt adds take ~2-4 ms on an idle laptop core. Timing checks scale with it, so a busy CI box does not fail them
const k = Math.max(1, load / 4);
log(`calibration ${load} ms (x${k.toFixed(1)} slower than an idle laptop core)`);
ok('virtualised: < 60 tiles in the DOM at 6,500 parts', perf.domTiles < 60, String(perf.domTiles));
ok('palette opens in < 60 ms (calibrated)', perf.open / k < 60, `${perf.open} ms raw`);
ok('search JS < 25 ms at 6,500 parts (calibrated; synonyms < 40, filters < 25)', perf.searchJs / k < 25 && perf.synJs / k < 40 && perf.filterJs / k < 25, `${perf.searchJs} / ${perf.synJs} / ${perf.filterJs} ms raw`);
// scroll cost is mostly forced layout of the whole editor page (same for the pre-v3 palette): a loose bound
ok('scrolling re-render < 40 ms median (calibrated)', perf.scrollMedian / k < 40, `${perf.scrollMedian} ms raw (max ${perf.scrollMax})`);
// drop the synthetic parts again (they would otherwise appear in every later check)
await ev(() => { const reg = app.editor.registry; if (reg.removeDefs) reg.removeDefs(reg.allDefs().filter((d) => d.id.startsWith('qa_syn_')).map((d) => d.id)); app.editor.ui.renderGrid(); });
const synLeft = await ev(() => app.editor.registry.allDefs().filter((d) => d.id.startsWith('qa_syn_')).length);
const SYNF = synLeft ? "(d) => !d.id.startsWith('qa_syn_')" : '() => true';

// ---------------------------------------------------------------- search, filters, synonyms, did-you-mean (typed like a person)
const typeSearch = async (text) => { await ev(() => { const i = app.editor.ui.searchInput; i.value = ''; i.dispatchEvent(new Event('input')); }); await pg.click('.tb-search input'); await pg.keyboard.type(text, { delay: 5 }); await sleep(120); };
await typeSearch('lift');
let s = await ev(`app.editor.ui.vDefs.filter(${SYNF}).map((d) => d.id)`);
ok('"lift" finds the elevator', s.includes('elevator'), s.slice(0, 6).join(','));
await typeSearch('in:frost cat:enemies');
s = await ev(`app.editor.ui.vDefs.filter(${SYNF}).map((d) => d.franchise + ':' + d.category)`);
ok('in:frost cat:enemies narrows', s.length > 3 && s.every((x) => x === 'frost:enemies'), `${s.length} results`);
const hint = await ev(() => !app.editor.ui.qHint.classList.contains('tb-hidden') && app.editor.ui.qHint.textContent);
ok('filter chips shown under the box', !!hint && /Frost|Enemies/i.test(hint), String(hint));
await shot('1_search_filters');
await typeSearch('elevatr zzz');
const empty = await ev(() => ({ n: app.editor.ui.vDefs.length, dym: [...document.querySelectorAll('.tb-dym button')].map((b) => b.textContent) }));
ok('no results -> did-you-mean chips', empty.n === 0 && empty.dym.includes('elevator'), JSON.stringify(empty));
await shot('2_did_you_mean');
// keyboard walk: ↓ into the grid, → one tile, Enter picks it
await typeSearch('coin');
await pg.keyboard.press('ArrowDown'); await pg.keyboard.press('ArrowRight'); await sleep(50);
const kb = await ev(() => ({ k: app.editor.ui.kIdx, want: app.editor.ui.vDefs[app.editor.ui.kIdx]?.id, lit: !!document.querySelector('.tb-tile.kbd') }));
await pg.keyboard.press('Enter'); await sleep(80);
const picked = await ev(() => app.editor.placeType);
ok('arrow keys walk the results, Enter places', kb.k === 1 && kb.lit && picked === kb.want, JSON.stringify({ ...kb, picked }));
await pg.keyboard.press('Escape'); await sleep(50);
await ev(() => { const ui = app.editor.ui; ui.searchInput.value = ''; ui.search = ''; ui.renderGrid(); app.editor.setTool('select'); });

// ---------------------------------------------------------------- favourites (right-click) and Recent 24
await ev(() => { const ui = app.editor.ui; ui.cat = 'items'; ui.renderGrid(); });
const tileId = await ev(() => app.editor.ui.vWin.querySelector('.tb-tile')?.dataset.id);
const wasFav = await ev((id) => app.editor.favs.has(id), tileId);
await pg.click(`.tb-vwin .tb-tile[data-id="${tileId}"]`, { button: 'right' }); await sleep(80);
const nowFav = await ev((id) => app.editor.favs.has(id), tileId);
ok('right-click a tile toggles favourite', nowFav === !wasFav, tileId);
if (!wasFav) await ev((id) => app.editor.toggleFav(id), tileId);
// placing a part records it (Editor.addRecent); simulate 30 placements
const rec = await ev(() => { const ed = app.editor; const ids = ed.registry.allDefs().filter((d) => !d.hidden && !d.stub && d.franchise === 'meadow' && !d.id.startsWith('qa_syn_')).slice(0, 30).map((d) => d.id); for (const id of ids) ed.addRecent(id); ed.setTool('select'); const ui = ed.ui; ui.cat = 'items'; ui.renderGrid(); const r = ui.recentIds(); return { n: r.length, first: r[0], last: ids[ids.length - 1], rail: !!ui.rail.querySelector('.cat-recent'), row: ui.recentRow.querySelectorAll('.tb-recent-item').length }; });
ok('Recent keeps the last 24 parts (newest first)', rec.n === 24 && rec.first === rec.last, JSON.stringify(rec));
ok('Recent has a rail entry and a row', rec.rail && rec.row >= 6, JSON.stringify(rec));
await ev(() => { app.editor.ui.showCat('recent'); });
await sleep(400); await shot('3_recent');

// ---------------------------------------------------------------- props: typed entry, limits, units
const sel = async (fn) => { await ev(fn); await sleep(150); };
await sel(() => { const ed = app.editor; const p = app.store.parts.find((x) => x.type === 'moving_platform'); ed.setTool('select'); ed.setSelection([p.id]); });
await panelHas('Moving Platform'); await panelHas('Pause');
// focus + select the field's text (a triple-click is unreliable when frames are slow), type like a person, press Enter
const typeInto = async (el, text) => { await el.click(); await el.evaluate((e) => { e.focus(); e.select(); }); await pg.keyboard.type(text, { delay: 5 }); await pg.keyboard.press('Enter'); await sleep(150); };
const typeIn = async (rowLabel, text) => {
  await waitFor((lbl) => [...document.querySelectorAll('.tb-props .tb-row')].some((r) => r.querySelector('label')?.textContent.trim().startsWith(lbl)), rowLabel);
  const h = await pg.evaluateHandle((lbl) => [...document.querySelectorAll('.tb-props .tb-row')].find((r) => r.querySelector('label')?.textContent.trim().startsWith(lbl))?.querySelector('input.tb-num'), rowLabel);
  const el = h.asElement(); if (!el) return false;
  await typeInto(el, text); return true;
};
const pid = await ev(() => [...app.editor.selection][0]);
await typeIn('Pause', '1500ms');
let pp = await ev((id) => app.store.get(id).props.pause, pid);
ok('typed units: 1500ms -> 1.5 s', pp === 1.5, String(pp));
await typeIn('Turn', '999');
const turn = await ev((id) => ({ yaw: app.store.get(id).yaw, note: document.querySelector('.tb-props .tb-limit')?.textContent || '' }), pid);
ok('limit feedback: typed 999 stops at 45 and says why', turn.yaw === 45 && /45/.test(turn.note), JSON.stringify(turn));
await shot('5_limit_feedback');
await typeIn('Pause', '12');
await waitFor(() => !!document.querySelector('.tb-props .tb-row[data-key="pause"] .tb-numctl.over'));
const over = await ev((id) => ({ v: app.store.get(id).props.pause, over: !!document.querySelector('.tb-props .tb-row[data-key="pause"] .tb-numctl.over'), note: document.querySelector('.tb-props .tb-limit')?.textContent || '' }), pid);
ok('typing past the slider works, stretches it and says so', over.v === 12 && over.over && /usual/.test(over.note), JSON.stringify(over));
await typeIn('Speed', '20');
const capped = await ev((id) => app.store.get(id).props.speed, pid);
ok('unit-less counts keep their old max (12)', capped === 12, String(capped));
await waitFor(() => !!document.querySelector('.tb-props .tb-row[data-key="speed"] .tb-reset:not(.ph)'));
const resetBtn = await pg.$('.tb-props .tb-row[data-key="speed"] .tb-reset:not(.ph)');
if (resetBtn) { await resetBtn.click(); await sleep(150); }
ok('reset arrow restores the default', (await ev((id) => app.store.get(id).props.speed, pid)) === 3);
await ev(() => { for (let i = 0; i < 6; i++) app.editor.undo(); });

// multi-edit: three coins + two enemies + a spring
const multi = await ev(() => {
  const ed = app.editor, st = app.store; const ids = [];
  const add = (type, n, x0) => { const d = ed.def(type); if (!d) return; const parts = []; for (let i = 0; i < n; i++) parts.push({ type, pos: [x0 + i * 2, 1, -12], rot: 0, yaw: 0, scale: [1, 1, 1], props: ed.defaultProps(d, {}) }); const added = ed.addParts ? ed.addParts(parts, 'QA add') : st.addParts(parts); for (const p of added || []) ids.push(p.id); };
  const enemy = ed.registry.allDefs().find((d) => d.category === 'enemies' && !d.stub && d.franchise === 'meadow' && Object.keys(d.props || {}).length >= 2)?.id;
  add('coin', 3, -6); add(enemy, 2, 2); add('spring', 1, 8);
  ed.setTool('select'); ed.setSelection(ids); return { ids, enemy };
});
await panelHas('6 parts selected'); await panelHas('Only some');
const secs = await ev(() => [...document.querySelectorAll('.tb-props .tb-sec-title')].map((e) => e.textContent));
ok('mixed selection shows shared + "only some" settings', secs.some((t) => /Only some/i.test(t)), secs.join(' | '));
const some = await ev(() => document.querySelectorAll('.tb-props .tb-some').length);
ok('"n of m" badges on partial settings', some > 0, String(some));
// relative edit on Position X moves every part by +2
const xs0 = await ev((ids) => ids.map((id) => app.store.get(id).pos[0]), multi.ids);
{ const inp = await pg.$('.tb-props .tb-row .tb-vec .ax-x input'); await typeInto(inp, '+=2'); }
const xs1 = await ev((ids) => ids.map((id) => app.store.get(id).pos[0]), multi.ids);
ok('relative entry (+=2) moves every selected part by 2', xs1.every((x, i) => Math.abs(x - xs0[i] - 2) < 1e-6), JSON.stringify([xs0, xs1]));
// Group as… (typed, Enter) on all six
const openSec = async (id) => { await waitFor((i) => !!document.querySelector(`.tb-xsec[data-sec="${i}"]`), id); const open = await ev((i) => document.querySelector(`.tb-xsec[data-sec="${i}"]`)?.classList.contains('open'), id); if (open === false) { await pg.click(`.tb-xsec[data-sec="${id}"] .tb-xsec-h`); await waitFor((i) => document.querySelector(`.tb-xsec[data-sec="${i}"]`)?.classList.contains('open'), id); } };
await openSec('group');
{ const inp = await pg.$('.tb-xsec[data-sec="group"] .tb-gadd input'); await inp.click(); await pg.keyboard.type('Bridge coins'); await pg.keyboard.press('Enter'); await sleep(200); }
let g = await ev((ids) => ids.map((id) => app.store.get(id).props.$group), multi.ids);
ok('Group as… names every selected part', g.every((x) => x === 'Bridge coins'), JSON.stringify(g));
await openSec('motion');
await pg.evaluate(() => [...document.querySelectorAll('.tb-xsec[data-sec="motion"] .tb-quick button')].find((b) => /Bob/.test(b.textContent))?.click()); await sleep(200);
let m = await ev((ids) => ids.map((id) => app.store.get(id).props.$motion?.kind), multi.ids);
ok('Motion preset "Bob" applies to the whole selection', m.every((k) => k === 'bob'), JSON.stringify(m));
await openSec('visibility');
await pg.evaluate(() => [...document.querySelectorAll('.tb-xsec[data-sec="visibility"] .tb-row')].find((r) => /Starts hidden/.test(r.textContent))?.querySelector('.tb-toggle')?.click()); await sleep(200);
const hid = await ev((ids) => ids.every((id) => app.store.get(id).props.$hidden === true), multi.ids);
ok('Starts hidden for all', hid);
await ev(() => { const s = app.editor.ui.propsScroll; s.scrollTop = s.scrollHeight; }); await sleep(200);
await shot('6_multi_sections');
await ev(() => app.editor.undo()); await sleep(100);
ok('undo removes Starts hidden in one step', await ev((ids) => ids.every((id) => app.store.get(id).props.$hidden === undefined), multi.ids));
await ev(() => app.editor.undo()); await sleep(100);
m = await ev((ids) => ids.map((id) => app.store.get(id).props.$motion), multi.ids);
ok('undo removes the motion in one step', m.every((x) => x == null), JSON.stringify(m));
// motion fields: switch timing to period and type 3s
await ev((ids) => app.editor.setSelection([ids[0]]), multi.ids); await panelHas('Coin');
await openSec('motion');
await pg.evaluate(() => [...document.querySelectorAll('.tb-xsec[data-sec="motion"] .tb-quick button')].find((b) => /Orbit/.test(b.textContent))?.click()); await sleep(200);
const orb = await ev((ids) => app.store.get(ids[0]).props.$motion, multi.ids);
ok('one click gives a working orbit (radius 3, 6 s)', orb?.kind === 'orbit' && orb.radius === 3 && orb.period === 6, JSON.stringify(orb));
await ev(() => { const s = app.editor.ui.propsScroll; s.scrollTop = s.querySelector('.tb-xsec[data-sec="motion"]').offsetTop - 10; }); await sleep(200);
await shot('7_motion_section');
// behaviour on an enemy
if (multi.enemy) {
  await ev((ids) => app.editor.setSelection([ids[3]]), multi.ids); await panelHas('Behaviour');
  await openSec('behaviour');
  await pg.evaluate(() => [...document.querySelectorAll('.tb-xsec[data-sec="behaviour"] .tb-quick button')].find((b) => /Pace/.test(b.textContent))?.click()); await sleep(200);
  const ai = await ev((ids) => app.store.get(ids[3]).props.$ai, multi.ids);
  ok('Behaviour preset "Pace a ledge" writes $ai', ai?.mode === 'pace' && ai.aggro === 'never', JSON.stringify(ai));
  await ev(() => { const s = app.editor.ui.propsScroll; s.scrollTop = s.querySelector('.tb-xsec[data-sec="behaviour"]').offsetTop - 10; }); await sleep(200);
  await shot('8_behaviour_section');
}
// generic tips are shown on labels
const tips = await ev(() => { const rows = [...document.querySelectorAll('.tb-props .tb-row > label')]; return { rows: rows.length, tipped: rows.filter((l) => l.dataset.sub).length }; });
ok('every settings row label carries a tip', tips.tipped >= tips.rows - 1, JSON.stringify(tips));

// ---------------------------------------------------------------- hideIf / showIf on prop specs (V2-04 request)
const hidQ = await ev(() => {
  const ed = app.editor; const d = ed.registry.getDef('moving_platform'); if (!d?.props?.speed) return { skip: true };
  const spec0 = d.props.speed; const spec = typeof spec0 === 'object' ? spec0 : { default: spec0 };
  d.props.speed = { ...spec, hideIf: (p) => !!p.props.$motion };
  const added = ed.addParts([{ type: 'moving_platform', pos: [30, 1, 30], rot: 0, yaw: 0, scale: [1, 1, 1], props: { ...ed.defaultProps(d, {}), $motion: { kind: 'bob' } } }], 'QA add');
  return { id: added?.[0]?.id ?? null };
});
if (!hidQ.skip && hidQ.id != null) {
  await ev((id) => app.editor.setSelection([id]), hidQ.id); await sleep(300);
  const rows = await ev(() => [...document.querySelectorAll('.tb-props .tb-row')].map((r) => r.dataset.key || r.querySelector('label')?.textContent || ''));
  const has = await ev(() => !!document.querySelector('.tb-props .tb-row[data-key="speed"]'));
  ok('spec.hideIf hides a row once the part has $motion', !has && rows.length > 0, rows.slice(0, 8).join('|'));
}
// ---------------------------------------------------------------- kit shelves (V2-08 request)
const kit = await ev(() => { const ui = app.editor.ui; app.editor.setSelection([]); app.editor.store.getLevel().settings = { ...(app.editor.store.getLevel().settings || {}), kits: ['kart'] }; ui.cat = 'kits'; ui.search = ''; ui.renderGrid();
  const c = ui.railCats().find((x) => x.id === 'kits'); return { rail: !!ui.rail.querySelector('.cat-kits'), n: c?.defs.length || 0, ids: (c?.defs || []).slice(0, 5).map((d) => d.id), title: ui.grid.parentElement?.querySelector('.tb-pal-tname')?.textContent || '' }; });
ok('kits switched on in Level Settings -> a "Kit parts" shelf', kit.rail && kit.n > 3 && kit.ids.some((id) => /circuit_|garage_|kart/.test(id)), JSON.stringify(kit));
await shot('9b_kit_shelf');
const kitOff = await ev(() => { const ui = app.editor.ui; delete app.editor.store.getLevel().settings.kits; ui.renderGrid(); return { rail: !!ui.rail.querySelector('.cat-kits'), cat: ui.cat }; });
ok('no kits -> no shelf, palette falls back', !kitOff.rail && kitOff.cat !== 'kits', JSON.stringify(kitOff));

// ---------------------------------------------------------------- thumbnails
await ev(() => { const ui = app.editor.ui; app.editor.setSelection([]); ui.cat = 'logic'; ui.renderGrid(); });
// tiles on screen only (the slack row below the fold is rendered lazily when it scrolls in, as before v3)
const VIS = `(() => { const g = app.editor.ui.grid.getBoundingClientRect(); return [...app.editor.ui.vWin.querySelectorAll('.tb-tile')].filter((t) => { const r = t.getBoundingClientRect(); return r.bottom > g.top + 4 && r.top < g.bottom - 4; }); })()`;
await waitFor(new Function(`return ${VIS}.every((t) => !t.querySelector('.tb-thumb.loading'))`), null, 120000);
const th = await ev(() => {
  const g = app.editor.ui.grid.getBoundingClientRect(); const tiles = [...app.editor.ui.vWin.querySelectorAll('.tb-tile')].filter((t) => { const r = t.getBoundingClientRect(); return r.bottom > g.top + 4 && r.top < g.bottom - 4; });
  return { tiles: tiles.length, img: tiles.filter((t) => t.querySelector('.tb-thumb img')).length, icon: tiles.filter((t) => t.querySelector('.tb-thumb.icon')).length, loading: tiles.filter((t) => t.querySelector('.tb-thumb.loading')).length };
});
const ts = await ev(() => app.editor.ui.thumbStats());
log('thumbnails ' + JSON.stringify(ts) + (ts?.rendered ? ` (${(ts.ms / ts.rendered).toFixed(1)} ms each)` : ''));
ok('on-screen logic tiles get a picture or an icon tile (no blanks)', th.loading === 0 && th.img + th.icon === th.tiles, JSON.stringify(th));
await shot('9_logic_thumbs');

log(`errors: ${app.errors.length ? app.errors.slice(0, 5).join(' | ') : 'none'}`);
ok('no page errors', app.errors.filter((e) => !/404|favicon/.test(e)).length === 0, app.errors.slice(0, 3).join(' | '));
await app.close();
finish({ name: 'v2_palette.browser', status: fails ? 'FAIL' : 'PASS', summary: `${results.length - fails}/${results.length} checks; 6,500-part palette open ${perf.open} ms, search ${perf.search} ms, ${perf.domTiles} tiles in DOM`, metrics: { ...perf, checks: results.length, fails }, offenders: results.filter((x) => !x.ok).map((x) => x.name + (x.detail ? ': ' + x.detail : '')) });
