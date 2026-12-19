// W3-07 Home kit: small procedural models for catches and crops.
//   fishMesh(kit, fish)        a fish facing +Z (body, tail, fins, eye; shape by fight pattern), ~0.4 m at size 3
//   shadowMesh(kit, size)      a soft dark ellipse for a fish shadow (lies flat, faces +Z)
//   bugMesh(kit, bug)          a bug facing +Z (wings by class), ~0.1-0.2 m
//   findMesh(kit, find)        a fossil / relic / goods object
//   cropMesh(kit, crop, stage) stage 0 seed mound .. 1 sprout .. 2 growing .. 3 ripe (fruit shaped per crop)
//   crackMesh(kit)             a star-shaped dig crack decal
import * as THREE from 'three';

const geoCache = new Map();
const G = (key, make) => { let g = geoCache.get(key); if (!g) { g = make(); g.userData.shared = true; geoCache.set(key, g); } return g; };
const darker = (c, k = 0.35) => new THREE.Color(c).lerp(new THREE.Color(0), k).getHex();
const lighter = (c, k = 0.4) => new THREE.Color(c).lerp(new THREE.Color(0xffffff), k).getHex();

export function fishMesh(k, f) {
  const g = k.group(); const s = 0.12 + f.size * 0.07; const c = f.color;
  const long = f.pat === 'dasher' || /eel|gar|pike|marlin/i.test(f.name), flat = f.pat === 'diver' || /ray|flounder/i.test(f.name);
  const sx = flat ? 1.4 : 0.55, sy = flat ? 0.25 : 0.75, sz = long ? 2.6 : 1.5;
  const body = k.blob(s * 0.5, c, undefined, sx, sy, sz); body.position.y = -s * 0.5 * sy; g.add(body);
  const belly = k.blob(s * 0.42, lighter(c, 0.5), undefined, sx * 0.85, sy * 0.6, sz * 0.9); belly.position.set(0, -s * 0.5 * sy - s * 0.08, 0.01); g.add(belly);
  const tail = k.cone(s * 0.32, s * 0.45, darker(c, 0.15), 4); tail.rotation.x = -Math.PI / 2; tail.scale.set(flat ? 1.6 : 0.25, 1, 1); tail.position.set(0, 0, -s * 0.5 * sz - s * 0.4); tail.name = 'tail'; g.add(tail);
  const dorsal = k.cone(s * 0.18, s * 0.28, darker(c, 0.2), 4); dorsal.scale.z = 2.2; dorsal.scale.x = 0.2; dorsal.position.set(0, s * 0.5 * sy * 0.8, 0); g.add(dorsal);
  for (const sxx of [-1, 1]) { const e = k.sphere(s * 0.08, 0xffffff); e.position.set(sxx * s * 0.5 * sx * 0.7, s * 0.05 - s * 0.08, s * 0.5 * sz * 0.62); g.add(e); const p = k.sphere(s * 0.045, 0x111122); p.position.set(sxx * s * 0.5 * sx * 0.74, s * 0.05 - s * 0.045, s * 0.5 * sz * 0.66); g.add(p); }
  if (f.rarity === 'legend') { const st = k.blob(s * 0.12, k.glow(0xfff0a0), undefined, 1, 1, 1); st.position.set(0, s * 0.5 * sy + s * 0.2, s * 0.3); g.add(st); }
  return g;
}
export function shadowMesh(k, size) {
  const s = 0.25 + size * 0.17;
  const geo = G('shadow' + size, () => { const g = new THREE.CircleGeometry(s, 20); g.rotateX(-Math.PI / 2); g.scale(0.45, 1, 1); return g; });
  const m = new THREE.Mesh(geo, k.mat(0x0a1a2a, { transparent: true, opacity: 0.42, depthWrite: false }));
  m.castShadow = false; m.receiveShadow = false; m.renderOrder = 2; return m;
}
export function bugMesh(k, b) {
  const g = k.group(); const s = 0.06 + Math.min(0.12, b.value / 4000); const c = b.color;
  const body = k.blob(s * 0.5, darker(c, 0.25), undefined, 0.8, 0.7, 1.6); g.add(body);
  const head = k.sphere(s * 0.28, darker(c, 0.5)); head.position.set(0, s * 0.1, s * 0.7); g.add(head);
  for (const sx of [-1, 1]) { const ant = k.cyl(0.004, 0.004, s * 0.5, 0x222222, 4); ant.position.set(sx * s * 0.1, s * 0.4, s * 0.8); ant.rotation.set(0.6, 0, sx * 0.4); g.add(ant); }
  const winged = ['flutter', 'glow', 'swarm'].includes(b.cls) || /fly|moth|wing|wasp|bee|cicada|dragonfly|gnat|midge/i.test(b.name);
  const w = k.group(); w.name = 'wings'; w.position.y = s * 0.5; g.add(w);
  if (winged) {
    const wm = b.cls === 'glow' ? k.mat(c, { emissive: c, emissiveIntensity: 0.6, transparent: true, opacity: 0.85 }) : k.mat(c, { transparent: true, opacity: 0.9, side: THREE.DoubleSide });
    for (const sx of [-1, 1]) { const wing = new THREE.Mesh(G('wing', () => { const gg = new THREE.CircleGeometry(1, 14); gg.scale(1, 0.62, 1); gg.rotateX(-Math.PI / 2); gg.translate(1, 0, 0); return gg; }), wm); wing.scale.setScalar(s * 0.9); wing.scale.x *= sx; wing.name = sx < 0 ? 'wingL' : 'wingR'; w.add(wing); }
  } else {
    const shell = k.blob(s * 0.48, c, undefined, 0.9, 0.55, 1.4); shell.position.y = s * 0.12; g.add(shell);
    for (let i = -1; i <= 1; i++) for (const sx of [-1, 1]) { const l = k.cyl(0.004, 0.004, s * 0.5, 0x222222, 4); l.position.set(sx * s * 0.3, 0, i * s * 0.3); l.rotation.z = sx * 1.1; g.add(l); }
  }
  if (b.cls === 'glow') { const gl = k.sphere(s * 0.3, k.glow(lighter(c, 0.5))); gl.position.set(0, 0, -s * 0.6); gl.name = 'glowTail'; g.add(gl); }
  return g;
}
export function findMesh(k, f) {
  const g = k.group();
  if (f.group === 'fossil') {
    const bone = 0xe8dcc0; const n = 3 + (f.name.length % 3);
    for (let i = 0; i < n; i++) { const b = k.capsule(0.03, 0.18, bone); b.rotation.z = Math.PI / 2 + (i - n / 2) * 0.25; b.position.set(0, 0.02, (i - n / 2) * 0.07); g.add(b); }
    const knob = k.sphere(0.06, darker(bone, 0.1)); knob.position.set(0.1, 0, 0); g.add(knob);
  } else if (f.group === 'relic') {
    const cols = { 'Cracked Crown': 0xe8c040, 'Sun Dial Shard': 0xb8b0a4, 'Tin Soldier Captain': 0x5a7ac8, 'Mossy Music Box': 0x8a6a3a, 'Painted Urn': 0x3a8ac8, 'Lost Compass': 0xd8a040 };
    const c = cols[f.name] || 0xc8a040;
    if (/Crown/.test(f.name)) { g.add(k.cyl(0.12, 0.12, 0.1, c, 14)); for (let i = 0; i < 5; i++) { const t = k.cone(0.03, 0.07, c, 4); const a = (i / 5) * Math.PI * 2; t.position.set(Math.cos(a) * 0.11, 0.1, Math.sin(a) * 0.11); g.add(t); } }
    else if (/Urn/.test(f.name)) { g.add(k.blob(0.12, c, undefined, 1, 1.3, 1)); const n = k.cyl(0.05, 0.07, 0.08, c, 12); n.position.y = 0.28; g.add(n); }
    else if (/Soldier/.test(f.name)) { g.add(k.capsule(0.05, 0.14, c)); const h = k.cyl(0.04, 0.04, 0.08, 0x2a2a2a, 10); h.position.y = 0.24; g.add(h); }
    else { g.add(k.roundedBox(0.22, 0.12, 0.18, 0.02, c)); const t = k.cyl(0.05, 0.05, 0.02, 0xfff4c8, 12); t.position.y = 0.12; g.add(t); }
  } else { g.add(k.blob(0.12, f.name.includes('Geode') ? 0x8a6aa8 : f.name.includes('Pouch') ? 0xc84a3a : 0xa89a7a, undefined, 1.1, 0.8, 1)); const sp = k.star(0.06, 0.02, k.glow(0xffe27a)); sp.position.y = 0.18; g.add(sp); }
  return g;
}
export function cropMesh(k, crop, stage, opts = {}) {
  const g = k.group(); const c = crop.color;
  if (stage <= 0) { const m = k.blob(0.16, 0x5a3a24, undefined, 1.4, 0.35, 1); g.add(m); for (let i = 0; i < 3; i++) { const s = k.sphere(0.02, 0xe8d8a0); s.position.set((i - 1) * 0.06, 0.03, 0); g.add(s); } return g; }
  const leaf = crop.soil === 'water' ? 0x3a8a5a : crop.soil === 'sand' ? 0x6aa85a : 0x4aa84a;
  const h = stage === 1 ? 0.18 : stage === 2 ? 0.45 : 0.6;
  if (crop.tree) {
    const th = stage === 1 ? 0.5 : stage === 2 ? 1.2 : 2.0; const tr = k.cyl(0.05 * th, 0.08 * th, th * 0.55, 0x7a5232, 10); g.add(tr);
    const ball = k.leafBall(0.35 * th, 0x4a9a3a); ball.position.y = th * 0.45; g.add(ball);
    if (stage >= 3) for (let i = 0; i < 6; i++) { const a = i * 1.05; const fr = k.sphere(0.09, c); fr.position.set(Math.cos(a) * 0.55 * th * 0.45, th * 0.55 + Math.sin(i * 2) * 0.2, Math.sin(a) * 0.55 * th * 0.45); g.add(fr); }
    return g;
  }
  const n = stage === 1 ? 2 : 4;
  for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + 0.3; const l = k.blob(0.07, leaf, undefined, 0.6, 2.2 * (h / 0.6), 0.35); l.position.set(Math.cos(a) * 0.04, 0, Math.sin(a) * 0.04); l.rotation.set(Math.sin(a) * 0.5, a, Math.cos(a) * 0.5); g.add(l); }
  if (stage >= 2 && /Corn|Wheat|Sunflower|Beanstalk|Moonflower/.test(crop.name)) { const st = k.cyl(0.02, 0.025, h * 1.4, leaf, 6); g.add(st); }
  if (stage >= 3) {
    const nm = crop.name;
    if (/Turnip|Carrot|Potato|Spark Root/.test(nm)) { const top = k.blob(0.1, c, undefined, 1, 0.7, 1); top.position.y = -0.02; g.add(top); }
    else if (/Pumpkin|Melon/.test(nm)) { const big = opts.giant ? 0.5 : 0.24; const p = k.blob(big, c, undefined, 1.2, 0.85, 1.1); g.add(p); if (/Pumpkin/.test(nm)) { const st = k.cyl(0.02, 0.03, 0.08, 0x5a7a3a, 6); st.position.y = big * 1.65; g.add(st); } }
    else if (/Sunflower|Moonflower/.test(nm)) { const hd = k.group(); hd.position.y = h * 1.4; const d = k.cyl(0.16, 0.16, 0.04, c, 16); d.rotation.x = Math.PI / 2 - 0.3; hd.add(d); const ce = k.cyl(0.08, 0.08, 0.05, 0x6a4a2a, 12); ce.rotation.x = Math.PI / 2 - 0.3; ce.position.z = 0.01; hd.add(ce); g.add(hd); }
    else if (/Corn|Wheat/.test(nm)) { for (let i = 0; i < 2; i++) { const e = k.capsule(0.035, 0.12, c); e.position.set((i - 0.5) * 0.08, h * 0.8, 0.03); e.rotation.z = (i - 0.5) * 0.5; g.add(e); } }
    else if (/Beanstalk/.test(nm)) { for (let i = 0; i < 5; i++) { const v = k.blob(0.09, 0x5ac85a, undefined, 1, 1, 1); v.position.set(Math.sin(i) * 0.05, h * 1.4 + i * 0.15, Math.cos(i) * 0.05); g.add(v); } }
    else if (/Cotton/.test(nm)) { for (let i = 0; i < 3; i++) { const b = k.sphere(0.06, 0xffffff); b.position.set(Math.cos(i * 2.1) * 0.08, h * 0.7, Math.sin(i * 2.1) * 0.08); g.add(b); } }
    else if (/Mushroom|Glowcap/.test(nm)) { g.children.length = 0; for (let i = 0; i < 3; i++) { const st = k.cyl(0.02, 0.025, 0.1, 0xf2ead8, 8); st.position.set((i - 1) * 0.08, 0, (i % 2) * 0.05); g.add(st); const cap = k.blob(0.06, k.mat(c, { emissive: c, emissiveIntensity: 0.5 }), undefined, 1, 0.6, 1); cap.position.set((i - 1) * 0.08, 0.09, (i % 2) * 0.05); g.add(cap); } }
    else if (/Kelp/.test(nm)) { for (let i = 0; i < 3; i++) { const kk = k.blob(0.05, c, undefined, 0.6, 4, 0.3); kk.position.x = (i - 1) * 0.06; g.add(kk); } }
    else if (/Cactus/.test(nm)) { const cb = k.capsule(0.08, 0.2, 0x5a9a4a); g.add(cb); const fr = k.sphere(0.05, c); fr.position.set(0, 0.32, 0.04); g.add(fr); }
    else { for (let i = 0; i < 3; i++) { const fr = k.sphere(0.05, c); const a = i * 2.1; fr.position.set(Math.cos(a) * 0.1, h * 0.45 + (i % 2) * 0.08, Math.sin(a) * 0.1); g.add(fr); } }
  }
  return g;
}
export function crackMesh(k) {
  const g = k.group();
  const mm = k.mat(0x3a2a1a, { layer: 2 });
  for (let i = 0; i < 4; i++) { const b = k.box(0.6, 0.012, 0.05, mm); b.rotation.y = (i * Math.PI) / 4; b.castShadow = false; g.add(b); }
  const dot = k.cyl(0.08, 0.08, 0.014, mm, 10); dot.castShadow = false; g.add(dot);
  const sp = k.star(0.08, 0.02, k.glow(0xffe27a)); sp.position.y = 0.05; sp.name = 'crackStar'; sp.castShadow = false; g.add(sp);
  return g;
}
export function holeMesh(k) {
  const g = k.group(); const d = k.cyl(0.35, 0.3, 0.02, 0x2a1a0a, 16); d.castShadow = false; g.add(d);
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; const c = k.blob(0.09, 0x6a4a2a, undefined, 1.3, 0.6, 1); c.position.set(Math.cos(a) * 0.42, 0, Math.sin(a) * 0.42); g.add(c); }
  return g;
}
