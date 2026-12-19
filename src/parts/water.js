// V1-07 Water parts (PLAN3 3.4). Every body is a WaterBody (src/water/body.js): any size, any liquid, rises / drains by rule
// (waterLevel, drain) or channel, accepts $motion (moving water carries swimmers), and draws with the shared water materials
// (src/water/render.js). Zones (current, whirl, bubble_stream, waterfall base) push swimmers through ctx.water.
//   water          box pool, unlimited size (scale it)          water_round   round / oval pool
//   water_blob     floating ball or pill of water (free swim)   water_tube    water tube swept along a path (free swim)
//   water_poly     lake / river of any outline                  water_sea     level-wide sea at its height (optional tide)
//   current        pushes swimmers along its arrow             whirl         whirlpool: spins, pulls in, sucks down
//   bubble_stream  lifts swimmers and refills air               waterfall     falling sheet with foam, mist and a push at its base
// Old levels: 'water' and 'waterfall' keep their ids, sizes, colliders and look (props default to the old behaviour).
import * as THREE from 'three';
import { Entity } from '../play/Entity.js';
import { partYaw } from '../core/math.js';
import { scaleOf, burst } from '../gfx/partkit.js';
import { waterCollider, tubeCurve } from '../water/index.js';
import { WaterBody, hideEditorOnly } from '../water/body.js';
import { waterMaterial, waterMesh, gridSurface, discSurface, polySurface, walls, rectPts, circlePts, seaSurface, blobSphere, tubeGeometry, mergeSimple, LIQUID_KEYS, liquidOf } from '../water/render.js';
import { tubePoints, tubeClosed, lakePoints, TUBE_PRESETS, LAKE_PRESETS, TURNS_HELP } from '../water/presets.js';

const P = (part) => part?.props || {};
const fin = (v, d) => (v !== null && v !== '' && v !== undefined && Number.isFinite(+v) ? +v : d);
const DEFAULT_TINT = '#3fb8ff';
const SEA_SPAN = 6000, SEA_DEPTH = 400;
const SCALE_LIMITS = [0.05, 2000];

// ---------------------------------------------------------------- shared props
const sel = (label, options, def, tip) => ({ type: 'select', label, options, default: def, tip });
const num = (label, def, min, max, step, tip) => ({ type: 'number', label, default: def, min, max, step, tip });
const LOOK = {
  liquid: sel('Liquid', LIQUID_KEYS, 'water', 'Water swims normally; goo is thick and slow; fizz pushes you up; ink and soup are murky; lava hurts and launches you out'),
  tint: { type: 'color', label: 'Tint', default: DEFAULT_TINT, tip: 'Colour of the liquid (left at the default blue, it follows the liquid)' },
  surface: sel('Surface', ['calm', 'ripple', 'choppy'], 'ripple', 'How much the surface swells and sparkles'),
};
const LEVEL = {
  name: { type: 'text', label: 'Name', default: '', tip: 'Rules can raise or drain this water by name (a group works too)' },
  marks: { type: 'text', label: 'Level marks', default: '', tip: 'Named heights for rules, in metres from where you placed it, e.g. "low=-2, high=3"' },
  levelTime: num('Level change time', 3, 0, 60, 0.5, 'Seconds the water takes to rise or drain'),
  channel: { type: 'channel', label: 'Channel', default: '', tip: 'While this channel is on, the water moves to the level below' },
  onLevel: { type: 'text', label: 'Level when on', default: 'drain', tip: 'What the channel does: "drain", a mark name, or metres such as 2 or -1.5' },
};
const FLOW = {
  flow: num('Current', 0, -20, 20, 0.5, 'Pushes swimmers toward the front of the part (m/s); negative pushes backward'),
  flowUp: num('Upward push', 0, -10, 10, 0.5, 'Pushes swimmers up (or down when negative), m/s'),
};
const MODE = (def) => sel('Swim style', ['auto', 'pool', 'free'], 'auto', `Pool: surface swimming with gravity. Free: swim any way, no gravity (blob style). Auto: ${def}`);
const modeOf = (part, def) => { const m = P(part).swim; return m === 'pool' ? 'pool' : m === 'free' ? 'blob' : def; };
const liquidName = (part) => (LIQUID_KEYS.includes(P(part).liquid) ? P(part).liquid : 'water');
const tintOf = (part) => { const t = P(part).tint, l = liquidName(part); if (t == null || t === '' || (String(t).toLowerCase() === DEFAULT_TINT && l !== 'water')) return liquidOf(l).tint; return t; };
const lookOf = (part, extra = {}) => ({ tint: tintOf(part), liquid: liquidName(part), style: P(part).surface || 'ripple', ...extra });
const flowVec = (part) => { const f = fin(P(part).flow, 0), u = fin(P(part).flowUp, 0); return f || u ? [0, u, f] : null; };
const surfDrift = (part) => { const f = fin(P(part).flow, 0); if (!f) return [0, 0]; const y = partYaw(part); return [Math.sin(y) * f * 0.6, Math.cos(y) * f * 0.6]; };
const tag = (g, o) => { g.userData.water = o; return g; };
const deepOf = (part) => { const m = waterMaterial('surface', lookOf(part)); return m.userData.water.uniforms.uDeep.value.getHex(); };

// editor helper: a flat arrow on the floor of a zone (hidden in play)
function arrowMesh(len = 3, color = 0x1fa2f0) {
  const s = new THREE.Shape(); const w = 0.18, hw = 0.55, hl = Math.min(1.2, len * 0.4);
  s.moveTo(-w, -len / 2); s.lineTo(w, -len / 2); s.lineTo(w, len / 2 - hl); s.lineTo(hw, len / 2 - hl); s.lineTo(0, len / 2); s.lineTo(-hw, len / 2 - hl); s.lineTo(-w, len / 2 - hl); s.closePath();
  const g = new THREE.ShapeGeometry(s); g.rotateX(Math.PI / 2);
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.75, side: THREE.DoubleSide, depthWrite: false }));
  m.userData.editorOnly = true; m.renderOrder = 4; return m;
}
function outlineBox(w, h, d, color = 0x1fa2f0) {
  const e = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(w, h, d).translate(0, h / 2, 0)), new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.55 }));
  e.userData.editorOnly = true; return e;
}
const rnd = (i, k) => { const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); };

// pool: surface + walls + dark bed over any outline; `full` = unscaled height of the surface
function poolMesh(part, kit, surfGeo, outline, full, opts = {}) {
  const g = kit?.group ? kit.group() : new THREE.Group();
  const look = lookOf(part, { flow: surfDrift(part) });
  const surf = waterMesh(surfGeo, waterMaterial('surface', look), 2); surf.position.y = full; surf.name = 'waterSurface';
  const sides = new THREE.Group(); sides.name = 'waterSides';
  sides.add(waterMesh(walls(outline, true), waterMaterial('side', look), 1)); sides.scale.y = full;
  const lq = liquidOf(look.liquid);
  const bedGeo = surfGeo.clone(); bedGeo.deleteAttribute('aEdge');
  const bed = new THREE.Mesh(bedGeo, new THREE.MeshBasicMaterial({ color: lq.glow > 0.5 ? 0xff5a10 : new THREE.Color(deepOf(part)).multiplyScalar(0.7), transparent: true, opacity: lq.glow > 0.5 ? 0.9 : 0.42, depthWrite: false }));
  bed.position.y = 0.02; bed.renderOrder = 0; bed.raycast = () => {};
  g.add(bed, sides, surf);
  if (opts.extra) g.add(opts.extra);
  return tag(g, { surfaces: [surf], sides: [sides], tint: new THREE.Color(look.tint).getHex(), deep: deepOf(part) });
}
const poolCreate = (kind, full) => (part, ctx) => new WaterBody(part, ctx, { kind, mode: modeOf(part, 'pool'), levelKind: 'height', full });

// ---------------------------------------------------------------- bodies
const waterBox = {
  id: 'water', category: 'water', label: 'Water', description: 'Swimmable water of any size: scale it from a puddle to a whole lake. Rules can raise or drain it.',
  size: [4, 1, 4], scaleMode: 'xyz', scaleLimits: SCALE_LIMITS, props: { ...LOOK, swim: MODE('pool'), ...FLOW, ...LEVEL },
  buildMesh: (part, kit) => { const [sx, , sz] = scaleOf(part); return poolMesh(part, kit, gridSurface(4, 4, sx, sz), rectPts(2, 2), 1); },
  colliders: (part) => [waterCollider({ shape: 'box', size: [4, 1, 4], mode: modeOf(part, 'pool'), current: flowVec(part), liquid: liquidName(part) })],
  create: poolCreate('box', 1),
};

const waterRound = {
  id: 'water_round', category: 'water', label: 'Round Pool', description: 'A round or oval pool of water: scale it as wide and deep as you like.',
  size: [4, 1, 4], scaleMode: 'xyz', scaleLimits: SCALE_LIMITS, props: { ...LOOK, swim: MODE('pool'), ...FLOW, ...LEVEL },
  buildMesh: (part, kit) => { const [sx, , sz] = scaleOf(part); return poolMesh(part, kit, discSurface(2, sx, sz), circlePts(2, 64), 1); },
  colliders: (part) => {
    const [sx, , sz] = scaleOf(part), o = { mode: modeOf(part, 'pool'), current: flowVec(part), liquid: liquidName(part) };
    return [Math.abs(sx - sz) < 1e-3 ? waterCollider({ ...o, shape: 'cylinder', size: [4, 1, 4], radius: 2 }) : waterCollider({ ...o, shape: 'poly', size: [4, 1, 4], poly: circlePts(2, 48) })];
  },
  create: poolCreate('round', 1),
};

const waterPoly = {
  id: 'water_poly', category: 'water', label: 'Lake', description: 'Water in any outline: ponds, lagoons, winding rivers, star-shaped pools. Scale to resize, pick a shape or draw your own.',
  size: [8, 2, 8], scaleMode: 'xyz', scaleLimits: SCALE_LIMITS,
  props: { preset: sel('Shape', LAKE_PRESETS, 'pond', 'Outline of the lake ("custom" uses the points drawn with the water brush)'), ...LOOK, swim: MODE('pool'), ...FLOW, ...LEVEL },
  buildMesh: (part, kit) => { const [sx, , sz] = scaleOf(part); const pts = lakePoints(P(part)); return poolMesh(part, kit, polySurface(pts, sx, sz), pts, 2); },
  colliders: (part) => [waterCollider({ shape: 'poly', size: [8, 2, 8], poly: lakePoints(P(part)), mode: modeOf(part, 'pool'), current: flowVec(part), liquid: liquidName(part) })],
  create: poolCreate('poly', 2),
};

// floating ball / pill
const blobShape = (part) => (P(part).shape === 'pill' ? 'pill' : 'sphere');
const waterBlob = {
  id: 'water_blob', category: 'water', label: 'Water Blob', description: 'A floating ball of water you swim through freely, with no gravity. Leap out to the next one; give it motion to make it drift.',
  size: [4, 4, 4], scaleMode: 'xyz', scaleLimits: SCALE_LIMITS,
  props: { shape: sel('Shape', ['sphere', 'pill'], 'sphere', 'Ball, or a long pill (scale to stretch either into an oval)'), ...LOOK, swim: MODE('free'), wobble: num('Wobble', 0.4, 0, 1.5, 0.05, 'How much the surface jiggles'), ...FLOW, ...LEVEL },
  buildMesh: (part, kit) => {
    const g = kit?.group ? kit.group() : new THREE.Group();
    const look = lookOf(part, { wobble: fin(P(part).wobble, 0.4) });
    let geo;
    if (blobShape(part) === 'pill') { geo = new THREE.CapsuleGeometry(2, 4, 12, 32); geo.rotateZ(Math.PI / 2); geo.translate(0, 2, 0); }
    else geo = blobSphere(2);
    const fill = new THREE.Group(); fill.name = 'waterFill';
    fill.add(waterMesh(geo, waterMaterial('blobIn', look), 1), waterMesh(geo, waterMaterial('blob', look), 2));
    g.add(fill);
    return tag(g, { fills: [fill], fillCentre: [0, 2, 0], tint: new THREE.Color(look.tint).getHex(), deep: deepOf(part) });
  },
  colliders: (part) => {
    const o = { mode: modeOf(part, 'blob'), current: flowVec(part), liquid: liquidName(part) };
    return [blobShape(part) === 'pill' ? waterCollider({ ...o, shape: 'capsule', radius: 2, length: 8, axis: 'x' }) : waterCollider({ ...o, shape: 'sphere', radius: 2 })];
  },
  create: (part, ctx) => new WaterBody(part, ctx, { kind: 'blob', mode: modeOf(part, 'blob'), levelKind: 'fill', full: 1, radius: 2 * Math.max(...scaleOf(part)) }),
};
waterBlob.sizeFor = (part) => (blobShape(part) === 'pill' ? [8, 4, 4] : [4, 4, 4]);

// tube along a path: axis points rest the tube on the part's base
function tubeSpec(part) {
  const p = P(part), r = Math.max(0.3, fin(p.radius, 1.6));
  const raw = tubePoints(p); let minY = Infinity; for (const q of raw) minY = Math.min(minY, q[1]);
  const pts = raw.map((q) => [q[0], q[1] - minY + r, q[2]]);
  const closed = tubeClosed(p);
  return { pts, r, closed, curve: tubeCurve(pts, closed) };
}
const waterTube = {
  id: 'water_tube', category: 'water', label: 'Water Tube', description: 'A tube of water swept along a path: arches, loops, spirals and rings floating in the air. Swim through it freely; add a flow to ride it.',
  size: [4, 6, 12], scaleMode: 'uniform', scaleLimits: SCALE_LIMITS,
  props: {
    preset: sel('Path', TUBE_PRESETS, 'arch', 'Shape of the path ("custom" uses the points drawn with the water brush)'),
    span: num('Length', 12, 2, 400, 1, 'How far the path reaches (m)'), rise: num('Rise', 4, -100, 100, 0.5, 'How high the path climbs (m)'),
    turns: { ...num('Turns', 1, 0.25, 40, 0.25, 'How many times the path winds. Arch: humps. S-curve: side-to-side waves. Loop: loops in a row. Spiral: full circles (each coil climbs at least the tube\'s thickness). Zigzag: corners. Straight, ring and custom paths have no turns'), showIf: (part) => !!TURNS_HELP[part?.props?.preset ?? 'arch'] }, radius: num('Thickness', 1.6, 0.4, 20, 0.1, 'Radius of the tube (m)'),
    flowAlong: num('Flow along', 0, -20, 20, 0.5, 'Carries swimmers along the tube (m/s); negative flows the other way'),
    ...LOOK, swim: MODE('free'), wobble: num('Wobble', 0.3, 0, 1.5, 0.05, 'How much the surface jiggles'), ...LEVEL,
  },
  buildMesh: (part, kit) => {
    const g = kit?.group ? kit.group() : new THREE.Group();
    const T = tubeSpec(part), L = T.curve.getLength();
    const look = lookOf(part, { wobble: fin(P(part).wobble, 0.3) });
    const geo = tubeGeometry(T.curve, T.r, T.closed);
    const flow = fin(P(part).flowAlong, 0);
    const fill = new THREE.Group(); fill.name = 'waterFill';
    fill.add(waterMesh(geo, waterMaterial('blobIn', look), 1), waterMesh(geo, waterMaterial('blob', { ...look, tubeFlow: flow, tubeLength: L }), 2));
    g.add(fill);
    const c = T.curve.getPointAt(0.5);
    return tag(g, { fills: [fill], fillCentre: [c.x, c.y, c.z], tint: new THREE.Color(look.tint).getHex(), deep: deepOf(part) });
  },
  colliders: (part) => { const T = tubeSpec(part); return waterCollider({ shape: 'tube', curve: T.curve, radius: T.r, closed: T.closed, flowAlong: fin(P(part).flowAlong, 0), mode: modeOf(part, 'blob'), liquid: liquidName(part) }); },
  sizeFor: (part) => {
    const T = tubeSpec(part); let x0 = Infinity, x1 = -Infinity, y1 = 0, z0 = Infinity, z1 = -Infinity;
    for (const q of T.curve.getSpacedPoints(64)) { x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); y1 = Math.max(y1, q.y); z0 = Math.min(z0, q.z); z1 = Math.max(z1, q.z); }
    return [2 * Math.max(Math.abs(x0), Math.abs(x1)) + 2 * T.r, y1 + T.r, 2 * Math.max(Math.abs(z0), Math.abs(z1)) + 2 * T.r];
  },
  create: (part, ctx) => new WaterBody(part, ctx, { kind: 'tube', chain: true, closedChain: tubeClosed(P(part)), mode: modeOf(part, 'blob'), levelKind: 'fill', full: 1, radius: Math.max(0.3, fin(P(part).radius, 1.6)) * Math.max(...scaleOf(part)) }),
};

// level-wide sea
class SeaBody extends WaterBody {
  constructor(part, ctx) {
    super(part, ctx, { kind: 'sea', mode: modeOf(part, 'pool'), levelKind: 'offset', full: 0, drainDepth: 12 });
    this.amp = Math.max(0, fin(P(part).tideAmp, 0)); this.period = Math.max(4, fin(P(part).tidePeriod, 40)); this.wave = 0; this._t = 0;
  }
  tick(dt) {
    if (!this.amp) return;
    this._t += dt;
    const w = this.amp * Math.sin((this._t / this.period) * Math.PI * 2);
    if (Math.abs(w - this.wave) < 1e-4) return;
    this.wave = w;
    const b = this._baseDescs[0]; const c = this.colliders[0];
    if (c && b) { c.desc.offset = [b.off[0], b.off[1] + this.level + w, b.off[2]]; try { this.ctx.world?._refreshOwner?.(this); } catch (e) { /* */ } }
    for (const s of this.cfg.surfaces || []) s.position.y = this.level + w;
  }
  worldSurface() { return this.pos.y + this.level + this.wave; }
  // follow the camera so the sheet always reaches the horizon; snapped so its rings do not crawl
  frameUpdate(dt, cam) {
    const s = this.cfg.surfaces?.[0]; if (!s || !cam) return;
    cam.updateMatrixWorld?.();
    const cx = cam.matrixWorld.elements[12], cz = cam.matrixWorld.elements[14];
    const sx = Math.round((cx - this.pos.x) / 2) * 2, sz = Math.round((cz - this.pos.z) / 2) * 2;
    s.position.x = sx; s.position.z = sz;
  }
}
const waterSea = {
  id: 'water_sea', category: 'water', label: 'Sea', description: 'A sea that covers the whole level at this height: everything below it is underwater. Optional rolling tide.',
  size: [3, 1, 3], scaleMode: 'none',
  props: { ...LOOK, surface: sel('Surface', ['calm', 'ripple', 'choppy'], 'choppy', 'How much the surface swells and sparkles'), swim: MODE('pool'),
    tideAmp: num('Tide height', 0, 0, 40, 0.25, 'The sea rises and falls this many metres around its height (0 = still)'),
    tidePeriod: num('Tide period', 40, 4, 600, 1, 'Seconds for one full rise and fall'), ...FLOW, ...LEVEL },
  buildMesh: (part, kit) => {
    const g = kit?.group ? kit.group() : new THREE.Group();
    const look = lookOf(part, { flow: surfDrift(part), shore: false });
    const surf = waterMesh(seaSurface(), waterMaterial('surface', look), 1); surf.name = 'seaSurface'; surf.frustumCulled = false;
    surf.raycast = () => {}; // the sheet never blocks editor clicks; select the sea by its buoy
    const buoy = new THREE.Group(); buoy.name = 'seaBuoy';
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.9, 0.25, 10, 24).rotateX(Math.PI / 2), kit?.mat ? kit.mat(0xff6a4a) : new THREE.MeshToonMaterial({ color: 0xff6a4a }));
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.6, 8).translate(0, 0.8, 0), kit?.mat ? kit.mat(0xffffff) : new THREE.MeshToonMaterial({ color: 0xffffff }));
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.45).translate(0.36, 1.35, 0), new THREE.MeshBasicMaterial({ color: 0x1fa2f0, side: THREE.DoubleSide }));
    buoy.add(ring, pole, flag); buoy.userData.editorOnly = true;
    g.add(surf, buoy);
    return tag(g, { surfaces: [surf], tint: new THREE.Color(look.tint).getHex(), deep: deepOf(part) });
  },
  colliders: (part) => [waterCollider({ shape: 'box', size: [SEA_SPAN, SEA_DEPTH, SEA_SPAN], offset: [0, -SEA_DEPTH, 0], mode: modeOf(part, 'pool'), current: flowVec(part), liquid: liquidName(part) })],
  create: (part, ctx) => new SeaBody(part, ctx),
};

// ---------------------------------------------------------------- zones
const zoneUp=new THREE.Vector3(0,1,0),zoneQ=new THREE.Quaternion(),zoneV=new THREE.Vector3();
class ZoneEntity extends Entity {
  constructor(part, ctx) {
    super(part, ctx); hideEditorOnly(this.object3D);
    this.zone = { owner: this, air: false, contains: (x, y, z) => this.contains(x, y, z), flow: (x, y, z, out) => this.flow(x, y, z, out) };
    this._off = ctx.water?.addZone?.(this.zone) || null;
  }
  basis() {
    zoneQ.setFromAxisAngle(zoneUp,this.yaw);
    if(this._motionTilt)zoneQ.multiply(this._motionTilt.quaternion);
    return zoneQ;
  }
  local(x,y,z,out) {
    return zoneV.set(x,y,z).sub(this.pos).applyQuaternion(this.basis().invert()).toArray(out);
  }
  toWorldDir(x,y,z,out=new THREE.Vector3()) {
    const v=zoneV.set(x,y,z).applyQuaternion(this.basis());
    out.x=v.x;out.y=v.y;out.z=v.z;
    return out;
  }
  point(x,y,z) {
    return this.toWorldDir(x*this.scale.x,y*this.scale.y,z*this.scale.z).add(this.pos);
  }
  dispose() { this._off?.(); }
}
const _L = [0, 0, 0];
const soft = (d, e = 0.6) => Math.max(0, Math.min(1, d / e));

class CurrentEntity extends ZoneEntity {
  contains(x, y, z) {
    const l = this.local(x, y, z, _L), s = this.scale;
    return Math.abs(l[0]) <= 2 * s.x && Math.abs(l[2]) <= 4 * s.z && l[1] >= 0 && l[1] <= 3 * s.y;
  }
  flow(x, y, z, out) {
    const l = this.local(x, y, z, _L), s = this.scale, p = P(this.part);
    const k = Math.min(soft(2 * s.x - Math.abs(l[0])), soft(4 * s.z - Math.abs(l[2]), 1));
    return this.toWorldDir(0, fin(p.up, 0) * k, fin(p.speed, 4) * k, out);
  }
}
const current = {
  id: 'current', category: 'water', label: 'Current', description: 'An invisible push inside water along its arrow: rivers, jet streams, conveyor channels for swimmers.',
  size: [4, 3, 8], scaleMode: 'xyz', scaleLimits: SCALE_LIMITS,
  props: { speed: num('Speed', 4, -24, 24, 0.5, 'How hard it pushes swimmers along the arrow (m/s)'), up: num('Upward push', 0, -12, 12, 0.5, 'Extra push up (or down when negative), m/s'),
    streaks: { type: 'bool', label: 'Show streaks', default: true, tip: 'Faint moving streaks show swimmers where the current flows' } },
  buildMesh: (part, kit) => {
    const g = kit?.group ? kit.group() : new THREE.Group();
    const p = P(part), sp = fin(p.speed, 4), [sx, sy, sz] = scaleOf(part);
    g.add(arrowMesh(6), outlineBox(4, 3, 8));
    g.children[0].position.y = 0.1; if (sp < 0) g.children[0].rotation.y = Math.PI;
    if (p.streaks !== false && Math.abs(sp) > 0.05) {
      const n = Math.max(6, Math.min(70, Math.round(4 * sx * 3 * sy * 8 * sz / 6)));
      const list = [], offs = [];
      for (let i = 0; i < n; i++) {
        const q = new THREE.PlaneGeometry(0.1 / sx, 1.4 / sz); q.rotateX(-Math.PI / 2);
        const x = (rnd(i, 1) - 0.5) * 3.6, y = 0.3 + rnd(i, 2) * 2.4;
        q.translate(x, y, 0); list.push(q);
        for (let k = 0; k < 4; k++) offs.push(rnd(i, 3));
      }
      const geo = mergeSimple(list); geo.setAttribute('aOff', new THREE.Float32BufferAttribute(offs, 1));
      const m = waterMesh(geo, waterMaterial('streak', { tint: 0xffffff, flow: [0, sp < 0 ? -3.3 : 3.3], speed: Math.abs(sp) / (8 * sz) }), 3);
      m.raycast = () => {}; g.add(m);
    }
    return g;
  },
  create: (part, ctx) => new CurrentEntity(part, ctx),
};

class WhirlEntity extends ZoneEntity {
  get R() { return 4 * Math.max(this.scale.x, this.scale.z); }
  contains(x, y, z) { const l = this.local(x, y, z, _L); return l[1] >= -0.5 && l[1] <= 3 * this.scale.y + 0.5 && Math.hypot(l[0], l[2]) <= this.R; }
  flow(x, y, z, out) {
    const l = this.local(x, y, z, _L), p = P(this.part), R = this.R, r = Math.hypot(l[0], l[2]);
    if (r < 1e-4) return this.toWorldDir(0, -fin(p.sink, 2), 0, out);
    const k = 1 - r / R, dir = p.dir === 'ccw' ? -1 : 1;
    const tx = (-l[2] / r) * dir, tz = (l[0] / r) * dir, ix = -l[0] / r, iz = -l[2] / r;
    const spin = fin(p.spin, 5) * Math.sqrt(Math.max(0, k)) * Math.min(1, r / 0.8), pull = fin(p.pull, 2) * k, sink = fin(p.sink, 2) * k * k;
    return this.toWorldDir(tx * spin + ix * pull, -sink, tz * spin + iz * pull, out);
  }
  update(dt, ctx) {
    this._t = (this._t || 0) - dt;
    if (this._t <= 0) { this._t = 0.5; ctx.water?.fx?.ring?.(this.point(0,3,0), this.toWorldDir(0,1,0), this.R * 0.35, 0.35); }
  }
}
const whirl = {
  id: 'whirl', category: 'water', label: 'Whirlpool', description: 'Spins swimmers around, pulls them in and sucks them down. Put its top at the water surface.',
  size: [8, 3, 8], scaleMode: 'xyz', scaleLimits: SCALE_LIMITS,
  props: { spin: num('Spin', 5, 0, 30, 0.5, 'Speed around the centre (m/s)'), pull: num('Pull', 2, -10, 20, 0.5, 'Pull toward the centre (m/s); negative pushes outward'),
    sink: num('Suck down', 2, -10, 20, 0.5, 'Drag down near the centre (m/s); negative lifts'), dir: sel('Direction', ['cw', 'ccw'], 'cw', 'Which way it turns') },
  buildMesh: (part, kit) => {
    const g = kit?.group ? kit.group() : new THREE.Group();
    const sp = fin(P(part).spin, 5) * (P(part).dir === 'ccw' ? -1 : 1) / 4;
    const disc = new THREE.CircleGeometry(4, 48); disc.rotateX(-Math.PI / 2);
    const top = waterMesh(disc, waterMaterial('swirl', { tint: 0x7fd8ff, speed: sp }), 3); top.position.y = 3.02;
    const funnel = new THREE.CylinderGeometry(4, 0.5, 3, 40, 3, true); funnel.translate(0, 1.5, 0);
    const fm = waterMesh(funnel, waterMaterial('swirl', { tint: 0x2f86c8, speed: sp * 1.4, opacity: 0.6 }), 2);
    top.raycast = () => {}; fm.raycast = () => {};
    g.add(fm, top, outlineBox(8, 3, 8));
    return g;
  },
  create: (part, ctx) => new WhirlEntity(part, ctx),
};

class BubbleEntity extends ZoneEntity {
  constructor(part, ctx) { super(part, ctx); this.zone.air = P(part).air !== false; this._t = 0; this._mesh = this.object3D.getObjectByName('bubbles'); }
  // bubbles pop at the water surface: shorten the visible column to the water above the vent (re-checked as levels move)
  update(dt, ctx) {
    if ((this._t -= dt) > 0 || !this._mesh) return; this._t = 0.5;
    const H=6*this.scale.y,axis=this.toWorldDir(0,1,0);
    const s=ctx.water?.sample?.(this.pos.clone().addScaledVector(axis,.3));
    let height=s?H:.6;
    if(s?.mode==='pool'){
      if(axis.y>.99999)height=Math.min(H,s.surfaceY-this.pos.y);
      else {
        // Follow the vent's tilted axis to the actual water boundary.
        // A scene-Y surface height is meaningless on a wall.
        let lo=.3,hi=H;
        for(let i=0;i<9;i++){
          const d=(lo+hi)*.5,v=zoneV.copy(this.pos).addScaledVector(axis,d);
          if(s.collider.containsPoint(v.x,v.y,v.z))lo=d;else hi=d;
        }
        height=lo;
      }
    }
    this._mesh.scale.y=Math.max(.05,height/H);
  }
  get R() { return 0.8 * Math.max(this.scale.x, this.scale.z) + 0.25; }
  contains(x, y, z) { const l = this.local(x, y, z, _L); return l[1] >= 0 && l[1] <= 6 * this.scale.y && Math.hypot(l[0], l[2]) <= this.R; }
  flow(x, y, z, out) { const l = this.local(x, y, z, _L), r = Math.hypot(l[0], l[2]); return this.toWorldDir(0, fin(P(this.part).lift, 5) * (1 - 0.5 * (r / this.R)), 0, out); }
}
const bubbleStream = {
  id: 'bubble_stream', category: 'water', label: 'Bubble Stream', description: 'A vent of rising bubbles: lifts swimmers up and refills their air.',
  size: [1.6, 6, 1.6], scaleMode: 'xyz', scaleLimits: SCALE_LIMITS,
  props: { lift: num('Lift', 5, 0, 24, 0.5, 'How fast it carries swimmers up (m/s)'), air: { type: 'bool', label: 'Refills air', default: true, tip: 'Swimmers in the stream get their air back' } },
  buildMesh: (part, kit) => {
    const g = kit?.group ? kit.group() : new THREE.Group();
    const rock = kit?.mat ? kit.mat(0x8a8f9c) : new THREE.MeshToonMaterial({ color: 0x8a8f9c });
    for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2; const s = new THREE.Mesh(new THREE.DodecahedronGeometry(0.28 + rnd(i, 5) * 0.12, 0), rock); s.position.set(Math.cos(a) * 0.62, 0.12, Math.sin(a) * 0.62); s.rotation.set(rnd(i, 6) * 3, rnd(i, 7) * 3, 0); g.add(s); }
    const hole = new THREE.Mesh(new THREE.CircleGeometry(0.45, 16).rotateX(-Math.PI / 2).translate(0, 0.05, 0), kit?.mat ? kit.mat(0x1d2a40) : new THREE.MeshToonMaterial({ color: 0x1d2a40 }));
    g.add(hole);
    const list = [], offs = [];
    const n = 26;
    for (let i = 0; i < n; i++) {
      const r = 0.07 + rnd(i, 1) * 0.12, b = new THREE.IcosahedronGeometry(r, 1);
      b.translate((rnd(i, 2) - 0.5) * 0.8, 0.1, (rnd(i, 3) - 0.5) * 0.8); list.push(b);
      const o = rnd(i, 4); for (let k = 0; k < b.attributes.position.count; k++) offs.push(o);
    }
    const geo = mergeSimple(list); geo.setAttribute('aOff', new THREE.Float32BufferAttribute(offs, 1));
    const m = waterMesh(geo, waterMaterial('bubble', { tint: 0xe8fbff, flow: [0, 5.8], speed: Math.max(0.05, fin(P(part).lift, 5) / 6 / Math.max(0.25, scaleOf(part)[1]) * 0.6) }), 3);
    m.raycast = () => {}; m.frustumCulled = false; m.name = 'bubbles'; g.add(m);
    return g;
  },
  create: (part, ctx) => new BubbleEntity(part, ctx),
};

// waterfall (old part: same id / size / look by default, now with flowing shader, mist, ripples and a push at its base)
class WaterfallEntity extends ZoneEntity {
  constructor(part, ctx) { super(part, ctx); this.t = 0; this.rt = 0; this.n = 0; }
  contains(x, y, z) { const l = this.local(x, y, z, _L), s = this.scale; return Math.abs(l[0]) <= 1.1 * s.x && l[2] >= -0.6 && l[2] <= 2.2 * Math.max(1, s.z) && l[1] >= -1.5 && l[1] <= 1.2; }
  flow(x, y, z, out) { const p = fin(P(this.part).push, 3); return this.toWorldDir(0, -p * 0.6, p, out); }
  update(dt, ctx) {
    this.t += dt; this.rt -= dt;
    const p = P(this.part);
    if (this.t > 0.35) {
      this.t = 0; this.n++;
      const x = (rnd(this.n, 1) - 0.5) * 1.6;
      const frame=this._motionTilt?this.basis().clone():null;
      burst(ctx, 'splash', this.point(x,.15,.3), { frame, count: 3, size: 0.8, speed: 0.6 });
      if (p.mist !== false && this.n % 3 === 0) burst(ctx, 'steam', this.point(x*.5,.4,.6), { frame, count: 2, size: 1.2, speed: 0.4, color: 0xffffff });
    }
    if (this.rt <= 0) { this.rt = 0.45; ctx.water?.fx?.ring?.(this.point((rnd(this.n,9)-.5)*1.2,.05,.5), this.toWorldDir(0,1,0), 0.7 * this.scale.x, 0.5); }
  }
}
const waterfall = {
  id: 'waterfall', category: 'water', label: 'Waterfall', description: 'A falling sheet of water with foam and mist. Swimmers at its base get pushed away from it.',
  size: [2, 4, 0.6], scaleMode: 'xyz', scaleLimits: SCALE_LIMITS,
  props: { ...LOOK, push: num('Push at base', 3, 0, 20, 0.5, 'How hard swimmers under the fall are pushed out (m/s)'),
    foam: { type: 'bool', label: 'Foam', default: true, tip: 'White foam where the water lands' }, mist: { type: 'bool', label: 'Mist', default: true, tip: 'Drifting spray at the bottom' } },
  buildMesh: (part, kit) => {
    const [sx, sy] = scaleOf(part);
    const g = kit?.group ? kit.group() : new THREE.Group();
    const geo = new THREE.PlaneGeometry(2, 4, 4, Math.max(8, Math.min(40, Math.round(sy * 8)))).translate(0, 2, 0);
    const pp = geo.attributes.position; for (let i = 0; i < pp.count; i++) { const y = pp.getY(i); pp.setZ(i, 0.25 * Math.pow(y / 4, 3)); }
    geo.computeVertexNormals();
    const look = lookOf(part, { speed: 1.4 * (2 / Math.max(0.5, sy)) });
    const sheet = waterMesh(geo, waterMaterial('fall', look), 2); g.add(sheet);
    if (P(part).foam !== false) {
      const white = kit?.mat ? kit.mat(0xffffff) : new THREE.MeshToonMaterial({ color: 0xffffff });
      for (const [x, r] of [[-0.7, 0.32], [-0.2, 0.4], [0.35, 0.36], [0.8, 0.3]]) {
        const b = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 8), white); b.scale.set(1, 0.6, 1); b.position.set(x, 0, 0.15); g.add(b);
      }
    }
    void sx;
    return g;
  },
  create: (part, ctx) => new WaterfallEntity(part, ctx),
};

for (const d of [waterBox, waterRound, waterPoly, waterBlob, waterTube, waterSea]) { d.accepts = ['waterLevel', 'drain']; d.floats = false; }
export default [waterBox, waterRound, waterPoly, waterBlob, waterTube, waterSea, current, whirl, bubbleStream, waterfall];
