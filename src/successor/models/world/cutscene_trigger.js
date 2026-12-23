// Cutscene trigger: step in and the film rolls. Sunny yellow, the ground ribbon is a strip of film, a clapperboard snaps at the top.
import { frameLines } from './_zonebox.js';
import { Model, C, TAU, rectPts, clamp } from '../worldkit.js';
import { zone, zoneAnimate, zoneVariants, zoneHitbox, cookie, relief, ZDONE, ZONE, MOTIF } from './_zones.js';

const SIZE = [4, 3, 4], NAVY = 0x3b4a86;
function film(g, w, h) { // four frames to the metre, sprocket holes on both sides
  g.fillStyle = '#34406f'; g.fillRect(0, 0, w, h); g.fillStyle = '#fff6e2';
  for (let i = 0; i < 8; i++) for (const y of [5, h - 14]) { g.beginPath(); g.roundRect(i * 32 + 9, y, 15, 9, 3); g.fill(); }
  g.fillStyle = '#ffd24a'; for (let i = 0; i < 2; i++) { g.beginPath(); g.roundRect(i * 128 + 8, 20, 112, 24, 5); g.fill(); }
}
function clapper(m, node, P) {
  const slant = (x, y, w, h, k) => [[x - w / 2 - k, y - h / 2], [x + w / 2 - k, y - h / 2], [x + w / 2 + k, y + h / 2], [x - w / 2 + k, y + h / 2]];
  const add = (g, tone, o = {}) => m.add(g, P.toy, { in: node, tone, shade: 1.14, ...o });
  add(cookie(rectPts(1.0, 0.68, 0, -0.17), { grow: 0.055, depth: 0.16, round: 0.1 }), P.accent);
  add(relief(rectPts(1.0, 0.5, 0, -0.26), 0.23, { round: 0.09 }), NAVY);
  add(relief([[-0.11, -0.42], [0.17, -0.26], [-0.11, -0.1]], 0.33, { round: 0.05 }), P.color); // a play arrow
  const stick = (to, y, k) => { add(relief(rectPts(1.0, 0.17, to === node ? 0 : 0.5, y), 0.25, { round: 0.05 }), P.accent, { in: to }); for (const x of [-0.33, 0, 0.33]) add(relief(slant(x + (to === node ? 0 : 0.5), y, 0.15, 0.172, k), 0.262, { round: 0.012, bevel: 0.03 }), NAVY, { in: to }); };
  stick(node, 0.08, -0.05);
  const top = m.node('clap', [-0.5, 0.17, 0], node, [0, 0, 0.35]); stick(top, 0.095, 0.05);
  add(relief(Array.from({ length: 12 }, (_, i) => [-0.5 + 0.035 + Math.cos(i / 12 * TAU) * 0.075, 0.17 + Math.sin(i / 12 * TAU) * 0.075, 0]), 0.34, { bevel: 0.03 }), P.color);
}

export default {
  id: 'cutscene_trigger', label: 'Cutscene Trigger', family: 'Zones and markers', size: SIZE,
  build(opts = {}) {
    const m = new Model(); zone(m, { size: opts.size || SIZE, color: ZONE.cutscene, accent: NAVY, motif: MOTIF.clap, emblem: clapper, edge: film }); frameLines(m, { size: opts.size || SIZE, color: 0xffd97a }); return m.done(ZDONE);
  },
  animate(group, t, opts) { // slowly opens, holds, claps, shivers
    zoneAnimate(group, t, opts); const c = group.getObjectByName('clap'); if (!c) return; const q = t % 3;
    c.rotation.z = q < 2 ? 0.52 * (1 - (1 - clamp(q / 0.9)) ** 3) : q < 2.12 ? 0.52 * (1 - ((q - 2) / 0.12) ** 2) : 0.07 * Math.abs(Math.sin((q - 2.12) * 16)) * Math.exp(-(q - 2.12) * 9);
  },
  variants: zoneVariants(SIZE),
  hitbox: (opts = {}) => zoneHitbox(opts.size || SIZE, 'touch only: starts the cutscene'),
  notes: 'Step inside and the film rolls. The ribbon on the ground is a strip of film, and a chunky clapperboard at the top opens slowly and snaps shut. Yellow and navy, so it is never mistaken for the pink trigger or the blue detector. Nothing is solid.',
};
