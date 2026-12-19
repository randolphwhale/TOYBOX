import { Vector3, Quaternion } from 'three';

// Map the real outlets to different cardinal controls. Looking along a pipe
// can collapse two exits into one screen direction. Solve that tiny matching
// problem as a whole rather than making one branch impossible to choose.
const keys = [
  {key:'up', x:0, y:1}, {key:'right', x:1, y:0},
  {key:'down', x:0, y:-1}, {key:'left', x:-1, y:0},
];
const inv = new Quaternion(), axis = new Vector3();
const available = s => !s.disabled && !s.conflict && (!s.next || s.next.n.active);

export function routes(n, entry) {
  return n.ends.filter(s => s !== entry && available(s));
}

export function preferred(n, entry, exits, signals) {
  const def = exits.find(s => s.name === n.t.prefer)
    || exits.find(s => s.axis.dot(entry.axis) < -.9)
    || exits.at(-1);
  return exits.length > 1 && n.t.switch && signals.get(n.t.switch) ? exits.find(s => s !== def) : def;
}

function assign(exits, camera, previous) {
  inv.copy(camera.quaternion).invert();
  const scores = exits.map(s => {
    axis.copy(s.axis).applyQuaternion(inv);
    // The Z sign is a tie-breaker for an outlet looking straight down the lens.
    const y = axis.y - axis.z * Math.max(0, .22 - Math.hypot(axis.x, axis.y));
    const old = previous?.find(a => a.socket === s)?.key;
    return keys.map(k => k.x * axis.x + k.y * y + (k.key === old ? .055 : 0));
  });
  const selected = [];
  let best = -Infinity, result;
  function visit(i, taken, score) {
    if (i === exits.length) {
      if (score > best) { best = score; result = selected.slice(); }
      return;
    }
    for (let j = 0; j < keys.length; j++) if (!(taken & (1 << j))) {
      selected[i] = j;
      visit(i + 1, taken | (1 << j), score + scores[i][j]);
    }
  }
  visit(0, 0, 0);
  return exits.map((socket, i) => ({socket, ...keys[result[i]]}));
}

function ahead(r) {
  if (r.n.ends.length > 2 && !r.passed) return {n:r.n, entry:r.start};
  // Predict time to the ring across changes of tempo and Jet midpoints. A
  // fixed look-ahead distance would open much too late before a fast stretch
  // and capture unrelated walking input on the way into a slow one.
  let n=r.n, speed=r.speed, end=r.end, remaining=.42;
  let distance=r.len-r.dist, before=r.passed ? 0 : Math.max(0,r.half-r.dist);
  if (!r.passed && n.shut) return null;
  // The cap bounds work on loops and degenerate imported sections.
  for (let j=0;j<32;j++) {
    if (!end?.next || !(n.rate>0)) return null;
    if (n.k==='boost' && before) {
      remaining -= before / (speed*n.rate);
      distance -= before;
      speed = n.t.speed || 16;
    }
    remaining -= distance / (speed*n.rate);
    if (remaining < -1e-8) return null;
    const next=end.next;
    n=next.n;
    if (!n.active || n.k==='mouth' || n.shut) return null;
    if (n.ends.length>2) return {n,entry:next.s};
    end=n.ends.find(o=>o!==next.s);
    distance=end.at.distanceTo(next.s.at);
    // A quadratic quarter bend is about 1.15 times its chord.
    if (Math.abs(end.axis.dot(next.s.axis))<.01) distance*=1.148;
    before=distance*.5;
  }
  return null;
}

// Call once per substep, before the rider crosses a junction's centre. A tap
// belongs to one gate and one incoming socket. It cannot leak to a later fork.
export function steer(w, r) {
  const next = ahead(r);
  if (!next) { r.guide = null; return; }
  const {n, entry} = next;
  let g = r.guide;
  if (!g || g.n !== n || g.entry !== entry) {
    g = r.guide = {n, entry, choice:null, facing:new Quaternion(), version:-1};
  }
  const cam = w.camera.camera;
  if (!cam?.quaternion) { g.def = preferred(n, entry, routes(n, entry), w.signals); return; }
  // Re-evaluate on a rematch or significant camera movement. Hysteresis
  // suppresses flicker when the camera lies exactly between two directions.
  if (g.version !== w.pipes.version || Math.abs(g.facing.dot(cam.quaternion)) < .9998) {
    const exits = routes(n, entry);
    if (!exits.includes(g.choice)) g.choice = null;
    g.exits = exits;
    g.buttons = assign(exits, cam, g.buttons);
    g.facing.copy(cam.quaternion);
    g.version = w.pipes.version;
  }
  g.def = preferred(n, entry, g.exits, w.signals);
  const input = w.input, held = input.move;
  const m = Math.hypot(held.x, held.z) > .32 ? held : input.moveTap;
  // Keep a held selection attached to its outlet while the group rotates.
  // Releasing then steering again follows the latest on-screen labels.
  const key = !m || Math.hypot(m.x, m.z) <= .32 ? null :
    Math.abs(m.x) > Math.abs(m.z) ? (m.x > 0 ? 'right' : 'left') : (m.z > 0 ? 'up' : 'down');
  if (key && (g.lastKey !== key || !g.choice)) {
    const pick = g.buttons.find(b => b.key === key);
    if (pick && pick.socket !== g.choice) {
      g.choice = pick.socket;
      w.ctx.audio?.play?.('switch', {volume:.26,pitch:1.22});
    }
  }
  g.lastKey = key;
  if (r.n === n && r.start === entry) r.choice = g.choice;
}
