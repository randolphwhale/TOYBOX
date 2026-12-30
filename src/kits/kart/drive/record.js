// The last 30 seconds of driving, exactly: every step's length and what was pressed, with the whole state of the kart once a second.
// Played back on the same level it goes the same way to the last digit (dev/qa/successor/kartReplay.mjs).
//   const r = new Recorder(); body.recorder = r; r.save(body) -> plain data; replay(body, data) -> largest distance off
import { FEEL, USUAL } from '../../../play/kartFeel.js';
export const DRIVE_VERSION = 2;
const NUM = 'speed lat vy seg s u st slip driftDir charge tier hopT pend wasDrift wasTrick settleT boostT boostK soft kickT airT groundT looseT airborne mode stillT wallT stunT hitT hitKind hitCap invulnT fly flyH railId railS railDir railHop grindT gapT railOff railOffT wallUsed wallRunT wallHops clearT drawn leapSide glideUp jumpT jumpTier pipeSide pipeH pipeV pipeVt pipeFly piped glideT nose bank flown glideAlong aimX aimZ aimOn aimT glidePull trickT trickDur trickKind trickArm trickPress tricked flipVis gliding lipFlags launchSpeed padCd t off lift roll slipVis camYaw yaw stuckT squash onMag underwater afloat _climb coins frozen'.split(' '), VEC = ['pos', 'fwd', 'up', 'upV', 'v3', 'wallN', 'wallAt', 'gapV', 'along'];
export function stateOf(k) { const o = {}; for (const n of NUM) if (k[n] !== undefined) o[n] = k[n]; for (const n of VEC) if (k[n]) o[n] = k[n].toArray(); o.vel = k.body.vel.toArray(); o.grounded = !!k.body.grounded; o.surface = k.surface?.id; return o; }
export function putState(k, o, surfaces) {
  for (const n of NUM) if (n in o) k[n] = o[n]; for (const n of VEC) if (o[n]) k[n].fromArray(o[n]); k.body.vel.fromArray(o.vel); k.body.grounded = o.grounded; k.body.groundCollider = null; k.surface = surfaces?.find((s) => s.id === o.surface) || k.surface; k.tv = k.track?.version ?? -1; k.crane = null; k._push = null; k._noLand = null; k._zT = 0; k._zones = k.track?.zonesNear?.(k.pos.toArray(), 12) || []; k._orient();
}
export class Recorder {
  constructor(seconds = 30) { this.seconds = seconds; this.parts = []; this.now = null; }
  note(k, dt, c) {
    if (!this.now || this.now.t >= 1) { this.now = { t: 0, from: stateOf(k), steps: [] }; this.parts.push(this.now); if (this.parts.length > this.seconds + 1) this.parts.shift(); }
    this.now.t += dt; this.now.steps.push([dt, c.steer || 0, c.throttle || 0, c.brake || 0, (c.drift ? 1 : 0) + (c.respawn ? 2 : 0) + (c.park ? 4 : 0) + (c.trick === undefined ? 0 : c.trick ? 24 : 8) + (c.drop ? 32 : 0), c.tilt || 0, c.side || 0]);
  }
  save(k, more = {}) { const changed = {}; for (const n in FEEL) if (FEEL[n] !== USUAL[n]) changed[n] = FEEL[n]; return { version: DRIVE_VERSION, ...more, feel: changed, seven: k.seven, parts: this.parts.map((p) => ({ from: p.from, steps: p.steps })), end: stateOf(k) }; }
}
export function replay(k, data, surfaces, each) {
  const was = { ...FEEL }; Object.assign(FEEL, USUAL, data.feel); if (data.seven) k.setSeven?.(data.seven); let worst = 0; const gap = (o) => Math.hypot(k.pos.x - o.pos[0], k.pos.y - o.pos[1], k.pos.z - o.pos[2]);
  const rec = k.recorder; k.recorder = null; putState(k, data.parts[0].from, surfaces);
  data.parts.forEach((p, i) => { if (i) worst = Math.max(worst, gap(p.from)); for (const [dt, steer, throttle, brake, b, tilt = 0, side = 0] of p.steps) { k.step(dt, { steer, throttle, brake, drift: !!(b & 1), respawn: !!(b & 2), park: !!(b & 4), trick: b & 8 ? !!(b & 16) : undefined, drop: !!(b & 32), tilt, side }, {}); each?.(k, dt); } });
  worst = Math.max(worst, gap(data.end)); Object.assign(FEEL, was); k.recorder = rec; return worst;
}
