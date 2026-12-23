// Use UTC arithmetic for civil dates so changing the UTC offset never changes
// the length of a simulated day. Only opt-in computer calendars read local time.
import { phaseOf } from './clock.js';
import { cleanTime, timeSource } from './sky.js';
export const SEASONS = ['spring', 'summer', 'autumn', 'winter'];
export const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const DAY = 86400000;
const clamp = (x, min, max, d) => Number.isFinite(+x) ? Math.max(min, Math.min(max, +x)) : d;
const pad = n => String(n).padStart(2, '0');
export const dateLabel = day => new Date(day * DAY).toISOString().slice(0, 10);
export function civilDay(date) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const day = Date.parse(date + 'T00:00:00Z') / DAY;
  return Number.isInteger(day) && dateLabel(day) === date ? day : null;
}
export function localTime(now = new Date()) { // determinism-ok: computer calendar only
  return { day: Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / DAY, hours: now.getHours() + now.getMinutes() / 60 + now.getSeconds() / 3600 };
}
export function calendarInfo(day, settings, override = settings.season) {
  const d = new Date(day * DAY), date = dateLabel(day);
  const march = clamp(settings.springMonth, 1, 12, 3) | 0;
  const auto = SEASONS[Math.floor((d.getUTCMonth() + 13 - march) % 12 / 3)];
  return { day, date, weekday: DAYS[d.getUTCDay()], season: SEASONS.includes(override) ? override : auto,
    ordinal: Math.ceil(d.getUTCDate() / 7), last: new Date((day + 7) * DAY).getUTCMonth() !== d.getUTCMonth() };
}
function between(v, a, b, inclusive = true) {
  const end = inclusive ? v <= b : v < b;
  return a <= b ? v >= a && end : v >= a || end;
}
function termMatches(t, clock, weather, flags) {
  if (t.startsWith('!')) return !termMatches(t.slice(1), clock, weather, flags);
  if (t === '*' || t === 'always') return true;
  if (t.startsWith('flag:')) return !!flags?.getFlag?.(t.slice(5));
  t = t.toLowerCase();
  if (t.startsWith('real:')) { // the computer's own date and time, whatever the level's clock says
    const now = (clock?.realNow || localTime)();
    return termMatches(t.slice(5), { calendar: calendarInfo(now.day, {}), hours: now.hours, phase: phaseOf(now.hours) }, weather, flags);
  }
  const count = /^(day|left|every)#(\d+)(?:-(\d+)|(\+))?$/.exec(t);
  if (count) {
    const days = clock?.days, a = +count[2], b = count[4] ? Infinity : count[3] ? +count[3] : a;
    if (!days?.count) return false;
    if (count[1] === 'every') return a > 0 && days.day % a === 0;
    const v = count[1] === 'left' ? days.left : days.day;
    return v != null && v >= a && v <= b;
  }
  const c = clock?.calendar, h = clock?.hours ?? 12;
  if (t === clock?.phase || t === weather) return true;
  // Two padded month/day components mean a civil date. Use HH:MM for
  // ambiguous clock ranges (e.g. 08:00-16:00) or unpadded hours (8-16).
  if (/^(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(t)) return !!c && t === c.date.slice(5);
  const range = /^(\d{1,2})(?::(\d\d))?-(\d{1,2})(?::(\d\d))?$/.exec(t);
  if (range) {
    const a = +range[1] + (+range[2] || 0) / 60, b = +range[3] + (+range[4] || 0) / 60;
    return a < 24 && b <= 24 && !(+range[2] > 59 || +range[4] > 59) && between(h, a, b, false);
  }
  if (!c) return false;
  if (t === c.season || t === c.weekday || t === c.weekday.slice(0, 3) || t === c.date || t === c.date.slice(5)) return true;
  if (t === 'weekend') return ['saturday','sunday'].includes(c.weekday);
  if (t === 'weekday') return !['saturday','sunday'].includes(c.weekday);
  if (t === 'first') return c.ordinal === 1;
  if (t === 'last') return c.last;
  const dates = /^((?:\d{4}-)?\d\d-\d\d)\.\.((?:\d{4}-)?\d\d-\d\d)$/.exec(t);
  if (dates && dates[1].length === dates[2].length) return between(c.date.slice(-dates[1].length), dates[1], dates[2]);
  return false;
}
// Day-count phrases become one term each. "day 8-16" stays what it always was: daytime, between 8 and 16 o'clock.
const PHRASES = [
  [/(?<![\w:])final (\d+) days\b/gi, 'left#1-$1'], [/(?<![\w:])final day\b/gi, 'left#1'],
  [/(?<![\w:-])(\d+) days? left\b/gi, 'left#$1'], [/(?<![\w:])every (\d+) days?\b/gi, 'every#$1'],
  [/(?<![\w:])days (\d+)\s*-\s*(\d+)\b/gi, 'day#$1-$2'], [/(?<![\w:])days? (\d+)\+/gi, 'day#$1+'],
  [/(?<![\w:])(?:only )?day (\d+)(?![-:\d])/gi, 'day#$1'],
];
const scheduleTerms = (s) => { for (const [re, to] of PHRASES) s = s.replace(re, to); return s.trim().split(/[\s,&]+/).filter(Boolean); };
// "winter friday 18-06 | 12-25" joins requirements with spaces and alternatives with |.
export function matchesSchedule(expr, clock, weather = 'clear', flags) {
  return String(expr || '').slice(0, 500).split('|').some(s => {
    const terms = scheduleTerms(s);
    return terms.length > 0 && terms.every(t => termMatches(t, clock, weather, flags));
  });
}
export function createCalendar(ctx, clock, settings, now = localTime) {
  const source = settings.source;
  const real = source === 'computer';
  const key = '@calendar/' + String(settings.id || 'world').trim().slice(0, 64) + '/' + source;
  const vars = ctx.save?.active && settings.persist !== false ? ctx.save.data?.vars : null;
  const epoch = civilDay(settings.date) ?? civilDay('2026-03-01');
  const initial = real ? now() : { day: epoch, hours: clamp(settings.start, 0, 23.999, 8) };
  const saved = real ? undefined : vars?.[key];
  let day = Number.isFinite(saved) ? Math.floor(saved / 24) : initial.day;
  if (day < -683003 || day > 2932896) day = epoch;
  clock.hours = Number.isFinite(saved) ? ((saved % 24) + 24) % 24 : initial.hours;
  clock.active = true;
  const reset = clamp(settings.reset, 0, 23, 6);
  let override = !real && SEASONS.includes(settings.season) ? settings.season : 'auto';
  if (!real && Number.isInteger(vars?.[key + '/season'])) override = SEASONS[vars[key + '/season']] || 'auto';
  let elapsed = 0, pending = 0;
  const api = {
    source, reset, matches: expr => matchesSchedule(expr, clock, ctx.weather?.kind, ctx.save),
    setDay(n) { if (real || !Number.isInteger(n)) return false; day = clamp(n, -683003, 2932896, day); sync(true); return true; },
    setDate(date) { const next = civilDay(date); if (real || next == null) return false; day = next; sync(true); return true; },
    setSeason(next) {
      if (real || !(next === 'auto' || SEASONS.includes(next))) return false;
      override = next; sync(true); return true;
    },
    setHour(h) { if (real || !Number.isFinite(+h)) return false; clock._jumps = (clock._jumps || 0) + 1; clock.hours = ((+h % 24) + 24) % 24; sync(); return true; },
    advance(hours) {
      if (real || !Number.isFinite(+hours)) return false;
      const total = clock.hours + +hours;
      day = clamp(day + Math.floor(total / 24), -683003, 2932896, day);
      clock.hours = ((total % 24) + 24) % 24;
      sync(); return true;
    },
    update(dt) {
      if (real) {
        elapsed += dt;
        if (elapsed >= 1) { elapsed %= 1; const t = now(); day = t.day; clock.hours = t.hours; sync(); }
      } else if (clock.speed) {
        elapsed += dt; pending += clock.speed * dt;
        if (elapsed >= 1 / 30) { elapsed = 0; const step = pending; pending = 0; api.advance(step); }
      }
    },
    snapshot() {
      if (real || !vars) return;
      vars[key] = day * 24 + clock.hours;
      vars[key + '/season'] = SEASONS.indexOf(override);
    }
  };
  function sync(force = false) {
    const prev = api.season, old = api.date;
    if (force || day !== api.day) Object.assign(api, calendarInfo(day, settings, override));
    api.serviceDay = day - (clock.hours < reset ? 1 : 0);
    api.snapshot();
    clock._apply();
    if (prev !== api.season) {
      if (prev) ctx.signals?.set?.('season:' + prev, false);
      ctx.signals?.set?.('season:' + api.season, true);
    }
    if (prev !== api.season || old !== api.date) ctx.events?.emit?.('calendar', api.date, api.season);
  }
  clock.calendar = api;
  clock.speed = source === 'simulated' ? 24 / (60 * clamp(settings.minutes, 0.25, 1440, 20)) : 0;
  sync(true);
  return api;
}

// Report obvious contradictions without trying to solve authored story logic.
export function scheduleIssues(expr, level) {
  if (!expr) return [];
  const out = [];
  const calendar = timeSource(level?.settings).calendar, days = cleanTime(level?.settings?.time);
  for (const clause of String(expr).split('|')) {
    const words = scheduleTerms(clause.toLowerCase());
    for (const group of [SEASONS, DAYS, ['dawn','day','dusk','night'], ['clear','rain','snow','storm','wind','fog']]) {
      if (group.filter(x=>words.includes(x)).length > 1) out.push('Conflicting conditions in “' + clause.trim() + '”. Use | for alternatives.');
    }
    for (const term of words) {
      if (/^!?(day|every)#/.test(term) && !days) out.push('Count the days in Sky settings to use “' + clause.trim() + '”.');
      else if (/^!?(day|left|every)#/.test(term) && days && days.count === 'off') out.push('Counting days is off in Sky settings.');
      else if (/^!?left#/.test(term) && !days?.total) out.push('Set how many days there are in Sky settings to use “' + clause.trim() + '”.');
      else if (days?.total && /^day#\d+$/.test(term) && +term.slice(4) > days.first + days.total - 1) out.push('The days run out before day ' + term.slice(4) + '.');
      if (/^\d{4}-\d\d-\d\d$/.test(term)) {
        if (civilDay(term) == null) out.push('Invalid date “' + term + '”.');
        else if (calendar?.source === 'computer') out.push('A single computer date can expire. Add a recurring alternative.');
        else if (calendar?.date && term < calendar.date) out.push('This date falls before the start of the calendar.');
      }
      if (!calendar && (SEASONS.includes(term) || DAYS.includes(term) || DAYS.some(d=>d.slice(0,3)===term) || /^(weekend|weekday|first|last|\d{4}-\d\d-\d\d)$/.test(term))) {
        out.push('Turn on dates in Sky settings to use “' + term + '”.');
      }
    }
  }
  return [...new Set(out)];
}
