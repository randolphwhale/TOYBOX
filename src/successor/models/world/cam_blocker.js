// Camera blocker: the camera cannot come in here. A soft mitten holds the lens back, eyes are shut all over the floor.
import { Model, extrude, heartPts, rectPts, clamp } from '../worldkit.js';
import { zone, zoneAnimate, zoneVariants, zoneHitbox, relief, ZDONE, ZONE } from './_zones.js';
import { frameLines, toyCam, CREAM } from './_zonebox.js';

const SIZE = [4, 4, 4], MITT = 0xf23d45;
function barrier(g, w, h) { // slanted stripes, like a road barrier
  g.fillStyle = '#fff6e2'; g.fillRect(0, 0, w, h); g.fillStyle = '#5f6fc0';
  for (let x = -64; x < w; x += 64) { g.beginPath(); g.moveTo(x, h); g.lineTo(x + 32, h); g.lineTo(x + 32 + h, 0); g.lineTo(x + h, 0); g.fill(); }
}
function shut(g) { // a closed eye with lashes: no peeking
  g.lineWidth = 11; g.beginPath(); g.moveTo(-32, -8); g.quadraticCurveTo(0, 24, 32, -8); g.stroke();
  for (const [x, y, a, b] of [[-23, 3, -31, 16], [-8, 9, -11, 25], [8, 9, 11, 25], [23, 3, 31, 16]]) { g.beginPath(); g.moveTo(x, y); g.lineTo(a, b); g.stroke(); }
}
const HAND = [[-0.17, -0.3, 0.06], [0.15, -0.3, 0.06], [0.2, -0.12, 0.08], [0.36, -0.04, 0.08], [0.4, 0.14, 0.09], [0.27, 0.17, 0.08], [0.2, 0.09, 0.05], [0.21, 0.36, 0.14], [0.1, 0.5, 0.12], [-0.1, 0.5, 0.12], [-0.21, 0.36, 0.14], [-0.2, -0.1, 0.1]];
function emblem(m, node, P) {
  const cam = m.node('cam', [-0.24, 0.0, 0], node), mit = m.node('mitten', [0.4, -0.12, 0], node), add = (g, tone, o = {}) => m.add(g, P.toy, { in: mit, tone, shade: 1.12, ...o }); cam.scale.setScalar(0.92);
  toyCam(m, cam, P);
  add(extrude(HAND, 0.56, { bevel: 0.13, bseg: 2, steps: 2 }), MITT);
  add(extrude(rectPts(0.44, 0.2, -0.01, -0.36), 0.6, { bevel: 0.07, round: 0.08, bseg: 1, steps: 2 }), CREAM); // rolled cuff
  add(relief(heartPts(0.24, 12).map(([x, y]) => [x, y + 0.17, 0]), 0.6, { bevel: 0.03 }), CREAM);
}

export default {
  id: 'cam_blocker', label: 'Camera Blocker', family: 'Zones and markers', size: SIZE,
  build(opts = {}) {
    const m = new Model(), size = opts.size || SIZE;
    zone(m, { size, color: 0x6f80d6, motif: shut, pitch: Math.min(size[0], size[2]) > 6 ? 1.5 : 1, emblem, edge: barrier, emblemScale: 1.05 });
    frameLines(m, { size, color: 0xc3ccff });
    return m.done(ZDONE);
  },
  animate(group, t, opts) { // the camera pushes twice, the mitten gives a little and then gently shoves it back
    zoneAnimate(group, t, opts); const c = group.getObjectByName('cam'), h = group.getObjectByName('mitten'); if (!c) return; const q = t % 3, bump = (a, w) => Math.sin(Math.PI * clamp((q - a) / w));
    const push = 0.05 * bump(0.3, 0.5) + 0.07 * bump(0.9, 0.5), shove = bump(1.5, 0.9);
    c.position.x = -0.24 + push - 0.09 * shove; c.rotation.z = 0.05 * shove - push * 0.5; h.position.x = 0.4 + push * 0.6 - 0.05 * shove; h.rotation.z = -push * 1.2 + 0.1 * shove; h.scale.set(1 - push, 1 + push * 0.6, 1);
  },
  variants: zoneVariants(SIZE),
  hitbox: (opts = {}) => zoneHitbox(opts.size || SIZE, 'stops only the camera; Pip walks straight through'),
  notes: 'The camera cannot enter this box or look through it, so nobody can peek into a secret. A big soft mitten holds back a lilac toy camera, which keeps trying to push past. Shut eyes on the floor and a striped barrier ribbon say the same thing. Pip walks straight through, and players never see any of it.',
};
