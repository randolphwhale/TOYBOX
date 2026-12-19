import { LineCurve3, QuadraticBezierCurve3, Vector3 } from 'three';

// A fork follows the two actual radii through the hub. An elbow is a single
// quadratic. Use arc length, not chord length, for both riders and couriers.
export function track(r, n, start, end) {
  const hub = n.ends.length > 2;
  const bend = !hub && Math.abs(start.axis.dot(end.axis)) < .01;
  const path = bend
    ? new QuadraticBezierCurve3(start.at, n.center, end.at)
    : new LineCurve3(start.at, end.at);
  path.arcLengthDivisions = 40;
  const half = hub ? start.at.distanceTo(n.center) : path.getLength() / 2;
  Object.assign(r, {
    n, start, end, path, half, hub, bend, shape:n.shape,
    len:Math.max(.001, half + (hub ? end.at.distanceTo(n.center) : half)),
    dist:0,
  });
}

// Socket objects stay live through rigid motion. Stretch is different from
// rotation/translation and requires recalculating the physical arc lengths.
export function rescale(r) {
  if (r.shape === r.n.shape) return;
  const t = r.dist / r.len;
  track(r, r.n, r.start, r.end);
  r.dist = t * r.len;
}

export function point(r, out) {
  if (!r.hub && !r.reverse) return r.path.getPointAt(r.dist / r.len, out);
  if (r.dist < r.half) return out.lerpVectors(r.start.at, r.n.center, r.dist / r.half);
  return out.lerpVectors(r.n.center, r.end.at, (r.dist - r.half) / Math.max(.001, r.len - r.half));
}

export function direction(r, out) {
  if (r.bend) return r.path.getTangentAt(r.dist / r.len, out);
  return r.dist < r.half ? out.copy(r.start.axis).negate() : out.copy(r.end.axis);
}

const up = new Vector3(0, 1, 0);
export function normal(p, out) {
  out.copy(up);
  return p.gravityFrame ? out.applyQuaternion(p.gravityFrame.q) : out;
}
