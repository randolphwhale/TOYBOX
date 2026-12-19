// fold scenery (no create): craft-table world of kraft paper, card, washi tape, pencils and origami. Slopes & curves included
// (card ramp, curl pipe, crumple hill, arch bridge, folded mountain, tape-roll arch, card tube, wedge corner).
import * as THREE from 'three';
import { box, cyl, ramp, quarterPipe, arcBridge, surface, stairs, oneWay } from '../../collision/shapes.js';
import { str } from '../../parts/mech_util.js';
import { C, washi, sheet, tri, facet, gem, pyramid, crease, crane, pencil, brush, lantern, inkRim, at, G, M, WASHI_NAMES } from './models.js';
import { stepsFor, stairMeshes, partScale } from '../../terrain/index.js';

const sc = (id, label, description, size, buildMesh, colliders, extra = {}) => ({
  id, category: extra.category || 'land', label, description, size, scaleMode: extra.scaleMode || 'xyz', tier: extra.tier ?? 0, tags: ['scenery', 'paper', ...(extra.tags || [])], props: extra.props || {},
  buildMesh, colliders,
});
const PAT = (d = 'dots') => ({ type: 'select', label: 'Washi pattern', options: WASHI_NAMES, default: d });

export const craftTable = sc('fold_craft_table', 'Craft Table', 'Big green cutting-mat tabletop: the floor of the Paperfold Kingdom (scale it up!)', [8, 1, 8],
  (part, kit) => { const g = kit.group(); g.add(sheet(kit, 8, 0.85, 8, C.wood, 0.06)); const mat = kit.box(7.6, 0.15, 7.6, M(kit, 'checker')); mat.position.y = 0.85; g.add(mat);
    for (let i = -3; i <= 3; i++) { const l = crease(kit, 7.6, true, 0x9fe0b8); l.position.set(0, 1.0, i); g.add(l); const l2 = crease(kit, 7.6, false, 0x9fe0b8); l2.position.set(i, 1.0, 0); g.add(l2); } return g; },
  () => [box(8, 1, 8)], { tags: ['floor', 'ground', 'platform', 'table'] });

export const kraftBlock = sc('fold_kraft_block', 'Kraft Block', 'Chunky block wrapped in brown kraft paper with an ink outline', [2, 2, 2],
  (part, kit) => { const g = kit.group(sheet(kit, 2, 2, 2, 'kraft')); g.add(inkRim(kit, 2, 2, 1.97)); g.add(at(inkRim(kit, 2, 2, 0), 0, 0, 0)); const c1 = crease(kit, 2, true); c1.position.set(0, 1, 1.005); c1.rotation.x = Math.PI / 2; g.add(c1); return g; },
  () => [box(2, 2, 2)], { tags: ['block', 'cube', 'ground'] });

export const washiBlock = sc('fold_washi_block', 'Washi Block', 'Block wrapped in patterned washi tape (pick a pattern)', [2, 2, 2],
  (part, kit) => { const g = kit.group(sheet(kit, 2, 2, 2, str(part, 'pattern', 'dots'))); const band = kit.box(2.02, 0.3, 2.02, C.paper); band.position.y = 1.5; g.add(band); return g; },
  () => [box(2, 2, 2)], { tags: ['block', 'cube', 'tape', 'pattern'], props: { pattern: PAT('dots') } });

export const cardRamp = sc('fold_card_ramp', 'Card Ramp', 'Corrugated cardboard ramp (slope rising toward the arrow)', [4, 2, 4],
  (part, kit) => { const g = kit.group(); const w = kit.wedge(4, 2, 4, M(kit, 'card')); g.add(w); const ar = tri(kit, 0.8, 0.7, C.red); ar.rotation.x = -Math.PI / 2 + Math.atan2(2, 4); ar.position.set(0, 1.05, 0.05); g.add(ar); return g; },
  () => [ramp(4, 2, 4)], { tags: ['ramp', 'slope', 'wedge', 'incline'] });

export const cardCorner = sc('fold_card_corner', 'Card Corner Slope', 'Corner piece of a cardboard ramp: slopes up toward +X and +Z', [4, 2, 4],
  (part, kit) => { const g = kit.group(); const geo = G('cardCorner', () => { const gg = new THREE.BufferGeometry(); const v = [-2, 0, -2, 2, 0, -2, 2, 0, 2, -2, 0, -2, 2, 0, 2, -2, 0, 2, 2, 0, -2, 2, 2, 2, 2, 0, 2, -2, 0, 2, 2, 0, 2, 2, 2, 2, -2, 0, -2, 2, 2, 2, 2, 0, -2, -2, 0, -2, -2, 0, 2, 2, 2, 2]; gg.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); gg.computeVertexNormals(); return gg; });
    g.add(kit.mesh(geo, kit.mat(C.card, { side: THREE.DoubleSide }))); return g; },
  () => [surface(4, 2, 4, (u, v) => (Math.min(u, v) + 1) / 2)], { tags: ['ramp', 'slope', 'corner'] });

export const curlRamp = sc('fold_curl_ramp', 'Curl Ramp', 'A sheet of paper curling up into a quarter-pipe (curved slope)', [4, 3, 4],
  (part, kit) => { const g = kit.group(); g.add(kit.quarterPipe(4, 3, 4, M(kit, 'ruled'))); const lip = kit.box(4.05, 0.08, 0.12, C.red); lip.position.set(0, 2.96, 1.95); g.add(lip); return g; },
  () => [quarterPipe(4, 3, 4)], { tags: ['quarterpipe', 'curve', 'ramp', 'slope', 'skate'] });

function crumpleTop(u, v) {
  const r = Math.hypot(u, v);
  if (r >= 1) return 0;
  const ripple = 0.04 * Math.sin(12.3 * u + 6.9 * v) * Math.cos(11.1 * v);
  return Math.max(0, Math.min(1, 0.5 + 0.5 * Math.cos(Math.PI * r) + ripple));
}
export const crumpleHill = sc('fold_crumple_hill', 'Crumple Hill', 'A soft hill of crumpled paper (smooth bump)', [6, 2, 6],
  (part, kit) => { const g = kit.group(); const geo = G('crumpleHill', () => { const gg = new THREE.PlaneGeometry(6, 6, 18, 18); gg.rotateX(-Math.PI / 2); const p = gg.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); p.setY(i, 2 * crumpleTop(x / 3, z / 3)); } gg.computeVertexNormals(); return gg.toNonIndexed(); });
    g.add(kit.mesh(geo, kit.mat(C.paper))); return g; },
  () => [surface(6, 2, 6, crumpleTop)], { tags: ['hill', 'mound', 'bump', 'curve'] });

export const archBridge = sc('fold_arch_bridge', 'Paper Arch Bridge', 'A bowed strip of card bridging a gap (walk over the curve, under the arch)', [3, 2.5, 8],
  (part, kit) => { const g = kit.group(); g.add(kit.arch(3, 2.5, 8, 0.4, M(kit, 'stripes'))); for (const sx of [-1, 1]) { const r = kit.arch(0.12, 2.6, 8, 0.12, C.red); r.position.x = sx * 1.5 + (sx < 0 ? 0.06 : -0.06) + 0; g.add(r); } return g; },
  () => [arcBridge(3, 2.5, 8, 0.4)], { tags: ['bridge', 'arch', 'curve'] });

export const foldedMountain = sc('fold_folded_mountain', 'Folded Mountain', 'A mountain-fold ridge of kraft paper: steep slopes on both sides', [6, 3, 4],
  (part, kit) => { const g = kit.group(); const geo = G('ridge', () => { const s = new THREE.Shape(); s.moveTo(-3, 0); s.lineTo(0, 3); s.lineTo(3, 0); s.closePath(); const gg = new THREE.ExtrudeGeometry(s, { depth: 4, bevelEnabled: false }); gg.translate(0, 0, -2); return gg; }); g.add(kit.mesh(geo, M(kit, 'kraft')));
    const ridge = kit.box(0.06, 0.06, 4.02, C.ink); ridge.position.y = 2.97; g.add(ridge); const snow = kit.mesh(G('ridgeCap', () => { const s = new THREE.Shape(); s.moveTo(-0.8, 2.2); s.lineTo(0, 3.02); s.lineTo(0.8, 2.2); s.closePath(); const gg = new THREE.ExtrudeGeometry(s, { depth: 4.04, bevelEnabled: false }); gg.translate(0, 0, -2.02); return gg; }), C.paper); g.add(snow); return g; },
  () => [surface(6, 3, 4, (u) => 1 - Math.abs(u))], { tags: ['mountain', 'ridge', 'slope', 'hill'] });

export const origamiPine = sc('fold_origami_pine', 'Origami Pine', 'Folded-paper pine tree with faceted green tiers', [2.4, 4.5, 2.4],
  (part, kit) => { const g = kit.group(); g.add(kit.cyl(0.22, 0.28, 1.2, C.kraftDark, 6)); [[1.2, 1.4, 0.9], [0.95, 1.2, 1.9], [0.7, 1.1, 2.8]].forEach(([r, h, y], i) => { const p = pyramid(kit, r, h, i === 1 ? 'checker' : C.green, 5); p.position.y = y; p.rotation.y = i * 0.6; g.add(p); }); const top = pyramid(kit, 0.25, 0.6, C.green, 4); top.position.y = 3.8; g.add(top); return g; },
  () => [cyl(0.3, 4.3)], { tags: ['tree', 'pine', 'nature', 'origami'], scaleMode: 'uniform' });

export const blossomTree = sc('fold_blossom_tree', 'Paper Blossom Tree', 'A twisty kraft-paper tree with puffy pink paper blossoms', [3, 4, 3],
  (part, kit) => { const g = kit.group(); const tr = kit.cyl(0.18, 0.3, 2.4, C.kraftDark, 6); tr.rotation.z = 0.1; g.add(tr); const br = kit.cyl(0.08, 0.12, 1.2, C.kraftDark, 5); br.position.set(0.2, 1.8, 0); br.rotation.z = -0.8; g.add(br);
    for (let i = 0; i < 7; i++) { const b = gem(kit, 0.45 + (i % 3) * 0.12, i % 2 ? 'sakura' : C.pink, 0); b.position.set(Math.cos(i * 1.9) * 0.9, 2.2 + (i % 3) * 0.4, Math.sin(i * 1.9) * 0.9); g.add(b); } return g; },
  () => [cyl(0.3, 2.4)], { tags: ['tree', 'blossom', 'sakura', 'nature'], scaleMode: 'uniform' });

export const pencilPillar = sc('fold_pencil_pillar', 'Pencil Pillar', 'A giant pencil standing on its eraser: a column to climb around', [1, 5, 1],
  (part, kit) => { const g = kit.group(); const p = pencil(kit, 3.8, 0.45, C.yellow); p.position.y = 0.6; g.add(p); return g; },
  () => [cyl(0.46, 5.6)], { tags: ['pillar', 'column', 'pole', 'pencil'] });

export const crayonFence = sc('fold_crayon_fence', 'Crayon Fence', 'A picket fence of fat wax crayons', [4, 1.6, 0.5],
  (part, kit) => { const g = kit.group(); const cols = [C.red, C.blue, C.yellow, C.green, C.orange, C.purple]; for (let i = 0; i < 6; i++) { const c = kit.group(); c.position.x = -1.75 + i * 0.7; const b = kit.cyl(0.18, 0.18, 1.2, cols[i], 8); c.add(b); const t = kit.cone(0.18, 0.4, cols[i], 8); t.position.y = 1.2; c.add(t); const w = kit.cyl(0.185, 0.185, 0.6, C.paper, 8); w.position.y = 0.3; c.add(w); g.add(c); }
    const rail = kit.box(4, 0.1, 0.1, C.wood); rail.position.set(0, 0.8, -0.2); g.add(rail); return g; },
  () => [box(4, 1.5, 0.45)], { tags: ['fence', 'wall', 'crayon', 'barrier'] });

export const rulerBridge = sc('fold_ruler_bridge', 'Ruler Bridge', 'A long wooden ruler laid across a gap (narrow plank)', [1.2, 0.3, 10],
  (part, kit) => { const g = kit.group(); g.add(sheet(kit, 1.2, 0.3, 10, C.wood)); for (let i = 0; i <= 40; i++) { const m = kit.box(i % 4 ? 0.22 : 0.45, 0.02, 0.04, C.ink); m.position.set(-0.6 + (i % 4 ? 0.11 : 0.225), 0.3, -5 + i * 0.25); m.castShadow = false; g.add(m); } return g; },
  () => [box(1.2, 0.3, 10)], { tags: ['bridge', 'plank', 'narrow', 'ruler'] });

export const eraserBlock = sc('fold_eraser_block', 'Eraser Block', 'A squishy pink eraser: bouncy to land on', [2.4, 1.2, 1.4],
  (part, kit) => { const g = kit.group(sheet(kit, 2.4, 1.2, 1.4, C.eraser, 0.12)); const sl = kit.box(1.0, 1.22, 1.42, C.blue); sl.position.x = 0.6; g.add(sl); const lbl = kit.box(0.6, 0.3, 0.02, C.paper); lbl.position.set(0.6, 0.45, 0.72); g.add(lbl); return g; },
  () => [box(2.4, 1.2, 1.4, [0, 0, 0], { bouncy: true })], { tags: ['block', 'bouncy', 'soft', 'eraser'] });

export const tapeRoll = sc('fold_tape_roll', 'Tape Roll Arch', 'A giant roll of washi tape on its side: run over the curve or through the hole', [2, 4, 4],
  (part, kit) => { const g = kit.group(); const ring = kit.mesh(G('tapeRing', () => { const s = new THREE.Shape(); s.absarc(0, 0, 2, 0, Math.PI * 2, false); const h = new THREE.Path(); h.absarc(0, 0, 1.5, 0, Math.PI * 2, true); s.holes.push(h); const gg = new THREE.ExtrudeGeometry(s, { depth: 2, bevelEnabled: false, curveSegments: 24 }); gg.translate(0, 2, -1); gg.rotateY(Math.PI / 2); return gg; }), M(kit, str(part, 'pattern', 'sakura')));
    g.add(ring); const core = kit.mesh(G('tapeCore', () => { const s = new THREE.Shape(); s.absarc(0, 0, 1.5, 0, Math.PI * 2, false); const h = new THREE.Path(); h.absarc(0, 0, 1.3, 0, Math.PI * 2, true); s.holes.push(h); const gg = new THREE.ExtrudeGeometry(s, { depth: 2.1, bevelEnabled: false, curveSegments: 24 }); gg.translate(0, 2, -1.05); gg.rotateY(Math.PI / 2); return gg; }), C.card); g.add(core); return g; },
  () => [surface(2, 4, 4, (u, v) => (2 + Math.sqrt(Math.max(0, 4 - 4 * v * v))) / 4, [0, 0, 0], {}, (u, v) => { const z = v * 2; return Math.abs(z) < 1.3 ? (2 + Math.sqrt(1.69 - z * z)) / 4 : 0; }), box(2, 0.7, 2.6, [0, 0, 0])],
  { tags: ['arch', 'curve', 'tunnel', 'tape', 'ring'], props: { pattern: PAT('sakura') } });

export const bookStack = sc('fold_book_stack', 'Book Stack', 'Three fat books stacked in a staircase', [3, 2.4, 3],
  (part, kit) => { const g = kit.group(); const cols = [C.red, C.blue, C.green]; for (let i = 0; i < 3; i++) { const b = kit.group(); b.position.set(0, i * 0.8, -1 + i * 0.6); const cov = sheet(kit, 3, 0.8, 3 - i * 0.6 * 1.6, cols[i], 0.05); b.add(cov); const pg = kit.box(2.8, 0.66, 3 - i * 0.96 - 0.1, C.cream); pg.position.set(0.12, 0.07, 0); b.add(pg); const sp = kit.box(0.1, 0.5, 0.5, C.gold); sp.position.set(-1.5, 0.15, 0); b.add(sp); g.add(b); } return g; },
  () => [box(3, 0.8, 3, [0, 0, -1]), box(3, 1.6, 2.04, [0, 0, -0.4]), box(3, 2.4, 1.08, [0, 0, 0.2])], { tags: ['books', 'stairs', 'steps', 'stack'] });

export const paperHouse = sc('fold_paper_house', 'Origami House', 'A little folded-paper house with a pointy roof and paper windows', [3, 3.4, 3],
  (part, kit) => { const g = kit.group(sheet(kit, 3, 2, 3, C.paper)); const roof = pyramid(kit, 2.4, 1.4, 'scales', 4); roof.rotation.y = Math.PI / 4; roof.position.y = 2; g.add(roof); const door = kit.box(0.7, 1.2, 0.05, C.kraftDark); door.position.set(0, 0, 1.51); g.add(door);
    for (const sx of [-0.9, 0.9]) { const w = kit.box(0.6, 0.6, 0.05, kit.mat(C.yellow, { emissive: C.orange, emissiveIntensity: 0.3 })); w.position.set(sx, 1.0, 1.51); g.add(w); const cr = kit.box(0.04, 0.6, 0.06, C.ink); cr.position.set(sx, 1.0, 1.52); g.add(cr); } return g; },
  () => [box(3, 2, 3), box(2.2, 1.0, 2.2, [0, 2, 0])], { tags: ['house', 'building', 'home', 'village'], scaleMode: 'uniform' });

export const pagoda = sc('fold_pagoda', 'Paper Pagoda', 'A three-tier folded pagoda: hop up the roofs', [5, 7, 5],
  (part, kit) => { const g = kit.group(); for (let i = 0; i < 3; i++) { const w = 3 - i * 0.7, y = i * 2.2; const body = sheet(kit, w, 1.6, w, i % 2 ? C.paper : C.cream); body.position.y = y; g.add(body); const roof = pyramid(kit, (w + 1.6) * 0.72, 0.6, C.red, 4); roof.rotation.y = Math.PI / 4; roof.position.y = y + 1.6; g.add(roof); const rim = sheet(kit, w + 1.4, 0.12, w + 1.4, C.ink); rim.position.y = y + 1.58; g.add(rim); }
    const sp = kit.cyl(0.06, 0.06, 1.2, C.gold, 6); sp.position.y = 6.6; g.add(sp); return g; },
  () => {
    const layers = [];
    for (let i = 0; i < 3; i++) {
      const w = 3 - i * 0.7, y = i * 2.2;
      const span = (w + 1.6) * 0.72 * Math.SQRT2;
      layers.push(box(w, 1.6, w, [0, y, 0]),
        box(w + 1.4, 0.12, w + 1.4, [0, y + 1.58, 0], { oneWay: true }),
        surface(span, 0.6, span, (u,v) => 1 - Math.max(Math.abs(u),Math.abs(v)), [0, y + 1.6, 0], { oneWay: true }));
    }
    return [...layers, cyl(0.06, 1.2, [0, 6.6, 0])];
  },
  { tags: ['tower', 'building', 'temple', 'pagoda'], scaleMode: 'uniform', tier: 1 });

export const scrollWall = sc('fold_scroll_wall', 'Hanging Scroll Wall', 'A tall wall hung with a calligraphy scroll', [4, 4, 0.6],
  (part, kit) => { const g = kit.group(sheet(kit, 4, 4, 0.5, 'kraft')); const sc2 = sheet(kit, 1.6, 3, 0.06, C.cream); sc2.position.set(0, 0.5, 0.28); g.add(sc2); for (const y of [0.45, 3.55]) { const rod = kit.cyl(0.07, 0.07, 1.9, C.ink, 8); rod.rotation.z = Math.PI / 2; rod.position.set(0, y, 0.32); g.add(rod); }
    for (let i = 0; i < 4; i++) { const s = kit.box(0.5 - (i % 2) * 0.2, 0.09, 0.02, C.ink); s.position.set(((i * 13) % 5) / 10 - 0.2, 2.9 - i * 0.6, 0.32); s.rotation.z = (i % 2 ? 0.6 : -0.3); g.add(s); const d = kit.box(0.08, 0.35, 0.02, C.ink); d.position.set(0.05, 2.75 - i * 0.6, 0.32); g.add(d); }
    const stamp = kit.box(0.22, 0.22, 0.02, C.red); stamp.position.set(0.5, 0.9, 0.32); g.add(stamp); return g; },
  () => [box(4, 4, 0.5)], { tags: ['wall', 'scroll', 'calligraphy', 'decor'] });

export const inkPot = sc('fold_ink_pot', 'Giant Inkwell', 'A glassy inkwell taller than you, with a quill in it', [2, 3.5, 2],
  (part, kit) => { const g = kit.group(); g.add(kit.cyl(0.9, 1.0, 1.6, kit.mat(0x2a3a6a, { transparent: true, opacity: 0.9 }), 10)); const n = kit.cyl(0.5, 0.7, 0.3, C.inkBlue, 10); n.position.y = 1.6; g.add(n); const q = kit.group(); q.position.set(0.15, 1.7, 0); q.rotation.z = -0.35; g.add(q); q.add(kit.cyl(0.03, 0.03, 2, C.paper, 5)); const vane = kit.blob(0.2, C.red, undefined, 0.3, 3, 1); vane.position.y = 0.9; q.add(vane); return g; },
  () => [cyl(0.97, 1.6), cyl(0.6, 0.3, [0, 1.6, 0])], { tags: ['ink', 'pot', 'decor', 'bottle'], scaleMode: 'uniform' });

export const paperCloud = sc('fold_paper_cloud', 'Paper Cloud', 'A puffy cut-paper cloud on a string: land on it (jump up through it)', [3.2, 1, 2],
  (part, kit) => { const g = kit.group(); for (const [x, y, r] of [[-1, 0, 0.6], [0, 0.15, 0.8], [1, 0, 0.6], [0.5, -0.1, 0.55], [-0.5, -0.1, 0.55]]) { const b = kit.cyl(r, r, 0.35, C.paper, 12); b.position.set(x, 0.3 + y * 0.2, 0); g.add(b); } const s = kit.cyl(0.015, 0.015, 3, C.ink, 4); s.position.y = 0.6; s.userData.passable = 'hanging thread'; g.add(s); return g; },
  () => [-1, 0, 1].map(x => cyl(x ? 0.6 : 0.8, 0.35, [x, x ? 0.3 : 0.33, 0], { oneWay: true })), { tags: ['cloud', 'platform', 'sky', 'float'] });

export const cardTube = sc('fold_card_tube', 'Cardboard Tube', 'A paper-towel tube lying down: run through the tunnel or over the top', [3, 3, 6],
  (part, kit) => { const g = kit.group(); const t = kit.mesh(G('cardTube', () => { const s = new THREE.Shape(); s.absarc(0, 0, 1.5, 0, Math.PI, false); s.absarc(0, 0, 1.25, Math.PI, 0, true); const gg = new THREE.ExtrudeGeometry(s, { depth: 6, bevelEnabled: false, curveSegments: 18 }); gg.translate(0, 0, -3); return gg; }), M(kit, 'card')); g.add(t); for (const z of [-2.9, 2.9]) { const r = kit.mesh(G('tubeRim', () => { const gg = new THREE.TorusGeometry(1.4, 0.1, 6, 18, Math.PI); return gg; }), C.red); r.position.z = z; g.add(r); } return g; },
  () => [surface(3, 1.5, 6, (u) => Math.sqrt(Math.max(0, 1 - u * u)), [0, 0, 0], {}, (u) => { const x = u * 1.5; return Math.abs(x) < 1.25 ? Math.sqrt(1.5625 - x * x) / 1.5 : 0; })],
  { tags: ['tunnel', 'tube', 'pipe', 'curve'] });

export const fanWall = sc('fold_fan_wall', 'Folded Fan Wall', 'A zig-zag accordion-folded paper wall', [4, 3, 0.8],
  (part, kit) => { const g = kit.group(); for (let i = 0; i < 8; i++) { const p = sheet(kit, 0.56, 3, 0.08, i % 2 ? 'waves' : C.cream); p.position.set(-1.75 + i * 0.5, 0, 0); p.rotation.y = i % 2 ? 0.6 : -0.6; g.add(p); } const top = kit.box(4.1, 0.1, 0.5, C.ink); top.position.y = 3; g.add(top); return g; },
  () => [box(4, 3.1, 0.6)], { tags: ['wall', 'fan', 'divider'] });

export const toriiGate = sc('fold_torii_gate', 'Paper Torii', 'A bright red folded-card gateway', [5, 4.5, 1],
  (part, kit) => { const g = kit.group(); for (const sx of [-1, 1]) { const p = kit.cyl(0.25, 0.3, 4, C.red, 8); p.position.x = sx * 1.9; g.add(p); const f = kit.cyl(0.32, 0.32, 0.3, C.ink, 8); f.position.x = sx * 1.9; g.add(f); }
    const kasagi = sheet(kit, 5.2, 0.35, 0.6, C.ink); kasagi.position.y = 4.1; g.add(kasagi); const top = sheet(kit, 5, 0.3, 0.5, C.red); top.position.y = 3.8; g.add(top); const nuki = sheet(kit, 4.4, 0.25, 0.3, C.red); nuki.position.y = 3.0; g.add(nuki); const tab = sheet(kit, 0.6, 0.6, 0.1, C.paper); tab.position.set(0, 3.25, 0.2); g.add(tab); return g; },
  () => [cyl(0.3, 4, [-1.9, 0, 0]), cyl(0.3, 4, [1.9, 0, 0]), box(5.2, 0.65, 0.6, [0, 3.8, 0])], { tags: ['gate', 'arch', 'shrine', 'torii'], scaleMode: 'uniform' });

export const paperSteps = sc('fold_paper_steps', 'Folded Steps', 'Concertina-folded paper staircase (static)', [2.5, 2, 3],
  (part, kit) => { const g = kit.group(); const n = stepsFor(part, 4); if (n > 8) { g.add(stairMeshes(kit, 2.5, 2, 3, n, [M(kit, C.cream), M(kit, 'grid')], partScale(part), 1.5)); return g; } for (let i = 0; i < n; i++) { const s = sheet(kit, 2.5, (2 * (i + 1)) / n, 3 / n, i % 2 ? 'grid' : C.cream); s.position.z = -1.5 + (3 / n) * (i + 0.5); g.add(s); } return g; },
  (part) => stairs(2.5, 2, 3, stepsFor(part, 4)), { tags: ['stairs', 'steps'] });

export const lilyPad = sc('fold_lily_pad', 'Origami Lily Pad', 'A folded lily pad with a paper lotus: floats on ink or water as a platform', [2.4, 0.5, 2.4],
  (part, kit) => { const g = kit.group(); const pad = kit.cyl(1.2, 1.2, 0.12, C.green, 9); g.add(pad); const notch = tri(kit, 0.6, 1.2, C.inkBlue); notch.rotation.x = -Math.PI / 2; notch.position.set(0, 0.125, 1.2); notch.rotation.z = Math.PI; g.add(notch);
    for (let i = 0; i < 6; i++) { const pe = pyramid(kit, 0.18, 0.45, i % 2 ? C.pink : C.paper, 3); pe.position.set(Math.cos(i) * 0.15 - 0.4, 0.12, Math.sin(i) * 0.15 - 0.3); pe.rotation.set(Math.sin(i) * 0.5, 0, Math.cos(i) * 0.5); g.add(pe); } return g; },
  () => [box(2.2, 0.15, 2.2)], { tags: ['platform', 'float', 'lily', 'water'] });

export const paperLanternPost = sc('fold_lantern_post', 'Lantern String', 'Two poles with a string of glowing paper lanterns (decor)', [6, 3.4, 0.4],
  (part, kit) => { const g = kit.group(); for (const sx of [-1, 1]) { const p = kit.cyl(0.08, 0.1, 3.4, C.ink, 6); p.position.x = sx * 3; g.add(p); } g.add(at(kit.box(6, 0.03, 0.03, C.ink), 0, 3.2, 0));
    const cols = [C.red, C.yellow, C.blue, C.pink, C.orange]; for (let i = 0; i < 5; i++) { const l = lantern(kit, 0.25, 0.45, cols[i], true); l.position.set(-2 + i, 2.6 - Math.sin((i / 4) * Math.PI) * 0.25, 0); g.add(l); } return g; },
  () => [cyl(0.12, 3.4, [-3, 0, 0]), cyl(0.12, 3.4, [3, 0, 0])], { tags: ['lantern', 'light', 'decor', 'festival'] });

export const LAND = [craftTable, kraftBlock, washiBlock, cardRamp, cardCorner, curlRamp, crumpleHill, archBridge, foldedMountain, origamiPine, blossomTree, pencilPillar, crayonFence, rulerBridge, eraserBlock, tapeRoll, bookStack, paperHouse, pagoda, scrollWall, inkPot, paperCloud, cardTube, fanWall, toriiGate, paperSteps, lilyPad, paperLanternPost];

// Fit the individual rigid pieces so gaps and curved outlines remain traversable.
for (const def of [curlRamp, paperHouse, lilyPad, paperLanternPost]) def.fitSolids = 'replace';
