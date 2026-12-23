// Sky settings: what moves time, counting days, countdown endings, real dates, changing weather, and old levels left alone.
import assert from 'node:assert/strict';
import { makeWorld } from '../lib.mjs';
import { matchesSchedule, civilDay, scheduleIssues } from '../../../src/systems/calendar.js';
import { createClock } from '../../../src/systems/clock.js';
import { resolveStock } from '../../../src/systems/shop.js';
import { createSky, adoptTime } from '../../../src/systems/sky.js';
import { createSaveApi } from '../../../src/game/GameSave.js';

const floor = { id: 'f', type: 'block', pos: [0, -1, 0], rot: 0, scale: [4, 1, 4], props: {} };
const start = { id: 's', type: 'start', pos: [0, 0, 0], rot: 0, scale: [1, 1, 1], props: {} };
const level = (settings, rules = [], parts = []) => ({ version: 1, name: 'Sky test', settings, parts: [floor, start, ...parts], ext: { v: 3, rules } });
const say = (id, when, extra = {}) => ({ id, when, then: [{ do: 'addVar', var: id, value: 1 }], ...extra });
const count = (w, id) => w.ctx.rules.vars.get(id) || 0;
const run = (w, s) => { for (let i = 0; i < s * 60; i++) w.update(1 / 60); };
let n = 0; const failed = [];
const test = async (name, fn) => { n++; try { await fn(); console.log('PASS ' + name); } catch (e) { failed.push(name); console.log('FAIL ' + name + '\n  ' + (e.stack || e)); } };
const fake = (settings, o = {}) => { const ctx = { settings, level: { name: 'x' }, time: 0, ...o, weather: { kind: 'clear', levelKind: 'clear', set(k) { this.kind = k; } } }; ctx.clock = createClock(ctx, o); ctx.sky = createSky(ctx, o); return ctx; };
const tick = (c, s) => { for (let i = 0; i < s * 60; i++) { c.time += 1 / 60; c.clock.update(1 / 60); c.sky.update(1 / 60); } };

await test('old levels: no Sky settings means the clock and calendar behave as before', async () => {
  const a = await makeWorld(level({ clock: { start: 22, speed: 1 } }));
  assert.equal(a.ctx.sky.owns, false); assert.equal(a.ctx.sky.ownsWeather, false); assert.equal(a.ctx.sky.left, null);
  run(a, 1); assert.ok(a.ctx.clock.hours > 22 && a.ctx.clock.hours < 22.3); a.dispose();
  const b = await makeWorld(level({}));
  assert.equal(b.ctx.clock.active, false); assert.equal(b.ctx.sky.sleep(), false); b.dispose();
});
await test('time passes, days count up, and rules follow single days', async () => {
  const w = await makeWorld(level({ time: { v: 1, mode: 'run', start: 5, minutes: 0.1, count: 'up' } }, [
    say('any', { on: 'newDay' }), say('three', { on: 'newDay', n: '3' }), say('first', { on: 'newDay', n: '1' }),
    say('during', { on: 'every', every: 0.5 }, { if: [{ day: '2' }], once: false }), say('cal', { on: 'calendar', value: 'only day 2' }),
  ]));
  run(w, 13); // 6 s a day
  assert.equal(w.ctx.sky.day, 4); assert.equal(count(w, 'any'), 3); assert.equal(count(w, 'three'), 1); assert.equal(count(w, 'first'), 1); assert.equal(count(w, 'cal'), 1);
  assert.ok(count(w, 'during') >= 10 && count(w, 'during') <= 14, 'ran only on day 2: ' + count(w, 'during')); w.dispose();
});
await test('day and night without counting: nights come, no day number', async () => {
  const c = fake({ time: { v: 1, mode: 'run', start: 8, minutes: 0.1, count: 'off' } }); let nights = 0, was = false;
  for (let i = 0; i < 18; i++) { tick(c, 1); if (c.clock.isNight && !was) nights++; was = c.clock.isNight; }
  assert.ok(nights >= 2); assert.equal(c.sky.counting, false); assert.equal(matchesSchedule('day 2', c.clock), false); assert.equal(c.sky.left, null);
});
await test('only sleeping moves time', () => {
  const c = fake({ time: { v: 1, mode: 'sleep', start: 8, count: 'up' } });
  tick(c, 5); assert.equal(c.clock.hours, 8);
  assert.equal(c.sky.sleep(), true); assert.equal(c.clock.hours, 7); assert.equal(c.sky.day, 2);
  assert.equal(c.sky.sleep({ hours: 3 }), true); assert.equal(c.clock.hours, 10); assert.equal(c.sky.day, 2);
  const s = fake({ time: { v: 1, mode: 'sleep', start: 8, count: 'up', sleepTo: 'swap' } });
  s.sky.sleep(); assert.equal(s.clock.phase, 'night'); assert.equal(s.sky.day, 1); s.sky.sleep(); assert.equal(s.clock.hours, 7); assert.equal(s.sky.day, 2);
});
await test('only events move time, and a bed does not', async () => {
  const w = await makeWorld(level({ time: { v: 1, mode: 'events', start: 9, count: 'up' } }, [
    { id: 'a', when: { on: 'timer', value: 0.3 }, then: [{ do: 'timeSkip', value: 'night' }] }, { id: 'b', when: { on: 'timer', value: 0.8 }, then: [{ do: 'timeSkip', value: 'dawn' }] },
    { id: 'c', when: { on: 'timer', value: 1.2 }, then: [{ do: 'daySet', value: 9 }, { do: 'calendarHour', value: 15 }] }]));
  assert.equal(w.ctx.sky.sleep(), false);
  run(w, 0.5); assert.equal(w.ctx.clock.isNight, true); assert.equal(w.ctx.sky.day, 1);
  run(w, 0.5); assert.equal(w.ctx.clock.hours, 6); assert.equal(w.ctx.sky.day, 2);
  run(w, 0.5); assert.equal(w.ctx.clock.hours, 15); assert.equal(w.ctx.sky.day, 9); w.dispose();
});
await test('computer clock: follows the date, counts real days, cannot be slept or ruled away', () => {
  let now = { day: civilDay('2026-12-24'), hours: 20 }; const save = createSaveApi({ gameId: 'sky', data: {} });
  const set = { time: { v: 1, mode: 'computer', count: 'up', keep: 'game' } };
  const c = fake(set, { save, calendarNow: () => now }); tick(c, 1.2);
  assert.equal(c.clock.calendar.date, '2026-12-24'); assert.equal(c.sky.sleep(), false); assert.equal(c.sky.advance(5), false); assert.equal(c.sky.day, 1);
  now = { day: civilDay('2026-12-26'), hours: 9 }; tick(c, 1.2); assert.equal(c.sky.day, 3);
  now = { day: civilDay('2026-12-29'), hours: 9 }; const d = fake(set, { save, calendarNow: () => now }); tick(d, 1.2); assert.equal(d.sky.day, 6);
});
await test('real dates work beside a game clock', () => {
  const c = fake({ time: { v: 1, mode: 'run', start: 8, minutes: 5, count: 'up' } }, { calendarNow: () => ({ day: civilDay('2026-12-25'), hours: 21 }) });
  for (const yes of ['real:12-25', 'real:friday', 'real:winter day 1', 'real:night', 'real:12-20..12-31']) assert.ok(matchesSchedule(yes, c.clock), yes);
  for (const no of ['real:12-24', 'real:friday day 2', 'friday', '12-25']) assert.ok(!matchesSchedule(no, c.clock), no);
});
await test('schedule words', () => {
  const at = (day, left, expr) => matchesSchedule(expr, { hours: 12, phase: 'day', days: { count: true, day, left } });
  for (const [d, l, e] of [[4, 2, 'day 4'], [4, 2, 'only day 4'], [4, 2, 'days 3-5'], [4, 2, 'days 4+'], [4, 2, '2 days left'], [4, 1, 'final day'], [4, 3, 'final 3 days'], [14, null, 'every 7 days'], [4, 2, 'day 4 8-16'], [4, 2, 'day 8-16'], [4, 2, '!day 5'], [4, 2, 'night | Day 4']]) assert.ok(at(d, l, e), e);
  for (const [d, l, e] of [[5, 1, 'day 4'], [6, 1, 'days 3-5'], [4, 2, 'final day'], [4, null, '2 days left'], [13, 1, 'every 7 days'], [8, 1, 'night day 8'], [8, 2, 'day 13-16'], [14, 2, 'day 1']]) assert.ok(!at(d, l, e), e);
  assert.ok(!matchesSchedule('day 4', { hours: 12, phase: 'day' }));
  assert.equal(scheduleIssues('day 4', { settings: {} }).length, 1);
  assert.equal(scheduleIssues('day 4', { settings: { time: { count: 'up' } } }).length, 0);
  assert.equal(scheduleIssues('day 9', { settings: { time: { count: 'down', total: 3 } } }).length, 1);
});
const down = (end, more = {}) => ({ time: { v: 1, mode: 'sleep', start: 8, count: 'down', total: 2, end, ...more } });
await test('countdown: surviving to the end wins', async () => {
  const w = await makeWorld(level(down({ result: 'win' }), [say('out', { on: 'daysOut' })]));
  run(w, 0.2); assert.equal(w.ctx.sky.label, '2 days left'); w.ctx.sky.sleep(); assert.equal(w.ctx.sky.label, 'Final day'); assert.equal(w.finished, false);
  w.ctx.sky.sleep(); run(w, 1.5); assert.equal(count(w, 'out'), 1); assert.equal(w.finished, true); w.dispose();
});
await test('countdown: running out loses, then starts again from the first day', async () => {
  const w = await makeWorld(level(down({ result: 'lose' })));
  run(w, 0.2); w.ctx.sky.sleep(); w.ctx.sky.sleep(); run(w, 0.8); assert.equal(w.ctx.player.dead, true); assert.equal(w.finished, false);
  run(w, 1.1); await Promise.resolve(); assert.equal(w.ctx.sky.left, 2); assert.equal(w.ctx.player.dead, false); run(w, 1); assert.equal(w.ctx.sky.ending, null); w.dispose();
});
await test('countdown: the cutscene plays before the ending, and a missing one is skipped', async () => {
  const cut = level(down({ result: 'win', cutscene: 'End' })); cut.ext.cutscenes = { End: { shots: [{ dur: 1.5, from: [0, 4, 8], look: [0, 0, 0] }] } };
  const w = await makeWorld(cut); let played = 0; w.ctx.events.on('cutscene', (e) => { if (e.start) played++; });
  run(w, 0.2); w.ctx.sky.sleep(); w.ctx.sky.sleep(); run(w, 1.2); assert.equal(played, 1); assert.equal(w.finished, false); run(w, 4); assert.equal(w.finished, true); w.dispose();
  const m = await makeWorld(level(down({ result: 'win', cutscene: 'Nope' }))); run(m, 0.2); m.ctx.sky.sleep(); m.ctx.sky.sleep(); run(m, 1.5); assert.equal(m.finished, true); m.dispose();
});
await test('countdown: rules can add days', async () => {
  const w = await makeWorld(level(down({ result: 'lose' }), [{ id: 'more', when: { on: 'timer', value: 0.2 }, then: [{ do: 'daysAdd', value: 3 }] }]));
  run(w, 0.5); assert.equal(w.ctx.sky.left, 5); w.dispose();
});
await test('the count can be shared by a whole game, and a finished countdown starts over', () => {
  const save = createSaveApi({ gameId: 'sky2', data: {} }), set = down({ result: 'none' }, { keep: 'game', total: 3, dates: { date: '2026-06-01' } });
  const a = fake(set, { save }); a.sky.sleep(); a.sky.sleep({ hours: 2 }); tick(a, 0.1);
  const b = fake(set, { save }); assert.equal(b.sky.left, 2); assert.equal(b.clock.hours, 9); assert.equal(b.clock.calendar.date, '2026-06-02');
  const other = fake(down({}, { total: 3 }), { save }); assert.equal(other.sky.left, 3, 'a level that keeps its own count is separate');
  b.sky.sleep(); b.sky.sleep(); assert.equal(b.sky.ending, 'wait'); tick(b, 1); assert.equal(fake(set, { save }).sky.left, 3);
});
await test('weather without days, and weather that changes', () => {
  const still = fake({ weather: { kind: 'rain', plan: { every: 'minutes', minutes: 0.1, chances: { clear: 1, snow: 1, fog: 1 } } } }); const seen = new Set();
  for (let i = 0; i < 30; i++) { tick(still, 6); seen.add(still.weather.kind); } assert.deepEqual([...seen].sort(), ['clear', 'fog', 'snow']); assert.equal(still.clock.active, false);
  const c = fake({ time: { v: 1, mode: 'sleep', start: 8, count: 'up' }, weather: { kind: 'clear', plan: { every: 'day', chances: { clear: 1 }, days: [{ when: 'day 3', kind: 'storm' }] } } });
  c.sky.sleep(); tick(c, 1); assert.equal(c.weather.kind, 'clear'); assert.equal(c.sky.forecast(), 'storm'); c.sky.sleep(); tick(c, 1); assert.equal(c.weather.kind, 'storm');
  c.sky.setNext('snow'); assert.equal(c.sky.forecast(), 'snow'); c.sky.sleep(); tick(c, 1); assert.equal(c.weather.kind, 'snow'); c.sky.sleep(); tick(c, 1); assert.equal(c.weather.kind, 'clear');
});
await test('snapshot and restore', () => {
  const c = fake({ time: { v: 1, mode: 'sleep', start: 8, count: 'down', total: 5, dates: { date: '2026-06-01' } } });
  c.sky.sleep(); const s = JSON.parse(JSON.stringify(c.sky.snapshot())); c.sky.sleep(); c.sky.sleep(); c.sky.addDays(2); c.sky.restore(s);
  assert.equal(c.sky.left, 4); assert.equal(c.clock.hours, 7); assert.equal(c.clock.calendar.date, '2026-06-02');
});
await test('home: the level owns time when it says so, and a new day is announced once', async () => {
  const plot = { id: 'p', type: 'home_plot', pos: [0, 0, 0], rot: 0, scale: [1, 1, 1], props: { startHour: 8, dayMinutes: 24 } };
  const w = await makeWorld(level({ time: { v: 1, mode: 'sleep', start: 22, count: 'up' }, weather: { kind: 'snow', intensity: 0.6 } }, [say('any', { on: 'newDay' })], [plot]));
  run(w, 0.5); const H = w.ctx.kits.home; assert.ok(H?.started, 'home runs');
  assert.equal(w.ctx.clock.hours, 22); assert.equal(w.ctx.weather.kind, 'snow'); assert.equal(H.todayWeather(), 'snow');
  const before = H.day; H.sleep(); await new Promise((r) => setTimeout(r, 700)); run(w, 0.2);
  assert.equal(w.ctx.sky.day, 2); assert.equal(H.day, before + 1); assert.equal(count(w, 'any'), 1); assert.equal(w.ctx.weather.kind, 'snow'); w.dispose();
  const old = await makeWorld(level({ clock: { start: 22, speed: 0 }, weather: { kind: 'snow' } }, [], [plot])); run(old, 0.5); assert.ok(old.ctx.clock.hours >= 8 && old.ctx.clock.hours < 9, 'as in Build 42'); old.dispose();
});
await test('a shop can sell something on one day only', async () => {
  const c = fake({ time: { v: 1, mode: 'sleep', start: 8, count: 'up' } });
  const ids = () => resolveStock(c, 'heart:4, key:9@day 2', 'meadow').map((x) => x.give);
  assert.equal(ids().length, 1); c.sky.sleep(); assert.equal(ids().length, 2); c.sky.sleep(); assert.equal(ids().length, 1);
});
await test('dying puts the day and the weather back to the checkpoint', async () => {
  const w = await makeWorld(level({ ...down({ result: 'lose' }, { mode: 'run', minutes: 0.2, total: 3 }), weather: { kind: 'clear', plan: { every: 'day', chances: { clear: 1 }, days: [{ when: '2 days left', kind: 'storm' }] } } }));
  run(w, 12.3); assert.equal(w.ctx.sky.left, 2); assert.equal(w.ctx.weather.kind, 'storm');
  w.ctx.player.kill('test'); run(w, 1.6); assert.equal(w.ctx.sky.left, 3); assert.equal(w.ctx.weather.kind, 'clear'); run(w, 12.5); assert.equal(w.ctx.sky.left, 2); w.dispose();
});
await test('older levels keep the same day when the editor takes them over', () => {
  const pair = (settings) => { const a = adoptTime({ settings, parts: [] }); return [fake(settings), fake({ time: a.time })]; };
  for (const s of [{ clock: { start: 21, speed: 2 } }, { clock: { start: 6, dayLength: 90 } }, { clock: { start: 14, speed: 0 } }, { calendar: { source: 'simulated', date: '2026-06-05', start: 9, minutes: 3 } }, { calendar: { source: 'story', date: '2026-12-01', season: 'summer' } }]) {
    const [a, b] = pair(s); tick(a, 7); tick(b, 7);
    assert.ok(Math.abs(a.clock.hours - b.clock.hours) < 0.02, JSON.stringify(s) + ' ' + a.clock.hours + ' ' + b.clock.hours); assert.equal(a.clock.calendar?.date, b.clock.calendar?.date); assert.equal(a.clock.calendar?.season, b.clock.calendar?.season);
  }
  assert.equal(adoptTime({ settings: {}, parts: [] }).time.mode, 'still');
  const home = adoptTime({ settings: {}, parts: [{ type: 'home_plot', props: { dayMinutes: 12, startHour: 9 } }] }); assert.equal(home.time.minutes, 12); assert.equal(home.weather.plan.every, 'day');
});
console.log(`${n - failed.length}/${n} passed`); process.exit(failed.length ? 1 : 0);
