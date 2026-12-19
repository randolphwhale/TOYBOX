// fern scenery: jungle terrain, temple stonework, bones, tar, lava, waterfalls. No `create` = static parts.
import { box, cyl, ellipsoid, ramp, oneWay, hazardVolume, surface, stairs, waterVolume, climbVolume } from '../../collision/shapes.js';
import { FERN, F_, frond, palm } from './models.js';
import { stepsFor, stairMeshes, partScale } from '../../terrain/index.js';

const S = (id, label, description, o) => ({ id, category: o.category ?? 'land', label, description, size: o.size, scaleMode: o.scaleMode ?? 'xyz', tier: o.tier ?? 0,
  tags: ['fern', 'jungle', ...(o.tags || [])], props: o.props ?? {}, buildMesh: o.buildMesh, colliders: o.colliders, create: o.create });

const tufts = (kit, g, w, d, y, n = 5, seed = 1) => { for (let i = 0; i < n; i++) { const a = Math.sin(seed * 12.9 + i * 78.2) * 0.5, b = Math.sin(seed * 4.1 + i * 31.7) * 0.5; const t = kit.cone(0.12, 0.3, i % 2 ? FERN.leaf : FERN.jungle, 5); t.position.set(a * (w - 0.3), y, b * (d - 0.3)); t.castShadow = false; g.add(t); } };

// ------------------------------------------------------------------ terrain
export const jungleBlock = S('fern_jungle_block', 'Jungle Block', 'Clay-earth block with a mossy jungle top', { size: [2, 2, 2], tags: ['block', 'ground'],
  buildMesh: (part, kit) => { const F = F_(kit); const g = kit.group(); g.add(F.panel(2, 1.75, 2, 'clay', 0.08)); for (const y of [0.45, 1.05]) { const st = kit.box(2.02, 0.08, 2.02, FERN.clayDark); st.position.y = y; g.add(st); } const top = F.panel(2.06, 0.3, 2.06, 'jungle', 0.1); top.position.y = 1.7; g.add(top); for (const [x, z] of [[-0.7, 1.03], [0.4, 1.03], [1.03, -0.3]]) { const drip = kit.roundedBox(0.3, 0.35, 0.08, 0.04, FERN.jungle); drip.position.set(x, 1.45, z); if (x > 1) { drip.rotation.y = Math.PI / 2; } g.add(drip); } tufts(kit, g, 2, 2, 2, 6, 3); return g; },
  colliders: () => [box(2, 2, 2)] });
export const templeBlock = S('fern_temple_block', 'Temple Block', 'Carved jungle-temple stone with clay glyph bands', { size: [2, 2, 2], tags: ['temple', 'block', 'stone'],
  buildMesh: (part, kit) => { const F = F_(kit); const g = kit.group(); g.add(F.panel(2, 2, 2, 'stone', 0.06)); for (const sz of [-1, 1]) { const band = kit.box(1.7, 0.3, 0.06, FERN.clay); band.position.set(0, 0.85, sz * 1.0); g.add(band); for (let i = 0; i < 4; i++) { const gl = kit.box(0.18, 0.14, 0.08, i % 2 ? FERN.bone : FERN.dark); gl.position.set(-0.6 + i * 0.4, 0.93, sz * 1.02); g.add(gl); } } const vine = kit.box(0.08, 1.4, 0.08, FERN.jungle); vine.position.set(0.9, 0.55, 1.02); g.add(vine); const lf = kit.blob(0.12, FERN.leaf, undefined, 1, 0.3, 1.6); lf.position.set(0.9, 1.0, 1.06); g.add(lf); return g; },
  colliders: () => [box(2, 2, 2)] });
export const mossyStone = S('fern_mossy_slab', 'Mossy Slab', 'Thin temple slab with a moss carpet; perfect platform', { size: [3, 0.5, 3], tags: ['platform', 'slab'],
  buildMesh: (part, kit) => { const F = F_(kit); const g = kit.group(); g.add(F.panel(3, 0.4, 3, 'stone', 0.06)); const m = kit.roundedBox(2.6, 0.12, 2.4, 0.05, FERN.moss); m.position.set(0.1, 0.38, -0.1); g.add(m); return g; },
  colliders: () => [box(3, 0.4, 3), box(2.6, 0.12, 2.4, [0.1, 0.38, -0.1])] });
export const mudSlide = S('fern_mud_slide', 'Mud Slide', 'Slick mud ramp: you slide down fast', { size: [3, 2, 6], tags: ['ramp', 'slide', 'mud'],
  buildMesh: (part, kit) => { const g = kit.group(); const w = kit.wedge(3, 2, 6, FERN.mud, { shininess: 90 }); g.add(w); for (const sx of [-1, 1]) { const r = kit.wedge(0.25, 2.25, 6.04, FERN.jungle); r.position.x = sx * 1.4; g.add(r); } return g; },
  colliders: () => [ramp(3, 2, 6, [0, 0, 0], { ice: true })] });
export const templeStairs = S('fern_temple_stairs', 'Temple Stairs', 'Steep carved stone steps', { size: [3, 2, 3], tags: ['stairs', 'temple'],
  buildMesh: (part, kit) => { const F = F_(kit); const g = kit.group(); const n = stepsFor(part, 4), dz = 3 / n; if (n > 8) { g.add(stairMeshes(kit, 3, 2, 3, n, [F.m(0xb8aa8e), F.m('stone')], partScale(part))); return g; } for (let i = 0; i < n; i++) { const s = F.panel(3, (2 * (i + 1)) / n, dz, i % 2 ? 'stone' : 0xb8aa8e, 0.04); s.position.z = -1.5 + dz * (i + 0.5); g.add(s); const lip = kit.box(3.02, 0.06, 0.08, FERN.clay); lip.position.set(0, (2 * (i + 1)) / n - 0.05, -1.5 + dz * (i + 1) - 0.035); g.add(lip); } return g; },
  colliders: (part) => stairs(3, 2, 3, stepsFor(part, 4)) });

// ------------------------------------------------------------------ plants
export const giantFern = S('fern_giant_fern', 'Giant Fern', 'Enormous fern fronds (decor; not solid)', { size: [3, 2.5, 3], scaleMode: 'uniform', tags: ['plant', 'decor'],
  buildMesh: (part, kit) => { const g = kit.group(); const f1 = frond(kit, 2.6, FERN.jungle, 8); g.add(f1); const f2 = frond(kit, 1.8, FERN.leaf, 6); f2.rotation.y = 0.4; f2.position.y = 0.3; g.add(f2); const c = kit.cone(0.25, 0.9, FERN.dark, 6); g.add(c); return g; }, colliders: () => [] });
export const palmTree = S('fern_palm_tree', 'Jungle Palm', 'Leaning palm with coconuts', { size: [2, 5, 2], scaleMode: 'uniform', tags: ['tree', 'palm'],
  buildMesh: (part, kit) => palm(kit, 4.6, 0.18), colliders: () => [cyl(0.3, 4.4)] });
export const vineWall = S('fern_vine_wall', 'Vine Wall', 'Wall draped in thick vines (great for wall jumps)', { size: [3, 4, 0.6], tags: ['wall', 'vine'],
  buildMesh: (part, kit) => { const F = F_(kit); const g = kit.group(); g.add(F.panel(3, 4, 0.5, 'stone', 0.05)); for (let i = 0; i < 6; i++) { const x = -1.25 + i * 0.5; const h = 2.2 + Math.sin(i * 2.3) * 1.2; const v = kit.cyl(0.05, 0.05, h, FERN.jungle, 6); v.position.set(x, 4 - h, 0.28); g.add(v); for (let k = 0; k < 3; k++) { const l = kit.blob(0.12, k % 2 ? FERN.leaf : FERN.jungle, undefined, 1, 0.3, 1.6); l.position.set(x + (k % 2 ? 0.08 : -0.08), 4 - h * (0.2 + k * 0.3), 0.32); l.rotation.z = k % 2 ? 0.6 : -0.6; g.add(l); } } const top = kit.roundedBox(3.2, 0.3, 0.7, 0.12, FERN.jungle); top.position.y = 3.85; g.add(top); return g; },
  colliders: () => [box(3, 4, 0.5)] });
export const flowerBush = S('fern_flower_bush', 'Volcano Flower Bush', 'Round jungle bush with lava-orange blossoms (decor)', { size: [1.6, 1.3, 1.6], scaleMode: 'uniform', tags: ['plant', 'decor'],
  buildMesh: (part, kit) => { const g = kit.group(); const b = kit.blob(0.8, FERN.jungle, undefined, 1, 0.75, 1); g.add(b); for (let i = 0; i < 7; i++) { const a = i * 0.9; const f = kit.sphere(0.12, i % 2 ? FERN.lava : FERN.amber, { emissive: i % 2 ? 0x441100 : 0 }); f.position.set(Math.sin(a) * 0.6, 0.5 + (i % 3) * 0.25, Math.cos(a) * 0.6); g.add(f); } return g; }, colliders: () => [0.8, 0.74, 0.66, 0.56, 0.44, 0.3, 0.15].map((r, i, a) => { const m = (r + (a[i + 1] ?? 0)) / 2; return cyl(r * 0.98, 0.6 + 0.6 * Math.sqrt(Math.max(0, 1 - (m / 0.8) ** 2))); }) });

// ------------------------------------------------------------------ bridges & walkways
export const palmLogBridge = S('fern_palm_log_bridge', 'Palm Log Bridge', 'Three lashed palm logs spanning a gap', { size: [2, 0.6, 6], scaleMode: 'xyz', tags: ['bridge', 'log'],
  buildMesh: (part, kit) => { const g = kit.group(); for (const x of [-0.62, 0, 0.62]) { const l = kit.cyl(0.3, 0.3, 6, x === 0 ? 0xa8703f : FERN.mud, 10); l.rotation.x = Math.PI / 2; l.position.set(x, 0.3, -3); g.add(l); } for (const z of [-2.2, 0, 2.2]) g.add(kit.trim(kit.at(kit.box(2.0, 0.1, 0.14, FERN.clay), 0, 0.56, z))); return g; },
  colliders: () => [surface(2, 0.6, 6, (u) => { const x = u; let best = 0; for (const c of [-0.62, 0, 0.62]) { const dx = x - c; if (Math.abs(dx) < 0.3) best = Math.max(best, (0.3 + Math.sqrt(0.09 - dx * dx)) / 0.6); } return Math.max(0.5, best); })] });
export const treetopWalk = S('fern_treetop_walkway', 'Treetop Walkway', 'Plank deck on stilts with rope rails; jump up through it from below', { size: [3, 3, 3], tags: ['walkway', 'treetop', 'platform'],
  buildMesh: (part, kit) => { const g = kit.group(); for (const [x, z] of [[-1.3, -1.3], [1.3, -1.3], [-1.3, 1.3], [1.3, 1.3]]) { const p = kit.cyl(0.12, 0.15, 2.8, FERN.mud, 8); p.position.set(x, 0, z); g.add(p); } for (let i = 0; i < 6; i++) { const pl = kit.roundedBox(3, 0.18, 0.48, 0.04, i % 2 ? 0xc89058 : 0xb87a48); pl.position.set(0, 2.82, -1.25 + i * 0.5); g.add(pl); } for (const sx of [-1, 1]) { const r = kit.cyl(0.03, 0.03, 3, FERN.bone, 6); r.rotation.x = Math.PI / 2; r.position.set(sx * 1.4, 3.5, -1.5); r.userData.passable='rope'; g.add(r); for (const z of [-1.3, 0, 1.3]) { const post = kit.cyl(0.04, 0.04, 0.7, FERN.mud, 5); post.position.set(sx * 1.4, 2.9, z); g.add(post); } } const leaves = frond(kit, 1.2, FERN.leaf, 5); leaves.position.set(1.3, 3.0, 1.3); leaves.userData.passable='fronds'; g.add(leaves); return g; },
  colliders: () => [oneWay(3,.18,3,[0,2.82,0]),
    ...[-1.3,1.3].flatMap(x=>[-1.3,1.3].map(z=>cyl(.135,2.82,[x,0,z]))),
    ...[-1.4,1.4].flatMap(x=>[-1.3,0,1.3].map(z=>cyl(.04,.7,[x,2.9,z]))) ] });

// ------------------------------------------------------------------ temple structures
export const steppedPyramid = S('fern_stepped_pyramid', 'Stepped Pyramid', 'Four-tier jungle temple pyramid with a shrine on top', { size: [8, 5, 8], tier: 1, tags: ['temple', 'pyramid', 'big'],
  buildMesh: (part, kit) => { const F = F_(kit); const g = kit.group(); for (let i = 0; i < 4; i++) { const w = 8 - i * 1.8; const t = F.panel(w, 1, w, i % 2 ? 'stone' : 0xb8aa8e, 0.05); t.position.y = i; g.add(t); const band = kit.box(w + 0.02, 0.12, w + 0.02, FERN.clay); band.position.y = i + 0.82; g.add(band); } const st = kit.wedge(1.6, 4, 3.6, 0xc8bca0); st.position.set(0, 0, 2.21); st.rotation.y = Math.PI; g.add(st); const shrine = F.panel(1.6, 1, 1.6, 'clay', 0.05); shrine.position.y = 4; g.add(shrine); const door = kit.box(0.6, 0.7, 0.05, FERN.dark); door.position.set(0, 4, 0.81); g.add(door); const gem = kit.sphere(0.2, FERN.amber, { emissive: FERN.amber, emissiveIntensity: 0.6 }); gem.position.set(0, 5.0, 0); g.add(gem); return g; },
  colliders: () => [box(8, 1, 8), box(6.2, 2, 6.2), box(4.4, 3, 4.4), box(2.6, 4, 2.6), box(1.6, 5, 1.6), surface(1.6, 4, 3.6, (u, v) => (1 - v) / 2, [0, 0, 2.2])] });
export const idolHead = S('fern_idol_head', 'Idol Head', 'Giant stone head with glowing amber eyes (stand on its flat top)', { size: [3, 3.5, 3], tier: 1, scaleMode: 'uniform', tags: ['temple', 'head', 'statue'],
  buildMesh: (part, kit) => { const F = F_(kit); const g = kit.group(); g.add(F.panel(3, 3.2, 2.6, 'stone', 0.2)); const brow = kit.box(2.8, 0.35, 0.4, FERN.stoneDark); brow.position.set(0, 2.2, 1.3); g.add(brow); for (const sx of [-1, 1]) { const e = kit.roundedBox(0.6, 0.35, 0.2, 0.08, FERN.amber, { emissive: FERN.amber, emissiveIntensity: 0.8 }); e.position.set(sx * 0.65, 1.8, 1.25); g.add(e); const ear = F.panel(0.3, 1.2, 0.6, 'stone', 0.08); ear.position.set(sx * 1.6, 1.2, 0); g.add(ear); const ring = kit.torus(0.18, 0.05, FERN.amber); ring.position.set(sx * 1.6, 0.8, 0.2); ring.rotation.y = Math.PI / 2; g.add(ring); } const nose = kit.wedge(0.6, 0.8, 0.5, FERN.stone); nose.position.set(0, 1.0, 1.45); g.add(nose); const lips = kit.roundedBox(1.6, 0.4, 0.3, 0.1, FERN.clay); lips.position.set(0, 0.45, 1.25); g.add(lips); const top = kit.roundedBox(3.1, 0.25, 2.7, 0.08, FERN.moss); top.position.y = 3.1; g.add(top); return g; },
  colliders: () => [box(3, 3.35, 2.6)] });
// A vertical hoop is two shells. At every depth use the actual circular
// section of the bone, keeping the lower arc out of the upper passage.
function boneCurve(r,t,cx,cy,cz,sign=1) {
  const R=r+t;
  const height=(u,v,side)=>{
    const a=r+side*t*Math.sqrt(Math.max(0,1-v*v));
    return Math.sqrt(Math.max(0,a*a-u*u*R*R))/R;
  };
  return surface(2*R,R,2*t,(u,v)=>sign>0?height(u,v,1):1-height(u,v,-1),
    [cx,sign>0?cy:cy-R,cz],{},(u,v)=>sign>0?height(u,v,-1):1-height(u,v,1));
}
export const boneArch = S('fern_bone_arch', 'Bone Arch', 'Two giant curved tusks meeting overhead', { size: [4, 4, 1], scaleMode: 'uniform', tags: ['bone', 'arch', 'gate'],
  buildMesh: (part, kit) => { const g = kit.group(); for (const sx of [-1, 1]) { const t = new kit.THREE.Mesh(new kit.THREE.TorusGeometry(1.8, 0.28, 10, 24, Math.PI), kit.mat(FERN.bone)); t.castShadow = t.receiveShadow = true; const h = kit.group(t); h.position.set(sx * 0.12, 0.4, sx * 0.12); g.add(h); } const base1 = kit.roundedBox(0.9, 0.4, 0.9, 0.1, FERN.stone); base1.position.x = -1.8; g.add(base1); const base2 = base1.clone(); base2.position.x = 1.8; g.add(base2); const skull = kit.blob(0.45, FERN.bone, undefined, 1.2, 0.8, 1); skull.position.set(0, 2.3, 0.1); g.add(skull); for (const sx of [-1, 1]) { const e = kit.sphere(0.1, FERN.tar); e.position.set(sx * 0.2, 2.55, 0.5); g.add(e); } return g; },
  colliders: () => [...[-1,1].flatMap(s=>[box(.9,.4,.9,[s*1.8,0,0]),boneCurve(1.8,.28,s*.12,.4,s*.12)]),
    ellipsoid(.54,.36,.45,[0,2.3,.1])] });
export const ribTunnel = S('fern_rib_tunnel', 'Rib Tunnel', 'Walk through the ribcage of a long-gone giant (ribs are climbable bars)', { size: [5, 4, 6], tier: 1, tags: ['bone', 'tunnel', 'fossil'],
  buildMesh: (part, kit) => { const g = kit.group(); const spine = kit.cyl(0.2, 0.2, 6.4, FERN.bone, 8); spine.rotation.x = Math.PI / 2; spine.position.set(0, 3.7, -3.2); g.add(spine); for (let i = 0; i < 5; i++) { const z = -2.5 + i * 1.25; const r = kit.torus(2.1, 0.17, FERN.bone); r.position.set(0, -0.5, z); const half = kit.group(r); g.add(half); const v = kit.sphere(0.28, 0xe6dcc4); v.position.set(0, 3.55, z); g.add(kit.trim(v)); } return g; },
  colliders: () => { const c = []; for (let i = 0; i < 5; i++) { const z = -2.5 + i * 1.25; c.push(boneCurve(2.1,.17,0,1.77,z),boneCurve(2.1,.17,0,1.77,z,-1),ellipsoid(.28,.28,.28,[0,3.55,z])); }
    c.push(box(.4,.4,6.4,[0,3.5,0]), { ...climbVolume('bars', 3.2, 2.0, 6, [0, 1.5, 0]), grip: 0.2 }); return c; } });
export const ribcageFrame = S('fern_ribcage_frame', 'Ribcage Climbing Frame', 'Fossil ribs as a jungle-gym: hop rib to rib', { size: [4, 4, 4], tier: 1, tags: ['bone', 'climb', 'fossil'],
  buildMesh: (part, kit) => { const g = kit.group(); for (let i = 0; i < 4; i++) { const y = 0.9 + i * 0.95; const b = kit.cyl(0.14, 0.14, 4, FERN.bone, 8); b.rotation.z = Math.PI / 2; b.position.set(2, y, -1.5 + i * 1.0); g.add(b); for (const sx of [-1, 1]) { const p = kit.cyl(0.18, 0.2, y - 0.13, 0xe6dcc4, 8); p.position.set(sx * 1.8, 0, -1.5 + i * 1.0); g.add(p); } } return g; },
  colliders: () => { const c = []; for (let i = 0; i < 4; i++) c.push(oneWay(4, 0.28, 0.4, [0, 0.76 + i * 0.95, -1.5 + i * 1.0]), box(0.36, 0.77 + i * 0.95, 0.36, [-1.8, 0, -1.5 + i]), box(0.36, 0.77 + i * 0.95, 0.36, [1.8, 0, -1.5 + i])); return c; } });
export const fossilSkull = S('fern_fossil_skull', 'Fossil Skull', 'Huge horned skull half-buried in the ground; climb on top', { size: [3, 2, 3.5], scaleMode: 'uniform', tags: ['bone', 'fossil', 'decor'],
  buildMesh: (part, kit) => { const g = kit.group(); const s = kit.blob(1.4, FERN.bone, undefined, 1, 0.65, 1.2); g.add(s); for (const sx of [-1, 1]) { const e = kit.sphere(0.35, FERN.dark); e.scale.set(1, 0.8, 0.5); e.position.set(sx * 0.6, 0.8, 1.2); g.add(e); const h = kit.cone(0.2, 1.2, FERN.bone, 8); h.rotation.x = 1.0; h.position.set(sx * 0.5, 1.4, 0.3); g.add(h); } for (let i = 0; i < 6; i++) { const t = kit.cone(0.1, 0.3, 0xe6dcc4, 5); t.rotation.x = Math.PI; t.position.set(-0.6 + i * 0.24, 0.45, 1.55); g.add(t); } return g; },
  colliders: () => [cyl(1.4, 1.8)] });
export const glyphPillar = S('fern_glyph_pillar', 'Glyph Pillar', 'Temple pillar carved with clay glyphs and an amber gem', { size: [1, 3, 1], tags: ['temple', 'pillar'],
  buildMesh(part, kit) {
    const F = F_(kit); const g = kit.group();
    g.add(F.panel(1, 0.3, 1, 'stone', 0.05));
    const sh = F.panel(0.8, 2.4, 0.8, 'stone', 0.08); sh.position.y = 0.3; g.add(sh);
    const cap = F.panel(1, 0.3, 1, 'stone', 0.05); cap.position.y = 2.7; g.add(cap);
    for (const y of [0.8, 1.5]) { const gl = kit.box(0.5, 0.18, 0.04, F.m('clay')); gl.position.set(0, y, 0.41); g.add(kit.trim(gl)); }
    const gem = kit.sphere(0.13, F.m('amber', { emissive: F.pal.amber, emissiveIntensity: 0.5 })); gem.position.set(0, 2.05, 0.38); g.add(gem);
    const vine = kit.box(0.08, 2.2, 0.08, F.m('jungle')); vine.position.set(0.38, 0.4, 0.38); vine.rotation.z = 0.1; g.add(kit.trim(vine));
    return g;
  },
  colliders: () => [box(1, 3, 1)] });
export const amberBlock = S('fern_amber_block', 'Fossil Amber Block', 'Glowing translucent amber with a fossil insect inside', { size: [2, 2, 2], tags: ['amber', 'block', 'glow'],
  buildMesh: (part, kit) => { const g = kit.group(); const b = kit.roundedBox(2, 2, 2, 0.25, FERN.amber, { emissive: 0xa85a00, emissiveIntensity: 0.35, transparent: true, opacity: 0.85 }); g.add(b); const bug = kit.blob(0.25, FERN.tar, undefined, 1, 0.6, 1.6); bug.position.set(0.1, 0.8, 0); g.add(bug); for (const sx of [-1, 1]) { const w = kit.box(0.5, 0.03, 0.2, 0xfff0c0); w.position.set(sx * 0.42, 1.14, 0); w.rotation.y = sx * 0.4; g.add(w); } return g; },
  colliders: () => [box(2, 2, 2)] });

// ------------------------------------------------------------------ hazards & landmarks
export const tarPit = S('fern_tar_pit', 'Tar Pit', 'Bubbling black tar: you sink and get stuck (hurts slowly)', { size: [4, 0.6, 4], scaleMode: 'xz', tags: ['tar', 'hazard', 'pit'],
  buildMesh: (part, kit) => { const g = kit.group(); const rim = kit.roundedBox(4, 0.4, 4, 0.15, FERN.mud); g.add(rim); const t = kit.roundedBox(3.4, 0.1, 3.4, 0.04, FERN.tar, { shininess: 120 }); t.position.y = 0.36; g.add(t); for (const [x, z, r] of [[0.6, 0.4, 0.2], [-0.8, -0.5, 0.14], [0.2, -1, 0.1], [-0.4, 0.9, 0.16]]) { const b = kit.sphere(r, 0x4a3a55, { shininess: 120 }); b.position.set(x, 0.38, z); b.scale.y = 0.6; g.add(b); } for (const [x, z] of [[1.5, 1.5], [-1.6, 1.2]]) { const bn = kit.cyl(0.06, 0.06, 0.8, FERN.bone, 6); bn.rotation.z = 1.1; bn.position.set(x, 0.5, z); g.add(bn); } return g; },
  colliders: () => [box(4, 0.15, 4), hazardVolume(3.4, 0.6, 3.4, 'spike', [0, 0.15, 0], { tag: 'tar' })] });
export const lavaChannel = S('fern_lava_channel', 'Lava Channel', 'Stone gutter carrying glowing lava (burns!)', { size: [2, 0.6, 6], scaleMode: 'xyz', tier: 1, tags: ['lava', 'hazard'],
  buildMesh: (part, kit) => { const g = kit.group(); for (const sx of [-1, 1]) { const w = kit.roundedBox(0.4, 0.6, 6, 0.06, FERN.stoneDark); w.position.x = sx * 0.8; g.add(w); } const bed = kit.box(1.2, 0.1, 6, FERN.stoneDark); g.add(bed); const lava = kit.box(1.2, 0.28, 6, FERN.lava, { emissive: FERN.lava, emissiveIntensity: 0.9 }); lava.position.y = 0.1; lava.castShadow = false; g.add(lava); for (let i = 0; i < 5; i++) { const c = kit.roundedBox(0.35, 0.08, 0.5, 0.03, 0x5a2a1a); c.position.set(Math.sin(i * 2.7) * 0.35, 0.36, -2.4 + i * 1.2); g.add(c); } return g; },
  colliders: () => [box(0.4, 0.6, 6, [-0.8, 0, 0]), box(0.4, 0.6, 6, [0.8, 0, 0]), box(1.2, 0.1, 6), hazardVolume(1.2, 0.5, 6, 'lava', [0, 0.1, 0])] });
export const volcanoCone = S('fern_volcano_cone', 'Volcano Cone', 'Smouldering volcano (climb its slopes; the crater glows)', { size: [10, 6, 10], tier: 2, scaleMode: 'uniform', tags: ['volcano', 'big', 'lava'],
  buildMesh: (part, kit) => { const g = kit.group(); const c = kit.cyl(1.6, 5, 5.6, 0x6a5040, 14); g.add(c); const band = kit.cyl(3.2, 4.0, 0.5, 0x5a3a2a, 14); band.position.y = 2.2; g.add(band); const lip = kit.torus(1.4, 0.35, 0x4a3020); lip.geometry.translate(0, -(1.4 + 0.35), 0); lip.rotation.x = Math.PI / 2; lip.position.y = 5.4; const lw = kit.group(lip); g.add(lw); const lava = kit.cyl(1.25, 1.25, 0.2, FERN.lava, 16, { emissive: FERN.lava, emissiveIntensity: 1 }); lava.position.y = 5.3; g.add(lava); const tilt = Math.atan2(3.4, 5.6), fc = Math.cos(Math.PI / 14); for (let i = 0; i < 4; i++) { const a = ((i * 3 + 1.5) * Math.PI * 2) / 14; const r = kit.box(0.35, 2.4, 0.12, FERN.lava, { emissive: FERN.lava, emissiveIntensity: 0.8 }); r.position.set(0, 2.75, (5 - (3.4 * 2.75) / 5.6) * fc + 0.03); r.rotation.x = -tilt; const pv = kit.group(r); pv.rotation.y = a; g.add(pv); } /* lava streaks lie on the cone facets */ return g; },
  colliders: () => [surface(10, 5.6, 10, (u, v) => { const r = Math.hypot(u, v); return r > 1 ? 0 : r < 0.32 ? 0.93 : 1 - (r - 0.32) / 0.68; })] });
export const waterfallCliff = S('fern_waterfall_cliff', 'Waterfall Cliff', 'Mossy cliff with a waterfall pouring into a pool', { size: [6, 6, 4], tier: 1, tags: ['cliff', 'water', 'waterfall'],
  buildMesh: (part, kit) => { const F = F_(kit); const g = kit.group(); const c = F.panel(6, 6, 2, 'stone', 0.25); c.position.z = -1; g.add(c); const top = kit.roundedBox(6.2, 0.4, 2.2, 0.15, FERN.jungle); top.position.set(0, 5.8, -1); g.add(top); const fall = kit.box(1.6, 5.6, 0.15, FERN.sky, { transparent: true, opacity: 0.7, emissive: 0x204060 }); fall.position.set(0, 0.4, 0.05); fall.castShadow = false; g.add(fall); for (let i = 0; i < 4; i++) { const s = kit.box(0.08, 5.4, 0.04, 0xffffff, { transparent: true, opacity: 0.6 }); s.position.set(-0.6 + i * 0.4, 0.5, 0.14); s.castShadow = false; g.add(s); } const pool = kit.roundedBox(3.4, 0.3, 1.8, 0.1, 0x3fa0d0, { transparent: true, opacity: 0.75 }); pool.position.set(0, 0, 1.0); g.add(pool); const rim = kit.torus(1.1, 0.18, FERN.stone); rim.geometry.translate(0, -(1.1 + 0.18), 0); rim.rotation.x = Math.PI / 2; rim.scale.set(1.6, 1, 0.85); const rw = kit.group(rim); rw.position.set(0, 0, 1); g.add(rw); for (const sx of [-1, 1]) g.add(kit.at(frond(kit, 1.2, FERN.leaf, 5), sx * 2.3, 0, 0.5)); return g; },
  colliders: () => [box(6, 6, 2, [0, 0, -1]), waterVolume(3.2, 0.3, 1.8, [0, 0, 1])] });

export const landDefs = [jungleBlock, templeBlock, mossyStone, mudSlide, templeStairs, giantFern, palmTree, vineWall, flowerBush, palmLogBridge, treetopWalk, steppedPyramid, idolHead, boneArch, ribTunnel, ribcageFrame, fossilSkull, glyphPillar, amberBlock, tarPit, lavaChannel, volcanoCone, waterfallCliff];
