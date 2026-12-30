// Wave 4K kit 'view' palette parts (prefix vw_; CONTRACTS3.md 21). Owner: k1_view.
// Pre-wired: src/franchises/meadow/index.js (P('kit_view')), src/franchises/index.js (special showcases: export `viewShowcase`; the key is
// already in SPECIAL_SHOWCASE_KEYS), src/packs/config.js (pack 'view' -> assets/kit-view.js). In the browser the app chunk lists bare
// stubs for these defs (ids from src/packs/manifest.gen.js, regenerated at build / dev start) and loads this body with the kit.
// Rules: runtime goes through ctx.kits.view (create(part, ctx) -> ctx.kits.view.create(part, ctx)); never import src/kits/** statically.
// Registrations at module load (rule vocabulary, editor panels, Level Settings groups, game templates) belong in the head
// src/packs/heads/view.js, which this file imports first.
//
// Parts (8): volumes  vw_view_zone (switch the view inside: side / top / free, smooth blend), vw_room_zone (View Room: a fixed-room
//                     camera, soft top-down bounds, lock-in Shutters, enemy reset);
//            doors    vw_layer_door (hop between side-scroller depth layers), vw_shutter (bars that drop while their room has enemies);
//            land     vw_block (side-on terrain block with a crisp lip), vw_ledge (jump-through ledge on posts), vw_dungeon_wall (low
//                     wall with a bright cap that reads from above), vw_backdrop (parallax scenery panel behind a side-scroller).
// Showcase: viewShowcase -> [Lanterntail Run (side-scroller with a top-down courtyard and a free-3D finale), Hollowbell Keep (fixed-room
// dungeon with scrolling screens, a lock-in guard room and a side-on well room)].
import * as THREE from 'three';
import { box, oneWay } from '../collision/shapes.js';
import { bandOf, DEFAULT_BAND } from '../motion/Band.js';
import { LAND, bandLandMesh, bandLandColliders, bandLandBox, pathPlanet, pathShape } from '../gfx/bandLand.js';
import { landGroup } from '../gfx/landBuilder.js';
import { wholeSkin, scaleOf } from '../gfx/planetMesh.js';
import { groundSkin } from '../gfx/groundSkin.js';
import { planetColliders } from './planetOptions.js';
import { canBePlanet } from '../play/surfaceMoon.js';
import { JOIN } from './joinOption.js';
import { GRASS_DESIGN, EARTH_DESIGN } from '../gfx/terrainBlock.js';
import { buildSideLevel, buildDungeonLevel } from '../packs/heads/view.js';
import '../packs/heads/view.js';

const isPlanet = (part) => !!part?.props?.planet && canBePlanet(part.props);
const num = (part, k, d) => { const v = part?.props?.[k]; return v === '' || v == null || !Number.isFinite(+v) ? d : +v; };
const str = (part, k, d, allowed) => { const v = part?.props?.[k]; if (typeof v !== 'string') return d; return allowed && !allowed.includes(v) ? d : v; };
const N = (label, def, min, max, step, tip) => ({ type: 'number', label, default: def, min, max, step, tip });
const S = (label, options, def, tip) => ({ type: 'select', label, options, default: def, tip });
const T = (label, def, tip) => ({ type: 'text', label, default: def, tip });
const B = (label, def, tip) => ({ type: 'bool', label, default: def, tip });
const scl = (part) => (Array.isArray(part?.scale) ? part.scale.map((s) => (Number.isFinite(+s) && Math.abs(+s) > 1e-3 ? Math.abs(+s) : 1)) : [1, 1, 1]);
const kitCreate = (part, ctx) => { const k = ctx?.kits?.view; return k?.create ? k.create(part, ctx) : undefined; };
const VW = (o) => ({ tier: 0, emits: [], create: kitCreate, ...o, tags: ['view', 'camera', ...(o.tags || [])], kit: 'view' });
export const VIEW_COLORS = { first:0xf78844, side: 0x6f8cff, top: 0x55e0b0, free: 0xffc542, rooms: 0xff8a5c, level: 0xc9b6ff };
const STYLES = ['grass', 'dirt', 'stone', 'brick', 'castle', 'sand', 'snow', 'candy', 'tiles', 'checker', 'metal', 'wood', 'moss', 'ice'];
const LIP = { grass: 0x8fe06a, moss: 0x9fd86a, snow: 0xffffff, sand: 0xffe7a8, candy: 0xffb3d9, ice: 0xd8f6ff, tiles: 0xf4efe6, checker: 0xffffff, metal: 0xd7e1ea, wood: 0xf0c890, brick: 0xf1d7b8, castle: 0xe6e0d2, stone: 0xe0ddd5, dirt: 0xd9b48a };

// ---------------------------------------------------------------------------------------------------------------- mesh helpers
// a box whose WORLD thickness stays constant under the part scale (local size divided by the scale on the thin axes)
function cbox(w, h, d, x, y, z, color, kit, o) { const m = kit.mesh(new THREE.BoxGeometry(w, h, d), color, o); m.position.set(x, y, z); return m; }
function wireBox(w, h, d, color, opacity = 0.85) {
  const g = new THREE.EdgesGeometry(new THREE.BoxGeometry(w, h, d)); g.translate(0, h / 2, 0);
  const l = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color, transparent: true, opacity, depthWrite: false })); l.raycast = () => {}; return l;
}
function volumeMesh(kit, w, h, d, color, glyph) {
  const root = new THREE.Group(); root.add(wireBox(w, h, d, color));
  const fl = kit.mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2).translate(0, 0.04, 0), color, { transparent: true, opacity: 0.1, depthWrite: false }); root.add(fl);
  if (glyph) { glyph.position.y = h + 0.9; root.add(glyph); }
  root.userData.editorOnly = true; return root;
}
// view glyphs (editor): a side-on arrow (side), an eye looking down (top), a cube (free), a film frame (rooms)
function viewGlyph(kit, view, color) {
  const g = new THREE.Group(); const mt = kit.glow ? kit.glow(color) : new THREE.MeshBasicMaterial({ color });
  if (view === 'side') {
    const s = new THREE.Shape(); s.moveTo(-1.4, 0.25); s.lineTo(0.6, 0.25); s.lineTo(0.6, 0.7); s.lineTo(1.5, 0); s.lineTo(0.6, -0.7); s.lineTo(0.6, -0.25); s.lineTo(-1.4, -0.25); s.closePath();
    const m = new THREE.Mesh(new THREE.ShapeGeometry(s), mt); g.add(m); const b = m.clone(); b.rotation.y = Math.PI; g.add(b);
  } else if (view === 'top') {
    const m = new THREE.Mesh(new THREE.TorusGeometry(0.9, 0.14, 8, 28), mt); m.rotation.x = Math.PI / 2; g.add(m);
    const p = new THREE.Mesh(new THREE.ConeGeometry(0.45, 1.1, 16), mt); p.rotation.x = Math.PI; p.position.y = -0.2; g.add(p);
  } else if (view === 'rooms') {
    for (const [x, y, w, h] of [[0, 0.7, 2.4, 0.18], [0, -0.7, 2.4, 0.18], [-1.15, 0, 0.18, 1.5], [1.15, 0, 0.18, 1.5]]) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.12), mt); m.position.set(x, y, 0); g.add(m); }
    const c = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 8), mt); g.add(c);
  } else { const m = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.1, 1.1), mt); m.rotation.set(0.5, 0.7, 0); g.add(m); }
  return g;
}

// side block: terrain block (soil tiles stay square at any scale) + a crisp lip under the top edge on all four sides
function blockMesh(part, kit) {
  const sc = scl(part), style = str(part, 'style', 'grass', STYLES);
  // small blocks: a smaller bevel and no lip, so the visual keeps hugging the box collider
  const wmin = Math.min(2 * sc[0], 2 * sc[1], 3 * sc[2]);
  const g = kit.landBlock(2, 2, 3, style, { scale: sc, radius: Math.min(0.1, wmin * 0.04) });
  const root = new THREE.Group(); root.add(g);
  if (part?.props?.lip !== false && wmin >= 1.2) {
    const c = LIP[style] ?? 0xf2e6c8, th = 0.13 / sc[1], out = 0.035, y = 2 - 0.3 / sc[1];
    root.add(cbox(2 + (2 * out) / sc[0], th, 3 - 0.24 / sc[2], 0, y, 0, c, kit), cbox(2 - 0.24 / sc[0], th, 3 + (2 * out) / sc[2], 0, y, 0, c, kit));
  }
  return root;
}
function ledgeMesh(part, kit) {
  const sc = scl(part), look = str(part, 'look', 'wood', ['wood', 'stone', 'metal', 'candy']);
  const soil = { wood: 'wood', stone: 'stone', metal: 'metal', candy: 'candy' }[look];
  const root = new THREE.Group(); root.add(kit.landBlock(3, 0.4, 2, soil, { scale: sc, radius: 0.06 }));
  // up-chevrons on top: "jump up through me"
  const n = Math.max(1, Math.round((3 * sc[0]) / 1.6)); const cm = kit.glow ? kit.glow(0xffffff, { opacity: 0.8 }) : new THREE.MeshBasicMaterial({ color: 0xffffff });
  for (let i = 0; i < n; i++) {
    const s = new THREE.Shape(); s.moveTo(-0.22, -0.12); s.lineTo(0, 0.12); s.lineTo(0.22, -0.12); s.lineTo(0.12, -0.12); s.lineTo(0, 0); s.lineTo(-0.12, -0.12); s.closePath();
    const m = new THREE.Mesh(new THREE.ShapeGeometry(s), cm); m.rotation.x = -Math.PI / 2; m.scale.set(1 / sc[0], 1 / sc[2], 1); m.position.set(-1.5 + (3 * (i + 0.5)) / n, 0.41 + 0.004 / sc[1], 0.45); root.add(m);
  }
  const legs = Math.max(0, num(part, 'legs', 3));
  if (legs > 0.05) {
    const pc = { wood: 0x8a5a33, stone: 0x8d8a85, metal: 0x6f7c88, candy: 0xff8fc4 }[look], pw = 0.24 / sc[0], pd = 0.24 / sc[2], ph = legs / sc[1];
    for (const x of [-1.5 + 0.35 / sc[0], 1.5 - 0.35 / sc[0]]) root.add(cbox(pw, ph, pd, x, -ph / 2, -0.62, pc, kit));
    if (legs > 1.2) root.add(cbox(3 - 0.7 / sc[0], 0.14 / sc[1], pd * 0.8, 0, -Math.min(ph * 0.5, 1.1 / sc[1]), -0.62, pc, kit));
  }
  return root;
}
const WALL_SOIL = { stone: 'castle', brick: 'brick', hedge: 'moss', crystal: 'ice' };
const WALL_CAP = { stone: 0xe9e3d4, brick: 0xf1cfa2, hedge: 0xa8ec7c, crystal: 0xe8fbff };
function wallMesh(part, kit) {
  const sc = scl(part), look = str(part, 'look', 'stone', Object.keys(WALL_SOIL));
  const root = new THREE.Group(); root.add(kit.landBlock(4, 2.5, 1, WALL_SOIL[look], { scale: sc, radius: 0.06 }));
  const o = 0.07; root.add(cbox(4 + (2 * o) / sc[0], 0.18 / sc[1], 1 + (2 * o) / sc[2], 0, 2.5 + 0.09 / sc[1] - 0.02 / sc[1], 0, WALL_CAP[look], kit));
  return root;
}
const BACKDROPS = {
  hills: [0, 0xb6dfa8, 0x8fcb84, 0x6ab36a], forest: [0, 0x9cc8a0, 0x6fa77a, 0x4f8a5f], castle: [0, 0xc9b8e0, 0xa797c8, 0x8475ab],
  city: [0, 0xb8c8dc, 0x98adc6, 0x7890ad], cave: [0, 0x6a5f80, 0x574d6c, 0x463d5a], clouds: [0, 0xffffff, 0xf2f9ff, 0xe4f2ff],
};
// layered silhouettes: shapes are deterministic in the look (no randomness), flat panels facing +Z
function backdropMesh(part, kit) {
  const look = str(part, 'look', 'hills', Object.keys(BACKDROPS)); const cols = BACKDROPS[look]; const W = 24, H = 10;
  const root = new THREE.Group(); let seed = look.length * 7 + 3; const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed % 1000) / 1000; };
  // unlit pastel layers (scenery far away: no shading, the real sky shows above them)
  const flat = (shape, color, z) => { const m = new THREE.Mesh(new THREE.ShapeGeometry(shape, 10), new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, fog: true })); m.position.z = z; root.add(m); return m; };
  for (let layer = 0; layer < 3; layer++) {
    const s = new THREE.Shape(); const top = H * (0.62 - layer * 0.16); s.moveTo(-W / 2, 0);
    const steps = 14;
    for (let i = 0; i <= steps; i++) {
      const x = -W / 2 + (W * i) / steps; let y = top;
      if (look === 'hills' || look === 'clouds') y = top * (0.75 + 0.25 * Math.sin(i * 0.9 + layer * 1.7));
      else if (look === 'forest') y = top * (i % 2 ? 1 : 0.72 + 0.1 * rnd());
      else if (look === 'castle' || look === 'city') y = top * (i % 3 === 0 ? 1.1 : 0.7 + 0.15 * ((i + layer) % 2));
      else if (look === 'cave') y = top * (0.55 + 0.35 * Math.abs(Math.sin(i * 1.3 + layer)));
      if (look === 'castle' || look === 'city') { s.lineTo(x, y); if (i < steps) s.lineTo(x + W / steps, y); } else s.lineTo(x, y);
    }
    s.lineTo(W / 2, 0); s.closePath(); flat(s, cols[layer + 1], -0.16 + layer * 0.08);
  }
  return root;
}
function doorMesh(part, kit) {
  const root = new THREE.Group(); const frame = 0x7b5a3c, glow = 0x8fd0ff;
  root.add(cbox(0.4, 3.2, 0.7, -1.0, 1.6, 0, frame, kit), cbox(0.4, 3.2, 0.7, 1.0, 1.6, 0, frame, kit), cbox(2.4, 0.42, 0.78, 0, 3.0, 0, frame, kit));
  const arch = kit.mesh(new THREE.TorusGeometry(0.8, 0.16, 8, 20, Math.PI), frame); arch.position.set(0, 2.55, 0); root.add(arch);
  const pane = kit.mesh(new THREE.PlaneGeometry(1.6, 2.5), glow, { transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false }); pane.position.set(0, 1.3, -0.08); root.add(pane);
  // chevrons pointing into the screen (the other layer)
  const cm = kit.glow ? kit.glow(0xffffff, { opacity: 0.95 }) : new THREE.MeshBasicMaterial({ color: 0xffffff });
  for (const y of [0.85, 1.45]) { const s = new THREE.Shape(); s.moveTo(-0.45, 0); s.lineTo(0, 0.38); s.lineTo(0.45, 0); s.lineTo(0.3, 0); s.lineTo(0, 0.24); s.lineTo(-0.3, 0); s.closePath(); const m = new THREE.Mesh(new THREE.ShapeGeometry(s), cm); m.position.set(0, y, 0.02); root.add(m); }
  root.add(cbox(2.0, 0.12, 0.9, 0, 0.06, 0, 0xb08a5c, kit));
  // Recess the frame behind the walking plane so side-on entry stays clear.
  for (const child of root.children) child.position.z -= .95;
  root.userData.refs = { pane }; return root;
}
function shutterMesh(part, kit) {
  const root = new THREE.Group(); const frame = 0x5e5a66, bar = 0xb9bdc8;
  root.add(cbox(0.36, 3.2, 0.6, -2.0, 1.6, 0, frame, kit), cbox(0.36, 3.2, 0.6, 2.0, 1.6, 0, frame, kit), cbox(4.4, 0.34, 0.66, 0, 3.2, 0, frame, kit));
  const bars = new THREE.Group();
  for (let i = 0; i < 6; i++) { const m = kit.mesh(new THREE.CylinderGeometry(0.09, 0.09, 2.95, 10), bar); m.position.set(-1.55 + i * 0.62, 1.48, 0); bars.add(m); const tip = kit.mesh(new THREE.ConeGeometry(0.14, 0.28, 10), bar); tip.rotation.x = Math.PI; tip.position.set(-1.55 + i * 0.62, 0.08, 0); bars.add(tip); }
  for (const y of [0.9, 2.2]) { const m = kit.mesh(new THREE.BoxGeometry(3.7, 0.14, 0.16), bar); m.position.set(0, y, 0); bars.add(m); }
  root.add(bars);
  const lamp = kit.mesh(new THREE.SphereGeometry(0.16, 12, 8), 0xff5a4d, { emissive: 0xff2a1a }); lamp.position.set(0, 3.5, 0.2); root.add(lamp);
  root.userData.refs = { bars, lamp }; return root;
}

// The 2D Path as the editor shows it: a see-through curtain standing on the line, arrows running the way "right" goes, and a post at each
// open end. Metres; the part is not resized (its points are its shape).
const PATH_BLUE = 0x6f8cff, PATH_TALL = 3;
function pathMesh(part, kit) {
  const root = new THREE.Group(), b = bandOf(part), yaw = (((+part.rot || 0) * 90 + (+part.yaw || 0)) * Math.PI) / 180, [ox, , oz] = part.pos || [0, 0, 0], c = Math.cos(yaw), s = Math.sin(yaw);
  const at = (d, side = 0) => { const p = b.pos(d, side), x = p.x - ox, z = p.z - oz; return [x * c - z * s, x * s + z * c]; };
  const n = Math.max(2, Math.ceil(b.length / 0.6)), pos = [], idx = [], strip = [], sidx = [];
  for (let i = 0; i <= n; i++) {
    const d = (b.length * i) / n, [x, z] = at(d), [x0, z0] = at(d, -0.09), [x1, z1] = at(d, 0.09);
    pos.push(x, 0, z, x, PATH_TALL, z); strip.push(x0, 0.05, z0, x1, 0.05, z1);
    if (i < n) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); sidx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
  }
  const geo = (P, I) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); return g; };
  const flat = (opacity, color = PATH_BLUE) => new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, side: THREE.DoubleSide, depthWrite: opacity >= 1 });
  root.add(new THREE.Mesh(geo(pos, idx), flat(0.13)), new THREE.Mesh(geo(strip, sidx), flat(1)));
  const arrow = new THREE.Shape(); arrow.moveTo(-0.7, 0.16); arrow.lineTo(0.15, 0.16); arrow.lineTo(0.15, 0.48); arrow.lineTo(0.8, 0); arrow.lineTo(0.15, -0.48); arrow.lineTo(0.15, -0.16); arrow.lineTo(-0.7, -0.16); arrow.closePath();
  const ag = new THREE.ShapeGeometry(arrow), am = flat(0.75), k = Math.max(1, Math.round(b.length / 7));
  for (let i = 0; i < k; i++) { const d = (b.length * (i + 0.5)) / k, [x, z] = at(d), m = new THREE.Mesh(ag, am); m.position.set(x, 1.6, z); m.rotation.y = b.heading(d) - yaw - Math.PI / 2; root.add(m); }
  if (!b.closed) for (const [d, color] of [[0, 0x37c978], [b.length, 0xff7d5c]]) { const [x, z] = at(d), m = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, PATH_TALL, 10), flat(1, color)); m.position.set(x, PATH_TALL / 2, z); root.add(m); }
  root.userData.editorOnly = true; return root;
}
function pathBox(part) {
  const b = bandOf(part), yaw = (((+part.rot || 0) * 90 + (+part.yaw || 0)) * Math.PI) / 180, [ox, , oz] = part.pos || [0, 0, 0], c = Math.cos(yaw), s = Math.sin(yaw), lo = [Infinity, Infinity], hi = [-Infinity, -Infinity];
  for (let d = 0; d <= b.length + 0.99; d++) { const p = b.pos(Math.min(d, b.length)), x = p.x - ox, z = p.z - oz, q = [x * c - z * s, x * s + z * c]; for (const k of [0, 1]) { lo[k] = Math.min(lo[k], q[k]); hi[k] = Math.max(hi[k], q[k]); } }
  return { size: [Math.max(0.5, hi[0] - lo[0]), PATH_TALL, Math.max(0.5, hi[1] - lo[1])], base: [(lo[0] + hi[0]) / 2, 0, (lo[1] + hi[1]) / 2] };
}

// ---------------------------------------------------------------------------------------------------------------- defs
const VIEWS = ['side', 'top', 'free','first'];
const ZONE = [16, 10, 16], ROOM = [20, 8, 14];
export const VIEW_DEFS = [
  VW({id:'vw_move_zone',category:'logic',label:'Move Zone',scaleMode:'xyz',size:ZONE,accepts:['appear','vanish','toggle'],
    tags:['moves','zone','abilities','jump','restrict','field','movement','lives','death','dying','penalty','free','exception','tower'],
    description:'Other rules inside this volume: Lad’s moves, and what dying costs (a tower where nothing is lost, say). Set them below. The camera stays as it is. Higher priority wins for each rule.',
    props:{name:T('Name','','Optional label'),priority:N('Priority',1,0,9,1,'Smaller fields win ties')},
    buildMesh:(part,kit)=>volumeMesh(kit,...ZONE,0xb083ef,viewGlyph(kit,'side',0xb083ef)),colliders:()=>[]}),
  VW({ id: 'vw_view_zone', category: 'logic', label: 'View Zone', scaleMode: 'xyz', size: ZONE, accepts: ['appear', 'vanish', 'toggle'],
    tags: ['view', 'zone', 'volume', 'side', 'scroller', '2d', 'top', 'down', 'topdown', 'free', 'switch', 'blend'],
    description: 'Invisible area that switches the view while the hero is inside: side-scroller, top-down or free 3D, with a smooth blend in and out. Scale it over the area. Side zones run along the arrow (Direction)',
    props: { name: T('Name', '', 'Rules (viewChanged) can use this'), view: S('View', VIEWS, 'side', 'side: a side-on lane through the middle of the zone. top: a camera above with 8-way movement. free: the normal 3D camera (inside a side or top level)'),
      direction: N('Direction (deg)', 90, -180, 180, 15, 'side: which way the run goes (adds to the part yaw; 90 = toward +X). top: screen up'),
      blend: N('Blend (s)', 0.8, 0, 3, 0.1, 'Seconds to blend the camera in and out. 0 = cut'), priority: N('Priority', 1, 0, 9, 1, 'Higher wins where zones overlap'),
      dist: N('Camera distance (m)', 0, 0, 45, 0.5, '0 = the level setting') },
    buildMesh: (part, kit) => { const v = str(part, 'view', 'side', VIEWS); return volumeMesh(kit, ZONE[0], ZONE[1], ZONE[2], VIEW_COLORS[v], viewGlyph(kit, v, VIEW_COLORS[v])); }, colliders: () => [] }),
  VW({ id: 'vw_room_zone', category: 'logic', label: 'View Room', scaleMode: 'xyz', size: ROOM, accepts: ['appear', 'vanish'],
    tags: ['room', 'screen', 'fixed', 'camera', 'dungeon', 'screen scroll', 'bounds', 'lock', 'reset', 'volume', 'zone'],
    description: 'A room for the camera: with the Fixed rooms view each room is one screen (scroll or flip between rooms); with Top-down or Side-scroller it keeps the camera inside the room. Can lock its Shutters until every enemy inside is down, and reset its enemies when you come back',
    props: { name: T('Name', '', 'Rules (roomEntered, roomCleared) use this'), camera: S('Camera', ['level', 'angled', 'top', 'side', 'follow'], 'level', 'level: the level setting. angled / top: one fixed shot of the whole room. side: a side-on room (lane along the room). follow: the camera follows inside the room bounds'),
      transition: S('Transition in', ['level', 'scroll', 'flip', 'cut'], 'level', 'How the screen changes when you walk in'),
      lock: S('Lock-in', ['off', 'clear'], 'off', 'clear: Shutters in this room close behind you until every enemy inside is defeated'),
      reset: S('Enemies reset', ['level', 'yes', 'no'], 'level', 'Defeated enemies come back when you leave and re-enter') },
    buildMesh: (part, kit) => volumeMesh(kit, ROOM[0], ROOM[1], ROOM[2], VIEW_COLORS.rooms, viewGlyph(kit, 'rooms', VIEW_COLORS.rooms)), colliders: () => [] }),
  VW({ id: 'vw_path', category: 'logic', label: '2D Path', scaleMode: 'none', size: [38, PATH_TALL, 9], accepts: ['appear', 'vanish'],
    tags: ['2d', '2.5d', 'path', 'band', 'side', 'scroller', 'curve', 'bend', 'loop', 'spiral', 'tower', 'paper', 'lane', 'platformer', 'section', 'level'],
    description: 'Turns the game 2D along a line you draw. The line can bend, loop and cross itself. Lad runs left and right on it and the camera swings round with him. Put him on it for a whole 2D level, or let him walk onto an end for a 2D section',
    props: { name: T('Name', '', 'Rules (viewChanged) and the pieces built on it use this'),
      closed: B('Joined into a loop', false, 'The end runs straight back into the start'),
      corners: S('Corners', ['smooth', 'round'], 'smooth', 'smooth: one flowing curve through every point. round: straight runs with rounded corners'),
      radius: N('Corner size (m)', 6, 1, 30, 0.5, 'round corners: how wide they swing'),
      ends: S('At the ends', ['open', 'wall'], 'open', 'open: he steps off into 3D, and back on the same way. wall: he can go no further'),
      gate: N('Way in, width (m)', 4.8, 1, 40, 0.2, 'open ends: how far to the side of the end he can be and still step onto the path'),
      flip: B('Swap to 3D', false, 'The Flip button lets him leave the path for a while and step back onto it anywhere'),
      dist: N('Camera distance (m)', 15, 6, 40, 0.5, 'Inside a tight bend the camera comes closer by itself'), height: N('Camera height (m)', 1.8, -4, 8, 0.2, 'How far above his feet the camera looks'),
      ahead: N('Look ahead (m)', 2.6, 0, 8, 0.2, 'How far in front of him the camera looks'),
      cross: S('At crossings', ['choose', 'straight'], 'choose', 'choose: where paths cross at the same height, Up takes the way into the picture and Down the way out of it. A path that ends on another one runs on into it. straight: he always goes straight on'),
      turns: S('When gravity turns', ['level', 'roll'], 'level', 'level: the picture stays as it is, and Lad walks up walls and along ceilings in it. roll: the picture turns over with him, so that he always stands upright in it'),
      front: S('In front of the path', ['clear', 'keep'], 'clear', 'clear: whatever would stand between the camera and the path is left out of the picture. keep: it can hide him') },
    sizeFor: (part) => pathBox(part).size, baseFor: (part) => pathBox(part).base, buildMesh: pathMesh, colliders: () => [] }),
  VW({ id: 'vw_path_land', category: 'land', label: 'Path Land', hideWash: true, scaleMode: 'xyz', size: LAND, create: undefined,
    tags: ['ground', 'terrain', 'block', 'bend', 'curve', '2d', '2.5d', 'path', 'side', 'platform'],
    description: 'Ground that bends along a 2D Path. Make it longer, taller or deeper and it keeps following the line. As a planet, Lad can walk all the way round it',
    props: { rise: N('Climb (m)', 0, -20, 20, 0.5, 'How much higher the far end is: a ramp along the path'), sides: { type: 'select', hidden: true, options: ['v2', 'v1'], default: 'v2' }, grass: { type: 'faces', hidden: true, default: ['top'] }, join: { type: 'select', hidden: true, options: ['on', 'off'], default: 'on' } },
    appearanceOptions: [{ key: 'sides', label: 'Sides', options: [['v2', 'Stepped'], ['v1', 'Strata']], tip: 'Stepped: chunky stepped layers. Strata: soft painted bands.' }, JOIN],
    palette: [{ key: 'grass', label: 'Grass', design: () => GRASS_DESIGN }, { key: 'earth', label: 'Earth', design: (part) => EARTH_DESIGN[part?.props?.sides === 'v1' ? 'v1' : 'v2'] }], grassFaces: true, wholePlanet: true,
    sizeFor: (part) => bandLandBox(part).size, baseFor: (part) => bandLandBox(part).base,
    joins: true, joinsAs: 'terrain_block', landShape: pathShape, planetKind: 'drawn', planetShape: pathPlanet,
    buildMesh: (part, kit, joined) => (isPlanet(part) ? wholeSkin(groundSkin(pathPlanet(part, true)), part, scaleOf(part)) : joined?.[0]?.land ? landGroup(joined.map((q) => q.land), { sides: part.props?.sides === 'v1' ? 'v1' : 'v2', scale: scaleOf(part), palette: part.props?.$look?.palette, peak: joined.like?.peak }) : bandLandMesh(part)), colliders: (part) => (isPlanet(part) ? planetColliders(pathPlanet(part, true), scaleOf(part)) : bandLandColliders(part)) }),
  VW({ id: 'vw_layer_door', category: 'contraptions', label: 'Layer Door', scaleMode: 'none', size: [2.4, 3.4, 0.8], accepts: ['lock', 'unlock'],
    tags: ['door', 'layer', 'depth', 'back', 'front', 'side', 'scroller', '2d', 'path'],
    description: 'Side-scroller doorway between depth layers, or between two 2D Paths: press Interact (or Up) in front of it and the hero steps to the next layer or the other path. Put one on each side',
    props: { to: S('Leads to', ['next', '1', '2', '3'], 'next', 'next: the next layer (wraps to the front). 1 = front layer'), path: T('Leads to path', '', 'On a 2D Path: the name of the path it leads to. Empty: the nearest other one'), name: T('Name', '', 'Rules can lock / unlock it'), alignField:B('Stand on local floor',true,'Turn the doorway and its solid frame with gravity. A tilted motion path sets its own orientation.') },
    buildMesh: doorMesh, colliders: () => [box(.4,3.2,.7,[-1,0,-.95]),box(.4,3.2,.7,[1,0,-.95]),box(2.4,.52,.78,[0,2.79,-.95])] }),
  VW({ id: 'vw_shutter', category: 'contraptions', label: 'Room Shutter', scaleMode: 'none', size: [4.4, 3.5, 0.7], accepts: ['open', 'close', 'toggle'],
    tags: ['door', 'shutter', 'bars', 'gate', 'lock', 'room', 'dungeon', 'arena', 'clear'],
    description: 'Iron bars for a doorway. Clear mode: drops shut while the hero is in its View Room with enemies left, rises when the room is clear. Channel mode: open while the channel is on',
    props: { mode: S('Mode', ['clear', 'channel'], 'clear', 'clear: works with the View Room it stands in (or its Name). channel: open while the channel is on'),
      name: T('Room name', '', 'clear: the View Room it belongs to (blank = the room it stands in)'), channel: T('Channel', 'A', 'channel mode') },
    buildMesh: shutterMesh, colliders: () => [box(4.4, 3.4, 0.6)] }),
  VW({ id: 'vw_block', category: 'land', label: 'Side Block', scaleMode: 'xyz', size: [2, 2, 3], create: undefined,
    tags: ['block', 'ground', 'terrain', 'side', 'scroller', '2d', 'platform', 'floor', 'wall'],
    description: 'Terrain block made to read side-on: a crisp lip under the top edge marks every ledge. Stretch it into floors, walls and pillars; the tiles stay square',
    props: { style: S('Style', STYLES, 'grass', 'Surface'), lip: B('Edge lip', true, 'The bright edge line under the top') },
    buildMesh: blockMesh, colliders: () => [box(2, 2, 3)] }),
  VW({ id: 'vw_ledge', goesOn: ['floor', 'wall'], category: 'land', label: 'Ledge Platform', scaleMode: 'xyz', size: [3, 0.4, 2], measures: { also: ['legs'] }, create: undefined,
    tags: ['ledge', 'platform', 'jump', 'through', 'semisolid', 'oneway', 'side', 'scroller', '2d'],
    description: 'Jump up through it from below, land on top. Support posts (Posts) reach down behind it so it reads as a ledge side-on',
    props: { legs: N('Posts (m)', 3, 0, 24, 0.5, 'How far the support posts reach down (0 = floating)'), look: S('Look', ['wood', 'stone', 'metal', 'candy'], 'wood', 'Material') },
    buildMesh: ledgeMesh, colliders: () => [oneWay(3, 0.4, 2)] }),
  VW({ id: 'vw_dungeon_wall', category: 'land', label: 'Dungeon Wall', scaleMode: 'xyz', size: [4, 2.5, 1], create: undefined,
    tags: ['wall', 'dungeon', 'top', 'down', 'room', 'hedge', 'castle', 'maze'],
    description: 'Low wall with a bright cap: the room outlines read clearly from a top-down camera and never hide the hero. Stretch it along a room edge',
    props: { look: S('Look', Object.keys(WALL_SOIL), 'stone', 'stone, brick, hedge or crystal') },
    buildMesh: wallMesh, colliders: () => [box(4, 2.5, 1)] }),
  VW({ id: 'vw_backdrop', category: 'land', label: 'Backdrop', scaleMode: 'xyz', size: [24, 10, 0.5], accepts: [],
    tags: ['backdrop', 'background', 'scenery', 'parallax', 'side', 'scroller', '2d', 'hills', 'castle', 'decor'],
    description: 'Layered scenery panel for the back of a side-scroller: hills, forest, castle, city, cave or clouds. Parallax slides it with the camera so it feels far away',
    props: { look: S('Look', Object.keys(BACKDROPS), 'hills', 'Scenery'), parallax: N('Parallax', 0.4, 0, 0.9, 0.05, '0 = fixed; higher = farther away (moves with the camera)') },
    buildMesh: backdropMesh, colliders: () => [] }),
];
export default VIEW_DEFS;

// ---------------------------------------------------------------------------------------------------------------- showcase
let _show = null;
export const viewShowcase = () => (_show ||= [buildSideLevel({ showcase: true }), buildDungeonLevel({ showcase: true })]);
