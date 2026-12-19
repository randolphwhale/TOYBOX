// dune scenery (no create): sandstone & sand building blocks, dune slopes / hills / crescents / bowls (curved surfaces),
// tomb walls & corridors, curved wall, columns, obelisk, pyramids, statues, palms, oasis, gateways, arches, market, props.
import * as THREE from 'three';
import { box, cyl, cylVolume, ellipsoid, surface, ramp, quarterPipe, hill, arcBridge, stairs, oneWay, waterVolume } from '../../collision/shapes.js';
import { D, C, tombBlock, glyphBand, glyph, GLYPHS, column, obelisk, palmTree, sandMound, sunDisc, jackalHead, urn, canopic, ball, cylC, coneC, torusC } from './models.js';
import { stepsFor, stairMeshes, partScale } from '../../terrain/index.js';

const sc = (id, label, description, size, buildMesh, colliders, extra = {}) => ({
  id, category: extra.category || 'land', label, description, size, scaleMode: extra.scaleMode || 'xyz', tier: extra.tier ?? 0, tags: ['scenery', ...(extra.tags || [])], props: extra.props || {},
  buildMesh, colliders,
});
// heightfield mesh matching a surface() collider (top(u,v) in 0..1 of h, u along x, v along z, both -1..1)
function surfMesh(kit, w, h, d, top, mat, seg = 24, skirt = true) {
  const g = new THREE.PlaneGeometry(w, d, seg, seg); g.rotateX(-Math.PI / 2); const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const u = (p.getX(i) / w) * 2, v = (p.getZ(i) / d) * 2; p.setY(i, Math.max(0, top(u, v)) * h); }
  g.computeVertexNormals(); const m = kit.mesh(g, mat); const grp = kit.group(m);
  if (skirt) { const b = kit.box(w * 0.999, 0.02, d * 0.999, mat); grp.add(b); }
  return grp;
}
const ripple = (kit, F, w, d, y, n = 4) => { const g = kit.group(); for (let i = 0; i < n; i++) { const r = kit.box(w * (0.5 + 0.1 * (i % 3)), 0.03, 0.08, F.m('sandDark')); r.position.set((i % 2 ? 0.2 : -0.2) * w * 0.3, y, -d / 2 + d * (i + 0.5) / n); g.add(r); } return g; };

export const sandstoneBlock = sc('dune_sandstone_block', 'Glyph Sandstone Block', 'Carved sandstone block with a lapis glyph band', [2, 2, 2],
  (part, kit) => tombBlock(kit, 2, 2, 2), () => [box(2, 2, 2)], { tags: ['block', 'stone', 'wall', 'tomb'] });
export const sandFloor = sc('dune_sand_floor', 'Dune Floor', 'Big slab of rippled golden sand to build on', [8, 1, 8],
  (part, kit) => { const F = D(kit); const g = kit.group(F.panel(8, 1, 8, 'sand', 0.15)); g.add(ripple(kit, F, 8, 8, 1.0, 6)); return g; }, () => [box(8, 1, 8)], { tags: ['ground', 'floor', 'sand', 'desert'] });
export const duneSlope = sc('dune_dune_slope', 'Dune Slope', 'Straight sand slope (ramp rising toward +Z)', [4, 2, 6],
  (part, kit) => { const F = D(kit); const g = kit.group(kit.wedge(4, 2, 6, F.m('sand'))); for (let i = 0; i < 3; i++) { const r = kit.box(3.4, 0.03, 0.1, F.m('sandDark')); r.position.set(0, (i + 1) * 0.5 + 0.02, -3 + (i + 1) * 1.5); g.add(r); } return g; },
  () => [ramp(4, 2, 6)], { tags: ['ramp', 'slope', 'sand', 'incline'] });
export const duneHill = sc('dune_dune_hill', 'Rolling Dune', 'Smooth round dune hill', [8, 2.5, 8],
  (part, kit) => surfMesh(kit, 8, 2.5, 8, (u, v) => { const r = Math.min(1, Math.hypot(u, v)); return 0.5 + 0.5 * Math.cos(Math.PI * r); }, D(kit).m('sand')),
  () => [hill(8, 2.5, 8)], { tags: ['hill', 'mound', 'sand', 'curve'] });
const crescent = (u, v) => { const r = Math.hypot(u, v + 0.9); const k = (r - 1.05) / 0.45; return Math.max(0, 1 - k * k) * (v > -0.95 ? 1 : 0) * Math.min(1, (1 - Math.abs(u)) * 3); };
export const duneCrescent = sc('dune_dune_crescent', 'Crescent Dune', 'Wind-curved crescent dune: a curved ridge to run along and leap from', [10, 3, 8],
  (part, kit) => surfMesh(kit, 10, 3, 8, crescent, D(kit).m('sand'), 32), () => [surface(10, 3, 8, crescent)], { tags: ['curve', 'ridge', 'dune', 'sand', 'slope'] });
const wave = (u, v) => 0.5 + 0.5 * Math.cos(Math.PI * v);
export const duneRidge = sc('dune_dune_ridge', 'Dune Ridge', 'Long wavy sand ridge (curved cross-section)', [8, 2, 4],
  (part, kit) => surfMesh(kit, 8, 2, 4, wave, D(kit).m('sand'), 20), () => [surface(8, 2, 4, wave)], { tags: ['ridge', 'curve', 'sand', 'hill'] });
export const duneBowl = sc('dune_dune_bowl', 'Dune Bowl', 'Curved sand bank (quarter-pipe) for wall runs and launches', [4, 3, 4],
  (part, kit) => { const F = D(kit); return kit.group(kit.quarterPipe(4, 3, 4, F.m('sand'))); }, () => [quarterPipe(4, 3, 4)], { tags: ['quarter pipe', 'curve', 'bank', 'sand', 'slope'] });
export const sandDrift = sc('dune_sand_drift', 'Sand Drift', 'Little heap of blown sand (gentle bump)', [3, 0.8, 3],
  (part, kit) => surfMesh(kit, 3, 0.8, 3, (u, v) => { const r = Math.min(1, Math.hypot(u, v)); return 0.5 + 0.5 * Math.cos(Math.PI * r); }, D(kit).m('sand'), 12), () => [hill(3, 0.8, 3)], { tags: ['mound', 'sand', 'bump'] });
export const tombStairs = sc('dune_tomb_stairs', 'Tomb Stairs', 'Worn sandstone steps rising toward +Z', [3, 2, 4],
  (part, kit) => { const F = D(kit); const g = kit.group(); const n = stepsFor(part, 5); if (n > 10) g.add(stairMeshes(kit, 3, 2, 4, n, [F.m('stoneDark'), F.m('stone')], partScale(part))); else for (let i = 0; i < n; i++) { const s = F.panel(3, (2 * (i + 1)) / n, 4 / n, i % 2 ? 'stone' : 'stoneDark', 0.04); s.position.z = -2 + (4 / n) * (i + 0.5); g.add(s); } for (const sx of [-1, 1]) { const b = kit.box(0.1, 0.1, 4, F.m('lapis')); b.position.set(sx * 1.45, 0.02, 0); g.add(b); } return g; },
  (part) => stairs(3, 2, 4, stepsFor(part, 5)), { tags: ['stairs', 'steps', 'ramp', 'tomb'] });
export const tombWall = sc('dune_tomb_wall', 'Glyph Wall', 'Painted tomb wall covered in sunscript glyphs', [4, 4, 0.8],
  (part, kit) => { const F = D(kit); const g = tombBlock(kit, 4, 4, 0.8, { band: false }); for (let r = 0; r < 2; r++) for (let i = 0; i < 4; i++) { const gl = glyph(kit, GLYPHS[(i + r * 4) % 8], 0.7, r ? 'lapis' : 'gold'); gl.position.set(-1.35 + i * 0.9, 1.0 + r * 1.3, 0.42); g.add(gl); } const b = glyphBand(kit, 3.8, 0.3, 'turq'); b.position.set(0, 3.3, 0.42); g.add(b); const b2 = glyphBand(kit, 3.8, 0.25); b2.position.set(0, 0.4, 0.42); g.add(b2); return g; },
  () => [box(4, 4, 0.8)], { tags: ['wall', 'tomb', 'glyph', 'mural'] });
export const curvedWall = sc('dune_curved_wall', 'Curved Tomb Wall', 'Quarter-circle sandstone wall (radius 4) for round chambers and arenas', [4.6, 3, 4.6],
  (part, kit) => { const F = D(kit); const g = kit.group(); const n = 10, R = 4;
    for (let i = 0; i < n; i++) { const a = ((i + 0.5) / n) * Math.PI / 2; const seg = F.panel(0.6, 3, 2 * R * Math.sin(Math.PI / (4 * n)) + 0.06, i % 2 ? 'stone' : 'stoneDark', 0.02); seg.position.set(Math.sin(a) * R, 0, Math.cos(a) * R); seg.rotation.y = a + Math.PI / 2; g.add(seg);
      const cap = kit.box(0.7, 0.14, 2 * R * Math.sin(Math.PI / (4 * n)) + 0.08, F.m('lapis')); cap.position.set(Math.sin(a) * R, 3, Math.cos(a) * R); cap.rotation.y = a + Math.PI / 2; g.add(cap); }
    for (let i = 0; i < 4; i++) { const a = ((i + 0.5) / 4) * Math.PI / 2; const gl = glyph(kit, GLYPHS[i * 2], 0.7, 'gold'); gl.position.set(Math.sin(a) * (R - 0.32), 1.1, Math.cos(a) * (R - 0.32)); gl.rotation.y = a + Math.PI; g.add(gl); }
    return kit.group(kit.at(g, -2, 0, -2)); },
  () => { const out = []; for (let i = 0; i <= 8; i++) { const a = (i / 8) * Math.PI / 2; out.push(cyl(0.45, 3, [-2 + Math.sin(a) * 4, 0, -2 + Math.cos(a) * 4])); } return out; }, { scaleMode: 'none', tags: ['wall', 'curve', 'round', 'arena', 'tomb'] });
export const tombCorridor = sc('dune_tomb_corridor', 'Tomb Corridor', 'Roofed corridor segment with glyph walls (walk through along Z; roof walkable)', [4, 3.6, 4],
  (part, kit) => { const F = D(kit); const g = kit.group(); for (const sx of [-1, 1]) { const w = tombBlock(kit, 0.6, 3.2, 4, { band: false }); w.position.x = sx * 1.7; g.add(w); const b = glyphBand(kit, 3.8, 0.3); b.rotation.y = -sx * Math.PI / 2; b.position.set(sx * 1.38, 2.2, 0); g.add(b); }
    const roof = F.panel(4, 0.4, 4, 'stoneDark', 0.05); roof.position.y = 3.2; g.add(roof); const fl = kit.box(2.8, 0.05, 4, F.m('lapis')); g.add(fl); for (let i = 0; i < 4; i++) { const t = kit.box(2.8, 0.06, 0.12, F.m('gold')); t.position.set(0, 0.01, -1.5 + i); g.add(t); } return g; },
  () => [box(0.6, 3.2, 4, [-1.7, 0, 0]), box(0.6, 3.2, 4, [1.7, 0, 0]), box(4, 0.4, 4, [0, 3.2, 0])], { tags: ['tunnel', 'corridor', 'hall', 'tomb'] });
export const lotusColumn = sc('dune_lotus_column', 'Lotus Column', 'Tall sandstone column with lapis bands and a papyrus capital (flat top)', [1.4, 5, 1.4],
  (part, kit) => column(kit, 5, 0.42), () => [cyl(0.5, 5)], { tags: ['pillar', 'column', 'temple'] });
export const brokenColumn = sc('dune_broken_column', 'Broken Column', 'Toppled column stump with a fallen drum beside it', [2.6, 2.2, 1.6],
  (part, kit) => { const F = D(kit); const g = kit.group(); const base = kit.cyl(0.55, 0.6, 0.3, F.m('stoneDark'), 12); g.add(base); const s = kit.cyl(0.4, 0.42, 1.9, F.m('stone'), 12); s.position.y = 0.3; g.add(s); const top = kit.cone(0.42, 0.4, F.m('stone'), 7); top.position.y = 2.2; top.rotation.z = 0.4; top.scale.y = 0.5; g.add(top);
    const drum = cylC(kit, 0.4, 0.4, 0.9, F.m('stone'), 12); drum.rotation.z = Math.PI / 2; drum.position.set(1.4, 0.4, 0.2); g.add(drum); const b = cylC(kit, 0.41, 0.41, 0.15, F.m('lapis'), 12); b.rotation.z = Math.PI / 2; b.position.set(1.4, 0.4, 0.2); g.add(b); return g; },
  () => [cyl(0.45, 2.2), box(0.9, 0.8, 0.8, [1.4, 0, 0.2])], { tags: ['pillar', 'ruin', 'rubble'] });
export const obeliskPart = sc('dune_obelisk', 'Obelisk', 'Gold-capped obelisk carved with glyphs', [1.6, 6, 1.6],
  (part, kit) => obelisk(kit, 6, 1.0), () => [box(1.6, 0.5, 1.6), box(1.0, 6, 1.0)], { tags: ['monument', 'pillar', 'landmark'] });
export const stepPyramid = sc('dune_step_pyramid', 'Step Pyramid', 'Climbable stepped pyramid with a golden capstone shrine on top', [10, 5, 10],
  (part, kit) => { const F = D(kit); const g = kit.group(); for (let i = 0; i < 5; i++) { const w = 10 - i * 2; const s = F.panel(w, 1, w, i % 2 ? 'stone' : 'sandDark', 0.05); s.position.y = i; g.add(s); const b = kit.box(w + 0.02, 0.1, w + 0.02, F.m('lapis')); b.position.y = i + 0.85; g.add(b); } const cap = kit.cone(0.8, 1, F.m('gold'), 4); cap.rotation.y = Math.PI / 4; cap.position.y = 5; g.add(cap); return g; },
  () => [0, 1, 2, 3, 4].map((i) => box(10 - i * 2, i + 1, 10 - i * 2)), { tags: ['pyramid', 'steps', 'temple', 'landmark'] });
const pyr = (u, v) => 1 - Math.max(Math.abs(u), Math.abs(v));
export const smoothPyramid = sc('dune_smooth_pyramid', 'Great Pyramid', 'Smooth-sided pyramid you can run up (gentle 4-way slope) with a gold tip', [10, 4, 10],
  (part, kit) => { const F = D(kit); const geo = new THREE.ConeGeometry(Math.SQRT2 * 5, 4, 4, 1); geo.rotateY(Math.PI / 4); geo.translate(0, 2, 0); const g = kit.group(kit.mesh(geo, F.m('stone'))); const tip = kit.cone(0.9, 0.72, F.m('gold'), 4); tip.rotation.y = Math.PI / 4; tip.position.y = 3.28; g.add(tip); for (let i = 1; i < 4; i++) { const r = kit.box(10 * (1 - i / 4) * 1.005, 0.06, 10 * (1 - i / 4) * 1.005, F.m('stoneDark')); r.position.y = i; g.add(r); } return g; },
  () => [surface(10, 4, 10, pyr)], { tags: ['pyramid', 'slope', 'hill', 'landmark'] });
export const sphinxStatue = sc('dune_sphinx_statue', 'Sphinx Statue', 'A resting stone sphinx guardian (decor; climbable back)', [3, 3, 6],
  (part, kit) => { const F = D(kit); const g = kit.group(); g.add(F.panel(3.2, 0.4, 6, 'stoneDark', 0.06)); const b = kit.roundedBox(2, 1.3, 3.6, 0.5, F.m('stone')); b.position.set(0, 0.4, -0.6); g.add(b);
    for (const sx of [-1, 1]) { const l = kit.roundedBox(0.6, 0.5, 1.8, 0.2, F.m('stone')); l.position.set(sx * 0.7, 0.4, 1.8); g.add(l); } const nm = kit.roundedBox(1.6, 1.6, 0.6, 0.25, F.m('lapis')); nm.position.set(0, 1.1, 0.9); g.add(nm); for (let i = 0; i < 4; i++) { const s = kit.box(1.62, 0.08, 0.62, F.m('gold')); s.position.set(0, 1.3 + i * 0.3, 0.9); g.add(s); }
    const f = kit.roundedBox(0.9, 1.0, 0.6, 0.2, F.m('stone')); f.position.set(0, 1.4, 1.2); g.add(f); const e = F.eyes('slit'); e.scale.setScalar(0.8); e.position.set(0, 2.1, 1.52); g.add(e); return g; },
  () => [box(3.2, 0.4, 6), box(2, 1.7, 3.6, [0, 0, -0.6]), box(1.6, 2.7, 1.2, [0, 0, 1.1])], { tags: ['statue', 'sphinx', 'monument'] });
export const jackalStatue = sc('dune_jackal_statue', 'Jackal Guardian Statue', 'Seated obsidian jackal on a plinth (decor)', [1.4, 3, 1.8],
  (part, kit) => { const F = D(kit); const g = tombBlock(kit, 1.4, 1, 1.8); const b = kit.roundedBox(0.7, 1.1, 1.0, 0.25, F.m('obsidian')); b.position.set(0, 1, -0.2); g.add(b); const h = jackalHead(kit, 1.0); h.position.set(0, 2.05, 0.1); g.add(h); for (const sx of [-1, 1]) { const l = kit.box(0.16, 0.9, 0.16, F.m('obsidian')); l.position.set(sx * 0.2, 1, 0.45); g.add(l); } return g; },
  () => [box(1.4, 1, 1.8), box(0.8, 2.6, 1.1, [0, 0, -0.1])], { tags: ['statue', 'jackal', 'guardian', 'decor'] });
export const palm = sc('dune_palm', 'Date Palm', 'Oasis date palm with clusters of dates', [3, 5, 3],
  (part, kit) => palmTree(kit, 4.6), () => [cyl(0.25, 4.4)], { tags: ['tree', 'plant', 'oasis'] });
export const oasis = sc('dune_oasis_pool', 'Oasis Pool', 'Turquoise spring ringed with stones and reeds (swim in it)', [6, 1.2, 6],
  (part, kit) => { const F = D(kit); const g = kit.group(); for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; const r = kit.blob(0.55, F.m(i % 2 ? 'stone' : 'stoneDark'), undefined, 1.2, 0.7, 1); r.position.set(Math.cos(a) * 2.6, 0, Math.sin(a) * 2.6); g.add(r); }
    const fl = kit.cyl(2.5, 2.5, 0.1, F.m('sand'), 24); g.add(fl); const w = kit.cyl(2.4, 2.4, 0.9, kit.mat(0x3fd0d8, { transparent: true, opacity: 0.7 }), 24); w.castShadow = false; w.userData.passable='water'; g.add(w);
    for (let i = 0; i < 6; i++) { const a = i * 1.1; const reed = kit.cyl(0.03, 0.04, 1.2, F.m('palm'), 5); reed.position.set(Math.cos(a) * 2.2, 0.1, Math.sin(a) * 2.2); reed.rotation.z = 0.15; reed.userData.passable='reed'; g.add(reed); } const lily = kit.cyl(0.25, 0.25, 0.03, F.m('palm'), 10); lily.position.set(0.8, 0.9, -0.5); lily.userData.passable='lily'; g.add(lily); const lf = ball(kit, 0.08, F.m('light')); lf.position.set(0.8, 0.98, -0.5); g.add(lf); return g; },
  () => [cyl(2.5,.1), cylVolume(2.4,.9,[0,0,0],{water:true}),
    ...Array.from({length:12},(_,i)=>ellipsoid(.66,.385,.55,[2.6*Math.cos(i*Math.PI/6),0,2.6*Math.sin(i*Math.PI/6)]))], { scaleMode: 'none', tags: ['water', 'pool', 'oasis', 'swim'] });
export const tombGate = sc('dune_tomb_gate', 'Temple Pylon Gate', 'Twin sloped pylons with a sun-disc lintel; walk through along Z, climb on top', [8, 6, 2],
  (part, kit) => { const F = D(kit); const g = kit.group(); for (const sx of [-1, 1]) { const geo = new THREE.CylinderGeometry(1.0, 1.4, 6, 4, 1); geo.rotateY(Math.PI / 4); geo.scale(1.2, 1, 0.6); geo.translate(0, 3, 0); const py = kit.mesh(geo, F.m('stone')); py.position.x = sx * 2.7; g.add(py); const gl = glyph(kit, sx < 0 ? 'sun' : 'moon', 1.0, 'lapis'); gl.position.set(sx * 2.7, 2.6, 0.75); g.add(gl); }
    const lin = F.panel(4.4, 0.8, 1.3, 'stoneDark', 0.06); lin.position.y = 4.6; g.add(lin); const d = sunDisc(kit, 0.5); d.position.set(0, 4.95, 0.7); g.add(d); for (const sx of [-1, 1]) { const w = kit.box(1.0, 0.25, 0.05, F.m('turq')); w.position.set(sx * 1.0, 5.0, 0.68); w.rotation.z = sx * -0.2; g.add(w); } return g; },
  () => [...[-1,1].map(side=>{
    // Square frustum, rotated 45 degrees before stretching.
    const half=1.4*Math.SQRT1_2;
    return surface(2.4*half,6,1.2*half,(u,v)=>Math.min(1,3.5*(1-Math.max(Math.abs(u),Math.abs(v)))),[side*2.7,0,0]);
  }), box(4.4, 0.8, 1.3, [0, 4.6, 0])], { tags: ['gate', 'arch', 'temple', 'entrance'] });
export const sandArch = sc('dune_sand_arch', 'Sandstone Arch', 'Wind-carved natural arch: walk under or run across its curved top (spans Z)', [3, 4, 9],
  (part, kit) => { const F = D(kit); const g = kit.group(kit.arch(3, 4, 9, 1.1, F.m('stone'))); for (const z of [-4, 4]) { const r = kit.blob(1.1, F.m('stoneDark'), undefined, 1.2, 0.6, 1); r.position.z = z; g.add(r); } for (let i = 0; i < 4; i++) { const s = kit.box(3.05, 0.05, 0.6, F.m('sandDark')); const v = -0.6 + i * 0.4; s.position.set(0, 4 * Math.cos(v * Math.PI / 2) - 0.5, v * 4.5); g.add(s); } return g; },
  () => [arcBridge(3, 4, 9, 1.1), ...[-4,4].map(z=>ellipsoid(1.32,.66,1.1,[0,0,z]))], { tags: ['arch', 'bridge', 'rock', 'curve'] });
export const lapisFloor = sc('dune_lapis_floor', 'Lapis Tile Floor', 'Polished lapis and gold checker tiles', [4, 0.3, 4],
  (part, kit) => { const F = D(kit); const g = kit.group(); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { const t = kit.box(0.98, 0.3, 0.98, F.m((i + j) % 2 ? 'lapis' : 'stone')); t.position.set(-1.5 + i, 0, -1.5 + j); g.add(t); } const c = sunDisc(kit, 0.35); c.rotation.x = -Math.PI / 2; c.position.y = 0.31; g.add(c); return g; },
  () => [box(4, 0.3, 4)], { tags: ['floor', 'tile', 'temple'] });
export const awning = sc('dune_market_awning', 'Bazaar Awning', 'Striped canopy on poles: bounce onto its roof from below (one-way)', [4, 3, 3],
  (part, kit) => { const F = D(kit); const g = kit.group(); for (const [x, z] of [[-1.8, -1.3], [1.8, -1.3], [-1.8, 1.3], [1.8, 1.3]]) { const p = kit.cyl(0.07, 0.08, 3, F.m('clay'), 6); p.position.set(x, 0, z); g.add(p); }
    for (let i = 0; i < 6; i++) { const s = kit.box(4 / 6, 0.08, 3.2, F.m(i % 2 ? 'turq' : 'linen')); s.position.set(-2 + (i + 0.5) * (4 / 6), 3, 0); g.add(s); } const fr = kit.box(4.1, 0.25, 0.04, F.m('red')); fr.position.set(0, 2.78, 1.62); g.add(fr);
    const tbl = F.panel(2.4, 0.9, 1, 'clay', 0.04); g.add(tbl); for (let i = 0; i < 3; i++) { const u = urn(kit, 0.16, i % 2 ? 'lapis' : 'clay', 'gold'); u.position.set(-0.7 + i * 0.7, 0.9, 0); g.add(u); } return g; },
  () => [oneWay(4,.08,3.2,[0,3,0]),box(2.4,.9,1),
    ...[-1.8,1.8].flatMap(x=>[-1.3,1.3].map(z=>cyl(.075,3,[x,0,z]))),
    ...[-.7,0,.7].map(x=>cyl(.15,.44,[x,.9,0]))], { tags: ['market', 'stall', 'canopy', 'roof'] });
export const urnCluster = sc('dune_urn_cluster', 'Urn Cluster', 'Painted clay urns and a canopic jar', [2, 1.2, 1.6],
  (part, kit) => { const g = kit.group(); const a = urn(kit, 0.32, 'clay', 'lapis'); a.position.set(-0.5, 0, 0); g.add(a); const b = urn(kit, 0.24, 'linen', 'turq'); b.position.set(0.3, 0, 0.3); g.add(b); const c = canopic(kit, 0.22, 'bird'); c.position.set(0.55, 0, -0.35); g.add(c); return g; },
  () => [box(1.8, 1.0, 1.2)], { tags: ['pot', 'urn', 'jar', 'decor'] });
export const mesa = sc('dune_mesa_rock', 'Desert Mesa', 'Layered red-gold rock mesa with a flat top', [5, 4, 5],
  (part, kit) => { const F = D(kit); const g = kit.group(); for (let i = 0; i < 4; i++) { const r = kit.cyl(2.3 - i * 0.1, 2.5 - i * 0.1, 1, F.m(i % 2 ? 'clay' : 'stoneDark'), 9); r.position.y = i; r.rotation.y = i * 0.4; g.add(r); } const top = kit.cyl(2.1, 2.2, 0.15, F.m('sand'), 9); top.position.y = 4; g.add(top); return g; },
  () => [cyl(2.3, 4.15)], { tags: ['rock', 'cliff', 'mesa', 'stone'] });
export const sundial = sc('dune_sundial', 'Great Sundial', 'Round sundial dais with a tall gnomon (decor; walkable)', [4, 2.4, 4],
  (part, kit) => { const F = D(kit); const g = kit.group(); g.add(kit.cyl(2, 2.1, 0.4, F.m('stone'), 24)); for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; const m = kit.box(0.08, 0.04, 0.5, F.m(i % 3 ? 'lapis' : 'gold')); m.position.set(Math.sin(a) * 1.6, 0.4, Math.cos(a) * 1.6); m.rotation.y = a; g.add(m); }
    const gn = kit.wedge(0.15, 2, 1.5, F.m('gold')); gn.position.set(0, 0.4, 0); g.add(gn); return g; },
  () => [cyl(2.05, 0.4), box(0.2, 2.4, 1.5)], { tags: ['sundial', 'clock', 'decor', 'platform'] });
export const sunAltarDecor = sc('dune_sun_shrine', 'Sun Shrine', 'Small offering shrine with a gold sun disc and offerings (decor)', [1.6, 2, 1.2],
  (part, kit) => { const F = D(kit); const g = tombBlock(kit, 1.6, 1, 1.2); const d = sunDisc(kit, 0.45); d.position.set(0, 1.5, 0); g.add(d); for (let i = 0; i < 3; i++) { const u = urn(kit, 0.1, i % 2 ? 'turq' : 'clay', 'gold'); u.position.set(-0.5 + i * 0.5, 1, 0.35); g.add(u); } return g; },
  () => [box(1.6, 1, 1.2)], { tags: ['shrine', 'altar', 'decor'] });
export const LAND = [sandstoneBlock, sandFloor, duneSlope, duneHill, duneCrescent, duneRidge, duneBowl, sandDrift, tombStairs, tombWall, curvedWall, tombCorridor, lotusColumn, brokenColumn, obeliskPart, stepPyramid, smoothPyramid, sphinxStatue, jackalStatue, palm, oasis, tombGate, sandArch, lapisFloor, awning, urnCluster, mesa, sundial, sunAltarDecor];
