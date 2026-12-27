// W7-04 Starport modes parts (runtime in systems/dogfight.js; HUD in ui/hud/dogfight.js; flight feel in systems/flight.js).
//   dogfight_raider        enemy wing fighter (AI: pursue, strafe, break off, fire). props team / skill / look
//   dogfight_wingman       friendly wingman: flies formation off your craft, hunts bandits
//   dogfight_squadron      spawner: a wing of raiders or wingmen (team, count, skill, look, trigger start|near|channel, waves)
//   dogfight_slalom_gate   numbered ring gate (index, course): fly them in order against the clock; best time saved
//   dogfight_docking_bay   hangar bay: fly in slowly with the nose pointing in and hold to dock (objective + channel)
//   dogfight_launch_pad    catapult deck: park a craft on it, throttle up and get flung out at full boost (refuels too)
//   dogfight_space_rock    tumbling asteroid (size) for slalom courses
// Export dogfightShowcase: a space level with a launch deck, wingmen, two raider squadrons, an asteroid slalom and a dock.
import * as THREE from 'three';
import {inheritBorrow} from '../../play/borrowForms.js';
import { Mech, num, str, toLocal, toWorld } from '../../parts/mech_util.js';
import { box, cyl, ellipsoid } from '../../collision/shapes.js';
import { teamColor } from '../../systems/teams.js';
import { ensureDogfight, Fighter, fighterMesh, forwardOf, LOOKS, SKILLS } from '../../systems/dogfight.js';

const sys = (ctx) => { try { return ensureDogfight(ctx); } catch (e) { console.error('[dogfight]', e); return null; } };
const TEAMS = ['red', 'gold', 'purple', 'orange', 'green', 'teal', 'pink'];
const SKILL_IDS = Object.keys(SKILLS);
const NAVY = 0x1c2546, STEEL = 0x8a94a8, STEEL_D = 0x4a5266, HULL = 0xdfe4ee, CYAN = 0x39e6ff, AMBER = 0xffb02e, GREEN = 0x52f08a, RED = 0xff4a3a;
const glow = (kit, c) => (kit.glow ? kit.glow(c) : c);
const _v = new THREE.Vector3(), _w = new THREE.Vector3();

// ------------------------------------------------------------------ fighters
const fighterProps = (friendly) => ({
  ...(friendly ? {} : { team: { type: 'select', label: 'Team', options: TEAMS, default: 'red' } }),
  skill: { type: 'select', label: 'Pilot skill', options: SKILL_IDS, default: friendly ? 'veteran' : 'rookie' },
  look: { type: 'select', label: 'Ship model', options: LOOKS, default: 'auto' },
  callsign: { type: 'text', label: 'Callsign (blank = random)', default: '' },
});
const raider = {
  id: 'dogfight_raider', category: 'enemies', label: 'Raider Fighter', tier: 2, tags: ['dogfight', 'fighter', 'space', 'enemy', 'flying', 'starport', 'ai'],
  description: 'Enemy wing fighter: patrols, pursues your craft, strafes with lasers and breaks off. Skill sets speed, turn, hull and aim',
  size: [3.2, 1.2, 3.2], scaleMode: 'none', props: fighterProps(false),
  buildMesh: (part, kit) => fighterMesh(kit, str(part, 'look', 'auto'), { color: teamColor(str(part, 'team', 'red')), friendly: false }),
  create: (part, ctx) => new Fighter(part, ctx, false),
};
const wingman = {
  id: 'dogfight_wingman', category: 'vehicles', label: 'Wingman', tier: 2, tags: ['dogfight', 'wingman', 'ally', 'fighter', 'space', 'flying', 'starport', 'ai'],
  description: 'Friendly wingman: flies in formation off your craft and hunts enemy fighters. Never shoots you',
  size: [3.2, 1.2, 3.2], scaleMode: 'none', props: fighterProps(true),
  buildMesh: (part, kit) => fighterMesh(kit, str(part, 'look', 'auto'), { color: 0x4d8dff, friendly: true }),
  create: (part, ctx) => new Fighter(part, ctx, true),
};

// ------------------------------------------------------------------ squadron spawner
class Squadron extends Mech {
  constructor(part, ctx) {
    super(part, ctx);
    this.sys = sys(ctx); this.sys?.addSquad(this);
    this.side = str(part, 'side', 'enemy', ['enemy', 'friendly']);
    this.count = Math.max(1, Math.min(8, Math.round(num(part, 'count', 3))));
    this.waves = Math.max(1, Math.min(9, Math.round(num(part, 'waves', 1))));
    this.trigger = str(part, 'trigger', 'near', ['start', 'near', 'channel']);
    this.radius = Math.max(10, num(part, 'radius', 110)); this.listen = str(part, 'listen', ''); this.doneCh = str(part, 'channel', '');
    this.state = 'wait'; this.timer = Math.max(0.2, num(part, 'delay', 1.5)); this.wave = 0; this.members = []; this._sig = false;
    this.object3D.visible = false; // the beacon is an editor marker
  }
  onSignal(ch, on) { if (on && this.listen && ch === this.listen) this._sig = true; }
  step(dt, ctx) {
    if (!this.sys || this.sys.disposed) { this.sys = sys(ctx); this.sys?.addSquad(this); }
    const p = this.player;
    if (this.state === 'wait') {
      const go = this.trigger === 'start' || (this.trigger === 'channel' ? this._sig : !!p && p.pos.distanceTo(this.pos) < this.radius);
      if (go && (this.timer -= dt) <= 0) this._spawn(ctx);
    } else if (this.state === 'active') {
      if ((this._chk = (this._chk || 0) - dt) > 0) return; this._chk = 0.4;
      this.members = this.members.filter((f) => f && f.alive !== false && !f.dead);
      if (!this.members.length) {
        if (this.wave < this.waves) { this.state = 'next'; this.timer = Math.max(1, num(this.part, 'delay', 4)); }
        else {
          this.state = 'done';
          if (this.side === 'enemy') { try { ctx.game?.toast?.(`${this.label} wiped out!`); ctx.audio?.play('cheer', {}); } catch (e) {} }
          if (this.doneCh) { try { ctx.signals?.set?.(this.doneCh, true); } catch (e) {} }
        }
      }
    } else if (this.state === 'next') { if ((this.timer -= dt) <= 0) this._spawn(ctx); }
  }
  get label() { const t = str(this.part, 'team', 'red'); return this.side === 'friendly' ? 'Blue wing' : t.charAt(0).toUpperCase() + t.slice(1) + ' wing'; }
  _spawn(ctx) {
    this.wave++; this.state = 'active'; this._chk = 1;
    const type = this.side === 'friendly' ? 'dogfight_wingman' : 'dogfight_raider';
    const skill = str(this.part, 'skill', 'veteran', SKILL_IDS), look = str(this.part, 'look', 'auto', LOOKS), team = str(this.part, 'team', 'red');
    for (let i = 0; i < this.count; i++) {
      const rank = Math.ceil(i / 2), side = i % 2 ? -1 : 1;
      const w = toWorld(this, _v.set(side * rank * 4.5, (i % 3) * 0.8, -rank * 5));
      const e = ctx.spawn?.(type, { pos: [w.x, w.y, w.z], yawRad: this.yaw, props: inheritBorrow(this.part,{ team, skill, look, slot: i + (this.side === 'friendly' ? this._slotBase() : 0) }) });
      if (e) { e.squad = this; this.members.push(e); try { ctx.particles?.burst('sparkle', e.pos.clone(), { count: 8 }); } catch (er) {} }
    }
    try {
      if (this.side === 'friendly') { ctx.game?.toast?.(this.wave > 1 ? 'Reinforcements on your wing!' : 'Wingmen on station: they fly with you when you take off'); ctx.audio?.play('powerup', { pitch: 1.3 }); }
      else { ctx.game?.toast?.(`Incoming! ${this.label}: ${this.count} ${SKILLS[skill]?.label || ''} raider${this.count > 1 ? 's' : ''}${this.waves > 1 ? ` (wave ${this.wave}/${this.waves})` : ''}`); ctx.audio?.play('whistle', { pitch: 0.8 }); }
    } catch (e) {}
  }
  _slotBase() { let n = 0; for (const q of this.sys?.squads || []) { if (q === this) break; if (q.side === 'friendly') n += q.count; } return n; }
  dispose() { this.sys?.removeSquad?.(this); }
}
function squadronMesh(part, kit) {
  const g = kit.group(), side = str(part, 'side', 'enemy'), c = side === 'friendly' ? 0x4d8dff : teamColor(str(part, 'team', 'red'));
  const base = kit.cyl(1.2, 1.4, 0.3, NAVY, 16); g.add(base);
  const ring = kit.torus(1.1, 0.07, glow(kit, c)); ring.rotation.x = Math.PI / 2; ring.position.y = 0.25; g.add(ring);
  const n = Math.max(1, Math.min(8, Math.round(num(part, 'count', 3))));
  for (let i = 0; i < Math.min(n, 5); i++) {
    const rank = Math.ceil(i / 2), sx = i % 2 ? -1 : 1;
    const s = kit.cone(0.28, 0.8, glow(kit, c), 3); s.rotation.x = Math.PI / 2; s.position.set(sx * rank * 0.7, 1.2 + i * 0.05, -rank * 0.6 + 0.3); g.add(s);
  }
  const post = kit.cyl(0.08, 0.08, 1.0, STEEL, 6); post.position.y = 0.3; g.add(post);
  return g;
}
const squadron = {
  id: 'dogfight_squadron', category: 'enemies', label: 'Squadron Spawner', tier: 2, tags: ['dogfight', 'spawner', 'squadron', 'wing', 'fighter', 'space', 'starport', 'wave'],
  description: 'Spawns a wing of fighters (enemy raiders or friendly wingmen) in V formation facing its arrow. Trigger at start, when you come near, or on a channel; several waves possible',
  size: [2.8, 1.6, 2.8], scaleMode: 'none',
  props: {
    side: { type: 'select', label: 'Side', options: ['enemy', 'friendly'], default: 'enemy' },
    team: { type: 'select', label: 'Team (enemy)', options: TEAMS, default: 'red' },
    count: { type: 'number', label: 'Fighters per wave', default: 3, min: 1, max: 8, step: 1 },
    skill: { type: 'select', label: 'Pilot skill', options: SKILL_IDS, default: 'rookie' },
    look: { type: 'select', label: 'Ship model', options: LOOKS, default: 'auto' },
    trigger: { type: 'select', label: 'Launch when', options: ['near', 'start', 'channel'], default: 'near' },
    radius: { type: 'number', label: 'Near distance (m)', default: 110, min: 10, max: 400, step: 10 },
    listen: { type: 'text', label: 'Launch channel (trigger = channel)', default: '' },
    waves: { type: 'number', label: 'Waves', default: 1, min: 1, max: 9, step: 1 },
    delay: { type: 'number', label: 'Delay before a wave (s)', default: 3, min: 0, max: 30, step: 0.5 },
    channel: { type: 'text', label: 'When all waves are down, switch on', default: '' },
  },
  buildMesh: squadronMesh,
  create: (part, ctx) => new Squadron(part, ctx),
};

// ------------------------------------------------------------------ slalom gate
const NUM_TEX = new Map();
function numTex(n) {
  if (NUM_TEX.has(n)) return NUM_TEX.get(n);
  let t = null; const doc = globalThis.document;
  if (doc?.createElement) {
    try {
      const c = doc.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
      if (g) {
        g.fillStyle = '#0d1430'; g.beginPath(); g.arc(64, 64, 60, 0, Math.PI * 2); g.fill();
        g.lineWidth = 8; g.strokeStyle = '#ffd23f'; g.stroke();
        g.fillStyle = '#ffffff'; g.font = 'bold 70px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(n), 64, 70);
        t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
      }
    } catch (e) { t = null; }
  }
  NUM_TEX.set(n, t); return t;
}
let NUM_GEO = null; const NUM_MAT = new Map();
function numSign(n) {
  const tx = numTex(n); if (!tx) return null;
  if (!NUM_GEO) { NUM_GEO = new THREE.CircleGeometry(0.9, 24); NUM_GEO.userData.shared = true; }
  let m = NUM_MAT.get(n); if (!m) { m = new THREE.MeshBasicMaterial({ map: tx, side: THREE.DoubleSide, toneMapped: false }); NUM_MAT.set(n, m); }
  const mesh = new THREE.Mesh(NUM_GEO, m); mesh.castShadow = false; return mesh;
}
const GATE_C = { idle: 0x4a6ad0, next: 0xffd23f, passed: 0x52f08a, start: 0xff8a2e };
function gateMesh(part, kit) {
  const R = Math.max(2, Math.min(16, num(part, 'radius', 6))), idx = Math.max(1, Math.round(num(part, 'index', 1)));
  const g = kit.group();
  const rim = kit.torus(R, 0.32, NAVY); g.add(rim);
  const lit = kit.torus(R, 0.16, glow(kit, idx === 1 ? GATE_C.start : GATE_C.idle)); lit.name = 'gateLit'; lit.position.y = 0.16; lit.scale.set(1, 1, 2.4); g.add(lit);
  for (let i = 0; i < 8; i++) { // beacon studs round the rim
    const a = (i / 8) * Math.PI * 2, s = kit.sphere(0.24, glow(kit, 0xffffff)); s.name = 'gateStud'; s.position.set(Math.cos(a) * R, R + 0.32 + Math.sin(a) * R - 0.24, 0); s.castShadow = false; g.add(s);
  }
  const sign = numSign(idx); if (sign) { sign.position.set(0, 2 * R + 1.6, 0); sign.name = 'gateNum'; g.add(sign); }
  else { for (let i = 0; i < Math.min(idx, 9); i++) { const d = kit.sphere(0.18, 0xffd23f); d.position.set((i - (Math.min(idx, 9) - 1) / 2) * 0.5, 2 * R + 1, 0); g.add(d); } }
  const mast = kit.cyl(0.12, 0.12, 1.2, STEEL, 6); mast.position.y = 2 * R + 0.5; g.add(mast);
  return g;
}
class SlalomGate extends Mech {
  constructor(part, ctx) {
    super(part, ctx);
    this.index = Math.max(1, Math.round(num(part, 'index', 1))); this.course = str(part, 'course', 'A') || 'A';
    this.R = Math.max(2, Math.min(16, num(part, 'radius', 6))); this.tag = str(part, 'tag', 'slalom') || 'slalom'; this.channel = str(part, 'channel', '');
    this.lit = this.object3D.getObjectByName('gateLit'); this.num = this.object3D.getObjectByName('gateNum');
    this.studs = []; this.object3D.traverse((o) => { if (o.name === 'gateStud') this.studs.push(o); });
    this.mode = ''; this.popT = 0;
    this.sys = sys(ctx); this.sys?.addGate(this);
  }
  center(out) { return toWorld(this, out.set(0, this.R + 0.32, 0)); }
  // did the segment a -> b pass through the ring?
  crossed(a, b) {
    const la = toLocal(this, a, _v), lb = toLocal(this, b, _w);
    if ((la.z > 0) === (lb.z > 0) || Math.abs(la.z) > 12 || Math.abs(lb.z) > 12) return false;
    const t = la.z / (la.z - lb.z), x = la.x + (lb.x - la.x) * t, y = la.y + (lb.y - la.y) * t - (this.R + 0.32);
    return x * x + y * y < (this.R + 0.2) * (this.R + 0.2);
  }
  pulse() { this.popT = 0.45; }
  step(dt, ctx) {
    if (!this.sys || this.sys.disposed) { this.sys = sys(ctx); this.sys?.addGate(this); }
    const sl = this.sys?.slalom; if (!sl) return;
    const mine = sl.on && sl.course === this.course;
    const mode = mine ? (this.index < sl.next ? 'passed' : this.index === sl.next ? 'next' : 'idle') : (this.index === 1 ? 'start' : 'idle');
    if (mode !== this.mode) { this.mode = mode; if (this.lit) this.lit.material = glow(ctx.kit, GATE_C[mode]); }
    if (this.popT > 0) this.popT -= dt;
    const hot = mode === 'next' || mode === 'start';
    const k = 1 + (this.popT > 0 ? Math.sin((this.popT / 0.45) * Math.PI) * 0.12 : 0) + (hot ? Math.sin(this.t * 6) * 0.03 : 0);
    if (this.lit) this.lit.scale.set(k, k, 2.4);
    for (let i = 0; i < this.studs.length; i++) this.studs[i].visible = !hot || ((Math.floor(this.t * 8) + i) % 4) !== 0;
    if (this.num) this.num.rotation.y = Math.sin(this.t * 0.8) * 0.25;
  }
  dispose() { this.sys?.removeGate?.(this); }
}
const slalomGate = {
  id: 'dogfight_slalom_gate', category: 'vehicles', label: 'Slalom Ring Gate', tier: 1, tags: ['dogfight', 'slalom', 'race', 'ring', 'gate', 'flying', 'space', 'starport', 'time trial'],
  description: 'Asteroid slalom ring: fly through the gates of one course in number order. The clock starts at gate 1 and stops at the last; best times are saved. Finishing completes "collect slalom" objectives',
  size: [12.6, 13.5, 1], scaleMode: 'none', measures: { x: { prop: 'radius', per: 2 }, y: { prop: 'radius', per: 2 } },
  props: {
    index: { type: 'number', label: 'Gate number', default: 1, min: 1, max: 40, step: 1 },
    course: { type: 'text', label: 'Course name', default: 'A' },
    radius: { type: 'number', label: 'Ring radius (m)', default: 6, min: 2, max: 16, step: 0.5 },
    tag: { type: 'text', label: 'Objective tag (collect)', default: 'slalom' },
    channel: { type: 'text', label: 'Switch on when the course is finished (last gate)', default: '' },
  },
  buildMesh: gateMesh,
  create: (part, ctx) => new SlalomGate(part, ctx),
};

// ------------------------------------------------------------------ docking bay (opening faces +Z; fly in heading -Z)
const BW = 11, BH = 7, BD = 14, WT = 0.7;
function bayMesh(part, kit) {
  const g = kit.group();
  const floor = kit.roundedBox(BW - 0.06, 0.5, BD - 0.06, 0.1, NAVY); g.add(floor);
  for (const s of [-1, 1]) {
    const w = kit.roundedBox(WT, BH, BD, 0.12, HULL); w.position.x = s * (BW / 2 - WT / 2); g.add(w);
    const band = kit.box(WT + 0.06, 0.5, BD + 0.06, AMBER); band.position.set(s * (BW / 2 - WT / 2), BH * 0.55, 0); g.add(band);
    for (let i = 0; i < 6; i++) { const l = kit.box(0.5, 0.08, 0.5, glow(kit, AMBER)); l.name = 'dockLamp'; l.userData.i = i; l.position.set(s * (BW / 2 - 1.6), 0.5, BD / 2 - 1.4 - i * 2.1); l.castShadow = false; g.add(l); }
  }
  const roof = kit.roundedBox(BW - 0.06, 0.6, BD - 0.06, 0.12, HULL); roof.position.y = BH - 0.6; g.add(roof);
  const back = kit.roundedBox(BW - 0.1, BH - 0.04, WT, 0.12, STEEL_D); back.position.set(0, 0.02, -BD / 2 + WT / 2 + 0.01); g.add(back);
  const sign = kit.box(4.2, 1.1, 0.2, glow(kit, 0x1a2a5a)); sign.position.set(0, BH - 2.2, -BD / 2 + WT + 0.1); g.add(sign);
  const arrow = kit.cone(0.4, 0.8, glow(kit, CYAN), 3); arrow.rotation.x = -Math.PI / 2; arrow.position.set(0, BH - 1.65, -BD / 2 + WT + 0.25); g.add(arrow);
  // glowing mouth frame (doubles as the status light)
  const fr = kit.group(); fr.name = 'dockFrame';
  for (const s of [-1, 1]) { const p = kit.box(0.35, BH - 0.4, 0.35, glow(kit, CYAN)); p.position.set(s * (BW / 2 - WT - 0.1), 0.3, BD / 2 - 0.1); fr.add(p); }
  const top = kit.box(BW - 2 * WT, 0.35, 0.35, glow(kit, CYAN)); top.position.set(0, BH - 1.0, BD / 2 - 0.1); fr.add(top);
  g.add(fr);
  // centre line + landing cross
  const line = kit.box(0.35, 0.06, BD - 2, glow(kit, 0xffffff)); line.position.y = 0.5; line.castShadow = false; g.add(line);
  const cross = kit.box(3, 0.07, 0.35, glow(kit, 0xffffff)); cross.position.set(0, 0.5, -BD / 2 + 3); cross.castShadow = false; g.add(cross);
  return g;
}
class DockingBay extends Mech {
  constructor(part, ctx) {
    super(part, ctx);
    this.maxSpeed = Math.max(2, num(part, 'maxSpeed', 9)); this.align = Math.max(5, Math.min(80, num(part, 'align', 30)));
    this.tag = str(part, 'tag', 'docking') || 'docking'; this.channel = str(part, 'channel', ''); this.once = str(part, 'once', 'yes') !== 'no';
    this.label = str(part, 'name', 'Starport Haven') || 'Bay';
    this.docked = false; this.lamps = []; this.object3D.traverse((o) => { if (o.name === 'dockLamp') this.lamps.push(o); });
    this.frame = this.object3D.getObjectByName('dockFrame'); this._lampMode = '';
    this.sys = sys(ctx); this.sys?.addBay(this);
  }
  mouth(out) { return toWorld(this, out.set(0, BH * 0.45, BD / 2 + 2)); }
  dockState(cr) {
    const l = toLocal(this, cr.pos, _v);
    if (l.z < -BD / 2 || l.z > 55 || Math.abs(l.x) > 25 || l.y < -8 || l.y > 22) return null;
    const speed = cr.body?.vel ? cr.body.vel.length() : Math.abs(cr.speed || 0);
    const f = forwardOf(cr, _w), inX = -Math.sin(this.yaw), inZ = -Math.cos(this.yaw);
    const hl = Math.hypot(f.x, f.z), dot = hl > 1e-4 ? (f.x * inX + f.z * inZ) / hl : 1;
    const alignDeg = Math.acos(Math.max(-1, Math.min(1, dot))) * 180 / Math.PI;
    const inside = Math.abs(l.x) < BW / 2 - WT - 0.8 && l.y > -0.3 && l.y < BH - 2 && l.z < BD / 2 - 1.5 && l.z > -BD / 2 + 1;
    const offset = Math.min(1, Math.hypot(l.x / (BW / 2 - WT), (l.y - 1.5) / (BH / 2)));
    return { inside, slowOk: speed <= this.maxSpeed, alignOk: alignDeg <= this.align, speed, maxSpeed: this.maxSpeed, alignDeg, maxAlign: this.align, offset, dist: Math.max(0, l.z) };
  }
  setDocked(cr) {
    this.docked = true;
    const w = toWorld(this, _v.set(0, 0.55, -BD / 2 + 4));
    cr.setPose?.(w, this.yaw + Math.PI); if (!cr.setPose) { cr.pos.copy(w); cr.yaw = this.yaw + Math.PI; }
    cr.pitch = 0; cr.bank = 0;
  }
  step(dt, ctx) {
    if (!this.sys || this.sys.disposed) { this.sys = sys(ctx); this.sys?.addBay(this); }
    const gd = this.sys?.dock?.guide; const near = gd && this.sys.dock && this._isGuideBay();
    const mode = this.docked ? 'done' : near ? (gd.inside && gd.slowOk && gd.alignOk ? 'go' : gd.alignOk && gd.slowOk ? 'ok' : 'warn') : 'idle';
    const lc = mode === 'done' || mode === 'go' ? GREEN : mode === 'warn' ? RED : AMBER;
    for (const l of this.lamps) {
      const on = mode === 'done' || mode === 'go' || ((Math.floor(this.t * 6) - l.userData.i + 60) % 6) < 2;
      l.visible = on;
    }
    if (mode !== this._lampMode) {
      this._lampMode = mode;
      for (const l of this.lamps) l.material = glow(ctx.kit, lc);
      if (this.frame) this.frame.traverse((o) => { if (o.isMesh) o.material = glow(ctx.kit, mode === 'done' ? GREEN : mode === 'warn' ? RED : CYAN); });
    }
  }
  _isGuideBay() { const cr = this.sys?.playerCraft; if (!cr) return false; let best = null, bd = 60; for (const b of this.sys.bays) { if (b.docked && b.once) continue; const d = b.pos.distanceTo(cr.pos); if (d < bd) { bd = d; best = b; } } return best === this; }
  dispose() { this.sys?.removeBay?.(this); }
}
const dockingBay = {
  id: 'dogfight_docking_bay', category: 'vehicles', label: 'Docking Bay', tier: 2, tags: ['dogfight', 'docking', 'dock', 'hangar', 'station', 'space', 'starport', 'objective', 'flying'],
  description: 'Hangar bay with a docking sensor: fly a craft in slowly with its nose pointing into the bay (the opening faces the arrow) and hold steady to dock. Refuels, repairs, sets a checkpoint, completes "collect docking" objectives',
  size: [BW, BH, BD], scaleMode: 'none',
  props: {
    name: { type: 'text', label: 'Bay name', default: 'Starport Haven' },
    maxSpeed: { type: 'number', label: 'Max docking speed (m/s)', default: 9, min: 2, max: 30, step: 0.5 },
    align: { type: 'number', label: 'Heading tolerance (degrees)', default: 30, min: 5, max: 80, step: 5 },
    tag: { type: 'text', label: 'Objective tag (collect)', default: 'docking' },
    channel: { type: 'text', label: 'Switch on when docked', default: '' },
    once: { type: 'select', label: 'Dock once', options: ['yes', 'no'], default: 'yes' },
  },
  buildMesh: bayMesh,
  colliders: () => [
    box(BW, 0.5, BD),
    box(WT, BH, BD, [-(BW / 2 - WT / 2), 0, 0]), box(WT, BH, BD, [BW / 2 - WT / 2, 0, 0]),
    box(BW, 0.6, BD, [0, BH - 0.6, 0]), box(BW, BH, WT, [0, 0, -BD / 2 + WT / 2]),
  ],
  create: (part, ctx) => new DockingBay(part, ctx),
};

// ------------------------------------------------------------------ launch catapult
const LW = 6, LD = 14;
function padMesh(part, kit) {
  const g = kit.group();
  const deck = kit.roundedBox(LW, 0.5, LD, 0.12, NAVY); g.add(deck);
  for (const s of [-1, 1]) { const r = kit.box(0.3, 0.12, LD - 0.6, glow(kit, CYAN)); r.position.set(s * (LW / 2 - 0.5), 0.5, 0); r.castShadow = false; g.add(r); }
  for (let i = 0; i < 5; i++) {
    const ch = kit.group(); ch.name = 'padChevron'; ch.userData.i = i; ch.position.set(0, 0.52, -LD / 2 + 2 + i * 2.4);
    for (const s of [-1, 1]) { const b = kit.box(1.5, 0.06, 0.35, glow(kit, AMBER)); b.rotation.y = s * 0.6; b.position.x = s * 0.55; b.castShadow = false; ch.add(b); }
    g.add(ch);
  }
  const shuttle = kit.roundedBox(1.2, 0.3, 1.0, 0.08, STEEL); shuttle.name = 'padShuttle'; shuttle.position.set(0, 0.5, -LD / 2 + 2); g.add(shuttle);
  const blast = kit.roundedBox(LW, 1.1, 0.3, 0.1, STEEL_D); blast.position.set(0, 0.3, -LD / 2 - 0.1); blast.rotation.x = -0.9; g.add(blast);
  for (const s of [-1, 1]) { const bs = kit.box(0.2, 0.06, 0.9, glow(kit, AMBER)); bs.position.set(s * 2, 0.9, -LD / 2 + 0.15); bs.rotation.x = -0.9; bs.castShadow = false; g.add(bs); }
  return g;
}
class LaunchPad extends Mech {
  constructor(part, ctx) {
    super(part, ctx); this.cd = 0; this.claimed = false; this.held = null; this.shotT = 0;
    this.chev = []; this.object3D.traverse((o) => { if (o.name === 'padChevron') this.chev.push(o); });
    this.shuttle = this.object3D.getObjectByName('padShuttle'); this.power = Math.max(0.6, Math.min(2, num(part, 'power', 1.1)));
  }
  step(dt, ctx) {
    if (this.cd > 0) this.cd -= dt; if (this.shotT > 0) this.shotT -= dt;
    let on = null;
    for (const c of ctx.world.entitiesInRadius(this.pos, LD / 2 + 1, (e) => e.isCraft && !(e.downT > 0)) || []) {
      const l = toLocal(this, c.pos, _v); if (Math.abs(l.x) > LW / 2 || Math.abs(l.z) > LD / 2 || l.y < -0.5 || l.y > 2.5) continue;
      on = c; c.refuel?.(dt, null);
      if (c.ridden && !this.claimed) { this.claimed = true; try { ctx.game?.setCheckpoint?.(this.pos.clone().setY(this.pos.y + 0.6), this.yaw); ctx.audio?.play('checkpoint', { pos: this.pos }); } catch (e) {} }
      // parked craft: square it up on the rail; when it throttles up, fling it
      if (c.ridden && c.parked) { this.held = c; c.yaw = this.yaw; }
      else if (c.ridden && this.held === c && this.cd <= 0) this._launch(c, ctx);
    }
    if (this.held && this.held !== on) this.held = null;
    const hot = !!this.held;
    for (const ch of this.chev) ch.visible = hot ? ((Math.floor(this.t * 10) - ch.userData.i + 50) % 5) < 3 : ((Math.floor(this.t * 3) + ch.userData.i) % 5) !== 0;
    if (this.shuttle) this.shuttle.position.z = this.shotT > 0 ? LD / 2 - 1.5 - (this.shotT / 0.8) * (LD - 3.5) : -LD / 2 + 2;
  }
  _launch(c, ctx) {
    this.held = null; this.cd = 2; this.shotT = 0.8;
    const sp = c.rec?.speed || {}; c.parked = false; c.yaw = this.yaw;
    c.speed = Math.max(sp.boost ?? 24, 20) * this.power; c.pitch = -0.32; c.fuel = c.maxFuel; c.boostLock = false;
    try { ctx.audio?.play('cannon', { pos: c.pos }); ctx.audio?.play('thrust', { pos: c.pos, pitch: 1.3 }); ctx.camera?.shake?.(0.35, 260); } catch (e) {}
    try { const f = forwardOf(c, _w); for (let i = 0; i < 4; i++) ctx.particles?.burst('smoke', c.pos.clone().addScaledVector(f, -2 - i), { count: 3 }); ctx.particles?.burst('ring', c.pos.clone().setY(c.pos.y + 0.6), { size: 3 }); } catch (e) {}
    try { ctx.game?.toast?.('Catapult launch!'); } catch (e) {}
  }
}
const launchPad = {
  id: 'dogfight_launch_pad', category: 'vehicles', label: 'Launch Catapult', tier: 1, tags: ['dogfight', 'launch', 'catapult', 'pad', 'deck', 'refuel', 'space', 'starport', 'flying'],
  description: 'Carrier-style catapult deck: park a craft on it (it squares up on the rail and refuels), then throttle up to be flung out at full boost along the arrow. Also a checkpoint',
  size: [LW, 0.6, LD], scaleMode: 'none',
  props: { power: { type: 'number', label: 'Launch power', default: 1.1, min: 0.6, max: 2, step: 0.1 } },
  buildMesh: padMesh,
  colliders: () => [box(LW, 0.5, LD)],
  create: (part, ctx) => new LaunchPad(part, ctx),
};

// ------------------------------------------------------------------ tumbling asteroid
function rockMesh(part, kit) {
  const r = Math.max(0.8, Math.min(10, num(part, 'size', 3))), seed = Math.abs(Math.round(num(part, 'seed', 1))) || 1;
  const rnd = (i) => { const x = Math.sin(seed * 91.7 + i * 37.3) * 43758.5; return x - Math.floor(x); };
  const g = kit.group(), spin = kit.group(); spin.name = 'rockSpin'; spin.position.y = r; g.add(spin);
  const cols = [0x8a7a6a, 0x9a8a78, 0x6e6458];
  const core = kit.blob(r, cols[seed % 3], undefined, 1, 1, 1); core.position.y = -r; spin.add(core);
  for (let i = 0; i < 5; i++) {
    const a = rnd(i) * Math.PI * 2, b = (rnd(i + 9) - 0.5) * 2.4, rr = r * (0.25 + rnd(i + 3) * 0.14);
    const lump = kit.blob(rr, cols[(i + seed) % 3]); lump.position.set(Math.cos(a) * Math.cos(b) * r * 0.7, Math.sin(b) * r * 0.6 - rr, Math.sin(a) * Math.cos(b) * r * 0.7); spin.add(lump);
  }
  for (let i = 0; i < 3; i++) {
    const a = rnd(i + 20) * Math.PI * 2, c = kit.cyl(r * 0.22, r * 0.18, r * 0.12, 0x4f463e, 10);
    c.position.set(Math.cos(a) * r * 0.82, (rnd(i + 30) - 0.5) * r * 0.8, Math.sin(a) * r * 0.82); c.lookAt(c.position.clone().multiplyScalar(2)); c.rotateX(Math.PI / 2); spin.add(c);
  }
  return g;
}
class SpaceRock extends Mech {
  constructor(part, ctx) { super(part, ctx); this.spin = this.object3D.getObjectByName('rockSpin'); const s = num(part, 'spin', 0.3); this.w = [s * (0.5 + Math.random()), s * (0.3 + Math.random() * 0.5)]; }
  step(dt) { if (this.spin) { this.spin.rotation.x += this.w[0] * dt; this.spin.rotation.y += this.w[1] * dt; } }
}
const spaceRock = {
  id: 'dogfight_space_rock', category: 'land', label: 'Tumbling Asteroid', tier: 0, tags: ['dogfight', 'asteroid', 'rock', 'space', 'slalom', 'starport', 'obstacle'],
  description: 'Lumpy asteroid that slowly tumbles in place (solid core). Line slalom courses with them',
  size: [6, 6, 6], scaleMode: 'none',
  props: {
    size: { type: 'number', label: 'Radius (m)', default: 3, min: 0.8, max: 10, step: 0.2 },
    spin: { type: 'number', label: 'Tumble speed', default: 0.3, min: 0, max: 2, step: 0.05 },
    seed: { type: 'number', label: 'Shape seed', default: 1, min: 1, max: 99, step: 1 },
  },
  buildMesh: rockMesh,
  colliders: (part) => { const r = Math.max(0.8, Math.min(10, num(part, 'size', 3))); return [ellipsoid(r,r,r,[0,0,0])]; },
  create: (part, ctx) => new SpaceRock(part, ctx),
};

// ------------------------------------------------------------------ showcase
function buildShowcase() {
  const P = []; let n = 0;
  const add = (type, pos, o = {}) => P.push({ id: 'dfs' + ++n, type, pos, rot: 0, yaw: o.yaw || 0, scale: o.scale || [1, 1, 1], props: o.props || {} });
  // launch deck
  add('star_hangar_floor', [0, 0, 0], { scale: [2.2, 1, 2.2] });
  add('star_hangar_floor', [0, 0, 17], { scale: [1.2, 1, 1.4] });
  add('start', [-4, 0.6, -6]);
  add('star_holo_projector', [-7, 0.6, -4], { props: { text: 'Flight Boss Ottoline: "Hop in the Dart, throttle up on the catapult. Your wingmen will form up. Shoot down the raiders, fly the asteroid slalom, then dock at Starport Haven!"' } });
  add('dogfight_launch_pad', [0, 0.6, 4], { props: { power: 1.1 } });
  add('star_dart_fighter', [0, 1.2, 0]);
  add('star_landing_pad', [-11, 0.6, 3]);
  add('star_nova_lancer', [-11, 1.2, 3]);
  add('star_landing_pad', [11, 0.6, 3]);
  add('star_comet_courier', [11, 1.2, 3]);
  for (const [x, z] of [[-14, -10], [14, -10], [-14, 12], [14, 12]]) add('star_reactor_pillar', [x, 0.6, z]);
  add('star_space_console', [-6, 0.6, -10]); add('star_fuel_tank_deco', [7, 0.6, -11]); add('star_antenna', [-15, 0.6, -1]); add('star_comm_dish_deco', [15, 0.6, -2]);
  // wingmen + raiders
  add('dogfight_squadron', [0, 14, -10], { props: { side: 'friendly', count: 2, skill: 'veteran', trigger: 'start', delay: 1 } });
  add('dogfight_squadron', [50, 34, 140], { yaw: 200, props: { side: 'enemy', team: 'red', count: 3, skill: 'rookie', trigger: 'near', radius: 130, waves: 2, delay: 4 } });
  add('dogfight_squadron', [-90, 44, 200], { yaw: 120, props: { side: 'enemy', team: 'red', count: 2, skill: 'veteran', trigger: 'near', radius: 120, look: 'wasp' } });
  // asteroid slalom: weaving line of gates through a rock field
  const gates = [[0, 18, 70, 0], [16, 22, 100, 30], [30, 30, 130, 10], [18, 36, 162, -40], [-12, 32, 186, -60], [-38, 26, 206, -20], [-30, 22, 238, 30], [-6, 20, 258, 50]];
  gates.forEach(([x, y, z, yw], i) => add('dogfight_slalom_gate', [x, y, z], { yaw: yw, props: { index: i + 1, course: 'Belt Run', radius: 6.5 } }));
  const rocks = [[8, 22, 84, 3.5], [-10, 16, 92, 4], [26, 30, 114, 3], [6, 26, 118, 5], [40, 26, 146, 4], [28, 40, 176, 3.5], [2, 30, 176, 4.5], [-24, 40, 196, 3], [-26, 22, 186, 4],
    [-50, 30, 224, 5], [-20, 30, 222, 3.2], [-44, 18, 250, 3.8], [-14, 14, 246, 3], [6, 26, 240, 2.6], [40, 10, 90, 6], [-36, 40, 150, 7], [60, 50, 200, 6], [-70, 12, 120, 8]];
  rocks.forEach(([x, y, z, s], i) => add('dogfight_space_rock', [x, y - s, z], { props: { size: s, seed: i + 3, spin: 0.2 + (i % 4) * 0.1 } }));
  add('star_ring_planet_deco', [140, 60, 260], { scale: [4, 4, 4] });
  // Starport Haven: station block with the bay opening back toward the deck
  add('star_moon_dust_slab', [0, 8, 300], { scale: [3.2, 1, 3] });
  add('dogfight_docking_bay', [0, 9, 296], { yaw: 180, props: { name: 'Starport Haven', maxSpeed: 9, align: 30 } });
  for (const s of [-1, 1]) {
    add('star_hull_wall', [s * 9, 9, 296], { yaw: 90, scale: [3, 2, 1] });
    add('star_solar_wing', [s * 20, 12, 300]);
    add('star_reactor_pillar', [s * 9, 9, 286]);
  }
  add('star_antenna', [0, 16, 300]);
  add('star_landing_pad', [16, 9, 286]);
  return {
    version: 1, name: 'Starport: Dogfight Run',
    settings: {
      sky: 'space', killY: -40, timeLimit: 0, gravity: 1, objectiveMode: 'all',
      objectives: [
        { type: 'defeat', tag: 'dogfight', count: 8, label: 'Shoot down 8 raiders' },
        { type: 'collect', tag: 'slalom', count: 1, label: 'Fly the Belt Run asteroid slalom' },
        { type: 'collect', tag: 'docking', count: 1, label: 'Dock at Starport Haven' },
      ],
    },
    parts: P,
  };
}
let _sc = null;
export const dogfightShowcase = () => (_sc ||= buildShowcase());

export default [raider, wingman, squadron, slalomGate, dockingBay, launchPad, spaceRock];
