// Festival obstacle course. The very same moving shapes drive the drawing,
// the editor preview and kartHit (including walkers, mounts and enemy actors).
import {Shape,Path,ShapeGeometry,Mesh} from 'three';
import { bakeRigidParts } from '../gfx/actorBatch.js';
import { box, cyl } from '../collision/shapes.js';
import { Mech, chan, num, bool, str, V3, stripes } from './mech_util.js';
import { channelLinks, line } from './mech_gizmo.js';

const TAU = Math.PI * 2, { sin, cos, abs, max, min } = Math;
const wrap = t => t - Math.floor(t);
const clamp = (x, a, b) => max(a, min(b, x));
const ink = 0x302c52, steel = 0x585680, trim = 0xcad8fa, mint = 0x6afad7, gold = 0xffbe38;
const colors = { hurt: 0xff3559, bump: 0xff8b18, bounce: 0x47c0ff, slow: 0xb578ff };
const effects = { hurt: 'tumble', bump: 'bump', slow: 'stuck', bounce: { launch: 14 } };
const at = (g, m, x, y, z) => { m.position.set(x, y, z); g.add(m); return m; };
const n = (label, value, min, max, step) => ({ type: 'number', label, default: value, min, max, step });
const select = (label, options, value) => ({ type: 'select', options, label, default: value });
const cfg = (p, spec) => ({
  effect: str(p, 'effect', spec.effect, Object.keys(effects)),
  period: clamp(num(p, 'period', spec.period), 1.8, 30),
  lead: clamp(num(p, 'warning', 0.55), 0.15, 2),
  reverse: bool(p, 'reverse', false),
  phase: num(p, 'phase', 0) / 100,
  mode: str(p, 'mode', 'cycle'),
  channel: chan(p),
});
const props = s => ({
  effect: select('Contact', Object.keys(effects), s.effect),
  period: n('Pattern length (s)', s.period, 1.8, 30, 0.1),
  phase: n('Start offset (%)', 0, 0, 100, 5),
  warning: n('Warning (s)', 0.55, 0.15, 2, 0.05),
  reverse: { type: 'bool', label: 'Mirror pattern', default: false },
  mode: select('Run', ['cycle', 'while ON', 'while OFF', 'approach', 'once per approach'], 'cycle'),
  channel: { type: 'channel', label: 'Control signal', default: 'A' },
});

function build(p, K, s) {
  const g = K.group(), cfg0 = cfg(p, s), col = colors[cfg0.effect];
  const mats = { idle: K.mat(mint), warn: K.mat(gold, { emissive: 0x873700 }),
    active: K.mat(col, { emissive: ((col >> 1) & 0x7f7f7f) }), white: K.mat(0xfff3be, { emissive: 0x92411c }) };
  // Markings on an oversized board need a stable order even when the depth
  // buffer cannot resolve their physical separation from a distant camera.
  const markings = Object.fromEntries(Object.entries(mats).map(([k,v])=>[k,K.layered(v,1)]));
  const parts = [], lights = [];
  const light = (x, y, z, w, d) => {
    const m = at(g, K.box(w, .036, d, mats.idle), x, y, z);
    m.castShadow = false; lights.push(m); return m;
  };
  function slab(w, d) {
    at(g, K.roundedBox(w, .16, d, .06, ink), 0, 0, 0);
    at(g, K.box(w - .13, .04, d - .13, steel), 0, .16, 0);
    for (const z of [-1, 1]) {
      at(g, stripes(K, min(1.6, w * .5), .025, .14, 8), 0, .2, z * (d / 2 - .15));
      for (const side of [-1, 1]) light(side * (w / 2 - .39), .2, z * (d / 2 - .15), .42, .09);
    }
  }
  // Unlit parts have neither a mesh nor a contact. Warning marks stay on the
  // ground. The warning never borrows the full height of the active shape.
  function shape(w, h, d, sphere = false) {
    const node = K.group(); g.add(node);
    const a = { node, w, h, d, sphere, live: false, angle: 0, fixture: null };
    parts.push(a);
    if (sphere) {
      const r = w / 2;
      at(node, K.sphere(r * .96, mats.active), 0, -r * .96, 0);
      const belt = at(node, K.torus(r * .91, r * .09, ink), 0, -r, 0);
      belt.rotation.z = .32;
      for (const k of [-1, 1]) {
        at(node, K.cyl(.34*r, .34*r, r*.16, ink, 10), 0, r*(k*.90-.08), 0);
        at(node, K.cyl(.19*r, .19*r, r*.055, mats.white, 8), 0, r*(k*.98-.0275), 0);
      }
      for (const k of [-1, 1]) {
        const eye = at(node, K.sphere(r*.16, mats.white), k*r*.29, -.07*r, r*.84);
        eye.scale.z = .65;
        at(node, K.sphere(r*.075, ink), k*r*.29, .02*r, r*.93);
      }
      // Ground reticle moves with the centre, leaving the landing point legible.
      const halo = K.group();
      at(halo, K.torus(r * .93, .035, trim), 0, -r * .93 - .035, 0);
      halo.rotation.x = -Math.PI / 2; g.add(halo); a.fixture = halo;
    } else {
      at(node, K.box(w, h, d, mats.active), 0, -h/2, 0);
      if (h > w && h > d) {
        at(node, K.box(w * .36, h*.92, d + .048, mats.white), 0, -h*.46, 0);
        at(node, K.box(w + .048, h*.92, d * .36, mats.white), 0, -h*.46, 0);
      } else {
        at(node, K.box(w * .94, h * .27, d + .045, mats.white), 0, -h*.135, 0);
        at(node, K.box(w * .88, .024, d * .28, mats.white), 0, h/2, 0);
      }
    }
    return a;
  }
  const { group, i } = s;
  if (group === 'grid') {
    // An open inlay instead of overlapping slabs. Even an enormous, flat
    // board has only one coloured surface in the centre of each square.
    at(g,K.roundedBox(6.4,.26,6.4,.08,ink),0,0,0);
    const outline=new Shape();
    outline.moveTo(-.92,-.92);outline.lineTo(.92,-.92);outline.lineTo(.92,.92);outline.lineTo(-.92,.92);outline.closePath();
    const hole=new Path();hole.moveTo(-.79,-.79);hole.lineTo(-.79,.79);hole.lineTo(.79,.79);hole.lineTo(.79,-.79);hole.closePath();
    outline.holes.push(hole);
    const frame=new ShapeGeometry(outline).rotateX(-Math.PI/2);
    for(const sign of [-1,1]){
      at(g,K.trim(stripes(K,1.6,.025,.14,8)),0,.26,sign*3.04);
      for(const side of [-1,1])light(side*2.8,.26,sign*3.04,.42,.09);
    }
    for (let z = 0; z < 3; z++) for (let x = 0; x < 3; x++) {
      const cx = (x - 1) * 1.93, cz = (z - 1) * 1.93;
      const face=at(g,new Mesh(frame,markings.idle),cx,.263,cz);
      face.receiveShadow=true;
      const a = shape(1.76, .18, 1.76);
      a.face = face;
      a.icon = at(g, K.box(.22, .02, .22, K.layered(K.mat(trim),3)), cx, .26, cz);
      a.icon.rotation.y = Math.PI / 4;
    }
  } else if (group === 'gate') {
    for (const side of [-1, 1]) {
      const x = side * 3.2, H=s.rise;
      at(g, K.roundedBox(.4, 3.7*H, .64, .09, ink), x, 0, 0);
      at(g, K.box(.21, 3.18*H, .685, steel), x, .17*H, 0);
      at(g, K.box(.44, .18, .72, gold), x, 3.29*H, 0);
      light(x, 3.7*H, 0, .34, .5);
      at(g, K.box(.45, .095, .72, mats.active), x, .28, 0);
    }
    for (let j = 0; j < s.count; j++) {
      const vertical = i === 2 || i === 3 || (i === 7 && j === 1);
      shape(vertical ? .21 : i === 6 ? 3 : 6, vertical ? 3.55*s.rise : .21, .25);
    }
  } else if (group === 'orbit' || group === 'rain') {
    // Thin, deliberately passable markings, distinct from a supporting floor.
    for (const side of [-1, 1]) {
      at(g, K.box(.52, .018, .24, ink), side*3.2, .01, 0);
      light(side*3.2, .028, 0, .42, .15);
    }
    for (let j = 0; j < s.count; j++) {
      const diameter = group === 'rain' ? 1.22 : s.count === 1 ? 1.38 : 1.04;
      shape(diameter, diameter, diameter, true);
    }
  } else if (group === 'spin') {
    g.add(K.cyl(.63, .78, .2, ink, 16));
    at(g, K.cyl(.39, .39, 1.57, steel, 16), 0, .2, 0);
    for (const y of [.28, 1.45]) at(g, K.cyl(.42, .42, .14, gold, 16), 0, y, 0);
    light(0, 1.77, 0, .49, .49);
    for (let j = 0; j < s.count; j++) shape(3.65, .26, .28);
  } else {
    slab(6.4, 3.1);
    for (let j = 0; j < 5; j++) {
      const x = (j - 2) * 1.16;
      at(g, K.cyl(.54, .54, .08, ink, 12), x, .2, 0);
      const a = shape(.83, 1, .83);
      a.face = at(g, K.cyl(.46, .46, .04, mats.idle, 12), x, .28, 0);
      for (const z of [-.22, 0, .22]) at(g, K.box(.58, .018, .08, steel), x, .32, z);
    }
  }
  const r = { parts, lights, mats:markings };
  g.userData.refs = r;
  animate(r, s, cfg0, wrap(s.preview + cfg0.phase), true, false);
  return g;
}

// Moving laser segments are centred boxes in the part's local frame.
// The width, height and heading here also parameterize contact below.
function place(a, on, x, y, z, angle = 0, w = 1, h = 1) {
  a.live = a.node.visible = on;
  const pos=a.node.position;
  if (pos.x===x && pos.y===y && pos.z===z && a.node.scale.x===w && a.node.scale.y===h && a.angle===angle) {
    if(a.fixture)a.fixture.visible=on;
    return;
  }
  a.node.position.set(x, y, z);
  a.node.scale.set(w, h, 1);
  if (a.angle !== angle) a.node.rotation.y = a.angle = angle;
  if (!a.node.matrixAutoUpdate) a.node.updateMatrix();
  if (a.fixture) {
    a.fixture.visible = on;
    if(a.fixture.position.x===x && a.fixture.position.z===z && a.fixture.position.y===.055)return;
    a.fixture.position.set(x, .055, z);
    if (!a.fixture.matrixAutoUpdate) a.fixture.updateMatrix();
  }
}
const spins = [
  [0, 1, 2, 7, 8, 3, 6, 5, 4],
  [0, 2, 0, 2, 1, 2, 0, 2, 0],
  [0, 1, 2, 3, 4, 5, 6, 7, 8],
];
function gridHot(i, t, j) {
  const x = j % 3, z = Math.floor(j / 3);
  switch (i) {
    case 0: return (x + z) % 2 === Math.floor(2 * t);
    case 1: return z === Math.floor(3 * t);
    case 2: return x !== Math.floor(3 * t);
    case 3: return wrap(t - spins[0][j] / 9) < .33;
    case 4: return (x + z) % 3 === Math.floor(t * 3);
    case 5: return spins[1][j] === Math.floor(t * 3);
    case 6: return wrap(t - spins[2][j] / 9) < .14;
    case 7: return (t < .5 ? z !== 2 : z !== 0) && (t < .25 || (t >= .5 && t < .75) ? x !== 1 : (t < .5 ? (z % 2 ? x !== 0 : x !== 2) : (z % 2 ? x !== 2 : x !== 0)));
  }
}
function path(i, t, j, count, out) {
  const a = TAU * (t + j/count), c = cos(a), s = sin(a);
  switch (i) {
    case 0: return out.set(3.2*s, .77, 0);
    case 1: return out.set(3*s, .6, 1.9*sin(2*a));
    case 2: return out.set(3.2*c, .59 + 2.8*abs(s), 0);
    case 3: return out.set(2.8*c, 1.58 + .92*sin(3*a), 2.8*s);
    case 4: return out.set(3.4*s, .64, (j-1)*2.1);
    case 5: return out.set(j ? 0 : 3*s, .66, j ? 3*cos(a) : 0);
    case 6: return out.set(3*c, 2.05 + 1.42*s, (j-.5)*2.3);
    case 7: return out.set((1.95 + 1.55*sin(TAU*t))*c, .64, (1.95 + 1.55*sin(TAU*t))*s);
  }
}
function jetDelay(i, j) {
  switch (i) {
    case 0: return 0;
    case 1: return j * .14;
    case 2: return abs(j-2) * .24;
    case 3: return (2-abs(j-2)) * .2;
    case 4: return (j%2) * .5;
    case 5: return [0,.5,.25,.75,0][j];
    case 6: return [0,.2,.4,.2,0][j];
    case 7: return j*.2;
  }
}
function drop(i, j, t, v) {
  switch (i) {
    case 0: return v.set((j-1)*2, 0, j*.19);
    case 1: return v.set((j-2)*1.38, 0, abs(j-2)*.1);
    case 2: return v.set((j-1)*2, (j-1)*2, j*.2);
    case 3: return v.set((j%2 ? -1 : 1)*1.25, (j-1.5)*1.75, j*.18);
    case 4: return v.set(sin(j*TAU/6)*2.6, cos(j*TAU/6)*2.6, j/6);
    case 5: return v.set((j-2)*1.4, 0, j===(t*3)%5 ? -1 : 0);
    case 6: return v.set((j%3-1)*2, (Math.floor(j/3)-1)*2, (j%2)*.46);
    case 7: return v.set(0, (j-1.5)*1.65, (3-j)*.17);
  }
}
const point = V3();
function animate(r, s, cfg, t, enabled, priming) {
  const m = r.mats, i = s.i, rev = cfg.reverse ? -1 : 1, warning = cfg.lead/cfg.period;
  let active = false, warn = priming;
  for (let j = 0; j < r.parts.length; j++) {
    const a = r.parts[j], k = rev===1 ? j : s.count-1-j;
    switch (s.group) {
      case 'grid': {
        const on = enabled && gridHot(i,t,k);
        const next = enabled && !on && gridHot(i,wrap(t+min(warning,.09)),k);
        place(a,on,(j%3-1)*1.93,.345,(Math.floor(j/3)-1)*1.93);
        a.face.material = on ? m.active : next || priming ? m.warn : m.idle;
        a.icon.visible=!on;
        if(a.icon.scale.x!==(next?3:1)){
          a.icon.scale.setScalar(next?3:1);
          if(!a.icon.matrixAutoUpdate)a.icon.updateMatrix();
        }
        warn ||= next; break;
      }
      case 'gate': {
        const b = t*TAU, f = sin(b)*rev;
        const shift = (j ? -1 : 1);
        const pulse = i === 4 || i === 5;
        const u = wrap(t + j*.5);
        const on = enabled && (!pulse || u < .36);
        warn ||= enabled && pulse && u >= 1-min(.12,warning);
        if (i === 2 || i === 3 || (i === 7 && j === 1)) {
          place(a, on, i===3 ? shift*(1.53 + 1.32*f) : 2.8*f, 1.775*s.rise, 0);
        } else {
          const y = i===0 ? 1.68 + 1.4*f : i===1 ? 1.68 + shift*1.33*f : i===4 ? .55 : i===5 ? (j ? 1.45 : .42) : i===6 ? .4 + (k ? 1 : 0) : .46;
          place(a, on, i===6 ? shift*1.5 : 0, y*s.rise, 0);
        }
        break;
      }
      case 'spin': {
        const b = t*TAU;
        let angle = rev*b + j*TAU/s.count;
        if (i===3) angle = rev*1.46*sin(b) + j*Math.PI;
        if (i===4) angle = rev*(b + .38*sin(3*b)) + j*Math.PI;
        if (i===5) angle = (j%2 ? -1 : 1)*rev*b + j*Math.PI/2;
        const y = i===2 || i===5 ? (j%2 ? 1.38 : .53) : i===6 ? 1.35+.92*sin(b*2) : .55;
        const reach = i===7 ? .56+.44*cos(2*b + j*TAU/s.count) : 1;
        const d = .38+1.825*reach;
        place(a,enabled,cos(angle)*d,y,-sin(angle)*d,angle,reach); break;
      }
      case 'orbit': {
        path(i,t,j,s.count,point);
        place(a,enabled,rev*point.x,point.y,point.z,.4*sin(t*TAU));
        break;
      }
      case 'jet': {
        const u = wrap(t-jetDelay(i,k));
        const live = i===7 ? .68 : i===6 ? .21 : .35;
        const on = enabled && u<live;
        const next = enabled && u>1-min(warning,(1-live)*.8);
        const h = (.12 + .88*clamp(min(u,live-u)*22,0,1)) *
          (i===5 ? (j%2 ? 3.1 : .64) : i===6 ? .64 : 2.7);
        place(a,on,(j-2)*1.16,.31+h/2,0,0,1,h);
        a.face.material = on ? m.active : next || priming ? m.warn : m.idle;
        warn ||= next; break;
      }
      case 'rain': {
        // One gap per volley, fixed throughout descent. The clock picks a
        // different lane at the next volley.
        drop(i,k,(r.volley || 0) + (i===5 && t>.41 ? 1 : 0),point);
        const u = wrap(t - point.z), on = enabled && point.z >= 0 && u < .41;
        const next = enabled && point.z >= 0 && u >= 1-min(.4,warning);
        const y = .61 + (u < .31 ? 5*(1-(u/.31)**2) : 5*((u-.31)/.1)**2);
        place(a,on,point.x,on ? y : .61,point.y,.4*sin(t*TAU));
        a.fixture.visible = on || next || (priming && point.z >= 0);
        a.fixture.children[0].material = next || priming ? m.warn : m.active;
        warn ||= next; break;
      }
    }
    active ||= a.live;
  }
  for (const lamp of r.lights) lamp.material = warn ? m.warn : active ? m.active : m.idle;
  return warn;
}

// Bridge coordinates are already yaw-local, with walker origins .4 above
// their feet. Work in metres so resizing a floor never resizes Pip.
function overlaps(a, l, actor, scale) {
  const feet = actor ? l.y - .4 : l.y - .44;
  const radius = actor ? actor.body?.radius ?? actor.radius ?? .36 : .58;
  const head = feet + (actor ? actor.body?.height ?? actor.height ?? 1.45 : 1.12);
  const p = a.node.position, y = p.y * scale.y;
  const dx = l.x - p.x*scale.x, dz = l.z - p.z*scale.z;
  if (a.sphere) {
    const r = a.w * .5 * scale.x;
    const dy = max(0, feet + radius - y, y - head + radius);
    return dx*dx + dz*dz + dy*dy <= (r+radius)**2;
  }
  const halfH = a.h * a.node.scale.y * scale.y / 2;
  if (head < y-halfH || feet > y+halfH) return false;
  const c = cos(a.angle), s = sin(a.angle);
  const x = max(0, abs(dx*c-dz*s) - a.w*a.node.scale.x*scale.x*.5);
  const z = max(0, abs(dx*s+dz*c) - a.d*scale.z*.5);
  return x*x + z*z <= radius*radius;
}
class Gauntlet extends Mech {
  constructor(part, ctx, s) {
    super(part, ctx);
    const joints = new Set(), independent = new Set(this.refs.lights);
    for (const a of this.refs.parts) {
      joints.add(a.node);
      independent.add(a.fixture); independent.add(a.face); independent.add(a.icon);
    }
    this.baked = bakeRigidParts(this.object3D, joints, independent);
    // These accents change material only. Moving pieces rebuild their local
    // matrix in place() when their pose changes, including after a reset.
    for (const obj of [...joints,...independent]) if(obj){
      obj.updateMatrix(); obj.matrixAutoUpdate=false; obj.userData.rigidPose=true;
      for(const child of obj.children){child.updateMatrix(); child.matrixAutoUpdate=false;}
    }
    this.spec = s; this.fixedColliderOffsets=true;
    this.cfg = cfg(part, s);
    this.on = !!ctx.signals?.get?.(this.cfg.channel);
    this.elapsed = 0;
    this.hits = new WeakMap();
    this.step(0);
  }
  dispose() {
    for (const mesh of this.baked) mesh.geometry.dispose();
    super.dispose?.();
  }
  onSignal(ch, on) { if (this.cfg.channel === ch) this.on = on; }
  step(dt) {
    const c = this.cfg;
    // Only approach triggers and the first warning sound need a local distance.
    const nearMode=c.mode!=='cycle' && c.mode!=='while ON' && c.mode!=='while OFF';
    let near=nearMode && this.nearby();
    const manual = c.mode !== 'cycle';
    const run = !manual || (c.mode === 'while ON' ? this.on : c.mode === 'while OFF' ? !this.on : near);
    if (!run) this.elapsed = 0;
    else this.elapsed += dt;
    const time = manual ? this.elapsed : this.ctx.time ?? this.t;
    const prime = run && time < c.lead;
    const live = run && !prime && !(c.mode === 'once per approach' && time >= c.lead+c.period);
    const t = max(0,time-c.lead) / c.period + c.phase;
    this.refs.volley = Math.floor(t);
    const warn = animate(this.refs, this.spec, c, wrap(t), live, prime);
    if (warn && !this.warn && this.t > .1 && (nearMode?near:this.nearby())) this.sfx('ui', { pitch: 1.3, volume: .2 });
    this.warn = warn;
  }
  nearby(){
    const p=this.playerLocal();
    if(!p)return false;
    const y=p.y/this.spec.rise;
    return p.x*p.x+p.z*p.z+y*y<64;
  }
  kartHit(l, k) {
    if (!this.isActive || (this.hits.get(k) ?? -1) > this.t) return null;
    for (const a of this.refs.parts) {
      if (!a.live || !overlaps(a, l, k.actor, this.scale)) continue;
      this.hits.set(k, this.t + (this.cfg.effect === 'hurt' ? 1.25 : .52));
      return effects[this.cfg.effect];
    }
    return null;
  }
}

const defs = [];
const cases = {
  grid: { size: [6.4,.44,6.4], colliders: () => [box(6.4,.26,6.4)], count: 9, tag: 'tile' },
  gate: { size: [6.8,3.74,.66], colliders: p => [-3.2,3.2].map(x=>box(.4,clamp(num(p,"height",3.74),1,32),.66,[x,0,0])), tag: 'laser' },
  spin: { size: [8.1,2.5,8.1], colliders: () => [cyl(.78,.2),cyl(.42,1.61,[0,.2,0])], tag: 'rotor' },
  jet: { size: [6.4,3.42,3.1], colliders: () => [box(6.4,.2,3.1),...[-2,-1,0,1,2].map(j=>cyl(.54,.14,[j*1.16,.2,0]))], count: 5, tag: 'geyser' },
  orbit: { size: [8.2,4.2,7], colliders: () => [], tag: 'orb' },
  rain: { size: [6.8,6.3,6.8], colliders: () => [], tag: 'meteor' },
};
function series(group, patterns) {
  const type = cases[group];
  const presets=Object.fromEntries(patterns.map(([key,,,period,,effect='hurt'])=>[key,{period,effect}]));
  const family={grid:'Switchboard Tiles',gate:'Beam Gate',spin:'Clockwork Rotor',jet:'Jet Organ',orbit:'Marble Orbits',rain:'Skyfall Drums'}[group];
  const options=patterns.map(([value,label])=>({value,label}));
  const specFor=(p,i)=>{
    const idx=patterns.findIndex(a=>a[0]===p.props?.pattern);
    const index=idx<0?i:idx;
    const [,,,period,count=type.count,effect='hurt',preview=.19]=patterns[index];
    return {group,i:index,count,effect,period,preview, rise:group==="gate"?clamp(num(p,"height",3.74),1,32)/3.74:1};
  };
  patterns.forEach(([id, label, description, period, count=type.count, effect='hurt', preview=.19], i) => {
    const s = { group, i, count, effect, period, preview };
    defs.push({
      noBatch: true, id: 'festival_' + id, hidden:i!==0, label:i===0?family:label,
      description:i===0?'Pick one of eight patterns. '+description:description, category: 'obstacles', hazard: 'festival_' + id,
      tags: ['festival', 'gauntlet', 'hazard', 'signal', 'timed', group, type.tag, effect,...patterns.map(a=>a[1])],
      linkGroup: 'receiver', size: type.size, ...(group==='gate'?{sizeFor:p=>[6.8,clamp(num(p,'height',3.74),1,32),.66]}:{}), scaleMode: ['grid','gate','jet'].includes(group) ? 'xz' : 'uniform',
      props: {pattern:{...select('Pattern',options,id),presets,help:'Selecting a pattern recalls its original timing and contact. Adjust both below.'},...props(s),...(group==='gate'?{height:n('Height (m)',3.74,1,32,.01)}:{})}, buildMesh: (p,K) => build(p,K,specFor(p,i)), colliders: type.colliders,
      create: (p,ctx) => new Gauntlet(p,ctx,specFor(p,i)),
      editorGizmo(p, K) {
        const g = K.group();
        if (group === 'orbit') {
          const rev = bool(p,'reverse',false) ? -1 : 1;
          const preset=specFor(p,i);
          for(let j=0;j<preset.count;j++) {
            const pts = [];
            for(let n=0;n<=64;n++) {
              const v = path(preset.i,n/64,j,preset.count,V3());
              v.x *= rev; pts.push(v);
            }
            g.add(line(pts,gold));
          }
        }
        if (str(p,'mode','cycle').startsWith('while')) g.add(channelLinks(p,['switch'],.5));
        return g;
      },
    });
  });
}
series('grid', [
  ['checker','Checker Fever','Trade places between hot and cold squares. Amber rims mark the next danger.',3.8],
  ['tide','Red Tide Tiles','A hot row moves across the floor. Leap over it or follow in its wake.',4.8],
  ['crosswalk','Narrow Crossing','Only one column stays cool. Move sideways as the safe lane changes.',6.6],
  ['snail','Catherine Spiral','A three-tile fuse spirals into the middle. Follow the tail to cut through.',6.3],
  ['bias','Diagonal Slide','A sloping stripe of sticky tiles drags the player to a crawl.',4.5,9,'slow'],
  ['plus','Plus & Corners','Move between corner squares, the centre and the arms of a cross.',4.5],
  ['popcorn','Popcorn Floor','Spring tiles fire in reading order. Use the last pop to reach a high exit.',5.4,9,'bounce'],
  ['stitch','Needle Threader','A safe zigzag shifts across the board. Wait at the cool end, then take the opening.',7.2],
]);
series('gate', [
  ['limbo','Limbo Ladder','One light bar rises and falls. Run underneath it or hop across.',3.6,1],
  ['clap','Clapping Gate','Two light bars pinch together, then split. Jump high or wait for room.',4,2],
  ['scan','Sweep Scanner','A vertical beam scans the opening. Follow just behind the beam.',3.4,1,'hurt',.05],
  ['pinch','Pinch Point','Vertical shutters close toward the middle. Dash through the centre as they split.',3.8,2,'hurt',.95],
  ['toll','Pulse Toll','A low force field kicks intruders back. Amber means it is about to switch on.',2.6,1,'bump'],
  ['kneel','Knees & Nose','Two beams alternate at shin and face height. Time a leap or take the silent beat.',4.4,2],
  ['split','Split Decision','A high half-beam and a low half-beam. Choose the jump or the crouch. Use a signal to clear both.',3.4,2],
  ['zip','Crosshair Gate','A moving vertical slit crosses a low tripwire. Find the clear side and jump.',4.2,2,'hurt',.52],
]);
series('spin', [
  ['hand','Minute Hand','A single slow arm circles the brass post. Slip in behind it.',4.8,1],
  ['tri','Three Wishes','Three bumpers split the floor into moving wedges. Keep pace inside a wedge.',5.8,3,'bump'],
  ['hilo','High-Low Mixer','Alternate between jumping the low arm and ducking the high arm.',5.2,2],
  ['wiper','Windshield Wiper','A double-ended beam reverses at both edges instead of spinning all the way around.',5.5,2],
  ['stutter','Watchmaker’s Hiccup','The hands hesitate three times each turn. Sprint while they pause.',6.4,2],
  ['rewind','Rewind Rotor','High and low arms spin in opposite directions. Wait outside their reach before crossing.',8.2,4],
  ['swell','Carousel Swell','The light beam rises twice per turn. A high pass leaves room below.',5,1],
  ['clover','Clover Fan','Three extending arms. Cut across the shrinking tips or leap over the long one.',6.5,3],
]);
series('orbit', [
  ['scoot','Shuttle Marble','A single heavy marble slides across the lane. Leap it at the centre.',3.4,1],
  ['eight','Figure Eight','An orb traces a sideways eight. The middle is crossed twice per lap.',5.6,1],
  ['skip','Skipping Pearls','Two weighted beads bounce in high arcs. Pass under the high point.',4.3,2,'bump'],
  ['halo','Halo Hoppers','Three motes share a rolling orbit. Cut through the middle.',6.4,3],
  ['loom','Weaving Loom','Three lanes slide out of step. Cross them one lane at a time.',4.2,3],
  ['junction','Marble Junction','Two crossing patrols guard the centre. Approach diagonally.',5,2],
  ['wheel','Ferris Twins','Two vertical orbits in adjacent lanes. Trade lanes when the nearer orb lifts.',4.2,2],
  ['petal','Petal Burst','A ring of four marbles closes in, then blooms outward. Escape through a widening gap.',6.8,4],
]);
series('jet', [
  ['steam','Boiler Row','A wall of steam erupts across five grates. Use the pressure to jump.',3.8,5,'bounce'],
  ['zipper','Zipper Vents','Five jets run from one end to the other. Follow the wave.',4.2],
  ['seed','Seed Fountain','The centre fires first. Cut back inside as the outer vents ignite.',4.5],
  ['funnel','Funnel Furnace','Two fires run inward and meet. Start at the edge as they recede.',3.8],
  ['oddeven','Odd & Even','Alternate safe lanes. Step between the two sets of jets.',3.6],
  ['flute','Pipe Organ','Five vents play staggered high and low notes. Hop the short jets.',4.6],
  ['kick','Kickline','A ripple of low jets shoves the player. Jump over the kick.',3,5,'bump'],
  ['runway','Vanishing Lane','A narrow gap moves along a long-burning vent row. Match its pace.',6],
]);
series('rain', [
  ['drums','Falling Drums','Watch the amber circles. Three drums strike one after another.',3.6,3],
  ['fold','Folding Fan','Five impacts spread out from the middle of the lane.',4.4,5],
  ['slant','Slant Shower','Three descending marbles land on a diagonal. Cross against the grain.',3.6,3],
  ['footsteps','Giant Footsteps','Left and right impacts alternate up the path. Take the opposite side.',4.8,4,'bump'],
  ['clock','Clockfall','Six falling stars walk around a circle. Follow one or stand at the centre.',5.4,6],
  ['gap','Lucky Gap','One changing lane stays clear in each volley. Look for the missing ring.',3.2,5],
  ['hail','Hail Board','A checkerboard of falling stars. Swap tiles between the two waves.',4.8,9],
  ['chase','Chasing Echoes','Impacts travel toward the entrance. Dash through after they land.',3.8,4],
]);
export default defs;
