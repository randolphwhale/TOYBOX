// cloud scenery (no create): floating sky islands (flat, sloped, hilly), walkable cloud floors / hills / steps / banks / arches,
// airship decks, gangplanks, hull sections, masts with crow's nests, railings, curved hull walls, academy tower & gate, sky dock,
// beacon, balloon cluster, cargo, anchor, hangar tent, spiral cloud stair.
import * as THREE from 'three';
import { box, cyl, surface, ramp, quarterPipe, hill, ellipsoid, arcBridge, stairs, oneWay } from '../../collision/shapes.js';
import { CK, C, puff, islandChunk, hullMesh, railing, balloon, propeller, sail, vaneArrow, ropeCoil, cadetCap, ball, cylC, coneC, torusC } from './models.js';
import { stepsFor, stairMeshes, partScale } from '../../terrain/index.js';

const sc = (id, label, description, size, buildMesh, colliders, extra = {}) => ({
  id, category: extra.category || 'land', label, description, size, scaleMode: extra.scaleMode || 'xyz', tier: extra.tier ?? 0, tags: ['scenery', ...(extra.tags || [])], props: extra.props || {},
  buildMesh, colliders,
});
// heightfield mesh matching a surface() collider (top(u,v) in 0..1 of h)
function surfMesh(kit, w, h, d, top, mat, seg = 24) {
  const g = new THREE.PlaneGeometry(w, d, seg, seg); g.rotateX(-Math.PI / 2); const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const u = (p.getX(i) / w) * 2, v = (p.getZ(i) / d) * 2; p.setY(i, Math.max(0, top(u, v)) * h); }
  g.computeVertexNormals(); const m = kit.mesh(g, mat); const grp = kit.group(m); const b = kit.box(w * 0.999, 0.02, d * 0.999, mat); grp.add(b); return grp;
}
const bump = (u, v) => { const r = Math.min(1, Math.hypot(u, v)); return 0.5 + 0.5 * Math.cos(Math.PI * r); };
const underside = (kit, F, w, d, depth) => { const c = kit.cone(Math.min(w, d) * 0.45, depth, F.m('rockDark'), 9); c.rotation.x = Math.PI; c.scale.set(w / Math.min(w, d), 1, d / Math.min(w, d)); return c; };

// ---------------------------------------------------------------- islands
export const skyIsland = sc('cloud_sky_island', 'Sky Island', 'Floating island of grass and rock with a stalactite underside: the basic ground of the sky academy', [6, 1, 6],
  (part, kit) => { const F = CK(kit); const g = islandChunk(kit, 6, 6, 1); for (let i = 0; i < 3; i++) { const t = kit.cone(0.12, 0.3, F.m('grassDark'), 5); t.position.set(-1.5 + i * 1.4, 1, 1.4 - i * 0.9); g.add(t); } return g; },
  () => [cyl(3, 1)], { tags: ['island', 'ground', 'floor', 'floating', 'grass'] });
export const skyIslet = sc('cloud_sky_islet', 'Sky Islet', 'Small floating stepping-stone islet', [3, 0.8, 3],
  (part, kit) => islandChunk(kit, 3, 3, 0.8), () => [cyl(1.5, 0.8)], { tags: ['island', 'platform', 'floating', 'stepping stone'] });
export const islandSlope = sc('cloud_island_slope', 'Island Slope', 'Grassy slope chunk of a sky island (ramp rising toward +Z)', [4, 2, 6],
  (part, kit) => { const F = CK(kit); const g = kit.group(kit.wedge(4, 2, 6, F.m('grass'))); const u = kit.box(4, 0.3, 6, F.m('rockDark')); u.position.y = -0.3; g.add(u); const c = underside(kit, F, 4, 6, 3); c.position.y = -0.3; g.add(c); return g; },
  () => [ramp(4, 2, 6)], { tags: ['ramp', 'slope', 'island', 'grass', 'incline'] });
export const islandHill = sc('cloud_island_hill', 'Island Hill', 'Round grassy hilltop island with a rocky root', [8, 2.5, 8],
  (part, kit) => { const F = CK(kit); const g = surfMesh(kit, 8, 2.5, 8, bump, F.m('grass')); const c = underside(kit, F, 7, 7, 4); g.add(c); const rim = kit.cyl(3.6, 3.4, 0.3, F.m('rock'), 14); rim.position.y = -0.28; g.add(rim); return g; },
  () => [hill(8, 2.5, 8)], { tags: ['hill', 'island', 'curve', 'grass', 'mound'] });

// ---------------------------------------------------------------- clouds you can stand on
export const cloudFloor = sc('cloud_cloud_floor', 'Cloud Floor', 'Fluffy walkable cloud slab (solid as a mattress)', [6, 1, 6],
  (part, kit) => puff(kit, 6.4, 1.1, 6.4), () => [box(6, 1, 6)], { tags: ['cloud', 'floor', 'platform', 'ground', 'fluffy'] });
export const cloudPuffPlatform = sc('cloud_cloud_puff', 'Cloud Puff', 'Single round puff platform for hop-scotch through the sky', [2.4, 0.8, 2.4],
  (part, kit) => puff(kit, 2.6, 0.9, 2.6), () => [cyl(1.2, 0.8)], { tags: ['cloud', 'platform', 'stepping stone', 'small'] });
export const cloudHill = sc('cloud_cloud_hill', 'Cumulus Mound', 'A soft rolling cloud hill (curved)', [6, 2, 6],
  (part, kit) => { const F = CK(kit); const g = surfMesh(kit, 6, 2, 6, bump, F.m('cloud'), 18); for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; const b = kit.blob(0.7, F.m('cloud'), undefined, 1.2, 0.6, 1); b.position.set(Math.cos(a) * 2.5, -0.2, Math.sin(a) * 2.5); g.add(b); } return g; },
  () => [hill(6, 2, 6), ...Array.from({ length: 6 }, (_, i) => {
    const a = i * Math.PI / 3;
    return ellipsoid(0.84, 0.42, 0.7, [Math.cos(a) * 2.5, -0.2, Math.sin(a) * 2.5]);
  })], { tags: ['cloud', 'hill', 'curve', 'mound'] });
export const cloudStairs = sc('cloud_cloud_stairs', 'Cloud Steps', 'Stair of stacked puffs rising toward +Z', [3, 2, 4],
  (part, kit) => { const g = kit.group(); const n = stepsFor(part, 4); if (n > 8) { g.add(stairMeshes(kit, 3, 2, 4, n, [CK(kit).m('cloud')], partScale(part))); return g; } for (let i = 0; i < n; i++) { const h = (2 * (i + 1)) / n; const p = puff(kit, 3.1, h, 4.4 / n); p.position.z = -2 + (4 / n) * (i + 0.5); g.add(p); } return g; },
  (part) => stairs(3, 2, 4, stepsFor(part, 4)), { tags: ['stairs', 'steps', 'cloud'] });
export const cloudBank = sc('cloud_cloud_bank', 'Cloud Bank', 'Curved cloud bank (quarter-pipe) for wall runs and launches', [4, 3, 4],
  (part, kit) => { const F = CK(kit); const g = kit.group(kit.quarterPipe(4, 3, 4, F.m('cloud'))); for (let i = 0; i < 4; i++) { const b = kit.blob(0.6, F.m('cloud'), undefined, 1.4, 0.8, 1); b.position.set(-1.5 + i, 2.6, 1.9); g.add(b); } return g; },
  () => [quarterPipe(4, 3, 4)], { tags: ['quarter pipe', 'curve', 'bank', 'cloud', 'slope'] });
export const cloudArch = sc('cloud_cloud_arch', 'Cloud Arch Bridge', 'A curved bridge of packed cloud arching between islands (spans Z): run across its top or fly under', [3, 3, 10],
  (part, kit) => { const F = CK(kit); const g = kit.group(kit.arch(3, 3, 10, 0.8, F.m('cloud'))); for (let i = 0; i < 7; i++) { const v = -0.9 + i * 0.3; const b = kit.blob(0.55, F.m('cloud'), undefined, 1.6, 0.7, 1); b.position.set(i % 2 ? 1.2 : -1.2, 3 * Math.cos((v * Math.PI) / 2) - 0.6, v * 5); g.add(b); } return g; },
  () => [arcBridge(3, 3, 10, 0.8)], { tags: ['arch', 'bridge', 'cloud', 'curve'] });
function cloudSteps(part){
  const p=part.props||{},n=Math.max(4,Math.min(48,Math.round(+p.stepCount||Math.max(12,6*(part.scale?.[1]||1)))));
  return Array.from({length:n},(_,i)=>{
    const a=(p.clockwise?-1:1)*i*2*Math.PI/n,y=5*(i+1)/n;
    return [Math.cos(a)*2.1,y-.45,Math.sin(a)*2.1];
  });
}
export const spiralStair=sc('cloud_spiral_stair','Spiral Cloud Stair','A rising curl of cloud steps. Reverse the climb or set the number of landings.',[6,6,6],
  (part,kit)=>{
    const F=CK(kit),g=kit.group(kit.cyl(.9,1.1,6,F.m('cloudShade'),16));
    for(let i=0;i<6;i++){const b=kit.blob(1,F.m('cloud'),undefined,1,.5,1);b.position.y=i;g.add(b)}
    const steps=cloudSteps(part);
    for(const [i,[x,y,z]] of steps.entries()){
      const step=kit.group();
      step.add(kit.cyl(.75,.58,.32,F.m(i%3===2?'cloudShade':'cloud'),20));
      const top=kit.cyl(.73,.75,.13,F.m('cloud'),20);top.position.y=.32;step.add(top);
      for(let j=0;j<4;j++){
        const a=Math.atan2(z,x)+(j-1.5)*.72;
        const geo=new THREE.SphereGeometry(.24,10,6).scale(1,.7,1);
        const tuft=kit.mesh(geo,F.m('cloud'));
        tuft.position.set(.58*Math.cos(a),.19,.58*Math.sin(a));step.add(tuft);
      }
      step.position.set(x,y,z);g.add(step);
    }
    return g;
  },part=>[cyl(1,6),...cloudSteps(part).map(at=>cyl(.75,.45,at))],
  {scaleMode:'none',tags:['stairs','spiral','curve','cloud','tower'],props:{
   stepCount:{type:'number',label:'Steps',min:0,max:48,step:1,default:0,tip:'Zero adds extra steps for taller towers. Fewer steps make a jumping course.'},
   clockwise:{type:'bool',label:'Reverse spiral',default:false}
  }});

// ---------------------------------------------------------------- decks & ships
export const deckFloor = sc('cloud_deck_floor', 'Airship Deck', 'Plank deck slab with copper edge bands', [6, 0.4, 6],
  (part, kit) => { const F = CK(kit); const g = kit.group(); for (let i = 0; i < 10; i++) { const p = kit.box(0.58, 0.4, 6, F.m(i % 2 ? 'wood' : 'woodLight')); p.position.x = -2.7 + i * 0.6; g.add(p); } for (const z of [-2.95, 2.95]) { const b = kit.box(6.02, 0.12, 0.1, F.m('copper')); b.position.set(0, 0.3, z); g.add(b); } return g; },
  () => [box(6, 0.4, 6)], { tags: ['deck', 'floor', 'wood', 'ship', 'platform'] });
export const gangplank = sc('cloud_gangplank', 'Gangplank', 'Slatted boarding ramp rising toward +Z', [1.6, 1.5, 5],
  (part, kit) => { const F = CK(kit); const g = kit.group(kit.wedge(1.6, 1.5, 5, F.m('wood'))); for (let i = 0; i < 7; i++) { const s = kit.box(1.62, 0.05, 0.08, F.m('woodDark')); const z = -2.5 + (i + 0.5) * (5 / 7); s.position.set(0, ((z + 2.5) / 5) * 1.5 + 0.02, z); g.add(s); } for (const sx of [-1, 1]) { const r = kit.cyl(0.03, 0.03, 5.2, F.m('rope'), 4); r.rotation.x = Math.PI / 2 - 0.29; r.position.set(sx * 0.78, 1.25, 0); g.add(r); } return g; },
  () => [ramp(1.6, 1.5, 5)], { tags: ['ramp', 'bridge', 'plank', 'ship', 'boarding'] });
export const hullSection = sc('cloud_hull_section', 'Airship Hull', 'A moored airship hull with walkable deck (deck top 2 m), balloon envelope overhead and a propeller', [3.4, 7, 9],
  (part, kit) => { const F = CK(kit); const g = hullMesh(kit, 9, 3.2, 2); for (const sx of [-1, 1]) { const r = railing(kit, 7.2, 0.7); r.rotation.y = Math.PI / 2; r.position.set(sx * 1.5, 2, 0); g.add(r); }
    const env = kit.blob(1.6, F.m('canvas'), undefined, 1, 0.8, 2.6); env.position.y = 5.0; g.add(env); for (let i = 0; i < 3; i++) { const b = kit.cyl(1.62, 1.62, 0.15, F.m('cadet'), 16); b.rotation.x = Math.PI / 2; b.scale.set(1, 1, 1); b.position.set(0, 6.3, -1.5 + i * 1.5); b.scale.y = 0.7; g.add(b); }
    for (const [x, z] of [[-1.2, -3], [1.2, -3], [-1.2, 3], [1.2, 3]]) { const c = kit.cyl(0.02, 0.02, 3.2, F.m('rope'), 4); c.position.set(x * 0.9, 2, z * 0.9); g.add(c); }
    const pr = propeller(kit, 0.9, 3); pr.position.set(0, 1.2, -4.75); g.add(pr); const fin = kit.box(0.08, 1.2, 1.0, F.m('cadet')); fin.position.set(0, 5.2, -4.2); g.add(fin); return g; },
  () => [box(3.2, 2, 7.8), box(0.15, 2.7, 7.2, [-1.5, 0, 0]), box(0.15, 2.7, 7.2, [1.5, 0, 0])], { scaleMode: 'none', tags: ['ship', 'airship', 'hull', 'deck', 'vehicle', 'landmark'] });
export const mast = sc('cloud_mast', 'Mast & Crow\'s Nest', 'Tall mast with a furled yard and a crow\'s nest you can jump up into from below (one-way floor at 6 m)', [2, 7.4, 2],
  (part, kit) => { const F = CK(kit); const g = kit.group(); const m = kit.cyl(0.16, 0.22, 7.4, F.m('woodDark'), 10); g.add(m); const yard = cylC(kit, 0.08, 0.08, 3.6, F.m('wood'), 8); yard.rotation.z = Math.PI / 2; yard.position.y = 4.4; g.add(yard);
    const furl = kit.blob(0.25, F.m('canvas'), undefined, 6, 0.8, 1); furl.position.y = 4.2; g.add(furl); const nest = kit.cyl(0.95, 0.8, 0.8, F.m('wood'), 12); nest.position.y = 5.6; g.add(nest); const rim = torusC(kit, 0.95, 0.06, F.m('copper'), undefined, 16); rim.rotation.x = Math.PI / 2; rim.position.y = 6.4; g.add(rim);
    const flag = kit.box(0.02, 0.5, 0.8, F.m('cadet')); flag.position.set(0, 7.0, 0.45); g.add(flag); for (const sx of [-1, 1]) { const sh = kit.cyl(0.015, 0.015, 5.6, F.m('rope'), 4); sh.position.set(sx * 0.95, 0, 0); sh.rotation.z = -sx * 0.17; g.add(sh); } return g; },
  () => [cyl(0.22, 7.4), oneWay(1.8, 0.2, 1.8, [0, 5.8, 0])], { scaleMode: 'none', tags: ['mast', 'pole', 'lookout', 'ship', 'tower', 'climb'] });
export const deckRail = sc('cloud_deck_railing', 'Deck Railing', 'Wooden railing with a copper hand-rail', [4, 1, 0.3],
  (part, kit) => railing(kit, 4, 0.9), () => [box(4, 1, 0.2)], { tags: ['railing', 'fence', 'ship', 'barrier'] });
export const hullCurve = sc('cloud_hull_curve', 'Curved Hull Wall', 'Quarter-circle bulwark of planks (radius 4) for round decks and arenas', [4.6, 1.6, 4.6],
  (part, kit) => { const F = CK(kit); const g = kit.group(); const n = 10, R = 4; for (let i = 0; i < n; i++) { const a = ((i + 0.5) / n) * Math.PI / 2; const seg = F.panel(0.3, 1.5, 2 * R * Math.sin(Math.PI / (4 * n)) + 0.06, i % 2 ? 'wood' : 'woodLight', 0.02); seg.position.set(Math.sin(a) * R, 0, Math.cos(a) * R); seg.rotation.y = a + Math.PI / 2; g.add(seg);
      const cap = kit.box(0.36, 0.1, 2 * R * Math.sin(Math.PI / (4 * n)) + 0.08, F.m('copper')); cap.position.set(Math.sin(a) * R, 1.5, Math.cos(a) * R); cap.rotation.y = a + Math.PI / 2; g.add(cap); }
    return kit.group(kit.at(g, -2, 0, -2)); },
  () => { const out = []; for (let i = 0; i <= 8; i++) { const a = (i / 8) * Math.PI / 2; out.push(cyl(0.3, 1.6, [-2 + Math.sin(a) * 4, 0, -2 + Math.cos(a) * 4])); } return out; }, { scaleMode: 'none', tags: ['wall', 'curve', 'round', 'ship', 'barrier'] });

// ---------------------------------------------------------------- academy & dock
export const academyTower = sc('cloud_academy_tower', 'Academy Tower', 'Round white academy tower with a red band and a flat crenellated roof (walkable)', [4, 8, 4],
  (part, kit) => { const F = CK(kit); const g = kit.group(); const b = kit.cyl(1.9, 2.1, 7.4, F.m('canvas'), 16); g.add(b); for (const y of [2.2, 5.2]) { const band = kit.cyl(1.95, 1.95, 0.3, F.m('cadet'), 16); band.position.y = y; g.add(band); }
    const top = kit.cyl(2.1, 1.95, 0.6, F.m('canvasDark'), 16); top.position.y = 7.4; g.add(top); for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; const c = kit.box(0.55, 0.5, 0.35, F.m('canvas')); c.position.set(Math.cos(a) * 1.85, 8, Math.sin(a) * 1.85); c.rotation.y = -a; g.add(c); }
    for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + 0.4; const w = kit.box(0.4, 0.8, 0.1, F.m('skyDeep')); w.position.set(Math.cos(a) * 1.92, 3.4, Math.sin(a) * 1.92); w.rotation.y = -a + Math.PI / 2; g.add(w); }
    const door = kit.box(0.9, 1.6, 0.1, F.m('woodDark')); door.position.set(0, 0, 2.02); g.add(door); const crest = ball(kit, 0.3, F.m('gold')); crest.scale.z = 0.3; crest.position.set(0, 6.1, 1.95); g.add(crest); return g; },
  () => [cyl(2.05, 8)], { tags: ['tower', 'building', 'academy', 'castle', 'landmark'] });
export const academyGate = sc('cloud_academy_gate', 'Academy Gate', 'Grand arched gate of the Cloudcastle Academy: walk through along Z, stand on top', [7, 5.5, 1.6],
  (part, kit) => { const F = CK(kit); const g = kit.group(); for (const sx of [-1, 1]) { const p = F.panel(1.6, 5, 1.6, 'canvas', 0.1); p.position.x = sx * 2.7; g.add(p); const c = kit.cone(1.0, 1.2, F.m('navy'), 8); c.position.set(sx * 2.7, 5, 0); g.add(c); const b = kit.box(1.62, 0.3, 1.62, F.m('cadet')); b.position.set(sx * 2.7, 3.6, 0); g.add(b); }
    const lintel = F.panel(3.9, 0.9, 1.4, 'canvasDark', 0.08); lintel.position.y = 3.9; g.add(lintel); const arc = torusC(kit, 1.9, 0.22, F.m('canvas'), undefined, 20, Math.PI); arc.position.y = 3.0; g.add(arc);
    const crest = kit.group(); crest.position.set(0, 4.35, 0.72); g.add(crest); const sh = cylC(kit, 0.4, 0.4, 0.08, F.m('cadet'), 16); sh.rotation.x = Math.PI / 2; crest.add(sh); for (const sx of [-1, 1]) { const w = kit.box(0.6, 0.12, 0.05, F.m('gold')); w.position.x = sx * 0.55; w.rotation.z = sx * 0.3; crest.add(w); }
    return g; },
  () => [box(1.6, 5, 1.6, [-2.7, 0, 0]), box(1.6, 5, 1.6, [2.7, 0, 0]), box(3.9, 0.9, 1.4, [0, 3.9, 0])], { tags: ['gate', 'arch', 'academy', 'entrance', 'castle'] });
export const skyDock = sc('cloud_sky_dock', 'Sky Dock', 'Floating mooring pier with bollards and lanterns (planks run along Z)', [3, 0.5, 8],
  (part, kit) => { const F = CK(kit); const g = kit.group(); for (let i = 0; i < 12; i++) { const p = kit.box(3, 0.3, 0.62, F.m(i % 2 ? 'wood' : 'woodLight')); p.position.set(0, 0.2, -3.7 + i * 0.67); g.add(p); } for (const sx of [-1, 1]) { const beam = kit.box(0.2, 0.25, 8, F.m('woodDark')); beam.position.set(sx * 1.3, 0, 0); g.add(beam); }
    for (const [x, z] of [[-1.3, -3.5], [1.3, -3.5], [-1.3, 3.5], [1.3, 3.5]]) { const b = kit.cyl(0.15, 0.18, 0.7, F.m('copper'), 8); b.position.set(x, 0.5, z); g.add(b); const l = ball(kit, 0.12, F.g('gold', 0.8)); l.position.set(x, 1.3, z); g.add(l); const lp = kit.cyl(0.03, 0.03, 0.6, F.m('iron'), 4); lp.position.set(x, 0.7, z); g.add(lp); }
    const coil = ropeCoil(kit, 0.3); coil.position.set(0.8, 0.5, 2); g.add(coil); const b = balloon(kit, 0.5, 'sky', 'canvas'); b.position.set(-1.3, 2.4, 0); g.add(b); const t = kit.cyl(0.01, 0.01, 1.9, F.m('rope'), 4); t.position.set(-1.3, 0.5, 0); g.add(t); return g; },
  () => [box(3, 0.5, 8)], { tags: ['dock', 'pier', 'platform', 'harbour', 'floating'] });
export const beacon = sc('cloud_sky_beacon', 'Sky Beacon', 'Lighthouse for airships: striped tower with a glowing lamp room', [2.4, 6.4, 2.4],
  (part, kit) => { const F = CK(kit); const g = kit.group(); for (let i = 0; i < 5; i++) { const s = kit.cyl(1.0 - i * 0.08, 1.08 - i * 0.08, 1, F.m(i % 2 ? 'cadet' : 'canvas'), 14); s.position.y = i; g.add(s); } const deck = kit.cyl(1.0, 1.0, 0.15, F.m('iron'), 14); deck.position.y = 5; g.add(deck);
    const lamp = kit.cyl(0.45, 0.45, 0.7, kit.mat(0xfff3b0, { emissive: 0xffd65a, emissiveIntensity: 1 }), 12); lamp.position.y = 5.15; lamp.castShadow = false; g.add(lamp); const roof = kit.cone(0.7, 0.6, F.m('navy'), 12); roof.position.y = 5.85; g.add(roof); const r = railing(kit, 1.6, 0.4, 'iron'); r.position.set(0, 5.15, 0.9); g.add(r); return g; },
  () => [...[0, 1, 2, 3, 4].map((i) => cyl(1.04 - i * 0.08, 1, [0, i, 0])), cyl(1.0, 0.15, [0, 5, 0]), cyl(0.45, 1.3, [0, 5.15, 0])], { tags: ['lighthouse', 'tower', 'beacon', 'light', 'landmark'] });
export const balloonCluster = sc('cloud_balloon_cluster', 'Balloon Cluster', 'Bunch of tethered striped balloons on a weighted crate (decor)', [2.4, 5, 2.4],
  (part, kit) => { const F = CK(kit); const g = kit.group(F.panel(0.8, 0.6, 0.8, 'woodLight', 0.04)); const cols = [['cadet', 'canvas'], ['sky', 'canvas'], ['gold', 'cadet'], ['navy', 'canvas']];
    for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2; const x = Math.cos(a) * 0.7, z = Math.sin(a) * 0.7, y = 3 + (i % 2) * 0.7; const b = balloon(kit, 0.5, cols[i][0], cols[i][1]); b.position.set(x, y, z); g.add(b); const s = kit.cyl(0.01, 0.01, y - 0.6, F.m('rope'), 4); s.position.set(x * 0.5, 0.6, z * 0.5); s.rotation.set(z * 0.08, 0, -x * 0.08); g.add(s); } return g; },
  () => [box(0.8, 0.6, 0.8)], { tags: ['balloon', 'decor', 'party', 'festive'] });
export const cargoStack = sc('cloud_cargo_stack', 'Cargo Stack', 'Stacked trade crates and a barrel lashed under netting (climbable)', [2.4, 2, 1.6],
  (part, kit) => { const F = CK(kit); const g = kit.group(); const a = F.panel(1.2, 1.2, 1.2, 'woodLight', 0.04); a.position.x = -0.55; g.add(a); const b = F.panel(1, 1, 1, 'wood', 0.04); b.position.set(-0.55, 1.2, 0); g.add(b); const c = kit.cyl(0.45, 0.45, 1.1, F.m('woodDark'), 12); c.position.set(0.65, 0, 0); g.add(c);
    for (const y of [0.15, 0.9]) { const h = kit.cyl(0.46, 0.46, 0.06, F.m('iron'), 12); h.position.set(0.65, y, 0); g.add(h); } const st = kit.box(0.6, 0.25, 0.02, F.m('cadet')); st.position.set(-0.55, 0.5, 0.61); g.add(st); return g; },
  () => [box(1.2, 1.2, 1.2, [-0.55, 0, 0]), box(1, 2.2, 1, [-0.55, 0, 0]), cyl(0.45, 1.1, [0.65, 0, 0])], { tags: ['crate', 'cargo', 'box', 'decor', 'ship'] });
export const anchorDecor = sc('cloud_anchor_decor', 'Great Anchor', 'A huge iron sky-anchor resting on its flukes (decor)', [2.4, 3, 0.8],
  (part, kit) => { const F = CK(kit); const g = kit.group(); const shank = kit.box(0.25, 2.4, 0.25, F.m('iron')); shank.position.y = 0.4; g.add(shank); const arm = torusC(kit, 1.0, 0.14, F.m('iron'), undefined, 16, Math.PI); arm.rotation.z = Math.PI; arm.position.y = 1.1; g.add(arm);
    for (const sx of [-1, 1]) { const f = coneC(kit, 0.25, 0.5, F.m('iron'), 4); f.position.set(sx * 1.0, 1.0, 0); f.rotation.z = -sx * 0.7; g.add(f); } const stock = kit.box(1.4, 0.18, 0.18, F.m('woodDark')); stock.position.y = 2.5; g.add(stock); const ring = torusC(kit, 0.28, 0.07, F.m('copper'), undefined, 12); ring.position.y = 3.05; g.add(ring); return g; },
  () => [box(0.4, 3, 0.4), box(2.2, 0.6, 0.4, [0, 0.3, 0])], { tags: ['anchor', 'decor', 'ship', 'iron'] });
export const hangarTent = sc('cloud_hangar_tent', 'Glider Hangar', 'Striped canvas hangar on copper poles: bounce up onto its roof from below (one-way), gliders racked inside', [5, 3.6, 5],
  (part, kit) => { const F = CK(kit); const g = kit.group(); for (const [x, z] of [[-2.3, -2.3], [2.3, -2.3], [-2.3, 2.3], [2.3, 2.3]]) { const p = kit.cyl(0.08, 0.09, 3.4, F.m('copper'), 6); p.position.set(x, 0, z); g.add(p); }
    for (let i = 0; i < 7; i++) { const s = kit.box(5 / 7, 0.08, 5.1, F.m(i % 2 ? 'cadet' : 'canvas')); s.position.set(-2.5 + (i + 0.5) * (5 / 7), 3.45, 0); g.add(s); } const ridge = cylC(kit, 0.06, 0.06, 5.2, F.m('copper'), 6); ridge.rotation.x = Math.PI / 2; ridge.position.y = 3.55; g.add(ridge);
    for (let i = 0; i < 2; i++) { const w = kit.box(2.2, 0.04, 0.6, F.m('canvas')); w.position.set(-0.8 + i * 1.8, 1.6 + i * 0.3, -1.6); w.rotation.x = 0.2; g.add(w); const r = kit.box(2.2, 0.05, 0.12, F.m('cadet')); r.position.set(-0.8 + i * 1.8, 1.62 + i * 0.3, -1.4); g.add(r); }
    const bench = F.panel(2.4, 0.8, 0.8, 'woodDark', 0.04); bench.position.set(0, 0, 1.6); g.add(bench); return g; },
  () => [oneWay(5, 0.15, 5, [0, 3.4, 0]), box(2.4, 0.8, 0.8, [0, 0, 1.6])], { tags: ['tent', 'hangar', 'roof', 'canopy', 'academy'] });
export const windmill = sc('cloud_sky_windmill', 'Sky Windmill', 'Little island windmill with canvas sails and a copper cap (decor; walkable base)', [3, 6, 3],
  (part, kit) => { const F = CK(kit); const g = kit.group(); const b = kit.cyl(1.0, 1.4, 4.4, F.m('canvas'), 10); g.add(b); const cap = kit.cone(1.2, 1.2, F.m('copper'), 10); cap.position.y = 4.4; g.add(cap); const hub = cylC(kit, 0.18, 0.18, 0.4, F.m('iron'), 8); hub.rotation.x = Math.PI / 2; hub.position.set(0, 4.3, 1.2); g.add(hub);
    for (let i = 0; i < 4; i++) { const arm = kit.group(); arm.position.set(0, 4.3, 1.35); arm.rotation.z = (i / 4) * Math.PI * 2 + 0.3; g.add(arm); const sp = kit.box(0.08, 2.4, 0.06, F.m('woodDark')); sp.geometry.translate(0, 1.2, 0); arm.add(sp); const s = kit.box(0.6, 1.8, 0.03, F.m(i % 2 ? 'cadet' : 'canvasDark')); s.geometry.translate(0.32, 1.4, 0); arm.add(s); }
    const door = kit.box(0.7, 1.3, 0.1, F.m('woodDark')); door.position.set(0, 0, 1.25); g.add(door); return g; },
  () => [cyl(1.33, 1.5), cyl(1.2, 1.5, [0, 1.5, 0]), cyl(1.07, 1.4, [0, 3, 0]), cyl(0.6, 0.7, [0, 4.4, 0])], { tags: ['windmill', 'building', 'decor', 'farm', 'landmark'] });
export const LAND = [skyIsland, skyIslet, islandSlope, islandHill, cloudFloor, cloudPuffPlatform, cloudHill, cloudStairs, cloudBank, cloudArch, spiralStair, deckFloor, gangplank, hullSection, mast, deckRail, hullCurve, academyTower, academyGate, skyDock, beacon, balloonCluster, cargoStack, anchorDecor, hangarTent, windmill];

// Fit the individual rigid pieces so gaps and curved outlines remain traversable.
for (const def of [cloudFloor, cloudStairs, cloudBank, hullSection, academyGate, skyDock, balloonCluster, hangarTent]) def.fitSolids = 'replace';
