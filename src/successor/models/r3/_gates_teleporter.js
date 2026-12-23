import { TAU, THREE, css, picture, sstep, starPts } from '../worldkit.js';
// Painted surfaces of the Teleporter Pad: the metal sheet, the lit glass floor with its inlaid picture, the lamp glass and the light.
// Every shade is worked out from the colour handed in, so a maker only picks main colours.
const hsl = (c) => new THREE.Color(c).getHSL({}, THREE.SRGBColorSpace), hex = (h, s, l) => new THREE.Color().setHSL((h + 1) % 1, Math.min(1, Math.max(0, s)), Math.min(1, Math.max(0, l)), THREE.SRGBColorSpace).getHex();
// Shade turns toward violet (yellow and orange turn toward red instead, or they go green); light turns paler.
export function deep(c, k) { const { h, s, l } = hsl(c), warm = h > 0.03 && h < 0.2; const d = warm ? -0.05 : ((0.7 - h + 1.5) % 1) - 0.5; return hex(h + (warm ? d * k : (Math.abs(d) < 0.07 ? 0 : Math.sign(d) * 0.05 * k)), s * (1 + 0.05 * k), l * (1 - 0.42 * k)); }
export const pale = (c, k) => { const a = new THREE.Color(c), b = new THREE.Color(0xfffdf0); return hexOf(a.convertLinearToSRGB().lerp(b.convertLinearToSRGB(), k)); };
// lit from inside: lighter but still full of colour. Red goes toward orange, never pink.
export const lit = (c, k) => { const { h, s, l } = hsl(c), red = h > 0.93 || h < 0.03; return hex(h + (red ? 0.035 * k : 0), Math.min(1, s + 0.2 * k), l + (0.8 - l) * 0.55 * k); };
const hexOf = (c) => (Math.round(c.r * 255) << 16) | (Math.round(c.g * 255) << 8) | Math.round(c.b * 255);
const S = 256;
// regions of the metal sheet, in pixels [x, y, w, h]; at(region, a, b) -> uv, a along x, b up
export const R = { deck: [0, 0, 256, 62], edge: [0, 66, 256, 16], skirt: [0, 86, 256, 52], face: [0, 142, 256, 24], side: [0, 170, 256, 24], shoe: [0, 198, 64, 54], shoeS: [68, 198, 64, 54], cup: [136, 198, 56, 54], dark: [200, 202, 50, 46] };
export const at = ([x, y, w, h], a, b) => [(x + a * w) / S, 1 - (y + (1 - b) * h) / S];
const band = (g, [x, y, w, h], stops, along = false) => { const q = along ? g.createLinearGradient(x, 0, x + w, 0) : g.createLinearGradient(0, y, 0, y + h); for (const [t, c] of stops) q.addColorStop(t, css(c)); g.fillStyle = q; g.fillRect(x - 2, y - 2, w + 4, h + 4); };
const line = (g, c, a, w, ...p) => { g.strokeStyle = css(c, a); g.lineWidth = w; g.beginPath(); p.forEach((q, i) => (i ? g.lineTo(...q) : g.moveTo(...q))); g.stroke(); };
export const DECK = { x: 0.52, z0: 0.62, z1: 0.92 }; // the metres the deck region covers: across one side of the hexagon, and outward
export const sheet = (body, steel, light) => picture(`teleporter-metal-${body}-${steel}-${light}`, S, S, (g) => {
  g.lineCap = 'round'; g.lineJoin = 'round';
  const cool = (a, b, k) => hexOf(new THREE.Color(a).convertLinearToSRGB().lerp(new THREE.Color(b).convertLinearToSRGB(), k)), st = (k) => (k < 0 ? cool(deep(steel, -k * 1.15), 0x4b4580, Math.min(0.4, -k * 0.5)) : cool(steel, 0xfffbf0, k)), bd = (k) => (k < 0 ? deep(body, -k) : pale(body, k));
  // deck: one of six steel plates, mitred at the corners like a picture frame, with a broad band of sky across it
  { const [x, y, w, h] = R.deck, X = (m) => x + (m / DECK.x + 1) / 2 * w, Y = (z) => y + (DECK.z1 - z) / (DECK.z1 - DECK.z0) * h;
    band(g, R.deck, [[0, st(0.3)], [0.4, st(0.05)], [1, st(-0.3)]]);
    g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
    g.fillStyle = css(st(0.7), 0.75); g.beginPath(); g.moveTo(X(-0.3), Y(1)); g.lineTo(X(-0.12), Y(1)); g.lineTo(X(-0.24), Y(0.6)); g.lineTo(X(-0.42), Y(0.6)); g.fill();
    for (const s of [-1, 1]) { const p = (z, o) => [X(s * (z * Math.tan(Math.PI / 6) - o)), Y(z)]; line(g, st(0.9), 0.9, 3, p(0.5, 0.017), p(1, 0.017)); line(g, st(-1.1), 1, 5, p(0.5, 0.002), p(1, 0.002)); }
    g.restore(); }
  band(g, R.edge, [[0, st(0.85)], [0.3, st(0.6)], [0.38, st(0)], [0.62, st(-0.3)], [0.68, st(-0.85)], [1, st(-0.55)]]);
  // skirt: dark enamelled casing, a pressed panel in each side, and a lit slot in the panel
  { const [x, y, w, h] = R.skirt; band(g, R.skirt, [[0, bd(0.22)], [0.12, bd(0.08)], [0.6, bd(0)], [1, bd(-0.5)]]);
    const box = (a, b, r) => { g.beginPath(); g.roundRect(x + a, y + b, w - 2 * a, h - 2 * b, r); };
    g.fillStyle = css(bd(-0.55)); box(42, 11, 8); g.fill(); line(g, bd(0.45), 0.9, 2.5, [x + 50, y + h - 10], [x + w - 50, y + h - 10]);
    g.fillStyle = css(deep(light, 0.7)); box(54, 17, 9); g.fill(); g.fillStyle = css(lit(light, 0.3)); box(56, 20, 6); g.fill(); g.fillStyle = css(pale(light, 0.75)); box(66, 23.5, 2.5); g.fill(); }
  // arm, lying along x from foot to lamp: bright faces in front and behind with an enamel inlay, shaded sides
  { const [x, y, w, h] = R.face; band(g, R.face, [[0, st(0.9)], [0.16, st(0.75)], [0.2, st(0.05)], [0.78, st(-0.1)], [0.84, st(-0.6)], [1, st(-0.75)]]);
    g.fillStyle = css(st(-0.9)); g.beginPath(); g.roundRect(x + 40, y + 5.5, w - 76, h - 11, 7); g.fill(); g.fillStyle = css(light); g.beginPath(); g.roundRect(x + 43, y + 7.5, w - 82, h - 14, 5); g.fill(); line(g, pale(light, 0.6), 1, 2, [x + 50, y + 9.5], [x + w - 48, y + 9.5]); }
  { const [x, y, w, h] = R.side; band(g, R.side, [[0, st(0.9)], [0.4, st(0.6)], [0.45, st(0)], [0.68, st(-0.15)], [0.73, st(-0.85)], [1, st(-0.6)]]); const q = g.createLinearGradient(x, 0, x + w, 0); q.addColorStop(0, css(st(-1.2), 0.7)); q.addColorStop(0.14, css(st(-1), 0)); g.fillStyle = q; g.fillRect(x, y - 2, w, h + 4); }
  // shoe that grips the edge
  for (const r of [R.shoe, R.shoeS]) band(g, r, [[0, bd(0.35)], [0.14, bd(0.14)], [0.55, bd(0)], [1, bd(-0.55)]]);
  band(g, R.cup, [[0, st(0.5)], [0.1, st(0.8)], [0.2, st(0.2)], [0.34, st(-0.3)], [0.37, bd(-0.6)], [0.42, bd(0.3)], [0.55, bd(0.1)], [1, bd(-0.5)]]);
  band(g, R.dark, [[0, deep(body, 1.15)], [1, deep(body, 1.35)]]);
});

// ---- the eight pictures. draw(g, ink, tone): the path is filled by `ink`, small second shapes by `tone`; about 1 unit from middle to edge, y up is negative
const ell = (g, x, y, a, b, r = 0) => { g.beginPath(); g.ellipse(x, y, a, b, r, 0, TAU); };
const heart = (g, k = 1, x = 0, y = 0) => { g.moveTo(x, y + 0.88 * k); g.bezierCurveTo(x - 0.5 * k, y + 0.5 * k, x - 1.02 * k, y + 0.1 * k, x - 0.95 * k, y - 0.38 * k); g.bezierCurveTo(x - 0.88 * k, y - 0.88 * k, x - 0.22 * k, y - 0.96 * k, x, y - 0.45 * k); g.bezierCurveTo(x + 0.22 * k, y - 0.96 * k, x + 0.88 * k, y - 0.88 * k, x + 0.95 * k, y - 0.38 * k); g.bezierCurveTo(x + 1.02 * k, y + 0.1 * k, x + 0.5 * k, y + 0.5 * k, x, y + 0.88 * k); };
const poly = (g, p) => { p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); };
export const PICTURES = {
  heart: { path: (g) => heart(g), soft: 0.05, extra: (g, c) => { g.strokeStyle = c; g.lineWidth = 0.13; g.beginPath(); g.arc(-0.42, -0.3, 0.27, Math.PI * 0.98, Math.PI * 1.55); g.stroke(); } },
  star: { path: (g) => poly(g, starPts(0.98, 0.5).map(([x, y]) => [x, 0.06 - y])), soft: 0.16, extra: (g, c) => { const p = starPts(0.9, 0.46).map(([x, y]) => [x, 0.06 - y]); g.fillStyle = c; for (let i = 0; i < 10; i += 2) { g.beginPath(); poly(g, [[0, 0.06], p[i], p[(i + 9) % 10]]); g.fill(); } } },
  clover: { path: (g) => { for (let i = 0; i < 4; i++) { g.save(); g.rotate(i * TAU / 4 + TAU / 8); g.translate(0, -0.5); heart(g, 0.47); g.restore(); } g.moveTo(0.02, 0); g.quadraticCurveTo(0.03, 0.7, 0.3, 0.98); g.lineTo(0.44, 0.86); g.quadraticCurveTo(0.16, 0.6, 0.12, 0); }, soft: 0.04, extra: (g, c) => { g.strokeStyle = c; g.lineWidth = 0.075; for (let i = 0; i < 4; i++) { g.save(); g.rotate(i * TAU / 4 + TAU / 8); g.beginPath(); g.moveTo(0, -0.12); g.lineTo(0, -0.52); g.stroke(); g.restore(); } } },
  sun: { path: (g) => { g.arc(0, 0, 0.52, 0, TAU); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU, p = (r, o) => [Math.cos(a + o) * r, Math.sin(a + o) * r]; poly(g, [p(0.68, -0.25), p(1, 0), p(0.68, 0.25)]); } }, soft: 0.07, extra: (g, c) => { g.strokeStyle = c; g.lineWidth = 0.09; g.beginPath(); g.arc(0, 0, 0.34, 0, TAU); g.stroke(); } },
  moon: { path: (g) => { const a = 0.95, x = -0.02 + Math.cos(a) * 0.94, y = Math.sin(a) * 0.94; g.arc(-0.02, 0, 0.94, a, TAU - a); const r = Math.hypot(0.4 - x, y), b = Math.atan2(y, x - 0.4); g.arc(0.4, 0, r, TAU - b, b, true); }, soft: 0.07, extra: (g, c) => { g.fillStyle = c; ell(g, -0.68, 0.06, 0.13, 0.13); g.fill(); ell(g, -0.42, 0.55, 0.1, 0.1); g.fill(); ell(g, -0.48, -0.46, 0.085, 0.085); g.fill(); } },
  diamond: { path: (g) => poly(g, [[-0.52, -0.74], [0.52, -0.74], [0.98, -0.2], [0, 0.96], [-0.98, -0.2]]), soft: 0.06, extra: (g, c) => { g.fillStyle = c; g.beginPath(); poly(g, [[0.52, -0.72], [0.94, -0.2], [0.42, -0.2]]); g.fill(); g.beginPath(); poly(g, [[0.42, -0.2], [0.94, -0.2], [0, 0.92]]); g.fill(); g.beginPath(); poly(g, [[-0.52, -0.72], [0, -0.72], [-0.42, -0.2]]); g.fill(); g.strokeStyle = c; g.lineWidth = 0.075; g.beginPath(); g.moveTo(-0.94, -0.2); g.lineTo(0.94, -0.2); g.moveTo(-0.42, -0.2); g.lineTo(0, 0.9); g.stroke(); } },
  drop: { path: (g) => { g.moveTo(0, -1); g.bezierCurveTo(0.14, -0.6, 0.7, -0.14, 0.7, 0.3); g.bezierCurveTo(0.7, 0.72, 0.38, 0.98, 0, 0.98); g.bezierCurveTo(-0.38, 0.98, -0.7, 0.72, -0.7, 0.3); g.bezierCurveTo(-0.7, -0.14, -0.14, -0.6, 0, -1); }, soft: 0.05, extra: (g, c) => { g.strokeStyle = c; g.lineWidth = 0.15; g.beginPath(); g.arc(0, 0.32, 0.42, Math.PI * 0.55, Math.PI * 1.02); g.stroke(); } },
  flower: { path: (g) => { for (let i = 0; i < 5; i++) { const a = i / 5 * TAU - TAU / 4; g.moveTo(Math.cos(a) * 0.55 + 0.42, Math.sin(a) * 0.55); g.arc(Math.cos(a) * 0.55, Math.sin(a) * 0.55, 0.42, 0, TAU); } g.moveTo(0.4, 0); g.arc(0, 0, 0.4, 0, TAU); }, soft: 0.03, extra: (g, c) => { g.fillStyle = c; ell(g, 0, 0, 0.25, 0.25); g.fill(); g.strokeStyle = c; g.lineWidth = 0.07; for (let i = 0; i < 5; i++) { const a = i / 5 * TAU - TAU / 4 + TAU / 10; g.beginPath(); g.moveTo(Math.cos(a) * 0.3, Math.sin(a) * 0.3); g.lineTo(Math.cos(a) * 0.56, Math.sin(a) * 0.56); g.stroke(); } } },
};
export const FLOOR = 0.75; // half width of the floor picture in metres
export const floorTex = (light, sign) => picture(`teleporter-floor-${light}-${sign}`, S, S, (g) => {
  const c = S / 2, m = c / FLOOR, disc = (r, f) => { g.fillStyle = f; g.beginPath(); g.arc(c, c, r * m, 0, TAU); g.fill(); };
  g.fillStyle = css(deep(light, 0.9)); g.fillRect(0, 0, S, S);
  // glass lit from below: bright middle, deep at the rim, one ring cast in it
  const q = g.createRadialGradient(c, c, 0, c, c, 0.7 * m); for (const [t, k] of [[0, lit(light, 0.55)], [0.5, light], [0.8, deep(light, 0.25)], [1, deep(light, 0.7)]]) q.addColorStop(t, css(k)); disc(0.7, q);
  g.lineWidth = 0.05 * m; g.strokeStyle = css(deep(light, 0.55)); g.beginPath(); g.arc(c, c, 0.625 * m, 0, TAU); g.stroke(); g.lineWidth = 0.026 * m; g.strokeStyle = css(pale(light, 0.7)); g.beginPath(); g.arc(c, c, 0.625 * m, 0, TAU); g.stroke();
  const P = PICTURES[sign] || PICTURES.heart, k = 0.5 * m; g.lineJoin = g.lineCap = 'round';
  const go = (dx, dy, wide, col) => { g.save(); g.translate(c + dx, c + dy); g.scale(k, k); g.beginPath(); P.path(g); g.fillStyle = g.strokeStyle = col; g.fill('nonzero'); g.lineWidth = wide; g.stroke(); g.restore(); };
  go(0, 0, P.soft + 0.2, css(deep(light, 0.75))); go(0, 1, P.soft + 0.03, css(lit(light, 0.9))); go(0, 0, P.soft, css(0xfffbec));
  g.save(); g.translate(c, c); g.scale(k, k); P.extra(g, css(pale(light, 0.6))); g.restore();
  // two slanting bars of sky lie over glass and picture alike: that is what makes it glass
  g.save(); g.beginPath(); g.arc(c, c, 0.6 * m, 0, TAU); g.clip(); g.fillStyle = css(lit(light, 1), 0.3); for (const [a, b] of [[-0.52, 0.2], [-0.25, 0.07]]) { g.beginPath(); g.moveTo(c + (a + 0.35) * m, c - 0.7 * m); g.lineTo(c + (a + b + 0.35) * m, c - 0.7 * m); g.lineTo(c + (a + b - 0.35) * m, c + 0.7 * m); g.lineTo(c + (a - 0.35) * m, c + 0.7 * m); g.fill(); } g.restore();
});
// ---- light. These three materials work out their glow from the line of sight, so they look the same and stay smooth from every side.
// One pass each: in three's two-pass mode gl_FrontFacing could not tell the near side from the far one.
const srgb = (c) => new THREE.Color(c), patch = (m, key, u, head, body) => { const c = m.clone(); c.forceSinglePass = true; c.onBeforeCompile = (s) => { Object.assign(s.uniforms, u); s.vertexShader = 'varying vec3 vAt, vEye;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vAt = position; vEye = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz;'); s.fragmentShader = 'varying vec3 vAt, vEye;\n' + head + s.fragmentShader.replace('#include <opaque_fragment>', body + '\n#include <opaque_fragment>'); }; c.customProgramCacheKey = () => 'teleporter-' + key; return c; };
// Lamp: a thick coloured glass dome, dark toward its edge, with a small white-hot bead burning inside it and one sharp highlight. emissiveIntensity 0..1 = how hard it burns.
export const lampMat = (base, light, bead) => patch(base, 'lamp', { uCol: { value: srgb(light) }, uDeep: { value: srgb(deep(light, 1)) }, uLit: { value: srgb(lit(light, 0.5)) }, uBead: { value: bead } }, 'uniform vec3 uCol, uDeep, uLit, uBead;\n', `{
  vec3 D = normalize(vAt - vEye), N = normalize(vNormal); float burn = emissive.r, d = length(cross(uBead - vEye, D)), f = clamp(dot(N, normalize(vViewPosition)), 0.0, 1.0);
  vec3 c = mix(uDeep, uCol, smoothstep(0.1, 0.7, f)); c = mix(c, uLit, (1.0 - smoothstep(0.03, 0.12 + 0.04 * burn, d)) * (0.7 + 0.3 * burn)); c = mix(c, vec3(1.0, 0.98, 0.88), 1.0 - smoothstep(0.012 + 0.03 * burn, 0.055 + 0.03 * burn, d));
  outgoingLight = mix(c, vec3(1.0), smoothstep(0.95, 0.965, dot(N, normalize(vec3(-0.42, 0.62, 0.66))))); }`);
// Ring of light: drawn on a plain flat drum. The fragment finds how near the line of sight passes to a true circle, so the thread is perfectly round,
// equally thick, and closes softly at both ends when seen edge on. The drum's front faces carry the near half of the ring and its back faces the far
// half, so whoever stands inside hides the right one. Two bright heads with long tails show that it turns.
export const RING = { r: 0.7, a: 0.1 };
export const ringMat = (base, light) => patch(base, 'ring', { uCol: { value: srgb(light) }, uHalo: { value: srgb(deep(light, 0.12)) }, uLit: { value: srgb(lit(light, 1)) } }, 'uniform vec3 uCol, uHalo, uLit;\n', `{
  const float R = ${RING.r}, A = ${RING.a}; vec3 D = normalize(vAt - vEye), q, c; float g = max(dot(D.xz, D.xz), 1e-6), m = -dot(vEye.xz, D.xz) / g; q = vEye + D * m;
  float far = gl_FrontFacing ? -1.0 : 1.0; q += D * far * sqrt(max(R * R - dot(q.xz, q.xz), 0.0) / g); for (int i = 0; i < 6; i++) { c = vec3(normalize(q.xz) * R, 0.0).xzy; q = vEye + D * dot(c - vEye, D); }
  float d = distance(q, c), u = fract(atan(c.x, c.z) / 3.14159265), head = pow(u, 2.2) * (1.0 - smoothstep(0.86, 1.0, u));
  float body = 1.0 - smoothstep(0.03, 0.044, d), halo = pow(max(0.0, 1.0 - d / A), 2.0) * (0.5 + 0.35 * head);
  float core = 1.0 - smoothstep(0.012, 0.028, d); outgoingLight = mix(mix(uHalo, uCol, body), mix(uLit, vec3(1.0, 0.97, 0.88), smoothstep(0.0, 0.55, head + 0.12)), core); diffuseColor.a *= max(body, halo); }`);
// Column of light: the far wall burns behind whoever stands on the pad, the near wall is a thin veil that leaves the floor picture clear. opacity 0..1 = resting .. whisking.
export const hazeMat = (base) => patch(base, 'haze', {}, '', `{ float a = diffuseColor.a / max(opacity, 0.001), v = vMapUv.y; a = 1.0 - pow(1.0 - a, 0.4 + 3.4 * opacity); if (gl_FrontFacing) a *= mix(0.3, 0.36, opacity) * smoothstep(0.02, 0.3, v); a *= mix(0.5, 1.0, opacity); float hot = smoothstep(0.35, 1.0, opacity) * (1.0 - smoothstep(0.0, 0.07, v)); outgoingLight = mix(outgoingLight, vec3(1.0, 0.97, 0.88), hot * hot); diffuseColor.a = max(a, smoothstep(0.0, 0.5, hot)); }`);
// light standing on the floor: soft upright rays of different heights, open between them, so that what stands inside stays clear
export const hazeTex = (light) => picture('teleporter-haze-' + light, 256, 64, (g, w, h) => { const im = g.createImageData(w, h), a = new THREE.Color(deep(light, 0.08)).convertLinearToSRGB(); for (let x = 0; x < w; x++) { const u = x / w * TAU, ray = Math.max(0, 0.5 + 0.32 * Math.sin(u * 5) + 0.28 * Math.sin(u * 8 + 1.3)), tall = 0.45 + 0.55 * Math.min(1, ray); for (let y = 0; y < h; y++) { const v = 1 - (y + 0.5) / h, f = Math.max(0, 1 - v / tall), i = (y * w + x) * 4, wh = 0.35 * Math.max(0, ray * f - 0.55); im.data.set([a.r, a.g, a.b].map((q) => 255 * (q + (1 - q) * wh)), i); im.data[i + 3] = 255 * f ** 1.4 * (0.22 + 0.55 * Math.min(1, ray)); } } g.putImageData(im, 0, 0); });
