// The editor, mesh and simulation all describe a centreline in this local frame.
// A dock's wide lip is deliberately private. Only its inner ring can make a link.
import { Matrix4, Vector3 as V } from 'three';
import { partYaw } from '../core/math.js';

const straight = ['back', 'forward'];
const ports = {
  mouth: ['forward'], tube: straight, bend: ['back', 'right'], rise: ['back', 'up'],
  drop: ['forward', 'down'], shaft: ['down', 'up'], fork: ['back', 'left', 'right'],
  cross: ['back', 'forward', 'left', 'right'], boost: straight, coin: straight,
  gate: straight, patrol: straight, snap: straight,
};
const directions = {forward:[0,0,1], back:[0,0,-1], left:[-1,0,0], right:[1,0,0], up:[0,1,0], down:[0,-1,0]};
export const offset = new V(0, 1.18, 0);
export const vector = name => new V(...directions[name]);
export const kind = p => p.type.slice(6);
export const names = k => ports[k];
export const isGlassPipe = type => type?.startsWith('glass_') && Object.hasOwn(ports, type.slice(6));
export const minSpan = 4, maxSpan = 24;
export const span = p => ['tube', 'shaft'].includes(kind(p)) ? Math.min(maxSpan, Math.max(minSpan, +p.props?.length || minSpan)) : 4;

function socket(name, radius) {
  const local = vector(name).multiplyScalar(radius).add(offset);
  return {name, local, at: new V(), axis: new V(), next: null};
}

function place(s, matrix, centre) {
  s.at.copy(s.local).applyMatrix4(matrix);
  s.axis.subVectors(s.at, centre).normalize();
  return s;
}

export function pipeSockets(p) {
  const matrix = new Matrix4().makeRotationY(partYaw(p))
    .scale(new V(...(p.scale || [1, 1, 1]))).setPosition(...p.pos);
  const centre = offset.clone().applyMatrix4(matrix);
  return names(kind(p)).map(name => place(socket(name, span(p) / 2), matrix, centre));
}

export function pipeNode(e) {
  const k = kind(e.part), r = span(e.part) / 2;
  const ends = names(k).map(name => socket(name, r));
  const n = {
    e, k, r, ends, t: e.part.props || {}, lip: k === 'mouth' ? socket('back', r) : null,
    center: new V(), frame: new Matrix4(), last: new V(), scale: new V(), up: new V(), taken: false,
  };
  updateFrame(n, true);
  return n;
}

const pose = new Matrix4(), tilt = new Matrix4();
export function updateFrame(n, force = false) {
  // Mover.applyTo has already set pose and tilt. World._place won't update the
  // render root until *after* the last physics substep, so don't use matrixWorld.
  const e = n.e, g = e._motionTilt;
  const active = e.alive !== false && !e.inactive;
  if (force || n.active !== active) { force = true; n.active = active; }
  if (!force && !g && !n.tilted && e.yaw === n.angle && n.last.equals(e.pos) && n.scale.equals(e.scale)) return false;
  pose.makeRotationY(e.yaw).scale(e.scale).setPosition(e.pos);
  // With non-uniform scale the motion node carries S^-1 Q S directly.
  if (g) pose.multiply(g.matrixAutoUpdate ? tilt.makeRotationFromQuaternion(g.quaternion) : g.matrix);
  if (!force && n.frame.equals(pose)) return false;
  if (!n.scale.equals(e.scale)) n.shape = (n.shape || 0) + 1;
  n.tilted = !!g;
  n.last.copy(e.pos); n.angle = e.yaw; n.scale.copy(e.scale);
  n.frame.copy(pose);
  n.center.copy(offset).applyMatrix4(pose);
  n.up.set(0, 1, 0).transformDirection(pose);
  for (const s of n.ends) place(s, pose, n.center);
  if (n.lip) place(n.lip, pose, n.center);
  return true;
}

const EPS = .005;
export const opposite = (a, b) => a.axis.dot(b.axis) < -.999;
export const coincident = (a, b) => a.at.distanceToSquared(b.at) < EPS * EPS;

const key = (x, y, z) => x + ',' + y + ',' + z;
const valid = p => Math.max(Math.abs(p.x),Math.abs(p.y),Math.abs(p.z)) < Number.MAX_SAFE_INTEGER - 1;

// A cell is a broad phase only. Centre cells on the authoring grid so an
// ordinary straight probes just one bin. Always verify the physical distance.
// Extreme imported coordinates mustn't stall i++ beyond integer precision.
function scan(bins, p, s, visit, touched) {
  if (!valid(p)) return;
  const x = p.x + .5, y = p.y + .5, z = p.z + .5;
  const x1 = Math.floor(x+EPS), y1 = Math.floor(y+EPS), z1 = Math.floor(z+EPS);
  for (let i = Math.floor(x-EPS); i <= x1; i++) for (let j = Math.floor(y-EPS); j <= y1; j++) for (let k = Math.floor(z-EPS); k <= z1; k++) {
    const list = bins.get(key(i,j,k));
    if (!list) continue;
    for (const o of list) if (s !== o && p.distanceToSquared(o.at) < EPS*EPS) visit(s,o,touched);
  }
}

function insert(bins,s) {
  const p = s.at;
  if (!valid(p)) { s.cell = null; return; }
  (s.previous ||= new V()).copy(p);
  const id = s.cell = key(Math.floor(p.x+.5),Math.floor(p.y+.5),Math.floor(p.z+.5));
  let list = bins.get(id);
  if (!list) bins.set(id, list = []);
  list.push(s);
}

function clear(s) {
  s.hiddenNeighbour = false;
  s.ambiguous = !valid(s.at);
  s.hit = null;
}

// An inactive neighbour reserves its own branch but cannot block a live pair.
function match(s,o) {
  if (s.ref.n.active === false || o.ref.n.active === false) {
    if (o.ref.n.active === false && opposite(s,o)) s.hiddenNeighbour = true;
    return;
  }
  if (s.hit || !opposite(s,o)) s.ambiguous = true;
  s.hit = o.ref;
}
function both(s,o) { match(s,o); match(o,s); }
function mark(s,o,touched) { touched.add(o); }
function commit(s) {
  const other = s.hit?.s;
  s.conflict = s.ambiguous || !!other && (other.ambiguous || other.hit?.s !== s);
  s.next = s.conflict ? null : s.hit;
  s.disabled = !s.next && s.hiddenNeighbour;
}

// Reuse the index when a maker moves one section in a large stationary
// network. Both old and new neighbours may change, including a third ring
// that stopped two otherwise compatible sockets from joining.
export class PipeJoints {
  constructor() {
    this.bins = new Map();
    this.touched = new Set();
    this.peers = new Set();
    this.delta = new Matrix4();
    this.test = new Matrix4();
  }
  remember(n) {
    if (!n.frame) return;
    (n.indexFrame ||= new Matrix4()).copy(n.frame);
    n.indexShape = n.shape;
    n.indexActive = n.active;
  }
  // A rigid train of sections may have moved a long way without changing
  // any relative pose. Prove that against the indexed frames, including
  // pitch and roll, instead of assuming that a named group stayed rigid.
  together(nodes) {
    const first = nodes[0];
    if (!first?.indexFrame) return false;
    const delta = this.delta.multiplyMatrices(first.frame, this.test.copy(first.indexFrame).invert());
    for (const n of nodes) {
      if (n.indexActive !== n.active || n.indexShape !== n.shape || !valid(n.center)) return false;
      const a = this.test.multiplyMatrices(delta,n.indexFrame).elements, b = n.frame.elements;
      for (let i=0;i<15;i++) if (!(Math.abs(a[i]-b[i]) < 1e-8)) return false;
    }
    return true;
  }
  rebuild(nodes) {
    const {bins} = this;
    bins.clear();
    this.shifted = false;
    for (const n of nodes) this.remember(n);
    for (const n of nodes) for (const s of n.ends) {
      s.ref ||= {n,s};
      clear(s);
      scan(bins,s.at,s,both);
      insert(bins,s);
    }
    for (const n of nodes) for (const s of n.ends) commit(s);
  }
  refresh(nodes, moved) {
    if (moved.length === nodes.length && this.together(nodes)) { this.shifted = true; return; }
    // After a common shift the bins still describe the old frame.
    if (this.shifted || moved.length * 3 >= nodes.length) { this.rebuild(nodes); return; }
    for (const n of moved) this.remember(n);
    const {bins,touched,peers} = this;
    for (const n of moved) for (const s of n.ends) {
      touched.add(s);
      if (!s.cell) continue;
      scan(bins,s.previous,s,mark,touched);
      const list = bins.get(s.cell);
      list.splice(list.indexOf(s),1);
      if (!list.length) bins.delete(s.cell);
    }
    for (const n of moved) for (const s of n.ends) {
      scan(bins,s.at,s,mark,touched);
      insert(bins,s);
    }
    for (const s of touched) {
      if (s.hit) peers.add(s.hit.s);
      clear(s);
      scan(bins,s.at,s,match);
      if (s.hit) peers.add(s.hit.s);
    }
    for (const s of touched) commit(s);
    for (const s of peers) commit(s);
    touched.clear();
    peers.clear();
  }
}

export function connectPipes(nodes) {
  new PipeJoints().rebuild(nodes);
}
