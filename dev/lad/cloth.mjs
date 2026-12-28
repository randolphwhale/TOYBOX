// node dev/lad/cloth.mjs [filter ...] [--who lad] [--wear '{"top":["longcoat"]}']
// How the cloth that hangs from the hips behaves in each scene of scenes.mjs: whether it ever breaks (a point lost, a seam pulled long), how hard
// its points jerk from one frame to the next (pops), and how much of it a leg comes through (skirt.mjs's count, for her own skirt).
import * as THREE from 'three';
import { SCENES } from './scenes.mjs';
import { play } from './headless.mjs';
import { through } from './skirt.mjs';
export function watch(m) { // follow every garment that hangs on this model: call once a frame; .report() at the end
  const all = [], cloth = m.cloth || m.hem;
  const seen = new Map(); let frames = 0;
  return {
    frame() {
      frames++; const ds = (m.cloth || m.hem)?.drapes || [];
      for (const d of ds) {
        if (!d.mesh.visible) continue; let s = seen.get(d); if (!s) seen.set(d, (s = { a: null, b: null, jerk: 0, jerkAt: 0, bad: 0, long: 0 }));
        const P = d.mesh.geometry.attributes.position.array, cur = Float32Array.from(P);
        for (let i = 0; i < P.length; i++) if (!Number.isFinite(P[i])) { s.bad++; break; }
        if (s.a && s.b) { let j = 0; for (let i = 0; i < P.length; i += 3) j = Math.max(j, Math.hypot(cur[i] - 2 * s.a[i] + s.b[i], cur[i + 1] - 2 * s.a[i + 1] + s.b[i + 1], cur[i + 2] - 2 * s.a[i + 2] + s.b[i + 2])); if (j > s.jerk) { s.jerk = j; s.jerkAt = frames; } }
        s.b = s.a; s.a = cur;
        const idx = d.mesh.geometry.index?.array; if (idx) { let w = 0; for (let t = 0; t < idx.length; t += 3) for (const [x, y] of [[idx[t], idx[t + 1]], [idx[t + 1], idx[t + 2]]]) { const r = Math.hypot((d.p0||d.p)[x * 3] - (d.p0||d.p)[y * 3], (d.p0||d.p)[x * 3 + 1] - (d.p0||d.p)[y * 3 + 1], (d.p0||d.p)[x * 3 + 2] - (d.p0||d.p)[y * 3 + 2]); if (r < 0.004) continue; const q = Math.hypot(P[x * 3] - P[y * 3], P[x * 3 + 1] - P[y * 3 + 1], P[x * 3 + 2] - P[y * 3 + 2]) / r; if (q > w) w = q; } s.long = Math.max(s.long, w); }
      }
    },
    report() { return [...seen.values()].map((s) => ({ jerk: +s.jerk.toFixed(4), at: s.jerkAt, stretch: +s.long.toFixed(2), broken: s.bad })); },
  };
}
if (process.argv[1]?.endsWith('cloth.mjs')) {
  const args = process.argv.slice(2), opt = (k) => { const i = args.indexOf(k); if (i < 0) return null; const v = args[i + 1]; args.splice(i, 2); return v; };
  const who = opt('--who') || 'lass', wear = opt('--wear');
  for (const [name, s] of Object.entries(SCENES)) {
    if (args.length && !args.some((a) => (a.endsWith('$') ? name === a.slice(0, -1) : name.includes(a)))) continue;
    let w = null, legs = 0, n = 0, worst = 0; const t0 = Date.now();
    try {
      await play({ ...s, who, setup: (s.setup || '') + (wear ? `;p.model.setOutfit({ wear: ${wear} });` : '') }, (p, f) => {
        if (!w) w = watch(p.model); w.frame();
        if (who === 'lass' && !wear && f > 3 && f % 2 === 0 && p.model.skirt?.visible) { const x = through(p.model); n++; if (x > 2) legs++; worst = Math.max(worst, x); }
      });
      console.log(name.padEnd(18), JSON.stringify(w?.report()), n ? `legs through in ${legs}/${n} frames (most ${worst})` : '', (Date.now() - t0) + 'ms');
    } catch (e) { console.log(name, 'FAILED', e.stack.split('\n').slice(0, 4).join(' | ')); }
  }
  process.exit(0);
}
