import { M, paint, css, rbox, extrude, lathe, circlePts, rectPts } from '../worldkit.js';
import { shine } from './_plain.js';
// Moving water of the second round: one flat blue, one pale band, a few very large white streaks. Shared by waterfall, current and whirl.
export const WATER = 0x3fc4e8, LIGHT = 0x8fe6f5, DEEP = 0x2a9fdc, FOAM = 0xffffff;
export const foamMat = () => shine(FOAM, { reflect: 0.03, glow: 0.28 });
// Half a cloud: a plump dome standing flat on y = 0.
export function puff(r, seg = 10) { const h = r * 1.25; return lathe([[0, 0], [r * 0.86, 0], [r, h * 0.32], [r * 0.82, h * 0.72], [r * 0.42, h * 0.95], [0, h]], { seg, fillet: 0, steps: 1, cos: -0.2 }); }
// A streak: round head at the bottom (where the water goes), long tail that thins out behind it.
function streak(g, x, y, w, l) { const r = w / 2; g.beginPath(); g.moveTo(x, y - l); g.bezierCurveTo(x + r * 0.5, y - l * 0.7, x + r, y - l * 0.4, x + r, y - r); g.arc(x, y - r, r, 0, Math.PI); g.bezierCurveTo(x - r, y - l * 0.4, x - r * 0.5, y - l * 0.7, x, y - l); g.fill(); }
// 2 m wide, 4 m long. `speed` gives each speed its own picture, so two pieces can run at different speeds.
export const FLOW_TILE = [2, 4];
export const flowTex = (speed = 1) => paint('flow2:' + speed, 256, 512, FLOW_TILE, (g, w, h) => {
  g.fillStyle = css(WATER); g.fillRect(0, 0, w, h);
  const each = (c, list) => { g.fillStyle = css(c); for (const [x, y, a, l] of list) for (const q of [-h, 0, h]) for (const p of [-w, 0, w]) streak(g, x + p, y + q, a, l); };
  each(LIGHT, [[92, 300, 46, 270], [206, 560, 46, 290]]);
  each(FOAM, [[40, 420, 34, 250], [150, 190, 34, 230]]);
});
// Runs the picture down the V axis at `speed` metres a second. Whole tiles, so it loops.
export function runFlow(t, speed) { const x = flowTex(speed); if (x) x.offset.y = (((t * speed) / FLOW_TILE[1]) % 1 + 1) % 1; }
// See-through water to show a piece in its place. hole: radius of a round opening.
export function poolSlab(w, h, d, hole = 0) {
  if (!hole) return rbox(w, h, d, 0.15, { seg: 1 });
  const g = extrude(rectPts(w, d), h, { bevel: 0.05, round: 0.15, steps: 1, bseg: 1, holes: [circlePts(hole, 24)] }); g.rotateX(-Math.PI / 2); g.translate(0, h / 2, 0);
  const p = g.attributes.position, near = (i) => Math.hypot(p.getX(i), p.getZ(i)) < hole + 0.02, keep = []; // no glass wall round the opening
  for (let i = 0; i < p.count; i += 3) if (!(near(i) && near(i + 1) && near(i + 2))) keep.push(i, i + 1, i + 2);
  g.setIndex(keep); return g;
}
export const seeThrough = (opacity = 0.35, c = WATER) => M(c, { kind: 'gloss', reflect: 0.05, glow: 0.3, opacity });
