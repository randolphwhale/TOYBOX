import { canopy, awningTop } from "./canopies.js";
// carni scenery (no create): boardwalks, sawdust, midway paths, striped ramps, coaster hills, curved boardwalk, helter-skelter
// spiral, big-top walls, rings, booths, stalls, arches, wagons, tightropes, bridges, mounds, a Wall-of-Death quarter pipe.
import * as THREE from 'three';
import { box, cyl, surface, ramp, quarterPipe, hill, arcBridge, oneWay } from '../../collision/shapes.js';
import { cylChain, arcSamples, sweepGeo } from '../../gfx/curvekit.js';
import { num, str } from '../../parts/mech_util.js';
import { K, C, G, ball, cylC, coneC, torusC, bulb, bulbRow, stripeCyl, stripeCone, awning, circusDrum, bunting, brassGear, windKey, jugglePin, clownHead } from './models.js';

const sc = (id, label, description, size, buildMesh, colliders, extra = {}) => ({
  id, category: extra.category || 'land', label, description, size, scaleMode: extra.scaleMode || 'xyz', tier: extra.tier ?? 0, tags: ['scenery', 'carnival', ...(extra.tags || [])], props: extra.props || {},
  buildMesh, colliders,
});
const flat = (kit, w, d, m, y, h = 0.02) => { const b = kit.box(w, h, d, m); b.position.y = y; b.castShadow = false; return b; };
const multi = (geo, mats) => { const m = new THREE.Mesh(geo, mats); m.castShadow = true; m.receiveShadow = true; return m; };

// ---------------------------------------------------------------- floors
export const boardwalk = sc('carni_boardwalk', 'Fairground Boardwalk', 'Weathered fairground boardwalk planks with brass nails (tile it, scale it)', [4, 0.5, 4],
  (part, kit) => { const F = K(kit); const g = kit.group(); g.add(kit.box(4, 0.45, 4, F.m('woodDark'))); for (let i = 0; i < 8; i++) { const p = kit.box(0.48, 0.06, 4, F.m(i % 3 === 1 ? 'sawdust' : 'wood')); p.position.set(-1.75 + i * 0.5, 0.44, 0); p.castShadow = false; g.add(p); } for (let i = 0; i < 8; i++) for (const z of [-1.6, 1.6]) { const n = kit.box(0.05, 0.02, 0.05, F.m('brass')); n.position.set(-1.75 + i * 0.5, 0.5, z); g.add(n); } return g; },
  () => [box(4, 0.5, 4)], { tags: ['floor', 'ground', 'wood', 'planks'] });
export const sawdustFloor = sc('carni_sawdust_floor', 'Sawdust Ground', 'Trampled sawdust fairground floor, scattered with stray tickets and popcorn', [4, 0.5, 4],
  (part, kit) => { const F = K(kit); const g = kit.group(); g.add(kit.box(4, 0.5, 4, F.m('sawdust'))); for (let i = 0; i < 9; i++) { const x = Math.sin(i * 2.3) * 1.6, z = Math.cos(i * 1.7) * 1.6; const b = i % 3 ? ball(kit, 0.06, F.m('popcorn'), undefined, 6) : kit.box(0.2, 0.01, 0.1, F.m('crimson')); b.position.set(x, 0.52, z); b.rotation.y = i; g.add(b); } return g; },
  () => [box(4, 0.5, 4)], { tags: ['floor', 'ground', 'sawdust'] });
export const midwayPath = sc('carni_midway_path', 'Midway Path', 'Crimson-and-cream checker path of the carnival midway', [4, 0.5, 4],
  (part, kit) => { const F = K(kit); const g = kit.group(); g.add(kit.box(4, 0.45, 4, F.m('teal'))); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { const t = kit.box(0.98, 0.06, 0.98, F.m((i + j) % 2 ? 'crimson' : 'cream')); t.position.set(-1.5 + i, 0.44, -1.5 + j); t.castShadow = false; g.add(t); } return g; },
  () => [box(4, 0.5, 4)], { tags: ['floor', 'path', 'checker', 'midway'] });

// ---------------------------------------------------------------- slopes & curves
export const stripedRamp = sc('carni_striped_ramp', 'Striped Ramp', 'Candy-striped ramp with bulb-lit rails (rises toward +Z)', [4, 2, 6],
  (part, kit) => { const F = K(kit); const g = kit.group(); g.add(kit.wedge(4, 2, 6, F.m('cream'))); const ang = Math.atan2(2, 6);
    for (let i = 0; i < 4; i++) { const s = kit.box(0.5, 0.03, 6.3, F.m('crimson')); const piv = kit.group(s); piv.position.set(-1.5 + i, 1.0, 0); piv.rotation.x = -ang; s.position.y = 0.01; g.add(piv); }
    for (const x of [-1.95, 1.95]) { const r = bulbRow(kit, 6.2, 9, 'bulb', 'crimson', 0.07); r.rotation.y = Math.PI / 2; const piv = kit.group(r); piv.position.set(x, 1.15, 0); piv.rotation.x = -ang; g.add(piv); } return g; },
  () => [ramp(4, 2, 6)], { tags: ['ramp', 'slope', 'incline'] });
export const wallOfDeath = sc('carni_wall_of_death', 'Wall of Death', 'Striped quarter-pipe from the motordrome: run up the curve and launch (rises toward +Z)', [4, 3, 4],
  (part, kit) => { const F = K(kit); const g = kit.group(); g.add(kit.quarterPipe(4, 3, 4, F.m('teal'))); const lip = kit.box(4.05, 0.15, 0.2, F.m('brass')); lip.position.set(0, 2.92, 1.92); g.add(lip); const br = bulbRow(kit, 3.8, 10, 'bulb', 'crimson', 0.07); br.position.set(0, 3.12, 1.92); g.add(br); for (let i = 0; i < 6; i++) { const t = i / 6 + 0.05, z = -2 + t * 4, y = 3 * (1 - Math.sqrt(Math.max(0, 1 - t * t))); const s = kit.box(4.02, 0.04, 0.18, F.m(i % 2 ? 'cream' : 'crimson')); s.position.set(0, y + 0.02, z); s.rotation.x = -Math.atan(t / Math.sqrt(Math.max(0.05, 1 - t * t))); g.add(s); } return g; },
  () => [quarterPipe(4, 3, 4, [0,0,0], {quarterPipe:true}), box(4.05,.15,.2,[0,2.92,1.92])], { tags: ['quarterpipe', 'curve', 'ramp', 'motordrome'] });
export const coasterHill = sc('carni_coaster_hill', 'Coaster Hump', 'A wooden roller-coaster hump to run over (curved slope along Z) on criss-cross supports', [3, 3, 10],
  (part, kit) => { const F = K(kit); const g = kit.group(); g.add(kit.arch(3, 3, 10, 0.45, F.m('crimson'))); for (const sx of [-1, 1]) { const r = kit.arch(0.12, 3.2, 10, 0.12, F.m('brass')); r.position.x = sx * 1.45; g.add(r); }
    for (let i = -2; i <= 2; i++) { const z = i * 1.9; const h = 3 * Math.cos((z / 5) * Math.PI / 2) - 0.45; if (h < 0.2) continue; for (const sx of [-1, 1]) { const p = kit.box(0.14, h, 0.14, F.m('wood')); p.position.set(sx * 1.2, 0, z); g.add(p); } const x1 = kit.box(0.08, Math.hypot(2.4, h), 0.08, F.m('woodDark')); x1.position.set(-1.2, 0, z); x1.rotation.z = -Math.atan2(2.4, h); g.add(x1); } return g; },
  () => [arcBridge(3, 3, 10, 0.45), ...[-2,-1,0,1,2].flatMap(i=>[-1,1].map(s=>box(.14,3*Math.cos(i*1.9*Math.PI/10)-.45,.14,[s*1.2,0,i*1.9])))], { tier: 1, tags: ['coaster', 'hill', 'curve', 'bridge', 'slope'] });
const CB_R = 4, CB_W = 1.1;
const cbGeo = () => G('cbwalk', () => sweepGeo((t, s) => { const a = t * Math.PI / 2; const r = CB_R + s * CB_W; return [-3 + Math.cos(a) * r, 0.5, -3 + Math.sin(a) * r, 0]; }, 24, 4, { topTile: 1 }));
export const curvedBoardwalk = sc('carni_curved_boardwalk', 'Curved Boardwalk', 'Quarter-turn curved boardwalk with a bulb-lit rail (a 90 degree bend; place two for a U-turn)', [6, 0.5, 6],
  (part, kit) => { const F = K(kit); const g = kit.group(); g.add(multi(cbGeo(), [F.m('wood'), F.m('woodDark')]));
    for (const [x, z, a] of arcSamples(-3, -3, CB_R + CB_W - 0.08, 0, Math.PI / 2, 0.9)) { const p = kit.cyl(0.05, 0.05, 0.6, F.m('brass'), 6); p.position.set(x, 0.5, z); g.add(p); const b = bulb(kit, 0.07, 'bulb'); b.position.set(x, 1.15, z); g.add(b); }
    for (const [x, z, a] of arcSamples(-3, -3, CB_R, 0, Math.PI / 2, 0.55)) { const n = kit.box(2.1, 0.02, 0.06, F.m('woodDark')); n.position.set(x, 0.51, z); n.rotation.y = -a; n.castShadow = false; g.add(n); }
    return g; },
  () => cylChain(arcSamples(-3, -3, CB_R, 0, Math.PI / 2, 0.6).map(([x, z]) => [x, z]), CB_W, { y0: 0, h: 0.5 }), { scaleMode: 'none', tier: 1, tags: ['curve', 'path', 'bend', 'boardwalk', 'turn'] });
export const helterSkelter = sc('carni_helter_skelter', 'Helter-Skelter', 'Striped spiral tower: climb the curling stairs that wind around it to the lookout under the tent roof', [6, 9, 6],
  (part, kit) => { const F = K(kit); const g = kit.group(); g.add(stripeCyl(kit, 1.3, 1.5, 8, 12, 'crimson', 'cream', 2)); const top = kit.cyl(2.4, 2.4, 0.3, F.m('brass'), 20); top.position.y = 8; g.add(top); const roof = stripeCone(kit, 2.5, 1.8, 12, 'teal', 'cream'); roof.position.y = 8.3 + 1.6; g.add(roof);
    for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2; const p = kit.cyl(0.06, 0.06, 1.8, F.m('brass'), 6); p.position.set(Math.sin(a) * 2.2, 8.3, Math.cos(a) * 2.2); g.add(p); }
    const fl = coneC(kit, 0.2, 0.5, F.m('crimson'), 3); fl.rotation.z = -Math.PI / 2; fl.position.set(0.25, 11.9, 0); g.add(fl);
    const N = 16; for (let i = 0; i < N; i++) { const a = (i / N) * Math.PI * 3.6; const y = 0.25 + i * 0.48; const st = F.panel(1.3, 0.25, 0.9, i % 2 ? 'cream' : 'crimson', 0.05); st.position.set(Math.sin(a) * 2.0, y, Math.cos(a) * 2.0); st.rotation.y = a; g.add(st); }
    return g; },
  () => { const L = [canopy(2.5,1.8,9.9), ...[0,1,2,3].map(i=>cyl(.06,1.8,[2*Math.sin(i*Math.PI/2),8.3,2*Math.cos(i*Math.PI/2)])),cyl(1.5, 8), cyl(2.4, 0.3, [0, 8, 0])]; const N = 16; for (let i = 0; i < N; i++) { const a = (i / N) * Math.PI * 3.6; L.push(cyl(0.6, 0.25, [Math.sin(a) * 2.0, 0.25 + i * 0.48, Math.cos(a) * 2.0])); } return L; },
  { scaleMode: 'none', tier: 2, tags: ['tower', 'spiral', 'stairs', 'curve', 'landmark'] });
export const archBridge = sc('carni_arch_bridge', 'Candy Arch Bridge', 'Striped arched footbridge with bulb rails (curved, along Z)', [3, 2.4, 8],
  (part, kit) => { const F = K(kit); const g = kit.group(); g.add(kit.arch(3, 2.4, 8, 0.4, F.m('cream'))); for (const sx of [-1, 1]) { const r = kit.arch(0.12, 2.7, 8, 0.12, F.m('crimson')); r.position.x = sx * 1.44; g.add(r); } const top = bulbRow(kit, 2.6, 6, 'bulb', 'crimson', 0.07); top.position.y = 2.75; g.add(top); return g; },
  () => [arcBridge(3, 2.4, 8, 0.4)], { tags: ['bridge', 'arch', 'curve'] });
export const grassMound = sc('carni_grass_mound', 'Fairground Mound', 'Rounded grassy mound with a bunting pole on top (curved slope)', [6, 2, 6],
  (part, kit) => { const F = K(kit); const g = kit.group(); const geo = G('mound', () => { const q = new THREE.PlaneGeometry(6, 6, 18, 18); q.rotateX(-Math.PI / 2); const p = q.attributes.position; for (let i = 0; i < p.count; i++) { const u = p.getX(i) / 3, v = p.getZ(i) / 3; const r = Math.min(1, Math.hypot(u, v)); p.setY(i, 2 * (0.5 + 0.5 * Math.cos(Math.PI * r))); } q.computeVertexNormals(); return q.toNonIndexed(); }); const m = kit.mesh(geo, F.m('grass')); m.receiveShadow = true; g.add(m);
    const pole = stripeCyl(kit, 0.06, 0.06, 2, 6, 'crimson', 'cream', 2); pole.position.y = 1.9; g.add(pole); const fl = coneC(kit, 0.25, 0.6, F.m('bulb'), 3); fl.rotation.z = -Math.PI / 2; fl.scale.z = 0.3; fl.position.set(0.3, 3.7, 0); g.add(fl); return g; },
  () => [hill(6, 2, 6)], { tags: ['hill', 'mound', 'grass', 'curve', 'slope'] });

// ---------------------------------------------------------------- big top & rings
const BT_R = 10, BT_A = Math.PI / 4;
export const bigTopWall = sc('carni_big_top_wall', 'Big Top Wall', 'Curved section (45 degrees of a 10 m circle) of striped big-top canvas wall. Eight make a full tent ring', [8, 5, 3],
  (part, kit) => { const F = K(kit); const g = kit.group(); const n = 6; for (let i = 0; i < n; i++) { const a0 = -BT_A / 2 + (i / n) * BT_A; const geo = G('btw' + i, () => { const q = new THREE.CylinderGeometry(BT_R, BT_R, 5, 4, 1, true, Math.PI + a0, BT_A / n); q.translate(0, 2.5, BT_R); return q; }); g.add(kit.mesh(geo, kit.mat(F.pal[i % 2 ? 'cream' : 'crimson'], { side: THREE.DoubleSide }))); }
    const tr = G('btwTop', () => { const q = new THREE.CylinderGeometry(BT_R + 0.05, BT_R + 0.05, 0.3, 12, 1, true, Math.PI - BT_A / 2, BT_A); q.translate(0, 5, BT_R); return q; }); g.add(kit.mesh(tr, kit.mat(C.brass, { side: THREE.DoubleSide })));
    const cap = new THREE.RingGeometry(BT_R-.3, BT_R+.3, 32, 1, Math.PI/2-BT_A/2,BT_A);
    cap.rotateX(-Math.PI/2); cap.translate(0,5,BT_R); g.add(kit.mesh(cap,C.brass));
    for (const [x, z] of arcSamples(0, BT_R, BT_R - 0.15, -Math.PI / 2 - BT_A / 2, -Math.PI / 2 + BT_A / 2, 1.2)) { const b = bulb(kit, 0.08, 'bulb'); b.position.set(x, 5.2, z); g.add(b); }
    return g; },
  () => cylChain(arcSamples(0, BT_R, BT_R, -Math.PI / 2 - BT_A / 2, -Math.PI / 2 + BT_A / 2, 0.5).map(([x, z]) => [x, z]), 0.3, { y0: 0, h: 5 }), { scaleMode: 'none', tier: 1, tags: ['tent', 'wall', 'curve', 'big top'] });
export const tentPole = sc('carni_tent_pole', 'King Pole', 'Tall striped big-top king pole with a pennant and bulb crown', [1, 10, 1],
  (part, kit) => { const F = K(kit); const g = kit.group(); g.add(stripeCyl(kit, 0.3, 0.35, 10, 8, 'crimson', 'cream', 2)); const cap = ball(kit, 0.4, F.m('gold')); cap.position.y = 10.2; g.add(cap); for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; const b = bulb(kit, 0.1, i % 2 ? 'bulb' : 'crimson'); b.position.set(Math.sin(a) * 0.45, 9.6, Math.cos(a) * 0.45); g.add(b); } const fl = coneC(kit, 0.4, 1.2, F.m('teal'), 3); fl.rotation.z = -Math.PI / 2; fl.scale.z = 0.25; fl.position.set(0.6, 10.8, 0); g.add(fl); const flp = kit.cyl(0.03, 0.03, 1.2, F.m('brass'), 5); flp.position.y = 10.4; g.add(flp); return g; },
  () => [cyl(0.35, 10)], { scaleMode: 'uniform', tags: ['pole', 'tent', 'landmark'] });
export const circusRing = sc('carni_circus_ring', 'Circus Ring', 'Round sawdust performance ring (9 m) with a low striped curb (gap at the front). The Ringmaster fights across three of these', [9.6, 0.8, 9.6],
  (part, kit) => { const F = K(kit); const g = kit.group(); g.add(kit.cyl(4.5, 4.6, 0.25, F.m('sawdust'), 36)); const inner = kit.cyl(3.4, 3.4, 0.02, F.m('cream'), 32); inner.position.y = 0.25; inner.castShadow = false; g.add(inner); const star = kit.star(1.2, 0.03, F.m('crimson')); star.rotation.x = -Math.PI / 2; star.position.y = 0.27; g.add(star);
    const n = 28; for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; if (Math.abs(((a + Math.PI) % (Math.PI * 2)) - Math.PI) < 0.3) continue; const c = kit.box(1.0, 0.55, 0.3, F.m(i % 2 ? 'crimson' : 'cream')); c.position.set(Math.sin(a) * 4.6, 0.25, Math.cos(a) * 4.6); c.rotation.y = a; g.add(c); const cap = kit.box(1.02, 0.08, 0.34, F.m('brass')); cap.position.set(Math.sin(a) * 4.6, 0.8, Math.cos(a) * 4.6); cap.rotation.y = a; g.add(cap); }
    return g; },
  () => { const L = [cyl(4.6, 0.25)]; for (const [x, z, a] of arcSamples(0, 0, 4.6, 0.35, Math.PI * 2 - 0.35, 0.8)) L.push(cyl(0.3, 0.88, [z, 0, x])); return L; },
  { scaleMode: 'uniform', tier: 1, tags: ['ring', 'arena', 'floor', 'round', 'circus'] });

// ---------------------------------------------------------------- midway buildings
export const ticketBooth = sc('carni_ticket_booth', 'Ticket Booth', 'Little striped ticket booth with a scalloped awning and bulb sign', [2.4, 3.6, 2.2],
  (part, kit) => { const F = K(kit); const g = kit.group(); const b = F.panel(2.2, 2.4, 2, 'crimson', 0.1); g.add(b); for (let i = 0; i < 5; i++) { const s = kit.box(0.22, 2.42, 2.02, F.m('cream')); s.position.x = -0.88 + i * 0.44; g.add(s); }
    const win = kit.box(1.2, 0.8, 0.05, F.m('midnight')); win.position.set(0, 1.1, 1.01); g.add(win); const sill = kit.box(1.4, 0.1, 0.4, F.m('brass')); sill.position.set(0, 1.0, 1.1); g.add(sill);
    const aw = awning(kit, 2.4, 0.8, 'teal', 'cream'); aw.position.set(0, 2.25, 0.95); g.add(aw); const roof = stripeCone(kit, 1.6, 1.0, 8, 'crimson', 'cream'); roof.position.y = 2.4; g.add(roof);
    const sign = F.panel(1.6, 0.4, 0.08, 'midnight', 0.04); sign.position.set(0, 2.0, 1.05); g.add(sign); const br = bulbRow(kit, 1.4, 7, 'bulb', null, 0.06); br.position.set(0, 2.2, 1.1); g.add(br); return g; },
  () => [box(2.2, 2.4, 2),canopy(1.6,1,2.4),awningTop(2.4,.8,2.25,.95)], { scaleMode: 'uniform', tags: ['booth', 'building', 'ticket', 'midway'] });
export const gameStall = sc('carni_game_stall', 'Game Stall', 'Midway game stall: counter, scalloped awning, prize plushies and bulb rows', [4, 3.6, 2.4],
  (part, kit) => { const F = K(kit); const g = kit.group(); const back = F.panel(4, 3, 0.2, 'teal', 0.05); back.position.z = -1.1; g.add(back); for (const sx of [-1, 1]) { const s = F.panel(0.2, 3, 2.2, 'teal', 0.05); s.position.x = sx * 1.9; g.add(s); }
    const counter = F.panel(4, 1.0, 0.6, 'crimson', 0.05); counter.position.z = 0.8; g.add(counter); const ctop = kit.box(4.05, 0.08, 0.65, F.m('brass')); ctop.position.set(0, 1.0, 0.8); g.add(ctop);
    const aw = awning(kit, 4.2, 1.0, 'crimson', 'cream'); aw.position.set(0, 3.0, 0.4); g.add(aw); const roof = F.panel(4.2, 0.2, 2.4, 'crimson', 0.05); roof.position.y = 3.0; g.add(roof);
    const br = bulbRow(kit, 3.8, 11, 'bulb', 'crimson', 0.06); br.position.set(0, 2.9, 1.15); g.add(br);
    const cols = ['pink', 'mint', 'bulb', 'sky']; for (let i = 0; i < 4; i++) { const pl = kit.group(); pl.position.set(-1.2 + i * 0.8, 2.0, -0.95); const b = kit.blob(0.2, F.m(cols[i]), undefined, 1, 1.1, 0.8); b.position.y = -0.3; pl.add(b); const h = ball(kit, 0.16, F.m(cols[i])); h.position.y = 0.05; pl.add(h); for (const sx of [-1, 1]) { const e = ball(kit, 0.06, F.m(cols[i])); e.position.set(sx * 0.12, 0.2, 0); pl.add(e); } g.add(pl); }
    for (let i = 0; i < 5; i++) { const p = jugglePin(kit, 0.35); p.position.set(-1 + i * 0.5, 1.05, 0.8); g.add(p); } return g; },
  () => [box(4, 3, 0.2, [0, 0, -1.1]), box(0.2, 3, 2.2, [-1.9, 0, 0]), box(0.2, 3, 2.2, [1.9, 0, 0]), box(4, 1.0, 0.6, [0, 0, 0.8]), box(4.2, 0.2, 2.4, [0, 3.0, 0])], { scaleMode: 'uniform', tags: ['stall', 'booth', 'game', 'midway', 'building'] });
export const bulbArch = sc('carni_bulb_arch', 'Bulb Arch Gateway', 'The carnival\'s grand entrance: twin striped towers and a scalloped arch lined with bulbs (walk-through)', [8, 7, 1.4],
  (part, kit) => { const F = K(kit); const g = kit.group(); for (const sx of [-1, 1]) { const t = stripeCyl(kit, 0.6, 0.7, 5.5, 10, 'crimson', 'cream', 2); t.position.x = sx * 3.4; g.add(t); const cap = stripeCone(kit, 0.85, 1.2, 8, 'teal', 'bulb'); cap.position.set(sx * 3.4, 5.5, 0); g.add(cap); const b = ball(kit, 0.18, F.m('gold')); b.position.set(sx * 3.4, 6.8, 0); g.add(b); }
    const arch = torusC(kit, 2.8, 0.22, F.m('brass'), undefined, 36, Math.PI); arch.position.y = 4.2; g.add(arch); for (let i = 0; i <= 14; i++) { const a = (i / 14) * Math.PI; const b = bulb(kit, 0.1, i % 2 ? 'bulb' : 'crimson'); b.position.set(Math.cos(a) * 2.8, 4.2 + Math.sin(a) * 2.8, 0.25); g.add(b); }
    const sign = F.panel(4.2, 0.9, 0.15, 'midnight', 0.08); sign.position.set(0, 6.1, 0.1); g.add(sign); const sb = bulbRow(kit, 3.8, 12, 'bulb', null, 0.07); sb.position.set(0, 6.55, 0.2); g.add(sb); const sb2 = sb.clone(); sb2.position.y = 6.2; g.add(sb2);
    const gr = brassGear(kit, 0.5, 0.12); gr.position.set(0, 7.3, 0.05); g.add(gr); return g; },
  () => [cyl(0.7, 5.5, [-3.4, 0, 0]), cyl(0.7, 5.5, [3.4, 0, 0]), box(4.2,.9,.15,[0,6.1,.1]), ...[-3.4,3.4].map(x=>canopy(.85,1.2,5.5,x)), surface(6.04,3.02,.44,u=>Math.sqrt(Math.max(0,1-u*u)),[0,4.2,0],{},u=>Math.sqrt(Math.max(0,Math.pow(2.58/3.02,2)-u*u))), box(.85,.85,.12,[0,6.85,.05])], { scaleMode: 'uniform', tier: 1, tags: ['arch', 'gate', 'entrance', 'landmark'] });
export const caravan = sc('carni_caravan', 'Circus Caravan', 'Painted circus wagon on spoked wheels: hop on its roof', [2.4, 3, 4.4],
  (part, kit) => { const F = K(kit); const g = kit.group(); const body = F.panel(2.2, 1.8, 4, 'teal', 0.1); body.position.y = 0.7; g.add(body); const roof = kit.box(2.5, 0.18, 4.3, F.m('crimson')); roof.position.y = 2.5; g.add(roof); const trim = awning(kit, 2.4, 0.3, 'crimson', 'bulb', 8); trim.position.set(0, 2.45, 2.05); g.add(trim);
    for (const sx of [-1, 1]) for (const z of [-1.3, 1.3]) { const w = cylC(kit, 0.6, 0.6, 0.12, F.m('crimson'), 16); w.rotation.z = Math.PI / 2; w.position.set(sx * 1.15, 0.6, z); g.add(w); const hub = cylC(kit, 0.15, 0.15, 0.16, F.m('brass'), 10); hub.rotation.z = Math.PI / 2; hub.position.set(sx * 1.15, 0.6, z); g.add(hub); }
    for (const sx of [-1, 1]) { const win = kit.box(0.04, 0.6, 0.9, F.m('bulb', { emissive: C.bulb, emissiveIntensity: 0.4 })); win.position.set(sx * 1.11, 1.4, 0.5); g.add(win); const st = kit.star(0.3, 0.03, F.m('gold')); st.rotation.y = sx * Math.PI / 2; st.position.set(sx * 1.12, 1.2, -0.9); g.add(st); }
    const door = kit.box(0.8, 1.3, 0.04, F.m('crimsonDark')); door.position.set(0, 0.75, 2.01); g.add(door); return g; },
  () => [box(2.2, 2.6, 4)], { scaleMode: 'uniform', tags: ['wagon', 'caravan', 'building', 'platform'] });
export const cageWagon = sc('carni_cage_wagon', 'Cage Wagon', 'Barred menagerie wagon (empty: the clockwork animals got loose!)', [2.4, 3, 4],
  (part, kit) => { const F = K(kit); const g = kit.group(); const floor = F.panel(2.2, 0.3, 3.8, 'crimson', 0.06); floor.position.y = 0.7; g.add(floor); const roof = F.panel(2.4, 0.25, 4, 'crimson', 0.06); roof.position.y = 2.6; g.add(roof); const tr = bulbRow(kit, 3.6, 9, 'bulb', null, 0.06); tr.rotation.y = Math.PI / 2; tr.position.set(1.21, 2.75, 0); g.add(tr);
    for (let i = 0; i < 9; i++) for (const sx of [-1, 1]) { const b = kit.cyl(0.04, 0.04, 1.6, F.m('brass'), 6); b.position.set(sx * 1.05, 1.0, -1.7 + i * 0.425); g.add(b); }
    for (const sx of [-1, 1]) for (const z of [-1.2, 1.2]) { const w = cylC(kit, 0.55, 0.55, 0.12, F.m('bulb'), 16); w.rotation.z = Math.PI / 2; w.position.set(sx * 1.15, 0.55, z); g.add(w); }
    const lk = windKey(kit, 0.6); lk.position.set(0, 1.4, 1.95); g.add(lk); return g; },
  () => [box(2.2, 1.0, 3.8), box(2.4, 0.25, 4, [0, 2.6, 0]), box(0.15, 1.6, 3.8, [-1.05, 1, 0]), box(0.15, 1.6, 3.8, [1.05, 1, 0])], { scaleMode: 'uniform', tags: ['wagon', 'cage', 'menagerie', 'platform'] });
export const popcornStand = sc('carni_popcorn_stand', 'Popcorn Stand', 'Glass-sided popcorn stand overflowing with fresh popcorn', [1.6, 2.6, 1.2],
  (part, kit) => { const F = K(kit); const g = kit.group(); const base = F.panel(1.4, 1.0, 1.0, 'crimson', 0.06); g.add(base); const glass = kit.box(1.3, 0.9, 0.9, kit.mat(0xfff6e6, { transparent: true, opacity: 0.3 })); glass.position.y = 1.0; g.add(glass); const corn = kit.box(1.2, 0.5, 0.8, F.m('popcorn')); corn.position.y = 1.0; g.add(corn); for (let i = 0; i < 8; i++) { const p = ball(kit, 0.08, F.m('popcorn'), undefined, 6); p.position.set(Math.sin(i * 2) * 0.5, 1.55 + (i % 3) * 0.05, Math.cos(i * 3) * 0.3); g.add(p); } const roof = stripeCone(kit, 0.95, 0.6, 8, 'crimson', 'cream'); roof.position.y = 1.9; g.add(roof); const b = ball(kit, 0.1, F.m('gold')); b.position.y = 2.55; g.add(b); g.userData.fitSolids = 'replace'; return g; },
  () => [box(1.4, 1.9, 1.0)], { scaleMode: 'uniform', tags: ['popcorn', 'food', 'stand', 'midway'] });
export const crateStack = sc('carni_crate_stack', 'Crate Stack', 'Stencilled show crates stacked into steps (climbable)', [3, 2.4, 2],
  (part, kit) => { const F = K(kit); const g = kit.group(); const cr = (x, y, z, s, c) => { const b = F.panel(s, s, s, c, 0.04); b.position.set(x, y, z); g.add(b); const st = kit.star(s * 0.22, 0.02, F.m('bulb')); st.position.set(x, y + s * 0.35, z + s / 2 + 0.01); g.add(st); }; cr(-0.8, 0, 0, 1.2, 'wood'); cr(0.45, 0, 0, 1.2, 'woodDark'); cr(0.45, 1.2, 0, 1.2, 'wood'); return g; },
  () => [box(1.2, 1.2, 1.2, [-0.8, 0, 0]), box(1.2, 2.4, 1.2, [0.45, 0, 0])], { scaleMode: 'uniform', tags: ['crates', 'boxes', 'steps', 'stack'] });
export const drumStand = sc('carni_drum_stand', 'Circus Drum Stand', 'Round circus pedestal drum, the kind performing animals stand on (platform; pick its height)', [2.4, 1.5, 2.4],
  (part, kit) => { const h = { low: 0.8, mid: 1.5, tall: 2.6 }[str(part, 'height', 'mid', ['low', 'mid', 'tall'])]; const c = str(part, 'color', 'crimson', ['crimson', 'teal', 'bulb', 'cream']); return circusDrum(kit, 1.2, h, c, c === 'cream' ? 'crimson' : 'cream'); },
  (part) => [cyl(1.2, { low: 0.8, mid: 1.5, tall: 2.6 }[str(part, 'height', 'mid', ['low', 'mid', 'tall'])] + 0.03)], { scaleMode: 'uniform', tags: ['drum', 'pedestal', 'platform', 'round'], props: { height: { type: 'select', label: 'Height', options: ['low', 'mid', 'tall'], default: 'mid' }, color: { type: 'select', label: 'Colour', options: ['crimson', 'teal', 'bulb', 'cream'], default: 'crimson' } } });
export const lampPost = sc('carni_lamp_post', 'Carnival Lamp', 'Curly brass lamp post with a cluster of glowing bulbs', [0.9, 3.4, 0.9],
  (part, kit) => { const F = K(kit); const g = kit.group(); g.add(kit.cyl(0.25, 0.3, 0.25, F.m('midnight'), 10)); g.add(kit.cyl(0.07, 0.09, 3, F.m('brass'), 8)); for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2; const arm = torusC(kit, 0.25, 0.03, F.m('brass'), undefined, 10, Math.PI); arm.position.set(Math.sin(a) * 0.25, 2.8, Math.cos(a) * 0.25); arm.rotation.y = a + Math.PI / 2; g.add(arm); const b = bulb(kit, 0.13, i ? 'bulb' : 'crimson'); b.position.set(Math.sin(a) * 0.5, 2.85, Math.cos(a) * 0.5); g.add(b); } const top = bulb(kit, 0.17, 'bulb'); top.position.y = 3.2; g.add(top); return g; },
  () => [cyl(0.15, 3)], { scaleMode: 'uniform', tags: ['lamp', 'light', 'post'] });
export const buntingLine = sc('carni_bunting_line', 'Bunting Line', 'Two striped poles strung with pennant bunting and bulbs', [8, 4, 0.6],
  (part, kit) => { const F = K(kit); const g = kit.group(); for (const sx of [-1, 1]) { const p = stripeCyl(kit, 0.08, 0.1, 4, 6, 'crimson', 'cream', 2); p.position.x = sx * 3.9; g.add(p); const b = ball(kit, 0.14, F.m('gold')); b.position.set(sx * 3.9, 4.05, 0); g.add(b); } const bt = bunting(kit, 7.8, 16); bt.position.y = 3.8; g.add(bt); const br = bulbRow(kit, 7.4, 14, 'bulb', null, 0.06); br.position.y = 3.4; g.add(br); return g; },
  () => [cyl(0.1, 4, [-3.9, 0, 0]), cyl(0.1, 4, [3.9, 0, 0])], { tags: ['bunting', 'flags', 'decoration'] });
export const tightrope = sc('carni_tightrope', 'High Wire', 'Two perch platforms on tall poles joined by a walkable tightrope (length along X; carry a Balance Pole for steadier footing)', [10, 6, 2],
  (part, kit) => { const F = K(kit); const L = num(part, 'length', 8), H = num(part, 'height', 5); const g = kit.group();
    for (const sx of [-1, 1]) { const x = sx * (L / 2 + 0.8); const p = stripeCyl(kit, 0.12, 0.15, H, 6, 'crimson', 'cream', 2); p.position.x = x; g.add(p); const plat = circusDrum(kit, 0.9, 0.3, 'teal', 'bulb'); plat.position.set(x, H, 0); g.add(plat); for (let i = 0; i < Math.floor(H / 0.7); i++) { const r = kit.box(0.5, 0.06, 0.06, F.m('brass')); r.position.set(x, 0.5 + i * 0.7, 0.18); g.add(r); } }
    const rope = cylC(kit, 0.04, 0.04, L + 1.6, F.m('cream'), 6); rope.rotation.z = Math.PI / 2; rope.position.y = H + 0.05; g.add(rope); return g; },
  (part) => { const L = num(part, 'length', 8), H = num(part, 'height', 5); return [...[-1,1].flatMap(s=>[cyl(.14,H,[s*(L/2+.8),0,0]),cyl(.9,.3,[s*(L/2+.8),H,0])]), box(L,.08,.08,[0,H+.01,0])]; },
  { scaleMode: 'none', tier: 1, tags: ['tightrope', 'wire', 'balance', 'acrobat', 'platform'], props: { length: { type: 'number', label: 'Wire length', default: 8, min: 3, max: 24, step: 0.5 }, height: { type: 'number', label: 'Height', default: 5, min: 2, max: 12, step: 0.5 } } });
export const clockTower = sc('carni_clock_tower', 'Big Top Clock', 'Brass clock tower whose hands spin far too fast: the carnival\'s overwound heart (landmark)', [3, 8, 3],
  (part, kit) => { const F = K(kit); const g = kit.group(); const b = F.panel(2.6, 5, 2.6, 'teal', 0.1); g.add(b); for (const y of [1.5, 3.5]) { const t = kit.box(2.7, 0.15, 2.7, F.m('brass')); t.position.y = y; g.add(t); } const head = F.panel(3, 2.4, 3, 'crimson', 0.15); head.position.y = 5; g.add(head);
    for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2; const face = cylC(kit, 1.0, 1.0, 0.1, F.m('cream'), 24); face.rotation.x = Math.PI / 2; const fp = kit.group(face); fp.position.set(Math.sin(a) * 1.52, 6.2, Math.cos(a) * 1.52); fp.rotation.y = a; g.add(fp); for (let k = 0; k < 12; k++) { const tk = kit.box(0.06, 0.15, 0.04, F.m('ink')); const ka = (k / 12) * Math.PI * 2; tk.position.set(Math.sin(ka) * 0.82, Math.cos(ka) * 0.82 - 0.07, 0.06); fp.add(tk); } const h1 = kit.box(0.08, 0.7, 0.04, F.m('ink')); h1.position.set(0, 0, 0.09); h1.rotation.z = 0.8 + i; fp.add(h1); const h2 = kit.box(0.08, 0.5, 0.04, F.m('crimson')); h2.position.set(0, 0, 0.1); h2.rotation.z = -1.2 + i * 0.5; fp.add(h2); }
    const roof = stripeCone(kit, 2.3, 2, 8, 'crimson', 'cream'); roof.position.y = 7.4; g.add(roof); const k = windKey(kit, 1.6, 'gold'); k.rotation.x = -Math.PI / 2; k.position.y = 9.3; g.add(k); return g; },
  () => [canopy(2.3,2,7.4), box(2.6, 5, 2.6), box(3, 2.4, 3, [0, 5, 0])], { scaleMode: 'uniform', tier: 1, tags: ['clock', 'tower', 'landmark', 'building'] });
export const strongmanStatue = sc('carni_clown_statue', 'Clown Bust Sign', 'Giant grinning clown-head sign on a striped plinth (midway landmark)', [3, 5, 2],
  (part, kit) => { const F = K(kit); const g = kit.group(); const pl = stripeCyl(kit, 0.9, 1.0, 1.6, 10, 'teal', 'bulb', 2); g.add(pl); const h = clownHead(kit, 1.1, { hat: 'cone', hair: 'orange' }); h.position.y = 1.5; g.add(h); g.userData.fitSolids = 'append'; return g; },
  () => [cyl(.95,1.6)], { scaleMode: 'uniform', tags: ['clown', 'statue', 'sign', 'landmark'] });

export const LAND = [boardwalk, sawdustFloor, midwayPath, stripedRamp, wallOfDeath, coasterHill, curvedBoardwalk, helterSkelter, archBridge, grassMound, bigTopWall, tentPole, circusRing, ticketBooth, gameStall, bulbArch, caravan, cageWagon, popcornStand, crateStack, drumStand, lampPost, buntingLine, tightrope, clockTower, strongmanStatue];
