// How every foe notices, chases and forgets the hero. For each foe: which states it has with nobody about, whether it goes for a hero who
// stands near it, whether it minds one who tiptoes past, how often it drops a hero who stays near, and how long it follows one who leaves.
//   node dev/qa/foe_audit.mjs [from] [to] [--json file] [--only id]
import { engine, makeWorld, stubInput, setInput, silence } from './lib.mjs';
import * as THREE from 'three'; import fs from 'node:fs';
const { registry } = await engine(); await registry.ensureAll();
const arg = (n) => { const i = process.argv.indexOf(n); return i < 0 ? null : process.argv[i + 1]; };
const all = registry.allDefs().filter((d) => d.category === 'enemies' && !d.hidden), only = arg('--only');
const from = +process.argv[2] || 0, to = +process.argv[3] || all.length, rows = [];
const part = (type, x, y, z, props = {}) => ({ id: type, type, pos: [x, y, z], scale: [1, 1, 1], rot: 0, yaw: 0, props });
const DT = 1 / 60;
async function open(d) {
  const w = await makeWorld({ version: 1, settings: { noBatch: true, killY: -30 }, parts: [part('start', 0, 0.1, 26), { ...part('block', 0, -1, 0), scale: [160, 1, 160] }, part(d.id, 0, 0.05, 0)] }, { noBatch: true });
  const inp = stubInput(); setInput(w, inp); return [w, w.byId.get(d.id), w.player];
}
// the hero is put where the script wants him, every frame
function run(w, e, p, s, at, how = 'idle', each) {
  for (let i = 0, n = Math.round(s / DT); i < n; i++) {
    const q = at(i * DT); if (q) { const y = p.grounded ? p.pos.y : 0.02; p.vel.set(0, 0, 0); p.pos.set(q[0], y, q[1]); }
    p.iframes = 1; if (how === 'tiptoe') Object.defineProperty(p, 'state', { configurable: true, get: () => 'tiptoe', set() {} }); else p.state = how; p.dead = false; if (w.ctx.game) w.ctx.game.hearts = 3;
    w.update(DT); if (e.dead || e.alive === false || e.dying || e._removed) return false; each?.(i * DT, e, p);
  } return true;
}
const dist = (e, p) => Math.hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z);
for (const d of all.slice(from, to)) {
  if (only && d.id !== only) continue;
  const r = { id: d.id, boss: false }; rows.push(r); const mute = silence();
  try {
    let [w, e, p] = await open(d); if (!e?.isEnemy || typeof e.plr !== 'function') { r.skip = 1; mute.restore(); continue; }
    r.cls = e.constructor.name; r.boss = !!e.isBoss; const S = () => e.state + (e.mode && e.mode !== 'walk' ? '/' + e.mode : '');
    const calm = new Set(); run(w, e, p, 8, () => [0, 26], 'idle', () => calm.add(S())); r.calm = [...calm];
    const wander = Math.hypot(e.pos.x - 0, e.pos.z - 0);
    // stands four metres before it
    const near = new Set(); let first = null, move = 0, d0 = null, drop = 0, tot = 0, gap = 0, maxGap = 0; const hx = e.pos.x, hz = e.pos.z, y = e.yaw;
    const spot = [hx + Math.sin(y) * 4, hz + Math.cos(y) * 4];
    r.alive = run(w, e, p, 7, () => spot, 'idle', (t) => { const s = S(); near.add(s); if (first == null && !calm.has(s)) first = +t.toFixed(2); d0 = Math.min(d0 ?? 99, dist(e, p)); if (first != null) { tot++; if (calm.has(s)) { drop++; gap += DT; maxGap = Math.max(maxGap, gap); } else gap = 0; } });
    r.near = [...near].filter((s) => !calm.has(s)); r.first = first; r.closest = +(d0 ?? -1).toFixed(1); r.calmShare = tot ? +(drop / tot).toFixed(2) : null; r.gap = +maxGap.toFixed(1);
    // then he leaves at a run; how long does it go on moving straight at him, and how far away is he by then?
    if (r.alive) { let last = null, lastD = 0, ox = e.pos.x, oz = e.pos.z; run(w, e, p, 8, (t) => [spot[0], spot[1] + (Math.sign(spot[1] - hz) || 1) * 6.5 * t], 'run', (t) => { const dx = p.pos.x - e.pos.x, dz = p.pos.z - e.pos.z, l = Math.hypot(dx, dz) || 1, mx = e.pos.x - ox, mz = e.pos.z - oz, m = Math.hypot(mx, mz); ox = e.pos.x; oz = e.pos.z; if (m > 0.8 * DT && (mx * dx + mz * dz) / (m * l) > 0.9) { last = t; lastD = l; } }); r.follow = last == null ? null : +last.toFixed(1); r.followD = +lastD.toFixed(0); }
    // a new one: he goes slowly round it, three metres off. Does it keep its face to him, or become anything but calm? Once walking, once on tiptoe.
    for (const how of ['walk', 'tiptoe']) {
      [w, e, p] = await open(d); run(w, e, p, 2, () => [0, 26], how); let sn = null, pl = 0, n = 0, face = 0; const cx = e.pos.x, cz = e.pos.z, y0 = e.yaw, c0 = new Set(calm);
      run(w, e, p, 5, (t) => [cx + Math.sin(y0 + t * 0.8) * 3, cz + Math.cos(y0 + t * 0.8) * 3], how, (t) => { n++; if (e.plr?.()) pl++; if (sn == null && !c0.has(S())) sn = +t.toFixed(2); if (Math.cos(e.yaw - Math.atan2(p.pos.x - e.pos.x, p.pos.z - e.pos.z)) > 0.95) face++; });
      r[how] = { state: sn, sees: +(pl / Math.max(1, n)).toFixed(2), face: +(face / Math.max(1, n)).toFixed(2) };
    }
  } catch (x) { r.error = String(x?.message || x).slice(0, 160); }
  mute.restore();
}
if (arg('--json')) fs.writeFileSync(arg('--json'), JSON.stringify(rows));
else for (const r of rows) console.log(JSON.stringify(r));
process.exit(0);
