// meadow Wave 4B land and decor (franchises_A.md 1.5): three meadow soil styles (every universal terrain shape's Style select
// lists them), then the signature layers of Wobble Meadows: farm, hedge maze, giant garden, brookside, under-meadow (burrows) and
// sky garden. Table-driven: one row per piece over the shared builders in common.js. Bottom-centre origin, +Z front.
import * as THREE from 'three';
import { box, cyl, climbVolume, ellipsoid, surface } from '../../../collision/shapes.js';
import { kit as meshkit } from '../../../gfx/meshkit.js';
import { Mech } from '../../../parts/mech_util.js';
import { MW, TAU, n0, CN, CS, CB, at, flower, leafPad, mushroom, hedge, planks, picket, mound, TAGS } from './common.js';

meshkit.registerSoil?.('meadow_hedge', { label: 'Clipped hedge', top: ['checker', 0x3a9a3a], lip: 0x4cb84a, body: 0x2f7f32 });
meshkit.registerSoil?.('meadow_cobble', { label: 'Meadow cobbles', top: ['stone', 0xd8d2c4], side: ['stone', 0xc4bcae] });
meshkit.registerSoil?.('meadow_burrow', { label: 'Burrow earth', top: ['checker', 0x8a5e3c], lip: 0x7a5236, body: 0x6a4630 });
export const MEADOW_SOILS = ['meadow_hedge', 'meadow_cobble', 'meadow_burrow'];

const sc3 = (part) => (Array.isArray(part?.scale) ? part.scale.map((v) => +v || 1) : [1, 1, 1]);
// row -> part def. o: {cat, scale ('uniform'|'xz'|'free'|'none'), lim, props, cols(part), create, tags}
function capSteps(part){
  const p=part.props||{},s=part.scale?.[1]||1;
  const n=Math.max(2,Math.min(224,Math.round(p.capCount||Math.ceil(Math.max(5,4*s)))));
  const r=Math.min(.75,3.3/(n-1)),base=n<=5?.95:3/n*1.12;
  return Array.from({length:n},(_,i)=>{
    const u=i/(n-1),a=u*4.4*(p.reverseCaps?-1:1);
    return {x:Math.sin(a)*1.3,z:Math.cos(a)*1.3,y:base+u*(3-base),r};
  });
}
const L = (id, label, layer, description, size, build, o = {}) => ({
  id: 'meadow_' + id, category: o.cat || 'land', label, description, size, scaleMode: o.scale || 'uniform', tier: o.tier ?? 0, franchise: 'meadow',
  ...(o.lim ? { scaleLimits: o.lim } : {}), tags: TAGS('scenery', layer, ...(o.tags || [])), props: o.props || {},
  buildMesh: (part, kit) => build(kit, part), colliders: o.cols || (() => []), ...(o.create ? { create: o.create } : {}),
});
const block = (kit, part, w, h, d, style) => kit.group(kit.landBlock(w, h, d, style, { scale: sc3(part) }));

// bouncy mushroom caps
class Bouncy extends Mech { step() { if (!this.part.props?.bouncy) return; const p = this.player; if (p && this._gt > 0 && (p.vel?.y ?? 0) <= 0.5) { p.bounce(n0(this.part.props?.boost, 16)); this.sfx('spring', { pitch: 0.9 }); this._gt = 0; } } }
const MUSH = { small: [1.4, 1.6], medium: [2.6, 3], large: [4, 5] };

export const LAND_DEFS = [
  // ---------------------------------------------------------------- farm
  L('barn', 'Red Barn', 'farm', 'A big red barn with white trim, hay loft door and a walkable roof ridge. Solid; stand it at the heart of a farm.', [8, 7, 10],
    (kit) => { const g = kit.group(); g.add(kit.box(8, 4.4, 10, MW.red));
      for (const s of [-1, 1]) { const r = kit.box(4.6, 0.3, 10.4, 0x7a3a2a); r.position.set(s * 2.05, 4.4 + 1.25, 0); r.rotation.z = -s * 0.62; g.add(r); }
      g.add(at(kit.box(0.4, 0.4, 10.6, 0x7a3a2a), 0, 6.75, 0)); for (const z of [-5.01, 5.01]) { const t = kit.mesh(gable(8, 2.6), MW.red); t.position.set(0, 4.4, z); g.add(t); }
      g.add(at(kit.box(3, 3.2, 0.1, MW.cream), 0, 0, 5.02)); g.add(at(kit.box(2.7, 2.9, 0.08, 0x8a3a2a), 0, 0.15, 5.06)); for (const s of [-1, 1]) g.add(at(kit.box(3.8, 0.16, 0.06, MW.cream), 0, 1.6, 5.1, 0, 0, s * 0.82));
      g.add(at(kit.box(1.4, 1.2, 0.08, 0x5a2a1a), 0, 4.6, 5.04)); return g; },
    { cols: () => [box(8, 4.4, 10), surface(8.2, 2.75, 10.4, u => 1 - Math.abs(u) * 0.96, [0, 4.4, 0])], tags: ['barn', 'building', 'big'], tier: 1 }),
  L('silo', 'Grain Silo', 'farm', 'A tall tin silo with a domed cap and a ladder up one side (climbable) to the walkable top.', [3.2, 9, 3.4],
    (kit) => { const g = kit.group(); g.add(kit.cyl(1.5, 1.5, 8, 0xc8d0d8, 18)); for (let y = 1; y < 8; y += 1.4) g.add(at(kit.torus(1.52, 0.04, 0x9aa3ad), 0, y - 1.56, 0, Math.PI / 2)); g.add(at(kit.blob(1.55, MW.red, undefined, 1, 0.5, 1), 0, 8, 0));
      for (let y = 0.4; y < 8; y += 0.45) g.add(at(kit.box(0.7, 0.07, 0.07, 0x6a6f79), 0, y, 1.62)); for (const sx of [-1, 1]) g.add(at(kit.box(0.07, 8, 0.07, 0x6a6f79), sx * 0.35, 0, 1.62)); return g; },
    { cols: () => [cyl(1.5, 8.6), climbVolume('ladder', 0.8, 8, 0.6, [0, 0, 1.75])], tags: ['silo', 'tower', 'ladder', 'climb'] }),
  L('picket_fence', 'Picket Fence', 'farm', 'White picket fence, 4 m (scale it longer: pickets keep their spacing in the material, posts stay chunky).', [4, 1, 0.3],
    (kit, part) => { const g = kit.group(); const sx = sc3(part)[0]; const p = picket(kit, 4 * sx, 1); p.scale.set(1 / sx, 1, 1); g.add(p); g.userData.fitSolids="replace"; return g; },
    { scale: 'free', lim: [0.25, 16], cols: () => [box(4, 1, 0.25)], tags: ['fence', 'picket', 'border'] }),
  L('hay_bale', 'Hay Bale', 'farm', 'A tied round hay bale lying on its side: solid, stackable, a good step.', [1.6, 1.4, 1.6],
    (kit) => { const g = kit.group(); g.add(at(kit.cyl(0.7, 0.7, 1.6, MW.hay, 18), 0, 0.7, -0.8, Math.PI / 2)); for (const z of [-0.4, 0.4]) g.add(at(kit.torus(0.71, 0.04, 0xc84a3a), 0, 0.7 - 0.71 - 0.04, z)); g.add(at(kit.cyl(0.5, 0.5, 1.62, 0xf0d878, 14), 0, 0.7, -0.81, Math.PI / 2)); return g; },
    { cols: () => [box(1.4, 1.4, 1.6)], tags: ['hay', 'bale', 'farm', 'step'] }),
  L('hay_cart', 'Hay Cart', 'farm', 'A wooden farm cart piled with hay. Its flat bed is a platform.', [2.4, 2.2, 3.6],
    (kit) => { const g = kit.group(); g.add(at(planks(kit, 2.2, 3.2, 0.2), 0, 0.9, 0)); for (const sx of [-1, 1]) { g.add(at(kit.box(0.12, 0.5, 3.2, MW.wood), sx * 1.05, 1.1, 0)); g.add(at(kit.cyl(0.6, 0.6, 0.15, MW.bark, 14), sx * 1.15, 0.6, 0, 0, 0, Math.PI / 2)); } g.add(at(kit.blob(1.0, MW.hay, undefined, 1, 0.55, 1.4), 0, 1.1, 0.1)); g.add(at(kit.box(0.1, 0.1, 1.4, MW.wood), 0, 0.85, 2.2)); return g; },
    { cols: () => [box(2.2, 1.1, 3.2), box(1.6, 0.7, 2.4, [0, 1.1, 0])], tags: ['cart', 'wagon', 'hay'] }),
  L('apple_tree', 'Orchard Tree', 'farm', 'A round orchard tree heavy with apples (red, or golden with the Variant). Trunk solid, the crown is scenery.', [3.6, 4.6, 3.6],
    (kit, part) => { const g = kit.group(); g.add(kit.cyl(0.25, 0.35, 2.2, MW.bark, 8)); const c = part.props?.variant === 'golden' ? MW.sun : MW.red; g.add(at(kit.blob(1.6, MW.leaf, undefined, 1, 0.85, 1), 0, 1.9, 0)); for (let i = 0; i < 9; i++) { const a = i * 2.39996, y = 2.3 + (i % 3) * 0.55; g.add(at(kit.sphere(0.17, c), Math.sin(a) * 1.35, y, Math.cos(a) * 1.35)); } return g; },
    { props: { variant: CS('Fruit', ['red', 'golden'], 'red', 'Apple colour') }, cols: () => [cyl(0.32, 2.2)], tags: ['tree', 'apple', 'orchard', 'fruit'] }),
  L('pumpkin', 'Prize Pumpkin', 'farm', 'A ribbed prize pumpkin; scale it up for a giant one you can stand on.', [1.4, 1.1, 1.4],
    (kit) => { const g = kit.group(); for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; g.add(at(kit.blob(0.42, MW.orange, undefined, 0.7, 1.25, 1), Math.sin(a) * 0.3, 0, Math.cos(a) * 0.3, 0, a)); } g.add(at(kit.cyl(0.06, 0.09, 0.3, 0x4a6a2a, 6), 0, 0.95, 0)); g.add(at(leafPad(kit, 0.22), 0.15, 0.98, 0)); return g; },
    { cols: () => [cyl(0.65, 1.0)], lim: [0.25, 8], tags: ['pumpkin', 'vegetable', 'harvest'] }),
  L('plough_field', 'Ploughed Field', 'farm', 'A strip of furrowed soil with sprouting rows: walkable land, 6 x 6 m (scale it flat to any size).', [6, 0.5, 6],
    (kit, part) => { const g = block(kit, part, 6, 0.5, 6, 'meadow_burrow'); const s = sc3(part); const n = Math.max(3, Math.round(6 * s[0] / 1)); for (let i = 0; i < n; i++) { const x = -3 + (i + 0.5) * (6 / n); g.add(at(kit.box(0.35 / s[0], 0.08 / s[1], 5.6, 0x6a4630), x, 0.5, 0)); } return g; },
    { scale: 'xz', lim: [0.25, 16], cols: () => [box(6, 0.5, 6)], tags: ['field', 'soil', 'crops', 'ground'] }),
  L('water_trough', 'Water Trough', 'farm', 'A wooden water trough on legs. Solid, standable farm decor; the blue water top reads well as a drinking stop for ponies.', [2.6, 0.9, 1],
    (kit) => { const g = kit.group(); g.add(at(kit.box(2.6, 0.45, 1, MW.wood), 0, 0.3, 0)); g.add(at(kit.box(2.4, 0.06, 0.8, 0x6ab8e8), 0, 0.75, 0)); for (const sx of [-1, 1]) { g.add(at(kit.box(0.1, 0.15, 1, MW.wood), sx * 1.25, 0.75, 0)); g.add(at(kit.box(2.4, 0.15, 0.1, MW.wood), 0, 0.75, sx * 0.45)); g.add(at(kit.box(0.12, 0.3, 0.9, MW.bark), sx * 1.1, 0, 0)); } return g; },
    { cols: () => [box(2.6, 0.9, 1)], tags: ['trough', 'water', 'farm'] }),
  L('gate_arch', 'Farm Gate Arch', 'farm', 'A painted wooden gate arch with a sign board: the way into a farm or a course. Walk through; posts are solid.', [4, 3.4, 0.5],
    (kit) => { const g = kit.group(); for (const sx of [-1, 1]) g.add(at(kit.box(0.35, 3.2, 0.35, MW.wood), sx * 1.8, 0, 0)); g.add(at(kit.box(4.2, 0.6, 0.2, MW.cream), 0, 2.7, 0)); g.add(at(kit.box(4.4, 0.12, 0.3, MW.red), 0, 3.3, 0)); for (const sx of [-1, 1]) g.add(at(flower(kit, 0.25, MW.pink), sx * 1.8, 3.2, 0)); return g; },
    { cols: () => [box(0.35, 3.2, 0.35, [-1.8, 0, 0]), box(0.35, 3.2, 0.35, [1.8, 0, 0]), box(4.2, 0.7, 0.3, [0, 2.7, 0])], tags: ['gate', 'arch', 'entrance', 'sign'] }),
  // ---------------------------------------------------------------- hedge maze
  L('hedge_wall', 'Hedge Wall', 'hedge maze', 'A clipped hedge wall 4 m long and 2.4 m tall (scale freely: maze walls, borders, a giant hedge).', [4, 2.4, 1],
    (kit, part) => { const s = sc3(part); const g = kit.group(kit.landBlock(4, 2.4, 1, 'meadow_hedge', { scale: s })); const n = Math.max(1, Math.round(4 * s[0] / 1.2)); for (let i = 0; i < n; i++) g.add(at(kit.blob(0.32 / Math.max(1,s[0]), MW.leaf, undefined, 1, 0.5 * Math.max(1,s[0]) / Math.max(1,s[1]), Math.max(1,s[0]) / Math.max(1,s[2])), -2 + (i + 0.5) * (4 / n), 2.36, 0)); return g; },
    { scale: 'free', lim: [0.25, 16], cols: () => [box(4, 2.4, 1)], tags: ['hedge', 'wall', 'maze', 'garden'] }),
  L('hedge_corner', 'Hedge Corner', 'hedge maze', 'An L-shaped hedge corner piece for mazes (2 x 2 m arms).', [2.5, 2.4, 2.5],
    (kit) => { const g = kit.group(); const a = hedge(kit, 2.5, 2.4, 1); a.position.z = -0.75; g.add(a); const b = hedge(kit, 1, 2.4, 1.5); b.position.set(-0.75, 0, 0.5); g.add(b); return g; },
    { cols: () => [box(2.5, 2.4, 1, [0, 0, -0.75]), box(1, 2.4, 1.5, [-0.75, 0, 0.5])], tags: ['hedge', 'maze', 'corner'] }),
  L('hedge_tee', 'Hedge T', 'hedge maze', 'A T-junction hedge piece for mazes.', [3, 2.4, 2],
    (kit) => { const g = kit.group(); const a = hedge(kit, 3, 2.4, 1); a.position.z = -0.5; g.add(a); const b = hedge(kit, 1, 2.4, 1); b.position.z = 0.5; g.add(b); return g; },
    { cols: () => [box(3, 2.4, 1, [0, 0, -0.5]), box(1, 2.4, 1, [0, 0, 0.5])], tags: ['hedge', 'maze', 'junction'] }),
  L('hedge_arch', 'Hedge Arch', 'hedge maze', 'A hedge archway with a rose-studded top you can walk under (or across).', [3.4, 3.2, 1],
    (kit) => { const g = kit.group(); for (const sx of [-1, 1]) { const h = hedge(kit, 0.9, 2.4, 1); h.position.x = sx * 1.25; g.add(h); } const top = hedge(kit, 3.4, 0.8, 1); top.position.y = 2.4; g.add(top); for (let i = 0; i < 4; i++) g.add(at(flower(kit, 0.16, MW.red, MW.sun, 6), -1.2 + i * 0.8, 3.18, 0.3)); return g; },
    { cols: () => [box(0.9, 2.4, 1, [-1.25, 0, 0]), box(0.9, 2.4, 1, [1.25, 0, 0]), box(3.4, 0.8, 1, [0, 2.4, 0])], tags: ['hedge', 'arch', 'maze', 'gate'] }),
  L('topiary', 'Topiary', 'hedge maze', 'A clipped topiary in a stone pot: ball, spiral or bunny.', [1.4, 2.6, 1.4],
    (kit, part) => { const g = kit.group(); g.add(kit.cyl(0.55, 0.45, 0.6, MW.stone, 12)); const v = part.props?.shape || 'ball';
      if (v === 'spiral') for (let i = 0; i < 4; i++) g.add(at(kit.blob(0.5 - i * 0.09, MW.deep, undefined, 1, 0.6, 1), 0, 0.6 + i * 0.48, 0)); else if (v === 'bunny') { g.add(at(kit.blob(0.55, MW.deep, undefined, 1, 0.85, 1), 0, 0.6, 0)); g.add(at(kit.sphere(0.32, MW.deep), 0, 1.45, 0.2)); for (const sx of [-1, 1]) g.add(at(kit.blob(0.12, MW.deep, undefined, 1, 3, 1), sx * 0.13, 1.95, 0.15)); }
      else { g.add(at(kit.cyl(0.06, 0.06, 0.7, MW.bark, 6), 0, 0.6, 0)); g.add(at(kit.sphere(0.65, MW.deep), 0, 1.2, 0)); } return g; },
    { props: { shape: CS('Shape', ['ball', 'spiral', 'bunny'], 'ball', 'Clipping style') }, cols: p => [cyl(0.55, 0.6), ...(p.props?.shape === 'spiral' ?
      Array.from({length:4}, (_,i) => { const r = 0.5-i*0.09; return ellipsoid(r,r*0.6,r,[0,0.6+i*0.48,0]); }) :
      p.props?.shape === 'bunny' ? [ellipsoid(.55,.4675,.55,[0,.6,0]),ellipsoid(.32,.32,.32,[0,1.45,.2]),...[-1,1].map(s=>ellipsoid(.12,.36,.12,[s*.13,1.95,.15]))] :
      [cyl(.06,.7,[0,.6,0]),ellipsoid(.65,.65,.65,[0,1.2,0])])], tags: ['topiary', 'garden', 'hedge', 'pot'] }),
  L('garden_bench', 'Garden Bench', 'hedge maze', 'A slatted garden bench with curly iron ends.', [2, 1, 0.8],
    (kit) => { const g = kit.group(); for (let i = 0; i < 3; i++) g.add(at(kit.box(1.9, 0.06, 0.18, MW.plank), 0, 0.48, -0.2 + i * 0.2)); for (let i = 0; i < 2; i++) g.add(at(kit.box(1.9, 0.18, 0.05, MW.plank), 0, 0.7 + i * 0.22, -0.32)); for (const sx of [-1, 1]) { g.add(at(kit.box(0.06, 0.5, 0.6, MW.dark), sx * 0.9, 0, 0)); g.add(at(kit.torus(0.12, 0.025, MW.dark), sx * 0.93, 0.62, 0.22, 0, Math.PI / 2)); } return g; },
    { cols: () => [box(1.9, 0.55, 0.65)], tags: ['bench', 'seat', 'garden', 'park'] }),
  // ---------------------------------------------------------------- giant garden
  L('giant_mushroom', 'Giant Mushroom', 'giant garden', 'A giant spotted toadstool whose cap is a platform: small, medium or large; Bouncy makes the cap a springboard.', [4, 5, 4],
    (kit, part) => { const [r, h] = MUSH[part.props?.size] || MUSH.large; return mushroom(kit, r, h, part.props?.bouncy ? MW.pink : MW.cap); },
    { props: { size: CS('Size', ['small', 'medium', 'large'], 'large', 'Cap size and height'), bouncy: CB('Bouncy', false, 'The cap springs you up'), boost: CN('Bounce (m/s)', 16, 6, 30, 0.5, 'Spring speed when Bouncy') },
      cols: (part) => { const [r, h] = MUSH[part.props?.size] || MUSH.large; return [cyl(r * 0.4, h * 0.65), ellipsoid(r, r * 0.55, r, [0, h * 0.6, 0])]; } /* p1_collide: the cap as drawn (was a disc 2.7 m under a large cap's crown) */, create: (part, ctx) => new Bouncy(part, ctx), tags: ['mushroom', 'toadstool', 'platform', 'bounce', 'giant'] }),
  L('toadstool_stairs','Toadstool Stairs','giant garden','A staircase of spotted caps. Auto adds smaller steps along the curve when enlarged.',[4.1,3,4.1],
    (kit,part)=>{
      const g=kit.group();
      for(const [i,{x,y,z,r}] of capSteps(part).entries()){
        const stem=y-r*.45;
        const stalk=kit.cyl(.31*r,.42*r,stem,MW.cream,10);stalk.position.set(x,0,z);g.add(stalk);
        const cap=kit.cyl(.83*r,r,r*.45,i%2?MW.cap:MW.orange,16);
        cap.position.set(x,stem,z);g.add(cap);
        for(let j=0;j<3;j++){
          const a=i+j*TAU/3;
          const dot=kit.cyl(.145*r,.16*r,.026*r,MW.spot,8);
          dot.position.set(x+Math.cos(a)*.47*r,y-.01*r,z+Math.sin(a)*.47*r);g.add(dot);
        }
      }
      return g;
    },{props:{capCount:CN('Caps',0,0,224,1,'Zero fits the rise to the scale. Low counts create larger jumps.'),reverseCaps:CB('Reverse spiral',false,'Climb the other way around.')},
       cols:part=>capSteps(part).flatMap(({x,y,z,r})=>[cyl(.42*r,y-.45*r,[x,0,z]),cyl(r,.45*r,[x,y-.45*r,z])]),tags:['mushroom','stairs','steps','climb']}),
  L('giant_daisy', 'Giant Daisy', 'giant garden', 'A daisy taller than a house; its yellow heart is a round platform.', [3, 4.5, 3],
    (kit) => { const g = kit.group(); g.add(kit.cyl(0.15, 0.2, 4, MW.stem, 8)); for (const s of [-1, 1]) { const l = leafPad(kit, 0.6); l.position.set(s * 0.5, 1.4, 0); l.rotation.z = s * 0.5; g.add(l); } const f = flower(kit, 1.4, MW.petal, MW.sun, 12); f.position.y = 4.0; g.add(f); return g; },
    { cols: () => [cyl(0.2, 4), cyl(0.55, 0.3, [0, 4.0, 0])], tags: ['daisy', 'flower', 'platform', 'giant'] }),
  L('clover_patch', 'Clover Patch', 'giant garden', 'A carpet of clover with little white flowers (flat scenery, scale it out).', [4, 0.3, 4],
    (kit) => { const g = kit.group(); for (let i = 0; i < 14; i++) { const a = i * 2.39996, r = Math.sqrt((i + 0.5) / 14) * 1.8; const c = kit.group(); for (let k = 0; k < 3; k++) { const l = kit.cyl(0.13, 0.11, 0.05, k ? MW.leaf : MW.grass, 7); l.position.set(Math.sin(k * 2.1) * 0.11, 0.1 + k * 0.012 + (i % 3) * 0.004, Math.cos(k * 2.1) * 0.11); c.add(l); } c.position.set(Math.sin(a) * r, 0, Math.cos(a) * r); g.add(c); if (i % 4 === 0) { g.add(at(kit.cyl(0.09, 0.07, 0.07, MW.petal, 8), Math.sin(a) * r + 0.2, 0.18, Math.cos(a) * r)); g.add(at(kit.cyl(0.035, 0.035, 0.09, MW.pink, 6), Math.sin(a) * r + 0.2, 0.18, Math.cos(a) * r)); } } return g; },
    { scale: 'xz', lim: [0.25, 8], tags: ['clover', 'grass', 'decor', 'ground cover'] }),
  L('log_tunnel', 'Hollow Log', 'giant garden', 'A fallen hollow log you can run through (and along the top of).', [3, 3, 6],
    (kit) => { const g = kit.group(); const N = 14; for (let i = 0; i < N; i++) { const a = (i / N) * TAU; const s = kit.box(0.7, 0.35, 6, i % 3 ? MW.bark : 0x7a4a2a); s.position.set(Math.sin(a) * 1.3, 1.3 + Math.cos(a) * 1.3 - 0.17, 0); s.rotation.z = -a; g.add(s); } for (const z of [-3, 3]) g.add(at(kit.torus(1.3, 0.12, 0xd8a870), 0, 0, z)); g.add(at(kit.blob(0.4, MW.moss, undefined, 1.4, 0.3, 2), 0.4, 2.55, 0.5)); return g; },
    { cols: () => [
      // Two halves of the bark shell. A clear bore through the middle and
      // a curved floor keep the log runnable on either side of the roof.
      ...[1, -1].map(sign => surface(2.96, 2.96, 6,
        u => 0.5 + (sign > 0 ? Math.sqrt(Math.max(0,1-u*u)) : -Math.sqrt(Math.max(0,0.76**2-u*u)))/2,
        [0,-0.18,0], {}, u => 0.5 + (sign > 0 ? Math.sqrt(Math.max(0,0.76**2-u*u)) : -Math.sqrt(Math.max(0,1-u*u)))/2))
    ], tags: ['log', 'tunnel', 'hollow', 'wood'] }),
  L('stump_table', 'Stump Table', 'giant garden', 'A wide tree stump with growth rings and a checked picnic cloth: a round platform.', [3, 1.2, 3],
    (kit) => { const g = kit.group(); g.add(kit.cyl(1.4, 1.6, 1.1, MW.bark, 16)); g.add(at(kit.cyl(1.38, 1.38, 0.04, 0xe8c08a, 16), 0, 1.09, 0)); for (const r of [0.5, 0.9, 1.2]) g.add(at(kit.torus(r, 0.02, 0xc89a6a), 0, 1.11 - r - 0.02, 0, Math.PI / 2)); g.add(at(kit.box(1.2, 0.02, 1.2, MW.red), 0.2, 1.12, 0.1)); return g; },
    { cols: () => [cyl(1.5, 1.12)], tags: ['stump', 'table', 'picnic', 'platform'] }),
  L('root_arch', 'Root Arch', 'giant garden', 'Two giant roots arching out of the ground: walk under, run over the top.', [5, 3, 1.4],
    (kit) => { const g = kit.group(); for (let i = 0; i <= 10; i++) { const u = i / 10, a = Math.PI * u; g.add(at(kit.sphere(0.6 - Math.abs(u - 0.5) * 0.3, MW.bark), -Math.cos(a) * 2.1, Math.sin(a) * 2.2 - 0.3, 0)); } return g; },
    { cols: () => [box(1, 1.8, 1.2, [-2, 0, 0]), box(1, 1.8, 1.2, [2, 0, 0]), box(3, 0.5, 1.2, [0, 2.0, 0])], tags: ['root', 'arch', 'tree'] }),
  L('giant_acorn', 'Giant Acorn', 'giant garden', 'An acorn the size of a boulder. Solid; climb on its cap.', [1.8, 2.2, 1.8],
    (kit) => { const g = kit.group(); g.add(kit.blob(0.85, MW.wood, undefined, 1, 1.15, 1)); g.add(at(kit.blob(0.95, MW.bark, undefined, 1, 0.45, 1), 0, 1.25, 0)); g.add(at(kit.cyl(0.08, 0.1, 0.4, MW.bark, 6), 0, 2.0, 0)); return g; },
    { cols: () => [cyl(0.85, 1.9)], tags: ['acorn', 'nut', 'giant', 'rock'] }),
  L('ladybird_rock', 'Ladybird Rock', 'giant garden', 'A boulder painted like a ladybird. Solid.', [2, 1.2, 2.4],
    (kit) => { const g = kit.group(); g.add(kit.blob(1, MW.red, undefined, 1, 0.6, 1.2)); g.add(at(kit.box(0.04, 0.02, 2.2, MW.dark), 0, 1.2, 0)); for (const [x, z] of [[-0.45, 0.4], [0.45, 0.3], [-0.4, -0.4], [0.4, -0.5]]) g.add(at(kit.blob(0.2, MW.dark, undefined, 1, 0.4, 1), x, 0.95, z)); g.add(at(kit.blob(0.45, MW.dark, undefined, 1, 0.6, 0.8), 0, 0.1, 1.1)); return g; },
    { cols: () => [box(1.8, 1.1, 2.2)], tags: ['rock', 'ladybird', 'boulder'] }),
  // ---------------------------------------------------------------- brookside
  L('stepping_stone', 'Stepping Stone', 'brookside', 'A flat mossy stepping stone for brooks and ponds.', [1.4, 0.5, 1.4],
    (kit) => { const g = kit.group(); g.add(kit.blob(0.7, MW.stone, undefined, 1, 0.38, 0.9)); g.add(at(kit.blob(0.25, MW.moss, undefined, 1, 0.2, 1), 0.2, 0.44, 0.1)); return g; },
    { cols: () => [cyl(0.62, 0.5)], tags: ['stone', 'water', 'stepping', 'brook'] }),
  L('reed_clump', 'Reed Clump', 'brookside', 'Cattails and reeds for pond edges (scenery).', [1.4, 2, 1.4],
    (kit) => { const g = kit.group(); for (let i = 0; i < 9; i++) { const a = i * 2.39996, r = 0.2 + (i % 3) * 0.2, h = 1.2 + (i % 4) * 0.25; g.add(at(kit.cyl(0.03, 0.04, h, 0x7a9a3a, 4), Math.sin(a) * r, 0, Math.cos(a) * r, (i % 2 - 0.5) * 0.2)); if (i % 3 === 0) g.add(at(kit.cyl(0.07, 0.07, 0.3, MW.bark, 6), Math.sin(a) * r, h - 0.1, Math.cos(a) * r)); } return g; },
    { tags: ['reeds', 'cattail', 'pond', 'water', 'plants'] }),
  L('lily_pad', 'Lily Pad', 'brookside', 'A big floating lily pad with a pink flower: a still platform on water.', [2.4, 0.3, 2.4],
    (kit) => { const g = kit.group(); g.add(kit.cyl(1.2, 1.2, 0.12, MW.leaf, 20)); g.add(at(kit.box(0.04, 0.03, 1.1, MW.deep), 0, 0.12, 0.55)); g.add(at(flower(kit, 0.25, MW.pink, MW.sun, 7), 0.5, 0.12, -0.4)); return g; },
    { cols: () => [cyl(1.15, 0.14)], tags: ['lily', 'pad', 'water', 'pond', 'platform'] }),
  L('footbridge', 'Footbridge', 'brookside', 'A humped wooden footbridge with rails, 6 m long: walk over brooks.', [2.2, 1.9, 6],
    (kit) => { const g = kit.group(); for (let i = 0; i < 12; i++) { const u = (i + 0.5) / 12, z = -3 + u * 6, y = Math.sin(u * Math.PI) * 0.8; g.add(at(kit.box(1.8, 0.14, 0.48, i % 2 ? MW.plank : MW.wood), 0, y, z)); } for (const sx of [-1, 1]) for (let i = 0; i <= 6; i++) { const u = i / 6, y = Math.sin(u * Math.PI) * 0.8; g.add(at(kit.box(0.1, 1.0, 0.1, MW.bark), sx * 0.9, y, -3 + u * 6)); } return g; },
    { cols: () => [
      surface(1.8, 0.94, 6, (_,v) => (0.14 + 0.8*Math.cos(v*Math.PI/2))/0.94, [0,0,0], {}, (_,v) => 0.8*Math.cos(v*Math.PI/2)/0.94),
      ...[-0.9,0.9].flatMap(x => Array.from({length:7}, (_,i) => box(0.1,1,0.1,[x,0.8*Math.sin(i*Math.PI/6),i-3])))
    ], tags: ['bridge', 'wood', 'brook', 'crossing'] }),
  L('mill_wall', 'Mill Pond Wall', 'brookside', 'A cobbled pond wall with a cap stone, 4 m (scale it).', [4, 1.4, 1],
    (kit, part) => { const s = sc3(part); const g = kit.group(kit.landBlock(4, 1.2, 1, 'meadow_cobble', { scale: s })); g.add(at(kit.box(4.1, 0.2, 1.1, 0xa8aeb6), 0, 1.2, 0)); return g; },
    { scale: 'free', lim: [0.25, 12], cols: () => [box(4, 1.4, 1)], tags: ['wall', 'stone', 'pond', 'cobble'] }),
  L('pebble_beach', 'Pebble Shore', 'brookside', 'A low shelf of smooth pebbles for brook banks: walkable, 4 x 4 m.', [4, 0.4, 4],
    (kit, part) => { const g = block(kit, part, 4, 0.3, 4, 'meadow_cobble'); for (let i = 0; i < 10; i++) { const a = i * 2.39996, r = Math.sqrt((i + 0.5) / 10) * 1.7; g.add(at(kit.blob(0.18, i % 2 ? 0xd8d2c4 : 0xa8aeb6, undefined, 1, 0.5, 1.2), Math.sin(a) * r, 0.28, Math.cos(a) * r)); } return g; },
    { scale: 'xz', lim: [0.25, 12], cols: () => [box(4, 0.3, 4)], tags: ['pebbles', 'shore', 'beach', 'ground'] }),
  // ---------------------------------------------------------------- under-meadow (burrows)
  L('burrow_wall', 'Burrow Wall', 'under-meadow', 'Packed earth wall with roots and pebbles for underground rooms (scale freely).', [4, 4, 1],
    (kit, part) => { const s = sc3(part); const g = kit.group(kit.landBlock(4, 4, 1, 'meadow_burrow', { scale: s })); for (let i = 0; i < 3; i++) g.add(at(kit.cyl(0.05 / Math.max(1,s[0]), 0.08 / Math.max(1,s[0]), 1.2, MW.bark, 5), -1.2 + i * 1.2, 2.4 - i * 0.6, 0.52, 0.2, 0, 0.6 - i * 0.5)); return g; },
    { scale: 'free', lim: [0.25, 16], cols: () => [box(4, 4, 1)], tags: ['burrow', 'dirt', 'wall', 'underground', 'cave'] }),
  L('burrow_floor', 'Burrow Floor', 'under-meadow', 'An earth floor slab for burrow rooms (4 x 4 m, scale it).', [4, 1, 4],
    (kit, part) => block(kit, part, 4, 1, 4, 'meadow_burrow'), { scale: 'free', lim: [0.25, 16], cols: () => [box(4, 1, 4)], tags: ['burrow', 'floor', 'dirt', 'underground'] }),
  L('burrow_ceiling', 'Burrow Ceiling', 'under-meadow', 'An earth ceiling slab with dangling roots: place it over a burrow room.', [4, 1, 4],
    (kit, part) => { const g = block(kit, part, 4, 1, 4, 'meadow_burrow'); for (let i = 0; i < 5; i++) { const a = i * 2.39996, r = Math.sqrt((i + 0.5) / 5) * 1.5; g.add(at(kit.cyl(0.05, 0.02, 0.8, MW.bark, 5), Math.sin(a) * r, -0.8, Math.cos(a) * r)); } return g; },
    { scale: 'free', lim: [0.25, 16], cols: () => [box(4, 1, 4)], tags: ['burrow', 'ceiling', 'roots', 'underground'] }),
  L('root_pillar', 'Root Pillar', 'under-meadow', 'A twisted column of roots holding up the meadow above: solid, 4 m tall.', [1.4, 4, 1.4],
    (kit) => { const g = kit.group(); for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU; const r = kit.cyl(0.18, 0.26, 4, i % 2 ? MW.bark : 0x7a4a2a, 7); r.position.set(Math.sin(a) * 0.32, 0, Math.cos(a) * 0.32); r.rotation.set(Math.cos(a) * 0.05, 0, Math.sin(a) * 0.05); g.add(r); } return g; },
    { cols: () => [cyl(0.55, 4)], lim: [0.25, 8], tags: ['root', 'pillar', 'column', 'underground'] }),
  L('crystal_seam', 'Crystal Seam', 'under-meadow', 'A cluster of glowing blue crystals poking out of the earth (scenery; a soft glow underground).', [1.6, 1.4, 1.2],
    (kit) => { const g = kit.group(); for (let i = 0; i < 6; i++) { const c = kit.cone(0.16 + (i % 3) * 0.05, 0.8 + (i % 3) * 0.3, MW.crystal, 6, { emissive: 0x2a6a80 }); c.position.set(-0.5 + i * 0.2, 0, (i % 2) * 0.3 - 0.15); c.rotation.z = (i - 2.5) * 0.15; g.add(c); } return g; },
    { cols: () => Array.from({length:6},(_,i)=>{
      const r=.16+(i%3)*.05, h=.8+(i%3)*.3, a=(i-2.5)*.15;
      // Centre each taper on the leaning axis, from root to tip.
      return Array.from({length:4},(_,j)=>cyl(r*(1-(j+.25)/4),h*Math.cos(a)/4,[-.5+i*.2-h*Math.sin(a)*(j+.5)/4,h*Math.cos(a)*j/4,(i%2)*.3-.15]));
    }).flat(), tags: ['crystal', 'gem', 'glow', 'underground', 'cave'] }),
  L('lantern_beetle', 'Lantern Beetle Light', 'under-meadow', 'A sleepy glowing beetle on a root: a warm lamp for burrows (scenery).', [0.8, 0.9, 0.8],
    (kit) => { const g = kit.group(); g.add(kit.cyl(0.08, 0.1, 0.5, MW.bark, 6)); g.add(at(kit.blob(0.25, 0xffd860, { emissive: 0xb08010 }, 1, 0.8, 1.2), 0, 0.5, 0)); g.add(at(kit.blob(0.2, MW.dark, undefined, 1, 0.6, 0.6), 0, 0.6, 0.18)); return g; },
    { cols: () => [cyl(.09,.5),ellipsoid(.25,.2,.3,[0,.5,0]),ellipsoid(.2,.12,.12,[0,.6,.18])], tags: ['lantern', 'beetle', 'light', 'glow', 'underground'] }),
  L('worm_rail', 'Worm Trail', 'under-meadow', 'A friendly earthworm curling along a burrow floor (scenery).', [3, 0.4, 1],
    (kit) => { const g = kit.group(); for (let i = 0; i < 12; i++) { const u = i / 11; g.add(at(kit.sphere(0.13, i % 3 ? 0xe89a9a : 0xd88080), -1.4 + u * 2.8, 0, Math.sin(u * TAU) * 0.3)); } return g; },
    { cols: () => Array.from({length:12},(_,i)=>ellipsoid(.13,.13,.13,[-1.4+i*2.8/11,0,Math.sin(i*TAU/11)*.3])), tags: ['worm', 'decor', 'underground', 'critter'] }),
  // ---------------------------------------------------------------- sky garden
  L('beanstalk_leaf', 'Beanstalk Leaf', 'sky garden', 'A huge beanstalk leaf on a stub of stalk: a springy-looking (but steady) platform for sky gardens.', [3, 0.8, 4],
    (kit) => { const g = kit.group(); const l = leafPad(kit, 1.4); l.position.y = 0.3; g.add(l); g.add(at(kit.box(0.08, 0.05, 3.6, MW.stem), 0, 0.46, 0)); g.add(at(kit.cyl(0.25, 0.3, 0.5, MW.stem, 8), 0, 0, -2)); return g; },
    { cols: () => [ellipsoid(1.4,.168,2.24,[0,.3,0]),cyl(.28,.5,[0,0,-2])], tags: ['leaf', 'beanstalk', 'platform', 'sky'] }),
  L('cloud_lawn', 'Cloud Lawn', 'sky garden', 'A puffy cloud with a lawn growing on top: walkable sky ground (scale flat).', [6, 1.4, 6],
    (kit) => { const g = kit.group(); for (let i = 0; i < 7; i++) { const a = (i / 7) * TAU; g.add(at(kit.blob(1.3, 0xffffff, undefined, 1, 0.55, 1), Math.sin(a) * 2, -0.2, Math.cos(a) * 2)); } g.add(at(kit.blob(2.6, 0xffffff, undefined, 1, 0.215, 1), 0, -0.2, 0)); g.add(at(kit.cyl(2.7, 2.7, 0.12, MW.grass, 24), 0, 0.82, 0)); for (let i = 0; i < 5; i++) g.add(at(flower(kit, 0.15, i % 2 ? MW.pink : MW.petal, MW.sun, 6), Math.sin(i * 1.7) * 1.8, 0.95, Math.cos(i * 1.7) * 1.8)); return g; },
    { scale: 'xz', lim: [0.25, 8], cols: () => [cyl(2.7,.12,[0,.82,0]),ellipsoid(2.6,.559,2.6,[0,-.2,0]),...Array.from({length:7},(_,i)=>ellipsoid(1.3,.715,1.3,[Math.sin(i*TAU/7)*2,-.2,Math.cos(i*TAU/7)*2]))], tags: ['cloud', 'sky', 'lawn', 'platform'] }),
  L('vine_curtain', 'Vine Curtain', 'sky garden', 'A hanging curtain of leafy vines you can climb like a net (3 x 4 m; scale it).', [3, 4, 0.4],
    (kit) => { const g = kit.group(); g.add(at(kit.box(3.2, 0.25, 0.3, MW.bark), 0, 3.85, 0)); for (let i = 0; i < 7; i++) { const x = -1.35 + i * 0.45; g.add(at(kit.cyl(0.04, 0.04, 3.9, MW.stem, 4), x, 0, 0)); for (let y = 0.4; y < 3.8; y += 0.7) g.add(at(kit.blob(0.12, MW.leaf, undefined, 1.4, 0.3, 1), x + 0.08, y + (i % 2) * 0.3, 0.05)); } return g; },
    { scale: 'free', lim: [0.25, 8], cols: () => [climbVolume('net', 3, 3.8, 0.5, [0, 0, 0])], tags: ['vine', 'net', 'climb', 'curtain', 'sky'] }),
  L('hanging_basket', 'Hanging Basket', 'sky garden', 'A flower basket hanging from a hook on three ropes: its rim is a small round platform.', [1.8, 3, 1.8],
    (kit) => { const g = kit.group(); g.add(kit.cyl(0.85, 0.5, 0.6, 0xb08a50, 12)); g.add(at(kit.torus(0.85, 0.06, MW.bark), 0, 0.6 - 0.91, 0, Math.PI / 2)); for (let i = 0; i < 5; i++) g.add(at(flower(kit, 0.2, [MW.pink, MW.petal, MW.sun][i % 3], MW.sun, 6), Math.sin(i * 1.26) * 0.5, 0.62, Math.cos(i * 1.26) * 0.5)); for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU; const r = kit.cyl(0.02, 0.02, 2.5, MW.hay, 4); r.position.set(Math.sin(a) * 0.4, 0.55, Math.cos(a) * 0.4); r.rotation.set(-Math.cos(a) * 0.16, 0, Math.sin(a) * 0.16); g.add(r); } g.add(at(kit.torus(0.12, 0.03, 0x6a6f79), 0, 2.9, 0)); return g; },
    { cols: () => [cyl(0.85, 0.62)], tags: ['basket', 'flowers', 'hanging', 'platform', 'sky'] }),
];

function gable(w, h) { const sh = new THREE.Shape(); sh.moveTo(-w / 2, 0); sh.lineTo(w / 2, 0); sh.lineTo(0, h); sh.lineTo(-w / 2, 0); const g = new THREE.ExtrudeGeometry(sh, { depth: 0.1, bevelEnabled: false }); g.translate(0, 0, -0.05); return g; }
