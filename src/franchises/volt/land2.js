// volt Wave 4 land: the universal shapes pack in four Voltage City styles (registered soils) + signature city land / decor:
// a stackable facade kit (4 m floors: window wall, balcony wall, ledge course, outer corner, parapet), rooftop pieces (water tank,
// penthouse, vent stack, solar array, glass dome, construction crane, scaffold bay, girder beam), street level (crosswalk street,
// lobby front, noodle stand, holo kiosk, bus shelter) and transit (elevated highway, monorail beam, subway platform).
// Soils (kit.registerSoil, registered the first time any volt piece builds; idempotent):
//   volt_asphalt  night asphalt with lane flecks (default of every volt_shape_*)
//   volt_concrete pale city concrete slabs
//   volt_neon     dark glass tiles with a neon grid
//   volt_steel    riveted steel plate
import * as THREE from 'three';
import { box, oneWay, ramp, cyl, surface } from '../../collision/shapes.js';
import { makeShapeDefs } from '../../terrain/shapes.js';
import { VF, C, glowM, ghostM, neonBar, neonEdges, textTex, texPlane, windowTex, basicMat, adTex } from './models.js';

let soils = false;
export function voltSoils(kit) {
  if (soils || !kit?.registerSoil) return; soils = true;
  kit.registerSoil('volt_asphalt', { label: 'Night asphalt', top: ['asphalt', 0x34343f], side: ['brick', 0x3a3a4c], topTile: 2, sideTile: 2, vTile: 2 });
  kit.registerSoil('volt_concrete', { label: 'City concrete', top: ['tiles', 0xb8bcc8], side: ['stone', 0x8a8e9c], sideTile: 2, vTile: 2 });
  kit.registerSoil('volt_neon', { label: 'Neon glass tiles', top: ['checker', 0x2a2440], side: ['tiles', 0x1e1a30] });
  kit.registerSoil('volt_steel', { label: 'Riveted steel', top: ['stone', 0x5a5f70], side: ['stone', 0x4a4e5c] });
}
const withSoils = (d) => { const b = d.buildMesh; d.buildMesh = (part, kit) => { voltSoils(kit); return b(part, kit); }; return d; };
const STYLES = ['volt_asphalt', 'volt_concrete', 'volt_neon', 'volt_steel', 'metal', 'stone', 'brick'];
export const SHAPES = makeShapeDefs({ prefix: 'volt_shape_', style: 'volt_asphalt', styles: STYLES, franchise: 'volt' }).map((d) => { d.tags = [...d.tags, 'volt', 'neon', 'city']; return withSoils(d); });

// ------------------------------------------------------------------ helpers
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const S = (part) => (Array.isArray(part?.scale) ? part.scale : [1, 1, 1]);
const at = (o, x, y, z, ry = 0) => { o.position.set(x, y, z); if (ry) o.rotation.y = ry; return o; };
const sc = (id, label, description, size, buildMesh, colliders, extra = {}) => withSoils({
  id, category: 'land', label, description, size, scaleMode: extra.scaleMode || 'uniform', tier: extra.tier ?? 0, franchise: 'volt',
  tags: ['scenery', 'neon', 'volt', 'city', 'signature', ...(extra.tags || [])], props: extra.props || {}, buildMesh, colliders,
});
// a 4 m facade wall slab (w x 4 x 0.6) with a window texture on its front, stackable
function facade(kit, w, part, win = true) {
  const F = VF(kit); const g = kit.group(); g.add(kit.landBlock(w, 3.88, 0.6, 'volt_concrete', { scale: S(part) }));
  const t = win ? windowTex() : null; if (t) { const m = texPlane(kit, w - 0.4, 3.2, t); m.material = basicMat(t, { color: 0xb0b4d0 }); m.position.set(0, 2, 0.31); g.add(kit.trim(m,2)); }
  g.add(at(F.trim(w, 0.12, 0.66, 'dark'), 0, 3.88, 0)); return g;
}

// facade kit ---------------------------------------------------------------
const windowWall = sc('volt_facade_window', 'Facade: Window Wall', 'One 4 m storey of city facade with lit windows. Stack them to build towers of any height; pair with corners and parapets', [6, 4, 0.6],
  (part, kit) => facade(kit, 6, part), () => [box(6, 4, 0.6)], { scaleMode: 'xyz', tags: ['facade', 'wall', 'building', 'stackable', 'windows'] });
const balconyWall = sc('volt_facade_balcony', 'Facade: Balcony Wall', 'A facade storey with a walkable balcony and neon railing jutting out 1.4 m: rest stops on a climb', [6, 4, 2],
  (part, kit) => { const g = facade(kit, 6, part); g.add(at(kit.landBlock(3.2, 0.25, 1.4, 'volt_steel', { scale: S(part) }), 0, 0.9, 1)); g.add(neonBar(kit, V(-1.6, 1.9, 1.65), V(1.6, 1.9, 1.65), 'magenta', 0.06));
    for (const x of [-1.5, -0.5, 0.5, 1.5]) g.add(at(kit.box(0.05, 0.75, 0.05, C.light), x, 1.15, 1.65)); g.add(at(kit.box(1.4, 2.2, 0.08, C.dark), 0, 1.15, 0.31)); return g; },
  () => [box(6, 4, 0.6), box(3.2, 0.25, 1.4, [0, 0.9, 1]), box(3.2, 0.9, 0.1, [0, 1.15, 1.65])], { tags: ['facade', 'balcony', 'ledge', 'climb'] });
const ledgeCourse = sc('volt_facade_ledge', 'Facade: Ledge Course', 'A blank facade storey with a narrow 0.5 m ledge along its top: tightrope walks, ledge grabs and wall-kick rests', [6, 4, 1.1],
  (part, kit) => { const g = facade(kit, 6, part, false); g.add(at(kit.landBlock(6, 0.2, 0.5, 'volt_steel', { scale: S(part) }), 0, 3.6, 0.55)); g.add(neonBar(kit, V(-3, 3.62, 0.8), V(3, 3.62, 0.8), 'cyan', 0.04)); return g; },
  () => [box(6, 4, 0.6), box(6, 0.2, 0.5, [0, 3.6, 0.55])], { scaleMode: 'xyz', tags: ['facade', 'ledge', 'narrow', 'climb'] });
const cornerOuter = sc('volt_facade_corner', 'Facade: Outer Corner', 'A 4 m corner pillar of facade with a neon edge strip: joins two facade walls at a right angle', [1.2, 4, 1.2],
  (part, kit) => { const g = kit.group(); g.add(kit.landBlock(1.2, 4, 1.2, 'volt_concrete', { scale: S(part) })); g.add(neonBar(kit, V(0.62, 0, 0.62), V(0.62, 4, 0.62), 'magenta', 0.07)); return g; },
  () => [box(1.2, 4, 1.2)], { tags: ['facade', 'corner', 'pillar'] });
const parapet = sc('volt_parapet_edge', 'Roof Parapet', 'A knee-high roof-edge wall with a neon lip: tops off a facade stack and stops you sliding off roofs', [6, 0.9, 0.5],
  (part, kit) => { const g = kit.group(); g.add(kit.landBlock(6, 0.8, 0.5, 'volt_concrete', { scale: S(part) })); g.add(at(kit.box(6, 0.1, 0.55, glowM(kit, 'acid', 0.6)), 0, 0.8, 0)); return g; },
  () => [box(6, 0.9, 0.5)], { scaleMode: 'xyz', tags: ['roof', 'edge', 'wall', 'low'] });

// rooftops -----------------------------------------------------------------
const waterTank = sc('volt_water_tank', 'Rooftop Water Tank', 'A wooden water tank on steel legs with a ladder: climb up for the best view of the block (its lid is walkable)', [3, 5, 3],
  (part, kit) => { const g = kit.group(); for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) g.add(at(kit.box(0.18, 2.4, 0.18, C.mid), x, 0, z)); g.add(at(kit.box(2.4, 0.15, 2.4, C.mid), 0, 2.3, 0));
    g.add(at(kit.cyl(1.35, 1.35, 2.2, 0x7a5236, 18), 0, 2.45, 0)); for (const y of [2.8, 3.6, 4.3]) g.add(at(kit.cyl(1.38, 1.38, 0.08, C.dark, 18), 0, y, 0)); g.add(at(kit.cone(1.5, 0.6, 0x5a3a26, 18), 0, 4.65, 0));
    for (let y = 0.3; y < 4.6; y += 0.4) g.add(at(kit.box(0.5, 0.05, 0.05, C.light), 0, y, 1.42)); g.add(at(kit.box(0.04, 4.6, 0.04, C.light), -0.25, 0, 1.42)); g.add(at(kit.box(0.04, 4.6, 0.04, C.light), 0.25, 0, 1.42)); return g; },
  () => [box(2.4, 2.45, 2.4), cyl(1.35, 2.6, [0, 2.45, 0])], { tags: ['roof', 'tank', 'water', 'climb'] });
const penthouse = sc('volt_penthouse', 'Rooftop Penthouse', 'A little glass-fronted rooftop hut with a neon sign and a door you can walk into: a hideout, shop or save room', [6, 3.4, 5],
  (part, kit) => { const F = VF(kit); const g = kit.group(); g.add(kit.landBlock(6, 0.2, 5, 'volt_neon', {}));
    for (const [x, z, w, d] of [[-2.9, 0, 0.2, 5], [2.9, 0, 0.2, 5], [0, -2.4, 6, 0.2]]) g.add(at(F.panel(w, 3, d, 'asphalt', 0.04), x, 0.2, z)); for (const x of [-2, 2]) g.add(at(F.panel(1.6, 3, 0.2, 'asphalt', 0.04), x, 0.2, 2.4));
    g.add(at(kit.box(1.2, 2.2, 0.06, ghostM(kit, 'cyan', 0.25)), 0, 0.2, 2.45)); g.add(at(kit.box(6.4, 0.25, 5.4, C.dark), 0, 3.2, 0));
    const t = textTex('LOFT', 'magenta'); if (t) g.add(at(texPlane(kit, 2.4, 0.6, t), 0, 3.0, 2.56)); return g; },
  () => [box(6, 0.2, 5), box(0.2, 3.2, 5, [-2.9, 0, 0]), box(0.2, 3.2, 5, [2.9, 0, 0]), box(6, 3.2, 0.2, [0, 0, -2.4]), box(1.6, 3.2, 0.2, [-2, 0, 2.4]), box(1.6, 3.2, 0.2, [2, 0, 2.4]), box(6.4, 0.25, 5.4, [0, 3.2, 0])], { tags: ['roof', 'hut', 'interior', 'room', 'shop'] });
const ventStack = sc('volt_vent_stack', 'Vent Stack Cluster', 'A cluster of humming rooftop vents and exhaust pipes of different heights: stepping stones up to the next roof', [3, 3, 3],
  (part, kit) => { const g = kit.group(); for (const [x, z, h, r] of [[-0.8, -0.6, 1.2, 0.5], [0.7, -0.5, 2.0, 0.45], [0, 0.8, 2.8, 0.4], [-0.9, 0.9, 0.7, 0.4]]) { g.add(at(kit.cyl(r, r, h, C.mid, 14), x, 0, z)); g.add(at(kit.cyl(r + 0.05, r + 0.05, 0.08, glowM(kit, 'acid', 0.5), 14), x, h - 0.08, z)); } return g; },
  () => [cyl(0.5, 1.2, [-0.8, 0, -0.6]), cyl(0.45, 2.0, [0.7, 0, -0.5]), cyl(0.4, 2.8, [0, 0, 0.8]), cyl(0.4, 0.7, [-0.9, 0, 0.9])], { tags: ['roof', 'vent', 'pipes', 'steps'] });
const solarArray = sc('volt_solar_array', 'Solar Array', 'A tilted rack of glittering solar panels: a slanted rooftop slope you can run up', [4, 1.6, 3],
  (part, kit) => { const g = kit.group(); for (const x of [-1.8, 1.8]) for (const z of [-1.2, 1.2]) g.add(at(kit.box(0.1, z < 0 ? 0.3 : 1.4, 0.1, C.mid), x, 0, z)); const p = kit.box(4, 0.1, 3, 0x1a2a6a, { emissive: 0x2244aa, emissiveIntensity: 0.25 }); p.rotation.x = -0.38; p.position.y = 0.8; g.add(p);
    for (let i = 1; i < 4; i++) { const l = kit.box(0.03, 0.012, 2.97, C.light); l.position.set(-2 + i, 0.104, 0); p.add(kit.trim(l,2)); } return g; },
  () => [ramp(4, 1.5, 3)], { tags: ['roof', 'solar', 'ramp', 'slope'] });
const glassDome = sc('volt_glass_dome', 'Glass Dome', 'A glowing glass skylight dome on a rooftop: a round bump you can slide over (and peek into)', [4, 1.8, 4],
  (part, kit) => { const g = kit.group(); g.add(kit.cyl(2.1, 2.1, 0.3, C.dark, 24)); const d = new THREE.Mesh(new THREE.SphereGeometry(1.9, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), ghostM(kit, 'cyan', 0.4)); d.position.y = 0.3; d.castShadow = false; g.add(d);
    for (let i = 0; i < 6; i++) { const r = kit.box(0.05, 1.9, 0.05, C.light); r.position.set(Math.sin((i / 6) * Math.PI * 2) * 0.95, 0.3, Math.cos((i / 6) * Math.PI * 2) * 0.95); r.rotation.set(Math.cos((i / 6) * Math.PI * 2) * 0.55, 0, -Math.sin((i / 6) * Math.PI * 2) * 0.55); g.add(r); } return g; },
  () => [cyl(2.1, 0.3), surface(3.8, 1.9, 3.8, (u, v) => Math.sqrt(Math.max(0, 1 - u*u - v*v)), [0, 0.3, 0], {}, () => 0)], { tags: ['roof', 'dome', 'glass', 'skylight'] });
const crane = sc('volt_crane_arm', 'Construction Crane', 'A tall yellow-black tower crane with a long walkable jib and a hanging hook block: run out along the jib to reach far rooftops', [16, 18, 2],
  (part, kit) => { const g = kit.group(); const Y = 0xe8c21a; g.add(at(kit.box(1.6, 0.6, 1.6, C.mid), 0, 0, 0));
    for (const [x, z] of [[-0.6, -0.6], [0.6, -0.6], [-0.6, 0.6], [0.6, 0.6]]) g.add(at(kit.box(0.14, 16, 0.14, Y), x, 0.6, z)); for (let y = 1.5; y < 16; y += 1.6) { g.add(at(kit.box(1.3, 0.08, 0.08, Y), 0, y, -0.6)); g.add(at(kit.box(1.3, 0.08, 0.08, Y), 0, y, 0.6)); }
    g.add(at(kit.box(16, 0.5, 1.2, Y), 4, 16.6, 0)); for (let x = -3; x < 12; x += 1.5) g.add(at(kit.box(0.6, 0.06, 1.22, C.dark), x, 17.1, 0)); g.add(at(kit.box(2.4, 1.6, 1.4, C.dark), -3, 17.1, 0)); g.add(at(kit.box(1.4, 1.2, 1.4, ghostM(kit, 'cyan', 0.3)), 0.4, 15.4, 0));
    g.add(at(kit.box(0.04, 6, 0.04, C.light), 10, 10.6, 0)); g.add(at(kit.box(0.6, 0.5, 0.4, C.red), 10, 10.1, 0)); g.add(at(kit.sphere(0.12, glowM(kit, 'red', 1.5)), 12, 17.1, 0)); return g; },
  () => [box(1.6, 17.1, 1.6), box(16, 0.5, 1.2, [4, 16.6, 0]), box(2.4, 1.6, 1.4, [-3, 17.1, 0])], { tier: 1, tags: ['roof', 'crane', 'construction', 'tall', 'walkway'] });
const scaffold = sc('volt_scaffold_bay', 'Scaffold Bay', 'A three-storey construction scaffold of poles, planks and ladders: jump-through plank decks every 2.5 m (stretch it for bigger bays)', [4, 7.5, 2],
  (part, kit) => { const g = kit.group(); for (const [x, z] of [[-1.9, -0.9], [1.9, -0.9], [-1.9, 0.9], [1.9, 0.9]]) g.add(at(kit.cyl(0.06, 0.06, 8.46, C.light, 8), x, 0, z));
    for (const y of [2.5, 5, 7.5]) { g.add(at(kit.box(4, 0.1, 1.9, 0xa8743e), 0, y - 0.1, 0)); g.add(at(kit.box(4, 0.06, 0.06, glowM(kit, 'acid', 0.4)), 0, y + 0.9, 0.9)); }
    for (let i = 0; i < 3; i++) { const b = kit.box(0.05, 2.9, 0.05, C.light); b.position.set(0, i * 2.5 + 0.1, -0.9); b.rotation.z = 0.9; g.add(b); } return g; },
  () => [oneWay(4, 0.12, 1.9, [0, 2.4, 0]), oneWay(4, 0.12, 1.9, [0, 4.9, 0]), oneWay(4, 0.12, 1.9, [0, 7.4, 0])], { scaleMode: 'xyz', tags: ['scaffold', 'construction', 'climb', 'platforms', 'one-way'] });
const girder = sc('volt_girder_beam', 'Girder Beam', 'A long I-beam construction girder: a narrow balance beam between buildings', [0.6, 0.6, 10],
  (part, kit) => { const g = kit.group(); const R = 0xc8402a; g.add(at(kit.box(0.6, 0.08, 10, R), 0, 0, 0)); g.add(at(kit.box(0.08, 0.44, 10, R), 0, 0.08, 0)); g.add(at(kit.box(0.6, 0.08, 10, R), 0, 0.52, 0));
    for (let z = -4.5; z <= 4.5; z += 1) g.add(at(kit.box(0.04, 0.4, 0.04, C.dark), 0.15, 0.1, z)); return g; },
  () => [box(0.6, 0.6, 10)], { scaleMode: 'xyz', tags: ['beam', 'girder', 'construction', 'narrow', 'balance'] });

// street level ---------------------------------------------------------------
const crosswalk = sc('volt_crosswalk_street', 'Crosswalk Street', 'A two-lane night street with kerbs, a zebra crossing and glowing lane studs: the floor of the city', [12, 0.3, 12],
  (part, kit) => { const g = kit.group(); g.add(kit.landBlock(8.8, 0.3, 12, 'volt_asphalt', { scale: S(part) })); for (const sx of [-1, 1]) g.add(at(kit.landBlock(1.6, 0.45, 12, 'volt_concrete', { scale: S(part) }), sx * 5.2, 0, 0));
    for (let i = 0; i < 6; i++) g.add(at(kit.box(1.0, 0.02, 2.2, C.light), -3.1 + i * 1.25, 0.3, 3.5)); for (let z = -5; z <= 1; z += 2) g.add(at(kit.box(0.15, 0.03, 1, glowM(kit, 'acid', 0.6)), 0, 0.3, z)); return g; },
  () => [box(8.8, 0.3, 12), box(1.6, 0.45, 12, [-5.2, 0, 0]), box(1.6, 0.45, 12, [5.2, 0, 0])], { scaleMode: 'xyz', tags: ['street', 'road', 'crossing', 'floor'] });
const lobby = sc('volt_lobby_front', 'Lobby Front', 'A tower ground floor with sliding glass doors under a neon awning: the door is a walk-in opening into your interior', [8, 5, 3],
  (part, kit) => { const F = VF(kit); const g = kit.group(); for (const x of [-3, 3]) g.add(at(kit.landBlock(2, 3.4, 0.6, 'volt_concrete', {}), x, 0, 0)); g.add(at(kit.landBlock(8, 1.6, 0.6, 'volt_concrete', {}), 0, 3.4, 0));
    for (const x of [-1, 1]) g.add(at(kit.box(1.9, 3.3, 0.06, ghostM(kit, 'cyan', 0.18)), x * 1.6, 0, 0.32)); g.add(at(kit.box(8.6, 0.15, 2.6, C.dark), 0, 3.3, 1.5)); g.add(neonBar(kit, V(-4.3, 3.3, 2.8), V(4.3, 3.3, 2.8), 'magenta', 0.07));
    const t = textTex('VOLT TOWER', 'cyan'); if (t) g.add(at(texPlane(kit, 4, 0.8, t), 0, 4.2, 0.32)); g.add(at(F.panel(2.4, 0.15, 1.2, 'asphalt', 0.04), 0, 0, 1)); return g; },
  () => [box(2, 3.4, 0.6, [-3, 0, 0]), box(2, 3.4, 0.6, [3, 0, 0]), box(8, 1.6, 0.6, [0, 3.4, 0]), box(8.6, 0.15, 2.6, [0, 3.3, 1.5])], { tags: ['building', 'door', 'entrance', 'interior', 'awning'] });
const noodle = sc('volt_noodle_stand', 'Noodle Stand', 'A steaming street-food counter with stools, a paper-lantern string and a glowing menu board', [3.4, 2.8, 2],
  (part, kit) => { const F = VF(kit); const g = kit.group(); g.add(F.panel(3.2, 1.1, 1.0, 'asphalt', 0.06)); g.add(at(kit.box(3.4, 0.08, 1.2, 0x7a5236), 0, 1.1, 0.1));
    g.add(at(kit.box(3.6, 0.1, 2.0, C.red), 0, 2.6, 0.2)); for (const x of [-1.6, 1.6]) g.add(at(kit.box(0.08, 1.5, 0.08, C.dark), x, 1.1, -0.4));
    for (let i = 0; i < 4; i++) { g.add(at(kit.sphere(0.16, glowM(kit, i % 2 ? 'orange' : 'red', 0.9)), -1.2 + i * 0.8, 2.2, 1.1)); g.add(at(kit.cyl(0.18, 0.18, 0.55, C.mid, 10), -1.2 + i * 0.8, 0, 1.1)); }
    g.add(at(kit.cyl(0.25, 0.22, 0.3, C.light, 12), -0.8, 1.18, 0)); const t = textTex('NOODLE', 'orange'); if (t) g.add(at(texPlane(kit, 1.8, 0.45, t), 0, 1.75, -0.38)); return g; },
  () => [box(3.2, 1.2, 1.0)], { tags: ['street', 'food', 'shop', 'stall', 'market'] });
const kiosk = sc('volt_holo_kiosk', 'Holo Kiosk', 'A pillar kiosk projecting a slowly turning hologram ad: a city landmark that lights up any street corner', [1.6, 3.4, 1.6],
  (part, kit) => { const g = kit.group(); g.add(kit.cyl(0.6, 0.7, 2.2, C.dark, 14)); g.add(at(kit.cyl(0.75, 0.75, 0.12, glowM(kit, 'cyan', 0.8), 14), 0, 2.2, 0));
    const t = adTex(1); const h = t ? texPlane(kit, 1.4, 0.8, t) : kit.box(1.4, 0.8, 0.05, C.cyan); h.material = t ? basicMat(t, { transparent: true }) : h.material; h.position.set(0, 2.9, 0); g.add(h); return g; },
  () => [cyl(0.7, 2.3)], { tags: ['street', 'hologram', 'ad', 'landmark'] });
const busShelter = sc('volt_bus_shelter', 'Bus Shelter', 'A glass bus shelter with a bench and a lit timetable; its flat roof is a handy step up', [4, 2.8, 1.6],
  (part, kit) => { const g = kit.group(); g.add(at(kit.box(4, 0.12, 1.6, C.dark), 0, 2.6, 0)); for (const x of [-1.9, 1.9]) g.add(at(kit.box(0.08, 2.6, 0.08, C.light), x, 0, 0.7));
    g.add(at(kit.box(3.9, 2.2, 0.05, ghostM(kit, 'cyan', 0.15)), 0, 0.3, -0.75)); g.add(at(kit.box(2.6, 0.1, 0.5, C.mid), 0, 0.5, -0.4)); const t = adTex(0); if (t) g.add(at(texPlane(kit, 1.1, 1.6, t), 1.4, 1.2, -0.71)); return g; },
  () => [box(4, 0.12, 1.6, [0, 2.6, 0]), box(3.9, 2.5, 0.1, [0, 0, -0.75])], { tags: ['street', 'bus', 'shelter', 'bench'] });

// transit ---------------------------------------------------------------------
const highway = sc('volt_elevated_highway', 'Elevated Highway', 'A straight section of elevated highway deck on a pylon, with crash barriers and lane lights: a racing line above the streets', [10, 7, 12],
  (part, kit) => { const g = kit.group(); g.add(at(kit.cyl(1, 1.3, 6, C.mid, 14), 0, 0, 0)); g.add(at(kit.box(6, 0.6, 3, C.mid), 0, 5.6, 0)); g.add(at(kit.landBlock(10, 0.8, 12, 'volt_asphalt', { scale: S(part) }), 0, 6.2, 0));
    for (const sx of [-1, 1]) { g.add(at(kit.box(0.4, 0.7, 12, C.light), sx * 4.8, 7, 0)); g.add(neonBar(kit, V(sx * 4.8, 7.75, -6), V(sx * 4.8, 7.75, 6), sx < 0 ? 'magenta' : 'cyan', 0.06)); }
    for (let z = -5; z <= 5; z += 2.5) g.add(at(kit.box(0.2, 0.02, 1.2, C.light), 0, 7.0, z)); return g; },
  () => [cyl(1.3, 5.6), box(6, 0.6, 3, [0, 5.6, 0]), box(10, 0.8, 12, [0, 6.2, 0]), box(0.4, 0.7, 12, [-4.8, 7, 0]), box(0.4, 0.7, 12, [4.8, 7, 0])], { scaleMode: 'xyz', tier: 1, tags: ['highway', 'road', 'bridge', 'elevated', 'transit'] });
const monorail = sc('volt_monorail_beam', 'Monorail Beam', 'A slim monorail beam on a T-pylon, 9 m up: a narrow skyway to sprint along (and a grind line for the Skater Rig)', [1.2, 9.6, 16],
  (part, kit) => { const g = kit.group(); g.add(kit.cyl(0.5, 0.7, 8.4, C.light, 12)); g.add(at(kit.box(3, 0.5, 1, C.light), 0, 8.4, 0)); g.add(at(kit.box(1.0, 0.8, 16, C.mid), 0, 8.8, 0)); g.add(neonBar(kit, V(0, 9.62, -8), V(0, 9.62, 8), 'cyan', 0.05)); return g; },
  () => [cyl(0.7, 8.4), box(3, 0.5, 1, [0, 8.4, 0]), box(1.0, 0.8, 16, [0, 8.8, 0])], { scaleMode: 'xyz', tier: 1, tags: ['monorail', 'beam', 'transit', 'narrow', 'skyway'] });
const subwayPlatform = sc('volt_subway_platform', 'Subway Platform', 'A tiled underground platform edge with a yellow safety strip, pillars, a bench and a lit line map', [12, 4.4, 4],
  (part, kit) => { const g = kit.group(); g.add(kit.landBlock(12, 1.2, 4, 'volt_concrete', { scale: S(part) })); g.add(at(kit.box(12, 0.02, 0.4, 0xffd21a), 0, 1.2, 1.75));
    for (const x of [-4, 0, 4]) { g.add(at(kit.box(0.6, 3.2, 0.6, C.light), x, 1.2, -1)); g.add(at(kit.box(0.62, 0.1, 0.62, glowM(kit, 'magenta', 0.6)), x, 3.6, -1)); }
    g.add(at(kit.box(2, 0.1, 0.5, C.mid), -2, 1.6, -1.5)); const t = textTex('LINE 9', 'acid'); if (t) g.add(at(texPlane(kit, 2, 0.5, t), 2, 3, -0.69)); return g; },
  () => [box(12, 1.2, 4), box(0.6, 3.2, 0.6, [-4, 1.2, -1]), box(0.6, 3.2, 0.6, [0, 1.2, -1]), box(0.6, 3.2, 0.6, [4, 1.2, -1])], { scaleMode: 'xyz', tags: ['subway', 'platform', 'station', 'underground', 'transit'] });

export const LAND2 = [windowWall, balconyWall, ledgeCourse, cornerOuter, parapet, waterTank, penthouse, ventStack, solarArray, glassDome, crane, scaffold, girder, crosswalk, lobby, noodle, kiosk, busShelter, highway, monorail, subwayPlatform];

// Fit the individual rigid pieces so gaps and curved outlines remain traversable.
solarArray.fitSolids = 'replace';
