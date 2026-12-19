// Constant velocity interception, relative to each muzzle. Respect the nose
// cone for both the target and the solution, so locks never shoot sideways.
export function interceptPoint(from, dir, target, speed, out) {
  if (!target?.pos || target.dead || target.dying || target.alive === false || !(speed > 0)) return null;
  const vel = target.body?.vel || target.vel, vx = vel?.x || 0, vy = vel?.y || 0, vz = vel?.z || 0;
  const x = target.pos.x - from.x, y = target.pos.y + (target.body?.height ?? 1) * 0.5 - from.y, z = target.pos.z - from.z;
  const c = x*x + y*y + z*z;
  if (c < 1 || x*dir.x + y*dir.y + z*dir.z < 0.86 * Math.sqrt(c)) return null;
  const a = vx*vx + vy*vy + vz*vz - speed*speed, b = x*vx + y*vy + z*vz;
  const disc = b*b - a*c;
  if (disc < 0) return null;
  // Smaller positive solution of a*t*t + 2*b*t + c = 0, including a=0.
  const t = c / (Math.sqrt(disc) - b);
  if (!(t > 0 && t <= 4)) return null;
  out.set(x + vx*t, y + vy*t, z + vz*t);
  return out.dot(dir) >= 0.86 * out.length() ? out.add(from) : null;
}
