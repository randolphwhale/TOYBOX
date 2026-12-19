// crumb Wave 4 terrain and decor (docs/design/franchises_B.md 2.4): pieces you build a COURSE from, all scale-correct (land blocks
// with world-metre UVs, repeated detail instead of stretched detail), plus the universal shapes pack in crumb looks (soils.js).
// Walkable: Layer Cake Terrace, Swiss Roll Log, Baguette Beam, Pancake Stack, Plate Tower, Spice Rack Cliff, Cereal Box Tower,
// Recipe Book Ramp, Fruit Bowl, Sugar-Cube Brick Wall. Climbable: Waffle Wall (net), Fork Ladder (ladder). Decor: Sprinkle
// Scatter, Icing Drip, Jam Puddle (sticky: slows you), Flour Drift, Lollipop Tree, Napkin Flag, Fridge Magnet Letters.
import { readInfo, signProps } from '../../gfx/signText.js';
import * as THREE from 'three';
import { box, cyl, surface, stairs } from '../../collision/shapes.js';
import { makeShapeDefs, ALL_STYLES } from '../../terrain/shapes.js';
import { Mech, num, str } from '../../parts/mech_util.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { K, C, plateMesh, forkMesh, ball, cylC, coneC, torusC, sugarCube, emis } from './models.js';
import { CRUMB_SOILS } from './soils.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const N = (label, d, min, max, step, tip, extra) => ({ type: 'number', label, default: d, min, max, step, tip, ...(extra || {}) });
const pscale = (part) => (Array.isArray(part?.scale) ? part.scale.map((v) => (+v > 0 ? +v : 1)) : [1, 1, 1]);
const STYLE = (d) => ({ type: 'select', label: 'Look', options: CRUMB_SOILS, default: d, tip: 'Sponge cake, shortbread, kitchen tile, chopping board or chocolate' });
const land = (o) => ({ category: 'land', scaleMode: 'xyz', tier: 0, franchise: 'crumb', w4: true, ...o, tags: ['kitchen', 'scenery', ...(o.tags || [])], props: o.props || {} });
const deco = (o) => land({ ...o, tags: ['decor', ...(o.tags || [])] });
const sprinkleCols = [C.sprinkle1, C.sprinkle2, C.sprinkle3, C.mint, C.icing];
const hash = (i) => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

// ---------------------------------------------------------------- walkable
const layerCake = land({ id: 'crumb_layer_cake_terrace', label: 'Layer Cake Terrace', size: [4, 1.2, 4], tags: ['platform', 'cake', 'terrace', 'block', 'stack'],
  description: 'A slab of layer cake with an iced top: the building block of kitchen courses. Scale it to any size; stack them into terraces. Pick the look (sponge, shortbread, tile, board, chocolate).',
  props: { look: STYLE('crumb_sponge') },
  buildMesh: (part, kit) => { const s = pscale(part); const g = kit.group(kit.landBlock(4, 1.2, 4, str(part, 'look', 'crumb_sponge'), { radius: 0.16, scale: s }));
    const n = Math.min(24, kit.repeatCount(4 * s[0], 0.8)); for (let i = 0; i < n; i++) { const d = kit.blob(0.16, C.icing, undefined, 1, 1.6, 0.6); d.position.set((-n / 2 + i + 0.5) * 4 / n, 1.06 - hash(i) * 0.1, 2.0); d.scale.set(1 / s[0], 1 / s[1], 1 / s[2]); g.add(d); } return g; },
  colliders: () => [box(4, 1.2, 4)] });
const swissRoll = land({ id: 'crumb_swiss_roll_log', label: 'Swiss Roll Log', size: [2.4, 2.4, 6], tags: ['platform', 'log', 'roll', 'round', 'balance'],
  description: 'A giant swiss roll lying on its side: walk along the rounded top (careful near the edges), or use it as a low wall. Spiral of jam at both ends.',
  buildMesh: (part, kit) => { const g = kit.group(); const body = kit.tiledCyl(1.2, 1.2, 6, kit.soilMats('crumb_sponge').side, { scale: [pscale(part)[0], pscale(part)[2], pscale(part)[1]], tile: 1 });
    // The log lies on Z. Its UVs already include the swapped scale. Wrap sponge
    // all the way round using the periodic soil body below the icing band.
    body.geometry.userData.worldUV = true;
    const uv = body.geometry.attributes.uv;
    for (let j = 0; j < uv.count; j++) uv.setY(j, uv.getY(j) - 512);
    body.rotation.x = Math.PI / 2; body.position.set(0, 1.2, -3); g.add(body);
    for (const z of [-3.01, 3.01]) { const end = kit.cyl(1.18, 1.18, 0.02, 0xfff1d6, 24); end.rotation.x = Math.PI / 2; end.position.set(0, 1.2, z); g.add(end); for (let k = 1; k <= 3; k++) { const sp = kit.torus(k * 0.3, 0.06, C.jam); sp.position.set(0, 1.2 - k * 0.3 - 0.06, z * 1.002); g.add(sp); } } return g; },
  colliders: () => [surface(2.4, 2.4, 6, (u) => 0.5 + 0.5*Math.sqrt(Math.max(0, 1 - u * u)),[0,0,0],{},(u)=>0.5-0.5*Math.sqrt(Math.max(0,1-u*u)))] });
const baguette = land({ id: 'crumb_baguette_beam', label: 'Baguette Beam', size: [0.8, 0.7, 8], scaleMode: 'none', tags: ['beam', 'bridge', 'balance', 'bread'],
  description: 'A long, narrow baguette: a balance-beam bridge of any length (its scoring repeats along it, never stretches).',
  props: { length: N('Length (m)', 8, 2, 64, 0.5, 'Length of the beam', { soft: [2, 24], hard: [2, 64] }) },
  buildMesh: (part, kit) => { const L = clamp(num(part, 'length', 8), 2, 64); const g = kit.group(); const b = cylC(kit, 0.4, 0.4, L, C.toast, 14); b.rotation.x = Math.PI / 2; b.scale.x = 1; b.position.y = 0.35; g.add(b);
    for (const z of [-L / 2, L / 2]) { const tip = kit.blob(0.4, C.toast, undefined, 1, 0.88, 0.9); tip.position.set(0, 0.35, z); g.add(tip); }
    g.add(kit.repeatAlong((i) => { const c = kit.box(0.5, 0.06, 0.12, C.toastDark); c.position.y = 0.72; c.rotation.y = 0.5; return c; }, L - 0.6, 0.9, { axis: 'z', counter: 'none' })); return g; },
  colliders: (part) => [box(0.7, 0.7, clamp(num(part, 'length', 8), 2, 64))] });
function pancakeLayout(part){
 const count=clamp(Math.round(num(part,'count',6)),2,30);
 const rise=clamp(num(part,'step',.45),.2,1.2);
 const lean=clamp(num(part,'shift',.5),0,1.5);
 const n=part.props?.autoSteps===false?count:Math.ceil(count*Math.max(1,part.scale?.[1]||1));
 return {n,h:count*rise/n,s:(count-1)*lean/(n-1)};
}
const pancakes = land({ id: 'crumb_pancake_stack', label: 'Pancake Stack Steps', size: [3, 3, 3], scaleMode: 'none', tags: ['steps', 'stairs', 'stack', 'pancake'],
  description: 'A leaning stack of pancakes: each one sits a little forward of the one below, so the stack is a staircase. Any number of pancakes.',
  props: { autoSteps:{type:'bool',default:true,label:'Add steps when enlarged',tip:'Subdivide tall rises while preserving the height and lean of the whole stack.'},count: N('Pancakes', 6, 2, 30, 1, 'How many pancakes'), step: N('Step (m)', 0.45, 0.2, 1.2, 0.05, 'Height of each pancake'), shift: N('Lean (m)', 0.5, 0, 1.5, 0.05, 'How far each pancake sits forward') },
  buildMesh: (part, kit) => { const {n,h,s}=pancakeLayout(part); const g = kit.group();
    for (let i = 0; i < n; i++) { const p = kit.cyl(1.5, 1.45, h * 0.92, i % 2 ? 0xe9b45e : 0xf0c06c, 24); p.position.set(0, i * h, i * s); g.add(p); }
    const butter = kit.box(0.6, 0.2, 0.5, C.butter); butter.position.set(0, n * h, (n - 1) * s); g.add(butter); const syrup = kit.cyl(1.2, 1.2, 0.04, kit.mat(0xb86a1e, { transparent: true, opacity: 0.85 }), 20); syrup.position.set(0, n * h - h*.08, (n - 1) * s); g.add(syrup); return g; },
  colliders: (part) => { const {n,h,s}=pancakeLayout(part); return Array.from({ length: n }, (_, i) => cyl(1.45, h, [0, i * h, i * s])); } });
const plateTower = land({ id: 'crumb_plate_tower', label: 'Plate Tower', size: [4, 4, 4], scaleMode: 'none', tags: ['tower', 'plates', 'ledges', 'climb'],
  description: 'Plates stacked between upturned bowls: a tower whose every plate rim is a ledge to grab or a step to jump to. Any height.',
  props: { levels: N('Levels', 4, 2, 20, 1, 'Plates in the tower'), gap: N('Level height (m)', 1.6, 0.8, 3, 0.1, 'Height between plates') },
  buildMesh: (part, kit) => { const n = clamp(Math.round(num(part, 'levels', 4)), 2, 20), gp = clamp(num(part, 'gap', 1.6), 0.8, 3); const g = kit.group();
    for (let i = 0; i < n; i++) { const pl = plateMesh(kit, 2 - (i % 2) * 0.35, 0.3); pl.position.y = i * gp; g.add(pl); if (i < n - 1) { const bowl = kit.cyl(0.8, 1.1, gp - 0.3, i % 2 ? C.china : C.porcelain, 20); bowl.position.y = i * gp + 0.3; g.add(bowl); } } return g; },
  colliders: (part) => { const n = clamp(Math.round(num(part, 'levels', 4)), 2, 20), gp = clamp(num(part, 'gap', 1.6), 0.8, 3); const out = []; for (let i = 0; i < n; i++) { out.push(cyl(2 - (i % 2) * 0.35, 0.3, [0, i * gp, 0])); if (i < n - 1) out.push(cyl(0.95, gp - 0.3, [0, i * gp + 0.3, 0])); } return out; } });
const spiceRack = land({ id: 'crumb_spice_rack_cliff', label: 'Spice Rack Cliff', size: [6, 6, 1.6], scaleMode: 'none', tags: ['cliff', 'shelves', 'climb', 'wall', 'ledges'],
  description: 'A wall-mounted spice rack: shelves of jars you climb like a cliff face, jar lids as footholds. Any width and number of shelves.',
  props: { width: N('Width (m)', 6, 2, 40, 0.5, 'Width of the rack'), shelves: N('Shelves', 3, 1, 12, 1, 'Number of shelves'), gap: N('Shelf gap (m)', 2, 1.2, 4, 0.1, 'Height between shelves') },
  buildMesh: (part, kit) => { const W = clamp(num(part, 'width', 6), 2, 40), n = clamp(Math.round(num(part, 'shelves', 3)), 1, 12), gp = clamp(num(part, 'gap', 2), 1.2, 4); const g = kit.group(); const back = kit.tiledBox(W, n * gp + 0.4, 0.3, kit.soilMats('crumb_board').side, { tile: 1 }); back.position.z = -0.65; g.add(back);
    for (let i = 0; i < n; i++) { const sh = kit.box(W, 0.18, 1.3, C.wood); sh.position.set(0, (i + 1) * gp - 0.18, 0); g.add(sh); g.add(kit.repeatAlong((k) => { const j = kit.group(); const jar = kit.cyl(0.32, 0.32, 0.9, kit.mat([C.jam, C.mint, C.butter, C.china][(k + i) % 4], { transparent: true, opacity: 0.85 }), 12); j.add(jar); const lid = kit.cyl(0.34, 0.34, 0.12, C.steel, 12); lid.position.y = 0.9; j.add(lid); j.position.set(0, i * gp + 0.02 + (i ? 0 : 0), 0.15); return j; }, W - 0.6, 1.0, { axis: 'x', counter: 'none' })); }
    return g; },
  colliders: (part) => { const W = clamp(num(part, 'width', 6), 2, 40), n = clamp(Math.round(num(part, 'shelves', 3)), 1, 12), gp = clamp(num(part, 'gap', 2), 1.2, 4); const out = [box(W, n * gp + 0.4, 0.3, [0, 0, -0.65])]; for (let i = 0; i < n; i++) out.push(box(W, 0.18, 1.3, [0, (i + 1) * gp - 0.18, 0])); return out; } });
const cerealBox = land({ id: 'crumb_cereal_box_tower', label: 'Cereal Box Tower', size: [3, 6, 1.4], tags: ['tower', 'box', 'wall', 'landmark'],
  description: 'A towering cereal box (the brand is a smiling oat called Sunny Crunch): a tall flat-topped tower or a wall. Scale to any size; the print stays crisp.',
  buildMesh: (part, kit) => { const s = pscale(part); const F = K(kit); const g = kit.group(kit.tiledBox(3, 6, 1.4, kit.mat(0xffc93c), { scale: s, tile: 2 })); const band = kit.box(3.02, 1.2, 1.42, C.jam); band.position.y = 3.6; g.add(band);
    const sun = kit.cyl(0.8, 0.8, 0.04, C.butter, 24); sun.rotation.x = Math.PI / 2; sun.position.set(0, 2.2, 0.72); sun.scale.set(1, 1, 1); g.add(sun); const e = F.eyes('round'); e.position.set(0, 2.3, 0.76); e.scale.setScalar(0.8); g.add(e);
    for (let i = 0; i < 6; i++) { const o = kit.torus(0.18, 0.07, C.toast); o.position.set(-1 + (i % 3), 0.6 + Math.floor(i / 3) * 0.5, 0.72); g.add(o); } const flap = kit.box(3.0, 0.08, 0.7, 0xffb020); flap.geometry.translate(0, 0, 0.35); flap.position.set(0, 6.01, -0.7); flap.rotation.x = -0.3; g.add(flap); return g; },
  colliders: () => [box(3, 6, 1.4)] });
// the cover stays ~6 cm thick in the world at any scale, so the page edge is always a walkable lip
const bookLip = (part) => Math.max(0.004, 0.06 / pscale(part)[1]);
const recipeBook = land({ id: 'crumb_recipe_book_ramp', label: 'Recipe Book Ramp', size: [6, 1.6, 8], tags: ['ramp', 'slope', 'book', 'landmark'],
  description: 'An open recipe book lying face up: its two pages curve up to the spine, making a double ramp. Scale it for gentle or steep slopes.',
  buildMesh: (part, kit) => { const g = kit.group(); const lip = bookLip(part); const cover = kit.box(6.3, lip, 8.2, C.jamDark); g.add(cover); for (const sx of [-1, 1]) { const geo = new THREE.BoxGeometry(3, 1, 8, 12, 1, 1); const pos = geo.attributes.position; for (let i = 0; i < pos.count; i++) { const x = pos.getX(i) + 1.5, y = pos.getY(i) + 0.5; const u = x / 3; const top = lip + (1.6 - lip) * (0.7 * u + 0.3 * u * u); pos.setY(i, y > 0.5 ? top : lip / 2); pos.setX(i, sx * (3 - x)); } if (sx>0) { const idx=geo.index.array; for(let j=0;j<idx.length;j+=3) [idx[j+1],idx[j+2]]=[idx[j+2],idx[j+1]]; } geo.computeVertexNormals(); const m = kit.mesh(geo, 0xfaf3e0); g.add(m); for (let k = 0; k < 6; k++) { const ln = kit.box(2, 0.01, 0.05, 0xc8b89a); const u = 0.35 + k * 0.1; ln.rotation.z = -sx * Math.atan((1.6-lip) * (0.7+0.6*u) / 3); ln.position.set(sx * (3 - u * 3), lip + 0.005 + (1.6 - lip) * (0.7 * u + 0.3 * u * u), -2.5 + k); g.add(ln); } } return g; },
  colliders: (part) => { const lip = bookLip(part); return [surface(6, 1.6, 8, (u) => { const a = 1 - Math.abs(u); return (lip + (1.6 - lip) * (0.7 * a + 0.3 * a * a)) / 1.6; })]; } });
const fruitBowl = land({ id: 'crumb_fruit_bowl', label: 'Fruit Bowl Crater', size: [8, 2.4, 8], scaleMode: 'uniform', tags: ['bowl', 'crater', 'arena', 'halfpipe'],
  description: 'A huge fruit bowl: a crater with curved walls to run up and around (a little half-pipe arena), a few grapes rolling at the bottom.',
  buildMesh: (part, kit) => { const g = kit.group(); const geo = new THREE.SphereGeometry(4, 32, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2); geo.scale(1, 0.57, 1); geo.translate(0, 2.4, 0); const m = kit.mesh(geo, kit.mat(C.china, { side: THREE.DoubleSide })); g.add(m); const rim = kit.torus(3.95, 0.12, C.porcelain); rim.geometry.translate(0,-4.07,0); rim.rotation.x = Math.PI / 2; rim.position.y = 2.4; g.add(rim);
    for (let i = 0; i < 5; i++) { const gr = ball(kit, 0.4, 0x8f4ab8); gr.position.set(Math.sin(i * 1.3) * 0.8, 0.45, Math.cos(i * 1.3) * 0.8); g.add(gr); } g.userData.fitSolids = 'append'; return g; },
  colliders: () => [surface(8, 2.4, 8, (u, v) => { const r = Math.hypot(u, v); if (r>1) return 0; return 1 - Math.sqrt(Math.max(0, 1 - r * r)) * 0.95; })] });
const sugarWall = land({ id: 'crumb_sugar_brick_wall', label: 'Sugar-Cube Brick Wall', size: [4, 2, 1], tags: ['wall', 'bricks', 'sugar', 'barrier'],
  description: 'A wall of sugar cubes in running bond. Scale it to any length and height: more cubes appear, they never stretch.',
  buildMesh: (part, kit) => { const s = pscale(part); const g = kit.group();
    // cubes stay ~0.5 m in the world (capped at 48 x 24 so a huge wall stays cheap); two merged meshes (plain + pink-tinted cubes)
    const cols = Math.max(2, Math.min(48, Math.round((4 * s[0]) / 0.5))), rows = Math.max(1, Math.min(24, Math.round((2 * s[1]) / 0.5)));
    const cw = 4 / cols, ch = 2 / rows, gap = 0.03; const geos = [[], []];
    for (let r = 0; r < rows; r++) { const off = r % 2 ? cw / 2 : 0; for (let c = 0; c <= cols; c++) { let x0 = -2 + c * cw - off, x1 = x0 + cw; x0 = Math.max(-2, x0); x1 = Math.min(2, x1); if (x1 - x0 < 0.02) continue;
      const bx = new THREE.BoxGeometry(Math.max(0.01, x1 - x0 - gap / s[0]), ch - gap / s[1], 0.98); bx.translate((x0 + x1) / 2, r * ch + ch / 2, 0); geos[(r % 3 === 1 && c % 4 === 2) ? 1 : 0].push(bx); } }
    geos.forEach((list, k) => { if (!list.length) return; const m = kit.mesh(mergeGeometries(list), k ? 0xfff0f5 : C.sugar); g.add(m); list.forEach((x) => x.dispose()); });
    const core = kit.box(3.96, 1.96, 0.9, C.shade); core.position.y = 0.02; g.add(core); return g; },
  colliders: () => [box(4, 2, 1)] });

// ---------------------------------------------------------------- climbable
const waffleWall = land({ id: 'crumb_waffle_wall', label: 'Waffle Wall', category: 'contraptions', size: [3, 4, 0.5], scaleMode: 'none', tags: ['climb', 'net', 'waffle', 'vertical', 'wall'],
  description: 'A giant waffle stood on its end: grab its grid and climb in any direction (like a climbing net), vault over the top. Any size: the grid repeats.',
  props: { width: N('Width (m)', 3, 1, 24, 0.5, 'Width'), height: N('Height (m)', 4, 1, 32, 0.5, 'Height') },
  buildMesh: (part, kit) => { const W = clamp(num(part, 'width', 3), 1, 24), H = clamp(num(part, 'height', 4), 1, 32); const g = kit.group(); const back = kit.box(W, H, 0.25, 0xe0a556); back.position.z = -0.1; g.add(back);
    const nx = Math.max(1, Math.round(W / 0.5)), ny = Math.max(1, Math.round(H / 0.5)); for (let i = 0; i <= nx; i++) { const b = kit.box(0.1, H, 0.18, 0xc98a3a); b.position.set(-W / 2 + (i * W) / nx, 0, 0.08); g.add(b); } for (let j = 0; j <= ny; j++) { const b = kit.box(W, 0.1, 0.18, 0xc98a3a); b.position.set(0, (j * H) / ny - 0.05, 0.08); g.add(b); } return g; },
  colliders: (part) => { const W = clamp(num(part, 'width', 3), 1, 24), H = clamp(num(part, 'height', 4), 1, 32); return [box(W, H, 0.3, [0, 0, -0.1]), { shape: 'box', offset: [0, 0, 0.2], half: [W / 2 + 0.05, 0.5], h: H, climb: 'net', standoff: 0.42, flags: { solid: false, sensor: true, climb: 'net' } }]; } });
const forkLadder = land({ id: 'crumb_fork_ladder', label: 'Fork Ladder', category: 'contraptions', size: [1, 5, 0.3], scaleMode: 'none', tags: ['climb', 'ladder', 'fork', 'vertical'],
  description: 'A giant fork leaning upright, its tines a ladder: climb up and down, jump off, vault over the top. Any length.',
  props: { length: N('Length (m)', 5, 1, 40, 0.5, 'Height of the ladder', { soft: [1, 16], hard: [1, 40] }) },
  buildMesh: (part, kit) => { const L = clamp(num(part, 'length', 5), 1, 40); const g = kit.group(); for (const x of [-0.4, 0.4]) { const r = kit.box(0.1, L, 0.1, C.steel); r.position.x = x; g.add(r); } g.add(kit.repeatAlong(() => kit.box(0.8, 0.06, 0.08, C.steelDark), L - 0.3, 0.3, { axis: 'y', counter: 'none', from: 0.15 })); for (const x of [-0.4, -0.13, 0.13, 0.4]) { const t = cylC(kit, 0.04, 0.05, 0.6, C.steel, 6); t.position.set(x, L + 0.3, 0); g.add(t); } return g; },
  colliders: (part) => { const L = clamp(num(part, 'length', 5), 1, 40); return [{ shape: 'box', offset: [0, 0, 0], half: [0.5, 0.5], h: L, climb: 'ladder', standoff: 0.42, flags: { solid: false, sensor: true, climb: 'ladder' } }]; } });

// ---------------------------------------------------------------- decor
const scatter = deco({ id: 'crumb_sprinkle_scatter', label: 'Sprinkle Scatter', size: [4, 0.1, 4], tags: ['sprinkles', 'scatter', 'confetti'],
  description: 'A scatter of colourful sprinkles over the floor. Scale it over any area: more sprinkles, never bigger ones.',
  buildMesh: (part, kit) => { const s = pscale(part); const n = clamp(Math.round(16 * s[0] * s[2]), 4, 600); const g = kit.group(); const lists = sprinkleCols.map(() => []);
    // little rounded-looking sticks: an 8-sided prism each, merged per colour (4 draw calls whatever the area)
    for (let i = 0; i < n; i++) { const geo = new THREE.CylinderGeometry(0.04, 0.04, 0.22, 6, 1); geo.rotateZ(Math.PI / 2); geo.scale(1 / s[0], 1 / s[1], 1 / s[2]); geo.rotateY(hash(i + 7) * 6.3); geo.translate((hash(i) - 0.5) * 3.9, (0.04 + (i % 7) * 0.006) / s[1], (hash(i + 99) - 0.5) * 3.9); lists[i % lists.length].push(geo); }
    lists.forEach((l, k) => { if (!l.length) return; const m = kit.mesh(mergeGeometries(l), sprinkleCols[k]); m.castShadow = false; g.add(m); l.forEach((x) => x.dispose()); }); return g; } });
const icingDrip = deco({ id: 'crumb_icing_drip', label: 'Icing Drip Trim', size: [4, 0.6, 0.3], scaleMode: 'none', tags: ['icing', 'trim', 'edge', 'drip'],
  description: 'A run of white icing drips to hang along the top edge of any block or ledge. Set its length; the drips repeat.',
  props: { length: N('Length (m)', 4, 0.5, 64, 0.5, 'Length of the trim'), color: { type: 'color', label: 'Icing colour', default: '#ffffff' } },
  buildMesh: (part, kit) => { const L = clamp(num(part, 'length', 4), 0.5, 64); const c = part.props?.color || '#ffffff'; const g = kit.group(); const top = kit.box(L, 0.1, 0.3, c); top.position.y = -0.05; g.add(top); g.add(kit.repeatAlong((i) => { const d = kit.blob(0.12, c, undefined, 1, 1.8 + hash(i) * 1.6, 0.7); d.position.set(0, -0.2 - hash(i) * 0.15, 0.1); return d; }, L, 0.35, { axis: 'x', counter: 'none' })); return g; } });
class JamPuddle extends Mech { step(dt, ctx) { const p = ctx.player; if (!p || p.dead || !p.vel) return; const l = this.playerLocal(); const s = this.scale || { x: 1, z: 1 }; if (l && Math.hypot(l.x, l.z) < 1.5 && Math.abs(l.y) < 0.3 / (s.y || 1)) { p.vel.x *= Math.max(0, 1 - dt * 5); p.vel.z *= Math.max(0, 1 - dt * 5); } } }
const jamPuddle = deco({ id: 'crumb_jam_puddle', label: 'Jam Puddle', size: [3, 0.06, 3], tags: ['jam', 'sticky', 'slow', 'puddle', 'hazard'],
  description: 'A sticky puddle of strawberry jam: anything walking through it slows to a crawl (jump across). Scale it to any size.',
  buildMesh: (part, kit) => { const g = kit.group(); const m = kit.cyl(1.5, 1.5, 0.05, kit.mat(C.jam, { transparent: true, opacity: 0.85 }), 28); m.castShadow = false; g.add(m); for (let i = 0; i < 4; i++) { const s = ball(kit, 0.12, 0xff6a80); s.position.set((hash(i) - 0.5) * 2, 0.04, (hash(i + 5) - 0.5) * 2); s.scale.y = 0.4; g.add(s); } return g; },
  create: (part, ctx) => new JamPuddle(part, ctx) });
const flourDrift = deco({ id: 'crumb_flour_drift', label: 'Flour Drift', size: [4, 1, 4], tags: ['flour', 'mound', 'soft', 'hill'],
  description: 'A soft drift of spilled flour: a gentle mound to walk over, with a puff of dust where you land.',
  buildMesh: (part, kit) => { const g = kit.group(); const pts = []; for (let i = 0; i <= 16; i++) { const r = i / 16; pts.push(new THREE.Vector2(Math.max(0.001, 2 * (1 - r)), (1 + Math.cos(Math.PI * (1 - r))) / 2)); } const d = kit.mesh(new THREE.LatheGeometry(pts, 32), 0xfbf8f2); g.add(d);
    for (let i = 0; i < 5; i++) { const p = ball(kit, 0.12, 0xffffff); const a = i * 2.4, rr = 0.6 + hash(i) * 0.9; p.position.set(Math.cos(a) * rr, (1 + Math.cos(Math.PI * rr / 2)) / 2 + 0.02, Math.sin(a) * rr); p.scale.y = 0.5; g.add(p); } return g; },
  colliders: () => [surface(4, 1, 4, (u, v) => { const r = Math.min(1, Math.hypot(u, v)); return (1 + Math.cos(Math.PI * r)) / 2; })] });
const lollipop = deco({ id: 'crumb_lollipop_tree', label: 'Lollipop Tree', size: [2, 4.5, 2], scaleMode: 'uniform', tags: ['tree', 'lollipop', 'candy', 'landmark'],
  description: 'A swirled lollipop planted like a tree: the kitchen\'s idea of a park.',
  buildMesh: (part, kit) => { const g = kit.group(); const st = kit.cyl(0.12, 0.12, 3, C.icing, 8); g.add(st); const head = cylC(kit, 1, 1, 0.4, C.pink, 28); head.rotation.x = Math.PI / 2; head.position.y = 3.6; g.add(head); for (let k = 1; k <= 3; k++) { const s = torusC(kit, k * 0.28, 0.07, [C.icing, C.jam, C.mint][k - 1]); s.scale.z = 0.5; s.position.set(0, 3.6, 0.24); g.add(s); const s2 = s.clone(); s2.position.z = -0.24; g.add(s2); } return g; },
  colliders: () => [cyl(0.15, 3)] });
class Flag extends Mech { step() { const f = this.object3D.getObjectByName('cloth'); if (f) f.rotation.y = Math.sin(this.t * 2.2) * 0.25; } }
const napkinFlag = deco({ id: 'crumb_napkin_flag', label: 'Napkin Flag', size: [1.4, 3, 0.2], scaleMode: 'uniform', tags: ['flag', 'napkin', 'marker', 'goal'],
  description: 'A gingham napkin on a toothpick: a waving marker for paths, checkpoints and summits.',
  buildMesh: (part, kit) => { const g = kit.group(); const p = kit.cyl(0.05, 0.05, 3, C.wood, 6); g.add(p); const cl = kit.group(); cl.name = 'cloth'; cl.position.y = 2.3; g.add(cl); for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) { const t = kit.box(0.4, 0.33, 0.02, (i + j) % 2 ? C.jam : C.porcelain); t.position.set(0.25 + i * 0.4, 0.17 + j * 0.33, 0); cl.add(t); } return g; },
  create: (part, ctx) => new Flag(part, ctx) });
const MAG_COLS = [C.jam, C.china, C.butter, C.mint, C.pink];
const magnets = deco({ id: 'crumb_fridge_magnets', label: 'Fridge Magnet Letters', size: [3, 0.8, 0.2], scaleMode: 'uniform', tags: ['text', 'sign', 'letters', 'magnet'],
  description: 'Chunky fridge-magnet letters spelling any short word: signs, room names, secret hints on a fridge door.',
  props: { text: { type: 'text', label: 'Text', default: 'YUM', tip: 'Up to 16 letters fit; longer text ends in a … magnet and is read in full with the interact key' }, ...signProps({ only: ['read', 'mustRead', 'readChannel'] }) },
  buildMesh: (part, kit) => { const full = String(part.props?.text ?? 'YUM').toUpperCase(); const t = full.length > 16 ? full.slice(0, 15).trimEnd() + '…' : full; const g = kit.group(); const n = Math.max(1, t.length); // fx_signs: past 16 letters the last magnet is "…" and the word can be read (was a silent cut)
    if (t !== full) g.userData.signRead = readInfo(part, { text: part.props?.text ?? '', info: { truncated: true }, bubbleY: 1.2, color: MAG_COLS[0], label: 'Fridge Magnets' });
    for (let i = 0; i < n; i++) { const ch = t[i]; if (ch === ' ') continue; const cv = typeof document !== 'undefined' ? document.createElement('canvas') : null; let mat = kit.mat(MAG_COLS[i % MAG_COLS.length]);
      if (cv) { cv.width = cv.height = 64; const c2 = cv.getContext('2d'); c2.fillStyle = '#' + MAG_COLS[i % MAG_COLS.length].toString(16).padStart(6, '0'); c2.fillRect(0, 0, 64, 64); c2.fillStyle = '#ffffff'; c2.font = 'bold 52px sans-serif'; c2.textAlign = 'center'; c2.textBaseline = 'middle'; c2.fillText(ch, 32, 36); const tex = new THREE.CanvasTexture(cv); mat = kit.decal ? kit.decal(new THREE.MeshLambertMaterial({ map: tex })) : new THREE.MeshLambertMaterial({ map: tex }); }
      const b = kit.box(0.55, 0.7, 0.15, MAG_COLS[i % MAG_COLS.length]); b.position.set((i - (n - 1) / 2) * 0.62, 0, (i % 2) * 0.03); b.rotation.z = (hash(i) - 0.5) * 0.3; g.add(b); const f = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.62), mat); f.position.set(0, 0.35, 0.095); b.add(f); }
    g.userData.fitSolids = 'replace'; return g; } });

// ---------------------------------------------------------------- universal shapes in crumb looks (~60, every style selectable)
export const SHAPES = makeShapeDefs({ prefix: 'crumb_shape_', style: 'crumb_sponge', styles: [...CRUMB_SOILS, ...ALL_STYLES], franchise: 'crumb', category: 'land' });
for (const d of SHAPES) d.tags = ['kitchen', ...(d.tags || [])];

export const LAND2 = [layerCake, swissRoll, baguette, pancakes, plateTower, spiceRack, cerealBox, recipeBook, fruitBowl, sugarWall, waffleWall, forkLadder, scatter, icingDrip, jamPuddle, flourDrift, lollipop, napkinFlag, magnets];
