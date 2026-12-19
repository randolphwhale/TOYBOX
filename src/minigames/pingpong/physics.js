// fx_pingpong: table-tennis ball physics in REAL units (metres, seconds, rad/s), headless (no three.js).
// Frame (right-handed): origin = centre of the table top, y up, z along the table (the near player is at z < 0, facing +z;
// the far player at z > 0). The near player's right hand is -x. The view maps this frame onto a toy table (mode.js).
// Forces: gravity, quadratic air drag, Magnus lift (omega x v); spin decays slowly in the air.
// Contacts: the table top (restitution + friction on a hollow shell: spin kicks the ball, the ball's slip changes the spin),
// the net (body: dead stop; top cord: dribbles over or back), the floor. step() reports contacts as events.
export const TABLE = { halfL: 1.37, halfW: 0.7625, netH: 0.1525, netOver: 0.1525, floorY: -0.76 };
export const BALL = { r: 0.02, g: 9.81, kD: 0.12, kM: 0.005, e: 0.89, mu: 0.25, spinDecay: 0.15, floorE: 0.6 };
export const DT = 1 / 240;

export function makeBall() { return { p: { x: 0, y: 0, z: 0 }, v: { x: 0, y: 0, z: 0 }, w: { x: 0, y: 0, z: 0 } }; }
export function copyBall(b, out = makeBall()) {
  out.p.x = b.p.x; out.p.y = b.p.y; out.p.z = b.p.z; out.v.x = b.v.x; out.v.y = b.v.y; out.v.z = b.v.z; out.w.x = b.w.x; out.w.y = b.w.y; out.w.z = b.w.z;
  return out;
}
// acceleration at velocity v with spin w (gravity + drag + Magnus)
function acc(v, w, o) {
  const s = Math.hypot(v.x, v.y, v.z), kD = BALL.kD * s, kM = BALL.kM;
  o.x = -kD * v.x + kM * (w.y * v.z - w.z * v.y);
  o.y = -BALL.g - kD * v.y + kM * (w.z * v.x - w.x * v.z);
  o.z = -kD * v.z + kM * (w.x * v.y - w.y * v.x);
  return o;
}
const _a = { x: 0, y: 0, z: 0 }, _vm = { x: 0, y: 0, z: 0 };
export const onTable = (x, z, tol = 0) => Math.abs(x) <= TABLE.halfW + tol && Math.abs(z) <= TABLE.halfL + tol;

// one integration step (midpoint). Returns an event or null: {type:'table', x, z, side:-1|1} | {type:'net', cord} | {type:'floor'}
export function step(b, dt = DT) {
  const p = b.p, v = b.v, w = b.w, r = BALL.r;
  acc(v, w, _a);
  _vm.x = v.x + _a.x * dt * 0.5; _vm.y = v.y + _a.y * dt * 0.5; _vm.z = v.z + _a.z * dt * 0.5;
  acc(_vm, w, _a);
  const z0 = p.z, y0 = p.y, x0 = p.x;
  p.x += _vm.x * dt; p.y += _vm.y * dt; p.z += _vm.z * dt;
  v.x += _a.x * dt; v.y += _a.y * dt; v.z += _a.z * dt;
  const dec = Math.exp(-BALL.spinDecay * dt); w.x *= dec; w.y *= dec; w.z *= dec;
  let ev = null;
  // net: the ball's centre crosses z = 0 (allow the radius in front of the plane)
  if ((z0 < 0) !== (p.z < 0) || Math.abs(p.z) < r) {
    const k = Math.abs(p.z - z0) > 1e-9 ? (0 - z0) / (p.z - z0) : 1, cy = y0 + (p.y - y0) * Math.min(1, Math.max(0, k)), cx = x0 + (p.x - x0) * Math.min(1, Math.max(0, k));
    if (Math.abs(cx) <= TABLE.halfW + TABLE.netOver && cy > -r && cy < TABLE.netH + r && !b._netT) {
      const dir = Math.sign(v.z) || Math.sign(p.z - z0) || 1;
      if (cy < TABLE.netH - r * 0.5) { // into the net body: dead
        p.z = -dir * (r + 0.002); v.z = -dir * Math.abs(v.z) * 0.08; v.x *= 0.35; v.y = Math.min(v.y, 0) * 0.3; w.x *= 0.3; w.y *= 0.3; w.z *= 0.3;
        ev = { type: 'net', cord: false };
      } else { // clips the cord: loses pace, pops up, may dribble over
        const over = (cy - (TABLE.netH - r * 0.5)) / (r * 1.5); // 0 = low on the cord, 1 = just grazes
        v.z *= 0.25 + 0.45 * over; v.y = Math.abs(v.y) * 0.25 + 0.35 + 0.4 * (1 - over); v.x *= 0.7; w.x *= 0.5; w.z *= 0.5;
        if (over < 0.35) { p.z = -dir * (r + 0.002); v.z = -v.z * 0.5; }
        ev = { type: 'net', cord: true };
      }
      b._netT = 0.05;
    }
  }
  if (b._netT) { b._netT -= dt; if (b._netT <= 0) b._netT = 0; }
  // table top
  if (p.y < r && v.y < 0 && y0 >= r - 0.03 && onTable(p.x, p.z)) {
    p.y = r + (r - p.y) * 0.2;
    bounce(b, BALL.e, BALL.mu);
    return ev || { type: 'table', x: p.x, z: p.z, side: p.z < 0 ? -1 : 1 };
  }
  // floor
  if (p.y < TABLE.floorY + r && v.y < 0) { p.y = TABLE.floorY + r; v.y = -v.y * BALL.floorE; v.x *= 0.7; v.z *= 0.7; return ev || { type: 'floor', x: p.x, z: p.z }; }
  return ev;
}
// impact on a horizontal surface (normal +y): restitution on vy; friction impulse on the contact slip (hollow shell, I = 2/3 m r^2)
export function bounce(b, e, mu) {
  const v = b.v, w = b.w, r = BALL.r, vn = Math.abs(v.y);
  // contact point velocity: v + w x (-r y)   (w x (0,-r,0) = (r*w.z, 0, -r*w.x))
  const ux = v.x + r * w.z, uz = v.z - r * w.x, us = Math.hypot(ux, uz);
  v.y = vn * e;
  if (us < 1e-6) return;
  const dv = Math.min(mu * (1 + e) * vn, 0.4 * us); // slides the whole impact, or reaches rolling (slip * 2/5)
  const dx = -dv * ux / us, dz = -dv * uz / us;
  v.x += dx; v.z += dz;
  // dw = -(3 / 2r) (y x dv)   (y x (dx,0,dz) = (dz, 0, -dx))
  const k = -1.5 / r; w.x += k * dz; w.z += k * -dx;
}
// topspin (+) / backspin (-) of a ball about its horizontal direction of travel; side spin = w.y
export function topspinOf(b) {
  const vh = Math.hypot(b.v.x, b.v.z) || 1, dx = b.v.x / vh, dz = b.v.z / vh;
  return b.w.x * dz - b.w.z * dx; // w . (y x d) with y x d = (dz, 0, -dx)
}
// set the spin of a ball travelling horizontally along (dx, dz): top (+ topspin, - backspin), side (w.y)
export function setSpin(b, top, side = 0) {
  const vh = Math.hypot(b.v.x, b.v.z) || 1, dx = b.v.x / vh, dz = b.v.z / vh;
  b.w.x = top * dz; b.w.y = side; b.w.z = -top * dx;
}

// predict: run a copy forward; returns {events:[{t, ...ev, p:{x,y,z}}], ...} and calls onStep(ball, t) (return true to stop)
const _pb = makeBall();
export function simulate(b, { maxT = 3, onStep = null, stopAt = null, dt = DT } = {}) {
  const s = copyBall(b, _pb); s._netT = b._netT || 0;
  const events = []; let t = 0;
  while (t < maxT) {
    const ev = step(s, dt); t += dt;
    if (ev) { events.push({ t, ...ev, p: { x: s.p.x, y: s.p.y, z: s.p.z } }); if (stopAt && stopAt(ev, s, events)) break; }
    if (onStep && onStep(s, t)) break;
  }
  return { events, ball: s, t };
}

// ------------------------------------------------------------------ shot solver
// launch velocity from `from` with horizontal speed `vh`, spin (top, side) so the ball first comes down to the table plane at
// (tx, tz). Net clearance is checked by the caller (clearsNet). Returns {v:{x,y,z}, land:{x,z}, ok}.
const _sb = makeBall();
function flightLand(from, vx, vy, vz, top, side) {
  const s = _sb; s.p.x = from.x; s.p.y = from.y; s.p.z = from.z; s.v.x = vx; s.v.y = vy; s.v.z = vz; s._netT = 0; setSpin(s, top, side);
  let t = 0, netY = null; const z0 = from.z;
  while (t < 3) {
    const pz = s.p.z, py = s.p.y;
    // drag + Magnus integration without contacts
    acc(s.v, s.w, _a); _vm.x = s.v.x + _a.x * DT * 0.5; _vm.y = s.v.y + _a.y * DT * 0.5; _vm.z = s.v.z + _a.z * DT * 0.5; acc(_vm, s.w, _a);
    s.p.x += _vm.x * DT; s.p.y += _vm.y * DT; s.p.z += _vm.z * DT; s.v.x += _a.x * DT; s.v.y += _a.y * DT; s.v.z += _a.z * DT; t += DT;
    if (netY == null && (pz < 0) !== (s.p.z < 0) && z0 !== 0) { const k = (0 - pz) / (s.p.z - pz); netY = py + (s.p.y - py) * k; }
    if (s.p.y <= BALL.r && s.v.y < 0) { const k = (py - BALL.r) / Math.max(1e-6, py - s.p.y); return { x: s.p.x, z: pz + (s.p.z - pz) * k, t, netY, vy: s.v.y }; }
  }
  return { x: s.p.x, z: s.p.z, t, netY, vy: s.v.y };
}
export function solveShot(from, tx, tz, vh, top = 0, side = 0, out = { v: { x: 0, y: 0, z: 0 }, land: null, netY: null }) {
  let hx = tx - from.x, hz = tz - from.z; let hd = Math.hypot(hx, hz) || 1; hx /= hd; hz /= hd;
  let land = null, vy = 0;
  for (let outer = 0; outer < 3; outer++) {
    const dz = tz - from.z, dirz = Math.sign(dz) || 1;
    let lo = -vh * 1.2, hi = vh * 1.6;
    for (let i = 0; i < 18; i++) {
      vy = (lo + hi) / 2; land = flightLand(from, hx * vh, vy, hz * vh, top, side);
      if ((land.z - tz) * dirz < 0) lo = vy; else hi = vy;
    }
    vy = (lo + hi) / 2; land = flightLand(from, hx * vh, vy, hz * vh, top, side);
    // heading correction for lateral drift (drag / side spin)
    const ex = tx - land.x; if (Math.abs(ex) < 0.005) break;
    const a = Math.atan2(hx, hz) + Math.atan2(ex, Math.hypot(land.x - from.x, land.z - from.z)) * 0.95;
    hx = Math.sin(a); hz = Math.cos(a);
  }
  out.v.x = hx * vh; out.v.y = vy; out.v.z = hz * vh; out.land = land; out.netY = land?.netY ?? null;
  return out;
}
export const clearsNet = (sol, margin = 0.02) => sol.netY == null || sol.netY >= TABLE.netH + BALL.r + margin;
