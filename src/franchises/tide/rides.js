// tide Wave 4B rides (defineVehicle on the W3-01 classes) and the REGATTA layer: the boat / jetski / submarine roster of the bay and
// a race rival that sails a Grand Circuit (circuit_start_gate + numbered race_ring parts, src/systems/racing.js) ON the water.
//   Barrel Buggy      kart, amphibious ('floats'): paddles across water at half speed, so the sea is a slow shortcut, not a wall
//   Saucy Gull        CLASS-UNIQUE brig (boat + sail): two masts, set the sails to the wind, broadsides from both rails; walkable deck
//   Regatta Cutter    racing launch (boat): planes at speed, the regatta boat
//   Reef Skipper      jet-ski (boat + wakejump): wave hops, spins, porpoise under low obstacles
//   Nautilus          submarine (sub + claw): coiled-shell sub with a grabber claw for sunken chests
// Legacy tide mounts (rowboat, sloop, jet skiff, bathy bulb, gull glider) already drive on their classes (vehicles roster `was`).
//   tide_regatta_rival  a rival boat for any Grand Circuit laid on water: it registers with the race, sails the ring path at the
//                       water surface (deterministic: no physics, no dice), rubber-bands to the hero, spins out when zapped
import * as THREE from 'three';
import { defineVehicle, getVehicle } from '../../systems/vehicles/index.js';
import { BUILDERS } from '../../systems/vehicles/models.js';
import { Entity } from '../../play/Entity.js';
import { driverMesh, RIVAL_NAMES, RIVAL_COLORS } from '../../systems/racing.js';
import { T, C, ball, barrel, cannonBarrel, shellFan } from './models.js';

const FR = 'tide';
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const approach = (a, b, d) => (a < b ? Math.min(b, a + d) : Math.max(b, a - d));
const hexNum = (c, d) => { if (typeof c === 'number') return c; const n = parseInt(String(c || '').replace('#', ''), 16); return Number.isFinite(n) ? n : d; };
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3();

// ================================================================== rides
const buggyRec = { id: 'tide_vh_barrel_buggy', label: 'Barrel Buggy', class: 'kart', franchise: FR, model: { style: 'tub', c: C.darkwood, a: C.gold }, water: 'float',
  stats: { top: 19, acc: 3.0, turn: 2.0, mass: 4, hull: 4 }, traits: ['floats'], tier: 1, tags: ['tide', 'kart', 'barrel', 'amphibious', 'pirate'],
  description: 'Barrel Buggy: a rum-barrel kart with paddle-wheel hubs. Drift like any kart on land; on water it floats and paddles along at half speed, so the sea is a slow shortcut, not a wall. Press Interact next to it to get in' };
export const barrelBuggy = defineVehicle({ ...buggyRec, buildMesh: (kit, part) => { const o = BUILDERS.kart(kit, buggyRec.model, part, buggyRec); for (const sx of [-1, 1]) { const w = kit.torus(0.3, 0.05, C.gold); w.rotation.y = Math.PI / 2; w.position.set(sx * 0.82, 0.05, -0.5); o.add(w); } const b = barrel(kit, 0.22, 0.5); b.rotation.x = Math.PI / 2; b.position.set(0, 0.55, -1.05); o.add(b); const f = kit.box(0.04, 0.3, 0.42, C.ink); f.position.set(0, 1.35, -0.9); o.add(f); return o; } });

const gullRec = { id: 'tide_vh_saucy_gull', label: 'Saucy Gull (brig)', class: 'boat', franchise: FR, model: { style: 'sloop', c: C.darkwood, a: C.sail },
  stats: { top: 14, acc: 6.5, turn: 0.8, mass: 9, hull: 12, draft: 0.5 }, traits: ['sail'], tier: 2, body: { radius: 2.3, height: 1.8 }, seat: [0, 1.6, -1.6], camScale: 1.5,
  tags: ['tide', 'ship', 'brig', 'pirate', 'broadside', 'class unique'],
  description: 'Saucy Gull: the bay\'s own two-masted brig. Sail with the wind (you cannot sail straight into it), trim with Up, fire BROADSIDES from both rails with Attack. Big enough to carry a crew. Press Interact by the wheel to take the helm' };
export const saucyGull = defineVehicle({ ...gullRec, buildMesh: (kit, part) => {
  const o = BUILDERS.boat(kit, gullRec.model, part, gullRec); o.scale.setScalar(1.35);
  const F = T(kit); const m2 = kit.cyl(0.1, 0.13, 3.6, C.darkwood, 8); m2.position.set(0, 0.6, -1.3); o.add(m2);
  const s2 = kit.blob(0.75, C.sail, undefined, 1, 1.6, 0.15); s2.position.set(0, 1.4, -1.25); o.add(s2);
  const st = kit.box(1.3, 0.14, 0.04, C.sash); st.position.set(0, 2.2, -1.12); o.add(st);
  for (const sx of [-1, 1]) for (const z of [-0.6, 0.4]) { const c = cannonBarrel(kit, 0.5, 0.09); c.rotation.y = sx * Math.PI / 2; c.position.set(sx * 0.75, 0.45, z); o.add(c); }
  const fig = ball(kit, 0.14, F.m('brass')); fig.position.set(0, 0.55, 1.75); o.add(fig); return o; } });

const cutterRec = { id: 'tide_vh_regatta_cutter', label: 'Regatta Cutter', class: 'boat', franchise: FR, model: { style: 'motor', c: 0xf3ead2, a: C.teal },
  stats: { top: 19, acc: 3.4, turn: 1.5, mass: 4, hull: 5, draft: 0.2 }, traits: [], tier: 1, tags: ['tide', 'boat', 'race', 'regatta', 'launch'],
  description: 'Regatta Cutter: a varnished racing launch with a teal stripe. Light and quick to plane; the boat of the Brinebeard Regatta. Press Interact next to it to get in' };
export const regattaCutter = defineVehicle({ ...cutterRec, buildMesh: (kit, part) => { const o = BUILDERS.boat(kit, cutterRec.model, part, cutterRec); const n = kit.box(0.04, 0.32, 0.5, C.sash); n.position.set(0, 1.1, -0.9); o.add(n); const p = kit.cyl(0.02, 0.02, 0.9, C.darkwood, 5); p.position.set(0, 0.4, -0.95); o.add(p); return o; } });

const skipperRec = { id: 'tide_vh_reef_skipper', label: 'Reef Skipper', class: 'boat', franchise: FR, model: { style: 'jetski', c: C.coral2, a: C.teal },
  stats: { top: 23, acc: 1.8, turn: 2.5, mass: 2, hull: 3, draft: 0.15 }, traits: ['wakejump'], tier: 1, tags: ['tide', 'jetski', 'wave', 'trick'],
  description: 'Reef Skipper: a coral-orange jet-ski with a shell-fin. Hop off swells with Jump, spin tricks in the air, hold Crouch to porpoise under low beams. Press Interact next to it to get on' };
export const reefSkipper = defineVehicle({ ...skipperRec, buildMesh: (kit, part) => { const o = BUILDERS.boat(kit, skipperRec.model, part, skipperRec); const fin = shellFan(kit, 0.25, C.shell); fin.rotation.x = -Math.PI / 2; fin.position.set(0, 0.5, -0.8); o.add(fin); return o; } });

const nautRec = { id: 'tide_vh_nautilus', label: 'Nautilus', class: 'sub', franchise: FR, model: { style: 'claw', c: 0xf0e0c8, a: C.coral2 },
  stats: { top: 10, acc: 2.6, turn: 1.6, mass: 5, hull: 7, crush: 70 }, traits: ['claw'], tier: 2, tags: ['tide', 'submarine', 'shell', 'claw', 'deep'],
  description: 'Nautilus: a submarine grown into a striped coiled shell, with a brass grabber claw. Jump / Crouch = ballast up / down; the claw grabs sunken chests and props. Rated deeper than any other sub. Press Interact next to it to climb in' };
export const nautilus = defineVehicle({ ...nautRec, buildMesh: (kit, part) => { const o = BUILDERS.sub(kit, nautRec.model, part, nautRec); for (let i = 0; i < 5; i++) { const t = kit.torus(0.62 - i * 0.1, 0.06, i % 2 ? C.coral2 : 0xf0e0c8); t.rotation.y = Math.PI / 2; t.position.set(0, 0.25 + i * 0.05, -0.9 - i * 0.05); o.add(t); } return o; } });

// ================================================================== regatta rival
const hashId = (s) => Math.abs([...String(s || 'r')].reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) | 0, 7));
export class RegattaRival extends Entity {
  constructor(part, ctx) {
    super(part, ctx); this.alwaysActive = true; this.noSlow = true; this.isRival = true;
    const idx = hashId(part.id) % RIVAL_NAMES.length; const skill = clamp(+part.props?.skill || 3, 1, 5); this.skill = skill;
    const nm = String(part.props?.name || '').trim();
    this.rec = { isPlayer: false, name: nm || ['Salty Sal', 'Cap\'n Pike', 'Marina Mae', 'Old Kipper', 'Tess Tiller', 'Fenwick Foam'][idx % 6], color: String(part.props?.color || '') || RIVAL_COLORS[idx % RIVAL_COLORS.length], lap: 1, next: 0, s: null, prog: 0, finished: false, time: 0, lapStart: 0, lapTimes: [], best: null, prev: new THREE.Vector3(), hasPrev: false, place: 1 };
    this.lane = Number.isFinite(+part.props?.lane) && part.props?.lane !== '' ? clamp(+part.props.lane, -1, 1) : ((idx % 5) - 2) * 0.4;
    this.speed = 0; this.base = 12.5 * clamp(+part.props?.pace || 1, 0.6, 1.5); this.spinT = 0; this.boostT = 0; this.invuln = 0; this.spin = 0; this.vis = this.object3D.getObjectByName('rv'); this.t = 0;
    this.grid = this.pos.clone();
  }
  get R() { const r = this.ctx.racing; return r && r.gate?.alive !== false ? r : null; }
  onTrackBuilt() { this.rec.s = null; }
  waterY(x, y, z) { try { const s = this.ctx.water?.sample?.(_c.set(x, y, z), null, { above: 6, below: 12 }); return s?.inWater ? s.surfaceY : null; } catch (e) { return null; } }
  update(dt) {
    this.t += dt; const R = this.R; if (R) R.register(this);
    if (!R || !R.path) { this.bob(dt); return; }
    const P = R.path, rec = this.rec;
    if (rec.s == null) rec.s = P.project(this.pos).s;
    if (R.state === 'grid' || R.state === 'countdown') { const t = P.tangent(rec.s, _a); this.yaw = Math.atan2(t.x, t.z); rec.prev.copy(this.pos); rec.hasPrev = true; this.bob(dt); return; }
    if (R.state === 'racing' || R.state === 'done') { const res = R.checkGates(rec, this.pos, true); if (res === 'finish') { try { this.ctx.particles?.burst?.('confetti', this.pos.clone().setY(this.pos.y + 1.5), { count: 30 }); } catch (e) {} } }
    if (this._zapT > 0) { this._zapT -= dt; if (this._zapT <= 0) this.spinOut(); }
    if (this.invuln > 0) this.invuln -= dt;
    // pace: skill, bends, rubber band, boosts, spin-outs (all from race state: no dice)
    let top = this.base * (0.8 + this.skill * 0.065);
    top *= 1 - Math.min(0.3, P.bend(rec.s + 2, 10 + this.speed * 0.5) * (0.28 - this.skill * 0.02));
    if (R.state === 'racing' && !R.player.finished) { const gap = R.progress(R.player) - R.progress(rec); top *= gap > 0 ? 1 + Math.min(0.2, gap / 150) : 1 - Math.min(0.15, -gap / 200); }
    if (R.state === 'done' && rec.finished) top *= 0.4;
    if (this.boostT > 0) { this.boostT -= dt; top = Math.max(top, this.base * 1.5); }
    if (this.spinT > 0) { this.spinT -= dt; top = 0; this.spin += dt * 14; } else this.spin = approach(this.spin, Math.round(this.spin / (Math.PI * 2)) * Math.PI * 2, 10 * dt);
    this.speed = approach(this.speed, top, (top < this.speed ? 14 : 6 + this.skill) * dt);
    rec.s = P.wrap(rec.s + this.speed * dt);
    for (const pad of R.pads) if (pad.alive !== false && pad.contains?.(this.pos)) this.boostT = Math.max(this.boostT, 1);
    const q = P.at(rec.s, _a), t = P.tangent(rec.s, _b), half = R.laneHalf;
    const x = q.x + t.z * this.lane * half, z = q.z - t.x * this.lane * half; const wy = this.waterY(x, q.y, z);
    this.pos.set(x, (wy ?? q.y - 0.4) + Math.sin(this.t * 2.3 + this.lane) * 0.06, z); this.yaw = Math.atan2(t.x, t.z);
    if ((this._sp = (this._sp || 0) - dt) <= 0 && this.speed > 4) { this._sp = 0.12; try { this.ctx.particles?.burst?.('splash', _c.set(this.pos.x - Math.sin(this.yaw) * 1.4, this.pos.y + 0.1, this.pos.z - Math.cos(this.yaw) * 1.4).clone(), { count: 2 }); } catch (e) {} }
    this.visuals();
  }
  bob(dt) { const wy = this.waterY(this.pos.x, this.grid.y, this.pos.z); if (wy != null) this.pos.y = wy + Math.sin(this.t * 2.3) * 0.06; this.visuals(); }
  visuals() { if (this.vis) { this.vis.rotation.y = this.spin; this.vis.rotation.x = -Math.min(0.12, this.speed * 0.006); this.vis.rotation.z = Math.sin(this.t * 1.7 + this.lane) * 0.04; } this.object3D.position.copy(this.pos); this.object3D.rotation.y = this.yaw; }
  spinOut(t = 1.1) { if (this.spinT > 0 || this.invuln > 0) return; this.spinT = t; this.invuln = t + 0.8; this.speed *= 0.3; try { this.ctx.audio?.play?.('splash', { pos: this.pos }); this.ctx.particles?.burst?.('splash', this.pos.clone().setY(this.pos.y + 0.6), { count: 14 }); } catch (e) {} }
  boost(t = 1) { this.boostT = Math.max(this.boostT, t); }
  onHit() { this.spinOut(); return true; }
}
function rivalMesh(part, kit) {
  const root = kit.group(); const rv = kit.group(); rv.name = 'rv'; root.add(rv);
  const rec = getVehicle('tide_vh_regatta_cutter') || cutterRec; const color = hexNum(String(part?.props?.color || '') || RIVAL_COLORS[hashId(part?.id) % RIVAL_COLORS.length], 0xff5a5a);
  let hull = null; try { hull = BUILDERS.boat(kit, { ...rec.model, a: color }, part, rec); } catch (e) { hull = kit.roundedBox(1.4, 0.6, 3.2, 0.2, C.sail); }
  rv.add(hull);
  const drv = driverMesh(kit, color); drv.position.set(0, 0.55, -0.4); rv.add(drv);
  const pole = kit.cyl(0.02, 0.02, 1.4, 0xffffff, 6); pole.position.set(0.35, 0.6, -0.9); rv.add(pole);
  const flag = kit.box(0.04, 0.26, 0.4, color, { emissive: color, emissiveIntensity: 0.25 }); flag.position.set(0.35, 1.8, -1.1); rv.add(flag);
  return root;
}
export const regattaRival = {
  id: 'tide_regatta_rival', category: 'sports', franchise: FR, label: 'Regatta Rival', tier: 1, size: [1.6, 1.6, 3.4], scaleMode: 'none',
  tags: ['tide', 'race', 'regatta', 'boat', 'rival', 'water', 'grand circuit'],
  description: 'A rival skipper in a racing launch for a Grand Circuit laid on WATER (a Race Start Gate + numbered Race Rings over a sea). It sails the ring route at the surface, rubber-bands to you and spins out when zapped. Line them up behind the start gate',
  props: { name: { type: 'text', label: 'Skipper name', default: '' }, skill: { type: 'number', label: 'Skill', default: 3, min: 1, max: 5, step: 1 }, pace: { type: 'number', label: 'Pace', default: 1, min: 0.6, max: 1.5, step: 0.05, tip: 'Multiplies its speed' }, lane: { type: 'number', label: 'Lane (-1..1, empty = auto)', default: '', min: -1, max: 1, step: 0.1 }, color: { type: 'color', label: 'Team colour', default: '' } },
  buildMesh: rivalMesh, colliders: () => [], create: (part, ctx) => new RegattaRival(part, ctx),
};

export const RIDES2 = [barrelBuggy, saucyGull, regattaCutter, reefSkipper, nautilus].filter(Boolean);
export const REGATTA = [regattaRival];
