import { Matrix4, Vector3 } from 'three';
import { offset } from '../../parts/glassRoute.js';
import { preferred, routes } from './choice.js';
import { track, rescale, point, direction } from './travel.js';

export function makeHazard(n) {
  const root = n.e.object3D;
  n.jaw = root.getObjectByName('snap');
  n.top = root.getObjectByName('upper');
  n.bottom = root.getObjectByName('lower');
  n.signal = root.getObjectByName('timing');
}

export function cycleHazard(w, n) {
  if (!n.active) return;
  const {t, jaw, top, bottom, signal} = n;
  const period = t.period || 3, danger = t.active ?? .45;
  const cycle = (n.clock / period + (t.phase || 0)) % 1;
  const safe = t.disable && w.signals.get(t.disable);
  // Once the leading shoulder is inside an open shutter, let the rider
  // clear both jaws. This also covers a signal switching off mid-crossing.
  const ride = w.pipes?.ride;
  const crossing = n.k === 'gate' && ride?.n === n && ride.admitted && ride.dist < ride.half + .72;
  n.shut = cycle < danger && !safe && !crossing;
  n.until = safe ? Infinity : ((n.shut ? danger : 1) - cycle) * period / (n.rate || 1);
  if (jaw) {
    jaw.scale.setScalar(n.shut ? 1 : .28);
    jaw.position.y = n.shut ? 0 : -.62;
    jaw.rotation.z = Math.sin(n.clock * 5) * .14;
  }
  if (top && bottom) { top.position.y = n.shut ? .34 : 1.19; bottom.position.y = -top.position.y; }
  // The lights change before the mechanism closes. Geometry still shows the
  // current state when colours are indistinguishable or the signal is off.
  if (signal) {
    const warning = !safe && !n.shut && (n.until < .45 || crossing && cycle < danger);
    signal.material.color.setHex(n.shut ? 0xff525f : warning ? 0xffc242 : 0x48ffba);
    signal.scale.setScalar(warning ? 1.04 + .045 * Math.sin(n.clock * 24) : 1);
  }
}

function reset(m) {
  const n = m.base;
  track(m, n, n.ends[0], n.ends[1]);
  m.dist = m.len / 2;
  m.steps = 0;
  m.cool = 0;
}

export function makeCourier(n) {
  const m = {base:n, mesh:n.e.object3D.getObjectByName('courier'), at:n.center.clone(), from:new Vector3()};
  reset(m);
  return m;
}

function reverse(m) {
  const d = m.len - m.dist;
  track(m, m.n, m.end, m.start);
  m.dist = d;
}

function nextLeg(w, m) {
  const next = m.end.next;
  if (!next || !next.n.active || next.n.shut || next.n.k === 'mouth' || ++m.steps >= (m.base.t.limit || 5)) {
    reverse(m); m.steps = 0; return;
  }
  const {n, s} = next;
  const exits = routes(n, s);
  if (!exits.length) { reverse(m); m.steps = 0; return; }
  // Keep the courier's legacy first-outlet fallback when the preferred socket
  // is the one it came in through. It can still be directed by a switch.
  let end = exits.find(o => o.name === n.t.courier);
  if (!end) {
    const follows = exits.some(o => o.name === n.t.prefer);
    const swapped = exits.length > 1 && n.t.switch && w.signals.get(n.t.switch);
    end = follows ? preferred(n, s, exits, w.signals) : exits[swapped ? 1 : 0];
  }
  track(m, n, s, end);
}

const inverse = new Matrix4(), tangent = new Vector3(), zAxis = new Vector3(0,0,1);
export function moveCourier(w, m, dt) {
  const {base, mesh} = m;
  if (!mesh || !base.active) return;
  if (!m.n.active) reset(m);
  const asleep = dt === 0 || (base.t.disable && w.signals.get(base.t.disable));
  m.asleep = asleep;
  m.cool = Math.max(0, m.cool - dt);
  rescale(m);
  m.before = m.n;
  point(m, m.from);
  if (!asleep) {
    let distance = dt * (base.t.speed || 3);
    // A shutter can close after entry. Turn away once, before crossing its jaws.
    if (m.n.shut && m.dist < m.half && m.dist + distance >= m.half - .6) reverse(m);
    for (let j = 0; j < 4 && distance > 0; j++) {
      const d = Math.min(distance, m.len - m.dist);
      m.dist += d; distance -= d;
      if (m.dist >= m.len) nextLeg(w, m);
    }
  }
  // Even an asleep courier follows the section where it fell asleep. Convert
  // that world point to its original mesh parent, including pitch and roll.
  point(m, m.at);
  inverse.copy(base.frame).invert();
  mesh.position.copy(m.at).applyMatrix4(inverse).sub(offset);
  direction(m, tangent).transformDirection(inverse);
  mesh.quaternion.setFromUnitVectors(zAxis, tangent);
  mesh.rotateZ(.18 * Math.sin(base.clock * 8));
  mesh.scale.setScalar(asleep ? .32 : 1);
}

// Sweep both centres over the same interval. The rider and courier can cover
// more than their combined widths per substep at the top typed speed. Using
// the newly moved section as the start frame cancels rigid group motion.
const offsetAtStart = new Vector3(), relative = new Vector3();
function adjacent(a,b) {
  if (a === b) return true;
  for (const s of a.ends) if (s.next?.n === b) return true;
  return false;
}
export function contactCourier(w, m, before, after, from, to) {
  if (!m.base.active || !m.mesh || m.asleep || m.cool) return;
  if (!adjacent(before,m.before) && !adjacent(after,m.n)) return;
  const v = offsetAtStart.subVectors(from,m.from);
  const d = relative.subVectors(to,m.at).sub(v);
  const t = Math.max(0,Math.min(1,-v.dot(d)/(d.lengthSq() || 1)));
  if (v.addScaledVector(d,t).lengthSq() >= .84 * .84) return;
  w.player.hurt(1, {reason:'Pipe courier', knockback:false});
  m.cool = 1.4;
  reverse(m);
}
