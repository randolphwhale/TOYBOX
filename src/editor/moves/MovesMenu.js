// Lad's moves: one window for everything about what Lad can do. Opened from Level settings (and from a Move, View or Room Zone).
//
//   openMovesMenu(ed, { scope: 'level' | 'game' | 'zone:<part id>', tab: 'moves' | 'follow' | 'ruler' | 'extras', pick })
//
// The same four tabs edit the same small record (src/play/player/moveset.js) wherever it is kept: the whole game, this level or area, or
// one zone. A key that is not set follows the layer below, so every control offers "same as below / on / off" and a way back.
import './moves.css';
import { h } from '../dom.js';
import { heroWords, heroOf } from '../heroWords.js';
import { icon } from '../icons.js';
import { glyphText, glyphHTML, glyphInfo } from '../../input/glyphs.js';
import { PatchParts } from '../History.js';
import { T0 } from '../../play/player/tuning.js';
import { MOVE_NAMES } from '../../play/player/states.js';
import { balance } from '../../game/Balance.js';
import { room, currentRoom } from '../../game/Areas.js';
import { currentGame, editingLevel, editGame } from '../game/GameBoard.js';
import { createStage } from './stage.js';
import { MOVE_GROUPS, MOVE_ORDER, MOVE_HOWTO, moveLabel, moveTip, moveGroup, lockedBy, FOLLOW_FROM, FOLLOW_NEXT, followPossible, followStandard, chainKey,
  JUMPS, JUMP_LIMITS, movesetTuning, simJump, mergeMoveset, mainAreaMoveset, inArea, airJumpsOf } from '../../play/player/moveset.js';

export const ZONE_TYPES = ['vw_move_zone', 'vw_view_zone', 'vw_room_zone'];
const ORDER = [...MOVE_NAMES].sort((a, b) => MOVE_ORDER.indexOf(a) - MOVE_ORDER.indexOf(b));
const BASICS = ['run', 'jump', 'ledgeGrab', 'climb'];
const GROUP_COLOR = { ground: '#34c768', jumps: '#4d8dff', air: '#8a5cf6', fight: '#ff7a45', wall: '#c98a3a', water: '#19b5d8' };
const FEELS = [['standard', 'Standard', 'The classic hero'], ['floaty', 'Floaty', 'Lighter gravity, more air control'], ['weighty', 'Weighty', 'Heavier, a little faster'], ['tiny', 'Tiny', 'A pocket-sized hero'], ['custom', 'Custom', 'Set the numbers yourself']];
const VERB = { airSpin: 'spin', punch: 'punch', dive: 'dive', groundPound: 'ground pound', airJump: 'air jump', wallKick: 'kick off a wall', ledgeGrab: 'grab a ledge', rollout: 'flip out of a dive' };
const AFTER = { flips: 'after a backflip or side flip', groundPound: 'as a ground pound begins' };
const aOr = (w) => (/^[aeiou]/i.test(w) ? 'an ' : 'a ') + w;
const CUSTOM = { run: 8, jump: 2.6, gravity: 1, air: 1 };
const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
const r2 = (v) => Math.round(v * 100) / 100;
const m1 = (v) => v.toFixed(1) + ' m';

// ------------------------------------------------------------------ the record: read and write
// Drop what says nothing: empty maps, undefined keys
export function tidyMoveset(o) {
  const out = {};
  for (const [k, v] of Object.entries(o || {})) {
    if (v === undefined || v === null) continue;
    if ((k === 'moves' || k === 'chains' || k === 'jumps') && !Object.keys(v).length) continue;
    out[k] = v;
  }
  return Object.keys(out).length ? out : undefined;
}
export function setLevelMoveset(ed, next, label) {
  const before = structuredClone(ed.store.getLevel().ext?.player || undefined), after = structuredClone(tidyMoveset(next));
  if (same(before, after)) return false;
  const put = (st, v) => { st.setExt({ player: structuredClone(v) }); st.setSettings({}); };
  ed.history.push({ label, do: (st) => put(st, after), undo: (st) => put(st, before) }); return true;
}
function setZoneMoveset(ed, id, next, label) {
  const p = ed.store.get(id); if (!p) return false; const t = tidyMoveset(next) || {}, props = { ...p.props };
  for (const k of ['moves', 'chains', 'jumps']) if (t[k]) props['$' + k] = t[k]; else delete props['$' + k];
  if (same(p.props, props)) return false;
  ed.history.push(new PatchParts([{ id, patch: { props: p.props || {} } }], [{ id, patch: { props } }], label)); return true;
}
function setGameMoveset(next, label) {
  const g = currentGame(); if (!g) return false; const t = tidyMoveset(next); if (same(g.options?.player, t)) return false;
  editGame(label, (x) => { x.options ||= {}; if (t) x.options.player = structuredClone(t); else delete x.options.player; }); return true;
}
const inGame = () => (currentGame() && editingLevel() ? currentGame() : null);
export const gameMoveset = () => inGame()?.options?.player || null;
export const gameBalance = () => (inGame()?.options?.balance ? balance(inGame().options.balance) : null);
const zoneName = (ed, p, n) => p.props?.name || `${ed.def(p.type)?.label || 'Zone'} ${n}`;

export function movesetScopes(ed) {
  const level = ed.store.getLevel(), out = [], g = inGame(), area = inArea(level);
  if (g) out.push({ id: 'game', kind: 'game', name: 'Whole game', ico: 'game', note: `Every level of ${g.title || 'this game'} starts from these.`, base: 'Standard' });
  out.push({ id: 'level', kind: 'level', name: area ? room(level)?.label || 'This area' : 'This level', ico: area ? 'home' : 'flag', area,
    note: area ? heroWords(level)('Only while Lad is in this area.') : g ? 'Only in this level. Anything you leave alone follows the whole game.' : 'Changes here apply to this level. A zone can change one spot, and rules can change any of it while playing.', base: area && level.ext?.player?.inherit === 'level' ? 'Same as main area' : g ? 'Same as game' : 'Standard' });
  const count = {};
  for (const p of level.parts) if (ZONE_TYPES.includes(p.type)) { count[p.type] = (count[p.type] || 0) + 1;
    out.push({ id: 'zone:' + p.id, kind: 'zone', part: p.id, name: zoneName(ed, p, count[p.type]), ico: 'volume', note: heroWords(level)('Only while Lad is inside this zone. Leaving it brings his other moves back.'), base: 'Same as level' }); }
  return out;
}
function layers(ed, sc) {
  const level = ed.store.getLevel(), game = gameMoveset(), main = mainAreaMoveset(level);
  if (sc.kind === 'game') return { own: game || {}, below: {} };
  if (sc.kind === 'level') return { own: level.ext?.player || {}, below: mergeMoveset(game, main) };
  const p = ed.store.get(sc.part)?.props || {};
  return { own: tidyMoveset({ moves: p.$moves, chains: p.$chains, jumps: p.$jumps }) || {}, below: mergeMoveset(game, main, level.ext?.player) };
}
// how many things a record sets, per tab
export function movesetCounts(o = {}) {
  const n = (x) => Object.keys(x || {}).length;
  return { moves: n(o.moves), follow: n(o.chains), ruler: n(o.jumps), extras: ['feel', 'airJumps', 'air', 'runBoost', 'wallRefresh', 'tripleTurn', 'coaching'].filter((k) => o[k] !== undefined).length };
}

// ------------------------------------------------------------------ jump sizes as they are in the level (gravity and game balance included)
const world = (ed, sc) => ({ gravity: sc.kind === 'game' ? 1 : +ed.store.getLevel().settings?.gravity || 1, bal: gameBalance() });
function sizeNow(m, k, w, path = true) { return simJump(movesetTuning({ ...m, jumps: m.jumps?.[k] ? { [k]: m.jumps[k] } : undefined }, w.gravity, w.bal), k, { path }); }
// the record { h, d } that makes jump k reach `want` in this level
function sizeRecord(m, k, w, want) {
  const now = sizeNow({ ...m, jumps: undefined }, k, { gravity: 1, bal: null }, false), rec = { h: m.jumps?.[k]?.h ?? now.apex, d: m.jumps?.[k]?.d ?? now.reach }, lim = (v, [a, b]) => Math.min(b, Math.max(a, v));
  if (JUMPS[k].flat) delete rec.d;
  for (let n = 0; n < 6; n++) {
    const got = sizeNow({ ...m, jumps: { [k]: rec } }, k, w, false); let off = 0;
    if (want.h) { const f = want.h / got.apex; rec.h = lim(rec.h * f, JUMP_LIMITS.h); off = Math.abs(f - 1); }
    if (want.d && rec.d) { const f = want.d / got.reach; rec.d = lim(rec.d * f, JUMP_LIMITS.d); off = Math.max(off, Math.abs(f - 1)); }
    if (off < 0.002) break;
  }
  const out = {}; if (want.h || m.jumps?.[k]?.h != null) out.h = r2(rec.h); if (rec.d && (want.d || m.jumps?.[k]?.d != null)) out.d = r2(rec.d);
  return out;
}

// ------------------------------------------------------------------ pictures of Lad doing each move (made once, kept for the session)
const albums = { lad: new Map(), lass: new Map() }; let shooting = null;
function takeShots(app, who, onShot, alive) {
  const shots = albums[who];
  if (shooting) { shooting.push(onShot); return; } shooting = [onShot];
  (async () => {
    const todo = MOVE_NAMES.filter((k) => !shots.has(k)); if (!todo.length) return; let st = null;
    try {
      st = await createStage(document.createElement('canvas'), app, who); st.pause();
      for (const k of todo) { await new Promise((r) => setTimeout(r, 24)); if (!alive()) break; if (k === 'weaponSpin') await st.gear(k); const url = st.shot(k, 208, 148); if (url) { shots.set(k, url); shooting.forEach((f) => f(k, url)); } }
    } finally { st?.dispose(); }
  })().catch((e) => console.error('[moves shots]', e)).finally(() => { shooting = null; });
}

// ------------------------------------------------------------------ the window
export function openMovesMenu(ed, opts = {}) {
  const said = heroWords(ed.store.getLevel()), who = heroOf(ed.store.getLevel()), app = ed.app || window.app; let scopes = movesetScopes(ed);
  const U = { scope: scopes.some((s) => s.id === opts.scope) ? opts.scope : 'level', tab: opts.tab || 'moves', move: 'jump', pair: 'longJump>dive', jump: 'jump', all: false, done: [], undone: [], live: null };
  if (opts.pick) { if (U.tab === 'moves') U.move = opts.pick; else if (U.tab === 'follow') U.pair = opts.pick; else if (U.tab === 'ruler') U.jump = opts.pick; }
  const scope = () => scopes.find((s) => s.id === U.scope) || scopes[0];
  let sc, own, below, eff; // the open scope, what it sets, what it sits on, both together
  const read = () => { scopes = movesetScopes(ed); sc = scope(); U.scope = sc.id; ({ own, below } = layers(ed, sc)); eff = mergeMoveset(below, own); };
  read();

  // ---- writing (every change is one undo step; the level's go through the editor's own history)
  function write(next, label) {
    const where = sc, was = structuredClone(own); next = tidyMoveset(next) || {};
    const go = (rec) => (where.kind === 'game' ? setGameMoveset(rec, label) : where.kind === 'zone' ? setZoneMoveset(ed, where.part, rec, label) : setLevelMoveset(ed, rec, label));
    if (!go(next)) { draw(); return; }
    U.done.push(where.kind === 'game' ? { label, undo: () => setGameMoveset(was, 'Undo: ' + label), redo: () => setGameMoveset(next, label) } : { label, undo: () => ed.undo(), redo: () => ed.redo() });
    U.undone.length = 0; read(); draw();
  }
  const undo = () => { const s = U.done.pop(); if (!s) return; s.undo(); U.undone.push(s); read(); draw(); };
  const redo = () => { const s = U.undone.pop(); if (!s) return; s.redo(); U.done.push(s); read(); draw(); };
  const mapSet = (field, key, v) => { const n = { ...own[field] }; if (v === undefined) delete n[key]; else n[key] = v; return { ...own, [field]: n }; };
  const isOn = (m) => (k) => m.moves?.[k] !== false;
  const moveOn = (k, m = eff) => isOn(m)(k) && !lockedBy(k, isOn(m));
  const chainOn = (key, m = eff) => m.chains?.[key] ?? followStandard(...key.split('>'));
  const setMove = (k, v) => write(mapSet('moves', k, v), v === undefined ? `${moveLabel(k)}: ${sc.base.toLowerCase()}` : `${moveLabel(k)}: ${v ? 'on' : 'off'}`);
  const setChain = (key, v) => write(mapSet('chains', key, v), `${pairName(key)}: ${v === undefined ? sc.base.toLowerCase() : v ? 'allowed' : 'blocked'}`);
  // a click on a switch: the other way round from now, back to "same" when that is what the layer below says anyway
  const flipMove = (k) => { const v = !isOn(eff)(k); setMove(k, v === isOn(below)(k) ? undefined : v); };
  const flipChain = (key) => { const v = !chainOn(key); setChain(key, v === chainOn(key, below) ? undefined : v); };
  const setKey = (k, v, label) => write({ ...own, [k]: same(v, below[k] ?? undefined) ? undefined : v }, label);
  const fromName = (f) => FOLLOW_FROM.find((r) => r[0] === f)?.[1] || f, nextName = (n) => FOLLOW_NEXT.find((r) => r[0] === n)?.[1] || n;
  const pairName = (key) => { const [f, n] = key.split('>'); return `${nextName(n)} after ${fromName(f).toLowerCase()}`; };

  // ---- the stage: the real Lad, shared by the tabs
  const canvas = h('canvas', { class: 'mv-canvas' }), keyRow = h('div', { class: 'mv-keys' }), svgBox = h('div', { class: 'mv-arcs' });
  const wait = h('div', { class: 'mv-wait' }, said('Lad is on the way…'));
  const stageEl = h('div', { class: 'mv-stage' }, canvas, svgBox, keyRow, wait); let stage = null, open = true;
  const KEYS = [['go', null], ['jump', 'jump'], ['crouch', 'crouch'], ['action', 'action'], ['spin', 'spin'], ['attack', 'attack'], ['run', 'run']].filter(([, a]) => a !== 'run' || !glyphInfo('run').unbound);
  for (const [k, a] of KEYS) keyRow.append(h('span', { class: 'mv-key', dataset: { k }, html: a ? glyphHTML(a, { size: 'inline', noUnboundNote: true }) : icon('move', 15) }));
  createStage(canvas, app, who).then((st) => {
    if (!open) { st.dispose(); return; } stage = st; wait.remove(); if (win) st.frame(win);
    st.onFrame = ({ keys }) => { for (const el of keyRow.children) { const k = el.dataset.k, on = k === 'go' ? Math.abs(keys.move.z) > 0.2 : keys[k]?.held || (k === 'attack' && keys.spin?.held); if (el.classList.contains('on') !== !!on) el.classList.toggle('on', !!on); } };
    play(); takeShots(app, who, (k, url) => root.querySelectorAll(`[data-shot="${k}"]`).forEach((el) => el.replaceWith(shotEl(k, url))), () => open);
  }).catch((e) => { console.error('[moves menu]', e); wait.textContent = 'The preview could not start. Everything else still works.'; });
  // what the preview plays: the open move with everything it needs switched on; follow-ups and sizes exactly as set
  function play() {
    if (!stage || U.live) return; const m = { feel: eff.feel, custom: eff.custom, chains: eff.chains, jumps: eff.jumps, airJumps: Math.max(1, airJumpsOf(eff)), wallRefresh: eff.wallRefresh, tripleTurn: eff.tripleTurn, runBoost: eff.runBoost };
    const id = U.tab === 'follow' ? U.pair : U.tab === 'ruler' ? 'ruler:' + U.jump : U.move;
    stage.show(id, m, { gravity: world(ed, sc).gravity });
  }

  // ---- small pieces
  const shotEl = (k, url = albums[who].get(k)) => (url ? h('img', { class: 'mv-shot', src: url, alt: '', draggable: 'false' }) : h('span', { class: 'mv-shot mv-noshot', dataset: { shot: k }, html: icon('boots', 26) }));
  const back = (on, tip, run) => h('button', { class: 'mv-back' + (on ? '' : ' none'), disabled: !on, 'aria-label': tip, 'data-tip': on ? tip : null, 'data-sub': on ? `Back to: ${sc.base.toLowerCase()}` : null, html: icon('restart', 15), onclick: (e) => { e.stopPropagation(); run(); } });
  const seg = (items, cur, cls = '') => h('div', { class: 'tb-seg mv-seg ' + cls }, items.map(([v, l, run, tip]) => h('button', { class: same(cur, v) ? 'on' : '', 'aria-pressed': String(same(cur, v)), 'data-tip': tip || null, onclick: run }, l)));
  const tri = (cur, was, words, set) => seg([['', `${sc.base} (${words[was ? 0 : 1].toLowerCase()})`, () => set(undefined)], [true, words[0], () => set(true)], [false, words[1], () => set(false)]], cur ?? '', 'mv-tri');
  const act = (label, ico, run, o = {}) => h('button', { class: 'tb-act mv-act ' + (o.cls || ''), disabled: o.off, 'data-tip': o.tip || null, 'data-sub': o.sub || null, onclick: run, html: (ico ? icon(ico, 16) : '') + `<span>${label}</span>` });

  // ---- tab: moves
  function movesTab() {
    const left = h('div', { class: 'mv-scroll mv-groups', dataset: { keep: 'moves' } });
    for (const [g, title] of MOVE_GROUPS) {
      const list = ORDER.filter((m) => moveGroup(m) === g); if (!list.length) continue;
      left.append(h('div', { class: 'mv-group' }, h('h4', { style: { '--c': GROUP_COLOR[g] } }, title), h('div', { class: 'mv-cards' }, list.map((m) => card(m, GROUP_COLOR[g])))));
    }
    const m = U.move, need = lockedBy(m, isOn(eff)), jumps = Object.keys(JUMPS).filter((k) => JUMPS[k].move === m), from = FOLLOW_FROM.some((r) => r[0] === m), next = FOLLOW_NEXT.some((r) => r[0] === m);
    const side = h('div', { class: 'mv-side' }, stageEl,
      h('h3', {}, moveLabel(m), h('small', { class: moveOn(m) ? 'on' : '' }, moveOn(m) ? 'On' : 'Off')), h('p', {}, moveTip(m) + '.'.repeat(/[.!?]$/.test(moveTip(m)) ? 0 : 1)),
      MOVE_HOWTO[m] ? h('p', { class: 'mv-how', html: glyphText(MOVE_HOWTO[m]) }) : null,
      tri(own.moves?.[m], isOn(below)(m), ['On', 'Off'], (v) => setMove(m, v)),
      need ? h('p', { class: 'mv-need', html: icon('lock', 14) + `<span>Needs ${moveLabel(need).toLowerCase()}, which is off here.</span>` }) : null,
      m === 'airJump' && !airJumpsOf(eff) ? h('p', { class: 'mv-need', html: icon('info', 14) + said('<span>Lad has no air jumps of his own here. Give him some in Extras, or let equipment do it.</span>') }) : null,
      h('div', { class: 'mv-links' }, jumps.length ? act('Height and distance', 'ruler', () => go('ruler', { jump: jumps[0] })) : null, from || next ? act('Follow-ups', 'link', () => go('follow', { pair: from ? chainKey(m, FOLLOW_NEXT.find(([n]) => followPossible(m, n))[0]) : chainKey('jump', m) })) : null));
    return h('div', { class: 'mv-two' }, left, side);
  }
  function card(m, c) {
    const on = moveOn(m), need = lockedBy(m, isOn(eff)), set = own.moves?.[m] !== undefined;
    return h('div', { class: 'mv-card' + (on ? ' on' : '') + (U.move === m ? ' sel' : ''), style: { '--c': c }, dataset: { move: m } },
      h('button', { class: 'mv-face', 'aria-label': 'Show ' + moveLabel(m), onclick: () => { U.move = m; draw(); } }, shotEl(m), h('b', {}, moveLabel(m))),
      set ? h('i', { class: 'mv-dot', 'data-tip': `Set here: ${own.moves[m] ? 'on' : 'off'}` }) : null,
      need ? h('span', { class: 'mv-lock', 'data-tip': `Needs ${moveLabel(need).toLowerCase()}`, html: icon('lock', 15) })
        : h('button', { class: 'tb-toggle' + (on ? ' on' : ''), role: 'switch', 'aria-checked': String(on), 'aria-label': moveLabel(m), onclick: () => { U.move = m; flipMove(m); } }));
  }

  // ---- tab: follow-ups
  function followTab() {
    const table = h('table', { class: 'mv-table' }, h('thead', {}, h('tr', {}, h('th', {}, h('span', { class: 'mv-corner' }, 'After…')), FOLLOW_NEXT.map(([n, l]) => h('th', { class: moveOn(n === 'rollout' ? 'dive' : n) ? '' : 'off' }, l)))),
      h('tbody', {}, FOLLOW_FROM.map(([f, l]) => h('tr', {}, h('th', {}, l), FOLLOW_NEXT.map(([n, nl]) => {
        if (!followPossible(f, n)) return h('td', {}, h('span', { class: 'mv-cell no', 'aria-label': 'Cannot happen' }, '·'));
        const key = chainKey(f, n), on = chainOn(key), set = own.chains?.[key] !== undefined;
        return h('td', {}, h('button', { class: 'mv-cell' + (on ? ' on' : '') + (set ? ' set' : '') + (U.pair === key ? ' sel' : ''), dataset: { pair: key }, 'aria-pressed': String(on), 'aria-label': pairName(key) + (on ? ': allowed' : ': blocked'), html: icon(on ? 'check' : 'close', 16), onclick: () => { U.pair = key; flipChain(key); } }));
      })))));
    // looking at a pair is free: rest on it (or tab to it) and Lad tries it
    let t = 0; const look = (e) => { const key = e.target.closest?.('[data-pair]')?.dataset.pair; clearTimeout(t); if (key && key !== U.pair) t = setTimeout(() => { if (!table.isConnected) return; U.pair = key; table.querySelector('.mv-cell.sel')?.classList.remove('sel'); table.querySelector(`[data-pair="${key}"]`)?.classList.add('sel'); sideBox.replaceChildren(...side().filter(Boolean)); play(); }, e.type === 'focusin' ? 0 : 260); };
    table.addEventListener('mouseover', look); table.addEventListener('mouseleave', () => clearTimeout(t)); table.addEventListener('focusin', look);
    const side = () => { const [f, n] = U.pair.split('>'), on = chainOn(U.pair), again = f === n;
      return [stageEl, h('h3', {}, fromName(f), h('span', { class: 'mv-then', html: icon('chevRight', 18) }), nextName(n), h('small', { class: on ? 'on' : '' }, on ? 'Allowed' : 'Blocked')),
        h('p', {}, again ? `Allowed means ${said('Lad')} can ${VERB[n]} again and again without landing.` : n === 'rollout' ? said('Can Lad flip up out of a dive with a second jump?') : `Can ${said('Lad')} ${VERB[n]} ${AFTER[f] || 'after ' + aOr(fromName(f).toLowerCase())}?`),
        tri(own.chains?.[U.pair], chainOn(U.pair, below), ['Allowed', 'Blocked'], (v) => setChain(U.pair, v)),
        again || !['airSpin', 'dive', 'groundPound'].includes(n) ? null : h('p', { class: 'mv-quiet' }, said('A follow-up you add works once before Lad lands. Allow a move after itself to lift that.'))]; };
    const sideBox = h('div', { class: 'mv-side' }, side());
    return h('div', { class: 'mv-two mv-wide' }, h('div', { class: 'mv-scroll', dataset: { keep: 'follow' } }, table), sideBox);
  }

  // ---- tab: jump ruler
  let win = null; // the window in metres, kept while dragging
  function rulerTab() {
    const w = world(ed, sc), m = U.live ? { ...eff, jumps: { ...eff.jumps, ...U.live } } : eff;
    const size = Object.fromEntries(Object.keys(JUMPS).map((k) => [k, sizeNow(m, k, w)])); const ready = (k) => moveOn(JUMPS[k].move);
    const rows = Object.entries(JUMPS).map(([k, J]) => {
      const set = own.jumps?.[k], on = ready(k), num = (dim, v, what) => h('label', { class: 'mv-num' }, h('input', { type: 'number', step: 0.1, min: JUMP_LIMITS[dim][0], max: JUMP_LIMITS[dim][1], value: v.toFixed(1), disabled: !on, 'aria-label': `${J.label} ${what.toLowerCase()} in metres`,
        onfocus: () => { if (U.jump !== k) { U.jump = k; paint(); mark(); play(); } }, onchange: (e) => { const x = +e.target.value; if (x > 0 && Math.abs(x - v) > 0.04) saveSizes({ [k]: { [dim]: x } }, `${J.label}: ${m1(x)} ${dim === 'h' ? 'high' : 'across'}`); else draw(); } }), 'm');
      return h('div', { class: 'mv-jrow' + (U.jump === k ? ' sel' : '') + (on ? '' : ' off'), dataset: { jump: k }, style: { '--c': J.color }, onclick: (e) => { if (e.target.closest('input,.mv-back') || U.jump === k) return; U.jump = k; draw(); } },
        h('i', { class: 'mv-swatch' }), h('div', { class: 'mv-jname' }, h('b', {}, J.label), J.note || !on ? h('small', {}, on ? J.note : `${moveLabel(JUMPS[k].move)} is off here`) : null), num('h', size[k].apex, 'High'), J.flat ? h('span', { class: 'mv-num mv-na' }, '–') : num('d', size[k].reach, 'Across'), back(!!set, 'Reset ' + J.label.toLowerCase(), () => write(mapSet('jumps', k, undefined), 'Reset ' + J.label.toLowerCase())));
    });
    const list = h('div', { class: 'mv-jrows' }, h('div', { class: 'mv-jhead' }, h('span', {}, 'Jump'), h('span', {}, 'High'), h('span', {}, 'Across')), rows), mark = () => list.querySelectorAll('.mv-jrow').forEach((el) => el.classList.toggle('sel', el.dataset.jump === U.jump));
    const box = h('div', { class: 'mv-ruler' }, h('div', { class: 'mv-rmain' }, stageEl, h('div', { class: 'mv-rfoot' }, h('p', {}, h('b', {}, 'Drag a line'), ' to make that jump higher or longer. ', w.gravity !== 1 ? `Shown with this level’s gravity (×${r2(w.gravity)}).` : 'Shown at walking speed, from flat ground. Holding run carries a jump further.'),
      h('button', { class: 'mv-all' + (U.all ? ' on' : ''), 'aria-pressed': String(U.all), 'data-tip': 'Scale every jump together', 'data-sub': 'Or hold Shift while you drag', onclick: () => { U.all = !U.all; draw(); }, html: icon('link', 15) + '<span>Move all together</span>' }))), h('div', { class: 'mv-scroll', dataset: { keep: 'ruler' } }, list));
    paint = () => drawArcs(size, ready, w); requestAnimationFrame(() => paint?.()); return box;
  }
  let paint = null;
  const saveSizes = (want, label) => { const w = world(ed, sc), jumps = { ...own.jumps };
    for (const [k, v] of Object.entries(want)) { const r = sizeRecord(eff, k, w, v), b = sizeNow({ ...below, jumps: below.jumps }, k, { gravity: 1, bal: null }, false); for (const [d, f] of [['h', 'apex'], ['d', 'reach']]) if (r[d] != null && Math.abs(r[d] - b[f]) < 0.03) delete r[d]; if (Object.keys(r).length) jumps[k] = r; else delete jumps[k]; }
    write({ ...own, jumps }, label); };
  function fit(size, ready, W, H) {
    const on = Object.keys(JUMPS).filter((k) => ready(k) || k === U.jump), right = Math.max(9, ...on.map((k) => size[k].reach)) + 3, top = Math.max(3, ...on.map((k) => size[k].apex)) + 2.3, foot = 1.1, side = 1.7;
    let mpp = Math.max((right + side) / W, (top + foot) / H); return { left: -side, right: W * mpp - side, bottom: -foot, top: H * mpp - foot, mpp };
  }
  function drawArcs(size, ready, w) {
    const W = stageEl.clientWidth, H = stageEl.clientHeight; if (!W || !H || !svgBox.isConnected || U.tab !== 'ruler') return;
    if (!win || !stageEl.classList.contains('drag')) win = fit(size, ready, W, H); // held still during a drag, so the pointer always means the same metres
    stage?.frame(win);
    const X = (x) => ((x - win.left) / win.mpp).toFixed(1), Y = (y) => ((win.top - y) / win.mpp).toFixed(1), d = (pts) => 'M' + pts.map(([x, y]) => X(x) + ' ' + Y(y)).join('L');
    const every = win.mpp > 0.05 ? 5 : win.mpp > 0.022 ? 2 : 1; let grid = '';
    for (let x = 0; x < win.right; x++) grid += `<line x1="${X(x)}" x2="${X(x)}" y1="${x % every ? Y(0) : 0}" y2="${+Y(0) + (x % every ? 4 : 7)}" class="${x % every ? 'mv-tick' : 'mv-grid'}"/>${x % every ? '' : `<text x="${X(x)}" y="${+Y(0) + 21}" class="mv-onground">${x}${x ? '' : ' m'}</text>`}`;
    for (let y = every; y < win.top; y += every) grid += `<line x1="${X(0)}" x2="${W}" y1="${Y(y)}" y2="${Y(y)}" class="mv-grid"/><text x="${+X(0) - 9}" y="${+Y(y) + 4}" text-anchor="end">${y}</text>`;
    const keys = Object.keys(JUMPS).filter((k) => ready(k) || k === U.jump), sel = U.jump, s = size[sel], c = JUMPS[sel].color, a = s.path.reduce((p, q) => (q[1] > p[1] ? q : p)), off = !ready(sel);
    const ghost = own.jumps?.[sel] || U.live?.[sel] ? sizeNow(below, sel, w) : null;
    const pill = (x, y, t, anchor = 'middle') => { const n = t.length * 7.4 + 16, bx = Math.max(4, Math.min(W - n - 4, anchor === 'middle' ? x - n / 2 : x)); return `<g class="mv-pill"><rect x="${bx}" y="${y - 12}" width="${n}" height="24" rx="12"/><text x="${bx + n / 2}" y="${y + 4.5}" text-anchor="middle">${t}</text></g>`; };
    svgBox.innerHTML = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${grid}
      ${keys.filter((k) => k !== sel).map((k) => `<path d="${d(size[k].path)}" stroke="${JUMPS[k].color}" class="mv-arc"/><path d="${d(size[k].path)}" class="mv-hit" data-arc="${k}"/>`).join('')}
      ${ghost ? `<path d="${d(ghost.path)}" class="mv-ghost"/>` : ''}
      <line x1="${X(a[0])}" x2="${X(a[0])}" y1="${Y(a[1])}" y2="${Y(0)}" class="mv-drop" stroke="${c}"/>
      <path d="${d(s.path)}" class="mv-arc mv-halo"/><path d="${d(s.path)}" stroke="${c}" class="mv-arc mv-main${off ? ' off' : ''}"/>${off ? '' : `<path d="${d(s.path)}" class="mv-hit" data-arc="${sel}"/>`}
      ${off ? '' : `<g class="mv-handle ns" data-grip="h" transform="translate(${X(a[0])} ${Y(a[1])})"><circle r="22" class="mv-reach"/><circle r="12" fill="${c}"/><path d="M0-6.5 3.6-2.6H-3.6ZM0 6.5 3.6 2.6H-3.6Z"/></g>`}
      ${off || JUMPS[sel].flat ? '' : `<g class="mv-handle ew" data-grip="d" transform="translate(${X(s.reach)} ${Y(0)})"><circle r="22" class="mv-reach"/><circle r="12" fill="${c}"/><path d="M-6.5 0-2.6 3.6V-3.6ZM6.5 0 2.6 3.6V-3.6Z"/></g>`}
      ${pill(+X(a[0]), Math.max(16, +Y(a[1]) - 28), m1(s.apex) + ' high')}${JUMPS[sel].flat ? '' : pill(+X(s.reach), +Y(0) - 28, m1(s.reach) + ' across')}</svg>`;
  }
  // dragging: a handle moves one way, the line itself both; Shift (or the button) scales every jump by the same amount
  svgBox.addEventListener('pointerdown', (e) => {
    const arc = e.target.closest('[data-arc]')?.dataset.arc, grip = e.target.closest('[data-grip]')?.dataset.grip; if (U.tab !== 'ruler' || (!arc && !grip) || e.button) return; e.preventDefault();
    const k = grip ? U.jump : arc, w = world(ed, sc), ready = (j) => moveOn(JUMPS[j].move), start = sizeNow(eff, k, w), flat = JUMPS[k].flat; if (U.jump !== k) { U.jump = k; draw(); }
    const box = svgBox.getBoundingClientRect(), at = (ev) => [(ev.clientX - box.left) * win.mpp + win.left, win.top - (ev.clientY - box.top) * win.mpp], from = at(e); let want = null, raf = 0, moved = false;
    const step = (ev) => {
      const [x, y] = at(ev), v = {}; if (!moved && Math.hypot(ev.clientX - e.clientX, ev.clientY - e.clientY) < 4) return; moved = true;
      if (grip !== 'd' && (grip || from[1] > start.apex * 0.12)) v.h = Math.max(JUMP_LIMITS.h[0], start.apex * Math.max(0.05, y / from[1])); // the grabbed point stays under the pointer
      if (grip !== 'h' && !flat && (grip || from[0] > start.reach * 0.12)) v.d = Math.max(JUMP_LIMITS.d[0], start.reach * Math.max(0.05, x / from[0]));
      if (v.h) v.h = Math.round(v.h * 10) / 10; if (v.d) v.d = Math.round(v.d * 10) / 10; // sizeRecord() keeps the record inside the limits
      if (U.all || ev.shiftKey) { want = {}; const fh = (v.h || start.apex) / start.apex, fd = (v.d || start.reach) / start.reach; for (const j of Object.keys(JUMPS)) { if (!ready(j)) continue; const s = j === k ? start : sizeNow(eff, j, w, false), q = {}; if (Math.abs(fh - 1) > 0.004) q.h = s.apex * fh; if (Math.abs(fd - 1) > 0.004 && !JUMPS[j].flat) q.d = s.reach * fd; if (Object.keys(q).length) want[j] = q; } }
      else want = { [k]: v };
      raf ||= requestAnimationFrame(() => { raf = 0; if (!want) return; U.live = Object.fromEntries(Object.entries(want).map(([j, q]) => [j, sizeRecord(eff, j, w, q)])); const m = { ...eff, jumps: { ...eff.jumps, ...U.live } }, size = Object.fromEntries(Object.keys(JUMPS).map((j) => [j, sizeNow(m, j, w)]));
        drawArcs(size, ready, w); for (const [j, z] of Object.entries(size)) { const f = root.querySelectorAll(`[data-jump="${j}"] input`); if (f[0]) f[0].value = z.apex.toFixed(1); if (f[1]) f[1].value = z.reach.toFixed(1); } });
    };
    const end = (ev) => {
      window.removeEventListener('pointermove', step); window.removeEventListener('pointerup', end); window.removeEventListener('pointercancel', end); cancelAnimationFrame(raf); stageEl.classList.remove('drag'); U.live = null; const n = want ? Object.keys(want).length : 0;
      if (n && moved && ev.type === 'pointerup') saveSizes(want, n > 1 ? 'Resize every jump' : 'Resize ' + JUMPS[k].label.toLowerCase()); else draw();
    };
    stageEl.classList.add('drag'); window.addEventListener('pointermove', step); window.addEventListener('pointerup', end); window.addEventListener('pointercancel', end);
  });

  // ---- tab: extras
  function extrasTab() {
    const feel = eff.feel || 'standard', c = { ...CUSTOM, ...eff.custom };
    const line = (ico, label, note, ctl, keys) => h('div', { class: 'mv-xrow' }, h('div', { class: 'mv-xico', html: icon(ico, 20) }), h('div', { class: 'mv-xtext' }, h('b', {}, label), h('small', {}, note)), h('div', { class: 'mv-xctl' }, ctl), back([].concat(keys).some((k) => own[k] !== undefined), 'Reset ' + label.toLowerCase(), () => write({ ...own, ...Object.fromEntries([].concat(keys).map((k) => [k, undefined])) }, 'Reset ' + label.toLowerCase())));
    const pick = (k, dflt, items, name) => seg(items.map(([v, l, tip]) => [v, l, () => setKey(k, same(v, dflt) && below[k] === undefined ? undefined : v, `${name}: ${l.toLowerCase()}`), tip]), eff[k] ?? dflt);
    const slide = (k, label, min, max, step, fmt) => { const out = h('output', {}, fmt(c[k])); return h('label', { class: 'mv-slide' }, h('span', {}, label), h('input', { type: 'range', min, max, step, value: c[k], oninput: (e) => { out.textContent = fmt(+e.target.value); }, onchange: (e) => write({ ...own, feel: 'custom', custom: { ...c, [k]: +e.target.value } }, 'Hero feel: ' + label.toLowerCase()) }), out); };
    const setFeel = (id) => write({ ...own, feel: id === (below.feel || 'standard') && id !== 'custom' ? undefined : id, custom: id === 'custom' ? c : undefined }, 'Hero feel: ' + id);
    return h('div', { class: 'mv-scroll mv-extras', dataset: { keep: 'extras' } },
      line('boots', 'Feel', FEELS.find((f) => f[0] === feel)?.[2] || '', seg(FEELS.map(([id, l, tip]) => [id, l, () => setFeel(id), tip]), feel), ['feel', 'custom']),
      feel === 'custom' ? h('div', { class: 'mv-custom' }, slide('run', 'Run speed', 5, 12, 0.5, (v) => v + ' m/s'), slide('jump', 'Jump height', 1.5, 4, 0.1, (v) => v.toFixed(1) + ' m'), slide('gravity', 'Gravity', 0.4, 1.6, 0.05, (v) => '×' + v.toFixed(2)), slide('air', 'Air control', 0.3, 1.5, 0.05, (v) => '×' + v.toFixed(2))) : null,
      line('boots', 'Running', said('How much faster Lad goes while running. A walk stays the same.'), pick('runBoost', T0.sprintMul, [[1.2, 'Jog'], [T0.sprintMul, 'Standard'], [1.7, 'Fast'], [2, 'Dash']], 'Running'), 'runBoost'),
      line('wings', 'Air jumps', said('Extra jumps Lad can use before landing, on top of any from equipment.'), pick('airJumps', 0, [[0, 'None'], [1, '1'], [2, '2'], [3, '3'], [5, '5']], 'Air jumps'), 'airJumps'),
      line('restart', 'Wall kicks refill air moves', said('On: a wall kick gives back the air spin and the dive flip, so Lad can climb a single wall forever.'), pick('wallRefresh', false, [[false, 'Off'], [true, 'On']], 'Wall kicks refill air moves'), 'wallRefresh'),
      line('rotate', 'Triple jump can turn around', 'On: the jump chain carries on after a sharp turn.', pick('tripleTurn', false, [[false, 'Off'], [true, 'On']], 'Triple jump can turn around'), 'tripleTurn'),
      line('drop', 'Breath', said('How long Lad can stay under water. Refills at the surface and at bubble streams.'), pick('air', 0, [[0, 'Endless'], [15, '15 s'], [30, '30 s'], [60, '60 s']], 'Breath'), 'air'),
      line('info', 'Move tips', 'Small hints that show which key does what.', pick('coaching', 'on', [['on', 'On'], ['first', 'First time'], ['off', 'Off']], 'Move tips'), 'coaching'));
  }

  // ---- the frame around the tabs
  const TABS = [['moves', 'Moves', 'star'], ['follow', 'Follow-ups', 'link'], ['ruler', 'Jump ruler', 'ruler'], ['extras', 'Extras', 'sliders']];
  const FIELDS = { moves: ['moves'], follow: ['chains'], ruler: ['jumps'], extras: ['feel', 'custom', 'airJumps', 'air', 'runBoost', 'wallRefresh', 'tripleTurn', 'coaching'] };
  function go(tab, pick) { U.tab = tab; Object.assign(U, pick); win = null; draw(); }
  const root = h('div', { class: 'mv-root' }), foot = h('div', { class: 'mv-foot' });
  function draw() {
    if (!open) return; const keep = {}; root.querySelectorAll('[data-keep]').forEach((el) => { keep[el.dataset.keep] = el.scrollTop; });
    const focus = holdFocus();
    if (sc.kind === 'zone' && U.tab === 'extras') U.tab = 'moves'; const n = movesetCounts(own), total = n.moves + n.follow + n.ruler + n.extras; paint = null; svgBox.innerHTML = '';
    const tabs = TABS.filter(([id]) => id !== 'extras' || sc.kind !== 'zone'), zones = scopes.filter((s) => s.kind === 'zone'), chip = (s) => { const k = movesetCounts(layers(ed, s).own), c = k.moves + k.follow + k.ruler + k.extras; return h('button', { class: 'mv-scope' + (s.id === U.scope ? ' on' : ''), 'aria-pressed': String(s.id === U.scope), dataset: { scope: s.id }, onclick: () => { U.scope = s.id; win = null; read(); draw(); } }, h('span', { html: icon(s.ico, 16) }), s.name, c ? h('em', { 'data-tip': `${c} change${c === 1 ? '' : 's'} here` }, c) : null); };
    root.replaceChildren(
      h('div', { class: 'mv-scopes' }, h('div', { class: 'mv-chips' }, scopes.filter((s) => s.kind !== 'zone').map(chip), zones.length ? h('span', { class: 'mv-sep' }) : null, zones.map(chip),
        h('button', { class: 'mv-scope add', 'data-tip': 'Give one spot its own moves', 'data-sub': said('Places a Move Zone: inside it Lad follows its rules'), onclick: () => { ed.ui.modal.close(); ed.pickType('vw_move_zone'); ed.ui.toast(said('Click where Lad’s moves should change, then open them from the zone'), 'info', 4200); } }, h('span', { html: icon('plus', 16) }), 'Zone')),
      h('p', { class: 'mv-note' }, sc.note, ' ', sc.area ? h('label', { class: 'mv-follow' }, h('input', { type: 'checkbox', checked: own.inherit === 'level', onchange: (e) => write({ ...own, inherit: e.target.checked ? 'level' : undefined }, e.target.checked ? 'Follow the main area' : 'Stop following the main area') }), 'Follow the main area for the rest') : null)),
      h('div', { class: 'mv-tabs', role: 'tablist' }, tabs.map(([id, l, ico]) => h('button', { role: 'tab', class: U.tab === id ? 'on' : '', 'aria-selected': String(U.tab === id), dataset: { tab: id }, onclick: () => go(id) }, h('span', { html: icon(ico, 17) }), l, n[id] ? h('em', {}, n[id]) : null))),
      h('div', { class: 'mv-tab', role: 'tabpanel' }, { moves: movesTab, follow: followTab, ruler: rulerTab, extras: extrasTab }[U.tab]()));
    root.querySelectorAll('[data-keep]').forEach((el) => { if (keep[el.dataset.keep]) el.scrollTop = keep[el.dataset.keep]; });
    stageEl.classList.toggle('ruler', U.tab === 'ruler');
    foot.replaceChildren(...[act('Undo', 'undo', undo, { off: !U.done.length, tip: U.done.length ? 'Undo: ' + U.done.at(-1).label : null }), act('Redo', 'redo', redo, { off: !U.undone.length }),
      h('span', { class: 'mv-gap' }), ...(U.tab === 'moves' ? [act('Basics only', null, () => write({ ...own, moves: Object.fromEntries(MOVE_NAMES.filter((k) => !BASICS.includes(k)).map((k) => [k, false])) }, 'Basic moves only'), { tip: 'Run, jump, climb and grab ledges', sub: 'Good for a first level. Rules can teach the rest later' }), act('All on', null, () => { const off = MOVE_NAMES.filter((k) => below.moves?.[k] === false); write({ ...own, moves: Object.fromEntries(off.map((k) => [k, true])) }, 'Every move on'); }, { off: !MOVE_NAMES.some((k) => eff.moves?.[k] === false) })]
        : U.tab === 'follow' ? [act('Allow everything', null, () => write({ ...own, chains: Object.fromEntries(FOLLOW_FROM.flatMap(([f]) => FOLLOW_NEXT.filter(([x]) => followPossible(f, x)).map(([x]) => chainKey(f, x))).filter((k) => !chainOn(k, below)).map((k) => [k, true])) }, 'Allow every follow-up'), { tip: 'Any move after any other', sub: said('Lad can cross almost anything with this') })] : []),
      act('Reset this page', 'restart', () => write({ ...own, ...Object.fromEntries(FIELDS[U.tab].map((k) => [k, undefined])) }, `Reset ${TABS.find((t) => t[0] === U.tab)[1].toLowerCase()}`), { off: !n[U.tab], sub: `Back to: ${sc.base.toLowerCase()}`, tip: 'Reset this page' }),
      total > n[U.tab] ? act('Reset everything here', null, () => write({ ...own, ...Object.fromEntries(Object.values(FIELDS).flat().map((k) => [k, undefined])) }, said('Reset Lad’s moves'))) : null, h('button', { class: 'tb-act primary', onclick: () => ed.ui.modal.close() }, 'Done')].filter(Boolean));
    focus(); play();
  }
  // redrawing keeps the keyboard where it was: the control with the same name, the nearest one when there are several
  function holdFocus() {
    const a = document.activeElement, box = [root, foot].find((x) => x.contains(a)); if (!box) return () => {};
    const all = () => [...box.querySelectorAll('button, input')], name = (el) => el.tagName + (el.dataset.scope || el.dataset.tab || el.dataset.pair || el.getAttribute('aria-label') || el.closest('label')?.firstChild?.textContent || el.textContent), key = name(a), at = all().indexOf(a);
    return () => { const now = all(), near = (list) => list.filter((el) => !el.disabled && el.offsetParent !== null).sort((p, q) => Math.abs(now.indexOf(p) - at) - Math.abs(now.indexOf(q) - at))[0]; (near(now.filter((el) => name(el) === key)) || near(now))?.focus({ preventScroll: true }); };
  }
  const onKey = (e) => { if (!(e.ctrlKey || e.metaKey) || (e.code !== 'KeyZ' && e.code !== 'KeyY')) return; e.preventDefault(); e.stopImmediatePropagation(); if (e.code === 'KeyY' || e.shiftKey) redo(); else undo(); };
  const watch = new ResizeObserver(() => paint?.()); watch.observe(stageEl);
  window.addEventListener('keydown', onKey, true);
  ed.ui.modal.show({ title: said('Lad’s moves'), iconName: 'boots', color: '#8a5cf6', body: root, foot, size: 'mv-modal', onClose: () => { open = false; window.removeEventListener('keydown', onKey, true); watch.disconnect(); stage?.dispose(); stage = null; try { ed.ui.schedulePanel(true); } catch (e) {} opts.onClose?.(); } });
  draw();
  return { U, stage: () => stage, draw };
}
