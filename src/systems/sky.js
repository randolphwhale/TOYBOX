// The Sky system: what moves time, how days are counted, and changing weather. createSky(ctx, deps) -> ctx.sky
// It exists in every level and needs no kit. With settings.time the LEVEL owns time: the home kit, sun dials, beds and rules all go
// through it. Without settings.time it only watches (Build 42 levels keep settings.clock / settings.calendar / the home plot).
// Data and wording: docs/successor/SKY.md. Schedule words such as "day 4" or "2 days left": systems/calendar.js.
import { hashSeed, createRng } from '../core/rng.js';
import { calendarInfo, matchesSchedule } from './calendar.js';
import { small } from '../ui/handheld/small.js';
import { isHomePiece } from './furniture.js';

export const TIME_MODES = ['still', 'run', 'sleep', 'events', 'computer'];
export const PLAN_KINDS = ['clear', 'rain', 'snow', 'wind', 'fog', 'storm'];
const num = (v, d, min = -Infinity, max = Infinity) => (v !== '' && v != null && Number.isFinite(+v) ? Math.max(min, Math.min(max, +v)) : d);
const mod24 = (h) => ((h % 24) + 24) % 24;

/** Fill in and clamp settings.time; null when the level does not own time. */
export function cleanTime(t) {
  if (!t || typeof t !== 'object') return null;
  const turn = num(t.turn, 6, 0, 23), count = ['up', 'down'].includes(t.count) ? t.count : 'off';
  return {
    mode: TIME_MODES.includes(t.mode) ? t.mode : 'still',
    start: t.start == null ? null : mod24(num(t.start, 8)), minutes: num(t.minutes, 10, 0.1, 1440),
    count, first: Math.round(num(t.first, 1, 0, 9999)),
    total: count === 'off' ? 0 : Math.round(num(t.total, count === 'down' ? 3 : 0, count === 'down' ? 1 : 0, 9999)),
    turn, wake: Math.max(turn, num(t.wake, 7, 0, 23.75)), swap: t.sleepTo === 'swap', keep: t.keep === 'game' ? 'game' : 'level',
    id: String(t.id || 'world').trim().slice(0, 64) || 'world',
    dates: t.dates && typeof t.dates === 'object' ? t.dates : null, end: t.end && typeof t.end === 'object' ? t.end : {},
    show: Array.isArray(t.show) ? t.show.filter((x) => ['day', 'time', 'weather'].includes(x)) : [],
  };
}
/** settings.time turned into the clock / calendar settings the clock already understands. */
export function timeSource(settings = {}) {
  const t = cleanTime(settings.time);
  if (!t) return { clock: settings.clock, calendar: settings.calendar };
  const dates = { date: '2026-03-01', ...t.dates, reset: t.turn, start: t.start ?? 8, minutes: t.minutes, persist: false };
  if (t.mode === 'computer') return { calendar: { ...dates, source: 'computer', season: 'auto' } };
  if (t.dates) return { calendar: { ...dates, source: t.mode === 'run' ? 'simulated' : 'story' } };
  if (t.mode === 'still' && t.start == null) return {}; // no clock at all: the sky keeps the chosen look
  return { clock: t.mode === 'run' ? { start: t.start ?? 8, dayLength: t.minutes * 60 } : { start: t.start ?? 8, speed: 0 } };
}
const CLIMATE = { mild: { clear: 52, rain: 24, fog: 8, wind: 8, storm: 8 }, dry: { clear: 85, wind: 10, storm: 5 }, snowy: { snow: 50, clear: 20, fog: 15, storm: 15 } };
/** What moves time in this level now, written as Sky settings: {time, weather?, from}. An older level keeps its own
 *  settings until the maker changes something here; from then on these values, which behave the same, replace them. */
export function adoptTime(level) {
  const S = level?.settings || {}, parts = level?.parts || [];
  if (S.time) return { time: S.time, from: 'sky' };
  const base = { v: 1, count: 'off', turn: 6, wake: 7, keep: 'level', show: [] }, C = S.calendar, K = S.clock;
  if (['computer', 'simulated', 'story'].includes(C?.source)) {
    const { date, season, springMonth } = C;
    return { from: 'calendar', time: { ...base, mode: { computer: 'computer', simulated: 'run', story: 'sleep' }[C.source], start: num(C.start, 8), minutes: num(C.minutes, 20), turn: num(C.reset, 6), wake: Math.max(7, num(C.reset, 6)), keep: 'game', id: C.id || 'world',
      dates: { date: date || '2026-03-01', ...(season && season !== 'auto' ? { season } : {}), ...(springMonth ? { springMonth } : {}) } } };
  }
  const plot = parts.find((p) => p.type === 'home_plot'), town = !plot && parts.find((p) => isHomePiece(p.type) && p.props?.town);
  if (plot || town) {
    const o = (plot || town).props || {}, min = num(o.dayMinutes, plot ? 24 : 20, 0, 240);
    const daily = plot ? (o.weather ?? 'daily') === 'daily' : true;
    return { from: 'home', time: { ...base, mode: min > 0 ? 'run' : 'sleep', start: num(o.startHour, 8), minutes: min || 10, count: 'up', first: 1, keep: 'game', id: 'home', show: ['day', 'time', 'weather'] },
      ...(daily ? { weather: { kind: S.weather?.kind || 'clear', intensity: 0.8, plan: { every: 'day', chances: { ...CLIMATE[o.climate] || CLIMATE.mild } } } } : {}) };
  }
  if (K && typeof K === 'object') {
    const speed = num(K.speed, 1, 0, 40), minutes = num(K.dayLength, 0) > 0 ? K.dayLength / 60 : speed ? 4 / speed : 0;
    return { from: 'clock', time: { ...base, mode: minutes ? 'run' : 'still', start: num(K.start, minutes ? 8 : 12), minutes: Math.round((minutes || 10) * 100) / 100 } };
  }
  return { from: 'none', time: { ...base, mode: 'still' } };
}
/** settings.weather.plan, filled in; null = the weather stays as it is. */
export function cleanPlan(w) {
  const p = w && typeof w === 'object' ? w.plan : null;
  if (!p || typeof p !== 'object') return null;
  const chances = PLAN_KINDS.map((k) => [k, num(p.chances?.[k], 0, 0, 100)]).filter(([, n]) => n > 0);
  return { every: p.every === 'minutes' ? 'minutes' : 'day', minutes: num(p.minutes, 5, 0.1, 1440), chances,
    days: (Array.isArray(p.days) ? p.days : []).filter((r) => r && r.when && PLAN_KINDS.includes(r.kind)).slice(0, 60) };
}
/** Dice for one stretch of weather. The same level always gets the same weather, so races and replays stay fair. */
export function rollKind(plan, seed, slot) {
  const sum = plan.chances.reduce((s, [, n]) => s + n, 0);
  if (!sum) return null;
  let r = createRng(hashSeed(seed + '|sky|' + slot))() * sum;
  for (const [k, n] of plan.chances) { r -= n; if (r < 0) return k; }
  return plan.chances.at(-1)[0];
}
export const dayLabel = (cfg, day, left) => (cfg.count === 'down' ? (left <= 1 ? 'Final day' : left + ' days left') : 'Day ' + day);
const WORD = { clear: 'Clear', rain: 'Rain', snow: 'Snow', wind: 'Windy', fog: 'Fog', storm: 'Storm' };

export function createSky(ctx, deps = {}) {
  const settings = ctx.settings || {}, cfg = cleanTime(settings.time), plan = cleanPlan(settings.weather);
  const clock = ctx.clock, cal = clock?.calendar || null, real = cal?.source === 'computer';
  const seed = String(settings.seed ?? ctx.level?.name ?? 'level');
  const vars = cfg?.keep === 'game' && ctx.save?.active ? ctx.save.data?.vars : null, key = '@days/' + (cfg?.id || '');
  let gone = 0, extra = 0, base = cal ? cal.serviceDay : 0; // days gone by, days added by rules, first computer day
  let lastH = clock?.hours ?? 12, jumps = clock?._jumps || 0, ended = null, endT = 0;
  let next = null, planned = null, planT = 0, booked = {}; // weather
  let pill = null, drawn = null, pillT = 0, opened = false;
  const home = () => { const H = ctx.kits?.home; return H?.started ? H : null; };

  const sky = {
    owns: !!cfg, ownsWeather: !!cfg || !!plan, cfg,
    get counting() { return !!cfg && cfg.count !== 'off'; },
    get day() { return cfg ? cfg.first + gone : ctx.kits?.home?.day ?? 1; },
    get left() { return cfg && cfg.total ? Math.max(0, cfg.total + extra - gone) : null; },
    get label() { return cfg ? dayLabel(cfg, this.day, this.left) : 'Day ' + this.day; },
    get running() { return !!clock?.active && clock.speed > 0; },
    get ending() { return ended; },
    /** Move time forward by game hours, starting new days on the way. false = this level's time cannot be moved. */
    advance(hours) {
      hours = +hours;
      if (!Number.isFinite(hours) || real || !clock?.active || ended) return false;
      if (hours <= 0) return false;
      const from = clock.hours, turn = cfg?.turn ?? 6;
      const days = Math.floor((from + hours - turn) / 24) - Math.floor((from - turn) / 24);
      if (cal) cal.advance(hours); else clock.set(from + hours);
      sync();
      if (cfg) for (let i = 0; i < Math.min(days, 400) && !ended; i++) begin(1);
      return true;
    },
    /** Forward to the next dawn / day / dusk / night, or to an hour. */
    skipTo(to) {
      const h = { dawn: 6, day: 12, dusk: 18, night: 22 }[to] ?? (Number.isFinite(+to) ? mod24(+to) : null);
      if (h == null || !clock?.active) return false;
      const d = mod24(h - clock.hours); return d < 1e-6 ? true : this.advance(d);
    },
    /** Same day, another hour. */
    setHour(h) { if (real || !clock || !clock.active && !cfg || !Number.isFinite(+h)) return false; clock.set(+h); sync(); return true; },
    nextDay(n = 1) { const w = cfg?.wake ?? 7, h = clock?.hours ?? 0; return this.advance((h < (cfg?.turn ?? 6) ? w - h : w + 24 - h) + 24 * (Math.max(1, Math.round(num(n, 1))) - 1)); },
    /** Sleep by the level's rules. true = time moved on. The caller fires `slept`; a new day fires `newDay` here. */
    sleep({ hours } = {}) {
      if (!clock?.active || real || ended || cfg && ['still', 'events'].includes(cfg.mode)) return false;
      if (+hours > 0) return this.advance(+hours);
      if (cfg?.swap && clock.hours >= cfg.wake && clock.hours < 18) return this.advance(20 - clock.hours);
      return this.nextDay();
    },
    setDay(n) { if (!cfg || !Number.isFinite(+n)) return false; const to = Math.max(0, Math.round(+n) - cfg.first), by = to - gone; if (real) base = cal.serviceDay - to; if (by > 0) begin(by); else { gone = to; planT = 0; save(); refresh(); } return true; },
    addDays(n) { if (!cfg?.total || !Number.isFinite(+n) || ended) return false; extra += Math.round(+n); save(); refresh(); if (this.left <= 0) finish(); return true; },
    run(on) { if (!cfg || real) return false; if (!clock.active) clock.configure({ start: cfg.start ?? 8, speed: 0 }); clock.speed = on ? 24 / (cfg.minutes * 60) : 0; sync(); return true; },
    /** Tomorrow's weather (or the next stretch's), and a way to choose it. */
    forecast() { return next || (plan ? kindAt(1) : ctx.weather?.levelKind || 'clear'); },
    setNext(kind) { if (PLAN_KINDS.includes(kind)) { next = kind; return true; } return false; },
    matches: (expr) => matchesSchedule(expr, clock, ctx.weather?.kind, ctx.save),
    snapshot() {
      return { hour: clock?.active ? clock.hours : null, running: this.running, day: this.day, left: this.left, gone, extra, next, planned, booked: { ...booked },
        weather: { kind: ctx.weather?.kind ?? 'clear', intensity: ctx.weather?.intensity ?? 1 }, date: cal?.date ?? null };
    },
    restore(s) {
      if (!s || typeof s !== 'object') return false;
      if (cfg) { gone = num(s.gone, gone, 0); extra = num(s.extra, extra); ended = null; }
      if (s.date && !real) cal?.setDate(s.date);
      if (s.hour != null && !real && clock?.active) clock.set(s.hour);
      if (cfg && !real && clock?.active) clock.speed = s.running ? clock.speed || 24 / (cfg.minutes * 60) : 0;
      next = s.next ?? null; planned = s.planned ?? null; booked = { ...(s.booked || {}) };
      if (s.weather?.kind) ctx.weather?.set?.(s.weather.kind, { intensity: s.weather.intensity });
      sync(); save(); refresh(); return true;
    },
    update(h) {
      if (clock && (clock._jumps || 0) !== jumps) sync(); // the hour was set by hand: same day
      if (ended) return finishing(h);
      if (!opened) { opened = true; if (cfg && cfg.count !== 'off') ctx.rules?.fire?.('newDay', { day: sky.day, from: sky.day - 1, start: true }); }
      if (cfg && clock?.active) {
        if (real) { const n = Math.max(0, cal.serviceDay - base); if (n > gone) begin(n - gone); }
        else if (clock.speed > 0) {
          const now = clock.hours, d = mod24(now - lastH);
          if (d > 0 && d < 12 && mod24(cfg.turn - lastH) <= d && lastH !== cfg.turn) begin(1);
          lastH = now;
        }
        save();
      }
      if (plan) { planT -= h; if (planT <= 0) { planT = 0.5; weather(); } }
    },
    frameUpdate(dt) { pillT -= dt; if (pillT <= 0) { pillT = 0.25; drawPill(); } },
    dispose() { drawn?.stop(); pill = drawn = null; },
  };
  function sync() { lastH = clock?.hours ?? lastH; jumps = clock?._jumps || 0; }
  function save(clear) {
    if (!vars) return;
    if (clear) { for (const k of ['', '/hour', '/extra', '/base', '/date']) delete vars[key + k]; return; }
    vars[key] = gone; vars[key + '/extra'] = extra;
    if (real) vars[key + '/base'] = base; else if (clock?.active) { vars[key + '/hour'] = clock.hours; if (cal) vars[key + '/date'] = cal.day; }
  }
  function begin(n) {
    const from = sky.day; gone += n; planT = 0; save();
    const p = { day: sky.day, from, left: sky.left };
    ctx.events?.emit?.('newDay', p);
    try { home()?.newDay('sky'); } catch (e) { console.error('[sky] home', e); }
    ctx.rules?.fire?.('newDay', p);
    refresh();
    if (cfg.total && sky.left <= 0) finish();
    else if (sky.counting && cfg.show.includes('day')) try { deps.hud?.dayBanner?.(sky.label); } catch (e) { /* no HUD */ }
  }
  // ---- the last day is over: rules first, then the cutscene, then win or lose
  function finish() {
    if (ended || ctx.worldRef?.finished) return;
    ended = 'wait'; endT = 0.6; if (clock) clock.speed = 0;
    save(true);
    ctx.events?.emit?.('daysOut', { day: sky.day }); ctx.rules?.fire?.('daysOut', { day: sky.day });
  }
  function finishing(h) {
    if (ended === 'wait' && (endT -= h) <= 0) {
      ended = 'scene';
      const name = cfg.end.cutscene; let on = false;
      try { on = !!name && ctx.cutscenes?.play?.(name, { onEnd: () => { if (ended === 'scene') ended = 'result'; } }) !== false; } catch (e) { console.error('[sky] cutscene', e); }
      if (!on) ended = 'result';
    } else if (ended === 'result') {
      const text = String(cfg.end.text || ''), how = ['win', 'none'].includes(cfg.end.result) ? cfg.end.result : 'lose';
      ended = 'over';
      if (how === 'win') { if (text) ctx.game?.toast?.(text); ctx.game?.win?.({ force: true }); }
      else if (how === 'lose') { try { deps.hud?.showLose?.({ title: 'Out of time!', sub: text || 'The last day is over.' }); } catch (e) { /* no HUD */ } ctx.player?.kill?.('days'); ended = 'lost'; endT = 1; }
    } else if (ended === 'lost' && (endT -= h) <= 0) {
      ended = 'over';
      // after this frame: a restart rebuilds every system, this one included
      queueMicrotask(() => { if (ctx.worldRef?._disposed) return; const go = deps.hud?.handlers?.onRestart; if (go) go(); else ctx.worldRef?.restart?.(); });
    }
  }
  // ---- weather plan
  function ahead(n) { // the schedule view n stretches from now
    const by = plan.every === 'day' ? n : 0; if (!by) return clock;
    return { active: true, hours: 12, phase: 'day', days: { day: sky.day + by, left: sky.left == null ? null : sky.left - by, count: sky.counting },
      calendar: cal ? calendarInfo(cal.serviceDay + by, timeSource(settings).calendar) : null, realNow: clock?.realNow };
  }
  const slot = () => (plan.every === 'day' ? (cfg ? gone : cal ? cal.serviceDay : 0) : Math.floor((ctx.time || 0) / (plan.minutes * 60)));
  function kindAt(n) {
    const view = ahead(n), row = plan.days.find((r) => matchesSchedule(r.when, view, 'clear', ctx.save));
    return row?.kind || booked[slot() + n] || rollKind(plan, seed, slot() + n) || ctx.weather?.levelKind || 'clear';
  }
  function weather(instant) {
    const s = slot();
    if (next && booked._at != null && booked._at !== s) { booked[s] = next; next = null; }
    booked._at = s;
    const kind = kindAt(0), W = ctx.weather;
    if (kind === planned || !W) return;
    planned = kind;
    const o = { intensity: num(settings.weather?.intensity, kind === 'storm' ? 1 : 0.8), instant };
    if (W._stack?.length) { W._stack[0].kind = kind; W._stack[0].i = o.intensity; } else W.set(kind, o); // under a weather zone: waits until Lad leaves
  }
  // ---- on-screen display (only what the maker ticked)
  function refresh() { pillT = 0; }
  function drawPill() {
    if (!cfg || typeof document === 'undefined' || !deps.hud) return;
    // the "Time of day" row (Systems & displays) can ask for it from the start, and days that run out are always shown; the row hides .hud-daytime itself
    const D = ctx.displays, show = D?.early?.('time') && !cfg.show.length ? ['day', 'time'] : D?.needed?.('time') && !cfg.show.includes('day') ? ['day', ...cfg.show] : cfg.show;
    if (!show.length && !pill) return;
    const out = [];
    if (show.includes('day') && sky.counting) out.push('<b>' + sky.label + '</b>');
    if (show.includes('time') && clock?.active) { const m = Math.floor(clock.hours * 6) * 10; out.push(Math.floor(m / 60) % 24 + ':' + String(m % 60).padStart(2, '0')); }
    if (cal && show.includes('day') && !sky.counting) out.unshift('<b>' + cal.weekday[0].toUpperCase() + cal.weekday.slice(1) + '</b>');
    if (show.includes('weather')) out.push(WORD[ctx.weather?.kind] || 'Clear');
    const html = out.map((s) => '<span>' + s + '</span>').join('');
    if (!pill) { const s = small('daytime', '.sm-daytime .hud-sky{position:absolute;top:8u;left:50%;transform:translateX(-50%);display:flex;gap:10u;padding:4u 11u 8u;white-space:nowrap;--hh:card #fffaf0 paper 8} .sm-daytime b{font-weight:800}', '<div class="hud-sky"></div>'); if (!s) return; drawn = s; pill = s.root; pill.classList.add('hud-daytime'); }
    if (pill._html !== html) { pill._html = html; drawn.$('.hud-sky').innerHTML = html; }
    pill.style.display = html ? '' : 'none';
  }
  // ---- start: carry on where the game left off
  if (clock) clock.days = { get day() { return sky.day; }, get left() { return sky.left; }, get count() { return sky.counting || !cfg && !!ctx.kits?.home; } };
  if (vars && Number.isFinite(vars[key])) {
    gone = Math.max(0, vars[key]); extra = num(vars[key + '/extra'], 0);
    if (real) base = num(vars[key + '/base'], base);
    else if (clock?.active) { if (cal && Number.isFinite(vars[key + '/date'])) cal.setDay(vars[key + '/date']); if (Number.isFinite(vars[key + '/hour'])) clock.set(vars[key + '/hour']); }
  }
  sync(); if (plan) weather(true);
  return sky;
}
