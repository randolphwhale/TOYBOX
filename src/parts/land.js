import {sectionBudget,trimBox} from '../terrain/sectionDetail.js';
import {iceSurface} from '../gfx/ice.js';
import {lookout} from './lookout.js';
import {defineProjectile} from '../systems/api.js';
import {pipeDefs} from './glassPipes.js';
import {polygonDecor} from './polygonDecor.js';
import {terrainOrbit} from './orbitSettings.js';
import {tiles,corner,planetOf} from '../play/surfaceMoon.js';
import {planetSkin} from '../gfx/planetMesh.js';
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
// Stream D owns. Land parts: static terrain pieces, breakable bricks, decoration.
import * as THREE from 'three';
import { bladeSeed } from '../gfx/grassBlades.js';
import { terrainBlockMesh, coverDesign, earthDesign, lookOf, grassFacesOf } from '../gfx/terrainBlock.js';
import { SHAPES, LEAVES, PIVOT, TOP, girth } from '../successor/models/world/_foliage.js';
import { treeMesh, bushMesh, LEAVES_SLOT, TRUNK_SLOT } from '../gfx/foliage.js';
import { box, cyl, sensorCyl, ramp, quarterPipe, hill, arcBridge } from '../collision/shapes.js';
import { Entity } from '../play/Entity.js';
import { colorOf, scaleOf, P, burst, sound, toWorld } from '../gfx/partkit.js';
import { COLORS } from '../core/constants.js';
import { BrickEntity, brickDefs } from './bricks.js';
import curves from './land_curves.js';
import themes from './land_themes.js';

const H = (w, h, d) => [w, h, d];
const darker = (c, f = 0.86) => new THREE.Color(c).multiplyScalar(f).getHex();

// ground made of slippery ice: bare tops, or every top if the style says 'all' (gfx/terrainStyles)
const slippery = (part) => { const slick = lookOf(part.props?.style, part.props?.sides).slick; return slick === 'all' || (slick && !grassFacesOf(part.props?.grass ?? ['top']).includes('top')); };

// ---------- shared visual builders ----------
function soilBlock(kit, part, w, h, d, style) { return kit.group(kit.landBlock(w, h, d, style, { scale: scaleOf(part) })); }

function rampMesh(kit, part, w, h, d, style = 'grass') {
  const m = kit.soilMats(style);
  return kit.group(kit.terrain(kit.geo.wedge(w, h, d), { top: (x, z) => h * (z / d + 0.5), scale: scaleOf(part), topMat: m.top, sideMat: m.side }));
}

// ---------- plank bridge (planks dip under the player) ----------
class PlankBridgeEntity extends Entity {
  constructor(part, ctx) { super(part, ctx); this.planks = this.object3D.getObjectByName('planks')?.children || []; this.depth = 0; }
  update(dt, ctx) {
    const pl = ctx.player; let target = -999;
    if (pl?.pos && pl.grounded) {
      const dx = pl.pos.x - this.pos.x, dz = pl.pos.z - this.pos.z, c = Math.cos(this.yaw), s = Math.sin(this.yaw);
      const lx = (dx * c - dz * s) / this.scale.x, lz = (dx * s + dz * c) / this.scale.z;
      const half = 3; if (Math.abs(lx) < 1.1 && Math.abs(lz) < half + 0.2 && Math.abs(pl.pos.y - (this.pos.y + 0.3 * this.scale.y)) < 0.4) target = lz;
    }
    for (const p of this.planks) {
      const d = target < -100 ? 99 : Math.abs(p.position.z - target);
      const want = d < 1.6 ? -0.07 * (1 - d / 1.6) : 0;
      p.position.y += (p.userData.y0 + want - p.position.y) * Math.min(1, dt * 14);
    }
  }
}

// ---------- jelly bouncer (squash on bounce) ----------
class JellyEntity extends Entity {
  constructor(part, ctx) { super(part, ctx); this.jelly = this.object3D.getObjectByName('jelly'); this.t = 0; this.wob = 0; }
  update(dt) {
    this.t += dt; this.wob *= Math.exp(-dt * 5);
    if (this.jelly) { const s = Math.sin(this.t * 22) * this.wob; this.jelly.scale.set(1 + s * 0.25, 1 - s * 0.4 + Math.sin(this.t * 2.5) * 0.02, 1 + s * 0.25); }
  }
  onPlayerContact(player, contact, ctx) {
    if (contact?.kind === 'ground' && this.wob < 0.4) { this.wob = 1; sound(ctx, 'spring', { pitch: 1.2, pos: toWorld(this, 0, 1, 0) }); burst(ctx, 'ring', toWorld(this, 0, 1.1, 0), { color: 0xff9ad5, size: 1.4 }); }
  }
}

// cloud platform gently drifts visually
class FloatyEntity extends Entity {
  constructor(part, ctx) { super(part, ctx); this.n = this.object3D.children[0]; this.t = Math.random() * 6; }
  update(dt) { this.t += dt; if (this.n) { const k=Math.max(1,this.scale.x,this.scale.y,this.scale.z),p=this.part.props||{};this.n.position.y = Math.sin(this.t * 1.7) * (p.sway??.04)/k; this.n.rotation.y = Math.sin(this.t * 0.6) * .5*(p.sway??.04)/k; } }
}

// The legacy tree, for old levels and the legacy library. The pine and the palm come back in styles of their own: winter and desert.
function oldTree(kit, variant) {
  const g = kit.group();
  if (variant !== 'pine' && variant !== 'palm') {
    g.add(kit.cyl(0.24, 0.32, 2.0, 'wood', 10));
    g.add(kit.at(kit.cyl(0.1, 0.1, 0.6, 'wood', 6), 0.3, 1.2, 0, 0, 0, -0.8));
    g.add(kit.at(kit.leafBall(1.1, 0x4cc85a), 0, 1.6, 0));
    g.add(kit.at(kit.leafBall(0.65, 0x5ad66a), 0.7, 2.2, 0.35));
    g.add(kit.at(kit.leafBall(0.6, 0x45b850), -0.65, 2.0, -0.3));
    for (const [x, y, z] of [[0.6, 2.6, 0.75], [-0.5, 2.4, 0.85], [0.1, 3.4, 0.6]]) g.add(kit.at(kit.sphere(0.1, 'red'), x, y, z));
    return g;
  }
  if (variant === 'pine') {
    g.add(kit.cyl(0.22, 0.3, 1.2, 'woodDark', 10));
    const levels = [[1.25, 1.4, 0.8], [1.0, 1.3, 1.6], [0.72, 1.2, 2.35], [0.45, 1.0, 3.0]];
    for (const [r, h, y] of levels) g.add(kit.at(kit.cone(r, h, 0x2fa354, 9), 0, y, 0));
    return g;
  }
  const trunk = kit.group(); for (let i = 0; i < 6; i++) trunk.add(kit.at(kit.cyl(0.16, 0.2, 0.55, i % 2 ? 'wood' : 'woodDark', 8), Math.sin(i * 0.35) * 0.25, i * 0.52, 0));
  g.add(trunk);
  for (let i = 0; i < 6; i++) { const leaf = kit.box(0.5, 0.08, 1.6, 0x3fbf4f); const p = kit.group(leaf); leaf.position.z = 0.8; p.position.set(0.25, 3.05, 0); p.rotation.set(0.35, (i / 6) * Math.PI * 2, 0, 'YXZ'); g.add(p); }
  g.add(kit.at(kit.sphere(0.22, 'woodDark'), 0.25, 2.8, 0));
  return g;
}
const treeHeight = (part) => Math.min(24, Math.max(4, +P(part).height || 4));
const LOOKS = [{ key: 'shape', label: 'Shape', options: [['tiers', 'Tiers'], ['cloud', 'Cloud'], ['bell', 'Bell']] }, { key: 'leaves', label: 'Leaves', options: [['clumps', 'Clumps'], ['smooth', 'Smooth']], tip: 'Clumps: big hanging leaves. Smooth: soft rounded masses.' }];
const LOOK_PROPS = { shape: { type: 'select', hidden: true, options: SHAPES, default: 'tiers' }, leaves: { type: 'select', hidden: true, options: LEAVES, default: 'clumps' } }; // edited in Appearance

const isPlanet = (part) => !!planetOf({ planetKind: 'block', size: [8, 1, 8] }, part);
const leafColour = (part) => (/^#[0-9a-f]{6}$/i.test(part.props?.$look?.palette?.leaves || '') ? part.props.$look.palette.leaves : LEAVES_SLOT.design(part));
const land = [
  ...[['seed',18,1,0,0x83ef66],['arc',15,12,0,0xffae35],['disc',17,0,3,0x6eeafa]].map(([k,speed,gravity,bounce,color])=>defineProjectile({
    id:'borrow_'+k,label:'Borrowed '+k,speed,gravity,bounce,color,radius:.17,life:1.8,trail:'sparkle',
    hit:{kind:'shot',damage:1,knock:6},buildMesh:kit=>kit.group(kit.sphere(.17,color))
  })),
  ...lookout,
  polygonDecor,
  ...pipeDefs,
  {
    id: 'grass_block', repeatMesh: true, category: 'land', label: 'Grass Block', description: 'Chunky grassy ground block', size: H(2, 1, 2), scaleMode: 'xyz', props: {},
    buildMesh: (part, kit) => soilBlock(kit, part, 2, 1, 2, 'grass'),
    colliders: () => [box(2, 1, 2)],
  },
  { // legacy: the Build 42 slab. The remade one is terrain_block (systems/pieceEra.js)
    id: 'ground_slab', repeatMesh: true, category: 'land', label: 'Big Ground', description: 'Large 8x8 grassy slab for quick ground', size: H(8, 1, 8), scaleMode: 'xyz', props: {},
    buildMesh: (part, kit) => soilBlock(kit, part, 8, 1, 8, 'grass'),
    colliders: () => [box(8, 1, 8)],
  },
  {
    id: 'terrain_block', repeatMesh: true, category: 'land', label: 'Terrain Block', description: 'Resizable ground block: soft corners and an overhanging grass lip that stay the same size however big you make it', size: H(8, 1, 8), scaleMode: 'xyz',
    // sides and grass are edited in the Appearance and Terrain sections (editor/appearance.js, editor/terrainFaces.js), not as rows
    props: { sides: { type: 'select', hidden: true, options: ['v2', 'v1'], default: 'v2' }, grass: { type: 'faces', hidden: true, default: ['top'] }, join: { type: 'select', hidden: true, options: ['on', 'off'], default: 'on' } },
    // Appearance: one-of options shown as a two-word toggle, and palette colours (the look's subtle variation follows each)
    appearanceOptions: [{ key: 'sides', label: 'Sides', options: [['v2', 'Stepped'], ['v1', 'Strata']], tip: 'Stepped: chunky stepped layers. Strata: soft painted bands.' },
      { key: 'join', label: 'Touching terrain', options: [['on', 'Join'], ['off', 'Separate']], tip: 'Join: blocks that touch and look the same are drawn as one shape. Separate: this block keeps its own edges. Only the look changes.' }],
    palette: [{ key: 'grass', label: 'Grass', design: coverDesign }, { key: 'earth', label: 'Earth', design: (part) => earthDesign(part, P(part).sides === 'v1' ? 'v1' : 'v2') }],
    grassFaces: true, joins: true, // terrain/joins.js: touching blocks that look the same are drawn as one
    // successor terrain block (gfx/terrainBlock.js): built at world size, so corners, lip and texture never stretch
    buildMesh: (part, kit, joined) => { const s = scaleOf(part), pr = part.props || {}; return terrainBlockMesh(8 * s[0], 1 * s[1], 8 * s[2], { style: pr.style, sides: P(part).sides || 'v2', scale: s, palette: pr.$look?.palette, grass: pr.grass, crisp: isPlanet(part) || !!pr.surfaceMoon, // a thin or sectioned block stays an ordinary one, whatever its planet setting says
      tufts: Math.ceil(700 / Math.min(16, Math.max(1, Math.floor(+pr.sectionCount || 1)))), seed: bladeSeed(part.id) % 8, joined }); },
    // a run of sections in a style that asks for it (row: true) is drawn as one piece of land, so that its stones or posts never meet in a seam
    buildSections(part, at, kit) { const s = scaleOf(part), pr = part.props || {}; if (!lookOf(pr.style, P(part).sides).row) return null; const faces = grassFacesOf(pr.grass ?? ['top']);
      return terrainBlockMesh(8 * s[0], s[1], 8 * s[2], { style: pr.style, sides: P(part).sides || 'v2', scale: s, palette: pr.$look?.palette, tufts: 700, seed: bladeSeed(part.id) % 8, joined: at.map((o) => { const p = o.map((v, k) => v * s[k]); return { lo: [p[0] - 4 * s[0], p[1], p[2] - 4 * s[2]], hi: [p[0] + 4 * s[0], p[1] + s[1], p[2] + 4 * s[2]], faces }; }) }); },
    meshVariant: (part) => bladeSeed(part.id) % 8, // equal blocks share one built mesh: eight scatters of grass blades between them
    colliders: (part) => [box(8, 1, 8, [0, 0, 0], slippery(part) ? { ice: true } : undefined)],
  },
  {
    id: 'block', repeatMesh: true, category: 'land', label: 'Toy Block', description: 'Solid block in any colour', size: H(2, 1, 2), scaleMode: 'xyz',
    props: { color: { type: 'color', label: 'Colour', default: '#b9c2cf' }, pattern: { type: 'select', label: 'Pattern', options: ['checker', 'stone', 'metal', 'dots'], default: 'checker' } },
    buildMesh: (part, kit) => {
      const c = colorOf(P(part).color, COLORS.stone); const pat = P(part).pattern ?? 'checker';
      const tile = pat === 'checker' ? 2 : 1;
      return kit.group(kit.terrain(kit.geo.rounded(2, 1, 2, 0.1, scaleOf(part)), { top: 1, scale: scaleOf(part), topMat: kit.texMat(pat, c), sideMat: kit.texMat(pat, darker(c, 0.92), { ao: 0.32 }), topTile: tile, sideTile: tile, vTile: tile, isTop: (n) => n.y > 0.6 }));
    },
    colliders: () => [box(2, 1, 2)],
  },
  {
    id: 'sand_block', repeatMesh: true, category: 'land', label: 'Sand Block', description: 'Sandy beach block', size: H(2, 1, 2), scaleMode: 'xyz', props: {},
    buildMesh: (part, kit) => soilBlock(kit, part, 2, 1, 2, 'sand'), colliders: () => [box(2, 1, 2)],
  },
  {
    id: 'snow_block', repeatMesh: true, category: 'land', label: 'Snow Block', description: 'Snowy block with icy rock', size: H(2, 1, 2), scaleMode: 'xyz', props: {},
    buildMesh: (part, kit) => soilBlock(kit, part, 2, 1, 2, 'snow'), colliders: () => [box(2, 1, 2)],
  },
  ...brickDefs,
  { // legacy: the Build 42 brick. The remade one is brick_block (parts/bricks.js)
    id: 'brick', category: 'land', inside: { when: ['broken', 'bumped'] }, label: 'Brick', description: 'Breaks on ground pound, shells, explosions (or a grown head bonk)', size: H(1, 1, 1), scaleMode: 'none', props: {},
    buildMesh: (part, kit) => { const b = kit.mesh(kit.geo.rounded(1, 1, 1, 0.06), kit.texMat('brick', COLORS.brick)); b.name = 'body'; return kit.group(b); },
    colliders: () => [box(1, 1, 1, [0, 0, 0], { tag: 'brick' })],
    create: (part, ctx) => new BrickEntity(part, ctx),
  },
  {
    id: 'ice_block', category: 'land', label: 'Ice Block', description: 'Slippery ice', size: H(2, 1, 2), scaleMode: 'xyz', props: {},
    buildMesh: (part, kit) => {
      const g = kit.group();
      const sc = scaleOf(part), k = Math.min(...sc) || 1;
      g.add(kit.tiled(kit.geo.rounded(2, 1, 2, 0.14, sc), kit.texMat('ice', 0xbfeaff, iceSurface(0.9)), { scale: sc, tile: 1 }));
      // A transparent repeat layer on the flat top. The inset follows
      // the world radius and the UVs counter both scale axes independently.
      const inset=Math.min(.14,.6*k);
      const w=2-2*inset/sc[0],d=2-2*inset/sc[2];
      const geo=new THREE.PlaneGeometry(w,d).rotateX(-Math.PI/2);
      const uv=geo.attributes.uv;
      for(let i=0;i<uv.count;i++)uv.setXY(i,
        .25+(uv.getX(i)-.5)*w*sc[0]/4.4,
        .75+(uv.getY(i)-.5)*d*sc[2]/4.4);
      geo.userData.worldUV=true;
      const map=kit.tex('iceGlints');
      if(map){
        const gl=kit.texMat('iceGlints',0xffffff,{emissive:0xffffff,opacity:.7,transparent:true,depthWrite:false,layer:1,rim:false});
        gl.userData.decal=true;
        const frost=kit.shadowless(new THREE.Mesh(geo,gl));
        frost.name='iceGlints'; frost.position.y=1+.002/sc[1];frost.renderOrder=1;
        g.add(frost);
      }
      return g;
    },
    colliders: () => [box(2, 1, 2, [0, 0, 0], { ice: true })],
  },
  {
    id: 'ramp', category: 'land', label: 'Ramp', description: 'Gentle grassy slope rising toward the front', size: H(2, 1, 2), scaleMode: 'xyz', props: {},
    buildMesh: (part, kit) => rampMesh(kit, part, 2, 1, 2), colliders: () => [ramp(2, 1, 2)],
  },
  {
    id: 'ramp_steep', category: 'land', label: 'Steep Ramp', description: '45 degree slope', size: H(2, 2, 2), scaleMode: 'xyz', props: {},
    buildMesh: (part, kit) => rampMesh(kit, part, 2, 2, 2), colliders: () => [ramp(2, 2, 2)],
  },
  {
    id: 'quarter_pipe', category: 'land', label: 'Quarter Pipe', description: 'Curved ramp that launches you up', size: H(2, 2, 2), scaleMode: 'xyz', props: {},
    buildMesh: (part, kit) => {
      const m = kit.soilMats('stone');
      return kit.group(kit.terrain(kit.geo.quarterPipe(2, 2, 2), { top: (x, z) => { const t = Math.min(1, (z + 1) / 2); return 2 * (1 - Math.sqrt(Math.max(0, 1 - t * t))); }, scale: scaleOf(part),
        topMat: kit.texMat('checker', 0x7fd0ff), sideMat: m.side, topTile: 1, sideTile: 1, vTile: 1, isTop: (n) => Math.abs(n.x) < 0.5 && n.y > -0.5 && n.z < 0.9 }));
    },
    colliders: () => [quarterPipe(2, 2, 2, [0, 0, 0], { quarterPipe: true })],
  },
  {
    id: 'arc_bridge', category: 'land', label: 'Arch Bridge', description: 'Curved stone bridge along Z', size: H(2, 2, 8), scaleMode: 'xyz', props: {},
    buildMesh: (part, kit) => kit.group(kit.terrain(kit.geo.arch(2, 2, 8, 0.4), { top: (x, z) => 2 * Math.cos((z / 4) * Math.PI / 2), scale: scaleOf(part),
      topMat: kit.texMat('planks', COLORS.wood), sideMat: kit.texMat('stone', 0xc9ced8, { ao: 0.3 }), topTile: 1, sideTile: 1, vTile: 1, isTop: (n) => n.y > 0.25 })),
    colliders: () => [arcBridge(2, 2, 8, 0.4)],
  },
  {
    id: 'hill', category: 'land', label: 'Hill', description: 'Smooth rolling grassy hill', size: H(6, 2, 6), scaleMode: 'xyz', props: {},
    buildMesh: (part, kit) => {
      const geo = new THREE.PlaneGeometry(6, 6, 64, 64); geo.rotateX(-Math.PI / 2);
      const top = (x, z) => { const r = Math.min(1, Math.hypot(x / 3, z / 3)); return 2 * (0.5 + 0.5 * Math.cos(Math.PI * r)); };
      const p = geo.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, top(p.getX(i), p.getZ(i)));
      geo.computeVertexNormals();
      const m = kit.soilMats('grass');
      return kit.group(kit.terrain(geo, { top, scale: scaleOf(part), topMat: m.top, sideMat: m.side, topThreshold: 0.55 }));
    },
    colliders: () => [hill(6, 2, 6)],
  },
  {
    id: 'cylinder', category: 'land', label: 'Round Pillar', description: 'Round grassy column', size: H(2, 2, 2), scaleMode: 'radial', props: {},
    buildMesh: (part, kit) => { const m = kit.soilMats('grass'); return kit.group(kit.terrain(lift(new THREE.CylinderGeometry(1, 1, 2, 28), 2), { top: 2, scale: scaleOf(part), topMat: m.top, sideMat: m.side, radialU: true })); },
    colliders: () => [cyl(1, 2)],
  },
  {
    id: 'disc_platform', category: 'land', label: 'Disc Platform', description: 'Thin round floating platform', size: H(3, 0.5, 3), scaleMode: 'radial',
    props: { color: { type: 'color', label: 'Colour', default: '#2ec4b6' } },
    buildMesh: (part, kit) => {
      const c = colorOf(P(part).color, COLORS.teal); const g = kit.group();
      g.add(kit.mesh(lift(new THREE.CylinderGeometry(1.5,1.35,.4,32,1,true),.4),darker(c,.8)),kit.at(kit.mesh(new THREE.CircleGeometry(1.35,32),darker(c,.8)),0,0,0,Math.PI/2));
      g.add(kit.trim(kit.at(kit.tiled(lift(new THREE.CylinderGeometry(1.5, 1.5, 0.1, 32), 0.1), kit.texMat('checker', c), { scale: scaleOf(part), tile: 2, mode: 'cyl' }), 0, 0.4, 0))); // V2-11: the deck wins where the flared body meets it (stretched wide the two nearly coincide)
      g.add(kit.at(kit.cone(0.5, 0.4, darker(c, 0.7), 16), 0, 0, 0, 0, Math.PI));
      g.userData.fitSolids = 'replace'; return g;
    },
    colliders: () => [cyl(1.5, 0.5)],
  },
  {
    id: 'plank_bridge', category: 'land', label: 'Plank Bridge', description: 'Wobbly wooden bridge along Z', size: H(2, 0.3, 6), scaleMode: 'xyz', props: {},
    buildMesh: (part, kit) => {
      const g = kit.group(); const planks = kit.group(); planks.name = 'planks';
      // planks keep their 0.5 m pitch when the bridge is stretched (more planks, never fat ones)
      const sz = scaleOf(part)[2]; const n = kit.repeatCount(6 * sz, 0.5);
      for (let i = 0; i < n; i++) { const z = -3 + (6 * (i + 0.5)) / n; const p = kit.box(1.9, 0.18, 0.42 / sz, i % 2 ? COLORS.wood : 0xc08850); p.position.set(0, 0.12 + (i % 3) * 0.004, z); p.rotation.y = (((i * 37) % 7 - 3) * 0.008) / Math.max(1, sz); p.userData.y0 = p.position.y; planks.add(p); }
      g.add(planks);
      for (const x of [-0.6, 0.6]) g.add(kit.at(kit.box(0.12, 0.12, 6, COLORS.woodDark), x, 0, 0));
      const np = kit.repeatCount(6 * sz, 3) + 1; // posts every ~3 m
      // long bridges: low-poly posts so a 64x stretch stays far inside the triangle budget
      const lo = np > 12; const knob = () => (lo ? kit.mesh(new THREE.SphereGeometry(0.12, 6, 4).translate(0, 0.12, 0), 'woodDark') : kit.sphere(0.12, 'woodDark'));
      for (let i = 0; i < np; i++) for (const x of [-1, 1]) { const z = -2.9 + (5.8 * i) / (np - 1); const post = kit.group(kit.cyl(0.09, 0.11, 1.1, 'woodDark', lo ? 6 : 8), kit.at(knob(), 0, 1.05, 0)); post.position.set(x, 0, z); post.scale.z = 1 / sz; g.add(post); }
      for (const x of [-1, 1]) {
        const pts = []; for (let i = 0; i <= 12; i++) { const z = -2.9 + (i / 12) * 5.8; pts.push(new THREE.Vector3(x, 1.0 - 0.25 * Math.sin((i / 12) * Math.PI), z)); }
        g.add(kit.mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.035, 5), 0xe8d6a8));
      }
      return g;
    },
    colliders: part => {
      const sz=scaleOf(part)[2], n=Math.max(2,Math.round(2*sz)+1);
      return [box(1.9,.30,6), ...[-1,1].flatMap(x=>Array.from({length:12},(_,i)=>
        box(.07,.08,.49,[x,.96-.25*Math.sin((i+.5)/12*Math.PI),-2.9+5.8*(i+.5)/12]))), ...[-1,1].flatMap(x=>Array.from({length:n},(_,i)=>
        box(.2,1.26,.2/sz,[x,0,-2.9+5.8*i/(n-1)])))];
    },
    create: (part, ctx) => new PlankBridgeEntity(part, ctx),
  },
  {
    id: 'oneway_platform', category: 'land', label: 'Jump-Through', description: 'Platform you can jump up through from below', size: H(3, 0.3, 2), scaleMode: 'xyz', props: {arrows:{type:'bool',label:'Arrow markings',default:true},rimColor:{type:'color',label:'Border',default:0xf08a24}},
    buildMesh: (part, kit) => {
      const g = kit.group(kit.at(kit.roundedBox(3, .20, 2, Math.min(.07,.07/(part.scale?.[1]||1)), 0xffc94a),0,.10,0));
      g.add(kit.at(kit.roundedBox(3.04, 0.1, 2.04, 0.04, part.props?.rimColor??0xf08a24), 0, 0, 0));
      if(part.props?.arrows!==false)for (const x of [-0.9, 0, 0.9]) { const s = new THREE.Shape(); s.moveTo(-0.22, -0.12); s.lineTo(0, 0.12); s.lineTo(0.22, -0.12); s.lineTo(0.12, -0.12); s.lineTo(0, 0.0); s.lineTo(-0.12, -0.12); s.closePath(); const m = new THREE.Mesh(new THREE.ShapeGeometry(s), kit.glow(0xffffff, { opacity: 0.85 })); m.rotation.x = -Math.PI / 2; m.position.set(x, 0.31, 0); g.add(m); }
      return g;
    },
    colliders: () => [box(3, 0.3, 2, [0, 0, 0], { oneWay: true })],
  },
  {
    id: 'cloud_platform', category: 'land', label: 'Cloud', description: 'Puffy cloud you can jump up through', size: H(3, 0.6, 2), scaleMode: 'xyz', props: {sway:{type:'number',label:'Sway',default:.04,min:0,max:.1,step:.01}},
    buildMesh: (part, kit) => {
      const g = kit.group(); const c = kit.group(); g.add(c);
      c.add(kit.at(kit.roundedBox(2.9,.55,1.9,Math.min(.15,.15/(part.scale?.[1]||1)), 'cloud'), 0, 0.05, 0));
      for (const [x, z, r] of [[-1, 0.3, 0.45], [-0.3, -0.4, 0.5], [0.5, 0.35, 0.5], [1.1, -0.2, 0.4], [0, 0.1, 0.55]]) c.add(kit.at(kit.blob(r, 'cloud', undefined, 1, Math.min(.6,(.5+.075/(part.scale?.[1]||1))/(2*r)), 1), x, 0.1, z));
      return g;
    },
    colliders: () => [box(2.85, 0.6, 1.85, [0, 0, 0], { oneWay: true })],
    create: (part, ctx) => new FloatyEntity(part, ctx),
  },
  {
    id: 'stairs', category: 'land', label: 'Stairs', description: 'Steps rising toward the front; stretch it taller and it adds steps (about 25 cm each)', size: H(2, 2, 2), scaleMode: 'xyz', props: {},
    buildMesh: (part, kit) => {
      const sc = scaleOf(part); const n = stairCount(part);
      const s = new THREE.Shape(); s.moveTo(-1, 0);
      for (let i = 0; i < n; i++) { s.lineTo(-1 + (2 * i) / n, (2 * (i + 1)) / n); s.lineTo(-1 + (2 * (i + 1)) / n, (2 * (i + 1)) / n); }
      s.lineTo(1, 0); s.closePath();
      const geo = new THREE.ExtrudeGeometry(s, { depth: 2, bevelEnabled: false }); geo.rotateY(-Math.PI / 2); geo.translate(1, 0, 0);
      return kit.group(kit.terrain(geo, { top: (x, z) => (2 * Math.min(n, Math.floor(((z + 1) / 2) * n + 1e-6) + 1)) / n, scale: sc, topMat: kit.texMat('stone', 0xd7dce4), sideMat: kit.texMat('stone', 0xb7bfcb, { ao: 0.3 }), topTile: 1, sideTile: 1, vTile: 1 }));
    },
    colliders: (part) => { const n = stairCount(part); return Array.from({ length: n }, (_, i) => box(2, (2 * (i + 1)) / n, 2 / n, [0, 0, -1 + (2 * (i + 0.5)) / n])); },
  },
  {
    id: 'pillar', category: 'land', label: 'Stone Pillar', description: 'Tall column with caps', size: H(1, 4, 1), scaleMode: 'xyz', props: {},
    buildMesh: (part, kit) => {
      const g = kit.group();
      g.add(kit.roundedBox(1, 0.35, 1, 0.06, 0xc9ced8));
      g.add(kit.at(kit.terrain(lift(new THREE.CylinderGeometry(0.38, 0.4, 3.3, 12), 3.3), { top: 3.3, scale: scaleOf(part), topMat: kit.mat(0xe0e4ea), sideMat: kit.texMat('stone', 0xe0e4ea), sideTile: 1, vTile: 1, radialU: true }), 0, 0.35, 0));
      g.add(kit.at(kit.roundedBox(1, 0.35, 1, 0.06, 0xc9ced8), 0, 3.65, 0));
      return g;
    },
    colliders: () => [box(1, 4, 1)],
  },
  {
    id: 'tower', category: 'land', label: 'Round Tower', description: 'Brick tower with a walkable top', size: H(4, 6, 4), scaleMode: 'radial', props: {},
    buildMesh: (part, kit) => {
      const g = kit.group(); const sc = scaleOf(part);
      const body = new THREE.CylinderGeometry(2, 2.1, 5.6, 28, 1, false); lift(body, 5.6);
      g.add(kit.terrain(body, { top: 5.6, scale: sc, topMat: kit.texMat('stone', 0xd7dce4), sideMat: kit.texMat('brick', 0xe3a07a, { ao: 0.3 }), topTile: 1, sideTile: 1, vTile: 1, radialU: true }));
      const nm = towerMerlons(part), k = sc[0], budget=sectionBudget(part);
      // Allocate the outer lip after reserving a complete ring of teeth
      // and the three front ornaments. The edge remains a closed torus.
      const toothBudget=Math.min(nm>24?12:300,(budget-112-324-12*32)/nm);
      const toothTris=toothBudget>=300?300:toothBudget>=108?108:12;
      const frontBudget=Math.min(300,(budget-112-toothTris*nm-12*32)/3);
      const spare=budget-112-toothTris*nm-3*(frontBudget>=300?300:108);
      const lipSegments=Math.max(32,Math.min(Math.floor(spare/12),256,Math.round(32*k)));
      for (let i = 0; i < nm; i++) { const a = (i / nm) * Math.PI * 2; const mm = kit.at(trimBox(kit,toothBudget,0.7,0.52,0.45,0.06,0xd98a62), Math.sin(a) * (2 - 0.2 / k), 5.58, Math.cos(a) * (2 - 0.2 / k), a); mm.scale.set(1 / k, 1, 1 / k); g.add(mm); } // merlons sunk 2 cm into the roof: no coplanar bottom
      { // stone lip ring: the tube keeps a 12 cm round section in world metres under the radial scale (was a 2 m flat band at 16x)
        const tg = new THREE.TorusGeometry(2.05, 0.12, 6, lipSegments).rotateX(Math.PI / 2); const tp = tg.attributes.position;
        for (let i = 0; i < tp.count; i++) { const x = tp.getX(i), z = tp.getZ(i), r = Math.hypot(x, z) || 1, nr = 2.05 + (r - 2.05) / k; tp.setXYZ(i, (x * nr) / r, tp.getY(i), (z * nr) / r); }
        tg.computeVertexNormals(); g.add(kit.at(kit.mesh(tg, 0xc9ced8), 0, 5.55, 0)); }
      const door = trimBox(kit,frontBudget,1,1.6,.3,.12,0x6b4426); door.position.set(0, 0, 1.97); g.add(door);
      for (const y of [2.5, 4.0]) { const w = trimBox(kit,frontBudget,.4,.6,.2,.08,0x2a3350); w.position.set(0, y, 2.02); g.add(w); }
      return g;
    },
    colliders: (part) => { const nm = towerMerlons(part), k = scaleOf(part)[0]; return [cyl(2, 5.6), ...Array.from({ length: nm }, (_, i) => { const a = (i / nm) * Math.PI * 2; return box(0.45 / k, 0.5, 0.45 / k, [Math.sin(a) * (2 - 0.2 / k), 5.6, Math.cos(a) * (2 - 0.2 / k)]); })]; },
  },
  {
    id: 'jelly_bouncer', category: 'land', label: 'Jelly Bouncer', description: 'Wobbly jelly dome that bounces you high', size: H(2, 1.3, 2), scaleMode: 'none',
    props: { power: { type: 'number', label: 'Bounce', default: 22, min: 12, max: 36, step: 1 } },
    buildMesh: (part, kit) => {
      const g = kit.group(kit.cyl(1.0, 0.85, 0.45, 0xe07a4a, 24));
      g.add(kit.at(kit.mesh(new THREE.TorusGeometry(1.0, 0.09, 8, 32).rotateX(Math.PI / 2), 0xf0956a), 0, 0.45, 0));
      const jelly = kit.group(); jelly.name = 'jelly'; jelly.position.y = 0.45;
      const dome = new THREE.SphereGeometry(0.95, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2); dome.scale(1, 0.85, 1);
      jelly.add(kit.mesh(dome, kit.mat(0x3fe0c5, { transparent: true, opacity: 0.82, depthWrite: true, emissive: 0x0a3a34 })));
      for (const [x, y, z, r] of [[0.25, 0.3, 0.3, 0.12], [-0.35, 0.22, 0.1, 0.09], [0.05, 0.45, -0.25, 0.1], [-0.1, 0.15, 0.5, 0.07]]) jelly.add(kit.at(kit.sphere(r, kit.glow(0xc8fff4, { opacity: 0.8 })), x, y, z));
      const hl = kit.blob(0.18, kit.glow(0xffffff, { opacity: 0.75 }), undefined, 1.4, 0.35, 0.7); hl.position.set(-0.3, 0.62, 0.35); hl.rotation.set(-0.5, 0.6, 0.4); jelly.add(hl);
      g.add(jelly);
      return g;
    },
    colliders: (part) => [cyl(1, 1.27, [0, 0, 0], { bouncy: P(part).power ?? 22 })],
    create: (part, ctx) => new JellyEntity(part, ctx),
  },
  {
    id: 'rock', category: 'land', inside: { when: ['hit'] }, label: 'Boulder', description: 'A chunky boulder to scatter, stack or climb; stretch it into cliffs and outcrops', size: H(2, 1.2, 2), scaleMode: 'xyz', props: {},
    buildMesh: (part, kit) => {
      const geo = new THREE.DodecahedronGeometry(1, 0); geo.scale(1, 0.62, 0.95); geo.computeBoundingBox(); geo.translate(0, -geo.boundingBox.min.y - 0.05, 0);
      const flat = geo.index ? geo.toNonIndexed() : geo; flat.computeVertexNormals();
      const g = kit.group(kit.mesh(flat, 0xa9b1bd)); g.add(kit.at(kit.blob(0.35, 0x8d96a3, undefined, 1, 0.6, 1), 0.9, 0, 0.5));
      return g;
    },
    colliders: () => [cyl(0.95, 1.1)],
  },
  {
    id: 'fence', category: 'land', inside: { when: ['hit'] }, label: 'Fence', description: 'Wooden picket fence (2 m)', size: H(2, 1, 0.3), scaleMode: 'xyz', props: {},
    buildMesh: (part, kit) => {
      const g = kit.group(); const sc = scaleOf(part);
      const n=kit.repeatCount(2*sc[0],.6), each=(sectionBudget(part)-600)/n;
      // At very high counts the post and its cap share one outline, with
      // no hidden top or cap base. Keep every picket in all four layouts.
      const pale=0xfff3dc;
      const picket=()=>{
        if (each<20) return kit.mesh(picketGeo(),pale);
        const post=trimBox(kit,n>48?12:each-8,.2,.9,.12,.04,pale);
        const cap=new THREE.ConeGeometry(.14,.2,4).rotateY(Math.PI/4).translate(0,.1,0);
        return kit.group(post,kit.at(kit.mesh(cap,pale),0,.9,0));
      };
      g.add(kit.repeatAlong(picket,2*sc[0],.6,{axis:'x',scale:sc}));
      for (const y of [0.25, 0.65]) g.add(kit.at(kit.roundedBox(2, 0.12, 0.08, 0.03, 0xe8cfa6), 0, y, -0.09));
      return g;
    },
    colliders: () => [box(2, 1, 0.3)],
  },
  {
    // legacy (systems/pieceEra.js): the look and size of old levels. Its leaves let everything through, like all leaves
    id: 'tree', category: 'land', inside: { when: ['leaves', 'hit'] }, label: 'Tree', description: 'Leafy tree. Its leaves let everything through', size: H(2.4, 4, 2.4), scaleMode: 'uniform',
    props: { variant: { type: 'select', label: 'Kind', options: ['round', 'pine', 'palm'], default: 'round' } }, foliage: () => '#4cc85a',
    buildMesh: (part, kit) => oldTree(kit, P(part).variant),
    colliders: (part) => {
      const v = P(part).variant;
      if (v === 'pine') return [cyl(0.3, 1.2), sensorCyl(0.9, 2.4, [0, 1.2, 0], { foliage: true })];
      if (v === 'palm') return [cyl(0.25, 3.0), sensorCyl(1.0, 0.4, [0.25, 2.8, 0], { foliage: true })];
      return [cyl(0.3, 2.0), sensorCyl(1.0, 2.0, [0, 1.65, 0], { foliage: true })];
    },
  },
  {
    id: 'bush', category: 'land', inside: { when: ['leaves', 'hit'] }, label: 'Bush', description: 'Round shrub (decoration, walk through)', size: H(1.6, 1.1, 1.6), scaleMode: 'uniform', props: {}, foliage: () => '#4cc85a',
    colliders: () => [sensorCyl(0.7, 0.8, [0, 0, 0], { foliage: true })],
    buildMesh: (part, kit) => kit.group(kit.leafBall(0.6, 0x4cc85a), kit.at(kit.leafBall(0.45, 0x5ad66a), 0.45, 0, 0.2), kit.at(kit.leafBall(0.42, 0x45b850), -0.45, 0, -0.1), kit.at(kit.sphere(0.08, 'pink'), 0.2, 1.05, 0.45), kit.at(kit.sphere(0.08, 'yellow'), -0.4, 0.75, 0.35)),
  },
  {
    id: 'land_tree', category: 'land', inside: { when: ['leaves', 'hit'] }, label: 'Tree', description: 'Leafy meadow tree. Climb the trunk like a pole, up through the leaves to the top. Height makes the trunk longer; Size makes the whole tree bigger',
    size: H(2.4, 4, 2.4), sizeFor: (part) => [2.4, treeHeight(part), 2.4], scaleMode: 'uniform',
    props: { height: { type: 'number', label: 'Height (m)', min: 4, max: 24, step: 0.5, default: 4 }, ...LOOK_PROPS },
    appearanceOptions: LOOKS, palette: [LEAVES_SLOT, TRUNK_SLOT], foliage: leafColour,
    buildMesh: (part) => treeMesh(part, treeHeight(part)),
    colliders: (part) => {
      // Leaves are never solid: the trunk is the only thing to bump into or stand on, and it is the pole Lad climbs. Sensors tell when he is in the leaves.
      const h = treeHeight(part), base = h - 4 + PIVOT, leaves = LEAVES.includes(P(part).leaves) ? P(part).leaves : 'clumps', shape = SHAPES.includes(P(part).shape) ? P(part).shape : 'tiers';
      const top = base + TOP[leaves][shape], r = girth(h), s = Math.max(0.05, scaleOf(part)[0]);
      return [cyl(r, base + 0.5), cyl(r, top - base - 0.55, [0, base + 0.5, 0], { camIgnore: true }), // the pole hidden in the leaves never pushes the camera
        cyl(r * 1.45, 0.16), cyl(r * 1.15, 0.45),
        // up through the leaves to the top. The reach past the bark is the same however big the tree is
        { shape: 'cyl', offset: [0, 0, 0], radius: r * 1.8 + 0.42 / s, h: top, girth: [[0, r * 1.8], [0.16, r * 1.5], [0.5, r * 1.12], [1.1, r]], footing: true, climb: 'pole', flags: { solid: false, sensor: true, climb: 'pole' } },
        // inside the leaves, from the crown's underside up: wide below, narrower above
        sensorCyl(1.2, 1.05, [0, base + 0.05, 0], { foliage: true }), sensorCyl(0.8, top - base - 1.3, [0, base + 1.1, 0], { foliage: true })];
    },
  },
  {
    id: 'land_bush', category: 'land', inside: { when: ['leaves', 'hit'] }, label: 'Bush', description: 'Leafy bush. Walk through it and a few leaves fly', size: H(2.2, 1.1, 1.3), scaleMode: 'uniform',
    colliders: () => [sensorCyl(0.6, 0.9, [0, 0, 0], { foliage: true }), ...[-0.62, 0.62].map((x) => sensorCyl(0.42, 0.55, [x, 0, 0], { foliage: true }))],
    props: {}, palette: [LEAVES_SLOT], foliage: leafColour, buildMesh: bushMesh,
  },
  {
    id: 'flowers', category: 'land', label: 'Flowers', description: 'Little flower patch (decoration)', size: H(1, 0.5, 1), scaleMode: 'uniform',
    props: { color: { type: 'color', label: 'Petals', default: '#ff7ab8' } },
    buildMesh: (part, kit) => {
      const c = colorOf(P(part).color, COLORS.pink); const g = kit.group();
      const spots = [[0, 0, 0.45], [0.3, 0.25, 0.35], [-0.3, 0.2, 0.4], [0.2, -0.3, 0.3], [-0.25, -0.25, 0.38]];
      spots.forEach(([x, z, h], i) => {
        g.add(kit.at(kit.cyl(0.025, 0.025, h, 0x3fa34a, 5), x, 0, z));
        const head = kit.group(); head.position.set(x, h, z);
        const pc = i % 2 ? c : 0xffffff;
        for (let k = 0; k < 5; k++) { const a = (k / 5) * Math.PI * 2; const p = kit.sphere(0.06, pc); p.scale.set(1, 0.45, 1); p.position.set(Math.cos(a) * 0.07, -0.03, Math.sin(a) * 0.07); head.add(p); }
        head.add(kit.at(kit.sphere(0.045, 'yellow'), 0, -0.02, 0)); g.add(head);
        g.add(kit.at(kit.blob(0.07, 0x4fbf55, undefined, 1.6, 0.4, 0.8), x + 0.06, 0.08, z, i));
      });
      return kit.shadowless(g);
    },
  },
];

function lift(geo, h) { geo.translate(0, h / 2, 0); return geo; }
// steps of about 25 cm whatever the scale (2 to 128)
function stairCount(part) { const s = scaleOf(part)[1]; return Math.max(2, Math.min(512, Math.round((2 * s) / 0.25))); }
// tower battlements keep their size on a wider tower (about 1.25 m apart)
function picketGeo() {
  const corners=[[-.1,-.06],[-.1,.06],[.1,.06],[.1,-.06]];
  const pts=corners.map(([x,z])=>[x,0,z]).concat(corners.map(([x,z])=>[x,.9,z]),[[0,1.1,0]]);
  const ids=[0,2,1,0,3,2];
  for(let i=0;i<4;i++){
    const j=(i+1)%4;ids.push(i,j,j+4,i,j+4,i+4,i+4,j+4,8);
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(ids.flatMap(i=>pts[i]),3));
  g.computeVertexNormals();return g;
}
function towerMerlons(part) { const k = scaleOf(part)[0]; return Math.max(6, Math.min(160, Math.round((Math.PI * 2 * 2 * k) / 1.25))); }
land.push(...curves, ...themes);
for(const d of land)if(tiles.includes(d.id)){
 const base=d.buildMesh;
 d.props={...d.props,...terrainOrbit};
 d.buildMesh=(p,k,...more)=>{
  if(!p.props?.surfaceMoon||p.props.sectionCount>1)return base(p,k,...more);
  const sc=scaleOf(p),size=d.size.map((v,i)=>v*sc[i]);
  if(d.grassFaces){ // the Terrain Block keeps its own look and the maker's choices
   const r=corner(size,p.props)-1e-3,[w,h,l]=size.map((v,i)=>i===1?v:v/2),skin=planetSkin(d,p,{size,r,lo:new THREE.Vector3(r-w,r,r-l),hi:new THREE.Vector3(w-r,h-r,l-r)},()=>base(p,k,...more));
   skin.traverse(o=>{if(o.isMesh&&o.name!=='grass-blades')o.geometry.userData.moonSkin=true});return skin;
  }
  const geo=new RoundedBoxGeometry(...size,6,corner(size,p.props));
  geo.userData.moonSkin=true;geo.scale(...sc.map(a=>1/a));geo.translate(0,.5,0);
  const col={grass_block:0x86c959,ground_slab:0x86c959,sand_block:0xf6ce7d,snow_block:0xe3f8ff,ice_block:0x78dbee}[d.id]??colorOf(p.props.color,COLORS.stone);
  const mat=k.texMat(p.props.pattern||'checker',col);
  return k.group(new THREE.Mesh(geo,mat));
 };
}
export default land;
