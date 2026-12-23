// Camera volume: inside, the camera behaves differently. Coral box with lilac tips, a focus-ring scale for a ribbon, a lilac toy film camera on top.
import { Model, TAU, tint } from '../worldkit.js';
import { zone, zoneAnimate, zoneVariants, zoneHitbox, ZDONE, ZONE, MOTIF } from './_zones.js';
import { frameLines, toyCam, LILAC } from './_zonebox.js';

const SIZE = [8, 4, 8];
function focus(g, w, h) { // the scale on a lens ring: a long tick, then short ones
  g.fillStyle = '#fff6e2'; g.fillRect(0, 0, w, h); g.fillStyle = '#f2543d'; g.fillRect(0, 0, w, 12); g.fillRect(0, h - 12, w, 12);
  for (let i = 0; i < 4; i++) { const x = i * 64 + 32, big = i % 2 === 0; g.fillStyle = big ? '#8a62ea' : '#f2543d'; g.beginPath(); g.roundRect(x - (big ? 11 : 6), big ? 14 : 22, big ? 22 : 12, big ? 36 : 20, 6); g.fill(); }
}
function shot(g, i, j) { // camera and "look this way" arrow, turn about. The part's own direction arrow is +Z, so the arrows point to the front
  if ((i + j) % 2) { g.rotate(Math.PI); g.scale(1.1, 1.1); MOTIF.chevron(g); } else { g.scale(1.1, 1.1); MOTIF.camera(g); }
}
function emblem(m, node, P) { const c = m.node('cam', [-0.02, 0.0, 0], node, [0, -0.6, 0]); toyCam(m, c, P, { spin: true }); }

export default {
  id: 'cam_volume', label: 'Camera Volume', family: 'Zones and markers', size: SIZE,
  build(opts = {}) {
    const m = new Model(), size = opts.size || SIZE;
    zone(m, { size, shape: opts.shape, color: tint(ZONE.camera, 0.05), accent: LILAC, motif: shot, pitch: Math.min(size[0], size[2]) > 6 ? 1.5 : 1, emblem, edge: focus, emblemScale: Math.min(size[0], size[2]) > 6 ? 1.3 : 1.15 });
    frameLines(m, { size, shape: opts.shape, color: 0xffb3a2 });
    return m.done(ZDONE);
  },
  animate(group, t, opts) { // floats like every zone; the reels turn and now and then it nods, as if it had found a better shot
    zoneAnimate(group, t, opts); const g = (n) => group.getObjectByName(n), c = g('cam'); if (!c) return;
    g('reel0').rotation.z = -t * TAU / 4; g('reel1').rotation.z = -t * TAU / 3;
    c.rotation.set(0, -0.6 - 0.06 * Math.sin(t * TAU / 3), 0.09 * Math.sin(t * TAU / 6) + 0.05 * Math.sin(t * TAU / 2));
  },
  variants: zoneVariants(SIZE, [{ label: 'Round', opts: { shape: 'round' } }]),
  hitbox: (opts = {}) => zoneHitbox(opts.size || SIZE, 'touch only: directs the camera while the hero is inside', opts.shape),
  notes: 'While the hero is inside, the camera does what this box tells it. The lilac toy film camera at the top is the same one as the Camera Mark; its reels turn and it nods while it looks for a better shot. The ribbon is the scale of a lens ring, and dotted lines join the corners so the box reads as one space. Nothing is solid.',
};
