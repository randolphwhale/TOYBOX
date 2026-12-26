// k2_mode Level Settings card "How to win / lose": one plain summary sentence, preset chips, the win kind grid, then only the fields
// that kind uses (target, time, what to collect, medals, sudden death), the lose rules (lives, Guard Core, spotted), rounds, combos,
// beat presses, counter names and the screen toggles. Every edit is one undoable setExt('mode', packMode(cfg)).
import { ensureModeCss } from './css.js';
import { WIN_KINDS, MODE_PRESETS, COLLECT_WHAT, BEAT_KEYS, normMode, packMode, describeMode, MODE_DEFAULTS } from '../../packs/heads/mode.js';

export function buildCard(el, c) {
  ensureModeCss();
  const { h, row } = c;
  const raw = c.level?.ext?.mode && typeof c.level.ext.mode === 'object' ? c.level.ext.mode : null;
  const cfg = normMode(raw);
  const card = h('div', { class: 'md-card' });
  const save = (next, label) => { c.setExt('mode', packMode(next), label); };
  const put = (patch, label) => save({ ...cfg, ...patch, combo: { ...cfg.combo, ...(patch.combo || {}) }, beat: { ...cfg.beat, ...(patch.beat || {}) } }, label);
  const num = (val, min, max, step, on, w = 70) => h('input', { class: 'tb-input', type: 'number', value: val, min, max, step, style: `width:${w}px`, onchange: (e) => { const v = +e.target.value; if (Number.isFinite(v)) on(Math.max(min, Math.min(max, v))); } });
  const tog = (val, on) => h('input', { type: 'checkbox', checked: !!val, onchange: (e) => on(!!e.target.checked) });
  const sel = (val, opts, on) => h('select', { class: 'tb-select', onchange: (e) => on(e.target.value) }, opts.map(([v, l]) => h('option', { value: v, selected: String(v) === String(val) }, l)));
  const text = (val, on, ph = '') => h('input', { class: 'tb-text', type: 'text', value: val, maxlength: 24, placeholder: ph, style: 'width:110px', onchange: (e) => on(e.target.value.trim()) });
  const note = (t) => h('p', { class: 'tip' }, t);
  const head = (t) => h('h4', {}, t);
  // time as m:ss in one number box of seconds (0 = no clock)
  const timeBox = (val, on, allowZero = true) => num(val, allowZero ? 0 : 10, 3600, 5, on, 76);

  card.append(h('div', { class: 'sum' }, cfg.on ? describeMode(cfg) : 'Classic: reach the goal star (and finish the Goals checklist, if the level has one). Pick a game mode below to add scores, clocks, lives or rounds.'));
  // presets
  const cur = MODE_PRESETS.find((p) => JSON.stringify(packMode(p.cfg)) === JSON.stringify(packMode(cfg)));
  card.append(head('Start from'), h('div', { class: 'presets' }, MODE_PRESETS.map((p) => h('button', { class: cur === p ? 'on' : '', title: p.tip, 'data-tip': p.label, 'data-sub': p.tip,
    onclick: () => c.setExt('mode', p.cfg ? packMode(p.cfg) : null, 'Game mode: ' + p.label) }, p.label))));
  // win kind
  card.append(head('How to win'), h('div', { class: 'kinds' }, WIN_KINDS.map((k) => h('button', { class: cfg.win === k.id ? 'on' : '', title: k.blurb, 'data-tip': k.label, 'data-sub': k.blurb,
    onclick: () => put({ win: k.id }, 'Win: ' + k.label) }, k.label))));
  const kind = WIN_KINDS.find((k) => k.id === cfg.win); card.append(note(kind.blurb));
  const W = cfg.win;
  if (W === 'score' || W === 'versus' || W === 'collect') card.append(row(W === 'collect' ? 'How many' : W === 'versus' ? 'First to (points)' : 'Points to win', num(cfg.target, 1, 99999, 1, (v) => put({ target: v, hasTarget: true }, 'Win target'))));
  if (W === 'collect') card.append(row('Collect', sel(cfg.what, COLLECT_WHAT.map(([v, l]) => [v, l[0].toUpperCase() + l.slice(1)]), (v) => put({ what: v }, 'Collect what'))));
  if (W !== 'classic') card.append(row(W === 'survive' ? 'Survive for (s)' : W === 'best' ? 'Clock (s)' : 'Time limit (s)', timeBox(cfg.time, (v) => put({ time: v }, 'Mode clock'), !(W === 'survive' || W === 'best'))),
    note(cfg.time > 0 ? `${Math.floor(cfg.time / 60)}:${String(cfg.time % 60).padStart(2, '0')} on the clock.${W === 'score' || W === 'collect' || W === 'goal' || W === 'last' || W === 'goals' ? ' Running out of time loses.' : ''}` : 'No clock (0).'));
  if (W === 'best') card.append(row('Medals', h('span', { style: 'display:flex;gap:4px' }, cfg.medals.map((m, i) => num(m, 1, 99999, 5, (v) => { const md = cfg.medals.slice(); md[i] = v; put({ medals: md }, 'Medal scores'); }, 64)))), note('Bronze, silver and gold scores.'));
  if (W === 'versus') card.append(row('Sudden death on a tie', tog(cfg.sudden, (v) => put({ sudden: v }, 'Sudden death'))));
  // lose rules. The lives are the level's own (game/dying.js): once the level says a number itself, that is the one
  const own = c.level?.settings?.dying, lives = own?.lives ?? cfg.lives;
  card.append(head('How to lose'));
  card.append(row('Lives', num(lives, 0, 99, 1, (v) => (own?.lives === undefined ? put({ lives: v }, 'Lives') : c.set({ dying: { ...own, lives: v } }, 'Lives')))), note(lives > 0 ? `Every fall or defeat costs a life; at 0 the game is over. More under \u201cWhat dying costs\u201d.` : '0 = unlimited (the hero just respawns).'));
  card.append(row('Protect the Guard Core', tog(cfg.protect, (v) => put({ protect: v }, 'Protect target'))));
  if (cfg.protect) card.append(note('Place a Guard Core (md_guard_target): if enemies wear it down, you lose.'));
  card.append(row('Getting spotted', sel(cfg.spotted, [['off', 'Nothing happens'], ['life', 'Costs a life'], ['fail', 'Game over']], (v) => put({ spotted: v }, 'Spotted rule'))));
  // match shape
  card.append(head('Match'));
  card.append(row('Rounds', sel(cfg.rounds, [[1, 'One game'], [3, 'Best of 3'], [5, 'Best of 5'], [7, 'Best of 7']], (v) => put({ rounds: +v }, 'Rounds'))));
  card.append(row('Combos', tog(cfg.combo.on, (v) => put({ combo: { on: v } }, 'Combos'))));
  if (cfg.combo.on) card.append(row('Combo window (s)', num(cfg.combo.window, 0.5, 10, 0.5, (v) => put({ combo: { window: v } }, 'Combo window'))), row('Max multiplier', num(cfg.combo.max, 2, 10, 1, (v) => put({ combo: { max: v } }, 'Combo max'))),
    note('Points scored quickly one after another multiply (x2, x3...). Getting hit resets the combo.'));
  card.append(row('Beat presses', tog(cfg.beat.on, (v) => put({ beat: { on: v } }, 'Beat presses'))));
  if (cfg.beat.on) card.append(row('Press', sel(cfg.beat.key, BEAT_KEYS, (v) => put({ beat: { key: v } }, 'Beat key'))), note('Each press is judged against the music beat (perfect / good / miss). Use the rule trigger "presses on the beat" to give points.'));
  // names + screens
  card.append(head('Counters and screens'));
  card.append(row('Score counter', text(cfg.scoreVar, (v) => put({ scoreVar: v || MODE_DEFAULTS.scoreVar }, 'Score counter'), 'Score')));
  if (W === 'versus') card.append(row('Rival counter', text(cfg.rivalVar, (v) => put({ rivalVar: v || MODE_DEFAULTS.rivalVar }, 'Rival counter'), 'Rival')));
  card.append(row('Money counter', text(cfg.currency, (v) => put({ currency: v || MODE_DEFAULTS.currency }, 'Money counter'), 'Gold')));
  card.append(note('Counters are rule variables: rules, HUD widgets and Upgrade Stations read them by name.'));
  card.append(row('3-2-1 count-in', tog(cfg.countIn, (v) => put({ countIn: v }, 'Count-in'))));
  card.append(row('Results screen', tog(cfg.results, (v) => put({ results: v }, 'Results screen'))));
  card.append(note('A bar with the clock and the score shows until you place screen pieces of your own. To hide it, use Systems & displays.'));
  card.append(h('button', { class: 'tb-btn', style: 'width:100%', onclick: () => c.ed?.ui?.openPanel?.('hudlayout') }, 'Open the HUD layout'));
  el.append(card);
  return card;
}
