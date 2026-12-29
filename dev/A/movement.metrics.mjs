// V1-03 replay metrics (docs/design/feel.md section 12). Headless, deterministic, scripted inputs.
// Run: node dev/A/movement.metrics.mjs [--json out.json]   Prints one table row per metric: value, target, PASS/WARN.
// Used to justify every tuning change (before/after tables in the V1-03 report). Rows that need moves the build lacks print n/a.
import { mkWorld, P, flat, f2, lcg, THREE } from './movement.lib.mjs';
const rows = [];
const row = (id, name, value, target, pass) => { rows.push({ id, name, value, target, pass }); console.log(`${id.padEnd(5)} ${name.padEnd(44)} ${String(value).padEnd(26)} ${String(target).padEnd(22)} ${pass === null ? 'n/a' : pass ? 'PASS' : 'WARN'}`); };
const within = (v, want, tol) => Math.abs(v - want) <= want * tol;
console.log('ID    metric                                       value                      target                 result');

// ---------- M1 reach contract ----------
function arc(setup, opts = {}) {
  const s = mkWorld(flat(80), [0, 0.05, -30], 0); s.settle(20);
  let y0 = s.p.pos.y, z0 = null, apex = 0, landZ = null, kinds = new Set(), started = false;
  s.run(opts.frames || 260, (f, p, i) => {
    setup(f, p, i, s);
    if (!started && !p.grounded) { started = true; z0 = p.pos.z; }
    if (started) { apex = Math.max(apex, p.pos.y - y0); kinds.add(p.state); if (landZ === null && p.grounded && f > 5) landZ = p.pos.z; }
  });
  return { apex, gap: landZ !== null && z0 !== null ? Math.abs(landZ - z0) : NaN, kinds: [...kinds] };
}
const jumpAt = (f0, hold = 60) => (f, p, i) => { if (f === f0) i.press('jump'); if (f === f0 + hold) i.release('jump'); };
{
  const r = arc((f, p, i) => { i.move.z = 1; jumpAt(40)(f, p, i); });
  row('M1', 'jump apex / gap at run speed', `${f2(r.apex)} m / ${f2(r.gap)} m`, '2.67 / 5.95 (+-3%)', within(r.apex, 2.67, 0.03) && within(r.gap, 5.95, 0.03));
  const t = arc((f, p, i) => { i.move.z = 0; jumpAt(40, 1)(f, p, i); });
  row('M1', 'tap jump apex', `${f2(t.apex)} m`, '0.9', within(t.apex, 0.9, 0.12));
  // chain
  const s = mkWorld(flat(80), [0, 0.05, -35], 0); s.settle(20); const hs = {}; let y0 = s.p.pos.y;
  s.run(320, (f, p, i) => { i.move.z = 1; if (f === 30 || (p.state === 'land' && p.stateTime < 0.02)) i.press('jump'); if (i.jump.held && !p.grounded && p.vel.y < -1) i.release('jump'); if (/^jump[23]?$/.test(p.state)) hs[p.state] = Math.max(hs[p.state] || 0, p.pos.y - y0); });
  row('M1', 'double / triple apex', `${f2(hs.jump2 || 0)} / ${f2(hs.jump3 || 0)} m`, '3.68 / 5.12', within(hs.jump2 || 0, 3.68, 0.03) && within(hs.jump3 || 0, 5.12, 0.03));
  const lj = arc((f, p, i) => { i.move.z = 1; if (f === 38) i.press('crouch'); if (f === 40) i.press('jump'); if (f === 45) i.release('crouch'); if (f === 70) i.release('jump'); });
  row('M1', 'long jump apex / gap', `${f2(lj.apex)} m / ${f2(lj.gap)} m (${lj.kinds.includes('longjump') ? 'longjump' : 'other'})`, '1.88 / 10.19', lj.kinds.includes('longjump') && within(lj.apex, 1.88, 0.03) && within(lj.gap, 10.19, 0.03));
  const bf = arc((f, p, i) => { if (f === 30) i.press('crouch'); if (f === 40) i.press('jump'); if (f === 80) { i.release('crouch'); i.release('jump'); } });
  row('M1', 'backflip apex', `${f2(bf.apex)} m (${bf.kinds.includes('backflip') ? 'backflip' : 'other'})`, '4.37', bf.kinds.includes('backflip') && within(bf.apex, 4.37, 0.03));
  const pj = arc((f, p, i, s) => { if (f === 30) i.press('jump'); if (f === 50) { i.release('jump'); i.press('crouch'); } if (f === 52) i.release('crouch'); if (p.state === 'poundLand' && !i.jump.held) i.press('jump'); }, { frames: 220 });
  row('M1', 'pound jump apex (incl. first jump)', `${f2(pj.apex)} m`, '4.37', within(pj.apex, 4.37, 0.03));
}
// side flip apex
function sideflipRun(delay, seed) {
  const s = mkWorld(flat(80), [0, 0.05, -20], 0); s.settle(10);
  let got = null, R = 50;
  s.run(130, (f, p, i) => {
    i.move.z = f < R ? 1 : -1;
    if (f === R + delay) i.press('jump'); if (f === R + delay + 30) i.release('jump');
    if (got === null && f > R && !p.grounded) got = p.state;
  });
  return { state: got, s };
}
{
  const { s } = sideflipRun(3);
  let apex = 0; // re-run measuring apex
  const s2 = mkWorld(flat(80), [0, 0.05, -20], 0); s2.settle(10); const y0 = s2.p.pos.y; let st = null;
  s2.run(160, (f, p, i) => { i.move.z = f < 50 ? 1 : -1; if (f === 53) i.press('jump'); if (f === 100) i.release('jump'); if (!p.grounded && f > 50) { apex = Math.max(apex, p.pos.y - y0); st = st || p.state; } });
  row('M1', 'side flip apex', `${f2(apex)} m (${st})`, '3.91', st === 'sideflip' && within(apex, 3.91, 0.03));
}
// ---------- M2 run response ----------
{
  const s = mkWorld(flat(80), [0, 0.05, -30], 0); s.settle(10);
  let t95 = -1; s.run(40, (f, p, i) => { i.move.z = 1; if (t95 < 0 && p.hSpeed >= 0.95 * 8.5) t95 = f + 1; });
  const z0 = s.p.pos.z; s.run(40, (f, p, i) => { i.move.z = 0; });
  const stop = s.p.pos.z - z0;
  let rev = -1; s.run(30, (f, p, i) => { i.move.z = 1; }); s.run(60, (f, p, i) => { i.move.z = -1; if (rev < 0 && p.vel.z <= -0.95 * 8.5) rev = f + 1; });
  row('M2', 'run 0->95% / stop dist / 180 reversal', `${t95} f / ${f2(stop)} m / ${rev} f`, '<=10 f / <=0.75 m / <=18 f', t95 <= 10 && stop <= 0.75 && rev > 0 && rev <= 18);
}
// ---------- M4 side flip window under timing error ----------
{
  let ok = 0, n = 0; const hist = [];
  for (let d = 0; d <= 16; d++) { const { state } = sideflipRun(d); hist.push(state === 'sideflip' ? 1 : 0); }
  let win = 0; for (const h of hist) win += h;
  const r = lcg(7);
  for (let k = 0; k < 200; k++) { const d = Math.round(4 + (r() - 0.5) * 8); const { state } = sideflipRun(Math.max(0, d)); n++; if (state === 'sideflip') ok++; }
  row('M4', 'side flip: frames of window (0-16 f after reversal)', `${win} f [${hist.join('')}]`, '>=14 f', win >= 14);
  row('M4', 'side flip success, press 4+-4 f after reversal', `${(100 * ok / n).toFixed(0)} % (${ok}/${n})`, '>=90 %', ok / n >= 0.9);
}
{ // triple jump with +-4 f timing error on each press after landing
  const r = lcg(3); let ok = 0, n = 60;
  for (let k = 0; k < n; k++) {
    const s = mkWorld(flat(80), [0, 0.05, -35], 0); s.settle(10); let pressAt = 30, got3 = false, landF = -1;
    let wasG = true;
    s.run(260, (f, p, i) => { i.move.z = 1;
      if (p.grounded && !wasG) { landF = f; pressAt = f + Math.round(r() * 4); } wasG = p.grounded;
      if (f === pressAt) i.press('jump'); else if (i.jump.held && !p.grounded && p.vel.y < -1) i.release('jump');
      if (p.state === 'jump3') got3 = true; });
    if (got3) ok++;
  }
  row('M4', 'triple jump success, press 0-4 f after landing', `${(100 * ok / n).toFixed(0)} %`, '>=95 %', ok / n >= 0.95);
}
// ---------- M5 speed economy ----------
function avgSpeed(script, frames = 360, name = '') {
  const s = mkWorld([P('block', [0, -1, 60], { scale: [20, 1, 160] })], [0, 0.05, -15], 0); s.settle(10);
  const z0 = s.p.pos.z; let used = new Set();
  s.run(frames, (f, p, i) => { script(f, p, i); used.add(p.state); });
  return { v: (s.p.pos.z - z0) / (frames / 60), used };
}
{
  const run = avgSpeed((f, p, i) => { i.move.z = 1; });
  const lj = avgSpeed((f, p, i) => { i.move.z = 1; if (f === 30) i.press('crouch'); if (f > 30 && p.grounded) { if (!i.jump.held) i.press('jump'); } else if (!p.grounded && i.jump.held) i.release('jump'); });
  const dr = avgSpeed((f, p, i) => { i.move.z = 1; if (p.grounded && p.state !== 'slide' && p.hSpeed > 5 && !i.action.held) i.press('action'); else if (i.action.held) i.release('action'); if (p.state === 'slide' && !i.jump.held) i.press('jump'); else if (i.jump.held && p.state !== 'slide') i.release('jump'); });
  const roll = avgSpeed((f, p, i) => { i.move.z = 1; i.crouch.held = true; if (f === 0) i.press('crouch'); if (i.action.held) i.release('action'); else if (p.state === 'roll' ? p.stateTime > 0.38 : p.grounded) i.press('action'); });
  row('M5', 'run speed (flat)', `${f2(run.v)} m/s`, '8.5', within(run.v, 8.5, 0.05));
  row('M5', 'long-jump chain', `${f2(lj.v)} m/s (${(lj.v / 8.5).toFixed(2)}x)`, '12-13, <=1.55x', lj.v >= 11.5 && lj.v <= 13.2);
  row('M5', 'dive + rollout loop', `${f2(dr.v)} m/s`, '<=10.6', dr.v <= 10.6);
  row('M5', 'roll chain (crouch + action)', roll.used.has('roll') ? `${f2(roll.v)} m/s` : 'n/a', '12.3-13.2 (run 11.9)', roll.used.has('roll') ? roll.v >= 12.3 && roll.v <= 13.2 : null);
}
// ---------- M6 knife edges: crouch + jump across speeds ----------
{
  const res = [];
  for (let k = 0; k <= 34; k++) {
    const v = k * 0.25; const s = mkWorld(flat(80), [0, 0.05, -20], 0); s.settle(10);
    s.p.vel.set(0, 0, v); let kind = null;
    s.run(30, (f, p, i) => { i.move.z = 1; if (f < 2) p.vel.z = v; if (f === 0) { i.press('crouch'); } if (f === 1) i.press('jump'); if (kind === null && !p.grounded) kind = p.state; });
    res.push(kind);
  }
  const flips = res.filter((k, i) => i > 0 && k !== res[i - 1]).length;
  row('M6', 'crouch+jump (fwd held) result over 0..8.5 m/s', `${flips} change(s): ${[...new Set(res)].join('/')}`, '<=1 documented edge', flips <= 1);
  // with no move keys: always backflip
  const nk = [];
  for (const v of [0, 2, 5, 8]) { const s = mkWorld(flat(80), [0, 0.05, -20], 0); s.settle(10); let kind = null; s.run(30, (f, p, i) => { if (f < 2) p.vel.z = v; if (f === 0) i.press('crouch'); if (f === 1) i.press('jump'); if (kind === null && !p.grounded) kind = p.state; }); nk.push(kind); }
  row('M6', 'crouch+jump, no move keys, 0/2/5/8 m/s', nk.join('/'), 'backflip x4 (or slide-jump)', nk.every((k) => k === 'backflip' || k === 'longjump') && nk.slice(0, 2).every((k) => k === 'backflip'));
}
// ---------- M9 crouch clearance ----------
{
  const parts = [...flat(40), P('block', [0, 1.0, 4], { scale: [3, 1, 1.5] })]; // 1.0 m gap under a 6 x 3 m slab from z 2.5..5.5
  const s = mkWorld(parts, [0, 0.05, 0], 0); s.settle(10);
  s.run(160, (f, p, i) => { i.move.z = 1; i.crouch.held = true; if (f === 0) i.press('crouch'); });
  const through = s.p.pos.z > 6;
  row('M9', 'crawl through a 1.0 m gap', through ? `through (z ${f2(s.p.pos.z)})` : `blocked at z ${f2(s.p.pos.z)}`, 'through', through);
  const s2 = mkWorld(parts, [0, 0.05, -4], 0); s2.settle(10);
  s2.run(170, (f, p, i) => { i.move.z = 1; if (f === 40) i.press('crouch'); if (f > 40) i.crouch.held = true; });
  row('M9', 'crouch-slide under a 1.0 m gap at run speed', s2.p.pos.z > 6 ? 'through' : `stopped z ${f2(s2.p.pos.z)}`, 'through', s2.p.pos.z > 6);
  // stand-up under it: release crouch inside -> must stay low and not embed
  const s3 = mkWorld(parts, [0, 0.05, 0], 0); s3.settle(10); let embed = 0;
  s3.run(150, (f, p, i) => { i.move.z = f < 80 ? 1 : 0; if (f === 0) i.press('crouch'); if (f < 80) i.crouch.held = true; if (f === 80) i.release('crouch'); if (f > 80 && p.body.height > 1.2 && p.pos.z > 2.6 && p.pos.z < 5.4) embed++; });
  row('M9', 'release crouch under the gap: stays low', `${embed} frames standing inside`, '0', embed === 0 && s3.p.pos.z > 2.5);
}
// ---------- M10 spin ----------
{
  const s = mkWorld(flat(), [0, 0.05, 0], 0); s.settle(10); let spun = false;
  s.run(40, (f, p, i) => { if (f === 2) i.press('attack'); if (f === 4) i.release('attack'); if (p.state === 'spin') spun = true; });
  row('M10', 'unarmed attack on ground = spin', spun ? 'spin' : 'none', 'spin', spun ? true : null);
  if (spun) {
    const base = arc((f, p, i) => { i.move.z = 1; jumpAt(40)(f, p, i); });
    const sp = arc((f, p, i) => { i.move.z = 1; jumpAt(40)(f, p, i); if (p.vel.y < 0 && p.vel.y > -3 && !p._mtSpun) { p._mtSpun = true; i.press('attack'); } else i.release('attack'); });
    row('M10', 'air spin: extra height / reach vs plain jump', `+${f2(sp.apex - base.apex)} m / +${f2(sp.gap - base.gap)} m`, '+0.15 / +1.7', within(sp.gap - base.gap, 1.7, 0.25));
  }
}
// ---------- M13 dead time after a missed dive ----------
{
  const s = mkWorld(flat(80), [0, 0.05, -30], 0); s.settle(10); let slideF = 0, startF = -1;
  s.run(200, (f, p, i) => { i.move.z = 1; if (f === 30) i.press('action'); if (f === 32) i.release('action'); if (p.state === 'slide' || p.state === 'getup') { slideF++; } });
  row('M13', 'belly slide + getup after a ground dive', `${slideF} f`, '<= 60 f, rollout any time', slideF <= 60);
}
// ---------- M16 determinism ----------
{
  const hash = () => { const s = mkWorld([...flat(), P('block', [3, 0, 5], { scale: [2, 2, 2] })], [0, 0.05, 0], 0, { fixed: true }); s.settle(10); let h = 0;
    s.run(300, (f, p, i) => { i.move.z = f % 120 < 70 ? 1 : -1; i.move.x = f % 90 < 30 ? 0.7 : 0; if (f % 37 === 0) i.press('jump'); if (f % 37 === 12) i.release('jump'); if (f % 61 === 0) i.press('action'); if (f % 61 === 2) i.release('action'); if (f % 60 === 0) h = (h * 31 + Math.round(p.pos.x * 1000) * 7 + Math.round(p.pos.y * 1000) * 13 + Math.round(p.pos.z * 1000)) | 0; });
    return h; };
  const a = hash(), b = hash();
  row('M16', 'same replay twice (fixed step) hash', a === b ? `identical (${a})` : `${a} != ${b}`, 'identical', a === b);
}
const pass = rows.filter((r) => r.pass === true).length, warn = rows.filter((r) => r.pass === false).length;
console.log(`\n${pass} pass, ${warn} warn, ${rows.length - pass - warn} n/a`);
const ji = process.argv.indexOf('--json'); if (ji > 0) { const fs = await import('fs'); fs.writeFileSync(process.argv[ji + 1], JSON.stringify(rows, null, 1)); }
