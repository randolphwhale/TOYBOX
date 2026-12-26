// Shared helpers for the painted textures of terrain (terrainStyles/*.js). Every painting tiles.
import * as THREE from 'three';
export const canvas = (w, h, fn) => { if (typeof document === 'undefined') return null; const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d'), w, h); return c; };
export const canvasTexture = (cv) => { if (!cv) return null; const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
export const rng = (s) => () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
// soft, broad blotches: low-frequency only, no speckle
export function softField(g, S, seed, n, rMin, rMax, cols, alpha) {
  const R = rng(seed);
  for (let i = 0; i < n; i++) {
    const x = R() * S, y = R() * S, r = rMin + R() * (rMax - rMin), c = cols[(R() * cols.length) | 0];
    for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) {
      const gr = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r);
      gr.addColorStop(0, c + alpha); gr.addColorStop(1, c + '00');
      g.fillStyle = gr; g.fillRect(x + ox - r, y + oy - r, r * 2, r * 2);
    }
  }
}
// Soften a finished tile, its joins included
export function soften(g, w, h, px) {
  const big = canvas(w * 3, h * 3, (q) => { for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) q.drawImage(g.canvas, a * w, b * h); });
  g.filter = `blur(${px}px)`; g.drawImage(big, w, h, w, h, 0, 0, w, h); g.filter = 'none';
}
