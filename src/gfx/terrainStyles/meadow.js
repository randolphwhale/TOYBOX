// Meadow: rolling grass on warm earth. The baseline every other style is measured against (approved by w, 2026-12-22 to 25).
import * as THREE from 'three';
import { canvas, rng, softField } from '../terrainPaint.js';

// Grass microtexture: many thin soft strands; colour drifts slowly between a warm and a cool green (tileable, no dark "dirty" marks)
export function grassTop(o) {
  return canvas(512, 512, (g, S) => {
    g.fillStyle = o.base; g.fillRect(0, 0, S, S);
    if (o.sheen) softField(g, S, 3, 14, 70, 150, o.sheen.cols, o.sheen.a);
    const R = rng(o.seed || 11), W = new THREE.Color(o.warm), Cc = new THREE.Color(o.cool), tmp = new THREE.Color(); g.lineCap = 'round';
    for (let k = 0; k < o.n; k++) {
      const x = R() * S, y = R() * S, u = x / S * 6.2832, v = y / S * 6.2832;
      const drift = R(); // fine-scale only: broad hue drift comes from world noise in the shader (terrainMaterial)
      tmp.copy(Cc).lerp(W, drift).offsetHSL(0, 0, (R() - 0.35) * o.light);
      const a = -Math.PI / 2 + (R() - 0.5) * o.spread, l = o.l[0] + R() * (o.l[1] - o.l[0]);
      g.strokeStyle = `rgba(${(tmp.r * 255) | 0},${(tmp.g * 255) | 0},${(tmp.b * 255) | 0},${o.a})`; g.lineWidth = o.w[0] + R() * (o.w[1] - o.w[0]);
      const dx = Math.cos(a) * l, dy = Math.sin(a) * l, bend = (R() - 0.5) * l * 0.3;
      for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) { const X = x + ox, Y = y + oy; if (X < -24 || X > S + 24 || Y < -24 || Y > S + 24) continue; g.beginPath(); g.moveTo(X, Y); g.quadraticCurveTo(X + dx / 2 + bend, Y + dy / 2, X + dx, Y + dy); g.stroke(); }
    }
    if (o.blur) { const big = canvas(S * 3, S * 3, (h) => { for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) h.drawImage(g.canvas, a * S, b * S); }); g.filter = `blur(${o.blur}px)`; g.drawImage(big, S, S, S, S, 0, 0, S, S); g.filter = 'none'; }
  });
}
const GRASS = { base: '#35bd2d', warm: '#a2e44d', cool: '#28ba66', n: 22000, w: [0.9, 1.45], l: [6, 12], a: 0.19, light: 0.17, spread: 0.88, blur: 0.5 };
// Version 1 (3D Land-like): warm golden earth, many thin near-level bands of close tone, soft edges, fine horizontal streaks,
// broad darker stretches. Tiles both ways at K.texM metres.
// plain: only its layers, level and without streaks: what shows where the earth is cut flat (terrainMaterial's `cut`)
function sideV1(plain = false) {
  return canvas(plain ? 8 : 256, 1024, (g, S, SH) => {
    const R = rng(21); g.fillStyle = '#d69a3c'; g.fillRect(0, 0, S, SH);
    const tones = ['#dca444', '#cf9238', '#d99f40', '#c98c36', '#e0aa4a', '#d3963a', '#d7a046', '#cb8f37'];
    let y = 0; const bands = []; while (y < SH) { const hh = (7 + R() * 16) * 1.4; bands.push([y, hh]); y += hh; } const sc = SH / y;
    let prev = -1; for (const [y0, hh] of bands) { let c; do { c = (R() * tones.length) | 0; } while (c === prev); prev = c; const Y = y0 * sc, H = hh * sc, ph = R() * 6.28, amp = 0.6 + R() * 1.2;
      if (plain) { g.fillStyle = tones[c]; g.fillRect(0, Y, S, H + 2); continue; }
      g.fillStyle = tones[c]; g.beginPath(); g.moveTo(0, Y + H + 2); for (let x = 0; x <= S; x += 4) g.lineTo(x, Y + Math.sin(x / S * 6.2832 + ph) * amp); g.lineTo(S, Y + H + 2); g.closePath(); g.fill(); }
    // fine horizontal streaks
    for (let i = 0; i < 1040 && !plain; i++) { const x = R() * S, yy = R() * SH, l = 20 + R() * 70; g.strokeStyle = R() < 0.5 ? 'rgba(255,220,140,0.10)' : 'rgba(120,70,20,0.10)'; g.lineWidth = 1; for (const ox of [-S, 0, S]) { g.beginPath(); g.moveTo(x + ox, yy); g.lineTo(x + ox + l, yy + (R() - 0.5)); g.stroke(); } }
    // soften band edges (tile-aware)
    const big = canvas(S * 3, SH * 3, (h) => { for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) h.drawImage(g.canvas, a * S, b * SH); });
    g.filter = 'blur(1.2px)'; g.drawImage(big, S, SH, S, SH, 0, 0, S, SH); g.filter = 'none';
  });
}
// Bare earth cut flat, for every side look: soft uneven patches and a few smooth crumbs, with no direction, so it never reads as wood
// grain. Mid grey changes nothing; lighter and darker shift the layer's own colour (terrainMaterial's `cut`).
function earthGrain() {
  return canvas(512, 512, (g, S) => {
    g.fillStyle = '#808080'; g.fillRect(0, 0, S, S);
    softField(g, S, 41, 90, 26, 74, ['#a89a88', '#665c58', '#988c80', '#706866'], '38');
    softField(g, S, 43, 150, 7, 17, ['#b4a692', '#5e5450'], '4c');
    const R = rng(47); for (let i = 0; i < 26; i++) { const x = R() * S, y = R() * S, r = 3.5 + R() * 5, k = 0.65 + R() * 0.3, a = R() * 3.14; // crumbs: a soft shade below, a lit cap above
      for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) { g.fillStyle = 'rgba(70,56,48,0.30)'; g.beginPath(); g.ellipse(x + ox + 1.2, y + oy + 1.8, r, r * k, a, 0, 6.2832); g.fill(); g.fillStyle = 'rgba(176,162,144,0.62)'; g.beginPath(); g.ellipse(x + ox, y + oy, r * 0.9, r * k * 0.88, a, 0, 6.2832); g.fill(); } }
    const big = canvas(S * 3, S * 3, (h) => { for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) h.drawImage(g.canvas, a * S, b * S); });
    g.filter = 'blur(1px)'; g.drawImage(big, S, S, S, S, 0, 0, S, S); g.filter = 'none';
  });
}
// Version 2 (shape): quiet painting; the interest comes from chunky layers that step in and out in the model.
function sideV2() {
  return canvas(256, 256, (g, S) => {
    const R = rng(31); g.fillStyle = '#ffffff'; g.fillRect(0, 0, S, S);
    for (let i = 0; i < 160; i++) { const x = R() * S, yy = R() * S, l = 30 + R() * 80; g.strokeStyle = R() < 0.5 ? 'rgba(255,255,255,0.5)' : 'rgba(150,120,90,0.10)'; g.lineWidth = 1.2; for (const ox of [-S, 0, S]) { g.beginPath(); g.moveTo(x + ox, yy); g.lineTo(x + ox + l, yy); g.stroke(); } }
    const big = canvas(S * 3, S * 3, (h) => { for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) h.drawImage(g.canvas, a * S, b * S); });
    g.filter = 'blur(1px)'; g.drawImage(big, S, S, S, S, 0, 0, S, S); g.filter = 'none';
  });
}
const LAYERS = [ // from the top of the earth down: [thickness m, inset m, colour]; 1.4x taller since w asked for less tight layers. Few thick layers of uneven height,
  // close tones, steps deep and round enough that the shade under each reads as a soft band, not a hairline, with the pixel look on.
  [1.55, 0.0, '#c88c46'], [1.05, 0.11, '#d39b52'], [1.95, 0.03, '#bd8240'], [1.25, 0.13, '#cc934b'], [1.75, 0.05, '#c48843'],
];

// The large light and dark patches on top of the ground: PATCH metres across. w, 2026-12-24: the older, smaller and stronger ones looked "like a cow's spots".
const PATCH = 3.75;

export default {
  id: 'meadow', label: 'Meadow', words: { cover: 'Grass', earth: 'Earth' },
  design: { cover: GRASS.base, earth: { v1: '#d69a3c', v2: '#c88c46' } },
  lipShade: 0.62, sideTop: 1.05, sideBottom: 0.78,
  cover: { paint: () => grassTop(GRASS), patch: PATCH, tint: { warm: [1.155, 1.0375, 0.9625], cool: [0.885, 0.9625, 1.0375], soft: [0.22, 0.78] }, material: { sheen: 1 } },
  sides: {
    tint: { warm: [1.04, 1.0, 0.94], cool: [0.84, 0.8, 0.78], freq: [1 / 7, 1 / 1.6, 1 / 7] },
    glow: 0x3c2410, // a little self-light: earth sides facing away from the sun stay warm, not muddy
    grain: earthGrain,
    v1: { paint: () => sideV1(), plain: () => sideV1(true) },
    v2: { paint: sideV2, layers: LAYERS },
  },
};
