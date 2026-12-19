import { canopy, awningTop } from "./canopies.js";
// carni Wave 4 land: the 60 universal terrain shapes in two carnival soils (painted boardwalk over candy-striped skirts; sawdust ring
// over teal-striped canvas) + signature big-top / midway / clockwork set pieces. Every walkable piece has a matching collider.
import * as THREE from 'three';
import { kit as KIT } from '../../gfx/meshkit.js';
import { makeShapeDefs, ALL_STYLES } from '../../terrain/shapes.js';
import { box, cyl, poly, ramp } from '../../collision/shapes.js';
import { Entity } from '../../play/Entity.js';
import { num, str } from '../../parts/mech_util.js';
import { K, C, ball, cylC, coneC, torusC, bulb, bulbRow, stripeCyl, stripeCone, awning, circusDrum, bunting, brassGear, windKey, jugglePin, clownHead, dumbbell, carouselHorse } from './models.js';

const TAU = Math.PI * 2;
// ---------------------------------------------------------------- soils + the 60 shapes
KIT.registerSoil('carni_boardwalk', { label: 'Carnival boardwalk', top: ['planks', 0xd9a066], side: ['stripes', 0xc8283c], sideTile: 1 });
KIT.registerSoil('carni_ring', { label: 'Sawdust ring', top: ['dots', 0xe8c48a], side: ['stripes', 0x1f5f6b], sideTile: 1 });
export const SHAPES = makeShapeDefs({ prefix: 'carni_shape_', style: 'carni_boardwalk', styles: ['carni_boardwalk', 'carni_ring', ...ALL_STYLES], franchise: 'carni' })
  .map((d) => ({ ...d, tags: [...d.tags, 'carnival', 'boardwalk'] }));

// ---------------------------------------------------------------- helpers
const land = (id, label, description, size, buildMesh, colliders, extra = {}) => ({
  id, category: extra.category || 'land', label, description, size, scaleMode: extra.scaleMode || 'uniform', tier: extra.tier ?? 0,
  tags: ['scenery', 'carnival', ...(extra.tags || [])], props: extra.props || {}, buildMesh, colliders, create: extra.create,
});
const NUMP = (label, d, min, max, step = 1, tip) => ({ type: 'number', label, default: d, min, max, step, tip });
const SEL = (label, options, d, tip) => ({ type: 'select', label, options, default: d, tip });

// ---------------------------------------------------------------- walkable set pieces
export const tierSeating = land('carni_tier_seating', 'Big Top Tier Seating', 'Three tiers of big-top benches with striped risers: a staircase you can sit an audience on (rises toward -Z)', [6, 1.8, 3],
  (part, kit) => { const F = K(kit); const g = kit.group();
    for (let i = 0; i < 3; i++) { const h = 0.6 * (i + 1), z = 1 - i; const riser = kit.box(6, h, 1, F.m(i % 2 ? 'teal' : 'crimson')); riser.position.z = z; g.add(riser); const bench = kit.box(6.04, 0.1, 0.5, F.m('wood')); bench.position.set(0, h, z + 0.2); g.add(bench); const trim = bulbRow(kit, 5.6, 11, 'bulb', i % 2 ? 'crimson' : 'white', 0.05); trim.position.set(0, h - 0.12, z + 0.52); g.add(trim); }
    for (const sx of [-1, 1]) { const rail = kit.box(0.08, 0.9, 3, F.m('brass')); rail.position.set(sx * 3.02, 1.8, 0); g.add(rail); } return g; },
  () => [box(6, 0.6, 1, [0, 0, 1]), box(6, 1.2, 1, [0, 0, 0]), box(6, 1.8, 1, [0, 0, -1])], { tags: ['seating', 'bleachers', 'stairs', 'big top', 'tiers'] });
export const ringCurb = land('carni_ring_curb', 'Ring Curb', 'The low painted kerb of a circus ring (set its radius): a round wall to run along, hop and vault', [9, 0.7, 9],
  (part, kit) => { const F = K(kit); const g = kit.group(); const R = Math.max(2, num(part, 'radius', 4)), n = Math.max(12, Math.round(R * 6));
    for (let i = 0; i < n; i++) { const a = (i / n) * TAU, seg = (TAU * R) / n + 0.04; const b = kit.box(seg, 0.6, 0.45, F.m(i % 2 ? 'crimson' : 'cream')); b.position.set(Math.sin(a) * R, 0, Math.cos(a) * R); b.rotation.y = a; g.add(b); }
    const cap = kit.mesh(new THREE.TorusGeometry(R, 0.12, 6, n * 2).rotateX(Math.PI / 2).translate(0, 0.62, 0), F.m('brass')); g.add(cap); return g; },
  (part) => { const R = Math.max(2, num(part, 'radius', 4)), n = Math.max(12, Math.round(R * 6)), w = (TAU * R) / n * 0.5 + 0.02, out = []; for (let i = 0; i < n; i++) { const a = (i / n) * TAU; const c=Math.cos(a),s=Math.sin(a); const shape=[[-w,-.225],[w,-.225],[w,.225],[-w,.225]].map(([x,z])=>[x*c+z*s,z*c-x*s]); out.push(poly(shape,.7, [Math.sin(a) * R, 0, Math.cos(a) * R])); } return out; },
  { scaleMode: 'none', tags: ['ring', 'curb', 'circle', 'wall', 'circus'], props: { radius: NUMP('Radius (m)', 4, 2, 20, 0.5, 'Ring radius') } });
export const tentRoof = land('carni_tent_roof', 'Bouncy Tent Roof', 'A slope of taut big-top canvas: land on it and it springs you back up (rises toward +Z)', [4, 2, 5],
  (part, kit) => { const F = K(kit); const g = kit.group(); const ang = Math.atan2(2, 5);
    for (let i = 0; i < 8; i++) { const s = kit.box(0.5, 0.12, Math.hypot(2, 5), F.m(i % 2 ? 'cream' : 'crimson')); const piv = kit.group(s); piv.position.set(-1.75 + i * 0.5, 1.0-.12*Math.cos(ang), .12*Math.sin(ang)); piv.rotation.x = -ang; g.add(piv); }
    for (const sx of [-1, 1]) { const p = kit.cyl(0.08, 0.08, 2.2, F.m('brass'), 8); p.position.set(sx * 2, 0, 2.4); g.add(p); const q = kit.cyl(0.08, 0.08, 0.3, F.m('brass'), 8); q.position.set(sx * 2, 0, -2.4); g.add(q); }
    const br = bulbRow(kit, 3.8, 8, 'bulb', 'crimson', 0.06); br.position.set(0, 2.1, 2.45); g.add(br); return g; },
  () => [ramp(4, 2, 5, [0, 0, 0], { bouncy: 15 })], { tags: ['tent', 'roof', 'bounce', 'trampoline', 'slope'] });
export const catwalk = land('carni_rigging_catwalk', 'Rigging Catwalk', 'A narrow plank walkway high in the big-top rigging, on brass posts with rope rails (set its height)', [1.2, 4, 6],
  (part, kit) => { const F = K(kit); const g = kit.group(); const H = Math.max(1, num(part, 'height', 4));
    const deck = kit.box(1.2, 0.16, 6, F.m('wood')); deck.position.y = H - 0.16; g.add(deck);
    for (let i = 0; i < 6; i++) { const pl = kit.box(1.22, 0.02, 0.04, F.m('woodDark')); pl.position.set(0, H, -2.75 + i * 1.1); pl.castShadow = false; g.add(pl); }
    for (const z of [-2.8, 2.8]) for (const sx of [-1, 1]) { const p = kit.cyl(0.06, 0.06, H + 0.9, F.m('brass'), 8); p.position.set(sx * 0.6, 0, z); g.add(p); }
    for (const sx of [-1, 1]) { const rope = kit.box(0.03, 0.03, 5.6, F.m('canvas')); rope.position.set(sx * 0.6, H + 0.8, 0); g.add(rope); }
    const fl = bunting(kit, 5.6, 10); fl.rotation.y = Math.PI / 2; fl.position.set(0.62, H + 0.78, 0); g.add(fl); return g; },
  (part) => { const H = Math.max(1, num(part, 'height', 4)); return [box(1.2, 0.16, 6, [0, H - 0.16, 0]), box(0.12, H + 0.9, 0.12, [-0.6, 0, -2.8]), box(0.12, H + 0.9, 0.12, [0.6, 0, -2.8]), box(0.12, H + 0.9, 0.12, [-0.6, 0, 2.8]), box(0.12, H + 0.9, 0.12, [0.6, 0, 2.8])]; },
  { scaleMode: 'none', tags: ['catwalk', 'walkway', 'rigging', 'narrow', 'high'], props: { height: NUMP('Height (m)', 4, 1, 20, 0.5) } });
export const pierDeck = land('carni_pier_deck', 'Pier Deck', 'Seaside-pier planks on striped pilings: stands in water or over a drop', [4, 2.5, 4],
  (part, kit) => { const F = K(kit); const g = kit.group(); const deck = kit.box(4, 0.3, 4, F.m('woodDark')); deck.position.y = 2.2; g.add(deck);
    for (let i = 0; i < 8; i++) { const p = kit.box(0.47, 0.05, 4.02, F.m(i % 2 ? 'wood' : 'sawdust')); p.position.set(-1.75 + i * 0.5, 2.5, 0); p.castShadow = false; g.add(p); }
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const pile = stripeCyl(kit, 0.18, 0.2, 2.3, 6, 'crimson', 'cream', 1); pile.position.set(sx * 1.7, 0, sz * 1.7); g.add(pile); }
    for (const sz of [-1, 1]) { const r = kit.box(4, 0.08, 0.08, F.m('brass')); r.position.set(0, 3.25, sz * 1.95); g.add(r); for (const sx of [-1.9, 0, 1.9]) { const post = kit.cyl(0.05, 0.05, 0.75, F.m('brass'), 6); post.position.set(sx, 2.5, sz * 1.95); g.add(post); } }
    return g; },
  () => [...[-1.7,1.7].flatMap(x=>[-1.7,1.7].map(z=>cyl(.19,2.3,[x,0,z]))), box(4, 0.35, 4, [0, 2.2, 0]), box(4, 0.8, 0.1, [0, 2.5, 1.95]), box(4, 0.8, 0.1, [0, 2.5, -1.95])], { tags: ['pier', 'deck', 'water', 'boardwalk', 'platform'] });
export const bandstand = land('carni_bandstand', 'Bandstand', 'Round raised bandstand with a striped canopy on brass posts and steps up the front', [6, 4.6, 6.6],
  (part, kit) => { const F = K(kit); const g = kit.group(); g.add(circusDrum(kit, 3, 1, 'teal', 'bulb'));
    for (let i = 0; i < 3; i++) { const st = kit.box(1.6, 0.33 * (i + 1), 0.4, F.m(i % 2 ? 'cream' : 'crimson')); st.position.set(0, 0, 3.2 - i * 0.4 + 0.2); g.add(st); }
    for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + Math.PI / 6; const p = kit.cyl(0.08, 0.08, 3, F.m('brass'), 8); p.position.set(Math.sin(a) * 2.7, 1, Math.cos(a) * 2.7); g.add(p); }
    const roof = stripeCone(kit, 3.3, 1.4, 12, 'crimson', 'cream'); roof.position.y = 4; g.add(roof); const rim = kit.cyl(3.32, 3.32, 0.16, F.m('brass'), 28); rim.position.y = 3.92; g.add(rim);
    for (let i = 0; i < 18; i++) { const a = (i / 18) * TAU; const b = bulb(kit, 0.07, i % 2 ? 'bulb' : 'crimson'); b.position.set(Math.sin(a) * 3.35, 3.95, Math.cos(a) * 3.35); g.add(b); }
    const fin = ball(kit, 0.18, F.m('gold')); fin.position.y = 5.5; g.add(fin); return g; },
  () => { const out = [cyl(3, 1)]; for (let i = 0; i < 3; i++) out.push(box(1.6, 0.33 * (i + 1), 0.4, [0, 0, 3.2 - i * 0.4 + 0.2])); for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + Math.PI / 6; out.push(cyl(0.1, 3, [Math.sin(a) * 2.7, 1, Math.cos(a) * 2.7])); } out.push(cyl(3.3, 0.3, [0, 3.9, 0])); return out; },
  { tags: ['bandstand', 'stage', 'platform', 'music', 'gazebo'] });
export const giantCog = land('carni_giant_cog', 'Giant Cog', 'A giant brass cog lying flat: a toothed platform (three sizes). Pair it with the Gear Train to make it turn', [4, 0.6, 4],
  (part, kit) => { const F = K(kit); const g = kit.group(); const sz = { small: 1.2, medium: 2, large: 3.2 }[str(part, 'size', 'medium')] || 2, n = Math.round(sz * 7);
    const disc = kit.cyl(sz * 0.86, sz * 0.86, 0.5, F.m('brass'), 32); g.add(disc);
    for (let i = 0; i < n; i++) { const a = (i / n) * TAU; const t = kit.box(0.3, 0.5, sz * 0.24, F.m('brass')); t.position.set(Math.sin(a) * sz * 0.92, 0, Math.cos(a) * sz * 0.92); t.rotation.y = a; g.add(t); }
    const hub = kit.cyl(sz * 0.25, sz * 0.25, 0.6, F.m('brassDark'), 18); g.add(hub);
    for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU; const hole = kit.cyl(sz * 0.12, sz * 0.12, 0.52, F.m('brassDark'), 12); hole.position.set(Math.sin(a) * sz * 0.55, 0, Math.cos(a) * sz * 0.55); g.add(hole); } return g; },
  (part) => { const sz = { small: 1.2, medium: 2, large: 3.2 }[str(part, 'size', 'medium')] || 2; return [cyl(sz, 0.5)]; }, { tags: ['cog', 'gear', 'brass', 'platform', 'clockwork'], props: { size: SEL('Size', ['small', 'medium', 'large'], 'medium') } });

// ---------------------------------------------------------------- midway kit
export const marqueeSign = land('carni_marquee_sign', 'Marquee Sign', 'A big midway marquee on two posts, framed in chasing bulbs (they run in time with the music)', [4, 4, 0.5],
  (part, kit) => { const F = K(kit); const g = kit.group(); for (const sx of [-1, 1]) { const p = stripeCyl(kit, 0.12, 0.12, 4, 6, 'crimson', 'cream', 1); p.position.x = sx * 1.8; g.add(p); }
    const board = F.panel(3.8, 1.6, 0.2, 'midnight', 0.08); board.position.y = 2.2; g.add(board); const star = kit.star(0.45, 0.06, F.m('bulb')); star.position.set(0, 2.6, 0.12); g.add(star);
    for (const sx of [-1, 1]) { const s = kit.star(0.22, 0.05, F.m('crimson')); s.position.set(sx * 1.1, 2.75, 0.12); g.add(s); }
    const chase = new THREE.Group(); chase.name = 'chase'; g.add(chase); const W = 3.7, H = 1.5, n = 30;
    for (let i = 0; i < n; i++) { const u = (i / n) * 2 * (W + H); let x, y; if (u < W) { x = -W / 2 + u; y = 0; } else if (u < W + H) { x = W / 2; y = u - W; } else if (u < 2 * W + H) { x = W / 2 - (u - W - H); y = H; } else { x = -W / 2; y = H - (u - 2 * W - H); } const b = bulb(kit, 0.06, i % 3 ? 'bulb' : 'crimson'); b.position.set(x, 2.25 + y, 0.12); chase.add(b); }
    const ribbon = kit.box(3.0, 0.3, 0.05, F.m('crimson')); ribbon.position.set(0, 2.45, 0.11); g.add(ribbon); return g; },
  () => [box(0.3, 4, 0.3, [-1.8, 0, 0]), box(0.3, 4, 0.3, [1.8, 0, 0]), box(3.8, 1.6, 0.2, [0, 2.2, 0])],
  { tags: ['sign', 'marquee', 'bulbs', 'midway'], create: (part, ctx) => new Chaser(part, ctx) });
class Chaser extends Entity { constructor(part, ctx) { super(part, ctx); this.ch = this.object3D.getObjectByName('chase'); } update() { if (!this.ch) return; const b = this.ctx.beat?.beatsAt ? this.ctx.beat.beatsAt() : (this.ctx.time || 0) * 2; const k = Math.floor(b * 4); const n = this.ch.children.length; this.ch.children.forEach((c, i) => { c.visible = (i + k) % 3 !== 0; }); void n; } }
export const fortuneTent = land('carni_fortune_tent', 'Fortune Tent', 'A small striped fortune-teller tent with a star over the flap and a crystal ball inside', [3, 3.4, 3],
  (part, kit) => { const F = K(kit); const g = kit.group(); const wall = stripeCyl(kit, 1.4, 1.5, 1.8, 10, 'purple', 'bulb', 2); g.add(wall);
    const roof = stripeCone(kit, 1.7, 1.5, 10, 'purple', 'cream'); roof.position.y = 1.8; g.add(roof); const fin = kit.star(0.25, 0.05, F.m('bulb')); fin.position.y = 3.3; g.add(fin);
    const flap = kit.box(0.9, 1.5, 0.05, F.m('ink')); flap.position.set(0, 0, 1.48); g.add(flap); const ball2 = ball(kit, 0.15, F.g('purple', 0.8), undefined, 12); ball2.position.set(0, 0.85, 1.55); g.add(ball2); return g; },
  () => [cyl(1.5, 1.8), canopy(1.7,1.5,1.8)], { tags: ['tent', 'fortune', 'teller', 'midway'] });
export const prizeWall = land('carni_prize_wall', 'Prize Wall', 'Tiered shelves of plush prizes behind a striped counter: the back of every midway game', [4, 3, 1.2],
  (part, kit) => { const F = K(kit); const g = kit.group(); const back = F.panel(4, 3, 0.2, 'crimson', 0.05); back.position.z = -0.5; g.add(back);
    for (let r = 0; r < 3; r++) { const sh = kit.box(4, 0.08, 0.5, F.m('wood')); sh.position.set(0, 0.9 + r * 0.7, -0.2); g.add(sh);
      for (let i = 0; i < 6; i++) { const c = ['pink', 'mint', 'sky', 'bulb', 'purple', 'orange'][(i + r * 2) % 6]; const b = ball(kit, 0.17, F.m(c), undefined, 10); b.position.set(-1.6 + i * 0.64, 1.16 + r * 0.7, -0.2); g.add(b); const h = ball(kit, 0.11, F.m(c), undefined, 8); h.position.set(-1.6 + i * 0.64, 1.4 + r * 0.7, -0.17); g.add(h); for (const sx of [-1, 1]) { const e = ball(kit, 0.045, F.m(c), undefined, 6); e.position.set(-1.6 + i * 0.64 + sx * 0.08, 1.5 + r * 0.7, -0.2); g.add(e); } } }
    const counter = kit.box(4, 0.9, 0.5, F.m('cream')); counter.position.z = 0.3; g.add(counter); for (let i = 0; i < 8; i++) { const s = kit.box(0.25, 0.9, 0.02, F.m('crimson')); s.position.set(-1.75 + i * 0.5, 0, 0.56); if (i % 2) g.add(s); }
    const aw = awning(kit, 4.2, 0.8); aw.position.set(0, 3.05, -0.4); g.add(aw); return g; },
  () => [awningTop(4.2,.8,3.05,-.4), ...[.9,1.6,2.3].map(y=>box(4,.08,.5,[0,y,-.2])), box(4, 3, 0.3, [0, 0, -0.5]), box(4, 0.9, 0.5, [0, 0, 0.3])], { tags: ['prizes', 'plush', 'shelves', 'midway', 'wall'] });
export const queueRails = land('carni_queue_rails', 'Queue Rails', 'Brass posts and a velvet rope for the ride queue: a low rail you can vault or wall-kick off', [4, 1, 0.3],
  (part, kit) => { const F = K(kit); const g = kit.group(); for (const x of [-1.9, 0, 1.9]) { const p = kit.cyl(0.07, 0.09, 0.95, F.m('brass'), 10); p.position.x = x; g.add(p); const k = ball(kit, 0.09, F.m('gold'), undefined, 8); k.position.set(x, 1.0, 0); g.add(k); const base = kit.cyl(0.2, 0.22, 0.06, F.m('brassDark'), 12); base.position.x = x; g.add(base); }
    for (const x0 of [-0.95, 0.95]) { const rope = kit.mesh(new THREE.TorusGeometry(0.95, 0.04, 6, 16, Math.PI).rotateZ(Math.PI).translate(x0, 0.88, 0), F.m('crimson')); rope.scale.y = 0.25; rope.position.y = 0.66; g.add(rope); } return g; },
  () => [box(4, 1.0, 0.25)], { tags: ['rail', 'queue', 'rope', 'barrier', 'low wall'] });
export const pennantPole = land('carni_pennant_pole', 'Pennant Pole', 'Tall striped mast with swallow-tail pennants and a gold ball on top', [1, 6, 1],
  (part, kit) => { const F = K(kit); const g = kit.group(); const m = stripeCyl(kit, 0.1, 0.14, 6, 6, 'crimson', 'cream', 3); g.add(m); const top = ball(kit, 0.2, F.m('gold'), undefined, 10); top.position.y = 6.15; g.add(top);
    for (let i = 0; i < 3; i++) { const f = coneC(kit, 0.22, 0.9, F.m(['teal', 'bulb', 'crimson'][i]), 3); f.rotation.z = -Math.PI / 2; f.scale.z = 0.15; f.position.set(0.55, 5.6 - i * 0.6, 0); g.add(f); } return g; },
  () => [cyl(0.15, 6)], { tags: ['flag', 'pennant', 'pole', 'mast'] });
export const posterWall = land('carni_poster_wall', 'Poster Wall', 'A billboard of painted circus posters for four invented acts (the Flying Sprockets, the Brass Giant, the Tumbling Tins, Madame Auguri)', [5, 3, 0.4],
  (part, kit) => { const F = K(kit); const g = kit.group(); const wall = kit.box(5, 3, 0.3, F.m('woodDark')); g.add(wall);
    const acts = [['crimson', 'star'], ['teal', 'dumbbell'], ['bulb', 'pins'], ['purple', 'ball']];
    acts.forEach(([c, icon], i) => { const x = -1.85 + i * 1.23; const p = kit.box(1.1, 1.8, 0.02, F.m(c)); p.position.set(x, 0.75, 0.16); g.add(p); const fr = kit.box(1.16, 0.08, 0.03, F.m('cream')); fr.position.set(x, 2.55, 0.16); g.add(fr);
      let ic; if (icon === 'star') ic = kit.star(0.3, 0.04, F.m('cream')); else if (icon === 'dumbbell') { ic = dumbbell(kit, 0.6, 0.14); ic.position.y = 0.3; } else if (icon === 'pins') { ic = kit.group(); for (const sx of [-1, 0, 1]) { const pn = jugglePin(kit, 0.4); pn.position.x = sx * 0.2; pn.rotation.z = sx * 0.3; ic.add(pn); } } else { ic = ball(kit, 0.25, F.g('purple', 0.5), undefined, 12); ic.position.y = 0.25; }
      const holder = kit.group(ic); holder.position.set(x, 1.4, 0.2); g.add(holder); });
    const cap = kit.box(5.2, 0.15, 0.5, F.m('crimson')); cap.position.y = 3; g.add(cap); return g; },
  () => [box(5, 3.15, 0.35)], { tags: ['posters', 'billboard', 'wall', 'circus acts'] });

// ---------------------------------------------------------------- clockwork set pieces
export const clockFaceWall = land('carni_clock_face_wall', 'Clock Face Wall', 'A brick-and-brass wall with a great clock face whose hands keep LEVEL time (the minute hand laps once a bar of the music)', [4, 4.4, 0.6],
  (part, kit) => { const F = K(kit); const g = kit.group(); const wall = F.panel(4, 4.4, 0.5, 'midnight', 0.06); g.add(wall);
    const face = kit.cyl(1.5, 1.5, 0.1, F.m('cream'), 36); face.rotation.x = Math.PI / 2; face.position.set(0, 2.3, 0.3); g.add(face); const rim = kit.mesh(new THREE.TorusGeometry(1.52, 0.1, 8, 40), F.m('brass')); rim.position.set(0, 2.3, 0.33); g.add(rim);
    for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; const t = kit.box(0.08, i % 3 ? 0.18 : 0.32, 0.03, F.m('ink')); t.geometry.translate(0, -0.09, 0); t.position.set(Math.sin(a) * 1.3, 2.3 + Math.cos(a) * 1.3, 0.37); t.rotation.z = -a; g.add(t); }
    const hh = kit.group(); hh.name = 'hour'; hh.position.set(0, 2.3, 0.39); const hb = kit.box(0.12, 0.8, 0.03, F.m('ink')); hh.add(hb); g.add(hh);
    const mh = kit.group(); mh.name = 'minute'; mh.position.set(0, 2.3, 0.42); const mb = kit.box(0.08, 1.2, 0.03, F.m('crimson')); mh.add(mb); g.add(mh);
    const cap = ball(kit, 0.1, F.m('gold'), undefined, 10); cap.position.set(0, 2.3, 0.45); g.add(cap);
    const pend = brassGear(kit, 0.5, 0.12, 10); pend.position.set(0, 4.3, 0.2); g.add(pend); return g; },
  () => [box(4, 4.4, 0.5)], { tags: ['clock', 'wall', 'time', 'tower'], create: (part, ctx) => new ClockWall(part, ctx) });
class ClockWall extends Entity { constructor(part, ctx) { super(part, ctx); this.h = this.object3D.getObjectByName('hour'); this.m = this.object3D.getObjectByName('minute'); } update() { const b = this.ctx.beat?.beatsAt ? this.ctx.beat.beatsAt() : (this.ctx.time || 0) * 2; const sig = this.ctx.beat?.sig || 4; if (this.m) this.m.rotation.z = -(b / sig) * TAU; if (this.h) this.h.rotation.z = -(b / (sig * 12)) * TAU; } }
export const springColumn = land('carni_spring_column', 'Spring Coil Column', 'A giant brass coil spring standing as a pillar, capped with a striped drum you can stand on', [2.2, 5, 2.2],
  (part, kit) => { const F = K(kit); const g = kit.group(); const base = circusDrum(kit, 1.1, 0.5, 'crimson', 'bulb'); g.add(base);
    const core = kit.cyl(0.5, 0.5, 4.1, F.m('brassDark'), 14); core.position.y = 0.45; g.add(core);
    for (let i = 0; i < 12; i++) { const t = kit.mesh(new THREE.TorusGeometry(0.85, 0.12, 8, 24).rotateX(Math.PI / 2), F.m('brass')); t.position.y = 0.7 + i * 0.32; t.rotation.z = 0.06; g.add(t); }
    const top = circusDrum(kit, 1.1, 0.5, 'teal', 'bulb'); top.position.y = 4.5; g.add(top); return g; },
  () => [cyl(1.1, 5)], { tags: ['spring', 'coil', 'pillar', 'column', 'clockwork'] });
const POSES = ['juggler', 'strongman', 'acrobat', 'drummer'];
export const automatonStatue = land('carni_automaton_statue', 'Automaton Statue', 'A brass automaton frozen mid-act on a plinth (four poses). A landmark: its key still turns', [1.6, 3.8, 1.6],
  (part, kit) => { const F = K(kit); const g = kit.group(); const pose = str(part, 'pose', 'juggler');
    const plinth = F.panel(1.6, 1, 1.6, 'teal', 0.06); g.add(plinth); const trim = kit.box(1.65, 0.1, 1.65, F.m('brass')); trim.position.y = 0.92; g.add(trim);
    const fig = kit.group(); fig.position.y = 1; g.add(fig); const m = F.m('brass'), d = F.m('brassDark');
    const legs = kit.cyl(0.2, 0.26, 0.9, d, 10); fig.add(legs); const body = cylC(kit, 0.3, 0.26, 0.8, m, 12); body.position.y = 1.3; fig.add(body); const head = ball(kit, 0.22, m, undefined, 12); head.position.y = 1.95; fig.add(head);
    const arm = (sx, rz, rx = 0) => { const a = kit.group(); a.position.set(sx * 0.36, 1.55, 0); const am = cylC(kit, 0.06, 0.06, 0.6, d, 8); am.position.y = 0.28; a.add(am); a.rotation.set(rx, 0, rz); fig.add(a); return a; };
    if (pose === 'strongman') { arm(-1, 0.3); arm(1, -0.3); const db = dumbbell(kit, 1.4, 0.2); db.position.y = 2.25; fig.add(db); }
    else if (pose === 'acrobat') { arm(-1, 2.6); arm(1, -2.6); fig.rotation.z = 0.15; const hoop = kit.mesh(new THREE.TorusGeometry(0.5, 0.04, 6, 24), m); hoop.position.y = 2.6; fig.add(hoop); }
    else if (pose === 'drummer') { arm(-1, 0.5, -0.6); arm(1, -0.5, -0.6); const dr = circusDrum(kit, 0.32, 0.3, 'crimson', 'cream'); dr.rotation.x = Math.PI / 2; dr.position.set(0, 1.0, 0.4); fig.add(dr); }
    else { arm(-1, 1.2, -0.4); arm(1, -1.2, -0.4); for (let i = 0; i < 3; i++) { const pn = jugglePin(kit, 0.4, 'cream', 'crimson'); pn.position.set((i - 1) * 0.35, 2.35 + (i % 2) * 0.3, 0.2); pn.rotation.z = i * 0.8; fig.add(pn); } }
    const key = windKey(kit, 0.8); key.name = 'key'; key.rotation.y = Math.PI; key.position.set(0, 1.4, -0.35); fig.add(key); return g; },
  () => [box(1.6, 1, 1.6), cyl(0.35, 2.3, [0, 1, 0])], { create: (part, ctx) => new KeyTurner(part, ctx), tags: ['statue', 'automaton', 'landmark', 'brass'], props: { pose: SEL('Pose', POSES, 'juggler') } });
class KeyTurner extends Entity { constructor(part, ctx) { super(part, ctx); this.k = this.object3D.getObjectByName('key'); } update(dt) { if (this.k) this.k.rotation.z += dt * 1.2; } }

// ---------------------------------------------------------------- decor (interactive balloon bunch)
export const balloonBunch = land('carni_balloon_bunch', 'Balloon Bunch', 'A bunch of fairground balloons tied to a sandbag. Pop them (hit, stomp or shoot) for tickets', [1.4, 3.4, 1.4],
  (part, kit) => { const F = K(kit); const g = kit.group(); const bag = kit.blob(0.3, F.m('sawdust'), undefined, 1, 0.7, 1); g.add(bag);
    const bal = kit.group(); bal.name = 'balloons'; g.add(bal); const cols = ['crimson', 'bulb', 'teal', 'pink', 'mint'];
    for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU, x = Math.sin(a) * 0.35, z = Math.cos(a) * 0.35, y = 2.6 + (i % 2) * 0.35; const b = ball(kit, 0.3, F.m(cols[i]), undefined, 14); b.scale.set(1, 1.2, 1); b.position.set(x, y, z); bal.add(b); const s = kit.mesh(new THREE.CylinderGeometry(0.008, 0.008, 1, 4).translate(0, 0.5, 0), F.m('ink')); const len = Math.hypot(x, y - 0.4, z); s.scale.y = len; s.position.set(0, 0.4, 0); s.lookAt(x, y, z); s.rotateX(Math.PI / 2); bal.add(s); }
    g.userData.refs = { bal }; return g; },
  () => [cyl(0.3, 0.4)], { create: (part, ctx) => new Balloons(part, ctx), tags: ['balloons', 'pop', 'tickets', 'decor'], props: { tickets: NUMP('Tickets inside', 3, 0, 10, 1) } });
class Balloons extends Entity {
  constructor(part, ctx) { super(part, ctx); this.b = this.object3D.getObjectByName('balloons'); this.popped = false; this.hittable = true; }
  update(dt) { if (this.b && !this.popped) this.b.rotation.y = Math.sin((this.ctx.time || 0) * 0.8) * 0.15; void dt; const p = this.ctx.player; if (!this.popped && p?.pos && (p.vel?.y ?? 0) < -1 && Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z) < 0.8 && p.pos.y > this.pos.y + 2.2 && p.pos.y < this.pos.y + 3.4) this.pop(); }
  onHit(hit) { if (this.popped) return false; const h = hit?.pos?.y; if (h != null && h < this.pos.y + 1.6) return false; this.pop(); return true; }
  pop() { if (this.popped) return; this.popped = true; if (this.b) this.b.visible = false; const at = new THREE.Vector3(this.pos.x, this.pos.y + 2.8, this.pos.z); try { this.ctx.particles?.burst?.('confetti', at, { count: 30 }); this.ctx.audio?.play?.('pop', { pos: at }); } catch (e) {}
    const n = Math.max(0, Math.round(num(this.part, 'tickets', 3))); for (let i = 0; i < n; i++) { const a = (i / Math.max(1, n)) * TAU; try { this.ctx.spawn?.('carni_ticket', { pos: [at.x + Math.sin(a) * 0.8, at.y - 0.4, at.z + Math.cos(a) * 0.8], props: { pop: true } }); } catch (e) {} } }
}
export const circusTrunk = land('carni_circus_trunk', 'Circus Trunk', 'A travelling performer\'s trunk with brass corners and a star: a crate to hop on', [1.6, 1.1, 1],
  (part, kit) => { const F = K(kit); const g = kit.group(); const b = F.panel(1.6, 0.9, 1, 'purple', 0.06); g.add(b); const lid = F.panel(1.64, 0.22, 1.04, 'crimson', 0.08); lid.position.y = 0.88; g.add(lid);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const c = kit.box(0.18, 1.14, 0.18, F.m('brass')); c.position.set(sx * 0.745, 0.005, sz * 0.445); g.add(c); }
    const st = kit.star(0.22, 0.04, F.m('bulb')); st.position.set(0, 0.3, 0.51); g.add(st); return g; },
  () => [box(1.6, 1.1, 1)], { tags: ['trunk', 'crate', 'box', 'luggage'] });
export const hayBale = land('carni_hay_bale', 'Hay Bale', 'A tied hay bale from the animal tents, stackable', [1.4, 0.8, 0.9],
  (part, kit) => { const F = K(kit); const g = kit.group(); g.add(F.panel(1.4, 0.8, 0.9, 'sawdust', 0.08)); for (const x of [-0.4, 0.4]) { const t = kit.box(0.06, 0.82, 0.92, F.m('woodDark')); t.position.x = x; g.add(t); } for (let i = 0; i < 6; i++) { const s = kit.box(0.02, 0.2, 0.02, F.m('popcorn')); s.position.set(-0.6 + i * 0.25, 0.78, 0.3 - (i % 2) * 0.5); s.rotation.z = (i % 3) * 0.4 - 0.4; g.add(s); } return g; },
  () => [box(1.4, 0.8, 0.9)], { tags: ['hay', 'bale', 'farm', 'stack'] });

export const LAND2 = [tierSeating, ringCurb, tentRoof, catwalk, pierDeck, bandstand, giantCog, marqueeSign, fortuneTent, prizeWall, queueRails, pennantPole, posterWall, clockFaceWall, springColumn, automatonStatue, balloonBunch, circusTrunk, hayBale];
