// Shared by the Pine Bed and the Stool: honey pine, washed cream cloth, and one landing on something soft.
import { M, paint, rng, TAU, sstep } from '../worldkit.js';

const grain = () => paint('bedroom_pine', 256, 256, 1, (g, w, h) => { g.fillStyle = '#fffaf0'; g.fillRect(0, 0, w, h); const R = rng(6); // broad bands along V, tiles every metre
  for (let i = 0; i < 15; i++) { const x = (i + R() * 0.7) * w / 15, a = R() * TAU; g.strokeStyle = `rgba(190,108,48,${0.09 + R() * 0.13})`; g.lineWidth = 3 + R() * 7;
    for (const o of [-w, 0, w]) { g.beginPath(); for (let y = -8; y <= h + 8; y += 8) g.lineTo(x + o + Math.sin(y / h * TAU + a) * 6, y); g.stroke(); } } });
export const pine = () => M(0xf5ac58, { tex: grain(), kind: 'gloss', reflect: 0.03, glow: 0.12, emissive: 0xc07030 });
export const CREAM = 0xfff4de;
export const cloth = (c) => (c ? M(c, { tex: 'paint', glow: 0.22 }) : M(0xffffff, { tex: 'paint', glow: 0.14, emissive: 0xc8b090 })); // white cloth takes its colour from `tone`
// Something lands every 3 s: down fast, back past rest, then still. -1 = fully squashed, 0 = rest.
export const PERIOD = 3;
export const landing = (t) => { const p = ((t % PERIOD) + PERIOD) % PERIOD, q = Math.max(0, p - 0.1); return p === 0 ? 0 : -sstep(0, 0.1, p) * Math.exp(-4.2 * q) * Math.cos(12 * q) * (1 - sstep(1.8, 2.6, p)); };
