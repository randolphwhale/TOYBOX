import { Model, THREE, M, V3, TAU, picture, tint, css, clamp } from '../worldkit.js';
// Third round, calmer: a street lamp from six plain shapes. A heavy round foot, a tapered post with one ring halfway, a square cup, a flared block of warm glass
// held by four slim corner bars, and a sloped roof cap. One iron colour with no painted detail; the light is the only accent.
// Nodes: `lantern` (pivot at its seat on the post, y 2.5), `halo` (sprite, only when lit, centred on the game's light at y 3.05).
const IRON = 0x24346a, WARM = 0xffd27a, LIGHT_Y = 3.05, SEAT = 2.5, Q = Math.SQRT2; // Q: half width of a square -> its corner radius
const GLASS = { h0: 0.2, y0: 2.68, h1: 0.325, y1: 3.24 }, EAVE = 0.44, SPAN = 0.76; // SPAN: metres the glass picture covers

// ------------------------------------------------------------------ shapes
const geo = (pos, nor, uv, col) => { const g = new THREE.BufferGeometry(), F = THREE.Float32BufferAttribute; g.setAttribute('position', new F(pos, 3)); g.setAttribute('normal', new F(nor, 3)); g.setAttribute('uv', new F(uv, 2)); if (col) g.setAttribute('color', new F(col, 3)); return g; };
// A turned or square casting. P = [[radius, y], ...] upward; every band is flat up its height and meets the next in a crisp edge. n sides, smooth round or `flat` with one side to +Z.
function cast(P, n, flat = false) {
  const pos = [], nor = [], ang = (i) => (i + (flat ? 0.5 : 0)) / n * TAU;
  for (let j = 0; j < P.length - 1; j++) {
    const [r0, y0] = P[j], [r1, y1] = P[j + 1], c = flat ? Math.cos(Math.PI / n) : 1, dr = (r0 - r1) * c, len = Math.hypot(dr, y1 - y0), out = (y1 - y0) / len, up = dr / len;
    for (let i = 0; i < n; i++) {
      const q = [[i, r0, y0], [i + 1, r0, y0], [i + 1, r1, y1], [i, r1, y1]].map(([s, r, y]) => { const a = ang(s), f = flat ? ang(i + 0.5) : a; return [[Math.sin(a) * r, y, Math.cos(a) * r], [Math.sin(f) * out, up, Math.cos(f) * out]]; });
      for (const t of [r0 > 1e-5 && [0, 1, 2], r1 > 1e-5 && [0, 2, 3]]) if (t) for (const k of t) { pos.push(...q[k][0]); nor.push(...q[k][1]); }
    }
  }
  return geo(pos, nor, new Array(pos.length / 3 * 2).fill(0.5));
}
const corner = (i, h, y) => { const a = (i + 0.5) / 4 * TAU; return V3(Math.sin(a) * h * Q, y, Math.cos(a) * h * Q); }; // corner i of a square of half width h
const quad = (o, q, col) => { const n = q[1].clone().sub(q[0]).cross(q[3].clone().sub(q[0])).normalize(); for (const k of [0, 1, 2, 0, 2, 3]) { o.p.push(...q[k].toArray()); o.n.push(...n.toArray()); if (col) o.c.push(...col[k]); } };
// Slim corner bar following the slope of the glass, standing `d` proud of it; what lies inside the glass is left out.
function bar(i, w = 0.05, d = 0.018, b = 0.012) {
  const a = (i + 0.5) / 4 * TAU, sx = Math.sign(Math.sin(a)), sz = Math.sign(Math.cos(a)), o = { p: [], n: [] };
  const sec = (h, y) => [[h - w, h - 0.01], [h - w, h + d], [h + d - b, h + d], [h + d, h + d - b], [h + d, h - w], [h - 0.01, h - w]].map(([x, z]) => V3(x * sx, y, z * sz)), A = sec(GLASS.h0, GLASS.y0 - SEAT), B = sec(GLASS.h1, GLASS.y1 - SEAT);
  for (let k = 0; k < 5; k++) quad(o, sx * sz > 0 ? [A[k], A[k + 1], B[k + 1], B[k]] : [A[k + 1], A[k], B[k], B[k + 1]]);
  return geo(o.p, o.n, new Array(o.p.length / 3 * 2).fill(0.5));
}
// The four panes. The picture is laid on flat, in metres round the light, so nothing drawn on it bends where the two triangles of a pane meet.
function panes() {
  const o = { p: [], n: [] }, uv = [], { h0, y0, h1, y1 } = GLASS; for (let i = 0; i < 4; i++) { quad(o, [corner(i, h0, y0 - SEAT), corner(i + 1, h0, y0 - SEAT), corner(i + 1, h1, y1 - SEAT), corner(i, h1, y1 - SEAT)]); const t = [[-h0, y0], [h0, y0], [h1, y1], [-h1, y1]].map(([x, y]) => [0.5 + x / SPAN, 0.5 + (y - LIGHT_Y) / SPAN]); for (const k of [0, 1, 2, 0, 2, 3]) uv.push(...t[k]); }
  return geo(o.p, o.n, uv);
}
// Underside of the eave, from the glass out to the lip: lamp light fading into the colour of the iron.
function eave(y, inner, outer) {
  const o = { p: [], n: [], c: [] }; for (let i = 0; i < 4; i++) quad(o, [corner(i, EAVE, y), corner(i, GLASS.h1 - 0.01, y), corner(i + 1, GLASS.h1 - 0.01, y), corner(i + 1, EAVE, y)], [outer, inner, inner, outer]);
  return geo(o.p, o.n, Array.from({ length: o.p.length / 3 }, () => [0.02, 0.02]).flat(), o.c);
}

// Painted iron: one flat colour with a low sheen. The sheen is capped, because Phong shine turns white at a glancing angle and a whole roof face flashed pale from the ground.
const IM = new Map();
function ironMat(c) { const k = new THREE.Color(c).getHex(); if (!IM.has(k)) { const a = M(k, { kind: 'gloss', reflect: 0.03, glow: 0.2, rim: 0.12 }), b = a.clone(); b.onBeforeCompile = (s, r) => { a.onBeforeCompile(s, r); s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directSpecular = min(reflectedLight.directSpecular, vec3(0.03));'); }; b.customProgramCacheKey = () => 'lampIron'; b.specular.set(0x161a26); b.shininess = 30; IM.set(k, b); } return IM.get(k); }

// ------------------------------------------------------------------ glass and light
// A pane turned almost edge-on takes the colour of the iron, so it never shows as a broken bright line between two bars. The eave (facing down) is left alone.
const GM = new Map();
function sideOn(a, paint) {
  const c = new THREE.Color(paint).multiplyScalar(0.7), k = a.uuid + c.getHex(); if (GM.has(k)) return GM.get(k); const m = a.clone(); GM.set(k, m);
  m.onBeforeCompile = (s, r) => {
    a.onBeforeCompile(s, r); s.uniforms.uIron = { value: c };
    s.vertexShader = 'varying float vFace;\n' + s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvFace = abs(normal.y) > 0.9 ? 1.0 : dot(normalize(normalMatrix * normal), normalize(-mvPosition.xyz));');
    s.fragmentShader = 'varying float vFace; uniform vec3 uIron;\n' + s.fragmentShader.replace('#include <opaque_fragment>', 'outgoingLight = mix(uIron, outgoingLight, smoothstep(0.08, 0.24, vFace));\n#include <opaque_fragment>');
  };
  m.customProgramCacheKey = () => 'lampGlass' + a.type; return m;
}
const hex = (c) => new THREE.Color(c).getHexString(), hsl = (c) => new THREE.Color(c).getHSL({}), rgb = (c) => new THREE.Color(c).toArray();
const radial = (g, w, r, stops) => { const q = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, r); for (const [t, c] of stops) q.addColorStop(t, c); g.fillStyle = q; g.fillRect(0, 0, w, w); };
// A deeper or paler shade of the light: warm colours go towards orange, cool ones towards blue, white stays white.
const glow = (c, l, turn = 0) => { const h = hsl(c); return tint(c, l, h.s > 0.15 ? 0.1 : 0, h.s < 0.15 ? 0 : h.h < 0.17 || h.h > 0.92 ? -turn : h.h > 0.42 && h.h < 0.72 ? turn : 0); };
const pale = (c, k) => css(new THREE.Color(c).lerp(new THREE.Color(0xffffff), k));
// Lit glass: one soft pool of light, pale in the middle. The corner texel is white, for the eave.
const litGlass = (c) => picture('lamp_post_lit_' + hex(c), 128, 128, (g, w) => { radial(g, w, 70, [[0, pale(c, 0.72)], [0.18, pale(c, 0.55)], [0.5, css(glow(c, -0.02))], [1, css(glow(c, -0.17, 0.02))]]); g.fillStyle = '#fff'; g.fillRect(0, w - 7, 7, 7); });
// Unlit glass: pale blue with one broad slanting reflection.
const coldGlass = () => picture('lamp_post_cold', 128, 128, (g, w) => { const q = g.createLinearGradient(0, 0, 0, w); q.addColorStop(0.2, '#7fb4d8'); q.addColorStop(0.95, '#a9d3ea'); g.fillStyle = q; g.fillRect(0, 0, w, w); g.fillStyle = '#cfeaf6'; g.beginPath(); g.moveTo(78, 0); g.lineTo(108, 0); g.lineTo(62, w); g.lineTo(32, w); g.fill(); });
// The glow round the lantern: the light's own colour, deepened so it stays gold over a blue or a night sky, thinning to nothing with no edge anywhere.
const haloTex = (c) => picture('lamp_post_halo_' + hex(c), 128, 128, (g, w) => radial(g, w, 63, Array.from({ length: 17 }, (_, i) => { const r = i / 16; return [r, css(glow(c, hsl(c).s < 0.15 ? 0 : -0.11 + 0.07 * r, 0.01), (1 - r * r) ** 1.7)]; })));
// The halo is a flat sprite through the middle of the lantern. It is tested for depth 0.65 m further back, so it glows round the iron and never cuts a line across it.
// The game clones this material for each lamp, so the clone carries the same change.
function haloMat(c) {
  const hook = (m) => { m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('gl_Position = projectionMatrix * mvPosition;', 'gl_Position = projectionMatrix * mvPosition; { vec4 q = projectionMatrix * (mvPosition - vec4(0.0, 0.0, 0.65, 0.0)); gl_Position.z = q.z / q.w * gl_Position.w; }'); }; m.customProgramCacheKey = () => 'lampHalo'; m.clone = () => hook(new THREE.SpriteMaterial().copy(m)); return m; };
  return hook(new THREE.SpriteMaterial({ map: haloTex(c), transparent: true, depthWrite: false, opacity: 0.27, blending: THREE.NormalBlending, fog: false }));
}

function pose(g, t) { const h = g.getObjectByName('halo'); if (!h) return; const k = Math.sin(t * TAU / 4) * 0.7 + Math.sin(t * TAU / 2 + 0.8) * 0.3; h.material.opacity = 0.27 + 0.03 * k; h.scale.setScalar(1.7 + 0.05 * k); } // a slow breath, loops every 4 s

export default {
  id: 'lamp_post', label: 'Lamp Post', family: 'Scenery', size: [0.88, 3.62, 0.88],
  build(opts = {}) {
    const lit = opts.state !== 'off', light = new THREE.Color(opts.color ?? WARM).getHex(), paint = opts.iron ?? IRON, m = new Model(), iron = ironMat(paint);
    m.add(cast([[0, 0], [0.36, 0], [0.275, 0.3], [0.25, 0.325], [0, 0.325]], 40), iron); // foot
    m.add(cast([[0.14, 0.31], [0.078, SEAT + 0.03]], 24), iron); // post
    m.add(cast([[0.09, 1.19], [0.175, 1.205], [0.19, 1.22], [0.19, 1.31], [0.175, 1.325], [0.09, 1.345]], 32), iron); // ring
    const L = m.node('lantern', [0, SEAT, 0]), y = (v) => v - SEAT, I = { in: L };
    m.add(cast([[0, 0], [0.1 * Q, 0], [0.245 * Q, y(2.64)], [0.245 * Q, y(2.69)], [0.23 * Q, y(2.705)], [0, y(2.705)]], 4, true), iron, I); // cup
    for (let i = 0; i < 4; i++) m.add(bar(i), iron, I);
    m.add(cast([[EAVE * Q, y(3.23)], [EAVE * Q, y(3.275)], [(EAVE - 0.02) * Q, y(3.295)], [0.04 * Q, y(3.62)], [0, y(3.62)]], 4, true), iron, I); // roof cap
    // offset -1 sets the glass back by its slope to the eye: a pane seen exactly edge-on otherwise sparkles through the bars and roof as a dotted line
    const glass = sideOn(lit ? M(0xffffff, { tex: litGlass(light), kind: 'glow', offset: -1 }) : M(0xffffff, { tex: coldGlass(), kind: 'gloss', reflect: 0.04, glow: 0.15, offset: -1 }), paint), G = { ...I, ao: false };
    m.add(panes(), glass, G);
    if (lit) m.add(eave(y(3.23), rgb(glow(light, -0.12, 0.03)), rgb(tint(paint, 0.02))), glass, G); else m.add(eave(y(3.23), [2, 2, 2], [2, 2, 2]), iron, G);
    const g = m.done({ ao: 0.4 }), LN = g.getObjectByName('lantern'); LN.traverse((o) => { if (o.isMesh) { o.castShadow = true; if (o.material === glass) o.receiveShadow = false; } });
    if (lit) { const h = new THREE.Sprite(haloMat(light)); h.name = 'halo'; h.position.y = y(LIGHT_Y); h.scale.setScalar(1.7); h.renderOrder = 2; LN.add(h); }
    return g;
  },
  animate: pose,
  variants: [{ label: 'On', opts: { state: 'on' } }, { label: 'Off', opts: { state: 'off' } }, { label: 'On, blue light', opts: { state: 'on', color: '#7fc4ff' } }],
  palette: [{ key: 'iron', label: 'Iron', design: '#24346a' }, { key: 'color', label: 'Light', design: '#ffd27a' }],
  hitbox: [
    { type: 'cylinder', size: [0.33, 0.33], pos: [0, 0, 0], note: 'foot' }, { type: 'cylinder', size: [0.125, 2.25], pos: [0, 0.3, 0], note: 'post' },
    { type: 'box', size: [0.58, 0.64, 0.58], pos: [0, 2.6, 0], note: 'lantern' }, { type: 'box', size: [0.88, 0.08, 0.88], pos: [0, 3.22, 0], note: 'eave' }, { type: 'box', size: [0.46, 0.24, 0.46], pos: [0, 3.3, 0], note: 'roof' },
  ],
  blurb: 'A plain iron street lamp: a tapered post with one ring, and a square lantern of glowing glass under a sloped roof. This version drops the brass, the panels, the fluting and the painted edges.',
  notes: 'The post, foot, ring and roof are one iron colour, and the light is the only accent. It can be on or off, the light and the iron can be any colour, and everything you see is solid. The game puts its light in the middle of the glass.',
};
