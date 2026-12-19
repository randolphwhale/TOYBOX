// crumb scenery (no create): counters, boards, plates, cups, cookies, loaves, cakes, cheese ramps, spoon bridges, mixing
// bowls, rolling-pin logs, licorice curves, tile walls, shelves, jars, shakers. Food & cookware at 20x scale.
import * as THREE from 'three';
import { box, cyl, surface, oneWay, ramp, hill, arcBridge, stairs } from '../../collision/shapes.js';
import { K, C, dome, cookie, plateMesh, spoonMesh, toastSlice, sugarCube, sprinkles, rollingPinMesh, whiskMesh, cupcake, jellyDome, ball, cylC, coneC, torusC } from './models.js';

const sc = (id, label, description, size, buildMesh, colliders, extra = {}) => ({
  id, category: 'land', label, description, size, scaleMode: extra.scaleMode || 'xyz', tier: extra.tier ?? 0, tags: ['scenery', 'kitchen', ...(extra.tags || [])], props: {},
  buildMesh, colliders,
});

// counter top: tiled worktop with a wooden edge
export const counter = sc('crumb_counter_top', 'Counter Top', 'Giant kitchen worktop: porcelain tiles with mint grout and a wooden lip', [8, 1, 8],
  (part, kit) => { const F = K(kit); const g = kit.group(F.panel(8, 0.8, 8, C.woodDark, 0.08));
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { const t = F.panel(1.9, 0.2, 1.9, (i + j) % 2 ? C.porcelain : 0xeef7f2, 0.05); t.position.set(-3 + i * 2, 0.8, -3 + j * 2); g.add(t); }
    for (const s of [-1, 1]) { const lip = F.trim(8.1, 0.12, 0.14, C.wood); lip.position.set(0, 0.88, s * 4); g.add(lip); } return g; },
  () => [box(8, 1, 8)], { tags: ['floor', 'ground', 'platform', 'tile'] });

export const board = sc('crumb_cutting_board', 'Cutting Board', 'Chunky wooden chopping board with knife scratches and a hanging hole', [4, 0.5, 6],
  (part, kit) => { const F = K(kit); const g = kit.group(F.panel(4, 0.5, 6, C.wood, 0.15));
    for (let i = 0; i < 6; i++) { const gr = kit.box(3.6, 0.01, 0.04, C.woodDark); gr.position.set(0, 0.5, -2.5 + i); gr.rotation.y = (i % 3 - 1) * 0.05; g.add(gr); }
    const hole = kit.cyl(0.25, 0.25, 0.52, 0x5a3a22, 14); hole.position.z = 2.4; g.add(hole); return g; },
  () => [box(4, 0.5, 6)], { tags: ['platform', 'wood', 'floor'] });

export const plate = sc('crumb_plate', 'Dinner Plate', 'Round porcelain plate with a blue china band: a raised rim around a flat middle', [4, 0.4, 4],
  (part, kit) => plateMesh(kit, 2, 0.4), () => [cyl(2, 0.4)], { tags: ['platform', 'round', 'porcelain'], scaleMode: 'uniform' });

export const teacup = sc('crumb_teacup', 'Giant Teacup', 'Hop in! A walk-in teacup with a curly handle and a puddle of tea at the bottom', [3.4, 2.4, 3.4],
  (part, kit) => { const g = kit.group(); const cg = new THREE.CylinderGeometry(1.7, 1.2, 2.4, 24, 1, true); cg.translate(0, 1.2, 0); const cup = kit.mesh(cg, kit.mat(C.porcelain, { side: THREE.DoubleSide })); g.add(cup); /* open-topped: you can see (and hop) in */
    const base = kit.cyl(1.2, 1.2, 0.5, C.porcelain, 24); g.add(base); const inner = kit.cyl(1.33, 1.33, 0.04, C.tea, 24); inner.position.y = 0.5; g.add(inner);
    const band = kit.mesh(new THREE.CylinderGeometry(1.69, 1.65, 0.2, 24, 1, true), C.china); band.position.y = 2.1; g.add(band); const h = kit.torus(0.55, 0.14, C.porcelain); h.rotation.y = Math.PI / 2; h.position.set(0, 0.6, -1.8); g.add(h);
    const rim = kit.torus(1.6, 0.1, C.porcelain); rim.geometry.translate(0, -1.7, 0); rim.rotation.x = Math.PI / 2; rim.position.y = 2.4; g.add(rim); return g; },
  () => { const out = [cyl(1.33, 0.54), ...Array.from({length:12},(_,i)=>{const a=i*Math.PI/6;return box(.27,.3,.3,[0,1.29+.55*Math.cos(a),-1.8+.55*Math.sin(a)])})]; for (let i = 0; i < 24; i++) { const a = i * Math.PI / 12; out.push(cyl(0.22, 2.4, [Math.sin(a) * 1.57, 0, Math.cos(a) * 1.57])); } return out; },
  { tags: ['cup', 'tea', 'porcelain', 'container'], scaleMode: 'uniform' });

export const mugTower = sc('crumb_mug_tower', 'Mug Tower', 'A wobbly tower of three stacked mugs, jam red, mint and butter', [2.4, 5.4, 2.4],
  (part, kit) => { const g = kit.group(); const cols = [C.jam, C.mint, C.butter]; for (let i = 0; i < 3; i++) { const m = kit.cyl(1.1 - i * 0.12, 1.0 - i * 0.12, 1.75, cols[i], 20); m.position.y = i * 1.8; m.rotation.y = i * 0.4; g.add(m); const h = kit.torus(0.4, 0.1, cols[i]); h.rotation.y = Math.PI / 2 + i * 0.8; h.position.set(Math.sin(i * 0.8) * -1.1, i * 1.8 + 0.4, Math.cos(i * 0.8) * -1.1); g.add(h); } const top = kit.cyl(0.85, 0.85, 0.06, C.tea, 18); top.position.y = 5.35; g.add(top); return g; },
  () => [cyl(1.1, 1.8), cyl(0.98, 1.8, [0, 1.8, 0]), cyl(0.86, 1.8, [0, 3.6, 0])], { tags: ['tower', 'pillar', 'mug'], scaleMode: 'uniform' });

export const cookieStep = sc('crumb_cookie_step', 'Cookie Platform', 'A giant chocolate-chip cookie to stand on', [3, 0.4, 3],
  (part, kit) => cookie(kit, 1.5, 0.4), () => [cyl(1.5, 0.4)], { tags: ['platform', 'cookie', 'round'], scaleMode: 'uniform' });

export const cookieSpiral = sc('crumb_cookie_spiral', 'Cookie Spiral Stair', 'Eight cookies stacked in a rising spiral around a candy-stick pole', [6, 5, 6],
  (part, kit) => { const g = kit.group(); const pole = kit.cyl(0.25, 0.25, 5.2, C.icing, 10); g.add(pole); for (let i = 0; i < 8; i++) { const s = kit.box(0.52, 0.18, 0.52, i % 2 ? C.jam : C.icing); s.position.y = i * 0.65; s.rotation.y = i * 0.5; g.add(s); }
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; const c = cookie(kit, 1, 0.3, i % 2 ? C.cookie : 0xc98a4b, 5); c.position.set(Math.sin(a) * 2, i * 0.6, Math.cos(a) * 2); g.add(c); } return g; },
  () => { const out = [cyl(0.25, 5.2)]; for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; out.push(cyl(1, 0.3, [Math.sin(a) * 2, i * 0.6, Math.cos(a) * 2])); } return out; },
  { tags: ['stairs', 'spiral', 'cookie', 'curve'], scaleMode: 'uniform', tier: 1 });

export const cheeseRamp = sc('crumb_cheese_ramp', 'Cheese Wedge Ramp', 'A holey wedge of cheese: walk up the slope (rises toward +Z)', [3, 2, 4],
  (part, kit) => { const g = kit.group(); g.add(kit.wedge(3, 2, 4, C.cheese)); for (let i = 0; i < 5; i++) { const h = kit.sphere(0.18 + (i % 2) * 0.1, 0xe8b23a); h.scale.y = 0.4; const z = -1.5 + i * 0.7; h.position.set(((i * 37) % 10) / 10 * 2 - 1, (z + 2) / 4 * 2 - 0.05, z); g.add(h); } return g; },
  () => [ramp(3, 2, 4)], { tags: ['ramp', 'slope', 'cheese', 'wedge'] });

export const loaf = sc('crumb_bread_loaf', 'Bread Loaf Hill', 'A crusty loaf of bread: a soft round hill with score marks', [6, 2.4, 3.6],
  (part, kit) => { const g = kit.group(); const l = dome(kit, 3, 2.4, 1.8, C.crust); g.add(l); /* a dome, not a 4.8 m egg: matches the 2.4 m collider */ for (let i = 0; i < 4; i++) { const s = kit.box(0.12, 0.05, 1.8, 0xf2d6a0); s.position.set(-1.5 + i, 2.32 - Math.abs(-1.5 + i) * 0.18, 0); s.rotation.set(0, 0.5, Math.sign(-1.5 + i) * -0.2); g.add(s); } return g; },
  () => [surface(6, 2.4, 3.6, (u, v) => Math.sqrt(Math.max(0, 1 - u * u - v * v)))], { tags: ['hill', 'bread', 'curve', 'loaf'] });

export const toastSlab = sc('crumb_toast_slab', 'Toast Slab', 'A crunchy slice of golden toast to stand on', [3, 0.4, 3],
  (part, kit) => toastSlice(kit, 3, 0.4, 3), () => [box(3, 0.4, 3)], { tags: ['platform', 'toast', 'bread'] });

export const spoonBridge = sc('crumb_spoon_bridge', 'Spoon Bridge', 'A giant steel spoon bent into a gentle arch bridge (along Z)', [2, 1.6, 8],
  (part, kit) => { const g = kit.group(); const n = 10; for (let i = 0; i < n; i++) { const v = -1 + (2 * (i + 0.5)) / n; const y = Math.cos((v * Math.PI) / 2) * 1.6; const ang = Math.atan(0.628 * Math.sin((v * Math.PI) / 2)); const s = kit.box(1.4, 0.18, 0.8 / Math.cos(ang) + 0.1, C.steel); s.position.set(0, y - 0.18, v * 4); s.rotation.x = ang; g.add(s); } /* tilt follows the arch (was mirrored: sawtooth with gaps) */
    const bowl = kit.blob(1, C.steel, undefined, 1, 0.25, 1.3); bowl.position.set(0, -0.05, 4.4); g.add(bowl); const end = kit.blob(0.4, C.steel, undefined, 1.4, 0.4, 1.4); end.position.set(0, -0.05, -4.2); g.add(end); g.userData.fitSolids = 'replace'; return g; },
  () => [arcBridge(1.6, 1.6, 8, 0.35)], { tags: ['bridge', 'arch', 'spoon', 'curve'] });

export const cake = sc('crumb_cake_tiers', 'Three-Tier Cake', 'A towering party cake: three frosted tiers you can climb, sprinkles on top', [6, 4.5, 6],
  (part, kit) => { const g = kit.group(); const tiers = [[3, 1.6, C.pink], [2.1, 1.5, C.cream], [1.3, 1.4, C.mint]]; let y = 0;
    for (const [r, h, c] of tiers) { const t = kit.cyl(r, r, h, c, 28); t.position.y = y; g.add(t); const drip = kit.cyl(r * 1.02, r * 1.02, 0.25, C.icing, 28); drip.position.y = y + h - 0.2; g.add(drip); for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; const len=.18+i%3*.1,d=kit.mesh(new THREE.CapsuleGeometry(.08,len,3,10).translate(0,len*.5+.08,0),C.icing); d.position.set(Math.sin(a) * r, y + h - 0.55, Math.cos(a) * r); g.add(d); } y += h; }
    sprinkles(kit, g, 1.1, y, 12); const ch = kit.sphere(0.3, C.jam); ch.position.y = y; g.add(ch); return g; },
  () => [cyl(3, 1.6), cyl(2.1, 1.5, [0, 1.6, 0]), cyl(1.3, 1.4, [0, 3.1, 0])], { tags: ['cake', 'stairs', 'tower', 'party'], scaleMode: 'uniform', tier: 1 });

export const jamJar = sc('crumb_jam_jar', 'Jam Jar', 'A glass jar of strawberry jam with a gingham lid: stand on the lid', [2.4, 3, 2.4],
  (part, kit) => { const g = kit.group(); const jam = kit.cyl(1.1, 1.1, 2.2, C.jam, 20); g.add(jam); const gl = kit.cyl(1.2, 1.2, 2.5, kit.mat(0xe8f6ff, { transparent: true, opacity: 0.35 }), 20); gl.castShadow = false; g.add(gl);
    const lid = kit.cyl(1.25, 1.25, 0.4, C.porcelain, 20); lid.position.y = 2.5; g.add(lid); for (let i = 0; i < 8; i++) { const sq = kit.box(0.5, 0.42, 0.5, C.jam); const a = (i / 8) * Math.PI * 2; sq.position.set(Math.sin(a) * 0.95, 2.5, Math.cos(a) * 0.95); sq.rotation.y = a; if (i % 2) g.add(sq); }
    const label = kit.box(1.2, 0.8, 0.05, C.cream); label.position.set(0, 0.8, 1.2); g.add(label); const berry = kit.sphere(0.22, C.jam); berry.position.set(0, 0.95, 1.24); berry.scale.z = 0.3; g.add(berry); return g; },
  () => [cyl(1.25, 2.9)], { tags: ['jar', 'pillar', 'jam'], scaleMode: 'uniform' });

export const sugarBlock = sc('crumb_sugar_cube', 'Sugar Cube Block', 'Sparkly sugar cube building block', [2, 2, 2],
  (part, kit) => sugarCube(kit, 2), () => [box(2, 2, 2)], { tags: ['block', 'cube', 'sugar'] });

export const tileWall = sc('crumb_tile_wall', 'Backsplash Wall', 'Kitchen backsplash: porcelain tiles with mint grout and a jam-red stripe', [6, 4, 0.6],
  (part, kit) => { const F = K(kit); const g = kit.group(F.panel(6, 4, 0.5, C.mint, 0.04)); for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) { const t = F.panel(0.92, 0.92, 0.12, j === 2 ? C.jam : C.porcelain, 0.04); t.position.set(-2.5 + i, 0.04 + j, 0.25); g.add(t); } return g; },
  () => [box(6, 4, 0.6)], { tags: ['wall', 'tile', 'backsplash'] });

export const pinLog = sc('crumb_rolling_pin_log', 'Rolling Pin Log', 'A giant rolling pin lying on its side: a round log to balance across (along X)', [6, 1.4, 1.4],
  (part, kit) => { const g = kit.group(); const p = rollingPinMesh(kit, 6.4, 0.7); p.position.y = 0.7; g.add(p); g.userData.fitSolids = 'replace'; return g; },
  () => [surface(4.4, 1.4, 1.4, (u, v) => 0.5 + 0.5 * Math.sqrt(Math.max(0, 1 - v * v)))], { tags: ['log', 'bridge', 'round', 'curve'] });

export const bowl = sc('crumb_mixing_bowl', 'Mixing Bowl', 'A huge mint mixing bowl: skate down the inside curve and back up', [8, 3, 8],
  (part, kit) => { const g = kit.group(); const pts = []; for (let i = 0; i <= 16; i++) { const r = (i / 16) * 4; pts.push(new THREE.Vector2(r, (r / 4) ** 2 * 3)); } for (let i = 16; i >= 0; i--) { const r = (i / 16) * 4 + 0.22; pts.push(new THREE.Vector2(r, Math.min(3, ((r - 0.22) / 4) ** 2 * 3) - 0.25)); }
    const geo = new THREE.LatheGeometry(pts, 32); geo.computeVertexNormals(); g.add(kit.mesh(geo, kit.mat(C.mint, { side: THREE.DoubleSide })));
    const floor = kit.cyl(1.2, 1.0, 0.3, C.mintDark, 20); floor.position.y = -0.25; g.add(floor); const rim = kit.torus(4.05, 0.16, C.porcelain); rim.geometry.translate(0, -4.21, 0); rim.rotation.x = Math.PI / 2; rim.position.y = 2.95; g.add(rim);
    for (let i = 0; i < 3; i++) { const b = kit.sphere(0.35, C.cream); b.position.set(Math.sin(i * 2.1) * 1.2, 0.05, Math.cos(i * 2.1) * 1.2); b.scale.y = 0.5; g.add(b); } return g; },
  () => [surface(8, 3, 8, (u, v) => { const r2 = u * u + v * v; return r2 <= 1 ? r2 : 0; })], { tags: ['bowl', 'curve', 'halfpipe', 'skate'], scaleMode: 'uniform', tier: 1 });

export const cupboard = sc('crumb_cupboard_block', 'Cupboard Block', 'A painted cupboard with brass knobs: a big chunky building block', [4, 4, 4],
  (part, kit) => { const F = K(kit); const g = kit.group(F.panel(4, 4, 4, C.mint, 0.1)); for (const x of [-1, 1]) { const d = F.panel(1.8, 3.6, 0.1, 0xa8ecd2, 0.05); d.position.set(x * 0.95, 0.2, 2); g.add(d); const k = kit.sphere(0.15, C.butterDark); k.position.set(x * 0.25, 2, 2.05); g.add(k); } const top = F.panel(4.2, 0.2, 4.2, C.wood, 0.05); top.position.y = 3.9; g.add(top); return g; },
  () => [box(4, 4.1, 4)], { tags: ['block', 'cupboard', 'wood'] });

export const shelf = sc('crumb_shelf', 'Spice Shelf', 'A thin wall shelf with tiny spice pots: jump up through it from below', [4, 0.3, 1.2],
  (part, kit) => { const F = K(kit); const g = kit.group(F.panel(4, 0.2, 1.2, C.wood, 0.04)); const cs = [C.jam, C.butter, C.mint, C.tomato]; for (let i = 0; i < 4; i++) { const p = kit.cyl(0.18, 0.18, 0.4, cs[i], 10); p.position.set(-1.5 + i, 0.2, -0.3); g.add(p); const l = kit.cyl(0.19, 0.19, 0.08, C.porcelain, 10); l.position.set(-1.5 + i, 0.6, -0.3); g.add(l); } return g; },
  () => [oneWay(4, 0.2, 1.2),...Array.from({length:4},(_,i)=>cyl(.18,.48,[-1.5+i,.2,-.3],{oneWay:true}))], { tags: ['ledge', 'shelf', 'oneway', 'platform'] });

export const pie = sc('crumb_pie_hill', 'Cherry Pie Hill', 'A domed lattice cherry pie: a round hill with a crimped crust', [6, 1.8, 6],
  (part, kit) => { const g = kit.group(); const d = dome(kit, 3, 1.8, 3, C.crust); g.add(d); const dh = (x, z) => 1.8 * Math.sqrt(Math.max(0, 1 - (x * x + z * z) / 9)); /* lattice strips hug the dome in short segments */
    for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) for (const r of [0, 1]) { const x = r ? i * 0.9 : j * 0.9 + 0.45, z = r ? j * 0.9 + 0.45 : i * 0.9; if (x * x + z * z > 7) continue; const h = dh(x, z); const e = 0.05; const sl = r ? (dh(x, z + e) - dh(x, z - e)) / (2 * e) : (dh(x + e, z) - dh(x - e, z)) / (2 * e); const s = kit.box(0.3, 0.1, 0.95, 0xf2c070); s.position.set(x, h - 0.04, z); s.rotation.set(-Math.atan(sl), r ? 0 : Math.PI / 2, 0, 'YXZ'); s.castShadow = false; g.add(s); }
    for (let i = 0; i < 20; i++) { const a = (i / 20) * Math.PI * 2; const c = kit.sphere(0.22, 0xf2c070); c.position.set(Math.sin(a) * 2.9, 0.05, Math.cos(a) * 2.9); g.add(c); } for (let i = 0; i < 4; i++) { const ch = kit.sphere(0.25, C.jam); ch.position.set(Math.sin(i * 1.6) * 0.9, 1.62, Math.cos(i * 1.6) * 0.9); g.add(ch); } return g; },
  () => [surface(6, 1.8, 6, (u, v) => Math.sqrt(Math.max(0, 1 - u * u - v * v)))], { tags: ['hill', 'pie', 'dome', 'curve'], scaleMode: 'uniform' });

export const licorice = sc('crumb_licorice_curve', 'Licorice Curve', 'A twisty licorice-stick walkway bending through a quarter circle (radius 5)', [6, 0.5, 6],
  (part, kit) => { const g = kit.group(); const n = 9; for (let i = 0; i < n; i++) { const a = ((i + 0.5) / n) * (Math.PI / 2); const s = kit.box(1.6, 0.4, 1.05, i % 2 ? C.black : C.jam); s.position.set(-3 + Math.cos(a) * 5, 0, -3 + Math.sin(a) * 5); s.rotation.y = -a; g.add(s); const st = kit.box(1.62, 0.06, 0.2, C.pink); st.position.set(s.position.x, 0.4, s.position.z); st.rotation.y = -a; g.add(st); } return g; },
  () => { const out = []; const n = 12; for (let i = 0; i < n; i++) { const a = ((i + 0.5) / n) * (Math.PI / 2); out.push(box(1.3, 0.4, 1.3, [-3 + Math.cos(a) * 5, 0, -3 + Math.sin(a) * 5])); } return out; },
  { tags: ['curve', 'path', 'walkway', 'candy'], scaleMode: 'uniform', tier: 1 });

export const cerealRing = sc('crumb_cereal_ring', 'Cereal Ring', 'A floating fruity cereal loop: a crunchy round platform', [2.2, 0.6, 2.2],
  (part, kit) => { const g = kit.group(); const cs = [C.jam, C.butter, C.mint, C.pink]; const c = cs[Math.abs(Math.round((part?.pos?.[0] ?? 0) + (part?.pos?.[2] ?? 0))) % 4]; const t = kit.torus(0.8, 0.3, c); t.geometry.translate(0, -1.1, 0); t.rotation.x = Math.PI / 2; t.position.y = 0.3; g.add(t); return g; },
  () => [cyl(1.1, 0.6)], { tags: ['platform', 'ring', 'cereal', 'round'], scaleMode: 'uniform' });

export const shaker = sc('crumb_salt_shaker', 'Salt Shaker', 'A tall porcelain salt shaker pillar with a steel cap', [1.6, 4, 1.6],
  (part, kit) => { const g = kit.group(); g.add(kit.cyl(0.7, 0.8, 3.2, C.porcelain, 16)); const cap = kit.cyl(0.6, 0.72, 0.8, C.steel, 16); cap.position.y = 3.2; g.add(cap); for (let i = 0; i < 5; i++) { const h = kit.cyl(0.06, 0.06, 0.02, C.black, 6); h.position.set(Math.sin(i * 1.26) * 0.3, 4, Math.cos(i * 1.26) * 0.3); g.add(h); } const s = kit.box(0.5, 0.5, 0.05, C.china); s.position.set(0, 1.5, 0.76); g.add(s); return g; },
  () => [cyl(0.8, 4)], { tags: ['pillar', 'post', 'salt'], scaleMode: 'uniform' });

export const towelSlope = sc('crumb_tea_towel_slope', 'Tea Towel Slope', 'A gingham tea towel draped over a ledge: a long wavy slope rising toward +Z', [3, 2.5, 7],
  (part, kit) => { const g = kit.group(); const n = 12; for (let i = 0; i < n; i++) { const v = (i + 0.5) / n; const y = v * 2.5 + Math.sin(v * Math.PI * 3) * 0.12; for (let j = 0; j < 4; j++) { const s = kit.box(0.75, 0.12, 7 / n + 0.02, (i + j) % 2 ? C.jam : C.porcelain); s.position.set(-1.125 + j * 0.75, y - 0.12, -3.5 + v * 7); s.rotation.x = -Math.atan(2.5 / 7); g.add(s); } } return g; },
  () => [surface(3, 2.5, 7, (u, v) => { const t = (v + 1) / 2; return Math.max(0, Math.min(1, t + Math.sin(t * Math.PI * 3) * 0.048)); })], { tags: ['ramp', 'slope', 'cloth', 'curve'] });

export const whiskTree = sc('crumb_whisk_tree', 'Standing Whisk', 'A giant whisk stuck handle-down like a shiny tree (climbable loops are decoration)', [2, 6, 2],
  (part, kit) => { const g = kit.group(); const w = whiskMesh(kit, 5); g.add(w); return g; },
  () => [cyl(0.3, 6)], { tags: ['decor', 'whisk', 'tree', 'pole'], scaleMode: 'uniform' });

export const cupcakeHill = sc('crumb_cupcake_mound', 'Cupcake Mound', 'A giant cupcake: climb the paper case, bounce off the icing swirl', [3, 3, 3],
  (part, kit) => { const g = kit.group(); const c = cupcake(kit, 3.3); g.add(c); g.userData.fitSolids = 'replace'; return g; },
  () => [cyl(1.35, 1.5), surface(2.8, 1.3, 2.8, (u, v) => 0.5 + 0.5 * Math.cos(Math.PI * Math.min(1, Math.hypot(u, v))), [0, 1.5, 0])], { tags: ['cupcake', 'hill', 'party'], scaleMode: 'uniform' });

export const jellyDecor = sc('crumb_jelly_tower', 'Wobble Jelly Tower', 'A tall glossy set jelly (just decoration... it is very wobbly)', [2.4, 2.6, 2.4],
  (part, kit) => { const g = jellyDome(kit, 2.6, C.jelly); const k = 1.2 / 2.6; g.scale.set(k, 1, k); const ch = g.children[g.children.length - 1]; ch.scale.set(0.6 / k, 0.6, 0.6 / k); return kit.group(g); }, // tall & narrow: matches the 2.4 m footprint
  () => [cyl(1.2, 0.91), cyl(0.98, 1.69), cyl(0.74, 2.42)], { tags: ['jelly', 'pillar', 'dessert'], scaleMode: 'uniform' });

export const forkFence = sc('crumb_fork_fence', 'Fork Fence', 'A row of forks stuck tines-up into the counter: a spiky little fence', [4, 1.6, 0.4],
  (part, kit) => { const g = kit.group(); for (let i = 0; i < 4; i++) { const f = kit.group(); const h = kit.box(0.12, 0.7, 0.06, C.steel); f.add(h); for (let t = 0; t < 4; t++) { const tn = kit.box(0.05, 0.8, 0.05, C.steel); tn.position.set((t - 1.5) * 0.09, 0.7, 0); f.add(tn); } f.position.x = -1.5 + i; g.add(f); } const rail = kit.box(4, 0.1, 0.1, C.mint); rail.position.y = 0.5; g.add(rail); g.userData.fitSolids = 'replace'; return g; },
  () => [box(4, 1.6, 0.3)], { tags: ['fence', 'wall', 'fork'] });

export const LAND = [counter, board, plate, teacup, mugTower, cookieStep, cookieSpiral, cheeseRamp, loaf, toastSlab, spoonBridge, cake, jamJar, sugarBlock, tileWall, pinLog, bowl, cupboard, shelf, pie, licorice, cerealRing, shaker, towelSlope, whiskTree, cupcakeHill, jellyDecor, forkFence];
