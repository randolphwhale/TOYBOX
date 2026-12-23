// The spell scroll: one pickup family for every spell. A painted paper sheet with a silk back, wound on two turned rollers.
//
//   const g = scroll({ id: 'gust', school: 'tempest', type: 'bolt' })      the pickup, about 1 m tall, origin on the floor
//     id      picks the drawing in EMBLEMS. A spell with none gets fallback(): its school's mark, large, with its type beside it
//     emblem  another drawing's id, or a function (g) => {...}. An inline function needs its own `id`, which names the cached picture
//     school  ember rime tempest tide grove dawn dusk clockwork: the silk's colour, and the mark on the upper roll
//     type    bolt zone ward move shape summon charm trick: the mark on the lower roll
//     face    'spell' | 'school' (only the school and type show) | 'mystery' (rolled shut, tied and sealed; it opens when collected)
//     color   the spell's own colour, for the fallback only.   size: 'full' | 'mini' (132 triangles, 1 draw, origin in its middle)
//   idle(g, t)                       bob, spin and breathe     collect(g, t, { face, from })   snap shut, leap, unroll, vanish (COLLECT seconds)
//   setOpen(g, 0..1)                 roll it by hand           joints in g.userData.J: spin > body > top, bottom, seal; and halo
//   export default spellPiece({ id, label, school, type })     a whole piece module in one line
//
// TO ADD A SPELL (moving a legacy one over): take school and type from SPELL_META in systems/spells.js, make its module with spellPiece(),
// and add EMBLEMS[id]: a drawing in a 100 x 100 box, y down as in SVG, within about 5..95. Use body() for solid shapes (it gives the
// family's outline, light and shade), rope() for lines, flat() for patches inside. One big idea, 2 or 3 colours, an outline unlike the others'.
// Look at it in the view 'The whole family' of pieces/spell_fireball.js, also shrunk to 40 pixels.
import * as K from '../kit.js';
const { THREE, V3, TAU, clamp, mix, sstep } = K;

// ===================================================================
// 1. Paint box. Everything is drawn in a 100 x 100 box, y down, like SVG
// ===================================================================
const INK = '#4a2030'; // the family's one deep ink; every outline leans towards it
const rgb = (c) => { const n = parseInt(c.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
const css = (a) => '#' + a.map((x) => Math.round(clamp(x, 0, 255)).toString(16).padStart(2, '0')).join('');
export const blend = (a, b, t) => { const A = rgb(a), B = rgb(b); return css(A.map((x, i) => mix(x, B[i], t))); };
const mul = (a, b) => { const A = rgb(a), B = rgb(b); return css(A.map((x, i) => x * B[i] / 255)); };
// the shades of one colour: light, itself, shade, outline. Shade turns towards violet, light towards warm white
export const lit = (c) => blend(c, '#fffbe0', 0.5), dim = (c) => mul(c, '#c98fb8'), deep = (c) => blend(mul(c, '#a05a86'), INK, 0.3);
const P2 = (d) => (d instanceof Path2D ? d : new Path2D(d));
const LINE = 6.5;

// a solid shape: outline, light from the upper left, shade on the lower right
export function body(g, d, color, { line = LINE, ink = deep(color), cut = 1, top = blend(color, '#fff2a0', 0.16) } = {}) {
  const p = P2(d);
  if (line) { g.strokeStyle = ink; g.lineWidth = line; g.lineJoin = g.lineCap = 'round'; g.stroke(p); }
  g.save(); g.clip(p); g.fillStyle = dim(color); g.fillRect(-20, -20, 140, 140);
  g.translate(-2.6 * cut, -3.2 * cut); g.fillStyle = lit(color); g.fill(p); g.clip(p);
  g.translate(4.4 * cut, 5.4 * cut); const q = g.createLinearGradient(0, 0, 0, 100); q.addColorStop(0, top); q.addColorStop(1, color); g.fillStyle = q; g.fill(p); g.restore();
}
// a flat patch inside a body
export const flat = (g, d, color) => { g.fillStyle = color; g.fill(P2(d)); };
// a fat line with an outline (wind, coils)
export function rope(g, d, color, w = 9, { ink = deep(color), line = LINE } = {}) {
  const p = P2(d); g.lineJoin = g.lineCap = 'round'; g.strokeStyle = ink; g.lineWidth = w + line; g.stroke(p); g.strokeStyle = dim(color); g.lineWidth = w; g.stroke(p);
  g.save(); g.translate(-0.7, -1); g.strokeStyle = color; g.lineWidth = w * 0.76; g.stroke(p); g.translate(-0.7, -1.2); g.strokeStyle = lit(color); g.lineWidth = w * 0.24; g.stroke(p); g.restore();
}
export const dot = (x, y, rx, ry = rx, a = 0) => { const p = new Path2D(); p.ellipse(x, y, rx, ry, a, 0, TAU); return p; };
export const polyPath = (pts) => 'M' + pts.map((q) => q.map((x) => +x.toFixed(2)).join(' ')).join('L') + 'Z';
// a rounded star: n points, outer and inner radius
export const starPath = (x, y, R, r, n = 5, a0 = -Math.PI / 2, soft = 0.2) => {
  const v = Array.from({ length: n * 2 }, (_, i) => { const a = a0 + i * Math.PI / n, q = i % 2 ? r : R; return [x + Math.cos(a) * q, y + Math.sin(a) * q]; }), p = new Path2D(), m = v.length;
  v.forEach((b, i) => { const a = v[(i + m - 1) % m], c = v[(i + 1) % m], k = i % 2 ? soft * 0.5 : soft, s = [mix(b[0], a[0], k), mix(b[1], a[1], k)], e = [mix(b[0], c[0], k), mix(b[1], c[1], k)]; i ? p.lineTo(...s) : p.moveTo(...s); p.quadraticCurveTo(...b, ...e); }); p.closePath(); return p;
};
const shine = (g, x, y, rx, ry, a = -0.6, al = 0.9) => { g.save(); g.globalAlpha = al; g.fillStyle = '#ffffff'; g.fill(dot(x, y, rx, ry, a)); g.restore(); };
const turned2 = (g, a, fn, s = 1, x = 50, y = 50) => { g.save(); g.translate(x, y); g.rotate(a); g.scale(s, s); g.translate(-50, -50); fn(); g.restore(); };
const eyes = (g, x, y, gap, rx, ry) => { for (const s of [-1, 1]) { flat(g, dot(x + s * gap, y, rx, ry), '#2b1a2e'); flat(g, dot(x + s * gap - rx * 0.2, y - ry * 0.38, rx * 0.42, ry * 0.36), '#ffffff'); } };
function soap(g, x, y, r, c) { // a bubble with room for something inside: soapFront() goes on top
  const p = dot(x, y, r); g.strokeStyle = deep(c); g.lineWidth = LINE; g.stroke(p); const q = g.createRadialGradient(x, y, r * 0.45, x, y, r); q.addColorStop(0, blend(c, '#ffffff', 0.82)); q.addColorStop(0.7, blend(c, '#ffffff', 0.55)); q.addColorStop(1, c); g.fillStyle = q; g.fill(p);
}
function soapFront(g, x, y, r) {
  g.lineCap = 'round'; g.strokeStyle = '#ffffff'; g.lineWidth = r * 0.15; g.beginPath(); g.arc(x, y, r * 0.8, 3.45, 4.35); g.stroke(); g.beginPath(); g.arc(x, y, r * 0.8, 4.68, 4.72); g.stroke(); g.globalAlpha = 0.6; g.lineWidth = r * 0.1; g.beginPath(); g.arc(x, y, r * 0.82, 0.35, 1.05); g.stroke(); g.globalAlpha = 1;
}

// ===================================================================
// 2. Emblems, one per spell. (g) => draw inside about 5..95
// ===================================================================
export const EMBLEMS = {
  fireball(g) {
    body(g, 'M50 95C25 95 11 79 12 58C13 44 21 36 24 23C31 28 34 34 35 41C42 31 45 19 41 5C61 12 70 25 71 39C75 35 77 30 76 23C86 34 90 46 89 59C88 81 74 95 50 95Z', '#ff5a22');
    flat(g, 'M50 90C33 90 23 79 25 65C26 56 33 51 35 44C41 48 44 52 45 57C50 51 53 43 51 33C64 41 74 53 75 67C75 81 65 90 50 90Z', '#ffa51f');
    flat(g, 'M50 87C38 87 32 79 33 71C35 63 42 62 47 52C57 58 66 63 67 73C67 82 60 87 50 87Z', '#ffe04a'); flat(g, dot(50, 76, 9.5, 8), '#fffbe0');
  },
  ice_bolt(g) {
    const shard = (s, x, y, a) => turned2(g, a, () => {
      const c = '#58c4f5', all = 'M50 0L69 25L65 71L50 100L35 71L31 25Z'; g.strokeStyle = deep('#3aa0e8'); g.lineWidth = LINE / s; g.lineJoin = 'round'; g.stroke(P2(all)); flat(g, all, c);
      flat(g, 'M50 0L57 28L69 25Z', '#8fe0ff'); flat(g, 'M50 0L43 28L31 25Z', '#ffffff'); flat(g, 'M50 0L57 28L43 28Z', '#c9f3ff'); flat(g, 'M31 25L43 28L43 70L35 71Z', '#a6e8ff'); flat(g, 'M43 28L57 28L57 70L43 70Z', '#6fd2fb');
      flat(g, 'M57 28L69 25L65 71L57 70Z', '#3b9fe6'); flat(g, 'M57 70L65 71L50 100Z', '#2f7fd0'); flat(g, 'M43 70L57 70L50 100Z', '#4fb0ee'); flat(g, 'M35 71L43 70L50 100Z', '#8adcff'); flat(g, 'M46 34L50 34L50 60L46 52Z', '#ffffff');
    }, s, x, y);
    shard(0.42, 27, 32, 0.78); shard(0.42, 70, 73, 0.78); shard(0.94, 51, 50, 0.78);
  },
  chain_lightning(g) {
    const bolt = (s, x, y, a, c) => turned2(g, a, () => { body(g, 'M60 2L20 55L43 55L32 98L82 40L57 40L76 2Z', c, { line: LINE / s, cut: 0.9 / s }); }, s, x, y);
    bolt(0.46, 80, 27, 0.25, '#ffb21c'); bolt(0.46, 20, 73, 0.05, '#ffb21c'); bolt(0.93, 51, 50, 0.1, '#ffdc1f');
  },
  heal(g) {
    body(g, 'M50 92C21 71 6 53 6 34C6 18 17 8 30 8C39 8 46 13 50 21C54 13 61 8 70 8C83 8 94 18 94 34C94 53 79 71 50 92Z', '#ff4a72');
    const plus = 'M42.5 26H57.5V39.5H71V54.5H57.5V68H42.5V54.5H29V39.5H42.5Z'; g.lineJoin = 'round'; g.save(); g.translate(1.6, 2.4); g.strokeStyle = '#b3184f'; g.lineWidth = 5; g.stroke(P2(plus)); flat(g, plus, '#b3184f'); g.restore(); g.strokeStyle = '#fff8e4'; g.lineWidth = 5; g.stroke(P2(plus)); flat(g, plus, '#fff8e4');
    shine(g, 21, 24, 7, 4.2, -0.8);
  },
  shield_bubble(g) {
    soap(g, 50, 50, 44, '#5aa6f5'); // the rim turns through the colours of the cast: blue, violet, pink, gold
    const rim = ['#5aa2ff', '#8f7bff', '#e27cf0', '#ff7fb6', '#ffb27a', '#ffd76a', '#8fdcc8', '#5cc4ff']; g.save(); g.lineCap = 'butt';
    for (const [w, r, al] of [[14, 37, 0.62], [6.500, 40.800, 0]]) { g.lineWidth = w; for (let i = 0; i < 64; i++) { const k = i / 64 * 8, j = Math.floor(k), a = i / 64 * TAU - 2.5; g.strokeStyle = blend(blend(rim[j], rim[(j + 1) % 8], k - j), '#e8f4ff', al); g.beginPath(); g.arc(50, 50, r, a, a + TAU / 64 + 0.03); g.stroke(); } } g.restore();
    g.save(); g.translate(54, 54.500); g.scale(0.82, 0.82); g.translate(-50, -50); body(g, 'M50 20C58 27 68 30 78 29C80 54 71 72 50 83C29 72 20 54 22 29C32 30 42 27 50 20Z', '#ffbd2a');
    body(g, 'M50 31C56 35.500 62 38 69 38C69 54 63 66 50 73C37 66 31 54 31 38C38 38 44 35.500 50 31Z', '#e8433c', { line: 0 });
    flat(g, 'M50 31C56 35.500 62 38 69 38C69 54 63 66 50 73Z', '#c02a3c'); g.restore();
    g.save(); g.lineCap = 'butt'; g.strokeStyle = '#ffffff'; g.lineWidth = 6.200; for (const r of [37, 29]) for (const a of [3.5, 3.9]) { g.beginPath(); g.arc(50, 50, r, a, a + 0.33); g.stroke(); } // a four-pane window, as in the cast
    g.globalAlpha = 0.75; g.lineWidth = 4; g.beginPath(); g.arc(50, 50, 38, 0.5, 1.05); g.stroke(); g.restore();
  },
  blink(g) {
    const c = '#9a55f0', gold = '#ffd23c';
    turned2(g, 0.1, () => { body(g, dot(35, 50, 28, 46), c); flat(g, dot(36.500, 50.500, 18, 35), '#5a2ab4'); flat(g, dot(38.500, 51, 14, 30), '#3d1a86'); flat(g, dot(41, 51.500, 9.500, 24), '#26104f'); });
    body(g, 'M42 39H61V21L96 50L61 79V61H42C37 60 37 40 42 39Z', gold);
  },
  levitate(g) {
    flat(g, dot(50, 93, 30, 5), '#c7a0c8');
    body(g, 'M30 6H61C64 6 65 9 64 12L63 31C76 33 87 39 87 52V60H28V12Z', '#e2703a'); body(g, 'M27 4H64C68 4 68 18 64 18H27C23 18 23 4 27 4Z', '#fff0cf', { ink: deep('#e2a070') });
    body(g, 'M20 84C5 84 2 65 16 61C16 48 34 45 40 54C46 44 64 45 67 56C78 50 96 58 92 71C91 79 85 84 77 84Z', '#ffffff', { ink: '#5a5f9e', top: '#ffffff' });
    flat(g, 'M20 84C10 84 5 76 8 69C18 78 34 70 42 74C52 79 60 72 70 74C80 77 88 74 92 70C91 79 85 84 77 84Z', '#c4d6f8');
  },
  gust(g) {
    const c = '#4fdca4'; rope(g, 'M12 37H48C65 37 67 12 50 12C39 12 37 25 46 27', c, 9.500); rope(g, 'M20 76H56C73 76 73 96 58 94C49 93 49 86 53 84', c, 9.500); rope(g, 'M7 56.500H76C97 56.500 97 27 78 28C66 29 66 42 75 43', c, 9.500);
  },
  quake(g) {
    flat(g, 'M36 40H64V94H36Z', '#ff7a1f'); flat(g, 'M44 44H56V94H44Z', '#ffe04a');
    const L = 'M5 54L36 41L46 55L39 67L47 79L42 95L9 88Z', R = 'M95 54L66 41L56 55L63 67L54 79L58 95L91 88Z'; body(g, L, '#a9622f'); body(g, R, '#a9622f');
    flat(g, 'M5 54L36 41L46 55L41 63.500L22 62Z', '#e9a45c'); flat(g, 'M95 54L66 41L56 55L61 63.500L78 62Z', '#e9a45c');
    body(g, 'M39 12L55 6L65 16L60 30L45 32L36 23Z', '#b9713a', { cut: 0.8 }); flat(g, 'M41 13.500L54 9L60 16L47 20Z', '#eeb06a');
    body(g, 'M14 21L25 18L30 27L23 35L13 31Z', '#b9713a', { cut: 0.6 }); body(g, 'M75 20L87 19L89 31L79 35L72 28Z', '#b9713a', { cut: 0.6 });
  },
  time_slow(g) {
    const c = '#37c2ae'; rope(g, 'M10 58L7 34', c, 5.500); rope(g, 'M20 58L24 35', c, 5.500);
    body(g, 'M3 62C3 50 24 47 29 58C34 72 48 74 62 75C78 76 95 79 96 88C96 93 92 94 86 94H34C14 94 4 80 3 62Z', c);
    flat(g, dot(7, 32, 5.500, 6), '#2b1a2e'); flat(g, dot(24.500, 33, 5.500, 6), '#2b1a2e'); flat(g, dot(5.500, 30, 2, 2.200), '#ffffff'); flat(g, dot(23, 31, 2, 2.200), '#ffffff');
    g.strokeStyle = deep(c); g.lineWidth = 3; g.lineCap = 'round'; g.beginPath(); g.arc(12, 68, 6, 1.1, 2.5); g.stroke();
    body(g, dot(61, 43, 35), '#ffb32c'); flat(g, dot(61.500, 43.500, 25.500), '#c9771c'); flat(g, dot(62, 44.500, 24.500), '#fff6da');
    g.strokeStyle = '#d99a3c'; g.lineWidth = 4; for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; g.beginPath(); g.moveTo(62 + Math.cos(a) * 17.500, 44.500 + Math.sin(a) * 17.500); g.lineTo(62 + Math.cos(a) * 20.500, 44.500 + Math.sin(a) * 20.500); g.stroke(); }
    g.strokeStyle = '#3a2140'; g.lineWidth = 5.500; g.lineJoin = 'round'; g.beginPath(); g.moveTo(62, 28); g.lineTo(62, 45); g.lineTo(73, 52); g.stroke();
  },
  summon_sprite(g) {
    for (const s of [1, -1]) { g.save(); if (s < 0) { g.translate(100, 0); g.scale(-1, 1); } body(g, 'M34 50C26 24 6 14 4 30C2 44 14 56 34 58Z', '#a6ecff'); body(g, 'M34 60C20 58 8 66 13 76C18 85 32 78 38 68Z', '#a6ecff'); g.restore(); }
    rope(g, 'M50 34C49 24 52 19 58 17', '#ffb21c', 5); body(g, dot(61, 14, 8), '#ff8a3a');
    body(g, 'M50 32C68 32 78 44 78 59C78 77 66 87 50 94C34 87 22 77 22 59C22 44 32 32 50 32Z', '#ffd52e'); flat(g, dot(50, 62, 20, 19), '#ffe979');
    eyes(g, 50, 58, 10, 4.600, 7); flat(g, dot(32.500, 69, 4.500, 3), '#ff9a5c'); flat(g, dot(67.500, 69, 4.500, 3), '#ff9a5c'); g.strokeStyle = '#7a2a20'; g.lineWidth = 3; g.lineCap = 'round'; g.beginPath(); g.arc(50, 67, 5, 0.3, 2.85); g.stroke();
  },
  star_rain(g) {
    const fall = (x, y, r, l) => { const k = 0.72; body(g, `M${x - r * 0.62} ${y - r * 0.5}L${x + l} ${y - l * 1.15}L${x + r * 0.62} ${y + r * 0.45}Z`, '#ff8a2e', { cut: 0.7 }); body(g, starPath(x, y, r, r * 0.52, 5, -Math.PI / 2 - 0.25, 0.24), '#ffd91f', { cut: r > 20 ? 1 : 0.6 }); return k; };
    fall(20, 32, 14, 21); fall(80, 71, 14, 16); fall(42, 63, 32, 50); shine(g, 32, 55, 5, 2.800, -0.7);
  },
  bubble_trap(g) {
    for (const [x, y, q] of [[84, 15, 10], [95, 39, 4.500], [66, 5, 4]]) body(g, dot(x, y, q), '#8ae6e0', { ink: deep('#2fb9c4'), cut: 0.7 }); shine(g, 81, 12, 3, 2.200);
    soap(g, 46, 55, 40, '#3fd0cf'); g.save(); g.translate(-2, 0);
    for (const s of [-1, 1]) { rope(g, `M${48 + s * 12} 76L${48 + s * 15} 84`, '#ff9a3a', 5, { line: 7 }); rope(g, `M${48 + s * 7} 38C${48 + s * 9} 30 ${48 + s * 14} 28 ${48 + s * 17} 29`, '#8a4fd0', 3.500, { line: 6.500 }); }
    body(g, dot(48, 58, 24, 21.500), '#a564ee'); for (const s of [-1, 1]) { flat(g, dot(48 + s * 9.500, 54, 8, 9.500), '#ffffff'); flat(g, dot(48 + s * 8.500, 55, 3.600, 4.600), '#2b1a2e'); } flat(g, dot(48, 70, 4, 4.600), '#4a1a4e');
    g.restore(); soapFront(g, 46, 55, 40);
  },
  spring_leap(g) {
    const c = '#a9bbe0', back = '#5f6ea8'; for (const y of [84, 71, 58]) rope(g, `M73 ${y - 4}C60 ${y - 14} 40 ${y - 13} 27 ${y - 7}`, back, 6, { line: 7 });
    for (const y of [84, 71, 58]) rope(g, `M27 ${y - 7 + (y === 84 ? 4 : 0)}C38 ${y + 7} 62 ${y + 8} 73 ${y - 4}`, c, 7.500, { ink: '#3b3f78' });
    body(g, 'M22 84H78C83 84 83 95 78 95H22C17 95 17 84 22 84Z', '#ff9a2c'); body(g, 'M50 4L83 35H64V52H36V35H17Z', '#6fd12f');
  },
  treasure_magnet(g) {
    turned2(g, 0.0, () => {
      body(g, 'M7 30V55A43 40 0 0 0 93 55V30H65V54A15 14 0 0 1 35 54V30Z', '#f23b3f');
      body(g, 'M7 14H35V33H7Z', '#dfe6f5', { ink: '#4d4a78' }); body(g, 'M65 14H93V33H65Z', '#dfe6f5', { ink: '#4d4a78' });
    });
    body(g, dot(50, 24, 17), '#ffcb1f'); flat(g, dot(50, 24, 10.500), '#f0a010'); flat(g, dot(50.800, 25, 9.500), '#ffd94a'); shine(g, 24, 70, 8, 3.500, 0.9, 0.75);
  },
  sparkle_nova(g) {
    const ray = (a, R, w, c) => turned2(g, a, () => body(g, `M50 ${50 - R}L${50 + w} 48L50 60L${50 - w} 48Z`, c, { cut: 0.8 }));
    for (let i = 0; i < 8; i++) { const a = (i + 0.5) * Math.PI / 4; body(g, dot(50 + Math.sin(a) * 41, 50 - Math.cos(a) * 41, 4.500), '#ffcf2e', { line: 5, cut: 0.5 }); }
    for (let i = 0; i < 4; i++) ray((i + 0.5) * Math.PI / 2, 40, 12, '#9d5cff'); for (let i = 0; i < 4; i++) ray(i * Math.PI / 2, 48, 13, '#ff4fc0');
    body(g, dot(50, 50, 21), '#ff4fc0'); flat(g, starPath(50, 50, 24, 8.500, 4, -Math.PI / 2, 0.06), '#fff6cf');
  },
};

// ---------- marks: one plain shape each, for the rolls and for spells with no drawing yet
const RAYS = Array.from({ length: 8 }, (_, i) => { const a = i * Math.PI / 4, c = Math.cos(a), s = Math.sin(a), q = (r, w) => `${(50 + c * r - s * w).toFixed(1)} ${(50 + s * r + c * w).toFixed(1)}`; return `M${q(31, -8)}L${q(48, 0)}L${q(31, 8)}Z`; }).join('');
const FLAKE = Array.from({ length: 6 }, (_, i) => { const a = i * Math.PI / 3 - Math.PI / 2, q = (r, b) => `${(50 + Math.cos(a + b) * r).toFixed(1)} ${(50 + Math.sin(a + b) * r).toFixed(1)}`; return `M50 50L${q(44, 0)}M${q(39, 0.42)}L${q(25, 0)}L${q(39, -0.42)}`; }).join('');
export const MARKS = {
  ember: 'M50 96C26 96 13 80 14 60C15 45 23 37 26 24C33 29 36 35 37 41C44 31 47 19 43 5C62 13 71 26 72 40C76 36 77 31 77 25C86 35 88 47 87 60C86 81 74 96 50 96ZM50 86C61 86 66 78 64 70C62 63 55 60 52 50C44 58 36 63 36 73C36 81 42 86 50 86Z',
  rime: { stroke: FLAKE, w: 10 },
  tempest: 'M60 2L18 56H42L30 98L84 40H57L78 2Z',
  tide: 'M3 84C4 42 24 14 56 14C80 14 97 30 95 50C93 66 72 70 67 56C65 49 69 44 73 42C60 35 45 45 47 60C49 74 66 82 97 84Z',
  grove: 'M12 92C8 50 22 12 90 8C92 62 70 88 32 84L20 95ZM26 76L70 30L64 27L22 66Z',
  dawn: 'M50 24A26 26 0 1 0 50 76A26 26 0 1 0 50 24Z' + RAYS,
  dusk: 'M62 5C28 2 6 26 8 54C10 82 36 98 62 94C76 92 88 83 93 72C70 80 46 68 44 44C43 27 50 13 62 5Z',
  clockwork: 'M14 3H86V17H78C78 34 66 42 58 50C66 58 78 66 78 83H86V97H14V83H22C22 66 34 58 42 50C34 42 22 34 22 17H14Z',
  bolt: 'M4 38H50V16L96 50L50 84V62H4Z',
  zone: 'M50 18C22 18 2 32 2 50C2 68 22 82 50 82C78 82 98 68 98 50C98 32 78 18 50 18ZM50 31C71 31 85 40 85 50C85 60 71 69 50 69C29 69 15 60 15 50C15 40 29 31 50 31ZM50 41C40 41 33 45 33 50C33 55 40 59 50 59C60 59 67 55 67 50C67 45 60 41 50 41Z',
  ward: 'M50 4C62 13 76 17 91 16C94 53 82 82 50 97C18 82 6 53 9 16C24 17 38 13 50 4Z',
  move: 'M4 12H28L58 50L28 88H4L34 50ZM42 12H66L96 50L66 88H42L72 50Z',
  shape: 'M31 8H69V46H31ZM8 53H46V92H8ZM54 53H92V92H54Z',
  summon: 'M50 46C66 46 80 62 80 78C80 92 66 94 50 90C34 94 20 92 20 78C20 62 34 46 50 46ZM14 34a10 13 0 1 0 .1 0ZM86 34a10 13 0 1 0 .1 0ZM36 8a11 15 0 1 0 .1 0ZM64 8a11 15 0 1 0 .1 0Z',
  charm: 'M50 93C20 70 5 53 5 33C5 17 16 8 29 8C39 8 46 13 50 21C54 13 61 8 71 8C84 8 95 17 95 33C95 53 80 70 50 93Z',
  trick: 'M24 8H76L72 60C84 62 97 60 97 70C97 84 74 92 50 92C26 92 3 84 3 70C3 60 16 62 28 60Z',
};
export function mark(g, key, color) { const m = MARKS[key] || MARKS.bolt; if (m.stroke) { g.strokeStyle = color; g.lineWidth = m.w; g.lineCap = g.lineJoin = 'round'; g.stroke(P2(m.stroke)); } else { g.fillStyle = color; g.fill(P2(m), 'evenodd'); } }

// the 8 schools: the silk of the scroll, and the colour of the marks woven into it
export const SCHOOLS = {
  ember: { silk: '#e4481f', mark: '#ffe9b8' }, rime: { silk: '#7fd4f2', mark: '#ffffff' }, tempest: { silk: '#ffcf1a', mark: '#8a4a10' }, tide: { silk: '#2a7fe0', mark: '#e4f8ff' },
  grove: { silk: '#4f9f36', mark: '#f4ffc8' }, dawn: { silk: '#ef9270', mark: '#fff2c4' }, dusk: { silk: '#8148c8', mark: '#ffe0f4' }, clockwork: { silk: '#b3782f', mark: '#fff0c0' },
  mystery: { silk: '#4b3486', mark: '#ffd34a' },
};
// what a spell without its own drawing gets: its school's mark, large, on a round of its own colour, and its type below
export function fallback(g, { school = 'clockwork', type = null, color = null } = {}) {
  const S = SCHOOLS[school] || SCHOOLS.clockwork, c = color || S.silk;
  body(g, dot(50, 48, 42), c); g.save(); g.translate(50, 48); g.scale(0.54, 0.54); g.translate(-46, -45); mark(g, school, deep(c)); g.translate(-4, -5); mark(g, school, '#fff8e0'); g.restore();
  if (type) { body(g, dot(78, 78, 18), '#fff3d0', { ink: deep(c) }); g.save(); g.translate(78, 78); g.scale(0.22, 0.22); g.translate(-50, -50); mark(g, type, deep(c)); g.restore(); }
}

// ===================================================================
// 3. The picture: one 256 px atlas per scroll, holding everything it wears
// ===================================================================
const A = { // x, y, w, h in the atlas
  paper: [0, 0, 160, 170], top: [0, 172, 160, 41], bottom: [0, 215, 160, 41], silk: [164, 0, 92, 54], silkRow: [163.575, 17, 92.85, 20], cream: [164, 56, 92, 14], wood: [164, 72, 92, 36], gold: [164, 110, 92, 12], ribbon: [164, 125, 28, 42], wax: [195, 125, 58, 28], tab: [195, 156, 58, 11], coil: [168, 170, 86, 86],
};
const PAPER = '#fbe6ba', PAPER_DARK = '#c98a4a', WOOD = '#b4642e', GOLD = '#ffc42e', WAX = '#cf2f5c';
const uvOf = ([x, y, w, h], u, v) => [(x + 1 + u * (w - 2)) / 256, 1 - (y + 1 + v * (h - 2)) / 256]; // v runs down, as in the picture

function paintAtlas(g, { school, type, face, emblem, color }) {
  const S = SCHOOLS[face === 'mystery' ? 'mystery' : school] || SCHOOLS.clockwork, inside = (r, fn) => { g.save(); g.beginPath(); g.rect(...r); g.clip(); g.translate(r[0], r[1]); fn(r[2], r[3]); g.restore(); };
  g.fillStyle = PAPER; g.fillRect(0, 0, 256, 256);
  inside(A.paper, (w, h) => {
    g.fillStyle = PAPER; g.fillRect(0, 0, w, h);
    const r = K.rng(5); for (let i = 0; i < 9; i++) K.blob(g, r() * w, r() * h, 26 + r() * 26, i % 2 ? '#fff8e2' : '#eec78a', 0.28); // big calm patches of older and newer paper
    for (const [x0, y0, x1, y1, d, a] of [[0, 0, 1, 0, 15, 0.5], [w, 0, w - 1, 0, 15, 0.5], [0, 0, 0, 1, 34, 0.75], [0, h, 0, h - 1, 34, 0.6]]) { const q = g.createLinearGradient(x0, y0, x0 + (x1 - x0) * d, y0 + (y1 - y0) * d); q.addColorStop(0, K.hex(PAPER_DARK, a)); q.addColorStop(0.45, K.hex(PAPER_DARK, a * 0.3)); q.addColorStop(1, K.hex(PAPER_DARK, 0)); g.fillStyle = q; g.fillRect(0, 0, w, h); }
    frame(g, w, h, blend(S.silk, INK, 0.12));
    const e = document.createElement('canvas'), n = 140; e.width = e.height = n; const q = e.getContext('2d'); q.translate(n / 2, n / 2); q.scale(1.22, 1.22); q.translate(-50, -50); q.lineCap = q.lineJoin = 'round';
    if (emblem) emblem(q); else fallback(q, { school, type, color });
    g.shadowColor = 'rgba(120,62,20,0.5)'; g.shadowBlur = 5; g.shadowOffsetY = 3; g.shadowOffsetX = 1.5; g.drawImage(e, w / 2 - n / 2, h / 2 - n / 2); g.shadowColor = 'transparent';
  });
  const cloth = (r, key) => inside([r[0], r[1] - 1, r[2] + 1, r[3] + 2], (w, h) => {
    w = r[2]; h = r[3]; g.translate(0, 1);
    g.fillStyle = S.silk; g.fillRect(0, -4, w + 4, h + 8); const k = w / 160, m = blend(S.silk, S.mark, 0.85), rows = r === A.silk ? 3 : 4, cw = w / 12, ch = h / rows; // a row of woven diamonds to each step of the sheet, so the pattern meets itself
    for (let j = -1; j <= rows; j++) for (let i = 0; i < 12; i++) { const x = (i + 0.5) * cw, y = (j + 0.5) * ch, q = (a) => K.poly(g, [[x - cw * a, y], [x, y - ch * a], [x + cw * a, y], [x, y + ch * a]], a > 0.4 ? blend(S.silk, INK, 0.11) : blend(S.silk, INK, 0.03)); q(0.5); q(0.3); }
    for (const s of [0, 1]) { g.fillStyle = blend(S.silk, INK, 0.16); g.fillRect(s ? w - 15 * k : 0, -4, 15 * k + 2, h + 8); g.fillStyle = m; g.fillRect(s ? w - 15 * k : 12 * k, -4, 3 * k, h + 8); }
    if (key) { const z = 35; g.save(); g.translate(w / 2 - z / 2, h / 2 - z / 2); g.scale(z / 100, z / 100); g.save(); g.translate(3, 5); mark(g, key, blend(S.silk, INK, 0.45)); g.restore(); mark(g, key, S.mark); g.restore(); }
  });
  cloth(A.top, school); cloth(A.bottom, type); cloth(A.silk);
  inside(A.cream, (w, h) => { g.fillStyle = blend(PAPER, PAPER_DARK, 0.18); g.fillRect(0, 0, w, h); });
  inside(A.wood, (w, h) => { // u runs round the knob, v from the roll to the tip
    g.fillStyle = WOOD; g.fillRect(0, 0, w, h); const r = K.rng(9);
    for (let i = 0; i < 11; i++) { const x = (i + r() * 0.6) * w / 11, d = (r() - 0.5) * 7; for (const [l, a] of [[7, 0.08], [3, 0.12]]) K.line(g, [[x, -4], [x + d, h * 0.5, x, h + 4]], K.hex(i % 2 ? '#ffb36a' : '#4a1c12', a), l); }
    const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, K.hex('#3a1212', 0.55)); q.addColorStop(0.3, K.hex('#3a1212', 0)); q.addColorStop(0.42, K.hex('#ffc98a', 0.35)); q.addColorStop(0.6, K.hex('#ffc98a', 0)); q.addColorStop(1, K.hex('#3a1212', 0.35)); g.fillStyle = q; g.fillRect(0, 0, w, h);
  });
  inside(A.gold, (w, h) => { K.vgrad(g, w, h, [[0, '#ffe88a'], [0.4, GOLD], [1, '#e08a18']]); });
  inside(A.ribbon, (w, h) => { const q = g.createLinearGradient(0, 0, w, 0), c = '#f3d58e'; q.addColorStop(0, dim(c)); q.addColorStop(0.16, c); q.addColorStop(0.5, blend(c, '#ffffff', 0.45)); q.addColorStop(0.84, c); q.addColorStop(1, dim(c)); g.fillStyle = q; g.fillRect(0, 0, w, h); });
  inside(A.wax, (w, h) => { K.vgrad(g, w, h, [[0, '#f0567f'], [0.45, WAX], [1, blend(WAX, INK, 0.3)]]); });
  inside(A.tab, (w, h) => { g.fillStyle = PAPER; g.fillRect(0, 0, w, h); g.fillStyle = blend(PAPER, PAPER_DARK, 0.4); g.fillRect(0, 0, w, 2.2); });
  inside(A.coil, (w) => { // the end of the roll: layer on layer of paper
    const m = w / 2; g.fillStyle = PAPER; g.fillRect(0, 0, w, w); g.lineCap = 'round';
    const turn = (off, color, lw) => { g.strokeStyle = color; g.lineWidth = lw; g.beginPath(); for (let i = 0; i <= 150; i++) { const a = i / 150 * 3.6 * TAU, q = m * 0.99 - i / 150 * m * 0.64 + off; g.lineTo(m + Math.cos(a) * q, m + Math.sin(a) * q); } g.stroke(); };
    turn(0, blend(S.silk, INK, 0.1), 3); turn(-3.2, '#a8662c', 1.8); const q = g.createRadialGradient(m, m, m * 0.2, m, m, m * 0.62); q.addColorStop(0, K.hex('#4a2010', 0.85)); q.addColorStop(1, K.hex('#4a2010', 0)); g.fillStyle = q; g.fillRect(0, 0, w, w);
  });
}
// one line round the paper, with cut-in corners
function frame(g, w, h, color) { const a = 7, b = 19, c = 8; g.strokeStyle = color; g.lineWidth = 2.6; g.lineJoin = 'round'; g.beginPath(); const p = [[a + c, b], [w - a - c, b], [w - a - c, b + c], [w - a, b + c], [w - a, h - b - c], [w - a - c, h - b - c], [w - a - c, h - b], [a + c, h - b], [a + c, h - b - c], [a, h - b - c], [a, b + c], [a + c, b + c]]; p.forEach((q, i) => (i ? g.lineTo(...q) : g.moveTo(...q))); g.closePath(); g.stroke(); }

// ===================================================================
// 4. The shape
// ===================================================================
const FAT = [0.074, 0.142], TUCK = 0.0125; // the sealed scroll: a small roll under a full one, pressed together
const W = 0.29, H = 0.36, R = 0.09, TH = 0.015, STEP = TAU * R / 14, FLAT = 9, WOUND = 15; // half width of the sheet, half its open length, roll radius, paper thickness
const SHUT = (R - TH * 0.25) / H, N = FLAT + WOUND, sAt = (j) => Math.sign(j) * (Math.abs(j) <= FLAT ? Math.abs(j) * H / FLAT : H + (Math.abs(j) - FLAT) * STEP);
const RAD = R, EVEN = [R, R], shutAt = (r) => Math.sqrt(r[0] * r[1]) - TUCK;
export const DIM = { W, H, R, TH, SHUT };

// where the point `s` metres along the paper is while the sheet is open by h metres either side. Real paper: it winds onto the rolls.
// ends: which way each roll curls, 1 = to the front, -1 = to the back
function along(s, h, ends, bow, o, radii) {
  const a = Math.abs(s), e = s < 0 ? -1 : 1;
  if (a <= h) { const x = s / h * Math.PI / 2, c = Math.cos(x), d = -bow * Math.PI / h * c * Math.sin(x), m = Math.hypot(1, d); o[0] = s; o[1] = bow * c * c; o[2] = -d / m; o[3] = 1 / m; return o; }
  const f = ends[e < 0 ? 0 : 1], R = radii[e < 0 ? 0 : 1], q = (a - h) / RAD, r = R - TH * q / TAU, sn = Math.sin(q), cs = Math.cos(q);
  o[0] = e * (h + r * sn); o[1] = f * (R - r * cs); o[2] = -f * e * sn; o[3] = cs; return o;
}
// the sheet: index and uv never change, only positions and normals do
function sheetGeo(ends, plainBack) {
  const row = [], uv = [], idx = [], V = (x, s, side, n, t) => { row.push([x, s, side, n]); uv.push(...t); return row.length - 1; }, quad = (a, b, c, d) => idx.push(a, b, c, a, c, d);
  const PH = 8 / 9 * H, PB = 6 / 9 * H, sv = (s, p, m) => 0.5 - s / p * 0.5 * m;
  // front: the painted paper, then two plain steps into each roll
  for (let j = -11; j < 11; j++) { const s0 = sAt(j), s1 = sAt(j + 1), on = j >= -8 && j < 8, t = (u, s) => (on ? uvOf(A.paper, u, sv(s, PH, 1)) : uvOf(A.cream, u, 0.5)); quad(V(-W, s0, 1, 0, t(0, s0)), V(W, s0, 1, 0, t(1, s0)), V(W, s1, 1, 0, t(1, s1)), V(-W, s1, 1, 0, t(0, s1))); }
  // back: silk, with the same painting set into it. On the rolls the silk carries the two marks
  const in0 = W * 0.83;
  for (let j = -N; j < N; j++) {
    const s0 = sAt(j), s1 = sAt(j + 1), k = Math.min(Math.abs(j), Math.abs(j + 1)) - FLAT, up = j >= 0, strip = (x0, x1, t) => quad(V(x1, s0, -1, 0, t(x1, s0)), V(x0, s0, -1, 0, t(x0, s0)), V(x0, s1, -1, 0, t(x0, s1)), V(x1, s1, -1, 0, t(x1, s1)));
    const silk = (x, s) => uvOf(A.silkRow, x / W / 2 + 0.5, Math.abs(s - s0) < 1e-6 ? 0 : 1);
    if (k >= 5 && k < 9) { const f = ends[up ? 1 : 0], c0 = H + 5 * STEP, l = 4 * STEP; strip(-W, W, (x, s) => { const d = (Math.abs(s) - c0) / l; return uvOf(up ? A.top : A.bottom, x * f / W / 2 + 0.5, up === f > 0 ? d : 1 - d); }); } else if (j >= -6 && j < 6 && !plainBack) {
      strip(-W, -in0, silk); strip(in0, W, silk); strip(-in0, in0, (x, s) => uvOf(A.paper, 0.5 - x / in0 * 0.5 * 0.985, sv(s, PH, PH / PB * 0.75)));
    } else strip(-W, W, silk);
  }
  // the cut edge of the paper, left and right
  for (const e of [-1, 1]) for (let j = -11; j < 11; j++) { const s0 = sAt(j), s1 = sAt(j + 1), t = uvOf(A.cream, 0.5, 0.5), q = [V(e * W, s0, 1, e, t), V(e * W, s0, -1, e, t), V(e * W, s1, -1, e, t), V(e * W, s1, 1, e, t)]; e > 0 ? quad(...q) : quad(...q.reverse()); }
  const g = new THREE.BufferGeometry(), n = row.length; g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.userData = { row, ends }; return g;
}
const _o = [0, 0, 0, 0];
function layPaper(g, open, fat = 0, bow = 0.028) {
  const { row, ends } = g.userData, p = g.attributes.position.array, n = g.attributes.normal.array, radii = fat ? EVEN.map((r, i) => mix(r, FAT[i], fat)) : EVEN, h = mix(H * Math.max(SHUT, open), shutAt(radii), fat), b = bow * sstep(0.3, 1, open);
  let ls = NaN; for (let i = 0; i < row.length; i++) { const [x, s, side, e] = row[i]; if (s !== ls) { along(s, h, ends, b, _o, radii); ls = s; } const k = side * TH / 2, q = i * 3; p[q] = x; p[q + 1] = _o[0] + _o[2] * k; p[q + 2] = _o[1] + _o[3] * k; if (e) { n[q] = e; n[q + 1] = n[q + 2] = 0; } else { n[q] = 0; n[q + 1] = _o[2] * side; n[q + 2] = _o[3] * side; } }
  g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = true; g.computeBoundingSphere(); g.boundingBox = null; return h;
}

// a small geometry writer. part: 0 bottom roller, 1 top roller, 2 seal. metal: 0..1
function writer() {
  const P = [], N2 = [], T = [], M = [], S = [], I = [], a = V3(), b = V3(), c = V3();
  const v = (p, n, t, metal = 0, part = 0) => { const l = Math.hypot(...n) || 1; P.push(...p); N2.push(n[0] / l, n[1] / l, n[2] / l); T.push(...t); M.push(metal); S.push(part, 0, 0, 0); return M.length - 1; };
  const tri = (i, j, k) => { a.fromArray(P, i * 3); b.fromArray(P, j * 3).sub(a); c.fromArray(P, k * 3).sub(a); if (b.cross(c).lengthSq() < 1e-14) return; const m = (q) => N2[i * 3 + q] + N2[j * 3 + q] + N2[k * 3 + q]; b.x * m(0) + b.y * m(1) + b.z * m(2) >= 0 ? I.push(i, j, k) : I.push(i, k, j); };
  const quad = (i, j, k, l) => { tri(i, j, k); tri(i, k, l); };
  const done = (skin) => { const g = new THREE.BufferGeometry(), F = THREE.Float32BufferAttribute; g.setAttribute('position', new F(P, 3)); g.setAttribute('normal', new F(N2, 3)); g.setAttribute('uv', new F(T, 2)); if (skin) { g.setAttribute('aMetal', new F(M, 1)); g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(S, 4)); g.setAttribute('skinWeight', new F(S.map((x, i) => (i % 4 ? 0 : 1)), 4)); } g.setIndex(I); return g; };
  // turned on a lathe, axis along x from x0 in direction dir: prof = [[x, r], ...], hard corners where the profile bends sharply
  const lathe = (prof, seg, dir, x0, cy, cz, area, metal, part, a0 = 0) => {
    const D = prof.slice(1).map((q, i) => { const dx = q[0] - prof[i][0], dr = q[1] - prof[i][1], l = Math.hypot(dx, dr); return [-dr / l, dx / l]; }), L = prof.at(-1)[0] - prof[0][0], round = (q, n) => Array.from({ length: seg + 1 }, (_, i) => { const t = i / seg * TAU + a0, s = Math.sin(t), k = Math.cos(t); return v([x0 + dir * q[0], cy + k * q[1], cz + s * q[1]], [dir * n[0], k * n[1], s * n[1]], uvOf(area, i / seg, clamp((q[0] - prof[0][0]) / L, 0.02, 0.98)), metal, part); });
    D.forEach((d, i) => { const nb = (o) => (o && o[0] * d[0] + o[1] * d[1] > 0.55 ? [o[0] + d[0], o[1] + d[1]] : d), r0 = round(prof[i], nb(D[i - 1])), r1 = round(prof[i + 1], nb(D[i + 1])); for (let k = 0; k < seg; k++) quad(r0[k], r0[k + 1], r1[k + 1], r1[k]); });
  };
  const disc = (x, r, seg, dir, cy, cz, area, metal, part, a0 = 0) => { const n = [dir, 0, 0], m = v([x, cy, cz], n, uvOf(area, 0.5, 0.5), metal, part), l = Array.from({ length: seg + 1 }, (_, i) => { const t = i / seg * TAU + a0; return v([x, cy + Math.cos(t) * r, cz + Math.sin(t) * r], n, uvOf(area, 0.5 + Math.sin(t) * 0.5, 0.5 - Math.cos(t) * 0.5), metal, part); }); for (let i = 0; i < seg; i++) tri(m, l[i], l[i + 1]); };
  return { v, tri, quad, done, lathe, disc };
}
const COLLAR = [[0, 0.05], [0.005, 0.057], [0.022, 0.057], [0.027, 0.028]];
const KNOB = [[0.02, 0.031], [0.036, 0.034], [0.051, 0.061], [0.074, 0.071], [0.1, 0.06], [0.119, 0.026]], TIP = [[0.112, 0.03], [0.128, 0.026], [0.137, 0]];
const KNOB_W = W + 0.138;
const rollers = {};
function rollerGeo(ends, sealed, rods = true) {
  return (rollers[ends.join() + sealed + rods] ??= (() => {
    const w = writer();
    for (const part of [0, 1]) for (const d of [-1, 1]) {
      const y = 0, z = 0; w.disc(d * (W + 0.002), R + TH * 0.45, 14, d, y, z, A.coil, 0, part, Math.PI / 2);
      if (rods) { w.lathe(COLLAR, 10, d, d * W, y, z, A.gold, 1, part); w.lathe(KNOB, 10, d, d * W, y, z, A.wood, 0, part); w.lathe(TIP, 8, d, d * W, y, z, A.gold, 1, part); }
    }
    if (sealed) seal(w);
    return w.done(true);
  })());
}
// what ties the shut scroll: a ribbon round both rolls with two tails, a wax seal with a question mark on the front and on the back, and the
// loose end of the sheet, folded back over the small roll so that its paper side shows
function seal(w) {
  const [b, a] = FAT, h = shutAt(FAT), skin = TH / 2 + 0.007, zero = -R, hw = 0.05, L = []; // rolls: small one at y = -h, z = b; full one at y = h, z = a. zero: the joint's own place
  const c0 = [-h, b], c1 = [h, a], len = Math.hypot(2 * h, a - b), tilt = Math.atan2(a - b, 2 * h);
  // outline of the pair seen from the end, as angles where 0 is up and a quarter turn is the front
  const run = (c, r, from, to, n) => { for (let i = 0; i <= n; i++) { const t = mix(from, to, i / n); L.push([c[0] + Math.cos(t) * r, c[1] + Math.sin(t) * r, Math.cos(t), Math.sin(t)]); } };
  const lean = Math.acos((a - b) / len), sideA = tilt - lean, sideB = tilt + lean; // where the two straight runs touch: the same angle on both rolls, but one roll is larger, so it keeps the wider arc
  run(c1, a + skin, sideA, sideB, 9); run(c0, b + skin, sideB, sideA + TAU, 7);
  const P = (x, q) => [x, q[0], q[1] + zero];
  L.forEach((p, i) => { const q = L[(i + 1) % L.length], v = i / L.length; w.quad(...[[-hw, p, 0], [hw, p, 1], [hw, q, 1], [-hw, q, 0]].map(([x, o, u]) => w.v(P(x, o), [0, o[2], o[3]], uvOf(A.ribbon, u, v), 0, 2)));
    for (const e of [-1, 1]) w.quad(...[[p, 0], [q, 0], [q, 0.016], [p, 0.016]].map(([o, d]) => w.v([e * hw, o[0] - o[2] * d, o[1] - o[3] * d + zero], [e, 0, 0], uvOf(A.ribbon, 0.02, 0.5), 0, 2))); });
  // the loose end of the sheet: it comes out from between the rolls and lies back over the small one, paper side out
  // Its lower edge has sprung away from the roll and curls up a little, more at the two corners
  { const r0 = b + TH / 2 + 0.003, arc = 4, curl = 4, n = arc + curl, from = 0.62, off = 1.72, X = [-1, -0.6, 0.6, 1].map((x) => x * W * 0.985), path = (k) => { const l = []; for (let i = 0; i <= arc; i++) { const t = mix(from, off, i / arc); l.push([c0[0] + Math.cos(t) * r0, c0[1] + Math.sin(t) * r0, Math.cos(t), Math.sin(t)]); }
      let [y, z] = l[arc]; for (let i = 1; i <= curl; i++) { const t = off - (i - 0.5) * k / curl, e = off - i * k / curl; y -= Math.sin(t) * 0.0165; z += Math.cos(t) * 0.0165; l.push([y, z, Math.cos(e), Math.sin(e)]); } return l; };
    const L = [1.75, 1.2, 1.2, 1.75].map(path), top = (q) => [q[0] + q[2] * 0.009, q[1] + q[3] * 0.009], tab = (x, i) => uvOf(A.tab, x / W / 2 + 0.5, mix(0.02, 0.98, i / n)), cream = uvOf(A.cream, 0.5, 0.5), silk = uvOf(A.silkRow, 0.5, 0.5);
    for (let c = 0; c < 3; c++) for (let i = 0; i < n; i++) { const q = [[c, i], [c + 1, i], [c + 1, i + 1], [c, i + 1]]; w.quad(...q.map(([a, j]) => w.v(P(X[a], top(L[a][j])), [0, L[a][j][2], L[a][j][3]], tab(X[a], j), -1, 2))); if (i >= arc - 1) w.quad(...q.map(([a, j]) => w.v(P(X[a], L[a][j]), [0, -L[a][j][2], -L[a][j][3]], silk, -1, 2))); }
    for (let c = 0; c < 3; c++) w.quad(...[[c, top], [c + 1, top], [c + 1, (q) => q], [c, (q) => q]].map(([a, f]) => { const q = L[a][n]; return w.v(P(X[a], f(q)), [0, -q[3], q[2]], cream, -1, 2); })); // the cut edge
    for (const e of [0, 3]) for (let i = 0; i < n; i++) w.quad(...[top(L[e][i]), top(L[e][i + 1]), L[e][i + 1], L[e][i]].map((o) => w.v(P(X[e], o), [e ? 1 : -1, 0, 0], cream, -1, 2))); }
  // seals and tails, set on the straight run at the front and at the back
  for (const e of [1, -1]) {
    const t = e > 0 ? sideB : sideA, n = [0, Math.cos(t), Math.sin(t)], y = [0, e * Math.sin(t), -e * Math.cos(t)], r1 = a + skin, m = [c1[0] + n[1] * r1 - y[1] * 0.052, c1[1] + n[2] * r1 - y[2] * 0.052 + zero]; // n: outward, y: up along the seal
    const at = (x, up, d) => [x * e, m[0] + y[1] * up + n[1] * d, m[1] + y[2] * up + n[2] * d], nor = (x, up, d) => [x * e, y[1] * up + n[1] * d, y[2] * up + n[2] * d];
    // two tails with notched ends, hanging out from under the wax
    for (const s of [-1, 1]) { const ax = Math.sin(s * 0.42), ay = -Math.cos(s * 0.42), T = [[0.03, 0, 0.004], [0.125, 0, 0.013], [0.2, 0, 0.022]], half = 0.031, p = (l, k, d) => at(ax * l - ay * k, ay * l + ax * k, d + (s > 0 ? 0.002 : 0));
      for (const back of [0, 1]) { const N2 = nor(0, 0, back ? -1 : 1), d0 = back ? -0.004 : 0, vtx = (l, k, d) => w.v(p(l, k, d + d0), N2, uvOf(A.ribbon, 0.5 + k / half * 0.48, 0.5), -0.6, 2), q = T.map(([l, , d]) => [vtx(l, -half, d), vtx(l, 0, d), vtx(l, half, d)]), o = [vtx(0.232, -half, 0.026), vtx(0.2, 0, 0.022), vtx(0.232, half, 0.026)];
        w.quad(q[0][0], q[0][1], q[1][1], q[1][0]); w.quad(q[0][1], q[0][2], q[1][2], q[1][1]); w.quad(q[1][0], q[1][1], o[1], o[0]); w.quad(q[1][1], q[1][2], o[2], o[1]); } }
    // the wax: a soft uneven edge, a raised rim and a sunk middle
    const S = 20, edge = (i) => 1 + 0.045 * Math.cos(i / S * TAU * 5 + 0.6) + 0.02 * Math.cos(i / S * TAU * 3), ringAt = (q, d, nr, nd, v, wob = 1) => Array.from({ length: S + 1 }, (_, i) => { const a1 = i / S * TAU, s = Math.sin(a1), c = Math.cos(a1), k = q * mix(1, edge(i % S), wob); return w.v(at(s * k, c * k, d), nor(s * nr, c * nr, nd), uvOf(A.wax, 0.5, v), 0.3, 2); }), bands = (l) => { for (let j = 1; j < l.length; j++) for (let i = 0; i < S; i++) w.quad(l[j - 1][i], l[j - 1][i + 1], l[j][i + 1], l[j][i]); };
    bands([ringAt(0.118, -0.012, 1, 0, 0.8), ringAt(0.124, 0.014, 1, 0.35, 0.55), ringAt(0.112, 0.034, 0.5, 1, 0.3), ringAt(0.095, 0.036, -0.35, 1, 0.2, 0.5)]); const lip = ringAt(0.095, 0.036, -1, 0.7, 0.85, 0.5), foot = ringAt(0.087, 0.024, -0.6, 1, 0.75, 0); bands([lip, foot]);
    const flat = ringAt(0.087, 0.024, 0, 1, 0.42, 0), mid = w.v(at(0, 0, 0.024), nor(0, 0, 1), uvOf(A.wax, 0.5, 0.42), 0.3, 2); for (let i = 0; i < S; i++) w.tri(flat[i], flat[i + 1], mid);
    mystery(w, at, nor, 0.024);
  }
}
// a plain sans serif question mark, as raised gold, so it is sharp from any distance. Drawn as one bent bar of even width, and a round dot
function mystery(w, at, nor, d0) {
  const hw = 0.0142, top = d0 + 0.011, C = [0, 0.028], r = 0.035, line = []; for (let i = 0; i <= 9; i++) { const a = mix(-1.45, 2.25, i / 9); line.push([C[0] + Math.sin(a) * r, C[1] + Math.cos(a) * r]); } line.push([0.002, -0.012], [0, -0.03]);
  const g = (v) => uvOf(A.gold, 0.5, v), side = line.map((p, i) => { const a = line[Math.max(0, i - 1)], b = line[Math.min(line.length - 1, i + 1)], x = b[0] - a[0], y = b[1] - a[1], l = Math.hypot(x, y); return [-y / l, x / l]; });
  const row = (i, k, d, n, v) => w.v(at(line[i][0] + side[i][0] * hw * k, line[i][1] + side[i][1] * hw * k, d), n, g(v), 1, 2);
  for (let i = 1; i < line.length; i++) { const N1 = nor(0, 0, 1); w.quad(row(i - 1, -1, top, N1, 0.2), row(i - 1, 1, top, N1, 0.2), row(i, 1, top, N1, 0.2), row(i, -1, top, N1, 0.2)); for (const k of [-1, 1]) { const n = (j) => nor(side[j][0] * k, side[j][1] * k, 0.2); w.quad(row(i - 1, k, top, n(i - 1), 0.9), row(i, k, top, n(i), 0.9), row(i, k, d0 - 0.002, n(i), 0.9), row(i - 1, k, d0 - 0.002, n(i - 1), 0.9)); } }
  for (const [i, s] of [[0, -1], [line.length - 1, 1]]) { const n = nor(side[i][1] * s, -side[i][0] * s, 0.2); w.quad(row(i, -1, top, n, 0.9), row(i, 1, top, n, 0.9), row(i, 1, d0 - 0.002, n, 0.9), row(i, -1, d0 - 0.002, n, 0.9)); }
  const n = 10, c = [0, -0.0585], R1 = 0.0165, rim = (d, f, v) => Array.from({ length: n + 1 }, (_, i) => { const a = i / n * TAU, s = Math.sin(a), k = Math.cos(a); return w.v(at(c[0] + s * R1, c[1] + k * R1, d), f(s, k), g(v), 1, 2); }), T = rim(top, () => nor(0, 0, 1), 0.2), U = rim(top, (s, k) => nor(s, k, 0.2), 0.9), V = rim(d0 - 0.002, (s, k) => nor(s, k, 0.2), 0.9), m = w.v(at(c[0], c[1], top), nor(0, 0, 1), g(0.2), 1, 2);
  for (let i = 0; i < n; i++) { w.tri(T[i], T[i + 1], m); w.quad(U[i], U[i + 1], V[i + 1], V[i]); }
}

// ===================================================================
// 5. Materials
// ===================================================================
const looks = new Map();
function lookOf(o) { // one picture and two materials for each different scroll, shared by every copy
  const key = JSON.stringify([o.id, o.school, o.type, o.face, o.color]); if (looks.has(key)) return looks.get(key);
  const map = K.paint(256, 256, (g) => paintAtlas(g, o)), paper = K.mat('#ffffff', { finish: 'matte', map, rim: 0, spec: 0, emissive: '#ffb27a', glow: 0.16 });
  const wood = K.mat('#ffffff', { finish: 'metal', map, env: 0.42, spec: 0.6, sharp: 34, rim: 0.05, emissive: '#ffa050', glow: 0.14 }), base = wood.onBeforeCompile;
  wood.onBeforeCompile = (s) => { // gold and wood in one draw: aMetal says which is which
    base(s); s.vertexShader = 'attribute float aMetal; varying float vMetal;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vMetal = aMetal;');
    s.fragmentShader = 'varying float vMetal;\n' + s.fragmentShader.replace('kTint * kSpec.x *', 'kTint * kSpec.x * mix(0.12, 1.0, max(vMetal, 0.0)) *').replace('kEnv * mix(', 'kEnv * max(vMetal, 0.0) * mix(').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * 0.42 * max(-vMetal, 0.0);'); // below 0: paper and ribbon, which let some light through
  };
  wood.customProgramCacheKey = () => 'scroll-wood'; const L = { map, paper, wood }; looks.set(key, L); return L;
}
function lookFor({ id = null, school = 'clockwork', emblem = null, type = null, color = null, face = 'spell' }) {
  const own = typeof emblem === 'function' ? emblem : EMBLEMS[emblem ?? id] || null, draw = face === 'school' ? (g) => fallback(g, { school, color }) : own;
  return lookOf({ id: face === 'school' ? 'school' : own ? emblem && typeof emblem !== 'function' ? emblem : id : null, school, type, face, color, emblem: draw });
}
// the halo: four small glints round the scroll. They always face the eye and twinkle in turn
let glints = null;
function haloMesh(color) {
  glints ??= (() => { const pos = [], off = [], ph = [], idx = [], G = [[0.6, 0.3, 0.075, 0], [-0.62, 0.08, 0.055, 0.3], [0.56, -0.2, 0.05, 0.62], [-0.52, -0.3, 0.065, 0.8]]; G.forEach(([x, y, r, p]) => { const b = pos.length / 3; for (let i = 0; i < 9; i++) { const a = (i - 1) / 8 * TAU, q = i === 0 ? 0 : i % 2 ? r : r * 0.3; pos.push(x, y, 0.05); off.push(Math.sin(a) * q, Math.cos(a) * q * 1.25); ph.push(p, i ? 1 : 0); } for (let i = 0; i < 8; i++) idx.push(b, b + 1 + (i + 1) % 8, b + 1 + i); });
    const g = new THREE.BufferGeometry(), F = THREE.Float32BufferAttribute; g.setAttribute('position', new F(pos, 3)); g.setAttribute('aOff', new F(off, 2)); g.setAttribute('aPh', new F(ph, 2)); g.setIndex(idx); return g; })();
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { t: { value: 0.35 }, out_: { value: 0 }, c: { value: new THREE.Color(color) } },
    vertexShader: 'attribute vec2 aOff, aPh; uniform float t, out_; varying float e; void main(){ e = aPh.y; float k = 0.62 + 0.38 * sin((t * 0.45 + aPh.x) * 6.2832); vec4 p = modelViewMatrix * vec4(position * (1.0 + out_ * 0.55), 1.0); p.xy += aOff * k * (1.0 + out_ * 0.9) * (1.0 - smoothstep(0.55, 1.0, out_)) * length(modelMatrix[1].xyz); gl_Position = projectionMatrix * p; }',
    fragmentShader: 'uniform vec3 c; varying float e; void main(){ gl_FragColor = vec4(mix(vec3(1.0), c, smoothstep(0.15, 0.75, e)), 1.0);\n#include <colorspace_fragment>\n}' });
  const o = new THREE.Mesh(glints, m); o.name = 'glints'; o.userData.keep = true; return o;
}

// ===================================================================
// 6. The scroll
// ===================================================================
export const SPIN_Y = 0.7; const BIG = 1.12;
export function scroll(o = {}) { return o.size === 'mini' ? mini(o) : full(o); }
function full({ id = null, school = 'clockwork', emblem = null, type = null, color = null, face = 'spell', ends = [1, 1], rods = true, halo = true } = {}) {
  const look = lookFor({ id, school, emblem, type, color, face });
  const M = new K.Model('scroll'), shut = face === 'mystery'; M.joint('spin', null, [0, SPIN_Y, 0]); M.joint('body', 'spin', [0, shut ? -0.035 : 0, shut ? -0.13 : -0.06]); M.J.body.userData.rest.s.setScalar(BIG); M.J.body.scale.setScalar(BIG);
  const g = sheetGeo(ends, shut), sheet = new THREE.Mesh(g, look.paper); sheet.name = 'sheet'; sheet.castShadow = true; sheet.userData.keep = true;
  for (const [n, e] of [['bottom', 0], ['top', 1]]) M.joint(n, 'body', [0, (e ? 1 : -1) * H, ends[e] * R]); M.joint('seal', 'body', [0, 0, R]); M.J.body.add(sheet);
  const rig = new THREE.SkinnedMesh(rollerGeo(ends, shut, rods), look.wood); rig.name = 'rollers'; rig.castShadow = rig.receiveShadow = true; rig.frustumCulled = false; M.J.body.add(rig);
  const bones = ['bottom', 'top', 'seal'].map((n) => M.J[n]); rig.bind(new THREE.Skeleton(bones, bones.map(() => new THREE.Matrix4())), new THREE.Matrix4());
  const h = M.joint('halo', null, [0, SPIN_Y, 0]); if (halo) h.add(haloMesh(blend((SCHOOLS[shut ? 'mystery' : school] || SCHOOLS.clockwork)[shut ? 'mark' : 'silk'], '#ffffff', 0.12)));
  M.root.userData.scroll = { sheet: g, ends, shut, glint: h.children[0]?.material.uniforms }; setOpen(M.root, shut ? 0 : 1); return M.root;
}
// 0 = rolled shut, 1 = open, a little over 1 = pulled tight
export function setOpen(root, open) {
  const s = root.userData.scroll, J = root.userData.J; if (!s || !s.sheet) return; const fat = s.shut ? 1 - sstep(0, 0.45, open) : 0, h = layPaper(s.sheet, open, fat), roll = (H - h) / R;
  for (const [n, e] of [['bottom', 0], ['top', 1]]) { J[n].position.y = (e ? 1 : -1) * h; J[n].rotation.x = -(e ? 1 : -1) * s.ends[e] * roll; if (s.shut) { const r = mix(R, FAT[e], fat), k = r / R; J[n].position.z = s.ends[e] * r; J[n].scale.set(1, k, k); } }
}
export function idle(root, t) {
  const M = root.userData.model, J = M.rest(), s = root.userData.scroll; setOpen(root, s.shut ? 0 : 1 + 0.03 * Math.sin(t * 2.6 - 0.9));
  J.spin.position.y += 0.06 * Math.sin(t * 2.6); J.spin.rotation.y = t * 1.4; if (s.shut) { J.body.rotation.z = 0.22; J.body.scale.multiplyScalar(1.28); } if (s.glint) { s.glint.t.value = t; s.glint.out_.value = 0; }
}

// Collecting it, 1.25 s: it snaps shut, leaps, bursts open to show its spell, holds, then rolls up and is gone.
// face = the way the camera is (yaw), from = its yaw when touched. Returns true when finished
export const COLLECT = 1.25;
const back = (u) => { const q = u - 1; return 1 + 2.4 * q * q * q + 1.4 * q * q; };
export function collect(root, t, { face = 0, from = 0 } = {}) {
  const J = root.userData.model.rest(), s = root.userData.scroll, u = clamp(t, 0, COLLECT), part = (a, b) => clamp((u - a) / (b - a), 0, 1);
  const shut = part(0, 0.13), leap = part(0.13, 0.4), wide = part(0.3, 0.58), away = part(0.92, 1.08), gone = part(1.02, COLLECT), start = s.shut ? 0 : 1;
  let open = mix(start, 0, K.ease(shut)); if (wide > 0) open = 1.06 * back(wide) - 0.06 * sstep(0.6, 0.8, u); if (away > 0) open = 1 - K.ease(away); setOpen(root, open);
  let d = (face - from) % TAU; if (d < 0) d += TAU; J.spin.rotation.y = from + (d + TAU) * (1 - Math.pow(1 - leap, 2.2));
  J.spin.position.y += -0.1 * Math.sin(shut * Math.PI / 2) * (1 - leap) + 0.62 * (1 - Math.pow(1 - leap, 2)) + 0.03 * Math.sin(part(0.4, 0.95) * Math.PI) - 0.3 * gone * gone;
  const q = shut < 1 ? 0.16 * shut : 0.16 * (1 - part(0.13, 0.2)) - 0.14 * Math.sin(part(0.16, 0.32) * Math.PI), pop = 1 + 0.16 * sstep(0.3, 0.55, u); J.spin.scale.set(pop * (1 + q * 0.6), pop * (1 - q), pop * (1 + q * 0.6)); if (gone) J.spin.scale.multiplyScalar(Math.max(0.001, 1 - gone * gone * (1.6 * gone - 0.6)));
  if (s.shut) { J.body.rotation.z = 0.22 * (1 - shut); J.body.scale.multiplyScalar(1 + 0.28 * (1 - shut)); J.seal.scale.setScalar(Math.max(0.001, u < 0.29 ? 1 : 1 - part(0.29, 0.35))); }
  J.halo.position.y = J.spin.position.y; if (s.glint) { s.glint.t.value = 0.35 + t * 0.6; s.glint.out_.value = u < 0.3 ? 0 : 1 - Math.pow(1 - part(0.3, 0.85), 2); } return t >= COLLECT;
}

// ===================================================================
// 7. The small one: 132 triangles, one draw. Its middle is the origin; it is half as big as the full scroll
// ===================================================================
let miniGeo = null;
function mini(o) {
  miniGeo ??= (() => {
    const w = writer(), pt = (x, y, n, t) => w.v([x, y, 0.028 * Math.cos(y / H * Math.PI / 2) ** 2], [0, 0, n], t), Q = [-1, -0.5, 0, 0.5, 1], cloth = (x) => uvOf(A.silkRow, x / W / 2 + 0.5, 0.5);
    for (let i = 0; i < 4; i++) { const [a, b] = [Q[i] * H, Q[i + 1] * H], v = (y) => clamp(0.5 - y / H * 0.5 * 9 / 8, 0, 1); w.quad(...[[-W, a], [W, a], [W, b], [-W, b]].map(([x, y]) => pt(x, y, 1, uvOf(A.paper, x / W / 2 + 0.5, v(y))))); w.quad(...[[-W, a], [W, a], [W, b], [-W, b]].map(([x, y]) => pt(x, y, -1, uvOf(A.paper, 0.5 - x / W / 2, v(y))))); }
    for (const e of [-1, 1]) {
      const y = e * H, z = R, ringAt = (x) => Array.from({ length: 9 }, (_, i) => { const a = i / 8 * TAU; return w.v([x, y + Math.cos(a) * R, z + Math.sin(a) * R], [0, Math.cos(a), Math.sin(a)], cloth(x)); }), a = ringAt(-W), b = ringAt(W); for (let i = 0; i < 8; i++) w.quad(a[i], a[i + 1], b[i + 1], b[i]);
      for (const d of [-1, 1]) { const cap = Array.from({ length: 8 }, (_, i) => { const t = i / 8 * TAU; return w.v([d * W, y + Math.cos(t) * R, z + Math.sin(t) * R], [d, 0, 0], uvOf(A.coil, 0.5 + Math.sin(t) * 0.5, 0.5 + Math.cos(t) * 0.5)); }); for (let i = 1; i < 7; i++) w.tri(cap[0], cap[i], cap[i + 1]); w.lathe([[0, 0.035], [0.06, 0.075], [0.135, 0]], 5, d, d * W, y, z, A.wood, 0, 0); }
    }
    const g = w.done(false); g.translate(0, 0, -0.05); g.scale(0.5, 0.5, 0.5); return g;
  })();
  const root = new THREE.Group(), m = new THREE.Mesh(miniGeo, lookFor({ ...o, face: o.face === 'mystery' ? 'school' : o.face }).paper); root.name = 'scroll-mini'; m.name = 'mini'; m.castShadow = true; m.userData.keep = true; root.add(m); return root;
}

// ===================================================================
// 8. A whole pickup module from one line: export default spellPiece({ id: 'gust', label: 'Gust', school: 'tempest', type: 'bolt' })
// ===================================================================
export const HITBOX = [{ type: 'cylinder', size: [0.55, 1.35], sensor: true, note: 'walk into it to pick it up' }];
export const spellPiece = ({ label, blurb, views = [], ...spell }) => ({
  id: 'spell_' + spell.id, label, family: 'Spells', old: 'spell_' + spell.id, blurb: blurb || `A magic scroll with the ${label} spell painted on it.`,
  build: (o = {}) => scroll({ ...spell, face: o.face || 'spell' }), anims: ['idle', 'collect'], animate: (g, t, { anim = 'idle' } = {}) => (anim === 'collect' ? collect(g, t % 1.8) : idle(g, t)),
  hitbox: HITBOX, views: [{ label: 'The scroll' }, ...views], spell,
});
