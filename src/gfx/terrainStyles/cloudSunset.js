// Cloud, Sunset: the long low clouds of evening. Soft rolls lie on each other in apricot, coral, rose and violet, under a blush top. Smooth and calm: no puffs.
// The maker's choice: Rolls (each colour its own round roll) or Glow (one smooth swelling wall, the colours running into each other).
import { canvas, rng, softField, soften } from '../terrainPaint.js';
import { Skin, openWalls, puff, swells, cloudLight, smooth } from './cloudParts.js';

const TOP = '#ffe3d0', ROLL = '#ffd0b4', GLOW = '#f6b0b8';
// Long soft strokes that swell and thin out, the way wind draws a cloud. They bend, so no stroke runs straight across the tile
function streaks(S, base, cols, seed, n, wide, blur, turn = 0) {
  return canvas(S, S, (g) => { g.fillStyle = base; g.fillRect(0, 0, S, S); const R = rng(seed); g.lineCap = 'round';
    for (let i = 0; i < n; i++) { const x = R() * S, y = R() * S, l = S * (0.2 + 0.3 * R()), w = wide * (0.5 + R()), a = turn ? R() * turn : (R() - 0.5) * 0.16, bow = (R() - 0.5) * l * 0.5, col = cols[(R() * cols.length) | 0];
      for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) { g.save(); g.translate(x + ox, y + oy); g.rotate(a); g.fillStyle = col; g.beginPath(); g.moveTo(-l, 0); g.quadraticCurveTo(0, bow - w, l, 0); g.quadraticCurveTo(0, bow + w, -l, 0); g.fill(); g.restore(); } }
    soften(g, S, S, blur); });
}
const ground = () => streaks(512, TOP, ['rgba(255,243,226,0.8)', 'rgba(251,203,196,0.45)', 'rgba(236,196,220,0.32)', 'rgba(255,238,214,0.7)'], 19, 30, 74, 13, 6.28);
const roll = () => streaks(512, '#f8f2f4', ['rgba(255,255,255,0.8)', 'rgba(238,212,232,0.45)', 'rgba(255,246,226,0.6)'], 27, 30, 22, 7);
// Evening from top to bottom, over and over: gold, coral, rose, violet, each running into the next
function dusk(plain = false) {
  return canvas(plain ? 8 : 512, 1024, (g, S, H) => {
    const tones = ['#ffdca0', '#ffc59c', '#ffb0a4', '#f6a4bf', '#dba6dc', '#bfa9e8', '#e0a8d8', '#fcb0b2', '#ffcf9e'], R = rng(35), at = []; let y = 0; for (const t of [...tones, ...tones.slice(1, -1)]) { at.push([y, t]); y += 0.7 + 0.7 * R(); }
    const sky = g.createLinearGradient(0, 0, 0, H); for (const [v, t] of at) sky.addColorStop(v / y, t); sky.addColorStop(1, tones[0]);
    for (let x = 0; x < S; x += 2) { const k = plain ? 0 : Math.sin(x / S * 6.2832) * 16 + Math.sin(x / S * 12.566 + 1) * 7; for (const o of [-H, 0, H]) { g.save(); g.translate(0, o + k); g.fillStyle = sky; g.fillRect(x, 0, 2, H); g.restore(); } }
    if (plain) return;
    for (let i = 0; i < 46; i++) { const x = R() * S, v = R() * H, l = 70 + R() * 150, w = 3 + R() * 7; g.fillStyle = R() < 0.6 ? 'rgba(255,238,206,0.5)' : 'rgba(196,120,190,0.25)'; for (const ox of [-S, 0, S]) for (const oy of [-H, 0, H]) { g.beginPath(); g.moveTo(x + ox - l, v + oy); g.quadraticCurveTo(x + ox, v + oy - w * 1.6, x + ox + l, v + oy); g.quadraticCurveTo(x + ox, v + oy + w * 0.6, x + ox - l, v + oy); g.fill(); } }
    soften(g, S, H, 2.5);
  });
}
const under = () => canvas(512, 512, (g, S) => { g.fillStyle = '#808080'; g.fillRect(0, 0, S, S); softField(g, S, 41, 60, 40, 95, ['#988e8c', '#706a78', '#9c9490'], '40'); });
const LIGHT = cloudLight('Sunset', [1.62, 1.3, 1.7], [1.62, 1.42, 1.5], [1.0, 0.86, 0.62], 0.42), SHADE = [0.45, 1.05, 0.6], tint = { warm: [1.03, 1.0, 0.95], cool: [0.98, 0.94, 1.03] };
const smoothWalls = (q) => { const { blocks, body, base, materials } = q, W = new Skin(); puff(W, openWalls(body, blocks), { field: swells([3.4, 1.7, 3.4], 3, 7), out: 0.16, back: 0.16, head: 0.5, foot: 0.45, round: 0.7, base, band: 16, soft: 0.3, shade: (h, up) => 0.84 + 0.14 * smooth(h * 1.3) + 0.06 * smooth((up + 0.6) / 1.1) }); return W.mesh(materials.side(), 'cloud-side'); };

// Rolls: each wall in bands, every band a round bolster of its own colour, some further out than others. Bands are counted down from the highest ground, so blocks that join share them
const ROLLS = [[0.95, 0.12, '#ffdcb4'], [0.78, -0.06, '#ffcabf'], [1.1, 0.16, '#fcbfd0'], [0.72, -0.05, '#dac2ee'], [0.98, 0.08, '#ffd0b4'], [0.84, 0.0, '#f8bcd6']];
function rolls(q) {
  const { blocks, body, base, materials } = q, walls = openWalls(body, blocks), top = Math.max(...body.map((b) => b.hi[1])), field = swells([3.2, 0.9, 3.2], 3, 7), by = new Map(), cuts = [...new Set(walls.flatMap((w) => [w.t0, w.t1]))].filter((y) => y < top - 0.01); let y1 = top, i = 0;
  const floor = Math.min(...cuts); while (y1 > floor + 0.01) { const [th, out, col] = ROLLS[i++ % ROLLS.length]; let y0 = y1 - th; const near = cuts.filter((y) => Math.abs(y - y0) < 0.35 && y1 - y > 0.3).sort((a, b) => a - b)[0]; if (near !== undefined) y0 = near; if (y0 < floor + 0.35) y0 = floor;
    const band = walls.map((w) => ({ ...w, y0: Math.max(w.y0, y0 - (y0 > floor ? 0.13 : 0)), y1: Math.min(w.y1, y1 + (i > 1 ? 0.13 : 0)) })).filter((w) => w.y1 - w.y0 > 0.1 && y1 > w.t0 + 0.02 && y0 < w.t1 - 0.02); if (!by.has(col)) by.set(col, new Skin());
    puff(by.get(col), band, { field, out: 0.1 + out, back: 0.22 - out, head: 0.6, foot: 0.6, most: 0.48, round: 0.75, base, soft: 0.1, grid: 0.4, arc: [[90, 68, 48, 30, 14], [14, 30, 48, 68, 88]], shade: (h, up) => 0.8 + 0.26 * smooth((up + 0.95) / 1.5) }); y1 = y0; }
  return [...by].map(([col, W]) => W.mesh(materials.side(col), 'cloud-side')).filter(Boolean);
}

export default {
  id: 'cloud_sunset', label: 'Cloud: Sunset', words: { cover: 'Cloud top', earth: 'Cloud' },
  design: { cover: TOP, earth: { v1: GLOW, v2: ROLL } },
  shape: { overhang: 0.17, capT: 0.56, capR: 0.6, capBevel: 0.27, bodyR: 0.44, bodyBevel: 0.14 },
  lipShade: 0.7, sideTop: 1.04, sideBottom: 0.86,
  cover: { paint: ground, patch: 6, tint: { ...tint, soft: [0.2, 0.8] }, glow: 0x1c0e0a, material: { finish: LIGHT, shade: SHADE } },
  sides: { inset: 0.3, tint: { ...tint, freq: [1 / 8, 1 / 3, 1 / 8] }, glow: 0x260f14, grain: under, material: { finish: LIGHT, shade: SHADE },
    v1: { paint: () => dusk(), plain: () => dusk(true) },
    v2: { paint: roll, layers: [[999, 0.38, '#ffd0b4']] } },
  vary: { label: 'Cloud', v2: { label: 'Rolls', shape: { bodyR: 0.7 }, sides: { inset: 0.38 }, dress: rolls }, v1: { label: 'Glow', dress: smoothWalls } },
};
