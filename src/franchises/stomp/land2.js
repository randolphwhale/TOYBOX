// stomp Wave 4 land: the universal shapes pack in four Big Stomp Boulevard styles (registered soils) + signature land / decor.
// Soils (kit.registerSoil, registered lazily the first time any stomp shape builds; idempotent):
//   stomp_asphalt   dark street asphalt top, pastel kerb-stone sides            (default of every stomp_shape_*)
//   stomp_plaster   pastel plaster walls with a paved top                       (toy-town buildings, rooftops)
//   stomp_concrete  grey poured concrete with a grid top                        (overpasses, docks, construction)
//   stomp_parkgrass bright toy-park lawn over brick                             (parks, planters)
// Signature pieces (the "seen from tiny" set: everyday street objects at giant scale, plus street decor):
//   Kerb Cliff, Storm-Drain Grate, Giant Toy Car, Lost Marble, Pencil Bridge, Matchbox Stair, Bottle-Cap Stepping Stones, Dropped Coin,
//   Bus Stop, Mailbox, News Kiosk, Park Bench, Neon Sign, Parked Car, Construction Scaffold.
import * as THREE from 'three';
import { box, cyl, oneWay, ellipsoid } from '../../collision/shapes.js';
import { makeShapeDefs } from '../../terrain/shapes.js';
import { C, ball, cylC, coneC, torusC, at, windows } from './models.js';

let soils = false;
export function stompSoils(kit) {
  if (soils || !kit?.registerSoil) return; soils = true;
  kit.registerSoil('stomp_asphalt', { label: 'Boulevard asphalt', top: ['asphalt', 0x5a5d6e], side: ['stone', 0xeceaf2], topTile: 2 });
  kit.registerSoil('stomp_plaster', { label: 'Pastel plaster', top: ['tiles', 0xd9d6e3], side: ['brick', 0xffd3b0], sideTile: 2, vTile: 2 });
  kit.registerSoil('stomp_concrete', { label: 'Poured concrete', top: ['grid', 0xc9c6d3], side: ['stone', 0xb5b2c0], sideTile: 2, vTile: 2 });
  kit.registerSoil('stomp_parkgrass', { label: 'Toy-park lawn', top: ['checker', 0x8fdc6a], side: ['brick', 0xd99a7a], sideTile: 2, vTile: 2 });
}
const withSoils = (d) => { const b = d.buildMesh; d.buildMesh = (part, kit) => { stompSoils(kit); return b(part, kit); }; return d; };
const STYLES = ['stomp_asphalt', 'stomp_plaster', 'stomp_concrete', 'stomp_parkgrass', 'asphalt', 'brick', 'metal', 'tiles', 'grass'];
export const SHAPES = makeShapeDefs({ prefix: 'stomp_shape_', style: 'stomp_asphalt', styles: STYLES, franchise: 'stomp' }).map((d) => { d.tags = [...d.tags, 'stomp', 'city']; return withSoils(d); });

// ------------------------------------------------------------------ signature land / decor
const sc = (id, label, description, size, buildMesh, colliders, extra = {}) => withSoils({
  id, category: 'land', label, description, size, scaleMode: extra.scaleMode || 'uniform', tier: extra.tier ?? 0, tags: ['scenery', 'stomp', 'city', 'signature', ...(extra.tags || [])], props: extra.props || {},
  buildMesh, colliders,
});
const SCL = (part) => (Array.isArray(part?.scale) ? part.scale : [1, 1, 1]);

// --- the "seen from tiny" set (giant everyday objects: terrain for a shrunken hero)
const kerbCliff = sc('stomp_kerb_cliff', 'Kerb Cliff', 'A street kerb at tiny scale: a sheer stone cliff with a gutter canyon at its foot', [6, 2.4, 3],
  (part, kit) => { const g = kit.group(); g.add(at(kit.landBlock(6, 2.4, 2, 'stomp_concrete', { scale: SCL(part) }), 0, 0, -0.5)); const gut = kit.box(6, 0.2, 1, C.asphaltDark); gut.position.z = 1; g.add(gut);
    for (let i = 0; i < 3; i++) { const leaf = kit.blob(0.25, [C.orange, C.hazard, C.green][i], undefined, 1.4, 0.2, 1); leaf.position.set(-2 + i * 1.8, 0.22, 1 + (i % 2) * 0.2); g.add(leaf); } return g; },
  () => [box(6, 2.4, 2, [0, 0, -0.5]), box(6, 0.2, 1, [0, 0, 1])], { scaleMode: 'xyz', tags: ['tiny', 'cliff', 'kerb', 'wall'] });
const drainGrate = sc('stomp_storm_drain_grate', 'Storm-Drain Grate', 'A drain grate at tiny scale: walk the bars, mind the gaps (big heroes just walk over)', [4, 0.4, 4],
  (part, kit) => { const g = kit.group(); const fr = kit.box(4, 0.4, 0.3, C.steelDark); fr.position.z = -1.85; g.add(fr); g.add(at(kit.box(4, 0.4, 0.3, C.steelDark), 0, 0, 1.85));
    for (let i = 0; i < 6; i++) g.add(at(kit.box(0.28, 0.4, 3.4, C.steel), -1.7 + i * 0.68, 0, 0)); const pit = kit.box(3.8, 0.05, 3.4, C.ink); pit.position.y = -1.2; g.add(pit); return g; },
  () => [box(4, 0.4, 0.3, [0, 0, -1.85]), box(4, 0.4, 0.3, [0, 0, 1.85]), ...Array.from({ length: 6 }, (_, i) => box(0.28, 0.4, 3.4, [-1.7 + i * 0.68, 0, 0]))], { tags: ['tiny', 'grate', 'drain', 'gaps'] });
const giantToyCar = sc('stomp_giant_toy_car', 'Giant Toy Car', 'A toy car at tiny scale: climb the wheels, run the bonnet, stand on the roof', [6, 3.4, 3.4],
  (part, kit) => { const g = kit.group(); const body = kit.roundedBox(6, 1.4, 3, 0.3, C.red); body.position.y = 0.8; g.add(body); const cab = kit.roundedBox(3, 1.1, 2.6, 0.3, C.red); cab.position.set(-0.4, 2.2, 0); g.add(cab);
    for (const sx of [-1, 1]) { const wnd = kit.box(2.6, 0.7, 0.05, C.glass); wnd.position.set(-0.4, 2.35, sx * 1.31); g.add(wnd); }
    for (const x of [-1.9, 1.9]) for (const z of [-1.5, 1.5]) { const w = cylC(kit, 0.8, 0.8, 0.5, C.ink, 18); w.rotation.x = Math.PI / 2; w.position.set(x, 0.8, z); g.add(w); const hub = cylC(kit, 0.35, 0.35, 0.52, C.steel, 12); hub.rotation.x = Math.PI / 2; hub.position.set(x, 0.8, z); g.add(hub); }
    for (const sx of [-1, 1]) g.add(at(ball(kit, 0.2, C.lemon, { emissive: C.lemon, emissiveIntensity: 0.4 }), 3, 1.4, sx * 1)); return g; },
  () => [box(6, 1.4, 3, [0, 0.8, 0]), box(3, 1.1, 2.6, [-0.4, 2.2, 0]), cyl(0.8, 1.6, [-1.9, 0, 1.6]), cyl(0.8, 1.6, [1.9, 0, 1.6]), cyl(0.8, 1.6, [-1.9, 0, -1.6]), cyl(0.8, 1.6, [1.9, 0, -1.6])], { tags: ['tiny', 'car', 'toy', 'climb', 'platform'] });
const lostMarble = sc('stomp_lost_marble', 'Lost Marble', 'A glass marble as big as a boulder (tiny scale): a round, slippery-topped perch', [2.4, 2.4, 2.4],
  (part, kit) => { const g = kit.group(); const m = kit.sphere(1.2, kit.mat(C.sky, { transparent: true, opacity: 0.8, roughness: 0.1 })); m.position.y = 0; g.add(m); const sw = kit.blob(0.6, C.pink, undefined, 1.5, 0.3, 0.5); sw.position.y = 1.2; sw.rotation.z = 0.6; g.add(sw); return g; },
  () => [ellipsoid(1.2, 1.2, 1.2, [0, 0, 0], { ice: true })], { tags: ['tiny', 'marble', 'round', 'toy'] });
const pencilBridge = sc('stomp_pencil_bridge', 'Pencil Bridge', 'A dropped pencil spanning a gap: a narrow hexagonal beam with a rubber end', [9, 0.8, 0.8],
  (part, kit) => { const g = kit.group(); g.add(at(kit.box(7, 0.8, 0.8, C.hazard), 0, 0, 0)); for (const z of [-0.41, 0.41]) g.add(at(kit.box(7, 0.06, 0.01, 0xe0b020), 0, 0.6, z)); g.add(at(kit.box(0.6, 0.84, 0.84, C.steel), 3.8, -0.02, 0)); g.add(at(kit.box(0.6, 0.8, 0.8, C.pink), 4.4, 0, 0));
    const tip = coneC(kit, 0.4, 1.0, C.peach, 6); tip.rotation.z = Math.PI / 2; tip.position.set(-4, 0.4, 0); g.add(tip); const lead = coneC(kit, 0.12, 0.3, C.ink, 6); lead.rotation.z = Math.PI / 2; lead.position.set(-4.5, 0.4, 0); g.add(lead); return g; },
  () => [box(8.2, 0.8, 0.8, [0.6, 0, 0])], { scaleMode: 'xyz', tags: ['tiny', 'bridge', 'beam', 'narrow'] });
const matchboxStair = sc('stomp_matchbox_stair', 'Matchbox Stair', 'Three matchboxes stacked into a staircase (tiny scale)', [3, 2.4, 3],
  (part, kit) => { const g = kit.group(); const cols = [C.red, C.sky, C.lemon]; for (let i = 0; i < 3; i++) { g.add(at(kit.roundedBox(2.96 - i * 0.02, (i + 1) * 0.8, 0.98, 0.05, cols[i]), 0, 0, -1 + i)); g.add(at(kit.box(1.2, 0.4, 0.02, C.cream), 0, i * 0.8 + 0.2, -1.55 + i)); } return g; },
  () => [box(3, 0.8, 1, [0, 0, -1]), box(3, 1.6, 1, [0, 0, 0]), box(3, 2.4, 1, [0, 0, 1])], { scaleMode: 'xz', tags: ['tiny', 'stairs', 'steps', 'toy'] });
const capStones = sc('stomp_bottle_cap_stones', 'Bottle-Cap Stepping Stones', 'Five crimped bottle caps across a puddle: hop cap to cap (tiny scale)', [8, 0.4, 3],
  (part, kit) => { const g = kit.group(); const pud = kit.mesh(new THREE.CircleGeometry(1, 24).rotateX(-Math.PI / 2), C.water, { transparent: true, opacity: 0.7 }); pud.scale.set(4.2, 1, 1.6); pud.position.y = 0.02; g.add(pud);
    for (let i = 0; i < 5; i++) { const cp = cylC(kit, 0.55, 0.6, 0.35, [C.red, C.corps, C.green, C.hazard, C.purple][i], 18); cp.position.set(-3.2 + i * 1.6, 0.18, (i % 2 ? 0.5 : -0.5)); g.add(cp); g.add(at(torusC(kit, 0.58, 0.05, C.steel, undefined, 18), -3.2 + i * 1.6, 0.05, i % 2 ? 0.5 : -0.5, Math.PI / 2)); } return g; },
  () => Array.from({ length: 5 }, (_, i) => cyl(0.58, 0.35, [-3.2 + i * 1.6, 0, i % 2 ? 0.5 : -0.5])), { tags: ['tiny', 'stepping stones', 'puddle', 'hop'] });
const droppedCoin = sc('stomp_dropped_coin', 'Dropped Coin', 'A giant coin lying flat on the pavement: a wide, round platform for a tiny hero', [3, 0.3, 3],
  (part, kit) => { const g = kit.group(); g.add(at(cylC(kit, 1.5, 1.5, 0.3, C.gold, 28), 0, 0.15, 0)); g.add(at(cylC(kit, 1.2, 1.2, 0.02, 0xe0b020, 28), 0, 0.3, 0)); return g; },
  () => [cyl(1.5, 0.3)], { tags: ['tiny', 'coin', 'platform', 'round'] });
// --- street decor (toy scale)
const busStop = sc('stomp_bus_stop', 'Bus Stop', 'A bus shelter with a bench and a timetable: the roof is a handy ledge', [3, 2.6, 1.4],
  (part, kit) => { const g = kit.group(); const roof = kit.roundedBox(3, 0.15, 1.4, 0.05, C.corps); roof.position.y = 2.4; g.add(roof); for (const sx of [-1, 1]) g.add(at(kit.box(0.1, 2.4, 0.1, C.steel), sx * 1.4, 0, -0.6));
    const back = kit.box(2.8, 1.6, 0.05, kit.mat(C.glass, { transparent: true, opacity: 0.5 })); back.position.set(0, 0.6, -0.62); g.add(back); const bench = kit.box(2.2, 0.1, 0.4, C.trunk); bench.position.set(0, 0.45, -0.35); g.add(bench);
    const sign = cylC(kit, 0.25, 0.25, 0.05, C.hazard, 16); sign.rotation.x = Math.PI / 2; sign.position.set(1.4, 2.8, 0.1); g.add(sign); return g; },
  () => [box(3, 0.15, 1.4, [0, 2.4, 0]), box(2.2, 0.55, 0.4, [0, 0, -0.35]), box(2.8, 2.2, 0.1, [0, 0, -0.62])], { tags: ['decor', 'bus', 'stop', 'shelter', 'street'] });
const mailbox = sc('stomp_mailbox', 'Mailbox', 'A round-topped red pillar box', [0.7, 1.3, 0.7],
  (part, kit) => { const g = kit.group(); g.add(at(cylC(kit, 0.32, 0.34, 1.1, C.red, 16), 0, 0.55, 0)); const top = ball(kit, 0.33, C.red); top.position.y = 1.1; top.scale.y = 0.3; g.add(top); const slot = kit.box(0.3, 0.05, 0.05, C.ink); slot.position.set(0, 0.85, 0.32); g.add(slot); return g; },
  () => [cyl(0.34, 1.15)], { tags: ['decor', 'mail', 'post', 'street'] });
const newsKiosk = sc('stomp_news_kiosk', 'News Kiosk', 'A striped newsstand with a flat roof (climb on the crates)', [2.4, 2.6, 2],
  (part, kit) => { const g = kit.group(); g.add(kit.box(2.2, 2.2, 1.8, C.mint)); const roof = kit.box(2.6, 0.2, 2.2, C.pink); roof.position.y = 2.2; g.add(roof); const win = kit.box(1.6, 0.8, 0.05, C.cream); win.position.set(0, 1, 0.91); g.add(win);
    for (let i = 0; i < 3; i++) { const p = kit.box(0.3, 0.4, 0.03, [C.lemon, C.sky, C.peach][i]); p.position.set(-0.5 + i * 0.5, 1.05, 0.94); g.add(p); } const cr = kit.box(0.7, 0.7, 0.7, C.trunk); cr.position.set(1.3, 0, 0.8); g.add(cr); return g; },
  () => [box(2.2, 2.2, 1.8), box(2.6, 0.2, 2.2, [0, 2.2, 0]), box(0.7, 0.7, 0.7, [1.3, 0, 0.8])], { tags: ['decor', 'kiosk', 'shop', 'street'] });
const parkBench = sc('stomp_park_bench', 'Park Bench', 'A slatted park bench', [2, 1, 0.7],
  (part, kit) => { const g = kit.group(); for (let i = 0; i < 3; i++) g.add(at(kit.box(2, 0.06, 0.18, C.trunk), 0, 0.45, -0.2 + i * 0.2)); for (let i = 0; i < 2; i++) { const b = kit.box(2, 0.12, 0.05, C.trunk); b.position.set(0, 0.65 + i * 0.18, -0.32); g.add(b); }
    for (const sx of [-1, 1]) g.add(at(kit.box(0.08, 0.5, 0.6, C.ink), sx * 0.9, 0, 0)); return g; },
  () => [box(2, 0.52, 0.6)], { tags: ['decor', 'bench', 'park', 'seat'] });
const neonSign = sc('stomp_neon_sign', 'Neon Sign', 'A glowing rooftop sign: a pink monster footprint over the word STOMP', [3, 2.4, 0.4],
  (part, kit) => { const g = kit.group(); for (const sx of [-1, 1]) g.add(at(kit.box(0.08, 0.6, 0.08, C.steel), sx * 1.2, 0, 0)); const board = kit.box(3, 1.6, 0.15, C.ink); board.position.y = 0.6; g.add(board);
    const neon = (c) => kit.mat(c, { emissive: c, emissiveIntensity: 1.4 }); const foot = kit.blob(0.35, neon(C.pink), undefined, 1, 1.2, 0.2); foot.position.set(-0.9, 1.45, 0.1); g.add(foot);
    for (let i = 0; i < 3; i++) g.add(at(kit.sphere(0.09, neon(C.pink)), -1.15 + i * 0.25, 1.85, 0.1)); for (let i = 0; i < 5; i++) g.add(at(kit.box(0.28, 0.45, 0.05, neon([C.beam, C.sky, C.hazard, C.beam, C.sky][i])), -0.2 + i * 0.36, 1.2, 0.1)); return g; },
  () => [...[-1.2,1.2].map(x=>box(.08,.6,.08,[x,0,0])), box(3, 1.6, 0.15, [0, 0.6, 0])], { tags: ['decor', 'neon', 'sign', 'rooftop', 'glow'] });
const parkedCar = sc('stomp_parked_car', 'Parked Car', 'A little toy hatchback: hop on the roof (a monster can just crush past it)', [1.8, 1.2, 3],
  (part, kit) => { const g = kit.group(); const tint = [C.sky, C.mint, C.lemon, C.pink][Math.abs(Math.round((part?.pos?.[0] ?? 0) + (part?.pos?.[2] ?? 0))) % 4]; const b = kit.roundedBox(1.7, 0.6, 2.9, 0.15, tint); b.position.y = 0.25; g.add(b); const cab = kit.roundedBox(1.5, 0.45, 1.6, 0.15, tint); cab.position.set(0, 0.8, -0.2); g.add(cab);
    for (const sx of [-1, 1]) { const w = kit.box(0.02, 0.3, 1.3, C.glass); w.position.set(sx * 0.76, 0.88, -0.2); g.add(w); }
    for (const x of [-0.8, 0.8]) for (const z of [-0.95, 0.95]) { const w = cylC(kit, 0.25, 0.25, 0.2, C.ink, 12); w.rotation.z = Math.PI / 2; w.position.set(x, 0.25, z); g.add(w); } return g; },
  () => [box(1.7, 0.85, 2.9), box(1.5, 0.45, 1.6, [0, 0.8, -0.2])], { tags: ['decor', 'car', 'vehicle', 'street', 'platform'] });
const scaffold = sc('stomp_construction_scaffold', 'Construction Scaffold', 'Hazard-yellow scaffold tower: three plank decks you can jump up through, with a crane hook on top', [3, 6.4, 2],
  (part, kit) => { const g = kit.group(); for (const x of [-1.4, 1.4]) for (const z of [-0.9, 0.9]) g.add(at(kit.box(0.1, 6.56, 0.1, C.hazard), x, 0, z));
    for (let i = 1; i <= 3; i++) { g.add(at(kit.box(3, 0.12, 2, C.trunk), 0, i * 2 - 0.12, 0)); g.add(at(kit.box(3, 0.06, 0.06, C.hazard), 0, i * 2 + 0.5, 0.9)); }
    for (let i = 0; i < 3; i++) { const x = kit.box(0.05, 2.7, 0.05, C.hazard); x.position.set(0, i * 2 + 1, -0.9); x.rotation.z = 0.8 * (i % 2 ? 1 : -1); x.position.y = i * 2 - 0.3; g.add(x); }
    g.add(at(kit.box(0.1, 0.26, 1.9, C.hazard), 0.6, 6.3, 0)); const hook = kit.group(); hook.position.set(0.6, 6.3, 0); hook.add(at(kit.box(0.04, 0.6, 0.04, C.ink), 0, -0.6, 0)); hook.add(at(torusC(kit, 0.12, 0.03, C.steelDark, undefined, 10, Math.PI * 1.4), 0, -0.7, 0)); g.add(hook); return g; },
  () => [1, 2, 3].map((i) => oneWay(3, 0.12, 2, [0, i * 2 - 0.12, 0])), { scaleMode: 'xyz', tags: ['decor', 'scaffold', 'construction', 'climb', 'platform'] });

export const SIGNATURE = [kerbCliff, drainGrate, giantToyCar, lostMarble, pencilBridge, matchboxStair, capStones, droppedCoin, busStop, mailbox, newsKiosk, parkBench, neonSign, parkedCar, scaffold];
export const LAND2 = [...SHAPES, ...SIGNATURE];
