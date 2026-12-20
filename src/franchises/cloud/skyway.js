// cloud Wave 4 SIGNATURE SYSTEM: "Which way is the wind going?" Skyways (a routable network of wind lanes), cloud STATES,
// level PRESSURE, ALTITUDE BANDS and CONVOY SHIPS. Shared state lives on ctx._cloudSky (common.js skyState) and the level variable
// `pressure` (Rules vars, 0..1) so makers can read and drive it with ordinary rules (setVar / addVar / varCompare).
//
// Exports
//   pressureOf(ctx, name='pressure') -> 0..1        setPressure(ctx, v, name)          (rules var when the level declares it, else
//                                                                                      the per-play sky state; both stay in sync)
//   CLOUD_STATES = ['vapour','puff','heavy','ice','charged']   seedCloudsNear(ctx, pos, r, to)   (Silver Iodide Flare, Seeder)
//   SKYWAY: part defs
//     cloud_weather_cloud   a cloud platform with a STATE: vapour (pass through) / puff (bouncy) / heavy (solid, rains below and
//                           pulses its channel: fills Rain Barrels, waters, douses) / ice (slippery solid) / charged (zaps the top,
//                           powers its channel like a Spark Coil). Seeders, flares, channels and Nimbus rain change it.
//     cloud_cloud_seeder    a copper seeding cannon: on its period or channel it fires a silver puff at clouds in range: one state forward
//                           (or straight to a set state)
//     cloud_pressure_valve  a brass wheel valve: Interact / strike raises (or lowers) the level PRESSURE by a step; Barometer
//                           Bobbers, Pressure Balloons and Weather Clouds (pressure mode) follow it
//     cloud_altitude_band   a level-wide height layer: undercloud (rain, slower), cloud deck (lanes + gliders stronger), thin air
//                           (floaty jumps, wing pack refills); shows a faint layer edge
//     cloud_skyway_junction a lane switchyard: anything entering the ring is flung out along the CHOSEN outlet (vane channel or
//                           Interact picks it); outlets glow; speed class breeze / gale / jetstream
//     cloud_convoy_sloop    a convoy ship: a walkable deck that sails a route (path track or circle) at a fixed slot (formation
//                           phase), carries riders, docks on a channel; flag colour shows its slot
import * as THREE from 'three';
import { box, cyl, sensor } from '../../collision/shapes.js';
import { Mech, num, bool, str } from '../../parts/mech_util.js';
import { makePath } from '../../motion/Path.js';
import { CK, puff, hullMesh, railing, balloon, propeller, sail, boltMesh, vaneArrow, ball, cylC, coneC, torusC } from './models.js';
import { mech, sig, setSig, toast, linkInteract, unlinkInteract, skyState, struckBy } from './common.js';

const _v = new THREE.Vector3(), _w = new THREE.Vector3();
const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const mod = (a, n) => (n > 0 ? ((a % n) + n) % n : 0);
// props with tips (text.lint)
export const N = (label, d, min, max, step, tip) => ({ type: 'number', label, default: d, min, max, step, tip });
export const B = (label, d, tip) => ({ type: 'bool', label, default: d, tip });
export const S = (label, options, d, tip) => ({ type: 'select', label, options, default: d, tip });
export const T = (label, d, tip) => ({ type: 'text', label, default: d, tip });
export const C = (label, d, tip) => ({ type: 'channel', label, default: d, tip });

// ------------------------------------------------------------------ pressure
export function pressureOf(ctx, name = 'pressure') {
  const V = ctx?.rules?.vars; const S0 = skyState(ctx);
  try { if (V && (V.spec?.(name) || V.names?.().includes(name))) return clamp(V.get(name), 0, 1); } catch (e) {}
  return clamp(S0.pressure ?? 0, 0, 1);
}
export function setPressure(ctx, v, name = 'pressure') {
  v = clamp(Math.round(v * 100) / 100, 0, 1); const S0 = skyState(ctx); S0.pressure = v;
  try { ctx?.rules?.vars?.set?.(name, v); } catch (e) {}
  try { ctx?.events?.emit?.('cloudPressure', { value: v, name }); } catch (e) {}
  return v;
}

// ------------------------------------------------------------------ cloud states
export const CLOUD_STATES = ['vapour', 'puff', 'heavy', 'ice', 'charged'];
const STATE_LOOK = { vapour: [0xffffff, 0.28], puff: [0xffffff, 1], heavy: [0x8e9cb2, 1], ice: [0xbfe9ff, 0.95], charged: [0x6a6f9a, 1] };
const STATE_TIP = { vapour: 'Vapour: you fall straight through', puff: 'Puff: soft and springy', heavy: 'Heavy: solid, and it rains below', ice: 'Ice: solid but slippery', charged: 'Charged: zaps whoever stands on it and powers its channel' };
export function seedCloudsNear(ctx, pos, r = 6, to = 'next') {
  let n = 0; for (const c of skyState(ctx).clouds || []) { if (c.alive === false) continue; if (c.pos.distanceTo(pos) <= r + 1.5) { c.seed(to); n++; } }
  return n;
}
class WeatherCloud extends Mech {
  constructor(part, ctx) {
    super(part, ctx); const S0 = skyState(ctx); (S0.clouds ||= new Set()).add(this);
    this.state = CLOUD_STATES.includes(str(part, 'state', 'puff')) ? str(part, 'state', 'puff') : 'puff'; this.start = this.state;
    this.body = this.refs.body; this.bolts = this.refs.bolts; this.rain = this.refs.rain; this.sq = 0; this.cd = 0; this.zapT = 0; this.mats = new Map(); this.apply(true);
  }
  seed(to = 'next') {
    const i = CLOUD_STATES.indexOf(this.state);
    const next = to === 'next' ? CLOUD_STATES[Math.min(CLOUD_STATES.length - 1, i + 1)] : to === 'prev' ? CLOUD_STATES[Math.max(0, i - 1)] : CLOUD_STATES.includes(to) ? to : this.state;
    if (next === this.state) { if (to === 'next' && bool(this.part, 'wrap', false)) this.setState('vapour'); return; }
    this.setState(next);
  }
  setState(s) { if (s === this.state) return; this.state = s; this.apply(); this.sfx(s === 'charged' ? 'zap' : s === 'ice' ? 'freeze' : s === 'heavy' ? 'splash' : 'whoosh', { pitch: 1.2, volume: 0.5 }); this.burst(s === 'ice' ? 'sparkle' : 'poof', this.world(0, 0.6, 0), { count: 12, color: STATE_LOOK[s][0] }); try { this.ctx.events?.emit?.('cloudState', { entity: this, state: s }); } catch (e) {} }
  apply(first) {
    const [c, op] = STATE_LOOK[this.state];
    const solid = this.state !== 'vapour'; this.setColEnabled(0, solid);
    const h = this.handle(0); if (h?.flags) { h.flags.ice = this.state === 'ice'; }
    if (this.body) this.body.traverse((o) => { if (!o.isMesh) return; let m = this.mats.get(o.uuid); if (!m) { m = o.material.clone(); this.mats.set(o.uuid, m); o.material = m; } m.color.setHex(c); m.transparent = op < 1; m.opacity = op; m.depthWrite = op >= 1; });
    if (this.bolts) this.bolts.visible = this.state === 'charged'; if (this.rain) this.rain.visible = this.state === 'heavy';
    if (!first && this.state !== 'charged') setSig(this.ctx, str(this.part, 'channel', ''), this.state === 'heavy');
  }
  onHit(hit) { if (hit?.element === 'fire' || hit?.kind === 'fire') this.seed('prev'); else if (hit?.element === 'ice' || hit?.kind === 'ice') this.setState('ice'); else if (hit?.element === 'shock' || hit?.kind === 'shock') this.setState('charged'); }
  step(dt, ctx) {
    if (this.cd > 0) this.cd -= dt;
    // channel-driven state: when its "set" channel is on, it holds the set state; off returns it to its start state
    const sc = str(this.part, 'setChannel', ''); if (sc) { const on = sig(ctx, sc); if (on !== this._sc) { this._sc = on; this.setState(on ? str(this.part, 'setTo', 'heavy') : this.start); } }
    const on = this.standing({ x: 0, z: 0, hx: 1.6, hz: 1.6, top: 0.75 });
    if (this.state === 'puff' && on && this.cd <= 0) { this.cd = 0.3; this.sq = 1; try { this.player?.bounce?.(num(this.part, 'bounce', 16)); } catch (e) {} this.sfx('spring', { pitch: 0.9 }); }
    if (this.state === 'charged') {
      this.zapT -= dt; const ch = str(this.part, 'channel', ''); if (ch) setSig(ctx, ch, true);
      if (on && this.zapT <= 0) { this.zapT = 1; if (this.player?.suit?.id !== 'cloud_stormcaller') try { this.player?.hurt?.(1, { from: this.world(0, 0, 0), knockback: 6 }); } catch (e) {} this.burst('sparkle', this.world(0, 0.8, 0), { count: 10, color: 0xfff36a }); this.sfx('zap'); }
      if (this.bolts) this.bolts.rotation.y += dt * 3;
    } else if (this._wasCharged) { const ch = str(this.part, 'channel', ''); if (ch) setSig(ctx, ch, false); }
    this._wasCharged = this.state === 'charged';
    if (this.state === 'heavy') { if ((this._rf = (this._rf || 0) - dt) <= 0) { this._rf = 0.08; this.burst('splash', this.world((Math.sin(this.t * 7.1) * 1.2), -0.1, Math.cos(this.t * 5.3) * 1.2), { count: 1, color: 0x9fd8ff }); } if (this.rain) this.rain.position.y = -mod(this.t * 3, 0.6); }
    this.sq = Math.max(0, this.sq - dt * 4); const s = 1 - Math.sin(this.sq * Math.PI) * 0.3; if (this.body) this.body.scale.set(1 + (1 - s) * 0.5, s, 1 + (1 - s) * 0.5);
  }
  dispose() { try { skyState(this.ctx).clouds?.delete(this); } catch (e) {} for (const m of this.mats.values()) m.dispose?.(); }
}
const weatherCloud = mech('cloud_weather_cloud', 'Weather Cloud', 'A cloud platform with a WEATHER STATE you can change: vapour (fall through), puff (springy), heavy (solid; rains below and switches its channel on), ice (slippery) or charged (zaps whoever stands on it and powers its channel). Cloud Seeders, Silver Iodide Flares, fire, frost, lightning and channels move it between states.', [3.4, 1, 3.4],
  { tags: ['cloud', 'weather', 'state', 'platform', 'rain', 'ice', 'lightning', 'puzzle', 'signature'], tier: 1,
    props: { state: S('Starting state', CLOUD_STATES, 'puff', 'vapour / puff / heavy / ice / charged'), channel: C('Channel', '', 'On while it is heavy (raining) or charged'), setChannel: C('Set channel', '', 'While this channel is on it holds the Set state; off returns it to its start'), setTo: S('Set state', CLOUD_STATES, 'heavy', 'State held while the Set channel is on'), bounce: N('Puff bounce', 16, 6, 40, 1, 'Bounce power in the puff state'), wrap: B('Seeding wraps round', false, 'Seeding a charged cloud turns it back to vapour') } },
  (part, kit) => {
    const F = CK(kit); const g = kit.group(); const body = puff(kit, 3.4, 0.9, 3.4, F.m('cloud')); body.name = 'body'; g.add(body);
    const bolts = kit.group(); bolts.name = 'bolts'; for (let i = 0; i < 3; i++) { const b = boltMesh(kit, 0.9); const a = (i / 3) * TAU; b.position.set(Math.cos(a) * 1.1, 0.4, Math.sin(a) * 1.1); bolts.add(b); } g.add(bolts);
    const rain = kit.group(); rain.name = 'rain'; for (let i = 0; i < 14; i++) { const a = i * 2.4, r = 0.3 + (i % 4) * 0.3; const d = kit.box(0.03, 0.35, 0.03, F.t(0x9fd8ff, 0.7)); d.castShadow = false; d.position.set(Math.cos(a) * r, -0.4 - (i % 3) * 0.5, Math.sin(a) * r); rain.add(d); } g.add(rain);
    g.userData.refs = { body, bolts, rain }; bolts.visible = (part.props?.state ?? 'puff') === 'charged'; rain.visible = part.props?.state === 'heavy';
    const st = part.props?.state ?? 'puff'; if (st !== 'puff') body.traverse((o) => { if (o.isMesh) { o.material = kit.mat(STATE_LOOK[st]?.[0] ?? 0xffffff, STATE_LOOK[st]?.[1] < 1 ? { transparent: true, opacity: STATE_LOOK[st][1] } : undefined); } });
    return g;
  }, () => [box(3.1, 0.85, 3.1, [0, 0, 0], { tag: 'cloud' })], WeatherCloud);

// ------------------------------------------------------------------ cloud seeder
class Seeder extends Mech {
  constructor(part, ctx) { super(part, ctx); this.k = 0; this.barrel = this.refs.barrel; this.talkRange = 2.2; this.bubbleY = 2.2; }
  get prompt() { return 'Fire the seeder'; }
  interact() { this.fire(); }
  onHit() { this.fire(); }
  fire() {
    if (this.k > 0) return; this.k = 0.8; const r = num(this.part, 'range', 8); const to = str(this.part, 'to', 'next');
    const n = seedCloudsNear(this.ctx, this.world(0, 1.5, num(this.part, 'reach', 6)), r, to);
    this.sfx('cannon', { pitch: 1.6, volume: 0.6 }); this.burst('sparkle', this.world(0, 1.6, 0.9), { count: 20, color: 0xdfe8ff }); this.burst('ring', this.world(0, 1.5, num(this.part, 'reach', 6)), { color: 0xc8d8ff, size: r });
    if (!n && this.ctx.time > 1) toast(this.ctx, 'No cloud in range of the seeder');
  }
  step(dt, ctx) {
    if (this.k > 0) this.k -= dt; if (this.barrel) this.barrel.position.z = 0.5 - Math.max(0, this.k) * 0.3;
    const ch = str(this.part, 'channel', ''); if (ch) { const on = sig(ctx, ch); if (on && !this._on) this.fire(); this._on = on; }
    const P = num(this.part, 'period', 0); if (P > 0) { const n = Math.floor((ctx.time || 0) / P); if (this._n != null && n !== this._n) this.fire(); this._n = n; }
    if (!ch && !(P > 0)) linkInteract(this, ctx, dt, 'E: seed the clouds');
  }
  dispose() { unlinkInteract(this); }
}
const cloudSeeder = mech('cloud_cloud_seeder', 'Cloud Seeder', 'A copper seeding cannon. Interact, strike it, pulse its channel or give it a period: it fires a silver puff that moves every Weather Cloud in range one state on (vapour, puff, heavy, ice, charged), or straight to a chosen state.', [1.6, 2, 2],
  { tags: ['weather', 'cloud', 'seed', 'cannon', 'state', 'signature'], tier: 1,
    props: { to: S('Seeds to', ['next', 'prev', ...CLOUD_STATES], 'next', 'Next / previous state, or a fixed state'), range: N('Radius (m)', 8, 1, 40, 0.5, 'Clouds within this radius of the aim point change'), reach: N('Aim distance (m)', 6, 0, 40, 0.5, 'How far ahead (+Z) the puff bursts'), period: N('Fires every (s)', 0, 0, 60, 0.5, '0 = only on Interact, a hit or its channel'), channel: C('Fire channel', '', 'Fires when this channel switches on') } },
  (part, kit) => {
    const F = CK(kit); const g = kit.group(); g.add(kit.cyl(0.7, 0.8, 0.4, F.m('stormDark'), 14));
    const yoke = kit.box(0.2, 0.9, 0.2, F.m('copper')); yoke.position.set(0, 0.4, 0); g.add(yoke);
    const barrel = kit.group(); barrel.name = 'barrel'; barrel.position.set(0, 1.3, 0.5); g.add(barrel);
    const b = cylC(kit, 0.25, 0.35, 1.3, F.m('copper'), 14); b.rotation.x = Math.PI / 2 - 0.35; barrel.add(b);
    const mouth = torusC(kit, 0.3, 0.06, F.m('gold'), undefined, 14); mouth.position.set(0, 0.22, 0.6); mouth.rotation.x = -0.35; barrel.add(mouth);
    const tank = ball(kit, 0.42, F.t(0xdfe8ff, 0.75)); tank.position.set(0, 1.3, -0.5); g.add(tank);
    for (let i = 0; i < 5; i++) { const s = ball(kit, 0.08, F.m('light')); s.position.set(Math.sin(i * 2.1) * 0.2, 1.25 + (i % 3) * 0.1, -0.5 + Math.cos(i * 1.7) * 0.2); g.add(s); }
    g.userData.refs = { barrel }; return g;
  }, () => [cyl(0.8, 1.6)], Seeder);

// ------------------------------------------------------------------ pressure valve
class Valve extends Mech {
  constructor(part, ctx) { super(part, ctx); this.wheel = this.refs.wheel; this.needle = this.refs.needle; this.talkRange = 2; this.bubbleY = 2; this.cd = 0; this.spin = 0;
    const init = num(part, 'start', -1); if (init >= 0 && !skyState(ctx)._pressureInit) { skyState(ctx)._pressureInit = true; setPressure(ctx, init, str(part, 'var', 'pressure')); } }
  get prompt() { return 'Turn the valve'; }
  interact() { this.turn(); }
  onHit() { this.turn(); }
  turn() {
    if (this.cd > 0) return; this.cd = 0.4; const name = str(this.part, 'var', 'pressure'); const step = num(this.part, 'step', 0.25); const mode = str(this.part, 'mode', 'raise');
    const cur = pressureOf(this.ctx, name); let v = mode === 'lower' ? cur - step : mode === 'cycle' ? (cur + step > 1.001 ? 0 : cur + step) : cur + step;
    v = setPressure(this.ctx, v, name); this.spin += mode === 'lower' ? -1.6 : 1.6; this.sfx('switch', { pitch: 0.7 + v * 0.6 }); this.burst('smoke', this.world(0, 1.4, 0), { count: 5, color: 0xffffff });
    toast(this.ctx, `Pressure ${Math.round(v * 100)}%`); const ch = str(this.part, 'channel', ''); if (ch) setSig(this.ctx, ch, v >= 0.999);
  }
  step(dt, ctx) {
    if (this.cd > 0) this.cd -= dt; linkInteract(this, ctx, dt, 'E: turn the valve');
    if (this.wheel) this.wheel.rotation.z += (this.spin - this.wheel.rotation.z) * Math.min(1, dt * 6);
    if (this.needle) this.needle.rotation.z = 1.2 - pressureOf(ctx, str(this.part, 'var', 'pressure')) * 2.4;
  }
  dispose() { unlinkInteract(this); }
}
const pressureValve = mech('cloud_pressure_valve', 'Pressure Valve', 'A brass wheel valve with a gauge: Interact or strike it to raise (or lower, or cycle) the level PRESSURE by a step. Every Barometer Bobber and pressure-mode Weather Balloon in the level follows the gauge: one knob that moves a whole level up and down. Rules can read and set the same variable.', [1.2, 1.8, 0.8],
  { tags: ['pressure', 'valve', 'variable', 'switch', 'barometer', 'signature'], tier: 1,
    props: { mode: S('Turning does', ['raise', 'lower', 'cycle'], 'raise', 'Raise / lower by a step, or cycle 0 to 1 and back to 0'), step: N('Step', 0.25, 0.05, 1, 0.05, 'Pressure change per turn (pressure runs 0 to 1)'), start: N('Start pressure', -1, -1, 1, 0.05, 'Sets the pressure when the level starts (-1 = leave it)'), var: T('Variable', 'pressure', 'Level variable it drives'), channel: C('Full channel', '', 'On while the pressure is at 100%') } },
  (part, kit) => {
    const F = CK(kit); const g = kit.group(); g.add(kit.box(0.3, 1.2, 0.3, F.m('copperDark')));
    const pipe = cylC(kit, 0.12, 0.12, 1.2, F.m('copper'), 10); pipe.rotation.z = Math.PI / 2; pipe.position.y = 0.25; g.add(pipe);
    const wheel = kit.group(); wheel.name = 'wheel'; wheel.position.set(0, 1.2, 0.25); g.add(wheel);
    const rim = torusC(kit, 0.42, 0.05, F.m('cadet'), undefined, 20); wheel.add(rim); for (let i = 0; i < 4; i++) { const s = kit.box(0.84, 0.05, 0.05, F.m('cadet')); s.geometry.translate(0, -0.025, 0); s.rotation.z = (i / 4) * Math.PI; wheel.add(s); }
    const gauge = cylC(kit, 0.3, 0.3, 0.08, F.m('gold'), 18); gauge.rotation.x = Math.PI / 2; gauge.position.set(0, 1.7, 0.05); g.add(gauge);
    const face = cylC(kit, 0.25, 0.25, 0.09, F.m('canvas'), 18); face.rotation.x = Math.PI / 2; face.position.set(0, 1.7, 0.06); g.add(face);
    const needle = kit.group(); needle.name = 'needle'; needle.position.set(0, 1.7, 0.12); g.add(needle); const nd = kit.box(0.03, 0.22, 0.02, F.m('cadet')); nd.position.y = 0.1; needle.add(nd);
    g.userData.refs = { wheel, needle }; return g;
  }, () => [box(0.6, 1.4, 0.6)], Valve);

// ------------------------------------------------------------------ altitude band
const BANDS = { thin: { label: 'Thin air', color: 0xcfe8ff, grav: 0.55 }, deck: { label: 'Cloud deck', color: 0xffffff, grav: 1 }, under: { label: 'Undercloud', color: 0x7a8aa0, grav: 1.15 } };
class Band extends Mech {
  constructor(part, ctx) { super(part, ctx); this.kind = BANDS[str(part, 'band', 'thin')] ? str(part, 'band', 'thin') : 'thin'; this.inside = false; this.mod = null; }
  contains(p) { const H = num(this.part, 'thickness', 10), W = num(this.part, 'width', 64) / 2; const dx = Math.abs(p.x - this.pos.x), dz = Math.abs(p.z - this.pos.z); return dx <= W && dz <= W && p.y >= this.pos.y && p.y <= this.pos.y + H; }
  step(dt, ctx) {
    const p = this.player; if (!p?.pos) return; const ins = this.contains(p.pos);
    if (ins !== this.inside) {
      this.inside = ins; const S0 = skyState(ctx); S0.band = ins ? this.kind : (S0.band === this.kind ? null : S0.band);
      if (ins) {
        const g = num(this.part, 'gravity', BANDS[this.kind].grav); const jump = num(this.part, 'jump', 1);
        this.mod = (t) => { t.gravityUp *= g; t.gravityDown *= g; t.longJumpGravity *= g; if (jump !== 1 && t.jumpSpeed) t.jumpSpeed *= jump; };
        try { p.tuningMods?.add(this.mod); } catch (e) {}
        if (this.kind === 'under') { try { ctx.weather?.setRain?.(true); } catch (e) {} }
        if (str(this.part, 'message', '')) toast(ctx, str(this.part, 'message', ''));
        try { ctx.events?.emit?.('cloudBand', { band: this.kind, inside: true }); } catch (e) {}
      } else this.release(ctx);
    }
    if (ins && this.kind === 'thin' && p.grounded) p._cloudFlaps = 3; // thin air refills wing flaps on any landing
    if (ins && this.kind === 'deck') S0deck(ctx, dt);
  }
  release(ctx) { const p = this.player; if (this.mod) { try { p?.tuningMods?.delete(this.mod); } catch (e) {} this.mod = null; } if (this.kind === 'under') { try { ctx.weather?.setRain?.(false); } catch (e) {} } try { ctx.events?.emit?.('cloudBand', { band: this.kind, inside: false }); } catch (e) {} }
  dispose() { this.release(this.ctx); }
}
function S0deck(ctx, dt) { const S0 = skyState(ctx); S0.tailwindT = Math.max(S0.tailwindT || 0, 0.2); } // lanes run 35% faster on the cloud deck
const altitudeBand = mech('cloud_altitude_band', 'Altitude Band', 'A level-wide height layer: THIN AIR (floaty, low-gravity jumps; landing refills Wing Pack flaps), CLOUD DECK (Wind Lanes run faster) or UNDERCLOUD (rain and heavier falls). Stack bands to give a sky level altitude. The faint edge sheet shows where the layer starts.', [8, 10, 8],
  { tags: ['altitude', 'layer', 'zone', 'gravity', 'thin air', 'weather', 'signature'], tier: 1, scaleMode: 'none',
    props: { band: S('Band', Object.keys(BANDS), 'thin', 'thin = low gravity, deck = faster lanes, under = rain and heavy'), width: N('Width (m)', 64, 8, 512, 4, 'Square footprint of the layer'), thickness: N('Thickness (m)', 10, 1, 200, 1, 'Height of the layer above the part'), gravity: N('Gravity x', 0.55, 0.2, 2, 0.05, 'Gravity multiplier inside (thin air default 0.55)'), jump: N('Jump x', 1, 0.5, 2, 0.05, 'Jump speed multiplier inside'), message: T('Message', '', 'Toast shown when you enter (empty = none)') } },
  (part, kit) => {
    const F = CK(kit); const g = kit.group(); const W = num(part, 'width', 64), b = BANDS[part.props?.band] || BANDS.thin;
    const m = kit.mat(b.color, { transparent: true, opacity: 0.12, depthWrite: false, side: THREE.DoubleSide }); const pl = new THREE.Mesh(new THREE.PlaneGeometry(W, W).rotateX(-Math.PI / 2), m); pl.position.y = 0.02; pl.castShadow = false; pl.receiveShadow = false; g.add(pl);
    const post = kit.cyl(0.08, 0.08, 1.2, F.m('copper'), 6); g.add(post); const flag = kit.box(0.6, 0.35, 0.03, kit.mat(b.color)); flag.position.set(0.3, 1.0, 0); g.add(flag);
    return g;
  }, () => [], Band);

// ------------------------------------------------------------------ skyway junction
const CLASS_SPEED = { breeze: 8, gale: 13, jetstream: 20 };
class Junction extends Mech {
  constructor(part, ctx) {
    super(part, ctx); this.outs = String(str(part, 'outlets', '-60,0,60')).split(/[ ,]+/).map(Number).filter(Number.isFinite).slice(0, 4); if (!this.outs.length) this.outs = [0];
    this.sel = clamp(Math.round(num(part, 'start', 0)), 0, this.outs.length - 1); this.arrows = this.refs.arrows; this.talkRange = 3; this.bubbleY = 2.5; this.cd = 0; this.flung = new WeakMap();
  }
  get prompt() { return 'Switch the outlet'; }
  interact() { this.switchTo(this.sel + 1); }
  switchTo(i) { this.sel = mod(i, this.outs.length); this.sfx('switch', { pitch: 1.3 }); toast(this.ctx, 'Skyway outlet ' + (this.sel + 1) + ' of ' + this.outs.length); }
  step(dt, ctx) {
    const vch = str(this.part, 'vaneChannel', ''); if (vch) { const k = skyState(ctx).vanes.get(vch); if (k != null) { const i = clamp(Math.round(k + (this.outs.length - 1) / 2), 0, this.outs.length - 1); if (i !== this.sel) this.sel = i; } }
    else linkInteract(this, ctx, dt, 'E: switch outlet');
    const sp = CLASS_SPEED[str(this.part, 'speed', 'gale')] || 13; const R = num(this.part, 'radius', 2);
    // the ring flings: the hero, light props, enemies that fly (anything with vel and no heavy flag)
    const a = this.yaw + (this.outs[this.sel] * Math.PI) / 180, fx = Math.sin(a), fz = Math.cos(a);
    const p = this.player;
    if (p?.pos && p.vel && !p.dead) { const d = Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z), dy = p.pos.y - this.pos.y; if (d < R && dy > -0.5 && dy < 2.5) { if ((this.flung.get(p) || 0) < (ctx.time || 0)) { this.flung.set(p, (ctx.time || 0) + 0.6); this.sfx('whoosh', { pitch: 1.4 }); this.burst('ring', this.world(0, 1, 0), { color: 0xbfeeff, size: R }); } p.vel.x = fx * sp; p.vel.z = fz * sp; p.vel.y = Math.max(p.vel.y, num(this.part, 'lift', 4)); try { p.airborneFromLauncher = true; } catch (e) {} } }
    for (const e of ctx.world?.entitiesInRadius?.(this.pos, R, (e) => e !== p && e.body?.vel && !e.heavy && !e.isBoss && (e.isProp || e.windborne)) || []) { e.body.vel.x = fx * sp * 0.8; e.body.vel.z = fz * sp * 0.8; }
    if (this.arrows) this.arrows.children.forEach((o, i) => { const on = i === this.sel; o.scale.setScalar(on ? 1.15 + Math.sin(this.t * 8) * 0.08 : 0.8); o.children.forEach((c) => { if (c.material?.emissiveIntensity != null) c.material.emissiveIntensity = on ? 1 : 0.05; }); });
  }
  dispose() { unlinkInteract(this); }
}
const skywayJunction = mech('cloud_skyway_junction', 'Skyway Junction', 'A copper switchyard ring where wind lanes meet. Anything that enters the ring (you, gliders, light props, wind-borne foes) is flung out along the CHOSEN outlet at lane speed. Interact to switch outlets, or give it a Vane channel so Wind Vanes and Weathercocks route it: build skyway networks like railways.', [4.4, 1.6, 4.4],
  { tags: ['wind', 'lane', 'junction', 'switch', 'route', 'skyway', 'launcher', 'signature'], tier: 1,
    props: { outlets: T('Outlet headings (deg)', '-60,0,60', 'Up to 4 headings relative to its facing'), start: N('Start outlet', 0, 0, 3, 1, 'Index of the outlet chosen at start (0 = first)'), speed: S('Speed class', Object.keys(CLASS_SPEED), 'gale', 'breeze 8 / gale 13 / jetstream 20 m/s'), lift: N('Lift (m/s)', 4, 0, 20, 0.5, 'Upward kick as you leave'), radius: N('Ring radius (m)', 2, 1, 8, 0.25, 'How big the catching ring is'), vaneChannel: T('Vane channel', '', 'Vanes on this channel pick the outlet: left = first, right = last (empty = Interact)') } },
  (part, kit) => {
    const F = CK(kit); const g = kit.group(); const R = num(part, 'radius', 2);
    const ring = torusC(kit, R, 0.12, F.m('copper'), undefined, 32); ring.rotation.x = Math.PI / 2; ring.position.y = 0.4; g.add(ring);
    const disc = kit.cyl(R * 0.4, R * 0.45, 0.3, F.m('stormDark'), 16); g.add(disc); const hub = ball(kit, 0.35, F.g('glow', 0.8)); hub.position.y = 0.55; g.add(hub);
    const arrows = kit.group(); arrows.name = 'arrows'; g.add(arrows);
    for (const d of String(part.props?.outlets ?? '-60,0,60').split(/[ ,]+/).map(Number).filter(Number.isFinite).slice(0, 4)) { const a = (d * Math.PI) / 180; const o = kit.group(); o.position.set(Math.sin(a) * (R + 0.2), 0.45, Math.cos(a) * (R + 0.2)); o.rotation.y = a; const c = coneC(kit, 0.28, 0.6, F.g('glow', 0.3), 6); c.rotation.x = Math.PI / 2; o.add(c); arrows.add(o); }
    g.userData.fitSolids = 'replace'; g.userData.refs = { arrows }; return g;
  }, () => [cyl(0.9, 0.3)], Junction);

// ------------------------------------------------------------------ convoy sloop
class Sloop extends Mech {
  constructor(part, ctx) { super(part, ctx); this.prop = this.refs.prop; this.flag = this.refs.flag; this.T0 = 0; this.clockT = 0; this.path = null; this.docked = false; }
  ensurePath(ctx) {
    if (this.path) return this.path; const tr = str(this.part, 'track', '');
    if (tr) for (const e of ctx.world?.entities || []) { if (e?.part?.type !== 'path_track' || (e.part.props?.name ?? e.name) !== tr) continue; if (e.path?.at) { this.path = e.path; break; } const tp = e.part.props?.pts; if (Array.isArray(tp) && tp.length > 1) { this.path = makePath({ pts: tp.map((p) => [e.pos.x + (+p[0] || 0), e.pos.y + (+p[1] || 0), e.pos.z + (+p[2] || 0)]), closed: !!e.part.props?.closed, curve: e.part.props?.curve || 'smooth' }); break; } }
    if (!this.path) { const R = num(this.part, 'radius', 20), n = 48, pts = []; for (let i = 0; i < n; i++) { const a = (i / n) * TAU; const lx = Math.sin(a) * R, lz = -Math.cos(a) * R + R; pts.push([this.home.x + lx * Math.cos(this.yaw0) + lz * Math.sin(this.yaw0), this.home.y, this.home.z - lx * Math.sin(this.yaw0) + lz * Math.cos(this.yaw0)]); } this.path = makePath({ pts, closed: true }); }
    return this.path;
  }
  step(dt, ctx) {
    const P = this.ensurePath(ctx); const sp = num(this.part, 'speed', 4); const dock = str(this.part, 'dockChannel', '');
    this.docked = dock ? sig(ctx, dock) : false;
    if (!this.docked) this.clockT += dt;
    const L = Math.max(1, P.length); const s0 = num(this.part, 'slot', 0) * L; const s = P.closed ? mod(s0 + sp * this.clockT, L) : (() => { const m = mod(s0 + sp * this.clockT, 2 * L); return m <= L ? m : 2 * L - m; })();
    const q = P.at(s, _v); const t = P.tangentAt(s, _w); const back = !P.closed && mod(s0 + sp * this.clockT, 2 * L) > L;
    const yaw = Math.atan2(back ? -t.x : t.x, back ? -t.z : t.z);
    const bob = Math.sin(this.t * 1.3 + s0) * 0.08;
    this.setPose(new THREE.Vector3(q.x, q.y + bob, q.z), yaw);
    if (this.prop) this.prop.rotation.z += dt * (this.docked ? 2 : 14);
    if (this.flag) this.flag.rotation.y = Math.sin(this.t * 3) * 0.25;
  }
}
const SLOT_COLORS = [0xd8342c, 0xf2c14e, 0x3fc0b0, 0x8a5ad8];
const convoySloop = mech('cloud_convoy_sloop', 'Convoy Sloop', 'A small airship with a walkable deck that sails a route: a named Path Track, or a circle starting here. Give several sloops the same route and different Slots (0, 0.25, 0.5...) and they fly as a CONVOY in formation, carrying you as you hop deck to deck. A Dock channel holds the whole ship still.', [3.4, 5.2, 8],
  { tags: ['airship', 'ship', 'convoy', 'platform', 'moving', 'route', 'formation', 'signature'], tier: 1, scaleMode: 'none',
    props: { track: T('Track name', '', 'Path Track to sail (empty = a circle starting here)'), radius: N('Circle radius (m)', 20, 4, 200, 1, 'Circle size when there is no track'), speed: N('Speed (m/s)', 4, 0.5, 20, 0.25, 'Sailing speed'), slot: N('Formation slot', 0, 0, 1, 0.05, 'Where on the route it sails (0 to 1 of the route length): spread a convoy out'), flag: S('Pennant', ['red', 'gold', 'teal', 'violet'], 'red', 'Pennant colour (tells convoy ships apart)'), dockChannel: C('Dock channel', '', 'While this channel is on the ship holds still') } },
  (part, kit) => {
    const F = CK(kit); const g = kit.group(); const hull = hullMesh(kit, 7, 2.8, 1.4); g.add(hull);
    const rl = railing(kit, 5.6, 0.7); rl.rotation.y = Math.PI / 2; rl.position.set(1.3, 1.4, 0); g.add(rl); const rr = railing(kit, 5.6, 0.7); rr.rotation.y = Math.PI / 2; rr.position.set(-1.3, 1.4, 0); g.add(rr);
    const mast = kit.cyl(0.1, 0.12, 3.8, F.m('woodDark'), 8); mast.position.set(0, 1.4, 0.4); g.add(mast);
    const sl = sail(kit, 2.2, 2.2, 'canvas', 'sky'); sl.position.set(0, 2.2, 0.5); sl.userData.passable = 'loose sailcloth'; g.add(sl);
    const bal = balloon(kit, 1.1, 'canvas', 'sky', 1, true); bal.scale.set(1, 1, 2.2); bal.position.set(0, 3.0, -1.6); g.add(bal);
    const prop = propeller(kit, 0.9, 3); prop.position.set(0, 1.0, -3.7); g.add(prop);
    const flag = kit.group(); flag.position.set(0, 5.2, 0.4); g.add(flag); const fl = kit.box(0.04, 0.4, 0.8, kit.mat(SLOT_COLORS[['red', 'gold', 'teal', 'violet'].indexOf(part.props?.flag ?? 'red')] ?? SLOT_COLORS[0])); fl.position.z = -0.4; flag.add(fl);
    g.userData.fitSolids = 'replace'; g.userData.refs = { prop, flag }; return g;
  }, () => [box(2.7, 1.4, 6, [0, 0, 0])], Sloop);

export const SKYWAY = [weatherCloud, cloudSeeder, pressureValve, altitudeBand, skywayJunction, convoySloop];
