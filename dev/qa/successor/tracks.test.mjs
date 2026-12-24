// A road laid on the ground stays above it, all the way round and from kerb to kerb: a corner leans about the road's middle, so its
// inner edge goes under the grass unless the points of the corner stand higher. Every ribbon road or track over a slab, in every
// example level and in the Grand Prix.
//   node dev/qa/successor/tracks.test.mjs
import assert from 'node:assert/strict';
import { engine, showcases } from '../lib.mjs';
import { ribbonSpec } from '../../../src/terrain/ribbon.js';
const { registry } = await engine(); await registry.ensureAll();
const levels = (await showcases()).map((s) => s.level), game = (await import('../../../src/games/grandprix/index.js')).buildGame;
await game({ makeGame: (g) => { levels.push(...Object.values(g.levels || {}).map((l) => l.level || l)); return g; } });
let roads = 0; const bad = [];
for (const lv of levels) {
  const slabs = lv.parts.filter((p) => p.type === 'ground_slab' && !p.yaw && !p.rot).map((p) => { const [w, h, d] = registry.getDef(p.type).size.map((v, i) => v * p.scale[i]); return { x: p.pos[0], z: p.pos[2], w: w / 2, d: d / 2, top: p.pos[1] + h }; });
  for (const r of lv.parts) {
    if (r.type !== 'terrain_ribbon' || !['road', 'track'].includes(r.props?.profile) || !r.props.pts || r.yaw) continue; roads++;
    const { path: { P }, frames: { R }, width } = ribbonSpec(r.props, { maxSamples: 1600 }); let worst = 0;
    P.forEach((q, i) => { for (const k of [-0.5, 0, 0.5]) { const at = q.map((v, j) => r.pos[j] + (v + R[i][j] * width * k) * (r.scale?.[0] ?? 1)); for (const s of slabs) if (Math.abs(at[0] - s.x) < s.w && Math.abs(at[2] - s.z) < s.d) worst = Math.max(worst, s.top - at[1]); } });
    for (const st of lv.parts.filter((p) => p.type === 'start')) { // who waits beside the start line waits on the road, not on the grass under its edge
      let near = null; P.forEach((q, i) => { const d = [0, 2].map((j) => st.pos[j] - r.pos[j] - q[j]), f = Math.hypot(R[i][0], R[i][2]), u = (d[0] * R[i][0] + d[1] * R[i][2]) / f, off = Math.hypot(d[0] - (u * R[i][0]) / f, d[1] - (u * R[i][2]) / f) + Math.abs(u); if (!near || off < near.off) near = { off, y: r.pos[1] + q[1] + (u / f) * R[i][1] }; });
      if (near.off < width * 1.5 && (near.off > width / 2 || st.pos[1] < near.y - 0.05)) bad.push(`${lv.name}: the start is ${near.off.toFixed(1)} m from the middle of a ${width} m road, ${(st.pos[1] - near.y).toFixed(1)} m above it`);
    }
    if (worst > 0.01) bad.push(`${lv.name}: "${r.props.name || r.id}" goes ${worst.toFixed(2)} m under the ground`);
  }
}
console.log(`${roads} roads looked at`); for (const b of bad) console.log('FAIL ' + b);
assert(roads > 10); assert.deepEqual(bad, []); process.exit(0);
