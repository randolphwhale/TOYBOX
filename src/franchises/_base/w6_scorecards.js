// W6-03 "Lanes, strokes and frames" (stream W6-03). Ten-frame bowling + stroke golf on a 9-hole mini-golf course.
// Rules / hub: systems/scorecards.js. Overlay: ui/hud/scorecard.js. Shown under 'meadow'.
//   bowl_lane        20 m lane: racks 10 pins + a ball, counts knocked pins per ball, sweeps / resets, scores ten frames
//                    (strikes, spares, 10th-frame bonus balls), in-world score board. Props: title, channel (pulse on strike).
//   golf_tee         tee mat: stepping on it starts that hole (spawns the ball, hands you the putter). Props: hole, course.
//   golf_hole_flag   cup + flag: sinking the ball records strokes vs par, then moves you to the next linked tee.
//                    Props: hole, par, next (0 = hole + 1; no such tee = course over).
//   sc_golf_ball     golf ball prop (cannot be carried; walking into it does not push it).
//   gear_sc_putter   putter: hold attack by your ball, power swings up and down, left/right aims, release to putt.
//   mg_green         mini-golf felt with rails. Props: length, width, open ('n,s,e,w' = sides without a rail), color.
//   mg_windmill      windmill tunnel: blades block the doorway in turn.   mg_loop  loop-the-loop: putt hard (>= 5 m/s).
//   mg_bumper        pinball bumper: kicks balls (and heroes) back out at speed.
// Showcase: export scorecardsShowcase (two-lane bowling alley + the 9-hole "Meadow Mini Links").
import { fillFit } from '../../gfx/signText.js';
import * as THREE from 'three';
import { defineWeapon, defineProp, getProp } from '../../systems/api.js';
import { PhysProp } from '../../systems/props.js';
import { Mech, num, str, toLocal, toWorld } from '../../parts/mech_util.js';
import { box, cyl } from '../../collision/shapes.js';
import { scorecards, BowlingGame, isGolfBall } from '../../systems/scorecards.js';

const _l = new THREE.Vector3(), _w = new THREE.Vector3(), _v = new THREE.Vector3();
const safe = (f) => { try { return f(); } catch (e) { return undefined; } };
const CUP_R = 0.2;
const HOLE_COLORS = [0xff4d6d, 0xff9a2e, 0xffd23f, 0x52d06a, 0x2ec4b6, 0x4d8dff, 0x9b6bff, 0xff7ab8, 0x6b2fd0];
const holeColor = (n) => HOLE_COLORS[((n | 0) - 1 + HOLE_COLORS.length * 9) % HOLE_COLORS.length];
const hexCss = (c) => '#' + (c >>> 0).toString(16).padStart(6, '0').slice(-6);
const sideSet = (s) => new Set(String(s ?? '').toLowerCase().split(/[^nsew]+/).join('').split(''));

// cached canvas materials (numbers on flags / signs); plain colour in headless runs
const TEX = new Map();
function labelMat(kit, text, bg, fg = '#ffffff', w = 128, h = 128, font = 84, single = false) {
  const k = text + '|' + bg + '|' + fg + '|' + w + 'x' + h + (single ? 's' : ''); let m = TEX.get(k); if (m) return m;
  if (typeof document === 'undefined') { m = kit.mat(bg); TEX.set(k, m); return m; }
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d');
  g.fillStyle = hexCss(bg); g.fillRect(0, 0, w, h);
  g.fillStyle = fg; g.font = `900 ${font}px system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
  fillFit(g, text, w / 2, h / 2 + 4, w - 12, { size: font, min: Math.round(font * 0.4), weight: 900, stroke: 'rgba(0,0,0,.25)', lineWidth: 8 }); // fx_signs: 2+ digit numbers used to overflow small flags
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  m = new THREE.MeshBasicMaterial({ map: t, toneMapped: false, side: single ? THREE.FrontSide : THREE.DoubleSide }); TEX.set(k, m); return m;
}
const G = new Map();
const geo = (k, make) => { let g = G.get(k); if (!g) { g = make(); g.userData.shared = true; G.set(k, g); } return g; };

// ================================================================== golf ball + putter
const ballRec = defineProp({
  id: 'sc_golf_ball', label: 'Mini-Golf Ball', shape: 'ball', radius: 0.11, mass: 0.3, bounce: 0.45, roll: true, carry: 'none', kickable: false,
  category: 'sports', tags: ['golf', 'minigolf', 'ball', 'putt'], golf: true,
  description: 'Mini-golf ball. Putt it with the Putter; a Golf Tee spawns one for each hole.',
  onImpact: (prop, info, ctx) => { if (info.speed > 2.5) safe(() => ctx.audio.play('domino', { pos: prop.pos, volume: Math.min(0.8, info.speed / 10), pitch: 1.4 })); },
  buildMesh: (kit) => {
    const spin = kit.group(); spin.name = 'spin'; spin.position.y = 0.11;
    const b = kit.sphere(0.11, kit.mat(0xffffff)); b.position.y = -0.11; spin.add(b);
    for (const [x, y, z] of [[0, 0, 0.1], [0.1, 0, 0], [-0.1, 0, 0], [0, 0, -0.1], [0, 0.1, 0], [0.06, 0.06, 0.06], [-0.06, -0.06, 0.06]]) { const d = kit.sphere(0.018, 0xdfe3ea); d.position.set(x, y - 0.018, z); spin.add(d); }
    const stripe = kit.mesh(geo('ballStripe', () => new THREE.TorusGeometry(0.108, 0.012, 6, 20)), 0xff4d6d); stripe.rotation.x = Math.PI / 2; spin.add(stripe);
    return kit.group(spin);
  },
});
class GolfBall extends PhysProp {
  // walking into the ball never nudges it (only putts / kicks count); stomping it bounces you off
  onPlayerContact(player, contact) { if (contact?.kind === 'stomp' && !this.carriedBy) player.bounce?.(7); }
}
ballRec.create = (part, ctx) => new GolfBall(part, ctx, getProp('sc_golf_ball'));

const putter = defineWeapon({
  id: 'sc_putter', label: 'Putter', kind: 'tool', tier: 0, fireRate: 3, color: 0x52d06a, tags: ['golf', 'putter', 'minigolf', 'club'],
  description: 'Mini-golf putter: walk up to your ball, HOLD attack (power swings up and down), steer with left / right, release to putt.',
  onUse: (p, ctx) => { scorecards(ctx).beginCharge(); },
  buildMesh: (kit) => {
    const g = kit.group();
    const s = kit.cyl(0.022, 0.022, 1.0, 0xc9d2de, 8); g.add(s);
    const gr = kit.cyl(0.036, 0.036, 0.3, 0x2f9a48, 8); gr.position.y = 0.72; g.add(gr);
    const h = kit.roundedBox(0.26, 0.09, 0.1, 0.03, 0xffd23f); h.position.set(0.09, -0.05, 0); g.add(h);
    const face = kit.box(0.2, 0.06, 0.01, 0x1c2033); face.position.set(0.09, -0.04, 0.05); g.add(face);
    return g;
  },
});

// ================================================================== bowling lane
const PIN_SPOTS = [[0, 0], [-0.3, 0.5], [0.3, 0.5], [-0.6, 1], [0, 1], [0.6, 1], [-0.9, 1.5], [-0.3, 1.5], [0.3, 1.5], [0.9, 1.5]];
const HEAD_Z = 4.4, FOUL_Z = -6.5, TOP = 0.2, BALL_HOME = [0.95, TOP, -8.6];
class BowlLane extends Mech {
  constructor(part, ctx) {
    super(part, ctx);
    this.title = str(part, 'title', 'Lane ' + (num(part, 'lane', 1) | 0)); this.ch = str(part, 'channel', '');
    this.game = new BowlingGame(); this.pins = new Array(10).fill(null); this.homes = []; this.ball = null; this.phase = 'ready'; this.pt = 0; this.settle = 0;
    this.upAtStart = null; this.started = false; this.hub = null; this.board = null; this.boardSig = ''; this.pulseT = 0;
  }
  spot(i) { const s = PIN_SPOTS[i]; return this.world(s[0], TOP + 0.01, HEAD_Z + s[1]); }
  spawnPin(i) { const w = this.spot(i); const e = safe(() => this.ctx.spawn('fun_bowling_pin', { pos: [w.x, w.y, w.z], props: {} })); this.homes[i] = w; this.pins[i] = e || null; if (e) e.home = w.clone(); }
  rack() { for (let i = 0; i < 10; i++) { const e = this.pins[i]; if (e && e.alive !== false) safe(() => this.ctx.despawn(e)); this.spawnPin(i); } }
  ballHome() {
    const w = this.world(...BALL_HOME);
    if (!this.ball || this.ball.alive === false) { this.ball = safe(() => this.ctx.spawn('fun_bowling_ball', { pos: [w.x, w.y, w.z], props: {} })) || null; if (this.ball) this.ball.home = w.clone(); return; }
    if (this.ball.carriedBy) return;
    this.ball.setPose(w); this.ball.body.vel.set(0, 0, 0); this.ball.wake?.(); this.ball.home = w.clone();
    safe(() => this.ctx.particles.burst('sparkle', w.clone().setY(w.y + 0.4), { count: 6 }));
  }
  isDown(i) {
    const e = this.pins[i]; if (!e || e.alive === false) return true; if (e.carriedBy) return true;
    const h = this.homes[i]; return Math.hypot(e.pos.x - h.x, e.pos.z - h.z) > 0.22 || Math.abs(e.pos.y - h.y) > 0.25;
  }
  standingMask() { const m = []; for (let i = 0; i < 10; i++) m.push(!this.isDown(i)); return m; }
  sweep() { // after a first ball: clear the fallen pins, straighten the rest
    for (let i = 0; i < 10; i++) {
      const e = this.pins[i];
      if (this.isDown(i)) { if (e && e.alive !== false && !e.carriedBy) safe(() => this.ctx.despawn(e)); this.pins[i] = null; }
      else { e.setPose(this.homes[i]); e.body.vel.set(0, 0, 0); if (e.spinNode) e.spinNode.rotation.set(0, 0, 0); e.wake?.(); }
    }
  }
  dispose() {
    for (const e of [...this.pins, this.ball]) if (e && e.alive !== false) safe(() => this.ctx.despawn(e));
    if (this.board) { this.board.tex.dispose(); this.board.mat.dispose(); this.board = null; }
    this.hub?.detach(this); this.hub = null;
  }
  step(dt, ctx) {
    if (!this.started) {
      this.started = true; this.hub = scorecards(ctx); this.hub.attach(this);
      this.rack(); this.ballHome(); this.initBoard(); return;
    }
    if (this.pulseT > 0 && (this.pulseT -= dt) <= 0 && this.ch) safe(() => ctx.signals.set(this.ch, false));
    // show our card when the player walks up to the approach (unless a golf hole is in progress)
    const pl = this.playerLocal();
    if (pl && Math.abs(pl.x) < 3 && pl.z > -12 && pl.z < 8 && Math.abs(pl.y) < 3 && this.hub.lane !== this && this.hub.hole == null) { this.hub.lane = this; this.hub.mode = 'bowling'; this.hub.refresh(true); }
    const b = this.ball;
    if (this.phase === 'ready') {
      let go = false;
      if (b && b.alive !== false && !b.carriedBy) { toLocal(this, b.pos, _l); const lv = this.localVel(b); if (_l.z > FOUL_Z + 0.2 && _l.z < HEAD_Z - 0.5 && Math.abs(_l.x) < 1.4 && lv > 1.2) go = true; }
      if (!go) for (let i = 0; i < 10; i++) if (this.pins[i] && this.isDown(i)) { go = true; break; }
      if (go) {
        if (this.game.done) { this.game = new BowlingGame(); this.hub.lane = this; this.hub.mode = 'bowling'; this.hub.refresh(true); }
        this.phase = 'rolling'; this.pt = 0; this.settle = 0; this.upAtStart = this.pins.map((e) => !!e);
      }
    } else if (this.phase === 'rolling') {
      this.pt += dt;
      let ballDone = true;
      if (b && b.alive !== false && !b.carriedBy) { toLocal(this, b.pos, _l); const sp = Math.hypot(b.body.vel.x, b.body.vel.z); ballDone = sp < 0.4 || _l.z > HEAD_Z + 2.4 || Math.abs(_l.x) > 1.6 || _l.y < -1; }
      this.pinAction();
      let pinsCalm = true;
      for (const e of this.pins) if (e && e.alive !== false && Math.hypot(e.body.vel.x, e.body.vel.z) > 0.25) { pinsCalm = false; break; }
      this.settle = ballDone && pinsCalm && this.pt > 1 ? this.settle + dt : 0;
      if (this.settle > 0.6 || this.pt > 7) this.count(ctx);
    } else if (this.phase === 'show') {
      this.pt += dt;
      if (this.pt > 1.5) { if (this.resetNext) this.rack(); else this.sweep(); this.ballHome(); this.phase = 'ready'; this.hub.refresh(true); safe(() => ctx.audio.play('switch', { pos: this.world(0, 1, HEAD_Z), pitch: 0.7 })); }
    }
    this.drawBoard();
  }
  // pin action: a pin flying at speed topples standing pins it brushes past (props only collide as small spheres)
  pinAction() {
    for (let i = 0; i < 10; i++) {
      const a = this.pins[i]; if (!a || a.alive === false) continue; const va = a.body.vel, sa = Math.hypot(va.x, va.z); if (sa < 2.4) continue;
      for (let j = 0; j < 10; j++) {
        const o = this.pins[j]; if (j === i || !o || o.alive === false || this.isDown(j)) continue;
        const dx = o.pos.x - a.pos.x, dz = o.pos.z - a.pos.z, d = Math.hypot(dx, dz); if (d > 0.4 || d < 1e-4) continue;
        const k = sa * 0.3; o.body.vel.x += (dx / d) * k + va.x * 0.25; o.body.vel.z += (dz / d) * k + va.z * 0.25; o.body.vel.y = Math.max(o.body.vel.y, 1.2); o.body.grounded = false; o.wake?.();
        safe(() => this.ctx.audio.play('domino', { pos: o.pos, pitch: 0.7 + Math.random() * 0.3, volume: 0.5 }));
      }
    }
  }
  localVel(b) { const c = Math.cos(this.yaw), s = Math.sin(this.yaw); return b.body.vel.x * s + b.body.vel.z * c; } // forward (+Z) speed
  count(ctx) {
    let n = 0; for (let i = 0; i < 10; i++) if (this.upAtStart[i] && this.isDown(i)) n++;
    const r = this.hub.bowlRoll(this, n);
    this.resetNext = r.reset; this.phase = 'show'; this.pt = 0;
    const w = this.world(0, 1.4, HEAD_Z + 0.8);
    if (r.result === 'strike') { safe(() => { ctx.particles.burst('confetti', w, { count: 60 }); ctx.particles.burst('star', w, { count: 12 }); ctx.audio.play('win', { pos: w, volume: 0.7 }); ctx.camera?.shake?.(0.15, 160); }); if (this.ch) { safe(() => ctx.signals.set(this.ch, true)); this.pulseT = 0.6; } }
    else if (r.result === 'spare') safe(() => { ctx.particles.burst('confetti', w, { count: 30 }); ctx.audio.play('oneup', { pos: w }); });
    else if (n > 0) safe(() => ctx.audio.play('crumble', { pos: w, volume: 0.3 + n * 0.04, pitch: 1.4 }));
    else safe(() => ctx.audio.play('hurt', { pos: w, volume: 0.3, pitch: 0.6 }));
  }
  initBoard() {
    if (typeof document === 'undefined' || !this.refs.sign) return;
    const c = document.createElement('canvas'); c.width = 256; c.height = 64; const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }); this.board = { c, g: c.getContext('2d'), tex, mat };
    this.refs.sign.material = mat;
  }
  drawBoard() {
    const B = this.board; if (!B) return;
    const c = this.game.card(); const sig = c.total + '|' + c.frame + '|' + c.done + '|' + this.phase;
    if (sig === this.boardSig) return; this.boardSig = sig;
    const g = B.g; g.fillStyle = '#241638'; g.fillRect(0, 0, 256, 64);
    g.font = '900 22px system-ui, sans-serif'; g.textBaseline = 'middle'; g.textAlign = 'left'; g.fillStyle = '#ff7ab8';
    g.fillText(c.done ? 'FINAL' : 'FRAME ' + (c.frame + 1), 12, 32);
    g.textAlign = 'right'; g.fillStyle = '#ffd23f'; g.font = '900 40px system-ui, sans-serif'; g.fillText(String(c.total), 244, 34);
    B.tex.needsUpdate = true;
  }
}
const bowlLane = {
  id: 'bowl_lane', category: 'sports', label: 'Scoring Bowling Lane', tier: 1, tags: ['bowling', 'lane', 'pins', 'scorecard', 'sport', 'party'],
  description: 'Full 20 m lane that keeps a ten-frame scorecard. Grab the ball by the return, throw (or kick) it from the approach (-Z end). Counts pins, sweeps and resets the rack, scores strikes, spares and 10th-frame bonus balls.',
  size: [4, 2.4, 20], scaleMode: 'none',
  props: { title: { type: 'text', label: 'Lane name', default: 'Lane 1' }, channel: { type: 'text', label: 'Channel pulse on strike', default: '' } },
  buildMesh: (part, kit) => {
    const g = kit.group();
    const wood = kit.texMat('planks', 0xf0c98e), woodD = kit.texMat('planks', 0xd9a66a);
    g.add(kit.at(kit.mesh(geo('bl_app', () => new THREE.BoxGeometry(4, TOP, 3.5).translate(0, TOP / 2, 0)), woodD), 0, 0, -8.25));
    g.add(kit.at(kit.mesh(geo('bl_lane', () => new THREE.BoxGeometry(1.9, TOP, 16.5).translate(0, TOP / 2, 0)), wood), 0, 0, 1.75));
    for (const sx of [-1, 1]) {
      g.add(kit.at(kit.mesh(geo('bl_gut', () => new THREE.CylinderGeometry(0.15, 0.15, 16.5, 10, 1, true, Math.PI / 2, Math.PI).rotateX(Math.PI / 2).translate(0, TOP, 0)), kit.mat(0x3a3a4a, { side: THREE.DoubleSide })), sx * 1.1, 0, 1.75));
      g.add(kit.at(kit.roundedBox(0.2, 0.7, 16.2, 0.06, 0x6b2fd0), sx * 1.35, 0, 1.6));
      const strip = kit.box(0.05, 0.05, 16.2, kit.glow(0xff7ab8)); strip.position.set(sx * 1.35, 0.7, 1.6); g.add(strip);
    }
    const foul = kit.box(1.9, 0.02, 0.06, 0xff4d6d); foul.position.set(0, TOP, FOUL_Z); g.add(foul);
    for (let i = 0; i < 7; i++) { const a = kit.cone(0.07, 0.22, 0x6b2fd0, 3); a.rotation.x = Math.PI / 2; a.position.set(-0.75 + i * 0.25, TOP + 0.01, -2.6 + Math.abs(i - 3) * 0.3); g.add(a); }
    for (let i = 0; i < 5; i++) { const d = kit.cyl(0.04, 0.04, 0.012, 0xff4d6d, 8); d.position.set(-0.6 + i * 0.3, TOP, -5.2); g.add(d); }
    for (const [x, z] of PIN_SPOTS) { const d = kit.cyl(0.09, 0.09, 0.012, 0xff4d6d, 12); d.position.set(x, TOP, HEAD_Z + z); g.add(d); }
    const pit = kit.box(1.9, 0.03, 2.4, 0x15101f); pit.position.set(0, TOP, 8.4); g.add(pit);
    const back = kit.roundedBox(4, 2.4, 0.44, 0.08, 0x241638); back.position.set(0, 0, 9.8); g.add(back);
    const curtain = kit.box(2.6, 0.9, 0.05, 0x15101f); curtain.position.set(0, TOP, 9.58); g.add(curtain);
    const signFrame = kit.roundedBox(2.4, 0.7, 0.12, 0.05, 0xffd23f); signFrame.position.set(0, 1.35, 9.55); g.add(signFrame);
    const sign = new THREE.Mesh(geo('bl_sign', () => new THREE.PlaneGeometry(2.2, 0.55)), kit.mat(0x241638)); sign.rotation.y = Math.PI; sign.position.set(0, 1.7, 9.48); g.add(sign);
    for (const sx of [-1, 1]) { const l = kit.sphere(0.09, kit.glow(0xff7ab8)); l.position.set(sx * 1.6, 2.2, 9.55); g.add(l); }
    // ball return hood by the approach
    const hood = kit.roundedBox(0.7, 0.55, 1.6, 0.18, 0x6b2fd0); hood.position.set(1.65, TOP, -8.6); g.add(hood);
    const dome = kit.blob(0.32, 0xffd23f, undefined, 1, 0.6, 1.4); dome.position.set(1.65, TOP + 0.5, -8.6); g.add(dome);
    g.userData.refs = { sign };
    return g;
  },
  colliders: () => [
    box(4, TOP, 3.5, [0, 0, -8.25]), box(1.9, TOP, 16.5, [0, 0, 1.75]), box(0.3, 0.06, 16.5, [-1.1, 0, 1.75]), box(0.3, 0.06, 16.5, [1.1, 0, 1.75]),
    box(0.2, 0.7, 16.2, [-1.35, 0, 1.6]), box(0.2, 0.7, 16.2, [1.35, 0, 1.6]), box(4, 2.4, 0.4, [0, 0, 9.8]), box(0.6, 0.6, 1.6, [1.65, TOP, -8.6]),
  ],
  create: (part, ctx) => new BowlLane(part, ctx),
};

// ================================================================== golf tee + flag
class GolfTee extends Mech {
  constructor(part, ctx) { super(part, ctx); this.hole = Math.max(1, num(part, 'hole', 1) | 0); this.course = str(part, 'course', ''); this.ballType = str(part, 'ball', 'sc_golf_ball'); this.hub = null; this.wasOn = false; }
  step(dt, ctx) {
    if (!this.hub) { this.hub = scorecards(ctx); this.hub.attach(this); this.hub.addTee(this); }
    const h = this.hub, l = this.playerLocal();
    const on = !!l && Math.hypot(l.x, l.z) < 0.9 && Math.abs(l.y) < 1.2;
    if (on && !this.wasOn && h.hole !== this.hole && !h.pending) { if (h.roundDone()) h.resetRound(); h.startHole(this.hole); }
    this.wasOn = on;
    const r = this.refs.ring; if (r) { const act = h.hole === this.hole; r.visible = !act; r.rotation.y += dt; r.scale.setScalar(1 + Math.sin(this.t * 3) * 0.06); }
  }
  dispose() { this.hub?.detach(this); this.hub = null; }
}
const golfTee = {
  id: 'golf_tee', category: 'sports', label: 'Mini-Golf Tee', tier: 0, tags: ['golf', 'minigolf', 'tee', 'scorecard', 'start'],
  description: 'Step on it to start this hole: spawns your ball and hands you the Putter. Strokes count until the ball drops in the matching Hole Flag.',
  size: [1.4, 0.1, 1.4], scaleMode: 'none',
  props: { hole: { type: 'number', label: 'Hole number', default: 1, min: 1, max: 18 }, course: { type: 'text', label: 'Course name', default: 'Mini Links' } },
  buildMesh: (part, kit) => {
    const g = kit.group(); const n = Math.max(1, num(part, 'hole', 1) | 0), c = holeColor(n);
    g.add(kit.roundedBox(1.4, 0.04, 1.4, 0.02, 0x2b8a3e));
    const peg = kit.cyl(0.03, 0.012, 0.1, 0xffffff, 8); peg.position.y = 0.04; g.add(peg);
    for (const sx of [-1, 1]) { const m = kit.sphere(0.08, c); m.position.set(sx * 0.55, 0.03, 0.5); g.add(m); }
    const post = kit.cyl(0.03, 0.03, 0.9, 0xffffff, 8); post.position.set(-0.85, 0, -0.55); g.add(post);
    const sign = new THREE.Mesh(geo('tee_sign', () => new THREE.PlaneGeometry(0.42, 0.42)), labelMat(kit, String(n), c, '#ffffff', 128, 128, 84, true)); sign.position.set(-0.85, 1.05, -0.55); sign.rotation.y = Math.PI; g.add(sign);
    const back = new THREE.Mesh(geo('tee_sign', () => new THREE.PlaneGeometry(0.42, 0.42)), labelMat(kit, String(n), c, '#ffffff', 128, 128, 84, true)); back.position.set(-0.85, 1.05, -0.551); g.add(back);
    const ring = kit.sparkleRing(0.62, c); ring.position.y = 0.06; g.add(ring);
    g.userData.refs = { ring };
    return g;
  },
  colliders: () => [box(1.4, 0.04, 1.4)],
  create: (part, ctx) => new GolfTee(part, ctx),
};

class HoleFlag extends Mech {
  constructor(part, ctx) { super(part, ctx); this.hole = Math.max(1, num(part, 'hole', 1) | 0); this.par = Math.max(1, Math.min(9, num(part, 'par', 3) | 0)); this.next = Math.max(0, num(part, 'next', 0) | 0); this.hub = null; this.sinking = null; this.lipT = 0; }
  step(dt, ctx) {
    if (!this.hub) { this.hub = scorecards(ctx); this.hub.attach(this); this.hub.addFlag(this); }
    const f = this.refs.flag; if (f) f.rotation.y = Math.sin(this.t * 2.2) * 0.25;
    const act = this.hub.hole === this.hole; const r = this.refs.glow; if (r) { r.visible = act; r.scale.setScalar(1 + Math.sin(this.t * 4) * 0.1); }
    if (this.lipT > 0) this.lipT -= dt;
    if (this.sinking) return this.sinkStep(dt, ctx);
    const b = this.hub.ball; if (!act || !b || b.alive === false || b.carriedBy) return;
    toLocal(this, b.pos, _l); const d = Math.hypot(_l.x, _l.z); if (d > 0.6 || Math.abs(_l.y) > 0.35) return;
    const v = b.body.vel, sp = Math.hypot(v.x, v.z);
    if (d < CUP_R) {
      if (sp < 5.5) { this.sinking = { b, t: 0, from: b.pos.clone() }; b.carriedBy = this; b.body.vel.set(0, 0, 0); safe(() => ctx.audio.play('coin', { pos: b.pos, pitch: 0.8 })); return; }
      if (this.lipT <= 0) { this.lipT = 0.6; const a = Math.atan2(v.x, v.z) + (Math.random() < 0.5 ? -1 : 1) * (0.5 + Math.random() * 0.5); b.body.vel.set(Math.sin(a) * sp * 0.7, 1.5, Math.cos(a) * sp * 0.7); b.body.grounded = false; safe(() => { ctx.audio.play('domino', { pos: b.pos, pitch: 0.7 }); ctx.game.toast('Lipped out! Too fast.'); }); }
    } else if (sp < 2.2 && d < 0.45) { // gentle slope into the cup
      toWorld(this, _w.set(0, _l.y, 0), _w); const k = (2.6 * dt) / Math.max(0.05, d);
      v.x += (_w.x - b.pos.x) * k; v.z += (_w.z - b.pos.z) * k; b.wake?.();
    }
  }
  sinkStep(dt, ctx) {
    const s = this.sinking; s.t += dt; const b = s.b;
    const k = Math.min(1, s.t / 0.35); const c = this.world(0, -0.18 * k, 0);
    if (b.alive !== false) { b.setPose(_v.lerpVectors(s.from, c, k)); b.visScale.setScalar(1 - 0.4 * k); }
    if (s.t >= 0.35 && !s.done) { s.done = true; this.hub.sink(this, b); }
    if (s.t > 0.6) { if (b.alive !== false) safe(() => ctx.despawn(b)); this.sinking = null; }
  }
  dispose() { this.hub?.detach(this); this.hub = null; }
}
const holeFlag = {
  id: 'golf_hole_flag', category: 'sports', label: 'Mini-Golf Hole Flag', tier: 0, tags: ['golf', 'minigolf', 'hole', 'cup', 'flag', 'scorecard', 'goal'],
  description: 'Cup + numbered flag. Put it on a green; roll the ball in gently (too fast lips out). Records strokes vs par, then sends you to the next tee.',
  size: [0.6, 2.4, 0.6], scaleMode: 'none',
  props: { hole: { type: 'number', label: 'Hole number', default: 1, min: 1, max: 18 }, par: { type: 'number', label: 'Par', default: 3, min: 1, max: 9 }, next: { type: 'number', label: 'Next tee (0 = hole + 1)', default: 0, min: 0, max: 18 } },
  buildMesh: (part, kit) => {
    const g = kit.group(); const n = Math.max(1, num(part, 'hole', 1) | 0), c = holeColor(n);
    const cup = kit.cyl(CUP_R, CUP_R, 0.012, 0x0b0d14, 20); g.add(cup);
    const rim = kit.mesh(geo('cup_rim', () => new THREE.TorusGeometry(CUP_R + 0.02, 0.022, 6, 24).rotateX(Math.PI / 2)), 0xffffff); rim.position.y = 0.01; g.add(rim);
    const glow = kit.sparkleRing(0.42, 0xffd23f); glow.position.y = 0.03; glow.visible = false; g.add(glow);
    const pole = kit.group(); for (let i = 0; i < 6; i++) { const s = kit.cyl(0.025, 0.025, 0.36, i % 2 ? 0xffffff : 0xff4d6d, 8); s.position.y = i * 0.36; pole.add(s); } g.add(pole);
    const flag = kit.group(); flag.position.y = 1.65;
    const fm = labelMat(kit, String(n), c, '#ffffff', 128, 96, 70, true);
    const cloth = new THREE.Mesh(geo('flag_cloth', () => new THREE.PlaneGeometry(0.6, 0.42).translate(0.3, 0.21, 0.004)), fm); flag.add(cloth);
    const cloth2 = new THREE.Mesh(geo('flag_cloth2', () => new THREE.PlaneGeometry(0.6, 0.42).translate(0.3, 0.21, 0.004).rotateY(Math.PI)), fm); cloth2.position.x = 0.6; flag.add(cloth2); g.add(flag);
    const knob = kit.sphere(0.05, 0xffd23f); knob.position.y = 2.15; g.add(knob);
    g.userData.refs = { flag, glow };
    return g;
  },
  colliders: () => [],
  create: (part, ctx) => new HoleFlag(part, ctx),
};

// ================================================================== mini-golf course pieces
const G_TOP = 0.25, RAIL_H = 0.5, RAIL_T = 0.16;
const greenDims = (part) => ({ L: Math.max(1, Math.min(30, num(part, 'length', 6))), W: Math.max(1, Math.min(12, num(part, 'width', 2.4))), open: sideSet(str(part, 'open', 'n,s')) });
const greenColor = (part) => { const s = str(part, 'color', ''); const v = /^#?[0-9a-f]{6}$/i.test(s) ? parseInt(s.replace('#', ''), 16) : 0x4fc25a; return v; };
const mgGreen = {
  id: 'mg_green', category: 'sports', label: 'Mini-Golf Green', tier: 0, tags: ['golf', 'minigolf', 'green', 'felt', 'floor', 'course'],
  description: 'Felt green with bumper rails. length (Z) and width (X) in metres; open lists the sides with no rail (n = +Z, s = -Z, e = +X, w = -X): "n,s" straight, "s,e" corner, "" closed hole.',
  size: [2.4, 0.5, 6], scaleMode: 'none',
  props: { length: { type: 'number', label: 'Length (Z)', default: 6, min: 1, max: 30 }, width: { type: 'number', label: 'Width (X)', default: 2.4, min: 1, max: 12 }, open: { type: 'text', label: 'Open sides (n,s,e,w)', default: 'n,s' }, color: { type: 'color', label: 'Felt colour', default: '#4fc25a' } },
  buildMesh: (part, kit) => {
    const g = kit.group(); const { L, W, open } = greenDims(part); const c = greenColor(part);
    const base = kit.box(W, G_TOP - 0.04, L, 0x7a5232); g.add(base);
    const felt = kit.box(W, 0.04, L, kit.mat(c)); felt.position.y = G_TOP - 0.04; g.add(felt);
    const lite = kit.mat(new THREE.Color(c).offsetHSL(0, 0, 0.06).getHex());
    for (let z = -L / 2 + 0.5, i = 0; z < L / 2; z += 1, i++) if (i % 2 === 0) { const s = kit.box(W, 0.004, Math.min(0.5, L / 2 - z + 0.5), lite); s.position.set(0, G_TOP, z); g.add(s); }
    const railM = kit.mat(0xfffdf5), capM = kit.mat(0xff4d6d);
    const rail = (w, d, x, z) => { const r = kit.roundedBox(w, RAIL_H, d, 0.05, railM); r.position.set(x, 0, z); g.add(r); const cp = kit.box(w + 0.01, 0.05, d + 0.01, capM); cp.position.set(x, RAIL_H - 0.04, z); g.add(cp); };
    if (!open.has('e')) rail(RAIL_T, L + 2 * RAIL_T, W / 2 + RAIL_T / 2, 0);
    if (!open.has('w')) rail(RAIL_T, L + 2 * RAIL_T, -W / 2 - RAIL_T / 2, 0);
    if (!open.has('n')) rail(W, RAIL_T, 0, L / 2 + RAIL_T / 2);
    if (!open.has('s')) rail(W, RAIL_T, 0, -L / 2 - RAIL_T / 2);
    return g;
  },
  colliders: (part) => {
    const { L, W, open } = greenDims(part); const out = [box(W, G_TOP, L)];
    if (!open.has('e')) out.push(box(RAIL_T, RAIL_H, L + 2 * RAIL_T, [W / 2 + RAIL_T / 2, 0, 0]));
    if (!open.has('w')) out.push(box(RAIL_T, RAIL_H, L + 2 * RAIL_T, [-W / 2 - RAIL_T / 2, 0, 0]));
    if (!open.has('n')) out.push(box(W, RAIL_H, RAIL_T, [0, 0, L / 2 + RAIL_T / 2]));
    if (!open.has('s')) out.push(box(W, RAIL_H, RAIL_T, [0, 0, -L / 2 - RAIL_T / 2]));
    return out;
  },
};

// ---- windmill: tunnel along Z with turning sails over the -Z doorway (facing the tee); a sail pointing down blocks the doorway
const WM_GAP = 0.9;
const wmW = (part) => Math.max(1.6, Math.min(6, num(part, 'width', 2.4)));
class Windmill extends Mech {
  constructor(part, ctx) { super(part, ctx); this.spd = num(part, 'speed', 1.3); this.blk = null; }
  step(dt) {
    const s = this.refs.sails; if (!s) return; s.rotation.z += dt * this.spd;
    const blocked = Math.abs(Math.sin(s.rotation.z * 2)) < 0.42; // 4 sails: one is near straight down
    if (blocked !== this.blk) { this.blk = blocked; this.setColEnabled(3, blocked); }
  }
}
const mgWindmill = {
  id: 'mg_windmill', category: 'sports', label: 'Mini-Golf Windmill', tier: 0, tags: ['golf', 'minigolf', 'windmill', 'obstacle', 'course'],
  description: 'Put it ON a green (same width). Putt through the tunnel (either way) between the turning sails.',
  size: [2.4, 3.2, 1.6], scaleMode: 'none',
  props: { width: { type: 'number', label: 'Width (match the green)', default: 2.4, min: 1.6, max: 6 }, speed: { type: 'number', label: 'Sail speed', default: 1.3, min: 0.2, max: 4 } },
  buildMesh: (part, kit) => {
    const g = kit.group(); const W = wmW(part), sw = W / 2 - WM_GAP / 2;
    const wall = kit.mat(0xfff1d6), trim = kit.mat(0x9b6bff);
    for (const sx of [-1, 1]) { const b = kit.roundedBox(sw, 0.75, 1.6, 0.05, wall); b.position.set(sx * (WM_GAP / 2 + sw / 2), 0, 0); g.add(b); }
    const body = kit.roundedBox(Math.min(W, 1.9), 1.3, 1.5, 0.08, wall); body.position.y = 0.75; g.add(body);
    const band = kit.box(Math.min(W, 1.9) + 0.04, 0.1, 1.54, trim); band.position.y = 0.72; g.add(band);
    const roof = kit.cone(1.35, 1.1, 0xff4d6d, 4); roof.rotation.y = Math.PI / 4; roof.position.y = 2.05; g.add(roof);
    const win = kit.box(0.35, 0.35, 0.04, kit.glow(0xffd23f)); win.position.set(0, 1.25, 0.77); g.add(win);
    const door = kit.box(WM_GAP, 0.72, 0.03, 0x241638); door.position.set(0, 0, -0.79); g.add(door);
    const hub = kit.cyl(0.14, 0.14, 0.22, 0xffd23f, 12); hub.rotation.x = Math.PI / 2; hub.position.set(0, 1.55, -0.85 - 0.22); g.add(hub);
    const sails = kit.group(); sails.position.set(0, 1.55, -0.98);
    for (let i = 0; i < 4; i++) {
      const arm = kit.group(); arm.rotation.z = (i * Math.PI) / 2;
      const spar = kit.box(0.06, 1.45, 0.05, 0x7a5232); spar.position.y = -1.45; arm.add(spar);
      const cloth = kit.box(0.42, 1.05, 0.03, i % 2 ? 0xffffff : 0x4d8dff); cloth.position.set(0.22, -1.38, 0); arm.add(cloth);
      sails.add(arm);
    }
    g.add(sails); g.userData.refs = { sails };
    return g;
  },
  colliders: (part) => { const W = wmW(part), sw = W / 2 - WM_GAP / 2; return [box(sw, 2.1, 1.6, [-(WM_GAP / 2 + sw / 2), 0, 0]), box(sw, 2.1, 1.6, [WM_GAP / 2 + sw / 2, 0, 0]), box(WM_GAP, 1.3, 1.6, [0, 0.75, 0]), box(WM_GAP, 0.5, 0.14, [0, 0, -0.98])]; },
  create: (part, ctx) => new Windmill(part, ctx),
};

// ---- loop-the-loop: a fast enough ball (>= 5 m/s) heading +Z is carried round the loop and comes out the far side
const LOOP_R = 1.05, LOOP_MIN = 5;
class Loop extends Mech {
  constructor(part, ctx) { super(part, ctx); this.ride = null; this.cool = new WeakMap(); }
  step(dt, ctx) {
    const r = this.refs.lights; if (r) r.rotation.x -= dt * (this.ride ? 9 : 1.2);
    if (this.ride) return this.rideStep(dt, ctx);
    const list = safe(() => ctx.world.entitiesInRadius(this.pos, 3, (e) => e.isProp && !e.carriedBy && e.alive !== false)) || [];
    for (const b of list) {
      if ((this.cool.get(b) ?? -1) > this.t) continue;
      toLocal(this, b.pos, _l); if (_l.z < -1.5 || _l.z > -0.7 || Math.abs(_l.x) > 0.9 || _l.y > 0.5 || _l.y < -0.3) continue;
      const c = Math.cos(this.yaw), s = Math.sin(this.yaw); const vz = b.body.vel.x * s + b.body.vel.z * c, vx = b.body.vel.x * c - b.body.vel.z * s;
      if (vz < 0.8) continue;
      const sp = Math.hypot(vx, vz);
      if (sp >= LOOP_MIN && isFinite(sp)) { this.ride = { b, t: 0, dur: Math.max(0.45, Math.min(1.2, (2 * Math.PI * LOOP_R) / (sp * 0.8))), x: _l.x, z0: _l.z, sp: sp * 0.85 }; b.carriedBy = this; b.body.vel.set(0, 0, 0); safe(() => ctx.audio.play('whoosh', { pos: b.pos, pitch: 1.3 })); return; }
      // too slow: it rolls back down
      this.cool.set(b, this.t + 0.6); b.body.vel.x -= s * vz * 1.5; b.body.vel.z -= c * vz * 1.5;
      if (isGolfBall(b)) safe(() => ctx.game.toast('Not enough speed for the loop - putt harder!'));
    }
  }
  rideStep(dt, ctx) {
    const R = this.ride, b = R.b; R.t += dt;
    if (b.alive === false) { this.ride = null; return; }
    const k = Math.min(1, R.t / R.dur), th = k * Math.PI * 2;
    _l.set(R.x * (1 - 2 * k) * 0.5 + R.x * 0.5, LOOP_R * (1 - Math.cos(th)), R.z0 + (1.2 - R.z0) * k + LOOP_R * Math.sin(th));
    b.setPose(toWorld(this, _l, _w));
    if (Math.random() < dt * 30) safe(() => ctx.particles.burst('sparkle', b.pos.clone(), { count: 1, color: 0xffd23f }));
    if (k >= 1) {
      const c = Math.cos(this.yaw), s = Math.sin(this.yaw);
      b.carriedBy = null; b.body.vel.set(s * R.sp, 0, c * R.sp); b.body.grounded = false; b.wake?.(); b._scPutt = Math.max(b._scPutt || 0, 0.3);
      this.cool.set(b, this.t + 1); this.ride = null; safe(() => ctx.audio.play('spring', { pos: b.pos, pitch: 1.4, volume: 0.5 }));
    }
  }
  dispose() { if (this.ride?.b) this.ride.b.carriedBy = null; this.ride = null; }
}
const mgLoop = {
  id: 'mg_loop', category: 'sports', label: 'Mini-Golf Loop', tier: 0, tags: ['golf', 'minigolf', 'loop', 'obstacle', 'course', 'stunt'],
  description: 'Put it ON a green. Putt toward +Z at 5 m/s or more and the ball rides round the loop and out the far side; too slow and it rolls back.',
  size: [2.4, 2.4, 3.2], scaleMode: 'none', props: {},
  buildMesh: (part, kit) => {
    const g = kit.group();
    const tube = geo('loop_tube', () => new THREE.TorusGeometry(LOOP_R + 0.12, 0.06, 8, 40).rotateY(Math.PI / 2));
    for (const sx of [-0.32, 0.32]) { const t = kit.mesh(tube, 0xff4d6d); t.position.set(sx, LOOP_R + 0.12, 0); g.add(t); }
    const band = kit.mesh(geo('loop_band', () => new THREE.TorusGeometry(LOOP_R + 0.13, 0.03, 4, 40, Math.PI * 2).rotateY(Math.PI / 2).scale(1, 1, 1)), 0xffd23f); band.position.set(0, LOOP_R + 0.12, 0); g.add(band);
    const lights = kit.group(); lights.position.y = LOOP_R + 0.12;
    for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; const l = kit.sphere(0.06, kit.glow(i % 2 ? 0xffffff : 0x52d0ff)); l.position.set(0.42, Math.cos(a) * (LOOP_R + 0.12) - 0.06, Math.sin(a) * (LOOP_R + 0.12)); lights.add(l); }
    g.add(lights);
    for (const sx of [-1, 1]) { const leg = kit.cyl(0.07, 0.09, 0.3, 0x7a5232, 8); leg.position.set(sx * 0.32, 0, 0); g.add(leg); }
    const arrow = kit.cone(0.14, 0.32, 0xffffff, 3); arrow.rotation.x = Math.PI / 2; arrow.position.set(0, 0.01, -1.5); g.add(arrow);
    g.userData.refs = { lights };
    return g;
  },
  colliders: () => [],
  create: (part, ctx) => new Loop(part, ctx),
};

// ---- pinball bumper
const BUMP_R = 0.32;
class Bumper extends Mech {
  constructor(part, ctx) { super(part, ctx); this.power = Math.max(3, Math.min(20, num(part, 'power', 7))); this.cool = new WeakMap(); this.flash = 0; this.pcd = 0; }
  kick(n) { this.flash = 1; safe(() => this.ctx.audio.play('pinball', { pos: this.pos })); safe(() => this.ctx.particles.burst('sparkle', this.world(n.x * 0.4, 0.3, n.z * 0.4), { count: 6, color: 0xffd23f })); }
  step(dt, ctx) {
    if (this.pcd > 0) this.pcd -= dt;
    if (this.flash > 0) { this.flash = Math.max(0, this.flash - dt * 4); const t = this.refs.top; if (t) t.scale.set(1 + this.flash * 0.35, 1 - this.flash * 0.2, 1 + this.flash * 0.35); const r = this.refs.ring; if (r) r.scale.setScalar(1 + this.flash * 0.5); }
    for (const b of safe(() => ctx.world.entitiesInRadius(this.pos, 1.4, (e) => e.isProp && !e.carriedBy && e.alive !== false)) || []) {
      if ((this.cool.get(b) ?? -1) > this.t) continue;
      const rb = b.rec?.radius ?? 0.3; const dx = b.pos.x - this.pos.x, dz = b.pos.z - this.pos.z, d = Math.hypot(dx, dz);
      if (d > BUMP_R + rb + 0.08 || b.pos.y > this.pos.y + 0.7 || b.pos.y + rb * 2 < this.pos.y) continue;
      const nx = d > 1e-4 ? dx / d : 1, nz = d > 1e-4 ? dz / d : 0; const v = b.body.vel; const vn = v.x * nx + v.z * nz;
      if (vn < 0) { v.x -= 2 * vn * nx; v.z -= 2 * vn * nz; }
      const sp = Math.max(Math.hypot(v.x, v.z) * 1.05, this.power / Math.sqrt(Math.max(0.3, b.mass ?? 1)));
      const h = Math.hypot(v.x, v.z) || 1; v.x = (v.x / h) * sp; v.z = (v.z / h) * sp; b.wake?.(); b._scPutt = Math.max(b._scPutt || 0, 0.25);
      this.cool.set(b, this.t + 0.18); this.kick({ x: nx, z: nz });
    }
  }
  onContact(player, c) {
    if (this.pcd > 0 || !c || c.kind !== 'side') return;
    const dx = player.pos.x - this.pos.x, dz = player.pos.z - this.pos.z, d = Math.hypot(dx, dz) || 1;
    this.pcd = 0.4; safe(() => player.addExternalVelocity(_v.set((dx / d) * 9, 0, (dz / d) * 9))); this.kick({ x: dx / d, z: dz / d });
  }
}
const mgBumper = {
  id: 'mg_bumper', category: 'sports', label: 'Pinball Bumper', tier: 0, tags: ['golf', 'minigolf', 'bumper', 'pinball', 'obstacle', 'course', 'bounce'],
  description: 'Pinball bumper post: balls (and heroes) that touch it get kicked back out at speed. Prop power.',
  size: [0.7, 0.55, 0.7], scaleMode: 'none', props: { power: { type: 'number', label: 'Kick speed', default: 7, min: 3, max: 20 } },
  buildMesh: (part, kit) => {
    const g = kit.group();
    const base = kit.cyl(BUMP_R, BUMP_R + 0.04, 0.3, 0xffffff, 18); g.add(base);
    const ring = kit.mesh(geo('bump_ring', () => new THREE.TorusGeometry(BUMP_R + 0.02, 0.05, 8, 24).rotateX(Math.PI / 2)), kit.glow(0xff4d6d)); ring.position.y = 0.18; g.add(ring);
    const top = kit.group(); top.position.y = 0.3; const cap = kit.blob(BUMP_R, 0xff4d6d, undefined, 1, 0.55, 1); top.add(cap); const st = kit.sphere(0.07, kit.glow(0xffd23f)); st.position.y = BUMP_R * 0.5; top.add(st); g.add(top);
    g.userData.refs = { ring, top };
    return g;
  },
  colliders: () => [cyl(BUMP_R, 0.5)],
  create: (part, ctx) => new Bumper(part, ctx),
};

// ================================================================== showcase
function buildShowcase() {
  const P = []; let n = 0;
  const add = (type, pos, o = {}) => { P.push({ id: 'sc' + ++n, type, pos: pos.map((v) => +(+v).toFixed(3)), rot: 0, yaw: o.yaw || 0, scale: o.scale || [1, 1, 1], props: o.props || {} }); };
  const Y = 1, T = Y + G_TOP;
  add('ground_slab', [0, 0, 0], { scale: [7.5, 1, 7.5] });
  add('start', [0, Y, -26]);
  add('gear_sc_putter', [2, Y, -24]);
  add('signpost', [-2.6, Y, -21.6], { scale: [1.3, 1.3, 1.3], props: { text: 'Bowling lanes + 9 holes of mini golf' } }); // R3-A

  // ---- bowling alley (west): two lanes facing +Z
  for (const [i, x] of [[1, -24], [2, -19.6]]) add('bowl_lane', [x, Y, -6], { props: { title: 'Lane ' + i } });
  add('block', [-21.8, Y, -6], { scale: [0.2, 0.35, 8], props: { color: '#6b2fd0', pattern: 'dots' } });
  add('fun_jukebox', [-28, Y, 8], { yaw: 180 }); add('fun_confetti_cannon', [-16, Y, -18], { yaw: -90 });
  // ---- Meadow Mini Links (east): nine holes, tee near the south end of each
  const C = 'Meadow Mini Links';
  const green = (x, z, L, W = 2.4, open = '', color) => add('mg_green', [x, Y, z], { props: { length: L, width: W, open, ...(color ? { color } : {}) } });
  const tee = (h, x, z) => add('golf_tee', [x, T, z], { props: { hole: h, course: C } });
  const flag = (h, par, x, z) => add('golf_hole_flag', [x, T, z], { props: { hole: h, par } });
  // 1 straight warm-up
  green(-10, -15, 10); tee(1, -10, -18); flag(1, 2, -10, -11.5);
  // 2 bumper alley
  green(-5.5, -15, 11); tee(2, -5.5, -18.5); flag(2, 3, -5.5, -11);
  for (const [dx, dz] of [[-0.6, -15.5], [0.6, -14], [-0.3, -12.6]]) add('mg_bumper', [-5.5 + dx, T, dz]);
  // 3 windmill
  green(-1, -15, 12, 2.4, '', '#3fb3a0'); tee(3, -1, -19); flag(3, 3, -1, -10.5); add('mg_windmill', [-1, T, -14.5]);
  // 4 dogleg right
  green(4, -16, 7, 2.4, 'n'); green(4, -11.3, 2.4, 2.4, 's,e'); green(8.2, -11.3, 2.4, 6, 'w');
  tee(4, 4, -17.6); flag(4, 3, 10.2, -11.3); add('mg_bumper', [3.4, T, -10.6]);
  // 5 loop-the-loop
  green(15, -14.5, 14, 2.4, '', '#5b8def'); tee(5, 15, -19.5); flag(5, 3, 15, -9); add('mg_loop', [15, T, -14.2]);
  // 6 zig-zag (north, then east, then north)
  green(-10, 2, 6, 2.4, 'n'); green(-10, 6.2, 2.4, 2.4, 's,e'); green(-6.6, 6.2, 2.4, 4.4, 'w,e'); green(-3.2, 6.2, 2.4, 2.4, 'w,n'); green(-3.2, 10.4, 6, 2.4, 's');
  tee(6, -10, 0.8); flag(6, 3, -3.2, 12); add('mg_bumper', [-10.6, T, 6.8]); add('mg_bumper', [-2.6, T, 5.6]);
  // 7 bumpers + windmill
  green(3, 6, 15, 2.4, '', '#3fb3a0'); tee(7, 3, 0.5); flag(7, 4, 3, 12);
  for (const [dx, dz] of [[-0.55, 3.2], [0.55, 4.4], [0, 5.8]]) add('mg_bumper', [3 + dx, T, dz]); add('mg_windmill', [3, T, 8.5], { props: { speed: 1.7 } });
  // 8 the narrows
  green(8, 6, 12, 1.4, '', '#7bd35a'); tee(8, 8, 2); flag(8, 3, 8, 10.6); add('mg_bumper', [7.35, T, 11.4]); add('mg_bumper', [8.65, T, 11.4]);
  // 9 grand finale: loop, windmill, bumpers
  green(14, 8, 20, 2.6, '', '#5b8def'); tee(9, 14, 0); flag(9, 4, 14, 16.5);
  add('mg_loop', [14, T, 4.2]); add('mg_windmill', [14, T, 9.5], { props: { width: 2.6, speed: 1.5 } }); add('mg_bumper', [13.4, T, 13.2]); add('mg_bumper', [14.6, T, 14.4]);
  // signage + decoration
  add('fun_bubble_machine', [21, Y, -22]); add('fun_giant_dice', [-14, Y, 18]);
  return {
    version: 1, name: 'Lanes, Strokes and Frames',
    settings: { sky: 'day', killY: -20, timeLimit: 0, gravity: 1, objectives: [{ type: 'golf', tag: 'course', count: 1, label: 'Finish all 9 holes of Meadow Mini Links' }, { type: 'bowling', tag: 'game', count: 1, label: 'Bowl a full ten-frame game' }], objectiveMode: 'all' },
    parts: P,
  };
}
let _show = null;
export const scorecardsShowcase = () => (_show ||= buildShowcase());

export default [ballRec, putter, bowlLane, golfTee, holeFlag, mgGreen, mgWindmill, mgLoop, mgBumper].filter(Boolean);
