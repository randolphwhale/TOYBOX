// Wave 2 stream V2-04. The Motion tab of the inspector (editor_ux.md 4.4): give ANY selected part ($motion) movement in a
// few clicks, tune it, share routes, spread riders, stagger rows, move groups as one piece. Registered through
// src/editor/panels/registry.js (dock 'right', next to Properties). All writes go through the motion controller in
// src/editor/tools/motionTool.js (one undo step each); sliders preview live through the Preview clock.
import { registerPanel } from './registry.js';
import { h, kbdHtml } from '../dom.js';
import { icon } from '../icons.js';
import { injectCss } from '../tools/pathWidget.js';
import { zoneInfo } from '../tools/deathZoneTool.js';
import { zonesPatch } from '../../play/deathZones.js';
import {
  motionEditor, clock, specOf, hasOwnMotion, isLegacyMover, motionInfo, PRESETS, KIND_INFO, convertKind, findTrack, trackParts,
  followersOf, LEGACY_TYPES,
} from '../tools/motionTool.js';
import { normalizeMotion } from '../../motion/Mover.js';
import { TRACK_TYPE, trackName } from '../../motion/tracks.js';
import { partGroups } from '../../core/LevelStore.js';

const r2 = (v) => Math.round(v * 100) / 100;
const fmt = (v, d = 2) => String(+(+v).toFixed(d));
const ACTOR_CATS = new Set(['enemies', 'characters']);
const RIDER_TYPES = ['coin', 'moving_platform', 'block', 'saw', 'enemy_walker', 'water_blob', 'spike_trap', 'fire_bar', 'big_coin', 'cloud_platform'];

injectCss('tb-motionpanel-css', `
.tbmp { padding: 2px 0 6px; }
.tbmp .tbmp-head { display: flex; align-items: center; gap: 10px; margin-bottom: 8px; }
.tbmp .tbmp-ico { width: 44px; height: 44px; border-radius: 13px; background: linear-gradient(160deg, #3fe0d0, #16a99c); color: #fff; display: grid; place-items: center; flex: none; box-shadow: 0 3px 0 #0f8a7f; }
.tbmp .tbmp-head h3 { margin: 0; font: 900 17px/1.1 var(--font); color: var(--ink); }
.tbmp .tbmp-head p { margin: 2px 0 0; font: 700 11.5px/1.3 var(--font); color: var(--ink3); }
.tbmp-cards { display: grid; grid-template-columns: repeat(4, 1fr); gap: 5px; }
.tbmp-cards.three { grid-template-columns: repeat(3, 1fr); }
.tbmp-card { border: 0; border-radius: 12px; background: var(--soft); color: var(--ink2); cursor: pointer; padding: 7px 2px 6px; display: flex; flex-direction: column; align-items: center; gap: 3px; font: 800 10.5px/1.1 var(--font); text-align: center; min-height: 52px; }
.tbmp-card:hover { background: #e6f7ff; color: #0b84b8; }
.tbmp-card.on { background: #e1fbf7; color: #0f8a7f; box-shadow: 0 0 0 2px #16a99c inset; }
.tbmp-card .tb-ico { color: inherit; }
.tbmp-row { display: flex; align-items: center; gap: 8px; min-height: 34px; margin-bottom: 3px; }
.tbmp-row > label { width: 84px; flex: none; font: 800 12px/1.15 var(--font); color: var(--ink2); }
.tbmp-row > .tbmp-ctl { flex: 1; display: flex; align-items: center; gap: 6px; min-width: 0; }
.tbmp .tb-seg { flex: 1; padding: 2px; border-radius: 10px; } .tbmp .tb-seg button { height: 28px; font-size: 11.5px; padding: 0 4px; white-space: nowrap; }
.tbmp .tb-num { width: 54px; height: 30px; }
.tbmp input.tbmp-txt { flex: 1; min-width: 0; height: 30px; border-radius: 10px; border: 2px solid var(--line); padding: 0 8px; font: 700 12.5px var(--font); color: var(--ink); outline: 0; }
.tbmp input.tbmp-txt:focus { border-color: var(--blue); }
.tbmp select.tb-select { flex: 1; min-width: 0; }
.tbmp-note { margin: 2px 2px 6px; font: 600 11.5px/1.35 var(--font); color: var(--ink3); }
.tbmp-badge { display: flex; gap: 8px; align-items: flex-start; padding: 8px 10px; border-radius: 12px; background: #fff6e0; color: #8a5a00; font: 700 11.5px/1.35 var(--font); margin: 6px 0; }
.tbmp-badge.red { background: #ffeded; color: #b02a2a; } .tbmp-badge.blue { background: #eaf3ff; color: #2456b3; }
.tbmp-badge button { margin-left: auto; flex: none; border: 0; border-radius: 8px; background: #fff; color: inherit; font: 800 11px var(--font); padding: 5px 8px; cursor: pointer; box-shadow: 0 1px 0 rgba(0,0,0,0.08); }
.tbmp-btns { display: flex; gap: 6px; margin: 6px 0; flex-wrap: wrap; }
.tbmp-btn { flex: 1; min-width: 0; height: 34px; border: 0; border-radius: 11px; background: var(--soft); color: var(--ink); font: 800 12px var(--font); cursor: pointer; display: inline-flex; align-items: center; justify-content: center; gap: 5px; white-space: nowrap; padding: 0 8px; }
.tbmp-btn:hover { background: var(--soft2); } .tbmp-btn.primary { background: #16a99c; color: #fff; box-shadow: 0 3px 0 #0f8a7f; } .tbmp-btn.primary:hover { filter: brightness(1.06); }
.tbmp-btn.danger { background: #fff0f0; color: #d43c3c; } .tbmp-btn.on { background: #e1fbf7; color: #0f8a7f; box-shadow: 0 0 0 2px #16a99c inset; }
.tbmp-list { display: flex; flex-direction: column; gap: 4px; }
.tbmp-li { display: flex; align-items: center; gap: 8px; border: 0; background: var(--soft); border-radius: 10px; padding: 6px 8px; cursor: pointer; font: 800 12px var(--font); color: var(--ink); text-align: left; }
.tbmp-li:hover { background: #e6f7ff; } .tbmp-li small { margin-left: auto; color: var(--ink3); font: 700 11px var(--font); }
.tbmp-li i { font-style: normal; width: 10px; height: 10px; border-radius: 50%; background: #ffd23f; flex: none; }
.tbmp-sum { font: 800 11.5px var(--font); color: var(--ink3); white-space: nowrap; }
.tbmp details > summary { cursor: pointer; list-style: none; font: 900 11px var(--font); color: var(--ink3); letter-spacing: .8px; text-transform: uppercase; margin: 10px 0 6px 2px; display: flex; align-items: center; gap: 6px; }
.tbmp details > summary::after { content: ''; flex: 1; height: 2px; background: var(--line); border-radius: 2px; }
.tbmp details > summary::-webkit-details-marker { display: none; }
.tbmp details > summary::before { content: ''; width: 0; height: 0; border-left: 5px solid currentColor; border-top: 4px solid transparent; border-bottom: 4px solid transparent; transition: transform .15s; }
.tbmp details[open] > summary::before { transform: rotate(90deg); }
`);

// ---------------------------------------------------------------- small controls
const sec = (title, ...kids) => h('div', { class: 'tb-sec' }, h('div', { class: 'tb-sec-title' }, title), ...kids);
const row = (label, ctl, tip) => h('div', { class: 'tbmp-row' }, h('label', tip ? { 'data-tip': label, 'data-sub': tip } : {}, label), h('div', { class: 'tbmp-ctl' }, ctl));
function seg(opts, cur, pick) { return h('div', { class: 'tb-seg' }, opts.map(([v, l, tip]) => h('button', { class: cur === v ? 'on' : '', 'data-tip': tip || l, onclick: () => pick(v) }, l))); }
function toggle(on, set, tip) { return h('button', { class: 'tb-toggle' + (on ? ' on' : ''), 'aria-pressed': String(!!on), 'data-tip': tip || (on ? 'On' : 'Off'), onclick: () => set(!on) }); }
// slider + number: live(v) while dragging, commit(v) on release / typed
function slider(v, { min, max, step = 0.1, hard = [min, max], live, commit, digits = 2 }) {
  const pct = (x) => ((Math.min(max, Math.max(min, x)) - min) / (max - min || 1)) * 100 + '%';
  const rng = h('input', { class: 'tb-range', type: 'range', min, max, step, value: v }); rng.style.setProperty('--p', pct(v));
  const nb = h('input', { class: 'tb-num', type: 'number', step, value: fmt(v, digits) });
  rng.addEventListener('input', () => { const x = +rng.value; nb.value = fmt(x, digits); rng.style.setProperty('--p', pct(x)); live?.(x); });
  rng.addEventListener('change', () => commit(+rng.value));
  nb.addEventListener('change', () => { let x = parseFloat(nb.value); if (!Number.isFinite(x)) return; x = Math.min(hard[1], Math.max(hard[0], x)); commit(x); });
  nb.addEventListener('keydown', (e) => { if (e.key === 'Enter') nb.blur(); });
  return [rng, nb];
}
function textIn(v, commit, ph = '') { const t = h('input', { class: 'tbmp-txt', type: 'text', value: v ?? '', placeholder: ph, maxlength: 40 }); t.addEventListener('change', () => commit(t.value.trim())); t.addEventListener('keydown', (e) => { if (e.key === 'Enter') t.blur(); }); return t; }
const btn = (label, ic, onclick, cls = '', tip) => h('button', { class: 'tbmp-btn ' + cls, 'data-tip': tip || label, onclick, html: (ic ? icon(ic, 15) : '') + '<span>' + label + '</span>' });

// ---------------------------------------------------------------- the panel
const state = { el: null, sig: '', busy: false, distN: 6, riderType: 'coin', riderN: 6, stagger: 0 };
function panelSig(ed) {
  const ps = ed.selectedParts(); const lvl = ed.store.getLevel();
  return ps.map((p) => p.id + JSON.stringify([p.type, p.pos, p.props?.$motion, p.props?.$group, LEGACY_TYPES.has(p.type) ? p.props : 0, p.type === TRACK_TYPE ? p.props : 0, specOf(p)?.track ? findTrack(lvl, specOf(p).track)?.props : 0])).join('|')
    + '#' + lvl.parts.length + '#' + trackParts(lvl).map(trackName).join(',') + '#' + (zoneInfo(ed).planes.bottom ?? '') + '#' + (ed.motion?.warnCount || 0);
}
function render(el, ed) {
  const ctl = motionEditor(ed); state.sig = panelSig(ed);
  const parts = ed.selectedParts(); const lvl = ed.store.getLevel();
  const kids = [];
  const movers = parts.filter((p) => specOf(p)); const still = parts.filter((p) => !specOf(p) && p.type !== TRACK_TYPE);
  const defOf = (t) => ed.def(t);
  const tracksSel = parts.filter((p) => p.type === TRACK_TYPE);
  const ridersOnly = tracksSel.length === 1 && movers.length === parts.length - 1 && movers.every((p) => specOf(p).track === trackName(tracksSel[0]));
  const label = ridersOnly ? 'Track "' + trackName(tracksSel[0]) + '" + ' + movers.length + ' rider' + (movers.length === 1 ? '' : 's') : parts.length === 1 ? (defOf(parts[0].type)?.label || parts[0].type) : parts.length + ' parts';
  kids.push(h('div', { class: 'tbmp-head' }, h('div', { class: 'tbmp-ico', html: icon('move', 24) }),
    h('div', {}, h('h3', {}, parts.length ? label : 'Motion'), h('p', {}, !parts.length ? 'Anything can move along any path' : movers.length && (movers.length === parts.length || ridersOnly) ? summary(movers[0], lvl, ed) + (movers.length > 1 ? ' · ' + movers.length + ' movers' : '') : parts.length === 1 && parts[0].type === TRACK_TYPE ? 'A shared route parts can ride' : 'Not moving yet'))));
  if (!parts.length) { kids.push(...emptyView(ed, ctl, lvl)); }
  else if (parts.length === 1 && parts[0].type === TRACK_TYPE) { kids.push(...trackView(ed, ctl, parts[0], lvl)); }
  else {
    if (still.length) kids.push(...presetView(ed, ctl, still, movers));
    if (movers.length) kids.push(...moverView(ed, ctl, movers, lvl));
  }
  el.replaceChildren(h('div', { class: 'tbmp' }, kids));
}
function summary(p, lvl, ed) {
  const sp = specOf(p); const k = KIND_INFO[sp.kind] || { label: sp.kind }; let T = 0; try { T = motionInfo(p, lvl, { def: ed.def(p.type) })?.T || 0; } catch (e) { T = 0; }
  const t = Number.isFinite(T) && T > 0 ? ' · ' + fmt(T, 1) + ' s per cycle' : '';
  return (sp.track ? 'Rides "' + sp.track + '"' : k.label) + t + (isLegacyMover(p) ? ' (classic settings)' : '');
}
function emptyView(ed, ctl, lvl) {
  const out = [];
  out.push(h('div', { class: 'tbmp-badge blue', html: icon('sparkle', 16) + '<div><b>Select any part</b> (a platform, coin, enemy, saw, water…) and press ' + kbdHtml('M') + '. Then <b>drag</b> to where it should go, or <b>click points</b> to draw a path.</div>' }));
  out.push(h('div', { class: 'tbmp-btns' }, btn('Draw a shared track', 'pathBrush', () => { ed.setTool('motion'); ctl.startDrawFor([]); }, 'primary', 'Click points in the world; parts can ride it'),
    btn(clock.playing ? 'Pause preview' : 'Preview', clock.playing ? 'clock' : 'play', () => clock.toggle(), '', 'Run every mover in the editor (Space with the Motion tool)')));
  const tracks = trackParts(lvl); const movers = lvl.parts.filter((p) => specOf(p) && p.type !== TRACK_TYPE);
  if (tracks.length) out.push(sec('Tracks', h('div', { class: 'tbmp-list' }, tracks.map((t) => h('button', { class: 'tbmp-li', onclick: () => { ed.setSelection([t.id]); ed.focusSelection(); } }, h('i'), trackName(t) || 'Unnamed track', h('small', {}, followersOf(lvl, trackName(t)).length + ' riding'))))));
  if (movers.length) {
    const by = new Map(); for (const p of movers) { const k = specOf(p).track ? 'track' : specOf(p).kind; by.set(k, (by.get(k) || 0) + 1); }
    out.push(sec('In this level', h('p', { class: 'tbmp-note' }, movers.length + ' moving part' + (movers.length > 1 ? 's' : '') + ': ' + [...by].map(([k, n]) => n + ' ' + (k === 'track' ? 'on tracks' : (KIND_INFO[k]?.label || k).toLowerCase())).join(', ') + '.'),
      h('div', { class: 'tbmp-btns' }, btn('Select all movers', 'select', () => { ed.setTool('select'); ed.setSelection(movers.map((p) => p.id)); }))));
  }
  out.push(h('p', { class: 'tbmp-note', html: 'Tip: select several moving parts and use <b>Stagger</b> to fan them out, or <b>Move together</b> to carry a whole build.' }));
  return out;
}
function presetView(ed, ctl, still, movers) {
  const ids = still.map((p) => p.id); const out = [];
  if (movers.length) {
    out.push(h('div', { class: 'tbmp-badge blue', html: icon('sparkle', 16) + '<div>' + still.length + ' of the selected part' + (still.length > 1 ? 's do' : ' does') + ' not move yet.</div>' },
      h('button', { onclick: () => { const src = structuredClone(specOf(movers[0])); ctl.commitSpec(ids, () => structuredClone(src), 'Same motion'); clock.play(); } }, 'Same motion')));
  }
  out.push(sec('Make it move', h('div', { class: 'tbmp-cards' }, PRESETS.map((P) => h('button', { class: 'tbmp-card', 'data-tip': P.label, 'data-sub': P.tip, onclick: () => ctl.applyPreset(P.id, ids), html: icon(P.icon, 20) + '<span>' + P.label + '</span>' })))));
  const tracks = trackParts(ed.store.getLevel()).filter((t) => trackName(t));
  if (tracks.length) out.push(row('Ride a track', h('select', { class: 'tb-select', onchange: (e) => { const t = tracks[e.target.selectedIndex - 1]; if (!t) return; const T = trackName(t); ctl.commitSpec(ids, () => ({ kind: 'path', track: T }), 'Ride ' + T); ctl.snapFollowers(ids, true); clock.play(); } }, h('option', { selected: true, disabled: true }, 'Choose…'), tracks.map((t) => h('option', {}, trackName(t)))), 'Follow a shared track (spread evenly with the other riders)'));
  out.push(h('p', { class: 'tbmp-note', html: 'Or with the Motion tool (' + kbdHtml('M') + '): <b>drag</b> from the part to where it should go, or <b>click points</b> for a path.' }));
  return out;
}
function moverView(ed, ctl, movers, lvl) {
  const out = []; const ids = movers.map((p) => p.id); const p0 = movers[0]; const sp0 = specOf(p0); const n0 = normalizeMotion(sp0); const def0 = ed.def(p0.type);
  const same = (k) => movers.every((p) => JSON.stringify(normalizeMotion(specOf(p))[k]) === JSON.stringify(n0[k]));
  const set = (fn, label) => { ctl.commitSpec(ids, (cur, p) => { const s = fn(cur || {}, p); return s; }, label); };
  const setKey = (k, v, label) => set((cur) => { const s = { ...cur }; if (v === undefined) delete s[k]; else s[k] = v; return s; }, label);
  const live = (fn) => { for (const p of movers) { const s = fn({ ...specOf(p) }, p); ctl.layer.override.set(p.id, { ...p, props: { ...p.props, $motion: s } }); } ctl.layer.markFull(); if (!clock.active) clock.play(); };
  let info = null; try { info = motionInfo(p0, lvl, { def: def0 }); } catch (e) { info = null; }
  // ---- warnings (guard rails, editor_ux 4.5)
  const solid = typeof def0?.colliders === 'function' && !['items', 'powerups', 'enemies', 'characters', 'water', 'logic'].includes(def0?.category);
  if (info && solid && info.maxSpeed > 14) out.push(h('div', { class: 'tbmp-badge', html: icon('warn', 16) + '<div><b>Faster than the hero can ride</b> (' + fmt(info.maxSpeed, 1) + ' m/s). Riders slip off above 14 m/s.</div>' }));
  const floor = zoneInfo(ed).planes.bottom ?? -Infinity;
  if (info && Number.isFinite(info.minY) && info.minY < floor + 1) out.push(h('div', { class: 'tbmp-badge', html: icon('warn', 16) + '<div><b>Goes into the death zone below</b> (' + fmt(floor, 1) + ' m): a rider would fall and die.</div>' }, h('button', { onclick: () => { const z = structuredClone(zoneInfo(ed).zones); Object.assign(z.faces.bottom, { mode: 'fixed', at: Math.max(-1000, Math.floor(info.minY - 6)) }); ed.setSettings(zonesPatch(z), 'Lower the death zone'); } }, 'Lower the death zone')));
  if (n0.mode === 'once' && !n0.startOn) out.push(h('div', { class: 'tbmp-badge blue', html: icon('sparkle', 16) + '<div>It will move once at the start and stop. Pick a <b>Starts</b> option to trigger it later.</div>' }));
  if (ctl.warnCount && ed.selection.size === 1 && solid) out.push(h('div', { class: 'tbmp-badge red', html: icon('warn', 16) + '<div>The red part of the route <b>pushes through</b> other solid parts. Fine for saws, not for platforms.</div>' }));
  if (movers.some(isLegacyMover)) out.push(h('p', { class: 'tbmp-note' }, 'Classic platform settings are shown here; any change below switches it to the new motion (the old Travel offset is then ignored).'));
  // ---- kind
  out.push(sec('Motion', h('div', { class: 'tbmp-cards' }, Object.entries(KIND_INFO).map(([k, v]) => h('button', { class: 'tbmp-card' + (same('kind') && n0.kind === k && !n0.track ? ' on' : ''), 'data-tip': v.label, 'data-sub': v.tip + (k === 'path' ? ' (draw it with the Motion tool)' : ''),
    onclick: () => { if (k === 'path' && !specOf(p0).pts && !specOf(p0).track && !['line'].includes(n0.kind)) { ctl.applyPreset('path', ids); return; } set((cur, p) => convertKind(cur, k, p, ed.def(p.type)), v.label); clock.play(); }, html: icon(v.icon, 20) + '<span>' + v.label + '</span>' })))));
  const pre = h('details', {}, h('summary', {}, 'Presets (' + PRESETS.filter((P) => !P.draw).length + ')'), h('div', { class: 'tbmp-cards' }, PRESETS.filter((P) => !P.draw).map((P) => h('button', { class: 'tbmp-card', 'data-tip': P.label, 'data-sub': P.tip, onclick: () => ctl.applyPreset(P.id, ids), html: icon(P.icon, 18) + '<span>' + P.label + '</span>' }))));
  out.push(pre);
  // ---- timing
  const tm = [];
  const leg = ['path', 'line', 'wave'].includes(n0.kind);
  if (n0.kind === 'pivot') {
    tm.push(row('Fold time', slider(n0.time ?? 1.2, { min: 0.1, max: 10, step: 0.1, hard: [0.05, 600], live: (v) => live((s) => ({ ...s, time: v })), commit: (v) => setKey('time', v, 'Fold time') }), 'Seconds for one fold (each way)'));
  } else {
    const useSpeed = (leg || n0.kind === 'orbit') && n0.timing === 'speed';
    if (leg || n0.kind === 'orbit') tm.push(row('Timing', seg([['speed', 'Speed', 'Set how fast it goes (m/s)'], ['period', 'Lap time', 'Set how long a full cycle takes: best for syncing']], useSpeed ? 'speed' : 'period', (v) => set((cur) => { const s = { ...cur }; if (v === 'period') { s.period = r2(info?.T || n0.period); s.timing = 'period'; delete s.speed; } else { s.speed = n0.speed || 3; s.timing = 'speed'; delete s.period; } return s; }, 'Timing'))));
    if (useSpeed) tm.push(row('Speed (m/s)', slider(n0.speed, { min: 0.25, max: 16, step: 0.25, hard: [0, 200], live: (v) => live((s) => ({ ...s, speed: v, timing: 'speed' })), commit: (v) => set((s) => { const o = { ...s, speed: v, timing: 'speed' }; delete o.period; return o; }, 'Speed') })));
    else tm.push(row(leg ? 'Lap time (s)' : 'Cycle (s)', slider(r2(leg ? info?.T || n0.period : n0.period), { min: 0.25, max: 30, step: 0.05, hard: [0.05, 36000], live: (v) => live((s) => ({ ...s, period: v, timing: leg ? 'period' : s.timing })), commit: (v) => set((s) => { const o = { ...s, period: snapBeat(s, v, lvl), ...(leg || s.kind === 'orbit' ? { timing: 'period' } : {}) }; if (leg || s.kind === 'orbit') delete o.speed; return o; }, 'Lap time') }), 'Seconds for one full cycle'));
    if (info && Number.isFinite(info.T) && info.T > 0) tm.push(h('p', { class: 'tbmp-note' }, useSpeed ? '≈ ' + fmt(info.T, 2) + ' s per cycle' : leg && info.extent ? 'Travels ' + fmt(info.extent, 1) + ' m' : ''));
  }
  tm.push(row('Sync to…', [btn('Pick a mover', 'target', () => ctl.pickMover((other) => { let T = 0; try { T = motionInfo(other, ed.store.getLevel(), { def: ed.def(other.type) })?.T || 0; } catch (e) { T = 0; } if (!(T > 0) || !Number.isFinite(T)) { ctl.toast('That one has no lap time', 'info'); return; } set((s) => { const o = { ...s, period: r2(T), timing: 'period' }; delete o.speed; return o; }, 'Sync lap time'); ctl.toast('Lap time ' + fmt(T, 2) + ' s, in step', 'good'); ed.setSelection(ids); }), '', 'Click another moving part to copy its lap time'),
    h('button', { class: 'tbmp-btn', style: { flex: 'none', width: '42px' }, 'data-tip': 'Half the lap time (twice as fast)', onclick: () => set((s) => { const o = { ...s, period: r2((info?.T || n0.period) / 2), timing: 'period' }; delete o.speed; return o; }, 'Half lap time') }, '×½'),
    h('button', { class: 'tbmp-btn', style: { flex: 'none', width: '42px' }, 'data-tip': 'Double the lap time (half as fast)', onclick: () => set((s) => { const o = { ...s, period: r2((info?.T || n0.period) * 2), timing: 'period' }; delete o.speed; return o; }, 'Double lap time') }, '×2')]));
  tm.push(row('Snap to beat', toggle(!!sp0.beat, (on) => set((s) => { const o = { ...s, beat: on || undefined }; if (on) { o.period = snapBeat({ beat: true }, info?.T || n0.period, lvl); o.timing = 'period'; delete o.speed; } return o; }, on ? 'Snap to beat' : 'Free timing'), 'Lap time rounds to whole beats of the level tempo'), 'Lap time rounds to beats (' + bpmOf(lvl) + ' BPM)'));
  out.push(sec('Timing', ...tm));
  // ---- behaviour
  const bh = [];
  const modes = n0.kind === 'spin' || n0.kind === 'orbit' || n0.kind === 'bob' || n0.kind === 'swing' ? [['loop', 'Keep going'], ['pingpong', 'Go back'], ['once', 'Stop'], ['onSignal', 'On signal']] : [['pingpong', 'Go back', 'Ping-pong: back the way it came'], ['loop', 'Loop', 'Start again (closed paths go round)'], ['once', 'Stop', 'Stop at the end'], ['onSignal', 'Signal', 'Go to the end while a signal is on, back while off']];
  bh.push(row('At the end', seg(modes, same('mode') ? n0.mode : '', (v) => setKey('mode', v, 'At the end'))));
  if (n0.mode === 'onSignal' || n0.startOn === 'signal' || sp0.channel) bh.push(row('Signal', textIn(sp0.channel || '', (v) => setKey('channel', v || undefined, 'Motion signal'), 'e.g. A'), 'Moves while this signal is on (switches, levers, rules can turn it on)'));
  const starts = n0.startOn || 'always';
  bh.push(row('Starts', seg([['always', 'Always'], ['touch', 'Stepped on', 'When the hero stands on it or touches it'], ['rule', 'Rule', 'When a rule says (motionStart)'], ['signal', 'Signal', 'When a signal turns on']], same('startOn') ? starts : '', (v) => setKey('startOn', v === 'always' ? undefined : v, 'Starts'))));
  if (starts === 'rule' && movers.length === 1) bh.push(h('div', { class: 'tbmp-btns' }, btn('Make the rule now', 'logic', () => ctl.makeRuleFor(p0.id), '', 'Adds "When … then start this part moving" to the level rules')));
  bh.push(row('Start delay', slider(n0.delay || 0, { min: 0, max: 10, step: 0.1, hard: [0, 36000], digits: 1, live: (v) => live((s) => ({ ...s, delay: v })), commit: (v) => setKey('delay', v || undefined, 'Start delay') }), 'Seconds it waits at the start'));
  bh.push(row('Start point', slider(+(((n0.phase || 0) % 1 + 1) % 1).toFixed(3), { min: 0, max: 1, step: 0.01, hard: [0, 1], live: (v) => live((s) => ({ ...s, phase: v })), commit: (v) => setKey('phase', v || undefined, 'Start point') }), 'Where in its cycle it is when the level starts (0 to 1). Or drag the orange ring in the view.'));
  if (n0.kind !== 'spin' && n0.kind !== 'bob') bh.push(row('Ease', seg([['linear', 'Even'], ['smooth', 'Smooth'], ['in', 'In'], ['out', 'Out'], ['inOut', 'In-out']], same('ease') ? n0.ease : '', (v) => setKey('ease', v, 'Ease'))));
  else bh.push(row('Ease', seg([['linear', 'Even'], ['smooth', 'Smooth'], ['inOut', 'In-out']], same('ease') ? n0.ease : '', (v) => setKey('ease', v, 'Ease'))));
  if (['path', 'line', 'wave', 'orbit'].includes(n0.kind)) bh.push(row('Facing', seg([['keep', 'Keep', 'Never turns'], ['follow', 'Face along', 'Turns to face where it goes'], ['bank', 'Bank', 'Faces along and leans into turns']], same('orient') ? n0.orient : '', (v) => setKey('orient', v, 'Facing'))));
  if (!n0.track && movers.every((p) => p.props?.$on?.path || p.props?.$band?.path)) bh.push(row('Follow the bend', toggle(movers.every((p) => p.props.$motion?.bend !== false), (on) => setKey('bend', on ? undefined : false, on ? 'Follows the bends of its path' : 'Goes straight on'), 'On: its route bends with the 2D path it stands on. Off: it goes straight on through the world'), 'It stands on a 2D path. On: its route bends with the path. Off: it goes straight on.'));
  if (['path', 'line', 'pivot'].includes(n0.kind)) bh.push(row('Rest at ends', slider(n0.pause || 0, { min: 0, max: 5, step: 0.1, hard: [0, 600], digits: 1, live: (v) => live((s) => ({ ...s, pause: v })), commit: (v) => setKey('pause', v, 'Rest at ends') }), 'Seconds it rests at each end'));
  out.push(sec('Behaviour', ...bh));
  // ---- shape (kind specific)
  const sh = shapeRows(ed, ctl, movers, n0, sp0, set, setKey, live, lvl);
  if (sh.length) out.push(sec(n0.track ? 'Track' : 'Shape', ...sh));
  // ---- riders / groups
  const gr = [];
  if (solid) gr.push(row('Carries riders', toggle(n0.carry !== false, (on) => setKey('carry', on ? undefined : false, on ? 'Carries riders' : 'Slides under riders'), 'The hero rides along when standing on it'), 'The hero is carried when standing on it'));
  if (ACTOR_CATS.has(def0?.category) && ['path', 'line'].includes(n0.kind)) gr.push(row('Walks on ground', toggle(sp0.rail !== 'fly', (on) => setKey('rail', on ? 'ground' : 'fly', on ? 'Walks the route' : 'Flies the route'), 'Walks with gravity (route height ignored); off = flies exactly along the route'), 'On: walks the route with gravity. Off: flies exactly along it.'));
  const groups = partGroups(p0);
  if (movers.length === 1 && groups.length) gr.push(row('Move as one piece', toggle(!!sp0.rigid, (on) => setKey('rigid', on ? groups[0] : undefined, on ? 'Move group as one piece' : 'Move alone'), 'Every part of the group moves with this one'), 'Carries every part of the group "' + groups[0] + '" with it'));
  if (gr.length) out.push(sec('Riders', ...gr));
  // ---- many
  const many = [];
  if (['path', 'line', 'orbit'].includes(n0.kind) && movers.length === 1) {
    const nIn = h('input', { class: 'tb-num', type: 'number', min: 2, max: 64, step: 1, value: state.distN }); nIn.addEventListener('change', () => { state.distN = Math.max(2, Math.min(64, Math.round(+nIn.value || 6))); nIn.value = state.distN; });
    many.push(row('Spread along', [nIn, btn('Spread', 'duplicate', () => ctl.distribute(p0.id, state.distN), 'primary', 'Copies of this part, evenly spaced on the same route (they share it as a track)')], 'Put this many copies on the route, evenly spaced'));
  }
  if (movers.length > 1) {
    many.push(row('Stagger', slider(state.stagger, { min: 0, max: 1, step: 0.01, hard: [0, 1], live: (v) => { state.stagger = v; ctl.stagger(ids, v, true); }, commit: (v) => { state.stagger = v; ctl.stagger(ids, v); } }), 'Fans their start points out left to right: 5 bobbing platforms become a wave'));
    many.push(h('div', { class: 'tbmp-btns' }, btn('Evenly', 'grid', () => { state.stagger = 1; ctl.stagger(ids, 1); }, '', 'Spread their start points evenly round the cycle'), btn('In step', 'link', () => { state.stagger = 0; ctl.stagger(ids, 0); }, '', 'All start together')));
  }
  if (ed.selection.size > 1) many.push(h('div', { class: 'tbmp-btns' }, btn('Move together', 'layers', () => ctl.groupMove(), '', 'Groups the selection: everything rides with the first moving part as one piece (a ship, a rotating room)')));
  const others = ed.selectedParts().filter((p) => !specOf(p));
  if (movers.length === 1 && !others.length && !n0.track && ['path', 'line'].includes(n0.kind)) many.push(h('div', { class: 'tbmp-btns' }, btn('Share as a track', 'link', () => ctl.share(p0.id, [p0.id]), '', 'Turns this route into a named track other parts can ride')));
  if (many.length) out.push(sec(movers.length > 1 ? 'Together' : 'More of them', ...many));
  out.push(h('div', { class: 'tbmp-btns', style: { marginTop: '12px' } },
    btn(clock.playing ? 'Pause' : 'Preview', clock.playing ? 'clock' : 'play', () => { clock.toggle(); }, clock.playing ? '' : 'primary', 'Run it in the editor (Space with the Motion tool)'),
    movers.some((p) => hasOwnMotion(p) || isLegacyMover(p)) ? btn('Stop moving', 'trash', () => ctl.removeMotion(ids), 'danger', 'Remove the motion') : null));
  if (ed.tool !== 'motion') out.push(h('p', { class: 'tbmp-note', html: 'Press ' + kbdHtml('M') + ' to edit the route in the view: drag points, click the line to add, drag the orange ring to pick the start.' }));
  return out;
}
const bpmOf = (lvl) => { const b = +(lvl.settings?.bpm ?? lvl.ext?.music?.bpm ?? 120); return Number.isFinite(b) && b > 20 ? b : 120; };
function snapBeat(s, period, lvl) { if (!s.beat) return r2(period); const beat = 60 / bpmOf(lvl); return r2(Math.max(1, Math.round(period / beat)) * beat); }
function shapeRows(ed, ctl, movers, n0, sp0, set, setKey, live, lvl) {
  const rows = []; const p0 = movers[0];
  if (n0.track) {
    const tracks = trackParts(lvl).filter((t) => trackName(t)); const tp = findTrack(lvl, n0.track);
    rows.push(row('Rides', h('select', { class: 'tb-select', onchange: (e) => { const t = tracks[e.target.selectedIndex]; if (t) { setKey('track', trackName(t), 'Ride ' + trackName(t)); ctl.snapFollowers(movers.map((p) => p.id), true); } } }, tracks.map((t) => h('option', { selected: trackName(t) === n0.track }, trackName(t))))));
    rows.push(row('Height above', slider(Array.isArray(sp0.offset) ? sp0.offset[1] : 0, { min: -3, max: 6, step: 0.25, hard: [-60, 60], live: (v) => live((s) => ({ ...s, offset: [0, v, 0] })), commit: (v) => { setKey('offset', v ? [0, v, 0] : undefined, 'Height above track'); } }), 'Rides this far above the track line'));
    if (tp) rows.push(row('Spread evenly', toggle(tp.props?.spread !== false, (on) => ctl.commit([{ id: tp.id, props: { spread: on } }], on ? 'Spread riders' : 'Riders keep their place'), 'Riders without their own start point are spaced evenly')));
    if (tp) rows.push(h('div', { class: 'tbmp-btns' }, btn('Edit the track', 'pencil', () => { ed.setSelection([tp.id]); if (ed.tool !== 'motion') ed.setTool('motion'); }, '', 'Select the track to reshape it (every rider follows)'), btn('Own path', 'pathBrush', () => set((cur, p) => { const tpath = ctl.layer.entries.get(p.id)?.en?.E?.path; const s = { ...cur }; delete s.track; delete s.offset; s.kind = 'path'; if (tpath) { s.pts = tpath.pts.map((q) => [q[0] - p.pos[0], q[1] - p.pos[1], q[2] - p.pos[2]].map((v) => Math.round(v * 1000) / 1000)); s.closed = tpath.closed; s.curve = tpath.curve; } return s; }, 'Own copy of the path'), '', 'Leave the track and keep a private copy of its route')));
    return rows;
  }
  if (n0.kind === 'path') {
    rows.push(row('Corners', seg([['line', 'Straight'], ['smooth', 'Smooth'], ['round', 'Rounded']], sp0.curve || 'smooth', (v) => setKey('curve', v, 'Path corners'))));
    if ((sp0.curve || 'smooth') === 'round') rows.push(row('Corner radius', slider(sp0.radius ?? 1, { min: 0.1, max: 8, step: 0.1, hard: [0, 100], live: (v) => live((s) => ({ ...s, radius: v })), commit: (v) => setKey('radius', v, 'Corner radius') })));
    rows.push(row('Closed loop', toggle(!!sp0.closed, (on) => set((s) => ({ ...s, closed: on && (s.pts?.length || 0) >= 3, mode: on ? (s.mode === 'pingpong' ? 'loop' : s.mode) : (s.mode === 'loop' ? 'pingpong' : s.mode) }), on ? 'Close loop' : 'Open loop'))));
    rows.push(h('p', { class: 'tbmp-note' }, (sp0.pts?.length || 0) + ' points. With the Motion tool: drag points, click the line to add one, click a point for wait / speed / signal.'));
    rows.push(h('div', { class: 'tbmp-btns' }, btn('Reverse', 'rotate', () => set((s) => ({ ...s, pts: (s.pts || []).slice().reverse().map((q, i, a) => [q[0] - a[0][0], q[1] - a[0][1], q[2] - a[0][2]]), nodes: s.nodes ? s.nodes.slice().reverse() : undefined }), 'Reverse path'), '', 'Go the other way round')));
  } else if (n0.kind === 'line') {
    const to = (sp0.pts && sp0.pts[sp0.pts.length - 1]) || [0, 0, 6];
    rows.push(row('Distance', h('span', { class: 'tbmp-sum' }, fmt(Math.hypot(to[0], to[1], to[2]), 1) + ' m' + (Math.abs(to[1]) > 0.05 ? ' (' + (to[1] > 0 ? 'up ' : 'down ') + fmt(Math.abs(to[1]), 1) + ' m)' : '')), 'Drag the end point with the Motion tool'));
    rows.push(row('Rise', slider(to[1], { min: -12, max: 12, step: 0.5, hard: [-200, 200], digits: 1, live: (v) => live((s) => ({ ...s, pts: [[0, 0, 0], [to[0], v, to[2]]] })), commit: (v) => setKey('pts', [[0, 0, 0], [to[0], v, to[2]]], 'Rise') }), 'How far up (or down) the far end is'));
  } else if (n0.kind === 'orbit') {
    rows.push(row('Radius (m)', slider(n0.radius ?? 4, { min: 0.5, max: 20, step: 0.25, hard: [0.1, 400], live: (v) => live((s, p) => orbitRadius(s, v)), commit: (v) => set((s) => orbitRadius(s, v), 'Orbit radius') })));
    rows.push(row('Circle', seg([['y', 'Flat', 'Round like a carousel'], ['x', 'Upright', 'Round like a big wheel']], n0.axis === 'x' || n0.axis === 'z' ? 'x' : 'y', (v) => set((s) => { const R = s.radius ?? 4; const o = { ...s, axis: v }; o.center = v === 'y' ? [0, 0, R] : [0, R, 0]; return o; }, 'Orbit plane'))));
    rows.push(row('Direction', seg([[1, 'Clockwise'], [-1, 'Anticlockwise']], n0.dir, (v) => setKey('dir', v, 'Direction'))));
    rows.push(row('Arc (°)', slider(n0.arc ?? 360, { min: 30, max: 360, step: 5, hard: [1, 3600], digits: 0, live: (v) => live((s) => ({ ...s, arc: v })), commit: (v) => setKey('arc', v === 360 ? undefined : v, 'Orbit arc') }), 'Less than 360: it goes part way round (use Go back)'));
  } else if (n0.kind === 'spin') {
    rows.push(row('Axis', seg([['y', 'Upright'], ['x', 'Roll'], ['z', 'Tumble']], n0.axis, (v) => setKey('axis', v, 'Spin axis'))));
    rows.push(row('Direction', seg([[1, 'Clockwise'], [-1, 'Anticlockwise']], n0.dir, (v) => setKey('dir', v, 'Direction'))));
    if (n0.mode === 'pingpong') rows.push(row('Turn (°)', slider(n0.amp ?? 90, { min: 5, max: 360, step: 5, hard: [1, 3600], digits: 0, live: (v) => live((s) => ({ ...s, amp: v })), commit: (v) => setKey('amp', v, 'Turn angle') }), 'How far it turns before coming back'));
  } else if (n0.kind === 'bob') {
    rows.push(row('Height (m)', slider(n0.amp ?? 0.5, { min: 0.05, max: 6, step: 0.05, hard: [0, 100], live: (v) => live((s) => ({ ...s, amp: v })), commit: (v) => setKey('amp', v, 'Bob height') }), 'How far it moves each way'));
    rows.push(row('Direction', seg([['y', 'Up-down'], ['x', 'Side'], ['z', 'Fore-aft']], n0.axis, (v) => setKey('axis', v, 'Bob direction'))));
  } else if (n0.kind === 'swing') {
    rows.push(row('Swing (°)', slider(n0.amp ?? 45, { min: 5, max: 175, step: 1, hard: [0, 180], digits: 0, live: (v) => live((s) => ({ ...s, amp: v })), commit: (v) => setKey('amp', v, 'Swing angle') }), 'Degrees each side'));
    rows.push(row('Swings', seg([['x', 'Fore-aft'], ['z', 'Side'], ['y', 'Sweep', 'Turns left and right on the spot']], n0.axis, (v) => setKey('axis', v, 'Swing direction'))));
    if (n0.axis !== 'y') {
      rows.push(row('Arm (m)', slider(n0.radius ?? 3, { min: 0, max: 12, step: 0.25, hard: [0, 100], live: (v) => live((s) => ({ ...s, radius: v })), commit: (v) => setKey('radius', v, 'Swing arm') }), 'How far above it the pivot is (0 = rocks in place)'));
      rows.push(row('Tilt with it', toggle(n0.orient !== 'keep', (on) => setKey('orient', on ? 'follow' : 'keep', on ? 'Tilts with the swing' : 'Stays level'), 'On: tilts like a pendulum. Off: stays level like a swing seat'), 'On: tilts like a pendulum. Off: stays level like a swing seat'));
    }
  } else if (n0.kind === 'wave') {
    rows.push(row('Wave (m)', slider(n0.amp ?? 1, { min: 0, max: 6, step: 0.1, hard: [0, 100], live: (v) => live((s) => ({ ...s, amp: v })), commit: (v) => setKey('amp', v, 'Wave height') })));
    rows.push(row('Travel (m)', slider(n0.length ?? 6, { min: 1, max: 40, step: 0.5, hard: [0.5, 400], live: (v) => live((s) => ({ ...s, length: v })), commit: (v) => setKey('length', v, 'Wave travel') })));
    rows.push(row('Wavelength', slider(n0.wavelength ?? 3, { min: 0.5, max: 20, step: 0.25, hard: [0.1, 200], live: (v) => live((s) => ({ ...s, wavelength: v })), commit: (v) => setKey('wavelength', v, 'Wavelength') }), 'Metres from one crest to the next'));
  } else if (n0.kind === 'pivot') {
    rows.push(row('Fold (°)', slider(n0.angle ?? 90, { min: -180, max: 180, step: 5, hard: [-3600, 3600], digits: 0, live: (v) => live((s) => ({ ...s, angle: v })), commit: (v) => setKey('angle', v, 'Fold angle') })));
    rows.push(row('Hinge axis', seg([['x', 'Side'], ['z', 'Front'], ['y', 'Door']], n0.axis, (v) => setKey('axis', v, 'Hinge axis'))));
  }
  return rows;
}
function orbitRadius(s, R) { const o = { ...s }; const c = Array.isArray(s.center) ? s.center : (s.axis === 'x' || s.axis === 'z' ? [0, s.radius ?? 4, 0] : [0, 0, s.radius ?? 4]); const l = Math.hypot(...c) || 1; o.center = c.map((v) => Math.round((v / l) * R * 1000) / 1000); o.radius = R; return o; }
function trackView(ed, ctl, tp, lvl) {
  const out = []; const name = trackName(tp); const riders = followersOf(lvl, name);
  out.push(row('Name', textIn(name, (v) => {
    if (!v || v === name) return; if (trackParts(lvl).some((t) => t.id !== tp.id && trackName(t) === v)) { ctl.toast('Another track is already called "' + v + '"', 'bad'); return; }
    ctl.commit([{ id: tp.id, props: { name: v } }, ...riders.map((p) => ({ id: p.id, props: { $motion: { ...specOf(p), track: v } } }))], 'Rename track');
  }), 'Riders follow the track by this name'));
  out.push(h('p', { class: 'tbmp-note' }, riders.length ? riders.length + ' part' + (riders.length > 1 ? 's ride' : ' rides') + ' this track' + (tp.props?.riders > 0 && tp.props?.rider ? ' (+' + tp.props.riders + ' spawned in play)' : '') + '.' : 'Nothing rides it yet.'));
  const set = (patch, label) => ctl.commit([{ id: tp.id, props: patch }], label);
  const pr = tp.props || {};
  out.push(sec('Route',
    row('Corners', seg([['line', 'Straight'], ['smooth', 'Smooth'], ['round', 'Rounded']], ['line', 'smooth', 'round'].includes(pr.curve) ? pr.curve : (pr.$path?.curve || 'smooth'), (v) => set({ curve: v, ...(pr.$path ? { $path: { ...pr.$path, curve: v } } : {}) }, 'Track corners'))),
    row('Closed loop', toggle(pr.shape === 'custom' || pr.$path ? !!pr.closed : true, (on) => set({ closed: on, ...(pr.$path ? { $path: { ...pr.$path, closed: on } } : {}), mode: on ? (pr.mode === 'pingpong' ? 'loop' : pr.mode) : (pr.mode === 'loop' ? 'pingpong' : pr.mode) }, on ? 'Close track' : 'Open track'))),
    h('p', { class: 'tbmp-note' }, pr.shape && pr.shape !== 'custom' ? 'A ready-made ' + pr.shape + ' (size in Properties). Drag its points with the Motion tool to make it your own.' : 'Drag the points with the Motion tool (' + 'M' + '); every rider follows.')));
  out.push(sec('Riders move',
    row('Speed (m/s)', slider(+(pr.speed ?? 3), { min: 0.25, max: 16, step: 0.25, hard: [0, 200], commit: (v) => set({ speed: v }, 'Track speed') }), 'Riders without their own speed'),
    row('At the end', seg([['loop', 'Loop'], ['pingpong', 'Go back'], ['once', 'Stop'], ['onSignal', 'Signal']], pr.mode || 'loop', (v) => set({ mode: v }, 'Track end'))),
    row('Facing', seg([['keep', 'Keep'], ['follow', 'Face along'], ['bank', 'Bank']], pr.orient || 'keep', (v) => set({ orient: v }, 'Track facing'))),
    row('Spread evenly', toggle(pr.spread !== false, (on) => set({ spread: on }, on ? 'Spread riders' : 'Riders keep their place'))),
    row('Show in play', seg([['dots', 'Dots'], ['rail', 'Rail'], ['glow', 'Glow'], ['none', 'Hidden']], pr.show || 'dots', (v) => set({ show: v }, 'Track look')))));
  // add riders (F5 / W5)
  const types = [...new Set([...(ed.recent || []).filter((id) => { const d = ed.def(id); return d && !d.isTemplate && d.id !== TRACK_TYPE && d.category !== 'land'; }), ...RIDER_TYPES.filter((id) => ed.def(id))])].slice(0, 14);
  if (!types.includes(state.riderType)) state.riderType = types[0] || 'coin';
  const sel = h('select', { class: 'tb-select', onchange: (e) => { state.riderType = types[e.target.selectedIndex]; } }, types.map((id) => h('option', { selected: id === state.riderType }, ed.def(id)?.label || id)));
  const nIn = h('input', { class: 'tb-num', type: 'number', min: 1, max: 64, step: 1, value: state.riderN }); nIn.addEventListener('change', () => { state.riderN = Math.max(1, Math.min(64, Math.round(+nIn.value || 6))); nIn.value = state.riderN; });
  out.push(sec('Add riders', row('Part', sel), row('How many', [nIn, btn('Add', 'plus', () => ctl.addRiders(tp.id, state.riderType, state.riderN), 'primary', 'Real parts you can edit, evenly spread along the track')])));
  if (riders.length) out.push(h('div', { class: 'tbmp-btns' }, btn('Select riders', 'select', () => ed.setSelection(riders.map((p) => p.id)), '', 'Select every part riding this track'), btn(clock.playing ? 'Pause' : 'Preview', clock.playing ? 'clock' : 'play', () => clock.toggle())));
  return out;
}

registerPanel({
  id: 'motion', title: 'Motion', icon: 'move', dock: 'right', order: 20,
  build(el, ed) { state.el = el; render(el, ed); clock.on(() => { if (state.el?.isConnected) { const b = state.el.querySelector('.tbmp-btn.primary, .tbmp-btn'); void b; } }); },
  onShow(el, ed) { render(el, ed); },
  update(dt, el, ed) {
    if (el.contains(document.activeElement) && /^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement.tagName) && document.activeElement.type !== 'range') return;
    if (el.matches(':active') || el.querySelector('input[type=range]:active')) return;
    const sig = panelSig(ed) + '#' + clock.playing + '#' + ed.tool;
    if (sig !== state.sigFull) { state.sigFull = sig; render(el, ed); }
  },
});
