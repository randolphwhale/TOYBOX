// Starhopper Squadron: Wave 4 signature land and decor. Two halves:
//   the Void    planetoid rocks in five skins (sphere, half, peanut, ring), asteroid chunks, ice spikes, moon arch, monolith,
//               starlight tree, glow lichen, alien egg pods, dead satellite, comet tail, nebula card, ringed gas giant
//   the Station truss beam, grated floor, glass tube corridor, ring walkway segment, server wall, hydroponic bed, antenna farm,
//               vent floor, cable bundle
// Domes, bowls (craters), dunes, slopes and corners come from the shapes pack (shapes.js) in hull / regolith style.
// Stretchable station parts lay their detail with kit.repeatAlong so a scaled part gets more rivets, not fatter ones.
import {moonSettings} from '../../parts/orbitSettings.js';
import * as THREE from 'three';
import { box, cyl, sphere, oneWay, poly, archShell, surface } from '../../collision/shapes.js';
import { SF, glowMat, glassMat, at, rockLump, antenna as antennaM, ringFlat, CYAN, ORANGE, NAVY, RED, LIME, VIOLET } from './models.js';

const TAU = Math.PI * 2;
const SEL = (label, options, d, tip) => ({ type: 'select', label, options, default: d, tip });
const NUM = (label, d, min, max, step, tip) => ({ type: 'number', label, default: d, min, max, step, tip });
const V = (id, label, description, size, buildMesh, colliders, o = {}) => ({ id: 'star_' + id, category: o.category || 'land', label, description, size, scaleMode: o.scaleMode || 'uniform', tier: o.tier ?? 0, franchise: 'star', tags: ['star', 'space', ...(o.tags || [])], props: o.props || {}, buildMesh, colliders, ...(o.def || {}) });
const sc3 = (part) => (Array.isArray(part?.scale) ? part.scale : [1, 1, 1]);

// ------------------------------------------------------------------ planetoid skins
const SKINS = {
  dust: { rock: 0xcfc9d8, dark: 0x9a96a8, accent: 0xffffff, glow: null },
  ice: { rock: 0xcff0ff, dark: 0x7fc6e6, accent: 0xffffff, glow: 0x9feaff },
  moss: { rock: 0x8fc46a, dark: 0x6b7a5a, accent: 0xd8ff9a, glow: null },
  crystal: { rock: 0xb79cff, dark: 0x6a52b8, accent: 0xe6dcff, glow: 0xc8a6ff },
  magma: { rock: 0x4a3a40, dark: 0x2a2026, accent: 0xff7a2a, glow: 0xff5a1f },
};
const SKIN_P = { skin: SEL('Skin', Object.keys(SKINS), 'dust', 'Dust, ice, moss, crystal or magma surface') };
const skinOf = (part) => SKINS[part?.props?.skin] || SKINS.dust;
function planetBall(kit, r, sk, seed = 1) {
  const g = kit.group(); const m = kit.mat(sk.rock, sk.glow ? { emissive: sk.glow, emissiveIntensity: 0.08 } : undefined);
  const s = kit.sphere(r, m); s.position.y = -r; g.add(s); // centred at origin
  const dk = kit.mat(sk.dark);
  for (let i = 0; i < 7; i++) { // craters / patches on the surface
    const a = seed * 1.7 + i * 2.39, b = Math.acos(1 - 2 * ((i + 0.5) / 7)); const n = new THREE.Vector3(Math.sin(b) * Math.cos(a), Math.cos(b), Math.sin(b) * Math.sin(a));
    const c = kit.cyl(r * 0.22, r * 0.18, r * 0.04, dk, 14); c.geometry.translate(0, -r * 0.02, 0); c.position.copy(n).multiplyScalar(r * 0.99); c.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), n); g.add(c);
  }
  if (sk.glow) for (let i = 0; i < 5; i++) { const a = seed + i * 1.25, y = Math.sin(i * 2.1) * 0.6; const n = new THREE.Vector3(Math.cos(a) * Math.sqrt(1 - y * y), y, Math.sin(a) * Math.sqrt(1 - y * y)); const k = kit.cone(r * 0.08, r * 0.3, glowMat(kit, sk.glow, 0.7), 5); k.position.copy(n).multiplyScalar(r * 0.95); k.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), n); k.castShadow = false; g.add(k); }
  return g;
}
const lifted = (o, y) => { o.position.y += y; return o; };

// ------------------------------------------------------------------ station helpers
function rivetRow(kit, len, y, z, part, axis = 'x', pitch = 0.5) {
  const F = SF(kit); return kit.repeatAlong(() => at(kit.sphere(0.04, F.m('metal')), 0, 0, 0), len, pitch, { axis, scale: part?.scale });
}
function lattice(kit, len, h, w, part) { // truss: two rails + diagonal braces repeated per metre
  const F = SF(kit); const g = kit.group();
  for (const y of [0, h - 0.12]) for (const s of [-1, 1]) g.add(at(F.trim(len, 0.12, 0.12, 'hull'), 0, y, s * (w / 2 - 0.06)));
  const brace = kit.repeatAlong((i) => { const b = kit.group(); for (const s of [-1, 1]) { const d = kit.box(0.06, Math.hypot(h, 1) * 0.92, 0.06, F.m(i % 2 ? 'accent' : 'metal')); d.geometry.translate(0, -Math.hypot(h, 1) * 0.46, 0); d.position.set(0, h / 2 + Math.hypot(h, 1) * 0.46 - 0.0, s * (w / 2 - 0.06)); d.rotation.z = (i % 2 ? 1 : -1) * Math.atan2(1, h); b.add(d); } return b; }, len, 1, { axis: 'x', scale: part?.scale });
  brace.position.y = 0; g.add(brace);
  return g;
}

export const VOID = [
  // ---------------------------------------------------------------- the Void
  V('planetoid_rock', 'Planetoid Rock', 'Round little world you can walk on top of (enable Planetary gravity to walk around it)', [4, 4, 4], (part, kit) => kit.group(lifted(planetBall(kit, 2, skinOf(part), 3), 2)), () => [sphere(2, [0, 0, 0])], { props: {...SKIN_P,...moonSettings}, tags: ['planetoid', 'planet', 'moon', 'sphere', 'void'] }),
  V('half_moon', 'Half Moon', 'Half a planetoid sunk into the ground: a round hill with craters', [4, 2, 4], (part, kit) => {
    const sk = skinOf(part); const g = kit.group(); const m = kit.mat(sk.rock); const d = new THREE.Mesh(new THREE.SphereGeometry(2, 28, 12, 0, TAU, 0, Math.PI / 2), m); d.castShadow = true; d.receiveShadow = true; g.add(d);
    if(part.props?.radial)g.add(new THREE.Mesh(new THREE.SphereGeometry(2,28,12,0,TAU,Math.PI/2,Math.PI/2),kit.mat(sk.dark)));
    for (let i = 0; i < 4; i++) { const a = i * 1.6 + 0.4, b = 0.4 + (i % 2) * 0.5; const n = new THREE.Vector3(Math.sin(b) * Math.cos(a), Math.cos(b), Math.sin(b) * Math.sin(a)); const c = kit.cyl(0.42, 0.34, 0.06, kit.mat(sk.dark), 14); c.position.copy(n).multiplyScalar(1.98); c.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), n); g.add(c); }
    return g;
  }, () => [sphere(2, [0, -2, 0])], { props: {...SKIN_P,...moonSettings}, tags: ['planetoid', 'hill', 'dome', 'moon', 'void'] }),
  V('peanut_moon', 'Peanut Moon', 'Two little moons squashed together: a figure-eight world', [6.4, 3.6, 3.6], (part, kit) => {
    const sk = skinOf(part); const g = kit.group(); const a = planetBall(kit, 1.8, sk, 2); a.position.set(-1.4, 1.8, 0); g.add(a); const b = planetBall(kit, 1.5, sk, 5); b.position.set(1.6, 1.8, 0); g.add(b); return g;
  }, () => [sphere(1.8, [-1.4, 0, 0]), sphere(1.5, [1.6, 0.3, 0])], { props: {...SKIN_P,...moonSettings}, tags: ['planetoid', 'moon', 'peanut', 'void'] }),
  V('rock_ring', 'Rock Ring', 'Flat ring of fused rocks floating in space: a circular walkway with a hole in the middle', [10, 1.2, 10], (part, kit) => {
    const sk = skinOf(part); const g = kit.group(); const m = kit.mat(sk.rock);
    for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU; const r = kit.blob(0.95 + (i % 3) * 0.12, m, undefined, 1.2, 0.55, 1.0); r.position.set(Math.sin(a) * 4.2, 0.1, Math.cos(a) * 4.2); g.add(r); }
    const t = ringFlat(kit, 4.2, 0.55, kit.mat(sk.dark)); t.scale.y = 0.6; t.position.y = 0.55; t.castShadow = true; g.add(t);
    return g;
  }, () => Array.from({ length: 12 }, (_, i) => { const a = (i / 12) * TAU; return box(2.4, 1.1, 2.4, [Math.sin(a) * 4.2, 0, Math.cos(a) * 4.2]); }), { props: SKIN_P, tags: ['ring', 'asteroid', 'walkway', 'void'] }),
  V('asteroid_chunk', 'Asteroid Chunk', 'Lumpy floating rock in one of four shapes (Seed). Stand on it, stack it, put it on a path', [2.6, 1.8, 2.6], (part, kit) => {
    const seed = Math.round(+part?.props?.seed || 1); const r = rockLump(kit, 1.1, 'rock', seed * 3 + 1); r.scale.set(1 + (seed % 2) * 0.2, 0.75 + (seed % 3) * 0.1, 1 - (seed % 2) * 0.1); return kit.group(r);
  }, () => [cyl(1.1, 1.5)], { props: { seed: NUM('Seed', 1, 1, 4, 1, 'Pick one of four rock shapes'), ...SKIN_P }, tags: ['asteroid', 'rock', 'platform', 'floating', 'void'] }),
  V('ice_spike', 'Ice Spike', 'Cluster of sharp comet-ice spikes. Solid, but stand on the flat chunk at its base', [2, 3, 2], (part, kit) => {
    const g = kit.group(); const m = kit.mat(0xd6f6ff, { emissive: 0x7fdcff, emissiveIntensity: 0.25, transparent: true, opacity: 0.9 });
    g.add(kit.blob(0.9, kit.mat(0xa8dff5), undefined, 1.1, 0.35, 1.1));
    for (const [x, z, h, rx, rz] of [[0, 0, 3, 0, 0], [0.5, 0.2, 1.8, 0.2, -0.3], [-0.4, 0.3, 1.5, 0.3, 0.35], [0.1, -0.5, 1.2, -0.4, 0.1]]) g.add(at(kit.cone(0.3, h, m, 6), x, 0.15, z, rx, 0, rz));
    return g;
  }, () => [cyl(0.55, 3)], { tags: ['ice', 'spike', 'comet', 'crystal', 'void'] }),
  V('moon_arch', 'Moon Arch', 'Natural rock arch worn by space dust: run under it or along its top', [6, 4, 2], (part, kit) => {
    const F = SF(kit); const g = kit.group(); const m = F.m('dust'); g.add(kit.archX(6, 4, 2, 1.1, m));
    for (let i = 0; i < 5; i++) { const a = (i / 4) * Math.PI; const c = kit.cyl(0.25, 0.2, 0.05, F.m('rock'), 10); c.position.set(-Math.cos(a) * 2.45, Math.sin(a) * 3.4 + 0.2, 1.01); c.rotation.x = Math.PI / 2; g.add(c); }
    return g;
  }, () => [box(1.1, 3.2, 2, [-2.45, 0, 0]), box(1.1, 3.2, 2, [2.45, 0, 0]), oneWay(6, 0.9, 2, [0, 3.1, 0])], { tags: ['arch', 'rock', 'moon', 'gate', 'void'] }),
  V('monolith', 'Monolith', 'Tall black slab humming with cyan glyphs', [1.4, 5, 0.6], (part, kit) => {
    const g = kit.group(); g.add(kit.roundedBox(1.4, 5, 0.6, 0.06, kit.mat(0x14182c))); for (let i = 0; i < 6; i++) { const l = kit.box(0.5 + (i % 3) * 0.2, 0.06, 0.02, glowMat(kit, CYAN, 1)); l.position.set((i % 2 ? 0.15 : -0.1), 0.8 + i * 0.6, 0.31); l.castShadow = false; g.add(l); } return g;
  }, () => [box(1.4, 5, 0.6)], { tags: ['monolith', 'slab', 'mystery', 'void', 'decor'] }),
  V('starlight_tree', 'Starlight Tree', 'Alien tree whose twisty branches end in glowing star-fruit', [3, 4.6, 3], (part, kit) => {
    const g = kit.group(); const bark = kit.mat(0x4a3a6a); g.add(kit.cyl(0.2, 0.35, 2.4, bark, 8));
    for (let i = 0; i < 5; i++) { const a = i * 1.26, br = kit.group(); br.position.y = 1.8 + (i % 2) * 0.4; br.rotation.set(0.7, a, 0); const st = kit.cyl(0.06, 0.12, 1.5, bark, 6); br.add(st); const f = kit.star(0.28, 0.12, glowMat(kit, 0xfff2a0, 1)); f.position.y = 1.6; f.castShadow = false; br.add(f); g.add(br); }
    const cap = kit.sphere(0.9, kit.mat(0x7a5ad8, { emissive: 0x3a2a8a, emissiveIntensity: 0.3 })); cap.position.y = 2.2; cap.scale.y = 0.6; g.add(cap);
    return g;
  }, () => [cyl(0.35, 2.4)], { tags: ['tree', 'alien', 'plant', 'glow', 'void'] }),
  V('glow_lichen', 'Glow Lichen', 'Patch of softly glowing lichen: lights up dark caves and moon nights', [2.4, 0.2, 2.4], (part, kit) => {
    const g = kit.group(); for (let i = 0; i < 9; i++) { const a = i * 2.4, r = 0.3 + (i % 4) * 0.25; const d = kit.cyl(0.25 + (i % 3) * 0.1, 0.3, 0.06, glowMat(kit, i % 2 ? LIME : CYAN, 0.6), 8); d.position.set(Math.cos(a) * r, 0, Math.sin(a) * r); d.castShadow = false; g.add(d); } return g;
  }, () => [], { scaleMode: 'xyz', tags: ['lichen', 'glow', 'plant', 'light', 'void', 'decor'] }),
  V('egg_pods', 'Alien Egg Pods', 'Cluster of warm, wobbling alien eggs on a rock', [2.2, 1.6, 2.2], (part, kit) => {
    const g = kit.group(); g.add(kit.blob(1.0, kit.mat(0x6b5a7a), undefined, 1.1, 0.3, 1.1));
    for (const [x, z, s] of [[0, 0, 1], [0.6, 0.3, 0.7], [-0.5, 0.4, 0.75], [0.1, -0.6, 0.6]]) { const e = kit.sphere(0.42 * s, kit.mat(0xb8ff8a, { emissive: 0x5aff3a, emissiveIntensity: 0.25, transparent: true, opacity: 0.85 })); e.scale.y = 1.35; e.position.set(x, 0.2, z); g.add(e); }
    return g;
  }, () => [cyl(0.85, 1.3)], { tags: ['egg', 'alien', 'nest', 'void', 'decor'] }),
  V('dead_satellite', 'Dead Satellite', 'Old tumbled satellite: bent solar wings, cracked dish, one stubborn blinking light', [4, 2, 2.4], (part, kit) => {
    const F = SF(kit); const g = kit.group(); g.add(at(F.panel(1.2, 1.2, 1.2, 'hull', 0.1), 0, 0.2, 0, 0.2, 0.3, 0.1));
    for (const s of [-1, 1]) { const w = kit.box(1.6, 0.06, 1.0, kit.mat(0x2a4fc0, { emissive: 0x0b1f66, emissiveIntensity: 0.3 })); w.position.set(s * 1.5, 0.9 + s * 0.2, 0); w.rotation.set(0.1, 0, s * 0.35); g.add(w); }
    const dish = new THREE.Mesh(new THREE.SphereGeometry(0.6, 16, 6, 0, TAU, 0, 0.9), kit.mat(0xe6ebf3, { side: THREE.DoubleSide })); dish.position.set(0, 1.5, 0.3); dish.rotation.x = -1; g.add(dish);
    g.add(at(antennaM(kit, 0.5, RED), 0.4, 1.4, -0.4, 0.4));
    return g;
  }, () => [box(1.6, 1.6, 1.6)], { tags: ['satellite', 'wreck', 'junk', 'void', 'decor'] }),
  V('comet_tail', 'Comet Tail', 'Glowing comet streaking past (decor: no collision). Put it on a path for a fly-by', [2, 2, 8], (part, kit) => {
    const g = kit.group(); g.userData.passable = 'flyby light streak'; const head = kit.sphere(0.7, kit.mat(0xeaffff, { emissive: 0x9feaff, emissiveIntensity: 1 })); head.position.set(0, 0.3, 3.3); g.add(head);
    for (let i = 0; i < 3; i++) { const c = kit.cone(0.75 - i * 0.18, 6 - i, kit.mat(i ? 0x9feaff : 0xffffff, { transparent: true, opacity: 0.35 - i * 0.08, emissive: 0x6fdcff, emissiveIntensity: 1, depthWrite: false }), 14); c.rotation.x = -Math.PI / 2; c.position.set(0, 1, 3.6); c.castShadow = false; g.add(c); }
    return g;
  }, () => [], { tags: ['comet', 'sky', 'void', 'decor', 'glow'] }),
  V('nebula_card', 'Nebula Backdrop', 'Huge soft nebula cloud card for the far background (Colour picks the gas)', [24, 14, 0.2], (part, kit) => {
    const col = { violet: [0xa77bff, 0xff7ad9], teal: [0x39e6ff, 0x3a5aff], ember: [0xff8a1f, 0xff4d5e] }[part?.props?.color] || [0xa77bff, 0xff7ad9];
    const g = kit.group(); g.userData.passable = 'distant starlight'; for (let i = 0; i < 6; i++) { const r = 4 + (i % 3) * 2; const m = new THREE.Mesh(new THREE.CircleGeometry(r, 24), kit.mat(col[i % 2], { transparent: true, opacity: 0.16, emissive: col[i % 2], emissiveIntensity: 0.8, depthWrite: false, side: THREE.DoubleSide })); m.position.set((i - 2.5) * 3.2, 6 + Math.sin(i * 1.7) * 2.5, (i % 2) * 0.05); m.castShadow = false; g.add(m); }
    for (let i = 0; i < 14; i++) { const s = kit.sphere(0.08 + (i % 3) * 0.04, glowMat(kit, 0xffffff, 1)); s.position.set(Math.sin(i * 7.3) * 11, 1 + ((i * 3.7) % 12), 0.1); s.castShadow = false; g.add(s); }
    return g;
  }, () => [], { props: { color: SEL('Colour', ['violet', 'teal', 'ember'], 'violet', 'Gas colour') }, tags: ['nebula', 'backdrop', 'sky', 'void', 'decor'] }),
  V('gas_giant', 'Ringed Gas Giant', 'Enormous banded planet with rings, for the far background (no collision)', [20, 20, 20], (part, kit) => {
    const g = kit.group(); g.userData.passable = 'sky backdrop'; const b = kit.sphere(7, kit.mat(0xffb27a)); b.position.y = 3; g.add(b);
    for (let i = 0; i < 4; i++) { const t = ringFlat(kit, 7.02 * Math.cos((i - 1.5) * 0.28), 0.25, kit.mat(i % 2 ? 0xe07a4a : 0xffe1a8)); t.position.y = 10 + Math.sin((i - 1.5) * 0.28) * 7; g.add(t); }
    const ring = ringFlat(kit, 11, 1.2, kit.mat(0xffe8c0, { transparent: true, opacity: 0.7 })); ring.scale.y = 0.15; ring.position.y = 10; ring.rotation.set(0.35, 0, 0.15); g.add(ring);
    g.traverse((o) => { if (o.isMesh) o.castShadow = false; });
    return g;
  }, () => [], { tags: ['planet', 'backdrop', 'sky', 'giant', 'void', 'decor'] }),
  // ---------------------------------------------------------------- the Station
  V('truss_beam', 'Truss Beam', 'Open lattice girder: walk along its top rails, see through its sides. Stretch it as long as you like', [6, 1, 1.2], (part, kit) => {
    const F = SF(kit); const g = lattice(kit, 6, 1, 1.2, part); g.add(at(kit.box(6, 0.05, 1.0, kit.mat(0x8d9ab0, { transparent: true, opacity: 0.5 })), 0, 0.93, 0)); return g;
  }, () => [oneWay(6, 1, 1.2)], { scaleMode: 'xyz', tags: ['truss', 'girder', 'beam', 'station', 'bridge'] }),
  V('grated_floor', 'Grated Floor', 'See-through metal grating: you can see the drop under your feet', [4, 0.2, 4], (part, kit) => {
    const F = SF(kit); const g = kit.group(); g.add(kit.tiled(new THREE.BoxGeometry(4, 0.12, 4).translate(0, 0.06, 0), kit.texMat('grid', 0x9aa6b8, { transparent: true, opacity: 0.85, alphaTest: 0.1 }), { scale: sc3(part), tile: 1 }));
    for (const s of [-1, 1]) { g.add(at(F.trim(4, 0.2, 0.14, 'accent'), 0, 0, s * 1.93)); g.add(at(F.trim(0.14, 0.2, 4, 'navy'), s * 1.93, 0, 0)); }
    return g;
  }, () => [box(4, 0.2, 4)], { scaleMode: 'xyz', tags: ['grate', 'floor', 'see-through', 'station'] }),
  V('tube_corridor', 'Glass Tube Corridor', 'Walk-through glass tube with a deck floor and light rings: stars all around you', [3.6, 3.6, 6], (part, kit) => {
    const F = SF(kit); const g = kit.group(); g.add(F.panel(2.4, 0.25, 6, 'hull', 0.05));
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(1.8, 1.8, 6, 28, 1, true), glassMat(kit, 0x9feaff, 0.38)); tube.rotation.x = Math.PI / 2; tube.position.y = 1.7; tube.castShadow = false; g.add(tube);
    g.add(kit.repeatAlong(() => { const r = new THREE.Mesh(new THREE.TorusGeometry(1.82, 0.07, 6, 28), F.m('navy')); r.position.y = 1.7; return r; }, 6 * sc3(part)[2], Math.max(2,6*sc3(part)[2]/150), { axis: 'z', scale: part?.scale }));
    g.add(at(F.glowStrip(5.6, 'glow', 0.05), 0, 0.25, 0, 0, Math.PI / 2));
    return g;
  }, () => [box(2.4, 0.25, 6), ...archShell(3.2, 0, 1.6, 6, 0.2, [0, 1.7, 0]),
    surface(3.6, 1.8, 6, u => 1 - Math.sqrt(Math.max(0, (1.6 / 1.8) ** 2 - u * u)), [0, -0.1, 0], {}, u => 1 - Math.sqrt(Math.max(0, 1 - u * u)))], { scaleMode: 'xyz', tags: ['tube', 'corridor', 'glass', 'tunnel', 'station'] }),
  V('ring_walkway', 'Ring Walkway', 'One eighth of a station ring: a curved deck. Eight make a full ring', [6.4, 0.6, 3], (part, kit) => {
    const F = SF(kit); const g = kit.group(); const R = 8, w = 2.4, a0 = -Math.PI / 8, a1 = Math.PI / 8;
    // p2_reds (p2_coherence / p1_collide): the deck was a filled pie slice from the ring's centre (8 m of floor drawn where
    // nothing collides, and it read as a plain wedge); now the real annular band, with plate seams across it
    const sh = new THREE.Shape(); const N = 16, ro = R + w / 2, ri = R - w / 2;
    for (let i = 0; i <= N; i++) { const t = a0 + ((a1 - a0) * i) / N; i ? sh.lineTo(ro * Math.sin(t), ro * Math.cos(t)) : sh.moveTo(ro * Math.sin(t), ro * Math.cos(t)); }
    for (let i = N; i >= 0; i--) { const t = a0 + ((a1 - a0) * i) / N; sh.lineTo(ri * Math.sin(t), ri * Math.cos(t)); }
    const dg = new THREE.ExtrudeGeometry(sh, { depth: 0.5, bevelEnabled: false }); dg.rotateX(Math.PI / 2); dg.translate(0, 0.5, 0);
    const deck = kit.mesh(dg, F.m('hull')); deck.position.set(0, 0, -R); g.add(deck);
    for (let k = 1; k < 4; k++) { const t = a0 + ((a1 - a0) * k) / 4; const seam = kit.box(0.06, 0.02, w - 0.3, F.m('navy')); seam.position.set(Math.sin(t) * R, 0.5, Math.cos(t) * R - R); seam.rotation.y = t; seam.castShadow = false; g.add(seam); }
    for (const r of [R - w / 2 + 0.1, R + w / 2 - 0.1]) { const strip = new THREE.Mesh(new THREE.TorusGeometry(r, 0.05, 4, 12, a1 - a0), glowMat(kit, CYAN, 0.8)); strip.rotation.set(Math.PI / 2, 0, Math.PI / 2 + a0); strip.position.set(0, 0.52, -R); strip.castShadow = false; g.add(strip); }
    return g;
  }, () => Array.from({ length: 8 }, (_, i) => { const t0 = -Math.PI / 8 + (i * Math.PI) / 32, t1 = t0 + Math.PI / 32, q = (r, t) => [r * Math.sin(t), r * Math.cos(t) - 8]; return poly([q(9.2, t0), q(9.2, t1), q(6.8, t1), q(6.8, t0)], 0.5); }), { tags: ['ring', 'curve', 'walkway', 'station', 'deck'] }), // the band itself, in 8 exact quads
  V('server_wall', 'Server Wall', 'Wall of humming server racks with blinking lights', [4, 3, 0.8], (part, kit) => {
    const F = SF(kit); const g = kit.group(); g.add(F.panel(4, 3, 0.8, 'navy', 0.05));
    g.add(kit.repeatAlong((i) => { const r = kit.group(); r.add(at(kit.box(0.8, 2.4, 0.06, kit.mat(0x14182c)), 0, 0.3, 0.41)); for (let j = 0; j < 6; j++) { const l = kit.box(0.08, 0.05, 0.02, glowMat(kit, (i + j) % 3 ? LIME : ORANGE, 1)); l.position.set(-0.25 + (j % 3) * 0.25, 0.6 + Math.floor(j / 3) * 1.1 + (i % 2) * 0.3, 0.45); l.castShadow = false; r.add(l); } return r; }, 4, 1, { axis: 'x', scale: part?.scale }));
    return g;
  }, () => [box(4, 3, 0.8)], { scaleMode: 'xyz', def: { scaleLimits: [0.5, 50] }, tags: ['server', 'computer', 'wall', 'station'] }),
  V('hydro_bed', 'Hydroponic Bed', 'Glowing planter trough with rows of leafy space greens', [4, 1, 1.4], (part, kit) => {
    const F = SF(kit); const g = kit.group(); g.add(F.panel(4, 0.8, 1.4, 'hull', 0.06)); g.add(at(kit.box(3.8, 0.05, 1.2, glowMat(kit, 0x5a3aa8, 0.6)), 0, 0.78, 0));
    g.add(kit.repeatAlong(() => { const p = kit.group(); for (const z of [-0.35, 0.35]) { const l = kit.sphere(0.22, kit.mat(0x5fd35a)); l.position.set(0, 0.8, z); l.scale.y = 0.7; p.add(l); } return p; }, 4, 0.7, { axis: 'x', scale: part?.scale }));
    g.add(at(F.glowStrip(3.8, 'glow', 0.05), 0, 0.5, 0.71));
    return g;
  }, () => [box(4, 0.8, 1.4)], { scaleMode: 'xyz', tags: ['plants', 'garden', 'hydroponic', 'station', 'farm'] }),
  V('antenna_farm', 'Antenna Farm', 'Cluster of masts and dishes on a base plate', [4, 5, 4], (part, kit) => {
    const F = SF(kit); const g = kit.group(); g.add(F.panel(4, 0.3, 4, 'navy', 0.08));
    for (const [x, z, h] of [[-1.2, -1, 4.5], [1.1, -0.6, 3.2], [0.2, 1.2, 3.8], [-1, 1.3, 2.2]]) { g.add(at(kit.cyl(0.07, 0.1, h, F.m('metal'), 6), x, 0.3, z)); g.add(at(antennaM(kit, 0.3, h > 3.5 ? RED : ORANGE), x, h + 0.3, z)); }
    const dish = new THREE.Mesh(new THREE.SphereGeometry(0.8, 16, 6, 0, TAU, 0, 0.9), kit.mat(0xe6ebf3, { side: THREE.DoubleSide })); dish.position.set(1.2, 1.4, 1.2); dish.rotation.x = -0.8; g.add(dish);
    return g;
  }, () => [box(4, 0.3, 4), cyl(0.2, 4.8, [-1.2, 0, -1])], { tags: ['antenna', 'mast', 'dish', 'station', 'decor'] }),
  V('vent_floor', 'Vent Floor', 'Deck plate with glowing vent grilles (decor; pair with an Oxygen Vent for air)', [4, 0.4, 4], (part, kit) => {
    const F = SF(kit); const g = kit.group(); g.add(kit.tiledBox(4, 0.4, 4, kit.texMat('metal', 0xd6dce6), { scale: sc3(part), tile: 1 }));
    g.add(kit.repeatAlong(() => { const v = kit.group(); v.add(at(kit.box(1.2, 0.03, 0.8, kit.mat(0x1f2a5c)), 0, 0.4, 0)); for (let k = 0; k < 4; k++) { const s = kit.box(1.1, 0.04, 0.06, glowMat(kit, CYAN, 0.6)); s.position.set(0, 0.41, -0.3 + k * 0.2); s.castShadow = false; v.add(s); } return v; }, 4, 2, { axis: 'x', scale: part?.scale }));
    return g;
  }, () => [box(4, 0.4, 4)], { scaleMode: 'xyz', def: { scaleLimits: [0.5, 50] }, tags: ['vent', 'floor', 'deck', 'station'] }),
  V('cable_bundle', 'Cable Bundle', 'Thick bundle of coloured power cables: walkable, a step over', [6, 0.6, 0.8], (part, kit) => {
    const g = kit.group(); [[0xff8a1f, -0.22], [0x39e6ff, 0], [0xff4d5e, 0.22], [0x8cff6a, 0.11]].forEach(([c, z], i) => { const m = kit.cyl(0.12, 0.12, 6, kit.mat(c, c === 0x39e6ff ? { emissive: c, emissiveIntensity: 0.3 } : undefined), 10); m.rotation.z = Math.PI / 2; m.position.set(0, 3.0 * 0 + 0.15 + (i === 3 ? 0.2 : 0), z); m.geometry.translate(0, -3, 0); g.add(m); });
    g.add(kit.repeatAlong(() => at(kit.box(0.12, 0.5, 0.72, kit.mat(0x30343c)), 0, 0, 0), 6, 1.5, { axis: 'x', scale: part?.scale }));
    return g;
  }, () => [box(6, 0.5, 0.7)], { scaleMode: 'xyz', tags: ['cable', 'wire', 'power', 'station'] }),
];

// Rigid assemblies leave the spaces between struts and inside rings open.
for (const def of VOID) {
  if (['star_rock_ring', 'star_asteroid_chunk', 'star_ice_spike', 'star_moon_arch', 'star_dead_satellite', 'star_cable_bundle'].includes(def.id)) def.fitSolids = 'replace';
}
