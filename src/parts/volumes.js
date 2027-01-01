// Wave 1 stream V1-10 (Behaviours) owns. PLAN3 3.3 volume parts + the clockwork course enemies:
//   territory  named box / cylinder volume. Enemies inside it are assigned automatically (or by $ai.zone = name); native AI
//              only chases the hero inside it and walks back when it leaves (Turn back / Walk home / Cannot leave).
//   formation  N copies of any enemy evenly phased along a route (line, loop, circle or a named path track): a parade.
//   (CLOCKWORK_DEFS from src/parts/enemies_more.js are listed in src/parts/enemies.js with the other meadow enemies.)
// Both volumes are invisible in play (editor shows a tinted volume / route preview) and accept $motion, $hidden, $group.
import * as THREE from 'three';
import { Entity } from '../play/Entity.js';
import {inheritBorrow} from '../play/borrowForms.js';
import { registerTerritory, unregisterTerritory } from '../systems/behaviors.js';
import { routeLocalPts, routePath } from './enemies_more.js';
import { partGroups } from '../core/LevelStore.js';
import { makePath } from '../motion/Path.js';
import { registry } from '../registry.js';
import { hereFor } from '../systems/pieceEra.js';

const num = (v, d) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
const N = (label, def, min, max, step, tip) => ({ type: 'number', label, default: def, min, max, step, tip });
const S = (label, options, def, tip) => ({ type: 'select', label, options, default: def, tip });
const B = (label, def, tip) => ({ type: 'bool', label, default: def, tip });
const T = (label, def, tip) => ({ type: 'text', label, default: def, tip });
const TAU = Math.PI * 2;
const TERR_SIZE = [8, 3, 8];

// ------------------------------------------------------------------ territory
function territoryMesh(kit, part) {
  const cyl = part?.props?.shape === 'cyl', [w, h, d] = TERR_SIZE, col = 0xff5d5d;
  const g = new THREE.Group();
  const geo = cyl ? new THREE.CylinderGeometry(0.5, 0.5, 1, 40, 1, true) : new THREE.BoxGeometry(1, 1, 1);
  geo.translate(0, 0.5, 0); geo.scale(w, h, d);
  const m = new THREE.Mesh(geo, kit.mat(col, { transparent: true, opacity: 0.1, depthWrite: false, side: THREE.DoubleSide })); m.renderOrder = 3; g.add(m);
  const edges = new THREE.LineSegments(new THREE.EdgesGeometry(cyl ? new THREE.CylinderGeometry(0.5, 0.5, 1, 40, 1).translate(0, 0.5, 0).scale(w, h, d) : geo, 20), new THREE.LineBasicMaterial({ color: col, transparent: true, opacity: 0.85 }));
  g.add(edges);
  // ground ring of fence posts so the camp reads at a glance
  const posts = cyl ? 16 : 12;
  for (let i = 0; i < posts; i++) {
    let x, z; if (cyl) { const a = (i / posts) * TAU; x = Math.sin(a) * w / 2; z = Math.cos(a) * d / 2; } else { const per = 2 * (w + d), s = (i / posts) * per; if (s < w) { x = -w / 2 + s; z = -d / 2; } else if (s < w + d) { x = w / 2; z = -d / 2 + (s - w); } else if (s < 2 * w + d) { x = w / 2 - (s - w - d); z = d / 2; } else { x = -w / 2; z = d / 2 - (s - 2 * w - d); } }
    const p = kit.box(0.12, 0.5, 0.12, 0xb5532f); p.position.set(x, 0, z); g.add(p);
  }
  const pole = kit.cyl(0.05, 0.05, 2.2, 0x8a6a46, 8); pole.position.set(-w / 2 + 0.3, 0, -d / 2 + 0.3); g.add(pole);
  const flag = kit.box(0.7, 0.45, 0.04, col); flag.position.set(-w / 2 + 0.68, 1.7, -d / 2 + 0.3); g.add(flag);
  return g;
}
export class Territory extends Entity {
  constructor(part, ctx) {
    const vis = !!part.props?.visibleInPlay;
    super(part, ctx, vis ? {} : { object3D: new THREE.Group() });
    const pp = part.props || {};
    this.name = String(pp.name ?? '').trim() || 'camp';
    this.shape = pp.shape === 'cyl' ? 'cyl' : 'box';
    this.onExit = ['turn', 'home', 'stuck'].includes(pp.onExit) ? pp.onExit : 'turn';
    this.aggro = ['inside', 'never', 'always'].includes(pp.aggro) ? pp.aggro : 'inside';
    this.autoAssign = pp.autoAssign !== false;
    this.isTerritory = true;
    registerTerritory(ctx, this);
  }
  dims() { return { hx: (TERR_SIZE[0] * (this.scale.x || 1)) / 2, h: TERR_SIZE[1] * (this.scale.y || 1), hz: (TERR_SIZE[2] * (this.scale.z || 1)) / 2 }; }
  volume() { const d = this.dims(); return 4 * d.hx * d.hz * d.h; }
  toLocal(p) {
    // Territories keep their authored world transform. A projected actor
    // passes its own local positions here, including plain guard waypoints.
    const frame = this.ctx.worldRef?.gravity?.inFrame;
    const q = frame ? new THREE.Vector3().copy(p).applyQuaternion(frame.q) : p;
    const dx = q.x - this.pos.x, dz = q.z - this.pos.z, c = Math.cos(-this.yaw), s = Math.sin(-this.yaw);
    return { x: dx * c + dz * s, y: q.y - this.pos.y, z: -dx * s + dz * c };
  }
  // inset > 0: must be at least that far inside; inset < 0: tolerance outside. Vertical: 1 m below to 1 m above the box.
  contains(p, inset = 0) {
    if (!p) return false; const l = this.toLocal(p), d = this.dims();
    if (l.y < -1 || l.y > d.h + 1) return false;
    if (this.shape === 'cyl') { const rx = d.hx - inset, rz = d.hz - inset; if (rx <= 0 || rz <= 0) return false; return (l.x / rx) ** 2 + (l.z / rz) ** 2 <= 1; }
    return Math.abs(l.x) <= d.hx - inset && Math.abs(l.z) <= d.hz - inset;
  }
  clampInside(p, inset = 0) {
    const l = this.toLocal(p), d = this.dims();
    if (this.shape === 'cyl') { const rx = Math.max(0.05, d.hx - inset), rz = Math.max(0.05, d.hz - inset), k = Math.hypot(l.x / rx, l.z / rz); if (k > 1) { l.x /= k; l.z /= k; } }
    else { l.x = Math.max(-d.hx + inset, Math.min(d.hx - inset, l.x)); l.z = Math.max(-d.hz + inset, Math.min(d.hz - inset, l.z)); }
    const c = Math.cos(this.yaw), s = Math.sin(this.yaw), frame = this.ctx.worldRef?.gravity?.inFrame;
    p.x = this.pos.x + l.x * c + l.z * s; p.z = this.pos.z - l.x * s + l.z * c;
    if (frame) {
      // World height is also a walking direction on a wall.
      const vertical = Math.abs(1 - 2 * (frame.q.x ** 2 + frame.q.z ** 2));
      const y = vertical > .999 ? l.y : Math.max(-1 + inset, Math.min(d.h + 1 - inset, l.y));
      const local = new THREE.Vector3(p.x, this.pos.y + y, p.z).applyQuaternion(frame.inv);
      p.x = local.x; p.y = local.y; p.z = local.z;
    }
    return p;
  }
  members() { return (this.ctx.entities || this.ctx.world?.entities || []).filter((e) => e?.behavior?.zone === this); }
  dispose() { this._disposed = true; unregisterTerritory(this.ctx, this); }
}
const territory = {
  id: 'territory', category: 'enemies', label: 'Territory', scaleMode: 'xyz', size: TERR_SIZE, tags: ['territory', 'zone', 'camp', 'fence', 'leash', 'roam', 'area', 'volume', 'enemies'],
  description: 'Fenced roaming area for enemies (scale it to fit). Enemies standing inside belong to it: they only chase you inside and turn back at its edge. Name it to assign enemies elsewhere.',
  props: {
    name: T('Name', 'camp', 'Enemies pick it with Behaviour > Territory = this name'),
    shape: S('Shape', ['box', 'cyl'], 'box', 'Box or round (cylinder) area'),
    onExit: S('At the edge, enemies', ['turn', 'home', 'stuck'], 'turn', 'Turn: turn back inside. Home: give up and walk all the way home. Stuck: cannot leave even when knocked'),
    aggro: S('They chase you', ['inside', 'never', 'always'], 'inside', 'Inside: only while you are inside. Never: pure obstacles. Always: anywhere (but still turn back at the edge)'),
    autoAssign: B('Claim enemies inside', true, 'Enemies placed inside belong to it automatically'),
    visibleInPlay: B('Visible in play', false, 'Show the tinted volume while playing (for testing)'),
  },
  emits: [], accepts: ['appear', 'vanish', 'toggle'],
  buildMesh: (part, kit) => territoryMesh(kit, part),
  create: (part, ctx) => new Territory(part, ctx),
};

// ------------------------------------------------------------------ formation (parade)
function slotsOf(part, n) { // world-free slot positions (part-local) for the editor preview
  const r = routeLocalPts(part.props || {}); const P = makePath({ pts: r.pts, closed: r.closed }); const L = P.length; const out = [];
  const loop = r.closed || part.props?.repeat === 'loop';
  for (let i = 0; i < n; i++) { const u = (i / n) * (loop ? L : 2 * L); const m = loop ? u % L : (u % (2 * L) <= L ? u % (2 * L) : 2 * L - (u % (2 * L))); out.push(P.at(m, {})); }
  return { r, P, out };
}
// the ground the route covers, for the outline in the editor
function routeBox(part) { const p = routeLocalPts(part.props?.shape ? part.props : { ...part.props, shape: 'loop' }).pts, xs = p.map((q) => q[0]), zs = p.map((q) => q[2]); return { x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) }; }
export class Formation extends Entity {
  constructor(part, ctx) {
    super(part, ctx, { object3D: new THREE.Group() });
    this.props = part.props || {}; this.noSlow = true; this.alwaysActive = true; this.members = []; this._spawned = false; this.groups = partGroups(part);
  }
  update() { if (!this._spawned) { this._spawned = true; try { this.spawnAll(); } catch (e) { console.error('[formation]', e); } } }
  spawnAll() {
    const pp = this.props, type = !pp.enemy || pp.enemy === 'enemy_walker' ? hereFor('enemy_walker', this.ctx.level) : pp.enemy, def = this.ctx.registry?.getDef?.(type);
    if (!def || def.category !== 'enemies') { console.warn('[formation] not an enemy type:', type); return; }
    const n = Math.max(1, Math.min(24, Math.round(num(pp.count, 4))));
    const path = routePath(this.ctx, this.part, this.pos, this.yaw); const L = path.length;
    const closed = !!path.closed, loop = closed || pp.repeat === 'loop';
    // $ai path points relative to the formation origin (world axes), shared by every member; phases i/N
    const pts = path.pts.map((q) => [q[0] - this.pos.x, q[1] - this.pos.y, q[2] - this.pos.z]);
    for (let i = 0; i < n; i++) {
      const u = (i / n) * (loop ? L : 2 * L); const s = loop ? u % L : (u % (2 * L) <= L ? u % (2 * L) : 2 * L - (u % (2 * L)));
      const p = path.at(s, {}); const t = path.tangentAt(s, {});
      const ai = { mode: 'path', pts, origin: [this.pos.x, this.pos.y, this.pos.z], closed, repeat: loop ? 'loop' : 'pingpong', speed: Math.max(0.2, num(pp.speed, 2)), phase: i / n,
        facing: pp.facing || 'travel', aggro: pp.aggro || 'never', sight: num(pp.sight, 6) };
      if (pp.zone) ai.zone = pp.zone;
      const props = inheritBorrow(this.part,{ $ai: ai });
      if (this.groups.length) props.$group = this.groups.length === 1 ? this.groups[0] : [...this.groups];
      try { const e = this.ctx.spawn?.(type, { pos: [p.x, p.y, p.z], yawRad: Math.atan2(t.x, t.z), props }); if (e) this.members.push(e); } catch (err) { console.error(err); }
    }
    const G = this.ctx.rules?.groups; if (G?.remove) for (const g of this.groups) { try { G.remove(this, g); } catch (e) {} }
  }
  onActiveChange(on) { for (const m of this.members) if (m && m.alive !== false) { try { m.setActive?.(on, { fx: true }); } catch (e) {} } }
  dispose() { this.members.length = 0; }
}
const onRoute = (shape) => (part) => (part?.props?.shape || 'loop') === shape;
const formation = {
  id: 'formation', category: 'enemies', label: 'Parade', scaleMode: 'none', size: [7, 1.9, 7],
  measures: (part) => ({ loop: { x: 'width', z: 'depth' }, circle: { x: 'radius', z: 'radius' }, line: { z: 'length' } })[part.props?.shape || 'loop'] || {},
  sizeFor: (part) => { const b = routeBox(part); return [b.x1 - b.x0 + 1, 1.9, b.z1 - b.z0 + 1]; }, baseFor: (part) => { const b = routeBox(part); return [(b.x0 + b.x1) / 2, 0, (b.z0 + b.z1) / 2]; },
  tags: ['formation', 'parade', 'conga', 'group', 'line', 'loop', 'circle', 'path', 'enemies', 'clockwork'],
  description: 'Lines up several copies of any enemy evenly spaced along a route (a line, a loop, a circle or a named path track) and keeps them walking it in step. Same every attempt.',
  props: {
    enemy: { type: 'parttype', category: 'enemies', label: 'Enemy', default: 'enemy_walker', tip: 'Which enemy marches in the parade' },
    count: N('How many', 4, 1, 24, 1, 'Number of enemies, evenly spaced'),
    shape: S('Route', ['loop', 'circle', 'line', 'track'], 'loop', 'Loop: rectangle around this marker. Circle: around it. Line: straight ahead. Track: a named path track'),
    width: { ...N('Loop width (m)', 6, 1, 64, 0.5, 'Rectangle width for the Loop route'), showIf: onRoute('loop') },
    depth: { ...N('Loop depth (m)', 6, 1, 64, 0.5, 'Rectangle depth for the Loop route'), showIf: onRoute('loop') },
    radius: { ...N('Circle radius (m)', 4, 0.5, 32, 0.25, 'Radius for the Circle route'), showIf: onRoute('circle') },
    length: { ...N('Line length (m)', 10, 1, 64, 0.5, 'Length for the Line route'), showIf: onRoute('line') },
    track: { ...T('Track name', '', 'Name of a Path Track part (Route = Track)'), showIf: onRoute('track') },
    speed: N('Speed (m/s)', 2, 0.2, 10, 0.1, 'Marching speed'),
    repeat: S('Line / track ends', ['pingpong', 'loop'], 'pingpong', 'Pingpong: turn around at the ends. Loop: start over (closed routes always loop)'),
    facing: S('Faces', ['travel', 'fixed', 'player'], 'travel', 'Where the enemies look while marching'),
    aggro: S('Notices the hero', ['never', 'inZone', 'native'], 'never', 'Never: a pure obstacle. Only inside its territory / As designed: breaks ranks to chase, then rejoins in step'),
    zone: T('Territory', '', 'Territory name the marchers are fenced into (blank = none)'),
    sight: N('Notice range (m)', 6, 1, 30, 0.5, 'How close the hero must come before a marcher notices'),
  },
  emits: [], accepts: ['appear', 'vanish', 'toggle'],
  buildMesh: (part, kit) => {
    const g = new THREE.Group(); const n = Math.max(1, Math.min(24, Math.round(num(part.props?.count, 4))));
    const { r, out } = slotsOf(part, n);
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([...r.pts, ...(r.closed ? [r.pts[0]] : [])].map(([x, y, z]) => new THREE.Vector3(x, y + 0.08, z))), new THREE.LineBasicMaterial({ color: 0xffd23f, transparent: true, opacity: 0.9 }));
    g.add(line);
    const base = kit.cyl(0.35, 0.45, 0.25, 0xffd23f, 16); g.add(base);
    const def = registry?.getDef?.(part.props?.enemy || 'enemy_walker');
    for (const p of out) {
      let m = null; try { const props = {}; for (const k in def?.props || {}) if (def.props[k]?.default !== undefined) props[k] = def.props[k].default; m = def?.buildMesh?.({ type: def.id, pos: [0, 0, 0], scale: [1, 1, 1], props }, kit) || null; } catch (e) { m = null; }
      if (!m) { m = kit.sphere(0.35, 0xff6b6b); }
      m.position.set(p.x, p.y, p.z); g.add(m);
    }
    return g;
  },
  create: (part, ctx) => new Formation(part, ctx),
};

export default [territory, formation];
