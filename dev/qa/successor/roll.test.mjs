// Compare repeated rolls with a run, then check where sustained downhill rolls start (slopes of 15 degrees or more) and stop.
// Run: node dev/qa/successor/roll.test.mjs
import { mkWorld, P, registry, f2 } from '../../A/movement.lib.mjs';
await registry.ensureAll?.();
let bad = 0; const ok = (name, c, note) => { if (!c) bad++; console.log(`${c ? 'PASS' : 'FAIL'} ${name}  (${note})`); };
const RUN = () => ({ pressed: false, held: false, released: false });

// average speed on the flat over five seconds, once he is up to speed
function speed(script, o = {}, tune = null) {
  const s = mkWorld([P('block', [0, -1, 60], { scale: [10, 1, 80] })], [0, 0.05, -15], 0, o); s.inp.run = RUN(); if (tune) s.p.tuningMods.add(tune); s.settle(10);
  let z = 0; s.run(360, (f, p, i) => { i.move.z = 1; script(f, p, i); if (f === 60) z = p.pos.z; }); return (s.p.pos.z - z) / 5;
}
const walk = () => {}, run = (f, p, i) => { i.run.held = true; };
const roll = (f, p, i) => { i.crouch.held = true; if (i.action.held) i.release('action'); else if (p.state === 'roll' ? p.stateTime > 0.38 : p.grounded) i.press('action'); };
for (const [name, tune] of [['', null], [', slowed to 0.7', (t) => { t.runSpeed *= 0.7; }], [', sped up to 1.3', (t) => { t.runSpeed *= 1.3; }]]) {
  const a = speed(run, {}, tune), b = speed(roll, {}, tune); ok(`roll after roll beats a run, but not by much${name}`, b > a * 1.03 && b < a * 1.13, `run ${f2(a)}, rolls ${f2(b)} m/s`);
}
{ const o = { ext: { player: { moves: { run: false } } } }, a = speed(walk, o), b = speed(roll, o); ok('with the run switched off, rolls beat the walk and stay under a run', b > a * 1.1 && b < 11.9, `walk ${f2(a)}, rolls ${f2(b)} m/s`); }
{ // one roll out of a run is never slower than running on
  const s = mkWorld([P('block', [0, -1, 60], { scale: [10, 1, 80] })], [0, 0.05, -15], 0); s.inp.run = RUN(); s.settle(10); let low = 99, n = 0;
  s.run(140, (f, p, i) => { i.move.z = 1; i.run.held = true; if (f === 80) { i.press('crouch'); i.press('action'); } if (f === 81) i.release('action'); if (p.state === 'roll') { n++; low = Math.min(low, p.hSpeed); if (n > 25) i.release('crouch'); } });
  ok('a single roll out of a run is faster all the way through', n > 20 && low > 11.95, `slowest ${f2(low)} m/s over ${n} frames`); }

// down a hill: one press of the roll at the top, crouch held (or let go a third of the way down)
function hill(type, deg, L, { letGo = false, fps = 60, yaw = 0 } = {}) {
  const h = L * Math.tan(deg * Math.PI / 180), [W, H, D] = registry.getDef(type).size;
  const s = mkWorld([P('block', [0, h - 1, -20], { scale: [10, 1, 20] }), P(type, [0, 0, L / 2], { yaw: 180, scale: [60 / W, h / H, L / D] }), P('block', [0, -1, L + 60], { scale: [50, 1, 60] })], [0, h + 0.05, -14], 0, { dt: 1 / fps }); s.settle(10);
  let pressed = false, end = null, top = 0, air = 0, slid = false;
  s.run(6 * fps, (f, p, i) => {
    i.move.z = Math.cos(yaw); i.move.x = pressed ? Math.sin(yaw) : 0; if (!pressed && p.pos.z > -3) { pressed = true; i.press('crouch'); i.press('action'); } else if (i.action.held) i.release('action');
    if (letGo && p.pos.z > L / 3) i.release('crouch'); if (p.state === 'slopeslide') slid = true;
    if (p.state === 'roll') top = Math.max(top, p.hSpeed); if (!p.grounded) air++; if (pressed && top && end === null && p.grounded && p.state !== 'roll' && !/fall|land/.test(p.state)) end = p.pos.z;
  });
  return { end: end ?? 999, top, air, slid };
}
for (const fps of [30, 60, 144]) for (const [type, deg, L] of [['shape_slope15', 15, 40], ['shape_slope30', 30, 40], ['shape_slope45', 45, 30]]) {
  const r = hill(type, deg, L, { fps }); ok(`${deg} degrees at ${fps} fps: he rolls to the bottom and on, never leaving the ground`, r.end > L + 8 && r.end < L + 30 && r.air === 0 && r.top > 15 && r.top <= 18.01, `the roll ends ${f2(r.end - L)} m past the foot, top ${f2(r.top)} m/s, ${r.air} frames in the air`); }
{ const r = hill('shape_slope60', 60, 20); ok('60 degrees: he rolls down it instead of sliding', !r.slid && r.end > 22, `ends at ${f2(r.end)} m of 20`); }
{ const r = hill('shape_slope15', 15, 40, { yaw: 0.4 }); ok('15 degrees at a slant: still down, so he rolls to the bottom', r.end > 40 && r.end < 70, `ends at ${f2(r.end)} m of 40`); }
{ const r = hill('shape_slope15', 13, 40); ok('gentler than 15 degrees: one roll and no more', r.end < 10, `ends after ${f2(r.end)} m`); }
{ const r = hill('shape_slope30', 30, 40, { letGo: true }); ok('letting go of crouch ends the roll on the hill', r.end > 12 && r.end < 16, `ends at ${f2(r.end)} m`); }
console.log(bad ? `${bad} failed` : 'all passed'); process.exit(bad ? 1 : 0);
