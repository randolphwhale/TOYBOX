// The "Sky settings" section of the level settings: look and scenery, what moves time, day count, weather, dates, and a week to try
// conditions on. All of it folds away; the folds are remembered per person (ed.prefs.skyFolds). Data: docs/successor/SKY.md.
import './sky.css';
import { h } from './dom.js';
import { icon } from './icons.js';
import { SKIES } from '../core/constants.js';
import { freshSkybox } from '../skybox/spec.js';
import { calendarInfo, civilDay, dateLabel, localTime, matchesSchedule, scheduleIssues, SEASONS } from '../systems/calendar.js';
import { phaseOf } from '../systems/clock.js';
import { adoptTime, cleanPlan, cleanTime, dayLabel, rollKind, timeSource } from '../systems/sky.js';
import { legacyHidden } from '../successor/curation.js';
import { ensureKits, getKit } from '../kits/load.js';
import { followsLevel, openGame } from './SystemsDisplays.js';
import { clearHere } from './scope.js';
import { editGame } from './game/GameBoard.js';

export const SKY_LOOK = { day: ['#5ab8ff', '#c4ecff'], sunset: ['#ff8a5c', '#ffd98a'], night: ['#1f2a63', '#5a5aa8'], space: ['#05071a', '#26346e'],
  nebula: ['#3a1460', '#d8608a'], neon: ['#14072b', '#c22a86'], storm: ['#3b4658', '#8d9ab0'], undersea: ['#0f6f8f', '#3cc4d2'] };
const KINDS = [['clear', 'Clear', 'sun'], ['rain', 'Rain', 'wxRain'], ['snow', 'Snow', 'wxSnow'], ['wind', 'Wind', 'wxWind'], ['fog', 'Fog', 'wxFog'], ['storm', 'Storm', 'storm']];
const KIND = Object.fromEntries(KINDS.map((k) => [k[0], k]));
const MODES = [
  ['still', 'Nothing', 'The sky always looks the way you chose above.'],
  ['run', 'Time passes', 'Day and night go round while you play.'],
  ['sleep', 'Only sleeping', 'Time stands still until Lad sleeps in a bed, or a rule moves it.'],
  ['events', 'Only events', 'Time stands still until a rule or a sun dial moves it. Beds only rest.'],
  ['computer', 'The player’s clock', 'The same date and time as the player’s computer. Nothing in the level can change it.'],
];
const clockText = (v) => { const m = Math.round((((v % 24) + 24) % 24) * 60) % 1440; return Math.floor(m / 60) + ':' + String(m % 60).padStart(2, '0'); };
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const note = (...t) => h('p', { class: 'tbsky-note' }, ...t);
const line = (label, ...ctl) => h('div', { class: 'tbsky-line' }, h('label', {}, label), h('div', { class: 'tbsky-ctl' }, ...ctl));
const seg = (opts, cur, pick, label) => h('div', { class: 'tbsky-seg', role: 'group', 'aria-label': label }, opts.map(([v, text]) => h('button', { type: 'button', class: cur === v ? 'on' : '', 'aria-pressed': String(cur === v), onclick: () => cur !== v && pick(v) }, text)));
const check = (label, on, pick, tip) => h('button', { type: 'button', class: 'tbsky-check' + (on ? ' on' : ''), role: 'checkbox', 'aria-checked': String(on), 'data-tip': tip, onclick: () => pick(!on) }, h('i', { html: on ? icon('check', 12) : '' }), label);
const number = (v, commit, { min = 0, max = 9999, step = 1, unit = '', label } = {}) => [h('input', { class: 'tb-text tbsky-num', type: 'number', value: v, min, max, step, 'aria-label': label, onchange: (e) => { const n = Math.max(min, Math.min(max, +e.target.value)); if (e.target.value === '' || !Number.isFinite(n)) { e.target.value = v; return; } commit(n); } }), unit ? h('span', { class: 'tbsky-unit' }, unit) : null];
const text = (v, commit, ph, attrs = {}) => h('input', { class: 'tb-text', type: 'text', value: v || '', placeholder: ph, maxlength: 120, ...attrs, onchange: (e) => commit(e.target.value.trim()) });
const pickList = (opts, cur, commit, label) => { const el = h('select', { class: 'tb-select', 'aria-label': label, onchange: (e) => commit(e.target.value) }, opts.map(([v, t]) => h('option', { value: v }, t))); el.value = String(cur ?? ''); return el; };
const range = (v, { min, max, step, fmt = String, cls = '', label }, commit) => {
  const out = h('b', { class: 'tbsky-val' }, fmt(v)), r = h('input', { class: 'tb-range ' + cls, type: 'range', min, max, step, value: v, 'aria-label': label });
  const paint = () => r.style.setProperty('--p', ((+r.value - min) / (max - min)) * 100 + '%'); paint();
  r.addEventListener('input', () => { out.textContent = fmt(+r.value); paint(); }); r.addEventListener('change', () => commit(+r.value));
  return [r, out];
};

/** One line that says what the sky does: shown on the header, so a closed section still answers the question. */
export function skySummary(level) {
  const st = level.settings || {}, t = cleanTime(adoptTime(level).time), out = [];
  if (t.mode === 'still') out.push('Always ' + (t.start == null ? (st.sky || 'day') : clockText(t.start)));
  else out.push({ run: `${t.minutes} minute days`, sleep: 'Sleeping moves time', events: 'Events move time', computer: 'Player’s clock' }[t.mode]);
  if (t.mode !== 'still' && t.count !== 'off') out.push(t.count === 'down' ? `${t.total} day${t.total === 1 ? '' : 's'} left` : 'counts days');
  const w = adoptTime(level).weather || st.weather;
  if (cleanPlan(w)) out.push('changing weather'); else if (w?.kind && w.kind !== 'clear' && KIND[w.kind]) out.push(KIND[w.kind][1].toLowerCase());
  return out.join(' · ');
}

export function skySection(ui, ed, lvl, st) {
  const folds = (ed.prefs.skyFolds ||= {}), adopted = adoptTime(lvl), raw = adopted.time, t = cleanTime(raw), weather = adopted.weather || st.weather;
  const set = (patch, label) => ed.setSettings(patch, label);
  // the first change takes over from the older clock, calendar or home plot, with the same values
  const own = adopted.from === 'sky' ? {} : { clock: undefined, calendar: undefined, ...(adopted.weather ? { weather: adopted.weather } : {}) };
  const setTime = (patch, label) => set({ ...own, time: { ...raw, v: 1, ...patch } }, label);
  const setWeather = (patch, label) => {
    const next = { kind: 'clear', ...(weather || {}), ...patch }; if (!next.plan) delete next.plan;
    const none = next.kind === 'clear' && !next.plan;
    set({ ...(adopted.weather ? { ...own, time: { ...raw, v: 1 } } : {}), weather: none ? undefined : next }, label);
  };
  const fold = (id, title, info, kids, open = false) => {
    const isOpen = folds[id] ?? open, body = h('div', { class: 'tbsky-body', hidden: !isOpen }, kids);
    const btn = h('button', { type: 'button', class: 'tbsky-fold' + (isOpen ? ' open' : ''), 'aria-expanded': String(isOpen), onclick: () => {
      const v = (folds[id] = body.hidden); body.hidden = !v; btn.classList.toggle('open', v); btn.setAttribute('aria-expanded', String(v)); ed.savePrefs?.();
    } }, h('span', { class: 'car', html: icon('caret', 14) }), h('b', {}, title), h('small', {}, info));
    return h('div', { class: 'tbsky-group' }, btn, body);
  };
  const kids = [look(), time(), t.mode === 'still' ? null : days(), weatherPart(), dates(), preview()];

  // ---- look and scenery
  function look() {
    const cur = SKY_LOOK[st.sky] ? st.sky : 'day', box = st.skybox, scen = !box ? 'old' : box.base === 'none' ? 'none' : 'grass';
    const pick = (v) => set({ skybox: v === 'old' ? null : { ...(box || freshSkybox()), base: v } }, 'Scenery');
    return fold('look', 'Look', cap(cur) + (box ? '' : ', old scenery'), [
      h('div', { class: 'tbsky-looks' }, SKIES.map((s) => h('button', { type: 'button', class: cur === s ? 'on' : '', 'aria-pressed': String(cur === s), onclick: () => set({ sky: s }, 'Sky') }, h('i', { style: { background: `linear-gradient(${SKY_LOOK[s] || SKY_LOOK.day})` } }), cap(s)))),
      t.mode === 'still' && t.start == null ? null : note('The hour of the day colours the sky in this level. The look decides the rest, such as stars and sea.'),
      line('Scenery', seg([['grass', 'Grass'], ['none', 'Empty'], ...(box && legacyHidden() ? [] : [['old', 'Old']])], scen, pick, 'Scenery')),
      scen === 'grass' ? line('Ground', seg([[1, 'One colour'], [0, 'None']], box.floor === 0 ? 0 : 1, (v) => { const { floor, ...rest } = box; set({ skybox: v ? rest : { ...rest, floor: 0 } }, 'Skybox ground'); }, 'Ground')) : null,
      h('button', { type: 'button', class: 'tb-act tbsky-open', onclick: () => { if (!box) set({ skybox: freshSkybox() }, 'Scenery'); ed.openSkybox(); }, html: icon('land', 17) + 'Open skybox editor' }),
    ], true);
  }
  // ---- what moves time
  function time() {
    const me = MODES.find((m) => m[0] === t.mode), rows = [];
    if (adopted.from === 'home') rows.push(note('The home in this level runs the time now. Change anything here and these settings run it instead.'));
    if (lvl.parts.some((p) => p.type === 'sky_controller')) rows.push(note('A Sky Controller in this level also changes the time.'));
    rows.push(h('div', { class: 'tbsky-modes', role: 'radiogroup', 'aria-label': 'What moves time' }, MODES.map(([id, label]) => h('button', { type: 'button', role: 'radio', 'aria-checked': String(id === t.mode), class: id === t.mode ? 'on' : '',
      onclick: () => id !== t.mode && setTime({ mode: id, ...(id === 'still' ? { start: undefined } : raw.start == null ? { start: 8 } : {}) }, 'What moves time') }, h('i'), label))), note(me[2]));
    if (t.mode !== 'computer' && t.start != null) rows.push(line('Starts at', ...range(t.start, { min: 0, max: 23.5, step: 0.5, fmt: clockText, cls: 'tbsky-day', label: 'Starts at' }, (v) => setTime({ start: v }, 'Start time'))));
    if (t.mode === 'run') rows.push(line('One day lasts', ...number(t.minutes, (v) => setTime({ minutes: v }, 'Length of a day'), { min: 0.1, max: 1440, step: 'any', unit: 'minutes', label: 'Minutes in a day' })));
    if (['run', 'sleep'].includes(t.mode)) {
      rows.push(line('Lad wakes at', ...range(t.wake, { min: t.turn, max: 12, step: 0.5, fmt: clockText, label: 'Lad wakes at' }, (v) => setTime({ wake: v }, 'Wake-up time'))));
      rows.push(check('Sleeping by day brings the night', t.swap, (v) => setTime({ sleepTo: v ? 'swap' : undefined }, 'Sleeping by day'), 'Off: Lad always sleeps until the next morning'));
    }
    rows.push(...everyLevel());
    return fold('time', 'What moves time', me[1], rows, true);
  }
  // one time for the whole game (game.options.time): every level that sets none of its own carries on with the same hour and day
  function everyLevel() {
    const g = openGame(), S = ed.store.getLevel().settings, whole = g?.options?.time, mine = !!(S.time || S.clock || S.calendar); if (!g || followsLevel(ed.store.getLevel())) return [];
    const btn = (id, label, onclick) => h('button', { type: 'button', class: 'tb-act tbsky-open', 'data-every': id, onclick }, label);
    const clear = { time: undefined, clock: undefined, calendar: undefined }, own = (patch, label) => clearHere(ed, Object.keys(patch), label);
    const share = () => { editGame('Time in every level', (x) => { (x.options ||= {}).time = { ...structuredClone(raw), v: 1, keep: 'game', id: raw.id || 'world' }; }); own(clear, 'Time: same as game'); };
    const stop = () => { const was = structuredClone(whole); editGame('Time in every level', (x) => { delete x.options.time; }); if (!mine) set({ time: was }, 'Time'); };
    if (whole && !mine) return [note('Every level of this game shares this time and carries on where the last one stopped. A change here is for this level only.'), btn('stop', 'Stop sharing it with every level', stop)];
    if (whole) return [note('This level has its own time. The other levels share the game\u2019s.'), btn('back', 'Back to the game\u2019s time', () => own(clear, 'Time: same as game')), btn('share', 'Use this time in every level', share)];
    return t.mode === 'still' ? [] : [btn('share', 'Use this time in every level', share)];
  }
  // ---- counting days
  function days() {
    const end = t.end, endSet = (patch, label) => setTime({ end: { result: 'lose', ...end, ...patch } }, label), rows = [];
    rows.push(seg([['off', 'Don’t count'], ['up', 'Count up'], ['down', 'Count down']], t.count, (v) => setTime({ count: v, ...(v === 'down' && !t.total ? { total: 3 } : {}), ...(v === 'up' && t.count === 'down' ? { total: 0 } : {}), ...(v !== 'off' && !t.show.includes('day') ? { show: ['day', ...t.show] } : {}) }, 'Counting days'), 'Counting days'));
    if (t.count === 'up') {
      rows.push(line('First day', ...number(t.first, (v) => setTime({ first: v }, 'First day'), { label: 'First day' })));
      rows.push(line('Stop after', ...number(t.total, (v) => setTime({ total: v }, 'Number of days'), { unit: t.total ? 'days' : 'days (0 = never)', label: 'Stop after this many days' })));
    } else if (t.count === 'down') rows.push(line('Days to go', ...number(t.total, (v) => setTime({ total: v }, 'Number of days'), { min: 1, label: 'Number of days' })));
    if (t.count !== 'off') rows.push(line('New day at', ...range(t.turn, { min: 0, max: 12, step: 1, fmt: clockText, label: 'New day at' }, (v) => setTime({ turn: v, wake: Math.max(v, t.wake) }, 'New day at'))));
    if (t.total) {
      const result = ['win', 'none'].includes(end.result) ? end.result : 'lose', scenes = Object.keys(lvl.ext?.cutscenes || {});
      rows.push(h('h5', {}, 'When the last day is over'), seg([['lose', 'Lad loses'], ['win', 'Lad wins'], ['none', 'Only rules']], result, (v) => endSet({ result: v }, 'Last day'), 'When the last day is over'));
      rows.push(line('First play', scenes.length || end.cutscene ? pickList([['', 'No cutscene'], ...[...new Set([...scenes, end.cutscene].filter(Boolean))].map((n) => [n, n + (scenes.includes(n) ? '' : ' (missing)')])], end.cutscene || '', (v) => endSet({ cutscene: v || undefined }, 'Ending cutscene'), 'Cutscene') : h('small', { class: 'tbsky-unit' }, 'No cutscenes in this level yet')));
      if (result !== 'none') rows.push(line('Message', text(end.text, (v) => endSet({ text: v || undefined }, 'Ending message'), result === 'lose' ? 'The last day is over.' : 'You made it!')));
      if (result === 'lose') rows.push(note('The level then starts again from the first day.'));
    }
    if (t.count !== 'off') {
      rows.push(h('h5', {}, 'Leaving the level'), seg([['level', 'Starts over'], ['game', 'Count goes on']], t.keep, (v) => setTime({ keep: v }, 'Leaving the level'), 'Leaving the level'));
      if (t.keep === 'game') rows.push(line('Shared as', text(t.id, (v) => setTime({ id: v || 'world' }, 'Shared days'), 'world', { maxlength: 40 })), note('Levels of one game with the same name here share their days.'));
    }
    rows.push(h('h5', {}, 'Show while playing'), h('div', { class: 'tbsky-checks' }, [['day', t.count === 'off' ? 'Weekday' : 'Day'], ['time', 'Time'], ['weather', 'Weather']].map(([k, l]) => (k === 'day' && t.count === 'off' && !t.dates && t.mode !== 'computer' ? null : check(l, t.show.includes(k), (v) => setTime({ show: v ? [...t.show, k] : t.show.filter((x) => x !== k) }, 'Show while playing'))))));
    return fold('days', 'Days', t.count === 'off' ? 'Not counted' : t.count === 'down' ? `${t.total} to go, then ${{ win: 'Lad wins', none: 'rules decide' }[end.result] || 'Lad loses'}` : 'Counting up from ' + t.first, rows);
  }
  // ---- weather
  function weatherPart() {
    const plan = cleanPlan(weather), kind = KIND[weather?.kind] ? weather.kind : 'clear', way = plan ? 'plan' : kind === 'clear' ? 'none' : 'one', rows = [];
    const setPlan = (patch, label) => setWeather({ plan: { every: plan?.every, minutes: plan?.minutes, chances: Object.fromEntries(plan?.chances || []), days: plan?.days || [], ...patch } }, label);
    const cycles = t.mode !== 'still';
    rows.push(seg([['none', 'None'], ['one', 'Always one'], ['plan', 'Changing']], way, (v) => setWeather(v === 'none' ? { kind: 'clear', plan: undefined } : v === 'one' ? { kind: kind === 'clear' ? 'rain' : kind, intensity: weather?.intensity ?? 0.6, plan: undefined }
      : { plan: { every: cycles ? 'day' : 'minutes', minutes: 5, chances: { clear: 6, rain: 3, storm: 1 } } }, 'Weather'), 'Weather'));
    if (way === 'one') rows.push(h('div', { class: 'tbsky-kinds' }, KINDS.slice(1).map(([id, label, ic]) => h('button', { type: 'button', class: kind === id ? 'on' : '', 'aria-pressed': String(kind === id), onclick: () => setWeather({ kind: id }, 'Weather: ' + label), html: icon(ic, 17) + `<span>${label}</span>` }))));
    if (plan) {
      rows.push(line('Changes', seg([['day', 'Every day'], ['minutes', 'Timed']], plan.every, (v) => setPlan({ every: v }, 'Weather changes'), 'Weather changes')));
      if (plan.every === 'minutes') rows.push(line('Every', ...number(plan.minutes, (v) => setPlan({ minutes: v }, 'Weather changes'), { min: 0.1, max: 1440, step: 'any', unit: 'minutes', label: 'Minutes between changes' })));
      else if (!cycles) rows.push(note('Days never pass in this level, so the weather will stay the same.'));
      const chance = Object.fromEntries(plan.chances), sum = plan.chances.reduce((a, [, n]) => a + n, 0);
      rows.push(h('h5', {}, 'How likely'), ...KINDS.map(([id, label, ic]) => { const v = chance[id] || 0, max = Math.max(10, ...plan.chances.map(([, n]) => n));
        return h('div', { class: 'tbsky-line tbsky-chance' + (v ? '' : ' off') }, h('label', { html: icon(ic, 15) + label }), h('div', { class: 'tbsky-ctl' }, ...range(v, { min: 0, max, step: 1, fmt: (x) => (x ? Math.round((x / (sum - v + x)) * 100) + '%' : 'never'), label: label + ' chance' }, (x) => setPlan({ chances: { ...chance, [id]: x || undefined } }, 'Weather chances')))); }));
      const put = (i, patch) => setPlan({ days: plan.days.map((r, j) => (j === i ? { ...r, ...patch } : r)) }, 'Weather on special days');
      rows.push(h('h5', {}, 'On special days'), ...plan.days.map((r, i) => h('div', { class: 'tbsky-special' }, text(r.when, (v) => v && put(i, { when: v }), 'day 4', { 'aria-label': 'When' }), pickList(KINDS.map((k) => [k[0], k[1]]), r.kind, (v) => put(i, { kind: v }), 'Weather'),
        h('button', { type: 'button', class: 'tbsky-x', 'aria-label': 'Remove', onclick: () => setPlan({ days: plan.days.filter((_, j) => j !== i) }, 'Weather on special days'), html: icon('close', 13) }))));
      rows.push(h('button', { type: 'button', class: 'tbsky-add', onclick: () => setPlan({ days: [...plan.days, { when: t.count === 'off' ? 'night' : t.total ? 'final day' : 'day 4', kind: 'storm' }] }, 'Weather on special days'), html: icon('plus', 13) + 'Add a special day' }));
    }
    if (way !== 'none') {
      rows.push(line('Strength', ...range(weather?.intensity ?? 0.6, { min: 0.1, max: 1, step: 0.05, fmt: (v) => Math.round(v * 100) + '%', label: 'Strength' }, (v) => setWeather({ intensity: v }, 'Weather strength'))));
      const compass = (v) => ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(v / 45) % 8], windy = kind === 'wind' ? 8 : kind === 'storm' ? 6 : 2;
      if (plan || kind !== 'fog') {
        rows.push(line('Blows to', ...range(weather?.windDir ?? 60, { min: 0, max: 345, step: 15, fmt: compass, label: 'Wind direction' }, (v) => setWeather({ windDir: v }, 'Wind direction'))));
        rows.push(line('Wind speed', ...range(weather?.windSpeed ?? windy, { min: 0, max: 20, step: 1, fmt: (v) => v + ' m/s', label: 'Wind speed' }, (v) => setWeather({ windSpeed: v }, 'Wind speed'))));
      }
      // only snow drains warmth, so the choice is offered where it can snow. One that is already on stays in sight, to be switched off
      const snows = kind === 'snow' && !plan || !!plan && (plan.chances.some(([k, n]) => k === 'snow' && n > 0) || plan.days.some((r) => r.kind === 'snow'));
      if (snows || weather?.cold) rows.push(check('Freezing cold', !!weather?.cold, (v) => setWeather({ cold: v || undefined }, 'Freezing cold'), 'Snow drains warmth: Lad warms up at campfires'), snows ? null : note('This only counts while it snows.'));
    }
    return fold('weather', 'Weather', way === 'plan' ? 'Changing' : KIND[kind][1], rows);
  }
  // ---- dates and seasons
  function dates() {
    if (t.mode === 'still') return null;
    const real = t.mode === 'computer', d = t.dates || {}, put = (patch, label) => setTime({ dates: { date: '2026-03-01', ...d, ...patch } }, label), rows = [];
    if (!real) rows.push(check('This level has dates and seasons', !!t.dates, (v) => setTime({ dates: v ? { date: dateLabel(localTime().day) } : undefined }, 'Dates and seasons')));
    if (t.dates && !real) {
      rows.push(line('First date', h('input', { class: 'tb-text', type: 'date', min: '1001-01-01', max: '9998-12-31', value: civilDay(d.date) != null ? d.date : '2026-03-01', 'aria-label': 'First date', onchange: (e) => civilDay(e.target.value) != null && put({ date: e.target.value }, 'First date') })));
      rows.push(line('Season', pickList([['auto', 'Follows the month'], ...SEASONS.map((s) => [s, 'Always ' + s])], d.season || 'auto', (v) => put({ season: v }, 'Season'), 'Season')));
    }
    if (t.dates || real) rows.push(line('Spring starts', pickList('January February March April May June July August September October November December'.split(' ').map((m, i) => [i + 1, m]), d.springMonth || 3, (v) => put({ springMonth: +v }, 'Spring starts'), 'Spring starts')));
    rows.push(note('Rules, shops, quests and music can also follow the real date in any level: write “real:” first, as in ', h('code', {}, 'real:12-25'), ' or ', h('code', {}, 'real:saturday'), '.'));
    return fold('dates', 'Dates and seasons', real ? 'The real date' : t.dates ? d.date : 'Off', rows);
  }
  // ---- try a week: a private clock, never written to the level or a save
  function preview() {
    if (t.mode === 'still') return null;
    const id = 'preview', cfg = timeSource({ time: raw }).calendar, plan = cleanPlan(weather), seed = String(st.seed ?? lvl.name ?? 'level');
    const start = t.mode === 'computer' ? localTime().day : civilDay(cfg?.date) ?? 0; let at = 0, from = 0, hour = t.start ?? 12;
    const view = (i, hr) => ({ active: true, hours: hr, phase: phaseOf(hr), calendar: cfg ? calendarInfo(start + i, cfg) : null, days: { count: t.count !== 'off', day: t.first + i, left: t.total ? t.total - i : null } });
    const wx = (i) => (plan ? plan.days.find((r) => matchesSchedule(r.when, view(i, 12), 'clear'))?.kind || (plan.every === 'day' ? rollKind(plan, seed, i) : null) : null) || (KIND[weather?.kind] ? weather.kind : 'clear');
    const strip = h('div', { class: 'tbsky-week' }), info = h('div', { class: 'tbsky-found' }), head = h('b', { class: 'tbsky-when' });
    const test = h('input', { class: 'tb-text', type: 'text', placeholder: t.count === 'off' ? 'night rain' : 'day 4 night', 'aria-label': 'Try a condition', oninput: () => render() });
    const last = t.total ? t.total - 1 : Infinity;
    function week() {
      strip.replaceChildren(...Array.from({ length: 7 }, (_, k) => from + k).filter((i) => i <= last).map((i) => { const v = view(i, 12), k = wx(i);
        return h('button', { type: 'button', class: i === at ? 'on' : '', 'data-tip': KIND[k][1] + (v.calendar ? ', ' + v.calendar.date : ''), onclick: () => { at = i; week(); }, html: icon(KIND[k][2], 15) + `<span>${v.calendar ? cap(v.calendar.weekday.slice(0, 3)) : t.count === 'off' ? i + 1 : v.days.day}</span>` }); }));
      render();
    }
    function render() {
      const v = view(at, hour), k = wx(at), match = (e) => matchesSchedule(e, v, k), found = [];
      head.textContent = [t.count !== 'off' ? dayLabel(t, v.days.day, v.days.left) : null, v.calendar ? cap(v.calendar.weekday) + ', ' + v.calendar.season : null, clockText(hour), KIND[k][1].toLowerCase()].filter(Boolean).join(' · ');
      const add = (on, label, extra) => found.push(h('div', { class: 'tbsky-hit' + (on ? ' on' : '') }, h('i'), h('span', {}, label), extra ? h('small', {}, extra) : null));
      if (test.value.trim()) { add(match(test.value), match(test.value) ? 'True at this moment' : 'Not true at this moment'); for (const w of scheduleIssues(test.value, { settings: { time: raw } })) found.push(note(w)); }
      for (const p of lvl.parts) {
        if (!(p.type === 'vendor_stall' || p.type.startsWith('shop_')) || !(p.props?.opening || String(p.props?.stock || '').includes('@'))) continue;
        const open = !p.props.opening || match(p.props.opening), items = String(p.props.stock || '').split(/[,;\n]+/).map((e) => e.trim().split('@')).filter(([x, e]) => x && (!e || match(e))).slice(0, 4).map(([x]) => x.split(':')[0]);
        add(open, p.props.title || 'Shop', open ? items.join(', ') || 'open' : 'closed');
      }
      for (const q of Object.values(lvl.ext?.rpg?.quests || {})) if (q?.available) add(match(q.available), 'Quest: ' + q.name);
      for (const r of lvl.ext?.rules || []) { if (r?.enabled === false) continue; const e = r?.when?.on === 'calendar' ? r.when.value : r?.when?.on === 'newDay' && r.when.n ? 'day ' + r.when.n : null; if (e) add(match(/^day \d+-/.test(e) ? e.replace('day', 'days') : e), r.name || 'Rule: ' + e); }
      const battle = getKit('battle');
      for (const z of lvl.parts.filter((p) => p.type === 'bt_zone')) { const res = battle?.previewEncounters?.(z.props || {}, v, k); if (res) { add(res.odds.length > 0, z.props?.name || 'Encounter grass', res.odds.join(', ') || 'nobody'); if (res.applied.length) found.push(note('Changed now by ' + res.applied.join(', '))); for (const w of res.warnings) found.push(note(w)); } }
      info.replaceChildren(...found);
    }
    const go = (d) => { const n = from + d; if (n >= 0 && n <= last) { at = from = n; week(); } };
    const rows = [h('div', { class: 'tbsky-weekrow' }, h('button', { type: 'button', class: 'tbsky-x', 'aria-label': 'Week before', onclick: () => go(-7) }, '‹'), strip, h('button', { type: 'button', class: 'tbsky-x', 'aria-label': 'Week after', onclick: () => go(7) }, '›')), head];
    const [r] = range(hour, { min: 0, max: 23.75, step: 0.25, fmt: clockText, cls: 'tbsky-day', label: 'Hour' }, () => {}); r.addEventListener('input', () => { hour = +r.value; render(); }); rows.push(r);
    rows.push(line('Try', test), info, h('details', { class: 'tbsky-words' }, h('summary', {}, 'Words you can use'), h('dl', {}, ...[
      ['day 4, days 3-5, days 10+', 'the day count'], ['final day, 2 days left', 'a countdown'], ['every 7 days', 'day 7, 14, 21…'], ['night, 18-22, 8:30-12:00', 'time of day'], ['rain, snow, clear', 'weather'],
      ['saturday, weekend, first fri', 'weekdays, with dates on'], ['winter, 12-25, 12-20..01-06', 'seasons and dates'], ['real:12-25', 'the player’s own date']].flatMap(([a, b]) => [h('dt', {}, a), h('dd', {}, b)])),
    note('Put words together: ', h('code', {}, 'day 4 night'), '. Use ', h('code', {}, '|'), ' for “or” and ', h('code', {}, '!'), ' for “not”. They work in rules, shop hours, shop stock (', h('code', {}, 'key:9@day 4'), '), quests, music and wild creatures.')));
    week();
    if (lvl.parts.some((p) => p.type === 'bt_zone') && !getKit('battle')) ensureKits(['battle']).then(render).catch(() => {});
    return fold(id, 'Try a week', 'See what happens when', rows);
  }

  const lookC = SKY_LOOK[st.sky] || SKY_LOOK.day, dark = ['night', 'space', 'nebula', 'neon'].includes(st.sky), open = !!folds.all;
  const body = h('div', { class: 'tbsky-all', hidden: !open }, kids);
  const btn = h('button', { type: 'button', class: 'tbsky-head' + (open ? ' open' : '') + (dark ? ' dark' : ''), style: { '--a': lookC[0], '--b': lookC[1] }, 'aria-expanded': String(open), onclick: () => {
    const v = (folds.all = body.hidden); body.hidden = !v; btn.classList.toggle('open', v); btn.setAttribute('aria-expanded', String(v)); ed.savePrefs?.();
  } }, h('span', { class: 'orb' }), h('span', { class: 'hills', html: '<svg viewBox="0 0 280 26" preserveAspectRatio="none"><path class="far" d="M0 26V17c30-9 60-9 92-1s60 3 92-6 66-6 96 4v12z"/><path d="M0 26v-5c40-8 78-5 118 0s104 4 162-5v10z"/></svg>' }),
  h('span', { class: 'txt' }, h('b', {}, 'Sky settings'), h('small', {}, skySummary(lvl))), h('span', { class: 'car', html: icon('caret', 18) }));
  return h('section', { class: 'tb-sec tbsky' }, btn, body);
}
