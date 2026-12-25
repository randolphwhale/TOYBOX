// Quiet turned wood for the round Logic toys (sensor, tripwire, spawner): a few broad soft growth rings running round the piece.
import { paint, rng, TAU } from '../worldkit.js';
export const turned = () => paint('logic-turned', 256, 256, 1, (g, w, h) => {
  g.fillStyle = '#fffaf3'; g.fillRect(0, 0, w, h); const R = rng(17);
  for (let i = 0; i < 13; i++) { const y = 22 + (i + (R() - 0.5) * 0.4) * (h - 44) / 12, a = R() * TAU, b = R() * TAU; g.strokeStyle = `rgba(190,112,52,${0.13 + R() * 0.13})`; g.lineWidth = 3 + R() * 6; g.beginPath(); for (let x = -8; x <= w + 8; x += 8) g.lineTo(x, y + Math.sin(x / w * TAU + a) * 4 + Math.sin(x / w * TAU * 2 + b) * 1.5); g.stroke(); }
});
// Enamel that shares the wood's material (one draw call): every UV sits on the texture's blank edge, so no grain shows.
export const enamel = (g) => { const u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, 0.5, 0); return g; };
