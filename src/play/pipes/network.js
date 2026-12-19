import { Vector3, Vector4 } from 'three';
import { bindBands } from '../../parts/glassFinish.js';
import { isGlassPipe, pipeNode, updateFrame, PipeJoints } from '../../parts/glassRoute.js';
import { track, rescale, point, direction, normal } from './travel.js';
import { steer } from './choice.js';
import { makeHazard, cycleHazard, makeCourier, moveCourier, contactCourier } from './traffic.js';
import { makePipeGuide } from './guide.js';

const live = n => n.e.alive !== false && !n.e.inactive;
// The original 1.6 m hero rides .78 m below the centreline. A Grow pickup
// moves the feet down while keeping the passenger's centre at the same seat.
const seat = p => (p.height || 1.6) * .5 - .02;

export function pipeNetwork(w) {
  const items = w.entities.filter(e => isGlassPipe(e.part?.type));
  return items.length ? new Network(w, items) : null;
}

class Network {
  constructor(w, items) {
    this.w = w;
    this.nodes = []; this.docks = []; this.hazards = []; this.patrols = [];
    this.byEntity = new Map();
    this.joints = new PipeJoints(); this.moved = [];
    this.rider = {value:new Vector4(0,0,0,0)};
    this.version = 0; this.ride = null; this.lock = 0;
    this.up = new Vector3(); this.mid = new Vector3(); this.dir = new Vector3();
    this.at = new Vector3(); this.probe = new Vector3();
    for (const e of items) this.add(e);
    this.refresh();
    const cancel = () => this.cancel();
    this.listeners = [
      w.events.on('respawn', cancel), w.events.on('playerDied', cancel),
      w.events.on('playerTeleported', cancel),
      w.events.on('entityRemoved', e => this.remove(e)),
    ];
  }

  add(e) {
    if (this.byEntity.has(e)) return;
    const n = pipeNode(e);
    bindBands(e.object3D, this.rider);
    n.clock = this.w.ctx.time; n.rate = 1;
    this.nodes.push(n); this.byEntity.set(e, n);
    if (n.k === 'mouth') this.docks.push(n);
    if (n.k === 'gate' || n.k === 'snap') { makeHazard(n); this.hazards.push(n); }
    if (n.k === 'patrol') this.patrols.push(makeCourier(n));
    this.dirty = true;
  }
  remove(e) {
    const n = this.byEntity.get(e);
    if (!n || this.w._rulesTearing) return;
    n.active = false;
    this.byEntity.delete(e);
    for (const list of [this.nodes, this.docks, this.hazards]) {
      const i = list.indexOf(n); if (i !== -1) list.splice(i, 1);
    }
    const j = this.patrols.findIndex(m => m.base === n);
    if (j !== -1) this.patrols.splice(j, 1);
    if (this.ride?.n === n) this.interrupt(this.w.player);
    if (!this.nodes.length) { this.joints.rebuild([]); this.moved.length = 0; }
    this.dirty = true;
  }
  refresh(dt) {
    this.moved.length = 0;
    for (const n of this.nodes) {
      if (updateFrame(n)) this.moved.push(n);
      if (dt && n.active) {
        const e = n.e;
        const delta = e.pipeTick === this.w.ctx.tick ? e.pipeDelta : 0;
        n.rate = delta / dt;
        n.clock += delta;
      }
    }
    if (this.dirty || this.moved.length) {
      if (this.dirty) this.joints.rebuild(this.nodes);
      else this.joints.refresh(this.nodes, this.moved);
      this.version++;
      this.dirty = false;
    }
  }
  lost(p) {
    const w = this.w;
    return !p || p.dead || p.mounted || w.borrow?.host || w.ctx.battle?.active ||
      !p.isHeldBy('glass') || p._holds?.size > 1 || (!p.held && p.pos.distanceToSquared(this.ride.last) > .01);
  }

  // A vanishing section normally drops its rider in place. Some courses
  // run pipes inside solid walls, where this would leave no legal recovery.
  interrupt(p) {
    if (this.lost(p)) { this.cancel(); return; }
    normal(p, this.up);
    const gap = {at:p.pos.clone().addScaledVector(this.up,seat(p)), axis:new Vector3()};
    if (this.arrival(p, gap)) this.cancel();
    else {
      this.w.game.toast?.('Pipe closed • Returning to the dock');
      this.leave(p, this.ride.dock.lip, true);
    }
  }

  cancel() {
    if (!this.ride) return;
    this.ride = null;
    this.rider.value.w = 0;
    this.lock = .55;
    this.w.player?.release('glass');
    this.guide?.hide();
  }
  dispose() {
    this.cancel();
    this.listeners.forEach(off => off());
    this.guide?.dispose();
  }

  enter(p) {
    const w = this.w;
    if (p.dead || p.held || p._holds?.size || p.mounted || w.borrow?.host ||
        w.ctx.paused || w.ctx.cutscene || w.ctx.battle?.active) return;
    let dock = null, distance = 1;
    for (const n of this.docks) if (n.active && n.t.mode !== 'exit') {
      const d = n.lip.at.distanceToSquared(this.mid);
      if (n.released) {
        // A narrow landing or a side camera's lane correction can push a
        // stationary player straight back into the mouth. Require separation
        // in a direction the player controls before this dock can catch again.
        const v = w.ctx.kits?.view, lane = v?.kind === 'side' && v.lane;
        let separation = d;
        if (lane) {
          this.dir.set(lane.cx, 0, lane.cz);
          if (p.gravityFrame) this.dir.applyQuaternion(p.gravityFrame.q);
          separation -= this.at.subVectors(n.lip.at, this.mid).dot(this.dir) ** 2;
        }
        if (separation < 1.25 ** 2) continue;
        n.released = false;
      }
      if (!this.lock && d < distance) { distance = d; dock = n; }
    }
    if (!dock) return;
    this.ride = {dock, speed:dock.t.speed || 8, age:0, visits:new Map(), pocket:0, last:new Vector3()};
    this.route(dock, dock.lip);
    p.hold('glass', {hide:false});
    w.ctx.audio?.play?.('switch');
    w.ctx.particles?.burst?.('bubble', dock.lip.at, {count:4, size:.23, frame:p.gravityFrame?.q});
  }

  route(n, start) {
    const r = this.ride;
    const end = n.k === 'mouth' ? (start === n.lip ? n.ends[0] : n.lip) : n.ends.find(s => s !== start);
    track(r, n, start, end);
    // Touching an inlet counts as approaching. A maker can set a wake
    // radius smaller than the distance from the ring to a tube's centre.
    if (n.e.makerClock?.range2) n.e.makerClock.range2 = 0;
    const visits = 1 + (r.visits.get(start) || 0);
    r.visits.set(start, visits);
    if (visits > 1) r.loop = true;
    Object.assign(r, {passed:false, reverse:false, wait:0, choice:null, parked:false, gateWait:0, admitted:false});
  }

  hold(p) {
    const r = this.ride;
    point(r, this.at);
    if (r.pocket) this.at.addScaledVector(r.n.up, r.pocket * 1.8 * r.n.scale.y);
    this.rider.value.set(this.at.x, this.at.y, this.at.z, 1);
    this.at.addScaledVector(this.up, -seat(p));
    r.last.copy(this.at);
    p.hold('glass', {pos:this.at, hide:false});
    if (r.hub && !r.passed) this.dir.copy(r.start.axis).negate();
    else direction(r, this.dir);
    if (p.gravityFrame) this.dir.applyQuaternion(p.gravityFrame.inv);
    if (Math.hypot(this.dir.x, this.dir.z) > .08) p.yaw = Math.atan2(this.dir.x, this.dir.z);
    r.incline = this.dir.y;
    r.look = 0;
    const chosen = r.guide?.choice || r.guide?.def;
    if (chosen) {
      this.dir.copy(chosen.axis);
      if (p.gravityFrame) this.dir.applyQuaternion(p.gravityFrame.inv);
      r.look = .66 * (this.dir.x * Math.cos(p.yaw) - this.dir.z * Math.sin(p.yaw));
    }
  }

  arrival(p, end) {
    const {gravity, col} = this.w;
    const radius = p.radius || .4, height = p.height || 1.6;
    this.pivot = null;
    const at = this.at.copy(end.at).addScaledVector(end.axis, .52).addScaledVector(this.up, -seat(p));
    const opts = {ignore:p, skin:.015, stepClear:.035};
    if (gravity?.sample) {
      // A field edge can lie in the final half metre. Preview the actual
      // gravity pivot about the body centre. Committing the new feet with
      // the old up axis would sample a *different* centre at that seam.
      const frame = gravity.sample({pos:at, height, gravityFrame:p.gravityFrame});
      this.dir.set(0,1,0).applyQuaternion(frame.q);
      if (!frame.orbit && this.dir.dot(this.up) < Math.cos(.01)) {
        this.pivot = this.probe.copy(at);
        at.addScaledVector(this.up, height / 2).addScaledVector(this.dir, -height / 2);
      }
      if (gravity.standBlocker(frame, at, radius, height, opts)) return false;
      const next = gravity.sample({pos:at, height, gravityFrame:frame});
      if (next.q.angleTo(frame.q) <= .01) return true;
      // Orbit normals can change gradually on landing. The next orientation
      // must fit too, even when a planet is spinning under the pipe.
      return !!next.orbit && !gravity.standBlocker(next, at, radius, height, opts);
    }
    if (!p.gravityFrame) return !col.standBlocker(at, radius, height, opts);
    // Older worlds have no local clearance query. Check along their up axis.
    for (const h of [radius + .02, height / 2, height - radius]) {
      const m = this.probe.copy(at).addScaledVector(this.up, h);
      if (col.overlapSphere(m, radius - .015).some(c => c.enabled && !c.removed &&
          c.flags.solid && !c.flags.sensor && !c.flags.oneWay && c.owner !== p)) return false;
    }
    return true;
  }

  leave(p, end, reset = false) {
    const r = this.ride, w = this.w;
    if (!reset && !this.arrival(p, end)) {
      reset = true;
      w.game.toast?.('Blocked outlet • Returning to the dock');
    }
    this.cancel();
    if (reset) {
      end = r.dock.lip;
      if (!live(r.dock) || !this.arrival(p, end)) { p.respawn(); return; }
    }
    r.dock.released = true;
    if (r.n.lip) r.n.released = true;
    p.pos.copy(this.pivot || this.at);
    if (w.gravity?.sample) {
      w.gravity.select(p, false, {keepFeet:!this.pivot});
      if (p.dead || p.mounted || p._holds?.size) return;
      normal(p, this.up);
    }
    const yaw = p.yaw;
    p.vel.copy(end.axis).multiplyScalar(reset ? 3 : Math.min(11, r.speed));
    if (!reset && Math.abs(end.axis.dot(this.up)) < .1) p.vel.addScaledVector(this.up, r.n.t.launch ?? 2);
    p.launch(p.vel.clone(), {lockMs:190});
    this.dir.copy(end.axis);
    if (p.gravityFrame) this.dir.applyQuaternion(p.gravityFrame.inv);
    p.yaw = Math.hypot(this.dir.x, this.dir.z) > .08 ? Math.atan2(this.dir.x, this.dir.z) : yaw;
    w.ctx.particles?.burst?.('bubble', end.at, {count:4, size:.22, frame:p.gravityFrame?.q});
    w.ctx.audio?.play?.('whoosh', {pitch:reset ? .82 : 1.08,volume:.38});
    if (reset) w.camera.snapBehind?.();
    else if (end === r.n.lip) w.ctx.kits?.view?.arriveByPipe?.(p);
  }

  // Optional passing bell. Jump parks the rider clear of the courier's path.
  // The unlock is a release, so a dialled-in direction survives a long wait.
  waitAtHub(r, dt) {
    const w = this.w, n = r.n;
    if (n.t.pocket) {
      const was = r.pocket;
      r.traffic = was > 0 && this.patrols.some(m => m.base.active && !m.asleep &&
        m.n === n && m.at.distanceToSquared(n.center) < 1.44);
      const park = w.input.jump?.held || r.traffic;
      r.pocket = Math.max(0, Math.min(1, was + (park ? 1 : -1) * dt / .17));
      if (!was && r.pocket) w.ctx.audio?.play?.('switch', {pitch:1.2});
      if (r.pocket) { r.parked = true; return true; }
      r.parked = false;
    }
    r.wait += dt;
    const g = r.guide;
    if (!r.choice && r.wait < (n.t.wait ?? .55)) return true;
    // A disabled or ambiguous branch cannot win over a live alternate.
    // If every outlet closes, bounce back instead of entering a hidden piece.
    r.end = r.choice || g?.def || r.start;
    r.len = r.half + r.end.at.distanceTo(n.center);
    r.guide = null;
    return false;
  }

  pass(p, r) {
    const n = r.n, w = this.w;
    r.passed = true; r.gateWait = 0;
    if (n.t.output) w.signals.pulse(n.t.output);
    if (this.ride !== r) return;
    if (n.k === 'boost') {
      r.speed = n.t.speed || 16;
      w.ctx.audio?.play?.('whoosh', {pitch:1.22});
      w.ctx.particles?.burst?.('sparkle', n.center, {count:8, size:.72, color:0x8dfdff, frame:p.gravityFrame?.q});
    } else if (n.k === 'coin' && !n.taken) {
      n.taken = true;
      w.game.addCoins(n.t.value ?? 3);
      n.e.object3D.traverse(o => { if (o.name === 'fare') o.visible = false; });
      w.ctx.audio?.play?.('coin');
      w.ctx.particles?.burst?.('sparkle', n.center, {count:6, size:.75, frame:p.gravityFrame?.q});
    }
    if (n.shut || n.k === 'mouth' && r.start !== n.lip && n.t.mode === 'entrance') {
      if (n.k === 'snap') p.hurt(1, {reason:'Puffer', knockback:false});
      if (p.dead || this.ride !== r) { this.cancel(); return; }
      r.end = r.start;
      r.reverse = true;
    }
  }

  traffic(r, before) {
    if (!before || r.pocket) return;
    point(r, this.at);
    for (const m of this.patrols) {
      contactCourier(this.w,m,before,r.n,this.mid,this.at);
      if (this.ride !== r) return;
    }
  }

  advance(p, dt) {
    const r = this.ride, w = this.w;
    r.age += dt;
    r.returnable = r.loop || r.gateWait > 1 || r.parked || r.n.rate === 0;
    if (r.age > 45 && r.visits.get(r.start) > 3) {
      w.game.toast?.('Pipe loop • Returning to the dock');
      this.leave(p, r.dock.lip, true); return;
    }
    if (r.returnable && w.input.action?.pressed) {
      w.input.action.pressed = false;
      this.leave(p, r.dock.lip, true); return;
    }
    // Spend leftover time after a midpoint, boost or joint in the next leg.
    // Junction waits deliberately stop the clock for forward travel.
    const before = !r.pocket && this.patrols.length ? r.n : null;
    if (before) point(r, this.mid);
    let left = dt;
    for (let j = 0; j < 8 && left > 1e-9; j++) {
      const {n} = r;
      rescale(r);
      const speed = r.speed * n.rate;
      if (speed <= 0) break;
      steer(w, r);
      if (!r.passed && n.k === 'gate' && r.dist + left * speed >= r.half - .72) {
        if (n.shut && n.t.response === 'wait') {
          r.dist = Math.max(r.dist, r.half - .72);
          r.gateWait += left;
          break;
        }
        if (!n.shut) {
          if (r.gateWait) w.ctx.audio?.play?.('chime', {pitch:1.15,volume:.55});
          r.admitted = true;
          r.gateWait = 0;
        }
      }
      const stop = r.passed ? r.len : r.half;
      const time = Math.max(0, (stop - r.dist) / speed);
      if (time > left + 1e-9) { r.dist += left * speed; break; }
      r.dist = stop;
      left -= time;
      if (!r.passed) {
        if (r.hub && this.waitAtHub(r, dt * n.rate)) break;
        this.pass(p, r);
        if (this.ride !== r) return;
      } else {
        const next = r.end.next;
        if (!next || !live(next.n)) {
          this.traffic(r, before);
          if (this.ride === r) this.leave(p, r.end);
          return;
        }
        this.route(next.n, next.s);
      }
    }
    this.traffic(r, before);
    if (this.ride === r) this.hold(p);
  }

  step(dt) {
    const w = this.w, p = w.player;
    if (!p || !this.nodes.length) return;
    this.refresh(dt);
    this.lock = Math.max(0, this.lock - dt);
    normal(p, this.up);
    this.mid.copy(p.pos).addScaledVector(this.up, seat(p));
    // Never reclaim a player placed by a later transport, a mount or a rule.
    // The displacement check also covers integrations predating playerTeleported.
    const r = this.ride;
    if (r && this.lost(p)) this.cancel();
    else if (r && !r.n.active) this.interrupt(p);
    for (const n of this.hazards) cycleHazard(w, n);
    for (const m of this.patrols) moveCourier(w, m, dt * m.base.rate);
    if (!this.ride) this.enter(p);
    if (this.ride) {
      // A cinematic can animate the parent while the passenger waits.
      if (w.ctx.cutscene) { rescale(this.ride); this.hold(p); }
      else this.advance(p, dt);
    }
  }

  frame() {
    const r = this.ride, ctx = this.w.ctx;
    if (!r || !this.w.camera.camera || ctx.paused || ctx.cutscene || ctx.battle?.active || !(r.guide || r.returnable || r.gateWait)) {
      this.guide?.hide(); return;
    }
    this.guide ||= makePipeGuide();
    this.guide.update(r, this.w.camera.camera);
  }
}
