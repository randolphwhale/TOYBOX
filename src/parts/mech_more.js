// Stream E: extra contraptions (grind rail, swing rope, flipper, spin log, drum, ice chute, boost ring, bubble,
// collapsing bridge, toggle blocks, bonk switch, ghost blocks). Re-exported from contraptions.js.
import * as THREE from 'three';
import { box, cyl, surface } from '../collision/shapes.js';
import { clamp, damp, DEG } from '../core/math.js';
import {
  Mech, V3, num, bool, str, vec3, chan, toWorld, dirWorld, getPlayer, sfx, burst, shake, glow, setMat, lamp, stripes,
  arrowMesh, chanColor, gearUpright,
} from './mech_util.js';
import { line, dashed, arc, arrowHead, ghost, unscaled, track, channelLinks } from './mech_gizmo.js';

const OFF = 0x4a4f5c;
const chProp = { type: 'channel', label: 'Channel', default: 'A' };
const UP = new THREE.Vector3(0, 1, 0);
function sigGet(ctx, ch) { try { return !!ctx?.signals?.get?.(ch); } catch (e) { return false; } }
// cylinder rod from A to B (kit.cyl geometry has its base at 0, so place it at A and aim +Y at B)
export function rod(kit, A, B, r, c, seg = 8) {
  const d = B.clone().sub(A); const len = Math.max(0.01, d.length());
  const m = kit.cyl(r, r, len, c, seg); m.position.copy(A); m.quaternion.setFromUnitVectors(UP, d.normalize()); return m;
}
// ballistic preview with the player's gravity (38 up / 62 down)
export function arcPoints(pos, vel, maxT = 4) {
  const p = pos.clone(), v = vel.clone(), pts = [p.clone()];
  for (let t = 0; t < maxT && p.y > pos.y - 12; t += 0.03) { v.y -= (v.y > 0 ? 38 : 62) * 0.03; p.addScaledVector(v, 0.03); pts.push(p.clone()); }
  return pts;
}
function arcGizmo(kit, pos, vel, color) {
  const g = kit.group(); const pts = arcPoints(pos, vel); g.add(line(pts, color));
  const a = pts[Math.min(8, pts.length - 2)], b = pts[Math.min(9, pts.length - 1)]; if (a && b) g.add(arrowHead(kit, a, b.clone().sub(a), color, 0.45));
  return unscaled(g);
}
// launch lock covering most of a ballistic flight so the arc matches its preview
const flightLock = (vy) => { const up = Math.max(0, vy); return clamp(((up / 38 + Math.sqrt((2 * (up * up / 76 + 1.5)) / 62)) * 1000) * 0.85, 250, 2500); };
function launchPlayer(p, v, lockMs) { try { if (p.launch) p.launch(v, { lockMs: lockMs ?? flightLock(v.y) }); else { p.dismount?.(true); p.vel?.copy?.(v); } } catch (e) { console.error(e); } }
const hands = (p) => (p.height ?? 1.6) + 0.1;

// =====================================================================================
// Grind rail: land on it from above and slide along it; jump to hop off with a boost
// =====================================================================================
const RAIL_Y = 1.0;
const railEnd = (part) => V3(...vec3(part, 'offset', [0, 0, 10]));
function railMesh(part, kit) {
  const g = kit.group(); const E = railEnd(part); const A = V3(0, RAIL_Y, 0), B = E.clone().setY(E.y + RAIL_Y);
  g.add(rod(kit, A, B, 0.09, 'metal', 10));
  const n = Math.max(2, Math.ceil(A.distanceTo(B) / 4) + 1);
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1); const P = A.clone().lerp(B, t);
    const post = kit.cyl(0.08, 0.1, RAIL_Y, i === 0 || i === n - 1 ? 'red' : 'metalDark', 8); post.position.set(P.x, P.y - RAIL_Y, P.z); g.add(post);
    const foot = kit.cyl(0.3, 0.34, 0.12, 'metalDark', 10); foot.position.set(P.x, P.y - RAIL_Y, P.z); g.add(foot);
    const cap = kit.sphere(0.13, 'yellow'); cap.position.set(P.x, P.y - 0.13, P.z); g.add(cap);
  }
  // hazard-stripe sleeve at each end
  for (const P of [A, B]) { const s = kit.cyl(0.12, 0.12, 0.35, 'yellow', 10); s.position.copy(P).addScaledVector(B.clone().sub(A).normalize(), P === A ? 0 : -0.35); s.quaternion.setFromUnitVectors(UP, B.clone().sub(A).normalize()); g.add(s); }
  return g;
}
class GrindRail extends Mech {
  constructor(part, ctx) {
    super(part, ctx); this.E = railEnd(part); this.aL = V3(0, RAIL_Y, 0); this.bL = this.E.clone().setY(this.E.y + RAIL_Y);
    this.jumpV=clamp(num(part,'jumpSpeed',13),4,24);this.exitV=clamp(num(part,'exitSpeed',6),0,24);this.minV = num(part, 'speed', 10); this.s = 0; this.sgn = 1; this.v = 0; this.cd = 0; this.sparkT = 0; this.sndT = 0;
    this.mountable = true; this.usesJump = true; this.seatOffset = [0, RAIL_Y, 0]; this.vel = new THREE.Vector3(); this._grab = false;
    this._q = new THREE.Vector3();
  }
  get riding() { const p = this.player; return !!p && p.mounted === this; }
  frame() { const A = toWorld(this, this.aL), B = toWorld(this, this.bL); const len = Math.max(0.1, A.distanceTo(B)); return { A, B, len, dir: B.clone().sub(A).divideScalar(len) }; }
  seatAt(s) { const q = this._q.copy(this.aL).lerp(this.bL, s); this.seatOffset[0] = q.x; this.seatOffset[1] = q.y + 0.05; this.seatOffset[2] = q.z; }
  drive() { /* slides by itself */ }
  onMount(p) {
    if (!this._grab) { // mounted with the action button near the start: ride toward the far end
      const { A, B } = this.frame(); const dA = p.pos.distanceTo(A), dB = p.pos.distanceTo(B);
      this.s = dA < dB ? 0.02 : 0.98; this.sgn = dA < dB ? 1 : -1; this.v = this.minV;
    }
    this._grab = false; this.seatAt(this.s); this.sfx('land', { pitch: 1.6 }); this.sfx('kick', { pitch: 1.8, volume: 0.4 });
  }
  onDismount() { this.cd = 0.5; this.vel.set(0, 0, 0); }
  step(dt) {
    const p = this.player; this.cd -= dt; const { A, len, dir } = this.frame();
    const prevFeet = this._feet; this._feet = p ? p.pos.y : null; this._prevFeet = prevFeet;
    if (!this.riding) {
      if (p && this.cd <= 0 && !p.mounted && !p.grounded && (p.vel?.y ?? 0) <= 1 && p.mount) {
        const t = clamp(p.pos.clone().sub(A).dot(dir) / len, 0, 1); const on = A.clone().addScaledVector(dir, t * len);
        const dh = Math.hypot(p.pos.x - on.x, p.pos.z - on.z), dy = p.pos.y - on.y;
        // feet near the rail, or feet that dropped through the rail height this step (fast falls)
        const prevDy = (this._prevFeet ?? p.pos.y) - on.y; const crossed = prevDy >= -0.1 && dy <= 0.7;
        if (t > 0.01 && t < 0.99 && dh < 0.8 && ((dy > -0.45 && dy < 0.7) || crossed && dy > -1.2)) {
          const along = (p.vel?.x ?? 0) * dir.x + (p.vel?.z ?? 0) * dir.z;
          const face = Math.sin(p.yaw ?? 0) * dir.x + Math.cos(p.yaw ?? 0) * dir.z;
          this.sgn = Math.abs(along) > 1 ? Math.sign(along) : face >= 0 ? 1 : -1;
          this.v = Math.max(this.minV, Math.abs(along) * 1.1); this.s = t; this._grab = true;
          try { p.mount(this); } catch (e) { console.error(e); }
          this.burst('sparkle', on, { count: 10, color: 0xffd23f, speed: 4 });
        }
      }
      return;
    }
    // downhill speeds you up, uphill slows (never below a crawl)
    const slope = -dir.y * this.sgn; this.v = clamp(this.v + slope * 28 * dt - 0.5 * dt, 4, 30);
    this.s += (this.sgn * this.v * dt) / len; this.seatAt(clamp(this.s, 0, 1));
    this.vel.copy(dir).multiplyScalar(this.v * this.sgn);
    const at = toWorld(this, this._q.copy(this.aL).lerp(this.bL, clamp(this.s, 0, 1)));
    if ((this.sparkT -= dt) <= 0) { this.sparkT = 0.03; this.burst('sparkle', at, { count: 1, color: Math.random() < 0.5 ? 0xffd23f : 0xff8a3d, speed: 4 }); }
    if ((this.sndT -= dt) <= 0) { this.sndT = 0.14; this.sfx('engine', { pitch: 2.2 + this.v * 0.03, volume: 0.15 }); }
    const jump = this.ctx.input?.jump?.pressed; const off = this.s >= 1 || this.s <= 0;
    if (jump || off) {
      const v = this.vel.clone().multiplyScalar(jump ? 1.0 : 0.95); v.y = Math.max(0, v.y) + (jump ? this.jumpV : this.exitV);
      launchPlayer(p, v, 160); this.cd = 0.45; this.sfx(jump ? 'jump2' : 'jump', { pitch: 1.2 });
    }
  }
}
const grindRail = {
  id: 'grind_rail', category: 'contraptions', label: 'Grind Rail', description: 'Land on the rail to slide along it; jump to hop off with a boost',
  size: [0.6, 1.2, 10], scaleMode: 'none',
  props: {jumpSpeed:{type:'number',label:'Jump lift',min:4,max:24,default:13,step:.5},exitSpeed:{type:'number',label:'End lift',min:0,max:24,default:6,step:.5},offset: { type: 'vec3', label: 'Rail end', default: [0, 0, 10] }, speed: { type: 'number', label: 'Min slide speed', default: 10, min: 4, max: 24, step: 1 } },
  buildMesh: railMesh,
  colliders: (part) => { const e = railEnd(part); return [cyl(0.3, 0.12), cyl(0.3, 0.12, [e.x, e.y, e.z])]; },
  create: (part, ctx) => new GrindRail(part, ctx),
  editorGizmo: (part, kit) => { const e = railEnd(part); const g = kit.group(); const A = V3(0, RAIL_Y + 0.15, 0), B = e.clone().setY(e.y + RAIL_Y + 0.15); g.add(dashed(A, B, 0xffe066)); g.add(arrowHead(kit, B, B.clone().sub(A), 0xffe066)); g.add(arrowHead(kit, A, A.clone().sub(B), 0xffe066)); return unscaled(g); },
};

// =====================================================================================
// Swing rope: jump into the rope to grab it, swing (hold forward to pump), jump to fly off
// =====================================================================================
const ropeLen = (part) => clamp(num(part, 'length', 5), 2, 10);
function ropeMesh(part, kit) {
  const L = ropeLen(part), H = L + 1.8; const g = kit.group();
  for (const sx of [-1, 1]) { const p = kit.roundedBox(0.4, H + 0.3, 0.4, 0.08, 'wood'); p.position.x = sx * 1.6; g.add(p); const f = kit.cyl(0.4, 0.45, 0.2, 'stoneDark', 10); f.position.x = sx * 1.6; g.add(f); }
  const bar = kit.roundedBox(3.8, 0.35, 0.45, 0.08, 'woodDark'); bar.position.y = H; g.add(bar);
  const piv = kit.group(); piv.position.y = H; g.add(piv);
  const ring = kit.mesh(new THREE.TorusGeometry(0.16, 0.05, 6, 14), 'metal'); ring.rotation.y = Math.PI / 2; piv.add(ring);
  const r = kit.cyl(0.06, 0.06, L, 0xc9a26b, 8); r.rotation.x = Math.PI; piv.add(r); // hangs down from the pivot
  for (let i = 1; i < L; i++) { const k = kit.sphere(0.08, 0xa7834f); k.position.y = -i - 0.08; piv.add(k); }
  const handle = kit.cyl(0.07, 0.07, 0.7, 'red', 8); handle.rotation.z = Math.PI / 2; handle.position.set(0.35, -L, 0); piv.add(handle);
  const knot = kit.sphere(0.14, 0xa7834f); knot.position.y = -L - 0.14; piv.add(knot);
  g.userData.refs = { piv, H, L };
  return g;
}
class SwingRope extends Mech {
  constructor(part, ctx) {
    super(part, ctx); this.L = ropeLen(part); this.H = this.L + 1.8; this.th = clamp(num(part, 'idle', 15), 0, 60) * DEG; this.om = 0; this.idleAmp = this.th; this.cd = 0;
    this.mountable = true; this.usesJump = true; this.seatOffset = [0, 0, 0]; this.vel = new THREE.Vector3(); this._grab = false; this.creakT = 0;
  }
  get riding() { const p = this.player; return !!p && p.mounted === this; }
  endL(th, r = this.L) { return V3(0, this.H - r * Math.cos(th), r * Math.sin(th)); }
  drive() {}
  onMount(p) {
    if (!this._grab) { this.om = 0; }
    this._grab = false; this.sfx('whoosh', { pitch: 0.8 }); this.sfx('land', { pitch: 1.3, volume: 0.4 });
  }
  onDismount() { this.cd = 0.5; }
  step(dt) {
    const p = this.player; this.cd -= dt; const g = 30;
    if (!this.riding) {
      // idle sway (keeps a little motion so it reads as grabbable), relaxes toward it
      const target = this.idleAmp * Math.sin(this.t * Math.sqrt(g / this.L));
      this.om += ((target - this.th) * 6 - this.om * 2.5) * dt; this.th += this.om * dt;
      if (p && this.cd <= 0 && !p.mounted && !p.grounded && p.mount) {
        const hand = p.pos.clone(); hand.y += hands(p) - 0.2;
        const top = toWorld(this, V3(0, this.H, 0)), bot = toWorld(this, this.endL(this.th));
        const d = bot.clone().sub(top); const len = d.length(); const t = clamp(hand.clone().sub(top).dot(d) / (len * len), 0.3, 1);
        if (hand.distanceTo(top.clone().addScaledVector(d, t)) < 0.95) {
          // convert the player's velocity along the swing tangent into angular velocity
          const tan = dirWorld(this.yaw, 0, Math.sin(this.th), Math.cos(this.th));
          const vt = (p.vel?.x ?? 0) * tan.x + (p.vel?.y ?? 0) * tan.y + (p.vel?.z ?? 0) * tan.z;
          this.om = clamp(vt / this.L, -3, 3); this._grab = true;
          try { p.mount(this); } catch (e) { console.error(e); }
        }
      }
    } else {
      const inp = this.ctx.input; const mz = inp?.move?.z ?? 0;
      let a = -(g / this.L) * Math.sin(this.th) - this.om * 0.08;
      // pump: push in the direction of travel while holding forward (or back)
      if (Math.abs(mz) > 0.3) a += Math.sign(this.om || 1) * 2.2 * Math.abs(mz) * (Math.abs(this.th) < 1.3 ? 1 : 0);
      this.om += a * dt; this.th = clamp(this.th + this.om * dt, -1.45, 1.45); if (Math.abs(this.th) >= 1.45) this.om *= -0.3;
      const e = this.endL(this.th); this.seatOffset[0] = 0; this.seatOffset[1] = e.y - hands(p) + 0.15; this.seatOffset[2] = e.z;
      dirWorld(this.yaw, 0, this.L * this.om * Math.sin(this.th), this.L * this.om * Math.cos(this.th), this.vel);
      if ((this.creakT -= dt) <= 0 && Math.abs(this.om) > 1.2 && Math.abs(this.th) < 0.15) { this.creakT = 0.4; this.sfx('whoosh', { pitch: 0.7 + Math.abs(this.om) * 0.1, volume: 0.3 }); }
      if (inp?.jump?.pressed) {
        const v = this.vel.clone().multiplyScalar(1.15); v.y = Math.max(v.y, 0) * 1.1 + 8;
        launchPlayer(p, v, 220); this.cd = 0.5; this.sfx('jump2');
      }
    }
    if (this.refs.piv) this.refs.piv.rotation.x = -this.th; // +th swings the rope end toward local +Z
  }
}
const swingRope = {
  id: 'swing_rope', category: 'contraptions', label: 'Swing Rope', description: 'Jump into the rope to grab it; hold forward to pump, jump to fling yourself off',
  size: [3.8, 7, 1], scaleMode: 'none', measures: { y: 'length' },
  props: { length: { type: 'number', label: 'Rope length', default: 5, min: 2, max: 10, step: 0.5 }, idle: { type: 'number', label: 'Idle sway (deg)', default: 15, min: 0, max: 60, step: 5 } },
  buildMesh: ropeMesh,
  colliders: (part) => { const H = ropeLen(part) + 1.8; return [box(0.4, H + 0.3, 0.4, [-1.6, 0, 0]), box(0.4, H + 0.3, 0.4, [1.6, 0, 0])]; },
  create: (part, ctx) => new SwingRope(part, ctx),
  editorGizmo: (part, kit) => { const L = ropeLen(part); const g = kit.group(); g.add(arc([0, L + 1.8, 0], L, -1.2, 1.2, 'yz', 0xffe066)); return unscaled(g); },
};

// =====================================================================================
// Pinball flipper: step on it and it flicks you into the air
// =====================================================================================
const flipVel = (part) => { const a = clamp(num(part, 'angle', 55), 15, 85) * DEG, P = num(part, 'power', 22); return V3(0, Math.sin(a) * P, Math.cos(a) * P); };
function flipperMesh(part, kit) {
  const g = kit.group(); const base = kit.roundedBox(2, 0.3, 4.4, 0.1, 'metalDark'); g.add(base);
  const piv = kit.group(); piv.position.set(0, 0.3, -2); g.add(piv);
  const paddle = kit.roundedBox(1.6, 0.35, 4, 0.15, 'red'); paddle.position.z = 2; piv.add(paddle);
  const st = stripes(kit, 1.5, 0.04, 0.4, 6); st.position.set(0, 0.35, 3.4); piv.add(st);
  const ar = arrowMesh(kit, 2.2, 'white', 0.08); ar.rotation.x = Math.PI / 2; ar.position.set(0, 0.37, 0.8); piv.add(ar);
  const hub = gearUpright(kit, 0.38, 0.2, 'yellow', 8); hub.rotation.y = Math.PI / 2; hub.position.set(0.85, 0.2, 0); piv.add(hub);
  const lamps = []; for (const sx of [-1, 1]) { const l = lamp(kit, 'yellow', 0.1); l.position.set(sx * 0.9, 0.3, 1.9); g.add(l); lamps.push(l); }
  g.userData.refs = { piv, lamps };
  return g;
}
class Flipper extends Mech {
  constructor(part, ctx) { super(part, ctx); this.state = 'idle'; this.timer = 0; this.cd = 0; this.delay = num(part, 'delay', 0.2); this.mode = str(part, 'mode', 'step', ['step', 'timed']); this.interval = Math.max(0.8, num(part, 'interval', 2.5)); this.ang = 0; }
  step(dt) {
    this.cd -= dt; const st = this.standing({ hx: 0.8, hz: 2.0, top: 0.65 });
    if (this.state === 'idle') {
      if (this.mode === 'step' ? st && this.cd <= 0 : (this.t % this.interval) < dt) { this.state = 'arm'; this.timer = 0; this.sfx('switch', { pitch: 1.6, volume: 0.4 }); }
    } else if (this.state === 'arm') {
      this.timer += dt; this.ang = -Math.sin(this.timer * 60) * 0.02;
      if (this.timer >= (this.mode === 'step' ? this.delay : 0.35)) {
        this.state = 'flip'; this.timer = 0; this.sfx('spring', { pitch: 1.5 }); this.sfx('kick', { pitch: 0.9 });
        if (this.standing({ hx: 0.9, hz: 2.1, top: 0.65 })) { const p = this.player; const v = flipVel(this.part); launchPlayer(p, dirWorld(this.yaw, v.x, v.y, v.z)); this.burst('star', p.pos.clone(), { count: 6 }); }
      }
    } else if (this.state === 'flip') {
      this.timer += dt; this.ang = this.timer < 0.1 ? -0.55 * (this.timer / 0.1) : -0.55 * Math.max(0, 1 - (this.timer - 0.1) / 0.35);
      if (this.timer > 0.45) { this.state = 'idle'; this.ang = 0; this.cd = 0.5; }
    }
    if (this.refs.piv) this.refs.piv.rotation.x = this.ang;
    (this.refs.lamps || []).forEach((l) => { l.visible = this.state !== 'idle' ? Math.floor(this.t * 16) % 2 === 0 : true; });
  }
}
const flipper = {
  id: 'pinball_flipper', category: 'contraptions', label: 'Flipper', description: 'Step on the paddle and it flicks you up and forward',
  size: [2, 0.7, 4.4], scaleMode: 'none',
  props: {
    power: { type: 'number', label: 'Power', default: 22, min: 10, max: 40, step: 1 },
    angle: { type: 'number', label: 'Launch angle (deg)', default: 55, min: 15, max: 85, step: 5 },
    delay: { type: 'number', label: 'Delay (s)', default: 0.2, min: 0, max: 2, step: 0.05 },
    mode: { type: 'select', label: 'Trigger', options: ['step', 'timed'], default: 'step' },
    interval: { type: 'number', label: 'Timed interval (s)', default: 2.5, min: 1, max: 10, step: 0.5 },
  },
  buildMesh: flipperMesh, colliders: () => [box(2, 0.65, 4.4)],
  create: (part, ctx) => new Flipper(part, ctx),
  editorGizmo: (part, kit) => arcGizmo(kit, V3(0, 0.7, 0.5), flipVel(part), 0xffb347),
};

// =====================================================================================
// Spin log: a big rolling drum; its surface carries you sideways, so keep running to stay on top
// =====================================================================================
const SLOG = { R: 1, len: 8 };
function spinLogMesh(part, kit) {
  const g = kit.group(); const { R, len } = SLOG;
  const roll = kit.group(); roll.position.y = R; g.add(roll);
  const body = kit.cyl(R, R, len, 'wood', 20); body.rotation.z = Math.PI / 2; body.position.x = len / 2; roll.add(body);
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; const s = kit.box(len - 0.2, 0.06, 0.3, i % 2 ? 'woodDark' : 'yellow'); s.geometry.translate(0, -0.03, 0); s.position.set(0, Math.cos(a) * R, Math.sin(a) * R); s.rotation.x = a; roll.add(s); }
  for (const sx of [-1, 1]) { const ring = kit.cyl(R * 0.75, R * 0.75, 0.05, 0xf0c98a, 18); ring.rotation.z = Math.PI / 2; ring.position.x = sx > 0 ? len / 2 + 0.05 : -len / 2; roll.add(ring);
    const post = kit.roundedBox(0.45, R + 0.4, 0.7, 0.08, 'metalDark'); post.position.x = sx * (len / 2 + 0.35); g.add(post);
    const hub = kit.cyl(0.25, 0.25, 0.3, 'yellow', 10); hub.rotation.z = Math.PI / 2; hub.position.set(sx > 0 ? len / 2 + 0.45 : -len / 2 - 0.15, R, 0); g.add(hub); }
  g.userData.refs = { roll };
  return g;
}
class SpinLog extends Mech {
  constructor(part, ctx) { super(part, ctx); this.speed = num(part, 'speed', 3); }
  step(dt) { if (this.refs.roll) this.refs.roll.rotation.x += (this.speed / SLOG.R) * dt; }
}
const spinLog = {
  id: 'spin_log', category: 'contraptions', label: 'Spin Log', description: 'A rolling log: its surface drags you sideways, run against it to stay on top',
  size: [8.9, 2, 2], scaleMode: 'none',
  props: { speed: { type: 'number', label: 'Surface speed', default: 3, min: -10, max: 10, step: 0.5 } },
  buildMesh: spinLogMesh,
  colliders: (part) => [
    surface(SLOG.len, SLOG.R * 2, SLOG.R * 2, (u, v) => 0.5 + 0.5 * Math.sqrt(Math.max(0, 1 - v * v)), [0, 0, 0], { conveyor: [0, num(part, 'speed', 3)] }, (u, v) => 0.5 - 0.5 * Math.sqrt(Math.max(0, 1 - v * v))),
    box(0.45, SLOG.R + 0.4, 0.7, [-(SLOG.len / 2 + 0.35), 0, 0]), box(0.45, SLOG.R + 0.4, 0.7, [SLOG.len / 2 + 0.35, 0, 0]),
  ],
  create: (part, ctx) => new SpinLog(part, ctx),
  editorGizmo: (part, kit) => { const sp = num(part, 'speed', 3); const g = kit.group(); const s = Math.sign(sp) || 1; g.add(arc([0, 1, 0], 1.35, -s * 1.2, s * 1.2, 'yz', 0xffe066)); g.add(arrowHead(kit, V3(0, 1 + 1.35 * Math.cos(1.2), 1.35 * Math.sin(1.2) * s), V3(0, -0.4, s), 0xffe066)); return unscaled(g); },
};

// =====================================================================================
// Drum platform: boing! Ground-pound it for a huge bounce
// =====================================================================================
function drumMesh(part, kit) {
  const g = kit.group(); const body = kit.group(); g.add(body);
  body.add(kit.cyl(1.3, 1.3, 0.9, 'red', 24));
  for (const y of [0, 0.78]) { const rim = kit.cyl(1.38, 1.38, 0.14, 'yellow', 24); rim.position.y = y; body.add(rim); }
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2, a2 = ((i + 0.5) / 12) * Math.PI * 2; body.add(rod(kit, V3(Math.sin(a) * 1.33, 0.14, Math.cos(a) * 1.33), V3(Math.sin(a2) * 1.33, 0.78, Math.cos(a2) * 1.33), 0.03, 'white', 5)); }
  const skin = kit.group(); skin.position.y = 0.9; g.add(skin);
  skin.add(kit.cyl(1.25, 1.25, 0.04, 0xfff3dc, 28)); const dot = kit.cyl(0.4, 0.4, 0.02, 'blue', 20); dot.position.y = 0.04; skin.add(dot);
  g.userData.refs = { body, skin };
  return g;
}
class Drum extends Mech {
  constructor(part, ctx) { super(part, ctx); this.cd = 0; this.dip = 0; this.dv = 0; this.power = num(part, 'power', 16); this.pound = num(part, 'poundPower', 27); }
  hit(p) {
    if (this.cd > 0 || !p) return; this.cd = 0.2;
    const big = /pound/i.test(p.state || '') || p.isPounding; const v = big ? this.pound : this.power;
    try { p.bounce?.(v); } catch (e) { console.error(e); }
    this.dip = big ? -0.55 : -0.35; this.dv = 0;
    this.sfx('pound', { pitch: big ? 0.45 : 0.6, volume: 0.8 }); this.sfx('spring', { pitch: big ? 0.6 : 0.8, volume: 0.5 });
    this.burst('ring', this.world(0, 1, 0), { count: 1, size: big ? 3 : 2 }); if (big) { shake(this.ctx, 0.2, 160); this.burst('star', this.world(0, 1.2, 0), { count: 8 }); }
  }
  onContact(p, c) { if (c?.kind === 'ground') this.hit(p); }
  onHit(h) { if (h?.kind === 'pound') this.hit(this.player); }
  step(dt) {
    this.cd -= dt; if (this.standing({ hx: 1.2, hz: 1.2, top: 0.9 })) this.hit(this.player);
    this.dv += (-220 * this.dip - 9 * this.dv) * dt; this.dip += this.dv * dt;
    const { skin, body } = this.refs; if (skin) { skin.position.y = 0.9 + this.dip * 0.35; skin.scale.set(1 - this.dip * 0.06, 1, 1 - this.dip * 0.06); }
    if (body) body.scale.set(1 - this.dip * 0.08, 1 + this.dip * 0.1, 1 - this.dip * 0.08);
  }
}
const drum = {
  id: 'drum_platform', category: 'contraptions', label: 'Bongo Drum', description: 'Bouncy drum; ground-pound it for a mega bounce',
  size: [2.8, 0.95, 2.8], scaleMode: 'none',
  props: { power: { type: 'number', label: 'Bounce', default: 16, min: 8, max: 30, step: 1 }, poundPower: { type: 'number', label: 'Pound bounce', default: 27, min: 12, max: 40, step: 1 } },
  buildMesh: drumMesh, colliders: () => [cyl(1.3, 0.92)],
  create: (part, ctx) => new Drum(part, ctx),
};

// =====================================================================================
// Ice chute: slippery half-pipe slide that pulls you downhill (front = low end)
// =====================================================================================
const CHUTE = { w: 3, d: 10, lip: 0.9, base: 0.3 };
const chuteDrop = (part) => clamp(num(part, 'drop', 3), 0, 8);
const chuteTopY = (drop, u, v) => CHUTE.base + ((1 - v) / 2) * drop + CHUTE.lip * u * u * u * u;
function chuteMesh(part, kit) {
  const drop = chuteDrop(part); const g = kit.group(); const { w, d } = CHUTE;
  const geo = new THREE.PlaneGeometry(w, d, 12, 20); geo.rotateX(-Math.PI / 2); const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) { const u = pos.getX(i) / (w / 2), v = pos.getZ(i) / (d / 2); pos.setY(i, chuteTopY(drop, u, v)); }
  geo.computeVertexNormals(); const top = kit.mesh(geo, 'ice', { side: THREE.DoubleSide }); top.receiveShadow = true; g.add(top);
  for (const sx of [-1, 1]) for (let i = 0; i <= 4; i++) {
    const v = -1 + (i / 4) * 2; const y = chuteTopY(drop, sx, v); const leg = kit.box(0.25, y, 0.25, 'snow'); leg.position.set(sx * (w / 2 - 0.1), 0, (v * d) / 2 * 0.95); g.add(leg);
    const rail = kit.box(0.3, 0.15, d / 4 + 0.05, 'snow'); if (i < 4) { const vm = v + 1 / 4; rail.position.set(sx * (w / 2 - 0.1), chuteTopY(drop, sx, vm) - 0.05, (vm * d) / 2); rail.rotation.x = Math.atan2(drop / 4, d / 4); g.add(rail); }
  }
  for (let i = 0; i < 4; i++) { const v = -0.75 + i * 0.5; const ch = kit.group(); ch.position.set(0, chuteTopY(drop, 0, v) + 0.02, (v * d) / 2); ch.rotation.x = Math.atan2(drop, d); for (const sx of [-1, 1]) { const b = kit.box(0.6, 0.02, 0.14, 'white'); b.position.x = sx * 0.24; b.rotation.y = sx * 0.6; ch.add(b); } g.add(ch); }
  return g;
}
const iceChute = {
  id: 'ice_chute', category: 'contraptions', label: 'Ice Chute', description: 'Slippery half-pipe slide that whooshes you downhill toward its low (front) end',
  size: [3, 4.2, 10], scaleMode: 'none',
  props: { drop: { type: 'number', label: 'Drop height', default: 3, min: 0, max: 8, step: 0.5 }, push: { type: 'number', label: 'Slide push', default: 8, min: 0, max: 16, step: 0.5 } },
  buildMesh: chuteMesh,
  colliders: (part) => { const drop = chuteDrop(part), h = CHUTE.base + drop + CHUTE.lip; return [surface(CHUTE.w, h, CHUTE.d, (u, v) => chuteTopY(drop, u, v) / h, [0, 0, 0], { ice: true, conveyor: [0, num(part, 'push', 8)] })]; },
};

// =====================================================================================
// Boost ring: fly or run through it to get flung along its direction
// =====================================================================================
const RING_Y = 1.6, RING_R = 1.3;
const ringDir = (part) => { const a = clamp(num(part, 'pitch', 10), -30, 80) * DEG; return V3(0, Math.sin(a), Math.cos(a)); };
function ringMesh(part, kit) {
  const g = kit.group(); const tilt = kit.group(); tilt.position.y = RING_Y; tilt.rotation.x = -clamp(num(part, 'pitch', 10), -30, 80) * DEG; g.add(tilt);
  const spin = kit.group(); tilt.add(spin);
  const ring = kit.mesh(new THREE.TorusGeometry(RING_R, 0.16, 10, 36), 'orange', { emissive: 0xff7a00 }); spin.add(ring);
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; const s = kit.sphere(0.12, i % 2 ? 'yellow' : 'white', { emissive: 0xffd000 }); s.position.set(Math.sin(a) * RING_R, Math.cos(a) * RING_R - 0.12, 0); spin.add(s); }
  const chev = kit.group(); tilt.add(chev);
  for (let i = 0; i < 2; i++) { const c = kit.group(); c.position.z = -0.2 + i * 0.45; for (const sx of [-1, 1]) { const b = kit.box(0.7, 0.14, 0.14, 'yellow', { emissive: 0xffaa00, transparent: true, opacity: 0.8 }); b.geometry.translate(0, -0.07, 0); b.position.x = sx * 0.25; b.rotation.y = sx * 0.7; c.add(b); } chev.add(c); }
  g.userData.refs = { spin, chev };
  return g;
}
class BoostRing extends Mech {
  constructor(part, ctx) { super(part, ctx); this.power = num(part, 'power', 22); this.cd = 0; this.flash = 0; this._c = V3(); }
  step(dt) {
    this.cd -= dt; this.flash = Math.max(0, this.flash - dt * 2);
    const p = this.player; const { spin, chev } = this.refs;
    if (spin) { spin.rotation.z += dt * (1.5 + this.flash * 12); const s = 1 + Math.sin(this.t * 5) * 0.03 + this.flash * 0.25; spin.scale.set(s, s, 1); }
    if (chev) chev.children.forEach((c, i) => { c.position.z = ((this.t * 1.5 + i * 0.5) % 1) - 0.4; });
    if (!p || this.cd > 0 || p.dead) return;
    // player's centre in the ring frame (ring centre at RING_Y, pitched by `pitch`)
    const l = this.playerLocal(); if (!l) return; const c = this._c.set(l.x, l.y + (p.height ?? 1.6) * 0.5 - RING_Y, l.z);
    const a = clamp(num(this.part, 'pitch', 10), -30, 80) * DEG; const along = c.z * Math.cos(a) + c.y * Math.sin(a); const up = c.y * Math.cos(a) - c.z * Math.sin(a);
    if (Math.abs(along) < 0.6 && Math.hypot(c.x, up) < RING_R + 0.1) {
      this.cd = 0.6; this.flash = 1; const d = ringDir(this.part); const v = dirWorld(this.yaw, d.x * this.power, d.y * this.power, d.z * this.power);
      if (v.y < 4) v.y = Math.max(v.y, 4);
      if (p.mounted && p.mounted.isVehicle) { const m = p.mounted; if (m.spd != null) { m.spd = Math.max(m.spd, this.power); m.boost = Math.max(m.boost || 0, 0.8); } }
      else launchPlayer(p, v, Math.min(500, flightLock(v.y)));
      this.sfx('whoosh', { pitch: 1.4 }); this.sfx('coin', { pitch: 0.8, volume: 0.5 }); this.burst('sparkle', this.world(0, RING_Y, 0), { count: 18, color: 0xffb000, speed: 5 });
    }
  }
}
const boostRing = {
  id: 'boost_ring', category: 'contraptions', label: 'Boost Ring', description: 'Pass through the ring to get flung along its arrows',
  size: [3, 3.2, 0.6], scaleMode: 'none',
  props: { power: { type: 'number', label: 'Boost speed', default: 22, min: 8, max: 45, step: 1 }, pitch: { type: 'number', label: 'Aim up (deg)', default: 10, min: -30, max: 80, step: 5 } },
  buildMesh: ringMesh,
  create: (part, ctx) => new BoostRing(part, ctx),
  editorGizmo: (part, kit) => { const d = ringDir(part).multiplyScalar(num(part, 'power', 22)); if (d.y < 4) d.y = 4; return arcGizmo(kit, V3(0, RING_Y - 0.8, 0), d, 0xffb000); },
};

// =====================================================================================
// Bubble: hop in and it floats you along its path, then pops (jump to pop early)
// =====================================================================================
const BUB_R = 1.1, BUB_Y = 0.2;
function bubbleMesh(part, kit) {
  const g = kit.group(); const b = kit.group(); g.add(b);
  const s = new THREE.Mesh(new THREE.SphereGeometry(BUB_R, 24, 16), kit.mat(0x9fe8ff, { transparent: true, opacity: 0.35, emissive: 0x2a8fbf })); s.position.y = BUB_Y + BUB_R; s.castShadow = false; b.add(s);
  const hl = kit.sphere(0.18, 'white', { emissive: 0xffffff }); hl.position.set(-0.45, BUB_Y + BUB_R + 0.35, 0.55); hl.castShadow = false; b.add(hl);
  const hl2 = kit.sphere(0.08, 'white', { emissive: 0xffffff }); hl2.position.set(-0.2, BUB_Y + BUB_R + 0.65, 0.6); hl2.castShadow = false; b.add(hl2);
  const rim = kit.mesh(new THREE.TorusGeometry(BUB_R * 0.98, 0.03, 6, 32), 0xd8f6ff, { transparent: true, opacity: 0.6 }); rim.position.y = BUB_Y + BUB_R; rim.castShadow = false; b.add(rim);
  g.userData.refs = { b };
  return g;
}
class Bubble extends Mech {
  constructor(part, ctx) {
    super(part, ctx); const o = vec3(part, 'offset', [0, 8, 0]); this.off = dirWorld(this.yaw0, o[0], o[1], o[2]); this.dist = Math.max(0.1, this.off.length());
    this.speed = Math.max(0.5, num(part, 'speed', 3)); this.respawn = num(part, 'respawn', 3); this.state = 'idle'; this.s = 0; this.timer = 0; this.cd = 0;
    this.mountable = true; this.usesJump = true; this.protectsPlayer = true; this.seatOffset = [0, BUB_Y + 0.35, 0]; this.vel = new THREE.Vector3(); this._p = new THREE.Vector3();
  }
  drive() {}
  onMount() { if (this.state === 'idle') { this.state = 'carry'; this.sfx('splash', { pitch: 1.8, volume: 0.5 }); this.sfx('whoosh', { pitch: 1.5, volume: 0.4 }); } }
  onDismount() { if (this.state === 'carry') this.pop(false); }
  pop(launch) {
    if (this.state === 'gone') return; const p = this.player; const at = this.world(0, BUB_Y + BUB_R, 0);
    this.state = 'gone'; this.timer = 0; this.vel.set(0, 0, 0);
    if (this.refs.b) this.refs.b.visible = false;
    this.burst('splash', at, { count: 14, color: 0x9fe8ff, speed: 4 }); this.burst('sparkle', at, { count: 10, color: 0xffffff }); this.sfx('break', { pitch: 2.2, volume: 0.5 });
    if (launch && p && p.mounted === this) launchPlayer(p, V3(0, 11, 0), 120);
  }
  step(dt) {
    const p = this.player; this.cd -= dt; const b = this.refs.b;
    if (this.state === 'idle') {
      if (b) { b.position.y = Math.sin(this.t * 2) * 0.12; const w = 1 + Math.sin(this.t * 3.1) * 0.04; b.scale.set(w, 2 - w, w); }
      const l = this.playerLocal();
      if (p && l && this.cd <= 0 && !p.mounted && p.mount && Math.hypot(l.x, l.z) < BUB_R + 0.3 && l.y > BUB_Y - 1.4 && l.y < BUB_Y + BUB_R * 2) { try { p.mount(this); } catch (e) { console.error(e); } }
    } else if (this.state === 'carry') {
      const prev = this.s; this.s = Math.min(1, this.s + (this.speed * dt) / this.dist);
      this._p.copy(this.home).addScaledVector(this.off, this.s);
      this.vel.copy(this.off).multiplyScalar((this.s - prev) / this.dist * (this.dist / dt));
      this.setPose(this._p, this.yaw);
      if (b) { const w = 1 + Math.sin(this.t * 7) * 0.05; b.scale.set(w, 2 - w, w); b.position.y = Math.sin(this.t * 2.5) * 0.08; }
      const jump = this.ctx.input?.jump?.pressed;
      if (p && p.mounted === this && jump) this.pop(true);
      else if (this.s >= 1) { if (p && p.mounted === this) { try { p.dismount?.(true); } catch (e) { /* */ } } this.pop(false); }
      else if (!p || p.mounted !== this) this.pop(false);
    } else if (this.state === 'gone') {
      this.timer += dt;
      if (this.timer > this.respawn) { this.state = 'grow'; this.timer = 0; this.s = 0; this.setPose(this.home, this.yaw); if (b) { b.visible = true; b.scale.setScalar(0.01); } }
    } else if (this.state === 'grow') {
      this.timer += dt; const k = Math.min(1, this.timer / 0.5); if (b) b.scale.setScalar(Math.max(0.01, k * (1 + Math.sin(k * Math.PI) * 0.2)));
      if (k >= 1) { this.state = 'idle'; this.cd = 0.3; }
    }
  }
}
const bubble = {
  id: 'bubble', category: 'contraptions', label: 'Float Bubble', description: 'Touch the bubble to float inside it along its path; jump to pop out',
  size: [2.4, 2.6, 2.4], scaleMode: 'none',
  props: { offset: { type: 'vec3', label: 'Float to', default: [0, 8, 0] }, speed: { type: 'number', label: 'Speed', default: 3, min: 0.5, max: 10, step: 0.5 }, respawn: { type: 'number', label: 'Respawn (s)', default: 3, min: 0.5, max: 15, step: 0.5 } },
  buildMesh: bubbleMesh,
  create: (part, ctx) => new Bubble(part, ctx),
  editorGizmo: (part, kit) => { const o = V3(...vec3(part, 'offset', [0, 8, 0])); const g = kit.group(); const c = V3(0, BUB_Y + BUB_R, 0); g.add(dashed(c, c.clone().add(o), 0x9fe8ff)); if (o.length() > 0.5) g.add(arrowHead(kit, c.clone().add(o), o.clone().normalize(), 0x9fe8ff)); const gh = ghost(kit, bubbleMesh(part, kit), 0x9fe8ff, 0.2); gh.position.copy(o); g.add(gh); return unscaled(g); },
};

// =====================================================================================
// Collapsing bridge: once you step on it, planks drop away one by one behind you
// =====================================================================================
const CB_N = 8;
function cbridgeMesh(part, kit) {
  const g = kit.group(); const planks = [];
  for (const z of [-CB_N / 2 - 0.3, CB_N / 2 + 0.3]) for (const sx of [-1, 1]) { const p = kit.cyl(0.12, 0.14, 1.4, 'woodDark', 8); p.position.set(sx * 1.25, -0.6, z); g.add(p); const c = kit.sphere(0.14, 'red'); c.position.set(sx * 1.25, 0.65, z); g.add(c); }
  for (const sx of [-1, 1]) { const r = kit.box(0.06, 0.06, CB_N + 0.6, 0xc9a26b); r.position.set(sx * 1.25, 0.7, 0); g.add(r); }
  for (let i = 0; i < CB_N; i++) {
    const w = kit.group(); w.position.set(0, 0, -CB_N / 2 + i + 0.5); const pl = kit.roundedBox(2.3, 0.25, 0.9, 0.05, i % 2 ? 'wood' : 0xd9a066); pl.position.y = -0.25; w.add(pl);
    const crack = kit.box(0.6, 0.02, 0.05, 'woodDark'); crack.position.set((i % 3 - 1) * 0.4, 0.005, 0.1); crack.rotation.y = 0.4 * (i % 2 ? 1 : -1); w.add(crack); g.add(w); planks.push(w);
  }
  g.userData.refs = { planks };
  return g;
}
class CollapseBridge extends Mech {
  constructor(part, ctx) { super(part, ctx); this.chain = Math.max(0.05, num(part, 'chain', 0.22)); this.respawnT = num(part, 'respawn', 4); this.state = 'idle'; this.timer = 0; this.fallAt = []; this.pv = []; }
  step(dt) {
    const pl = this.refs.planks || [];
    if (this.state === 'idle') {
      const l = this.playerLocal(); const p = this.player;
      if (p && l && this.standing({ hx: 1.2, hz: CB_N / 2, top: 0 })) {
        const k = clamp(Math.floor(l.z + CB_N / 2), 0, CB_N - 1); const fromStart = k < CB_N / 2;
        this.fallAt = pl.map((_, i) => 0.45 + (fromStart ? i : CB_N - 1 - i) * this.chain); this.pv = pl.map(() => 0);
        this.state = 'fall'; this.timer = 0; this.sfx('break', { pitch: 1.4, volume: 0.4 });
      }
    } else if (this.state === 'fall') {
      this.timer += dt; let all = true;
      pl.forEach((w, i) => {
        const tf = this.fallAt[i];
        if (this.timer < tf) { all = false; if (tf - this.timer < 0.35) { w.position.y = Math.sin(this.t * 60 + i) * 0.03; w.rotation.z = Math.sin(this.t * 45 + i) * 0.04; } return; }
        if (this.handle(i)?.enabled) { this.setColEnabled(i, false); this.sfx('break', { pitch: 1.2 + i * 0.05, volume: 0.3 }); this.burst('debris', this.world(0, -0.1, w.position.z), { count: 4, color: 0xc98d50 }); }
        this.pv[i] -= 30 * dt; w.position.y += this.pv[i] * dt; w.rotation.x += dt * (i % 2 ? 2 : -2); w.visible = w.position.y > -14;
      });
      if (all && this.timer > this.fallAt[this.fallAt.length - 1] + this.respawnT) { this.state = 'grow'; this.timer = 0; pl.forEach((w) => { w.position.y = 0; w.rotation.set(0, 0, 0); w.visible = true; w.scale.setScalar(0.01); }); }
    } else if (this.state === 'grow') {
      this.timer += dt; const k = Math.min(1, this.timer / 0.4); pl.forEach((w) => w.scale.setScalar(Math.max(0.01, k)));
      if (k >= 1) { this.state = 'idle'; pl.forEach((_, i) => this.setColEnabled(i, true)); this.burst('poof', this.world(0, 0, 0), { count: 6 }); }
    }
  }
}
const collapseBridge = {
  id: 'collapse_bridge', category: 'contraptions', label: 'Collapsing Bridge', description: 'Planks drop away one after another once you step on it; keep moving!',
  size: [2.8, 1.4, 8.6], scaleMode: 'none',
  props: { chain: { type: 'number', label: 'Seconds per plank', default: 0.22, min: 0.05, max: 1.5, step: 0.05 }, respawn: { type: 'number', label: 'Respawn (s)', default: 4, min: 1, max: 20, step: 0.5 } },
  buildMesh: cbridgeMesh,
  colliders: () => Array.from({ length: CB_N }, (_, i) => box(2.3, 0.25, 1, [0, -0.25, -CB_N / 2 + i + 0.5])),
  create: (part, ctx) => new CollapseBridge(part, ctx),
};

// =====================================================================================
// Toggle block (solid while its channel is ON, or OFF) + Bonk switch (hit from below / pound to toggle)
// =====================================================================================
function toggleMesh(part, kit) {
  const c = chanColor(chan(part)); const g = kit.group(); const solid = kit.group(); g.add(solid);
  solid.add(kit.roundedBox(2, 2, 2, 0.14, c));
  for (let i = 0; i < 4; i++) { const w = kit.group(); w.rotation.y = (i * Math.PI) / 2; w.position.y = 1; const f = str(part, 'solidWhen', 'on') === 'on' ? kit.cyl(0.42, 0.42, 0.05, 'white', 4) : kit.box(0.8, 0.16, 0.05, 'white'); if (f.geometry.type === 'CylinderGeometry') { f.rotation.x = Math.PI / 2; f.position.z = 1.0; } else f.position.set(0, -0.08, 1.0); w.add(f); solid.add(w); }
  const edges = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(2, 2, 2)), new THREE.LineDashedMaterial({ color: c, dashSize: 0.2, gapSize: 0.15 }));
  edges.computeLineDistances(); edges.position.y = 1; edges.visible = false; g.add(edges);
  track(part, solid.children[0], 'receiver');
  g.userData.refs = { solid, edges };
  return g;
}
class ToggleBlock extends Mech {
  constructor(part, ctx) { super(part, ctx); this.channel = chan(part); this.when = str(part, 'solidWhen', 'on') === 'on'; this.sig = sigGet(ctx, this.channel); this.on = null; this.pop = 0; }
  onSignal(ch, on) { if (ch === this.channel) this.sig = !!on; }
  step(dt) {
    const on = this.sig === this.when; const { solid, edges } = this.refs;
    if (on !== this.on) {
      const first = this.on === null; this.on = on; this.setColEnabled(0, on); if (solid) solid.visible = on; if (edges) edges.visible = !on; this.pop = first ? 0 : 1;
      if (on) { const l = this.playerLocal(); const sy = this.scale?.y || 1; if (l && Math.abs(l.x) < 1.3 && Math.abs(l.z) < 1.3 && l.y > -1.5 && l.y < 2) this.player.pos.y = this.pos.y + 2 * sy + 0.01; }
    }
    this.pop = Math.max(0, this.pop - dt * 4); if (solid) solid.scale.setScalar(1 + Math.sin(this.pop * Math.PI) * 0.08);
  }
}
const toggleBlock = {
  id: 'toggle_block', category: 'contraptions', label: 'Toggle Block', description: 'Solid only while its channel is ON (or OFF); flip it with a switch',
  size: [2, 2, 2], scaleMode: 'xyz', linkGroup: 'receiver',
  props: { channel: chProp, solidWhen: { type: 'select', label: 'Solid when', options: ['on', 'off'], default: 'on' } },
  buildMesh: toggleMesh, colliders: () => [box(2, 2, 2)],
  create: (part, ctx) => new ToggleBlock(part, ctx),
  editorGizmo: (part) => channelLinks(part, ['switch'], 1),
};
function bonkMesh(part, kit) {
  const c = chanColor(chan(part)); const g = kit.group(); const body = kit.group(); g.add(body);
  body.add(kit.roundedBox(1.5, 1.5, 1.5, 0.16, c));
  for (let i = 0; i < 4; i++) { const w = kit.group(); w.rotation.y = (i * Math.PI) / 2; w.position.y = 0.75; const ar = kit.cone(0.32, 0.4, 'white', 3); ar.rotation.x = Math.PI / 2; ar.position.set(0, 0.0, 0.76); ar.scale.set(1, 1, 0.25); w.add(ar); const ar2 = ar.clone(); ar2.rotation.set(-Math.PI / 2, 0, 0); ar2.position.set(0, 0, 0.76); ar2.scale.set(1, 1, 0.25); ar2.position.y = -0.05; w.add(ar2); body.add(w); }
  for (const y of [0, 1.41]) { const b = kit.box(1.56, 0.08, 1.56, 'white'); b.position.y = y; body.add(b); }
  track(part, body.children[0], 'switch');
  g.userData.refs = { body };
  return g;
}
class BonkSwitch extends Mech {
  constructor(part, ctx) { super(part, ctx); this.channel = chan(part); this.mode = str(part, 'mode', 'toggle', ['toggle', 'timed']); this.dur = Math.max(0.5, num(part, 'time', 6)); this.timer = 0; this.cd = 0; this.bump = 0; }
  onHit(h) { if (h?.kind === 'head' || h?.kind === 'pound' || h?.kind === 'shell' || h?.kind === 'explosion') this.flip(h.kind === 'pound' ? -1 : 1); }
  onContact(p, c) { if (c?.kind === 'head') this.flip(1); }
  flip(dir) {
    if (this.cd > 0) return; this.cd = 0.35; this.bump = dir; const S = this.ctx.signals;
    if (this.mode === 'toggle') { if (S?.toggle) S.toggle(this.channel); else S?.set?.(this.channel, !sigGet(this.ctx, this.channel)); }
    else { S?.set?.(this.channel, true); this.timer = this.dur; }
    this.sfx('switch'); this.sfx('kick', { pitch: 1.3, volume: 0.5 }); this.burst('star', this.world(0, dir > 0 ? 1.6 : -0.1, 0), { count: 6, color: chanColor(this.channel) });
  }
  step(dt) {
    this.cd -= dt;
    if (this.mode === 'timed' && this.timer > 0) { const prev = this.timer; this.timer -= dt; const rate = this.timer < 2 ? 8 : 2; if (Math.floor(prev * rate) !== Math.floor(this.timer * rate)) this.sfx('switch', { pitch: 1.9, volume: 0.2 }); if (this.timer <= 0) { this.ctx.signals?.set?.(this.channel, false); this.sfx('switch', { pitch: 0.6 }); } }
    this.bump = damp(this.bump, 0, 0.08, dt); const b = this.refs.body; if (b) { b.position.y = this.bump * 0.35; b.scale.set(1 + Math.abs(this.bump) * 0.1, 1 - Math.abs(this.bump) * 0.12, 1 + Math.abs(this.bump) * 0.1); }
  }
}
const bonkSwitch = {
  id: 'bonk_switch', category: 'contraptions', label: 'Bonk Switch', description: 'Hit it from below (or ground-pound it) to flip its channel',
  size: [1.5, 1.5, 1.5], scaleMode: 'none', linkGroup: 'switch',
  props: { channel: chProp, mode: { type: 'select', label: 'Mode', options: ['toggle', 'timed'], default: 'toggle' }, time: { type: 'number', label: 'Timed duration (s)', default: 6, min: 1, max: 30, step: 0.5 } },
  buildMesh: bonkMesh, colliders: () => [box(1.5, 1.5, 1.5)],
  create: (part, ctx) => new BonkSwitch(part, ctx),
  editorGizmo: (part) => channelLinks(part, ['receiver'], 0.75),
};

// =====================================================================================
// Ghost block: fades in and turns solid only while you are close
// =====================================================================================
function ghostBlockMesh(part, kit) {
  const g = kit.group(); const body = kit.group(); g.add(body);
  const m = kit.roundedBox(2, 2, 2, 0.2, 0xd9c8ff); body.add(m);
  const face = kit.group(); face.position.set(0, 1.05, 1.01); body.add(face);
  const e = kit.eyes(0.16, 0.36); face.add(e);
  const mouth = kit.cyl(0.14, 0.14, 0.04, 0x6b4fa8, 12); mouth.rotation.x = Math.PI / 2; mouth.position.set(0, -0.35, 0); face.add(mouth);
  g.userData.refs = { body };
  return g;
}
class GhostBlock extends Mech {
  dispose() { for (const m of this.mats || []) m.dispose?.(); }
  constructor(part, ctx) {
    super(part, ctx); this.r = num(part, 'radius', 4); this.a = 0; this.on = null; this.mats = [];
    this.object3D.traverse((o) => { if (o.isMesh && o.material) { const mm = o.material.clone(); mm.transparent = true; o.material = mm; this.mats.push(mm); o.castShadow = false; } });
  }
  step(dt) {
    const p = this.player; const cy = this.pos.y + (this.scale?.y || 1);
    const near = p ? Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z) < this.r && Math.abs(p.pos.y + 0.8 - cy) < this.r + 1 : false;
    this.a = damp(this.a, near ? 1 : 0, 0.12, dt);
    const solid = this.a > 0.55;
    if (solid !== this.on) {
      const first = this.on === null; this.on = solid; this.setColEnabled(0, solid);
      if (solid) { const l = this.playerLocal(); const sy = this.scale?.y || 1; if (l && Math.abs(l.x) < 1.3 && Math.abs(l.z) < 1.3 && l.y > -1.5 && l.y < 2) this.player.pos.y = this.pos.y + 2 * sy + 0.01; }
      if (!first && p && p.pos.distanceTo(this.pos) < 12) this.sfx('whoosh', { pitch: solid ? 1.8 : 1.2, volume: 0.2 });
    }
    if (this.a < 0.002 && this._lastA < 0.002) return; this._lastA = this.a;
    for (const m of this.mats) { m.opacity = 0.12 + this.a * 0.88; m.depthWrite = this.a > 0.9; }
    const b = this.refs.body; if (b) { b.position.y = (1 - this.a) * Math.sin(this.t * 2) * 0.1; const s = 0.9 + this.a * 0.1; b.scale.setScalar(s); b.position.x = (1 - this.a) * Math.sin(this.t * 1.3) * 0.05; }
  }
}
const ghostBlock = {
  id: 'ghost_block', category: 'contraptions', label: 'Shy Block', description: 'See-through block that fades in and becomes solid only when you come close',
  size: [2, 2, 2], scaleMode: 'xyz',
  props: { radius: { type: 'number', label: 'Appear radius', default: 4, min: 1.5, max: 12, step: 0.5 } },
  buildMesh: ghostBlockMesh, colliders: () => [box(2, 2, 2)],
  create: (part, ctx) => new GhostBlock(part, ctx),
  editorGizmo: (part, kit) => { const r = num(part, 'radius', 4); const g = kit.group(); g.add(arc([0, 0.05, 0], r, 0, Math.PI * 2, 'xz', 0xd9c8ff, 48)); return unscaled(g); },
};

export default [grindRail, swingRope, flipper, spinLog, drum, iceChute, boostRing, bubble, collapseBridge, toggleBlock, bonkSwitch, ghostBlock];
