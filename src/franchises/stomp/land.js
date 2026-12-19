// stomp scenery (no create): toy-city streets, curves, ramps, bridges, parks, hills, towers, volcano island.
import * as THREE from 'three';
import { box, cyl, ramp, quarterPipe, hill, arcBridge, hazardVolume } from '../../collision/shapes.js';
import { str } from '../../parts/mech_util.js';
import { C, S, hazardStripes, toyTree, toyTower, waterTank, windowsAround, ball, cylC, coneC, at } from './models.js';

const sc = (id, label, description, size, buildMesh, colliders, extra = {}) => ({
  id, category: extra.category || 'land', label, description, size, scaleMode: extra.scaleMode || 'xyz', tier: extra.tier ?? 0, tags: ['scenery', 'city', ...(extra.tags || [])], props: extra.props || {},
  buildMesh, colliders,
});
const GEO = new Map();
const G = (k, fn) => { let g = GEO.get(k); if (!g) { g = fn(); g.userData.shared = true; GEO.set(k, g); } return g; };
const flat = (kit, w, d, c, y, h = 0.02) => { const b = kit.box(w, h, d, c); b.position.y = y; b.castShadow = false; return b; };
function heightGeo(key, w, h, d, f, seg = 18) {
  return G(key, () => { const g = new THREE.PlaneGeometry(w, d, seg, seg); g.rotateX(-Math.PI / 2); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const u = p.getX(i) / (w / 2), v = p.getZ(i) / (d / 2); p.setY(i, h * f(u, v)); } g.computeVertexNormals(); return g.toNonIndexed(); });
}

// ---------------------------------------------------------------- streets
export const street = sc('stomp_street', 'Boulevard Street', 'Asphalt street tile with dashed lane lines and kerbs (tile it, scale it)', [4, 0.5, 4],
  (part, kit) => { const g = kit.group(); g.add(kit.box(4, 0.5, 4, C.asphalt)); for (let i = 0; i < 3; i++) g.add(at(flat(kit, 0.15, 0.7, C.hazard, 0.5), 0, 0.5, -1.4 + i * 1.4)); for (const x of [-1.85, 1.85]) g.add(at(flat(kit, 0.3, 4, C.curb, 0.5, 0.08), x, 0.5, 0)); return g; },
  () => [box(4, 0.5, 4)], { tags: ['road', 'street', 'floor', 'ground', 'asphalt'] });
export const streetCurve = sc('stomp_street_curve', 'Street Curve', 'Quarter-turn street corner: the lanes curve around a pastel kerb', [4, 0.5, 4],
  (part, kit) => { const g = kit.group(); g.add(kit.box(4, 0.5, 4, C.curb));
    const ring = kit.mesh(G('curveRoad', () => { const r = new THREE.RingGeometry(0.6, 3.6, 24, 1, 0, Math.PI / 2); r.rotateX(-Math.PI / 2); r.translate(-2, 0, 2); return r; }), C.asphalt); ring.position.y = 0.51; ring.receiveShadow = true; g.add(ring);
    for (let i = 0; i < 4; i++) { const a = (i + 0.5) / 4 * Math.PI / 2; const d = kit.box(0.14, 0.02, 0.5, C.hazard); d.position.set(-2 + Math.cos(a) * 2.1, 0.53, 2 - Math.sin(a) * 2.1); d.rotation.y = -a; d.castShadow = false; g.add(d); }
    const tree = toyTree(kit, 0.6); tree.position.set(-1.6, 0.5, 1.6); g.add(tree); return g; },
  () => [box(4, 0.5, 4)], { tags: ['road', 'curve', 'corner', 'turn'] });
export const crosswalk = sc('stomp_crosswalk', 'Crosswalk', 'Zebra-striped crossing tile', [4, 0.5, 4],
  (part, kit) => { const g = kit.group(); g.add(kit.box(4, 0.5, 4, C.asphalt)); for (let i = 0; i < 6; i++) g.add(at(flat(kit, 3.2, 0.35, C.white, 0.5), 0, 0.5, -1.6 + i * 0.64)); return g; },
  () => [box(4, 0.5, 4)], { tags: ['road', 'crossing', 'zebra'] });
export const sidewalk = sc('stomp_sidewalk', 'Sidewalk', 'Pastel paving with a raised kerb', [2, 0.7, 4],
  (part, kit) => { const g = kit.group(); g.add(kit.box(2, 0.7, 4, C.concrete)); for (let i = 0; i < 4; i++) g.add(at(flat(kit, 1.9, 0.04, i % 2 ? C.pink : C.lilac, 0.7), 0, 0.7, -1.5 + i)); return g; },
  () => [box(2, 0.7, 4)], { tags: ['pavement', 'kerb', 'walkway'] });
export const onRamp = sc('stomp_on_ramp', 'Highway On-Ramp', 'Sloped highway ramp with hazard rails (rises toward +Z)', [4, 2, 6],
  (part, kit) => { const g = kit.group(); g.add(kit.wedge(4, 2, 6, C.asphalt)); const ang = Math.atan2(2, 6);
    for (const x of [-1.9, 1.9]) { const rail = hazardStripes(kit, 6.3, 0.2, 0.12, 12); rail.rotation.y = Math.PI / 2; rail.rotation.z = 0; const piv = kit.group(rail); piv.position.set(x, 1.15, 0); piv.rotation.x = -ang; g.add(piv); }
    for (let i = 0; i < 3; i++) { const z = -2 + i * 2; const s = kit.box(0.15, 0.03, 0.7, C.hazard); s.position.set(0, ((z + 3) / 6) * 2 + 0.02, z); s.rotation.x = -ang; s.castShadow = false; g.add(s); } return g; },
  () => [ramp(4, 2, 6)], { tags: ['ramp', 'slope', 'highway', 'incline'] });
export const overpass = sc('stomp_overpass', 'Overpass', 'Elevated highway deck on pillars (walk under, drive over)', [6, 3.5, 4],
  (part, kit) => { const g = kit.group(); const deck = kit.box(6, 0.5, 4, C.asphalt); deck.position.y = 3; g.add(deck); const lip = kit.box(6.1, 0.18, 4.1, C.concrete); lip.position.y = 2.95; g.add(lip);
    for (const x of [-2.4, 2.4]) { const p = kit.cyl(0.35, 0.45, 3, C.concrete, 12); p.position.x = x; g.add(p); const st = hazardStripes(kit, 0.9, 0.25, 0.1); st.position.set(x, 0.4, 0.42); g.add(st); }
    for (const z of [-1.9, 1.9]) { const r = kit.box(6, 0.35, 0.15, C.hazard); r.position.set(0, 3.5, z); g.add(r); } return g; },
  () => [box(6, 0.5, 4, [0, 3, 0]), box(6, 0.35, 0.15, [0, 3.5, -1.9]), box(6, 0.35, 0.15, [0, 3.5, 1.9]), cyl(0.45, 3, [-2.4, 0, 0]), cyl(0.45, 3, [2.4, 0, 0])], { tags: ['bridge', 'highway', 'elevated', 'deck'] });
export const bridgeSpan = sc('stomp_bridge_span', 'Showdown Bridge Span', 'Pastel suspension-bridge section with towers and cables: the classic monster showdown spot', [6, 7, 10],
  (part, kit) => { const g = kit.group(); const deck = kit.box(6, 0.6, 10, C.asphalt); deck.position.y = 2.4; g.add(deck); for (let i = 0; i < 4; i++) g.add(at(flat(kit, 0.15, 1, C.hazard, 0), 0, 3.0, -3.75 + i * 2.5));
    for (const x of [-2.8, 2.8]) { const t = kit.roundedBox(0.6, 7, 0.8, 0.1, C.pink); t.position.set(x, 0, 0); g.add(t); const cap = kit.box(0.7, 0.3, 0.9, C.hazard); cap.position.set(x, 7, 0); g.add(cap);
      for (const sz of [-1, 1]) { const L = Math.hypot(3.8, 4.8); const c = kit.cyl(0.05, 0.05, L, C.lilac, 6); c.position.set(x, 3.0, sz * 4.8); c.rotation.x = Math.atan2(-sz * 4.8, 3.8); g.add(c); } }
    const cross = kit.box(6.2, 0.4, 0.6, C.pink); cross.position.y = 6.3; g.add(cross); for (const x of [-2.95, 2.95]) { const rail = kit.box(0.12, 0.5, 10, C.cream); rail.position.set(x, 3.0, 0); g.add(rail); } return g; },
  () => [box(6, 0.6, 10, [0, 2.4, 0]), box(0.6, 7, 0.8, [-2.8, 0, 0]), box(0.6, 7, 0.8, [2.8, 0, 0]), box(0.12, 0.5, 10, [-2.95, 3, 0]), box(0.12, 0.5, 10, [2.95, 3, 0]), box(6.2, 0.4, 0.6, [0, 6.3, 0])], { tier: 1, tags: ['bridge', 'suspension', 'showdown', 'landmark'] });
export const archBridge = sc('stomp_arch_bridge', 'Canal Arch Bridge', 'Curved pastel footbridge arching over a canal', [3, 2.5, 8],
  (part, kit) => { const g = kit.group(); g.add(kit.arch(3, 2.5, 8, 0.4, C.lilac)); for (const sx of [-1, 1]) { const r = kit.arch(0.12, 2.75, 8, 0.12, C.hazard); r.position.x = sx * 1.44; g.add(r); } return g; },
  () => [arcBridge(3, 2.5, 8, 0.4)], { tags: ['bridge', 'arch', 'curve', 'canal'] });

// ---------------------------------------------------------------- park & nature
export const parkLawn = sc('stomp_park_lawn', 'Park Lawn', 'Bright toy-park lawn with flower dots', [4, 0.5, 4],
  (part, kit) => { const g = kit.group(); g.add(kit.box(4, 0.5, 4, C.grass)); const cols = [C.pink, C.lemon, C.lilac, C.white]; for (let i = 0; i < 10; i++) { const f = kit.sphere(0.08, cols[i % 4]); f.position.set(Math.sin(i * 2.3) * 1.7, 0.5, Math.cos(i * 1.7) * 1.7); g.add(f); } return g; },
  () => [box(4, 0.5, 4)], { tags: ['grass', 'park', 'floor', 'ground'] });
export const grassHill = sc('stomp_grass_hill', 'Park Hill', 'Smooth rounded grassy hill (curved slope)', [6, 2, 6],
  (part, kit) => { const g = kit.group(); g.add(kit.mesh(heightGeo('hill', 6, 2, 6, (u, v) => { const r = Math.min(1, Math.hypot(u, v)); return 0.5 + 0.5 * Math.cos(Math.PI * r); }, 64), C.grass)); const t = toyTree(kit, 0.7); t.position.y = 1.95; g.add(t); return g; },
  () => [hill(6, 2, 6), cyl(.12, .7, [0,1.95,0])], { tags: ['hill', 'mound', 'curve', 'slope'] });
export const skateBowl = sc('stomp_skate_curve', 'Skate Curve', 'Pastel quarter-pipe for big monster slides (curved slope)', [4, 3, 4],
  (part, kit) => { const g = kit.group(); g.add(kit.quarterPipe(4, 3, 4, C.sky)); const lip = hazardStripes(kit, 4.05, 0.1, 0.15); lip.position.set(0, 2.95, 1.95); g.add(lip); return g; },
  () => [quarterPipe(4, 3, 4, [0,0,0], {quarterPipe:true}), box(4.05,.12,.15,[0,2.94,1.95])], { tags: ['quarterpipe', 'curve', 'ramp', 'skate'] });
export const toyTreeDef = sc('stomp_toy_tree', 'Lollipop Tree', 'Round toy tree on a stick', [1.2, 2, 1.2],
  (part, kit) => toyTree(kit, 1.2, str(part, 'tint', 'green') === 'pink' ? C.pink : C.green), () => [cyl(0.2, 1.0)], { scaleMode: 'uniform', tags: ['tree', 'park', 'plant'], props: { tint: { type: 'select', label: 'Leaves', options: ['green', 'pink'], default: 'green' } } });
export const rubbleSlope = sc('stomp_rubble_slope', 'Rubble Slope', 'A heap of toy bricks after a rampage: a climbable slope', [4, 2, 4],
  (part, kit) => { const g = kit.group(); g.add(kit.wedge(4, 2, 4, C.concrete)); const cols = [C.pink, C.sky, C.mint, C.lemon, C.peach]; for (let i = 0; i < 12; i++) { const z = -1.6 + (i % 4) * 1.0, x = -1.5 + Math.floor(i / 4) * 1.4; const b = kit.box(0.5, 0.3, 0.4, cols[i % 5]); b.position.set(x, ((z + 2) / 4) * 2, z); b.rotation.set(0.3 * Math.sin(i), i, 0.2); g.add(b); } return g; },
  () => [ramp(4, 2, 4)], { tags: ['ramp', 'slope', 'rubble', 'debris'] });

// ---------------------------------------------------------------- street furniture
export const lampPost = sc('stomp_lamp_post', 'Street Lamp', 'Curvy street lamp with a glowing bulb', [0.8, 3.2, 0.8],
  (part, kit) => { const g = kit.group(); g.add(kit.cyl(0.18, 0.22, 0.2, C.steelDark, 10)); const p = kit.cyl(0.07, 0.09, 3, C.steelDark, 8); g.add(p); const arm = kit.box(0.6, 0.06, 0.06, C.steelDark); arm.position.set(0.28, 2.95, 0); g.add(arm); const hood = kit.cone(0.2, 0.2, C.hazard, 10); hood.rotation.z = Math.PI; hood.position.set(0.55, 3.05, 0); g.add(hood); const b = ball(kit, 0.12, C.lemon, { emissive: C.lemon, emissiveIntensity: 1 }); b.position.set(0.55, 2.82, 0); b.castShadow = false; g.add(b); return g; },
  () => [cyl(0.15, 3)], { scaleMode: 'uniform', tags: ['lamp', 'light', 'street', 'pole'] });
export const trafficLight = sc('stomp_traffic_light', 'Traffic Light', 'Toy traffic light that cycles red, yellow, green', [0.8, 3, 0.8],
  (part, kit) => { const g = kit.group(); g.add(kit.cyl(0.07, 0.09, 2.2, C.ink, 8)); const box_ = kit.roundedBox(0.45, 0.95, 0.35, 0.08, C.hazard); box_.position.y = 2.1; g.add(box_); [C.red, C.lemon, C.green].forEach((c, i) => { const l = ball(kit, 0.11, c, { emissive: c, emissiveIntensity: 0.9 }); l.position.set(0, 2.85 - i * 0.3, 0.16); l.castShadow = false; g.add(l); }); return g; },
  () => [cyl(0.15, 3)], { scaleMode: 'uniform', tags: ['traffic', 'light', 'signal', 'street'] });
export const billboardSign = sc('stomp_billboard', 'Roadside Billboard', 'Big billboard on stilts with a cheerful advert ("text")', [4, 4, 0.6],
  (part, kit) => { const g = kit.group(); for (const x of [-1.4, 1.4]) { const l = kit.box(0.2, 2.2, 0.2, C.steelDark); l.position.x = x; g.add(l); } const b = kit.roundedBox(4, 1.8, 0.2, 0.05, C.cream); b.position.y = 2.2; g.add(b); const ad = kit.box(3.6, 1.4, 0.05, C.pink); ad.position.set(0, 2.4, 0.11); g.add(ad);
    const mon = kit.sphere(0.4, C.green); mon.position.set(-1.1, 2.6, 0.13); mon.scale.z = 0.3; g.add(mon); for (let i = 0; i < 3; i++) { const t = kit.box(1.5, 0.15, 0.04, C.white); t.position.set(0.5, 3.15 - i * 0.3, 0.15); g.add(t); } const st = hazardStripes(kit, 4, 0.15, 0.22); st.position.y = 2.2; g.add(st); return g; },
  () => [box(4, 1.8, 0.2, [0, 2.2, 0]), box(0.2, 2.2, 0.2, [-1.4, 0, 0]), box(0.2, 2.2, 0.2, [1.4, 0, 0])], { tags: ['billboard', 'sign', 'advert'] });
export const hazardBarrier = sc('stomp_hazard_barrier', 'Hazard Barrier', 'Striped hazard-yellow road barrier', [3, 1.1, 0.5],
  (part, kit) => { const g = kit.group(); for (const x of [-1.2, 1.2]) { const l = kit.box(0.12, 0.8, 0.4, C.steelDark); l.position.x = x; g.add(l); } const s = hazardStripes(kit, 3, 0.3, 0.12); s.position.y = 0.75; g.add(s); const s2 = hazardStripes(kit, 3, 0.2, 0.12); s2.position.y = 0.35; g.add(s2); const lamp = ball(kit, 0.08, C.orange, { emissive: C.orange }); lamp.position.set(1.2, 1.05, 0); g.add(lamp); return g; },
  () => [box(3, 1.1, 0.4)], { tags: ['barrier', 'hazard', 'fence', 'roadblock'] });
export const helipad = sc('stomp_helipad', 'Corps Helipad', 'Round Defence Corps landing pad with a big H', [5, 0.4, 5],
  (part, kit) => { const g = kit.group(); g.add(kit.cyl(2.5, 2.5, 0.4, C.asphaltDark, 28)); const ring = kit.cyl(2.3, 2.3, 0.02, C.hazard, 28); ring.position.y = 0.4; g.add(ring); const inner = kit.cyl(2.05, 2.05, 0.03, C.asphaltDark, 28); inner.position.y = 0.41; g.add(inner); for (const x of [-0.6, 0.6]) g.add(at(flat(kit, 0.3, 1.8, C.white, 0.44), x, 0.44, 0)); g.add(at(flat(kit, 1.2, 0.3, C.white, 0.44), 0, 0.44, 0)); return g; },
  () => [cyl(2.5, 0.4)], { tags: ['helipad', 'pad', 'corps', 'landing'] });

// ---------------------------------------------------------------- big stuff
export const skyscraper = sc('stomp_skyscraper', 'Steel Skyscraper', 'Reinforced (unbreakable) skyscraper: a landmark to climb around', [4, 12, 4],
  (part, kit) => { const g = toyTower(kit, 4, 12, 4, C.lilac, 10, 0.2); const sp = kit.cone(0.6, 2.5, C.hazard, 8); sp.position.y = 12.2; g.add(sp); return g; },
  () => [box(4, 12, 4)], { tier: 1, tags: ['tower', 'skyscraper', 'building', 'landmark'] });
export const rooftop = sc('stomp_rooftop', 'City Rooftop', 'Flat rooftop with AC boxes and a water tank', [4, 0.6, 4],
  (part, kit) => { const g = kit.group(); g.add(kit.box(4, 0.6, 4, C.concrete)); const ac = kit.roundedBox(0.9, 0.6, 0.7, 0.06, C.steel); ac.position.set(-1.2, 0.6, -1.2); g.add(ac); const fan = kit.cyl(0.25, 0.25, 0.04, C.steelDark, 12); fan.position.set(-1.2, 1.2, -1.2); g.add(fan); const wt = waterTank(kit, 0.45); wt.position.set(1.1, 0.6, 1.0); g.add(wt); const rim = hazardStripes(kit, 4, 0.12, 0.1); rim.position.set(0, 0.6, 1.95); g.add(rim); return g; },
  () => [box(4, 0.6, 4), box(0.9, 0.6, 0.7, [-1.2, 0.6, -1.2])], { tags: ['roof', 'rooftop', 'platform'] });
export const toyBlocks = sc('stomp_toy_block_stack', 'Giant Toy Blocks', 'A stack of giant lettered toy blocks (solid scenery)', [2, 4, 2],
  (part, kit) => { const g = kit.group(); const cols = [C.pink, C.sky, C.lemon]; for (let i = 0; i < 3; i++) { const b = kit.roundedBox(1.9 - i * 0.3, 1.3, 1.9 - i * 0.3, 0.1, cols[i]); b.position.y = i * 1.33; b.rotation.y = i * 0.3; g.add(b); const l = kit.box(0.6, 0.6, 0.05, C.white); l.position.set(0, i * 1.33 + 0.35, (1.9 - i * 0.3) / 2 + 0.02); const pv = kit.group(l); pv.rotation.y = i * 0.3; g.add(pv); } return g; },
  () => [box(1.9, 1.33, 1.9), box(1.6, 1.33, 1.6, [0, 1.33, 0]), box(1.3, 1.33, 1.3, [0, 2.66, 0])], { tags: ['blocks', 'toy', 'stack', 'tower'] });
export const volcano = sc('stomp_volcano', 'Monster Island Volcano', 'Stepped volcano cone for the monster brawl: climb the ledges, mind the lava crater', [12, 6, 12],
  (part, kit) => { const g = kit.group(); const steps = [[6, 1.5], [4.6, 1.5], [3.3, 1.5], [2.2, 1.5]]; let y = 0; steps.forEach(([r, h], i) => { const c = kit.cyl(r - 0.4, r, h, i % 2 ? C.rock : 0x7a6f85, 18); c.position.y = y; g.add(c); y += h; });
    const lava = kit.cyl(1.4, 1.4, 0.1, C.lava, 16, { emissive: C.lava, emissiveIntensity: 1 }); lava.position.y = 5.95; lava.castShadow = false; g.add(lava); for (let i = 0; i < 6; i++) { const a = i * 1.05; const drip = kit.box(0.35, 1.5, 0.2, C.lava, { emissive: C.lava }); drip.position.set(Math.cos(a) * 2.4, 4.8, Math.sin(a) * 2.4); drip.rotation.y = -a; g.add(drip); } return g; },
  () => [cyl(6, 1.5), cyl(4.6, 1.5, [0, 1.5, 0]), cyl(3.3, 1.5, [0, 3, 0]), cyl(2.2, 1.4, [0, 4.5, 0]), hazardVolume(2.6, 0.6, 2.6, 'lava', [0, 5.9, 0])], { scaleMode: 'uniform', tier: 1, tags: ['volcano', 'island', 'lava', 'mountain'] });
export const islandBeach = sc('stomp_island_beach', 'Sandy Islet', 'Round sandy islet with a toy palm', [6, 1, 6],
  (part, kit) => { const g = kit.group(); g.add(kit.cyl(2.8, 3, 1, C.sand, 22)); const t = kit.cyl(0.1, 0.15, 2.2, C.trunk, 8); t.position.set(0.8, 1, 0.5); t.rotation.z = 0.2; g.add(t); for (let i = 0; i < 5; i++) { const l = kit.blob(0.5, C.green, undefined, 1.6, 0.15, 0.5); l.position.set(0.4 + Math.cos(i * 1.25) * 0.5, 3.1, 0.5 + Math.sin(i * 1.25) * 0.5); l.rotation.y = -i * 1.25; g.add(l); } return g; },
  () => [cyl(3, 1)], { scaleMode: 'xyz', tags: ['island', 'beach', 'sand', 'palm'] });
export const fountainPlaza = sc('stomp_fountain_plaza', 'Fountain Plaza', 'Round city plaza with a tiered fountain', [6, 1.8, 6],
  (part, kit) => { const g = kit.group(); g.add(kit.cyl(3, 3, 0.4, C.concrete, 28)); const rim = kit.cyl(1.6, 1.6, 0.6, C.pink, 20); rim.position.y = 0.4; g.add(rim); const w = kit.cyl(1.45, 1.45, 0.02, C.water, 20, { transparent: true, opacity: 0.8 }); w.position.y = 0.95; w.userData.passable="fountain water"; g.add(w); const col = kit.cyl(0.2, 0.25, 1.2, C.cream, 10); col.position.y = 0.4; g.add(col); const bowl = kit.cyl(0.7, 0.3, 0.2, C.pink, 14); bowl.position.y = 1.55; g.add(bowl); const sp = ball(kit, 0.25, C.water, { transparent: true, opacity: 0.7 }); sp.position.y = 1.75; sp.userData.passable="fountain spray"; g.add(sp); return g; },
  () => [cyl(3, 0.4), cyl(1.6, 1.0), cyl(.22,.6,[0,1,0]), cyl(.7,.2,[0,1.55,0])], { scaleMode: 'uniform', tags: ['plaza', 'fountain', 'park', 'round'] });
export const tunnel = sc('stomp_tunnel', 'Street Tunnel', 'Hazard-striped tunnel mouth over a street', [6, 4, 4],
  (part, kit) => { const g = kit.group(); for (const x of [-2.6, 2.6]) { const w = kit.box(0.8, 4, 4, C.concrete); w.position.x = x; g.add(w); } const roof = kit.box(6, 0.8, 4, C.concrete); roof.position.y = 3.2; g.add(roof); const st = hazardStripes(kit, 4.4, 0.35, 0.1, 10); st.position.set(0, 2.85, 2.02); g.add(st); for (const x of [-1.5, 0, 1.5]) { const l = ball(kit, 0.08, C.lemon, { emissive: C.lemon }); l.position.set(x, 3.05, 1.6); g.add(l); } return g; },
  () => [box(0.8, 4, 4, [-2.6, 0, 0]), box(0.8, 4, 4, [2.6, 0, 0]), box(6, 0.8, 4, [0, 3.2, 0])], { tags: ['tunnel', 'arch', 'street'] });
export const waterTower = sc('stomp_water_tower', 'City Water Tower', 'Red-capped city water tower on stilts', [2, 4, 2],
  (part, kit) => { const g = waterTank(kit, 0.9); g.userData.fitSolids = 'replace'; return g; }, () => [cyl(0.9, 1.2, [0, 1.08, 0]), cyl(0.15, 1.1)], { scaleMode: 'uniform', tags: ['tower', 'water', 'rooftop'] });

export const LAND = [street, streetCurve, crosswalk, sidewalk, onRamp, overpass, bridgeSpan, archBridge, parkLawn, grassHill, skateBowl, toyTreeDef, rubbleSlope, lampPost, trafficLight, billboardSign, hazardBarrier, helipad, skyscraper, rooftop, toyBlocks, volcano, islandBeach, fountainPlaza, tunnel, waterTower];
