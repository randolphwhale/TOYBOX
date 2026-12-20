// W3 world FX parts (Clockwork Sky / Weather / Tide). Shown under franchise 'meadow'.
// sky_controller (sets clock / weather / tide for the level), weather_machine (switches weather by channel), weather_zone
// (walk-in weather area), rain_cloud (bouncy drifting cloud that rains), snow_machine, fog_machine, sun_dial (stand on it:
// skip to the next time of day), moon_altar (glows + channel at night; touch to swap day/night), lightning_rod (storm
// target -> channel), rainbow_bridge (solid rainbow that appears after rain / by channel), tide_gauge (shows the tide,
// channel at high water), floating_buoy + floating_raft (ride any water / the tide), campfire (warms in snow, rest to
// heal, rain douses it), night_lamp (lights up at dusk), wind_vane, firefly_swarm (night only), sunflower (tracks the sun),
// day_night_door (open by day or by night).
import * as THREE from 'three';
import { Mech, num, bool, str, burst, sfx } from '../../parts/mech_util.js';
import { box, cyl, sensor, surface } from '../../collision/shapes.js';

const KINDS = ['clear', 'rain', 'snow', 'wind', 'fog', 'storm'];
const CHS = ['none', 'A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
const chOf = (part, k = 'channel', d = 'none') => { const v = part?.props?.[k]; const c = typeof v === 'string' && v ? v : d; return c === 'none' ? '' : c; };
const chProp = (d = 'A', label = 'Channel') => ({ type: 'select', label, options: CHS, default: d });
const _v = new THREE.Vector3(), _w = new THREE.Vector3();
const nightK = (ctx) => { const c = ctx.clock; if (!c) return 0; if (c.active) return c.night; const n = ctx.worldRef?.deps?.env?.clockInfo?.().night; return Number.isFinite(n) ? n : c.night; };
const lampsOn = (ctx) => nightK(ctx) > 0.45;
const sunDir = (ctx, out) => { const c = ctx.clock; const h = c?.active ? c.hours : 12; const th = ((h - 6) / 12) * Math.PI; return out.set(Math.cos(th) * 0.85, Math.sin(th), 0.32).normalize(); };
const setVis = (o, v) => { if (o && o.visible !== v) o.visible = v; };
const swapMat = (o, m) => { if (!o) return; o.traverse((x) => { if (x.isMesh && x.material !== m) x.material = m; }); };
const glowMat = (kit, c) => kit.mat(c, { emissive: c, emissiveIntensity: 1 });

// ------------------------------------------------------------------ sky controller
class SkyController extends Mech {
  constructor(part, ctx) {
    super(part, ctx);
    if (bool(part, 'hideInPlay', true)) this.object3D.visible = false;
    try {
      if (bool(part, 'clock', true)) ctx.clock?.configure({ start: num(part, 'start', 8), speed: num(part, 'speed', 1) });
      const k = str(part, 'weather', 'level', ['level', ...KINDS]);
      if (k !== 'level' && ctx.weather) { ctx.weather.levelKind = k; ctx.weather.levelIntensity = num(part, 'intensity', 1); ctx.weather.set(k, { intensity: num(part, 'intensity', 1), windDir: num(part, 'windDir', 60), cold: bool(part, 'cold', false), instant: true }); }
      else if (ctx.weather) {
        const w=ctx.weather;
        const windDir=num(part,'windDir',w.windDir),cold=w.cold||bool(part,'cold',false);
        if(windDir!==w.windDir||cold!==w.cold)w.set(w.kind,{intensity:w.intensity,windDir,cold,instant:true});
      }
      if (bool(part, 'tide', false)) ctx.tide?.configure({ low: num(part, 'tideLow', -2), high: num(part, 'tideHigh', 2), period: num(part, 'tidePeriod', 60), channel: chOf(part, 'tideChannel') });
    } catch (e) { console.error('[sky_controller]', e); }
  }
  step(dt, ctx) { const r = this.refs; if (!r.orbit || !this.object3D.visible) return; const c = ctx.clock; r.orbit.rotation.z = c?.active ? -((c.hours - 6) / 24) * Math.PI * 2 : this.t * 0.3; }
}
export const skyController = {
  id: 'sky_controller', category: 'contraptions', label: 'Sky Controller', tier: 0, tags: ['sky', 'clock', 'time', 'weather', 'tide', 'day', 'night', 'settings'],
  description: 'Level sky settings as a part: day/night cycle (start hour + speed), weather (rain, snow, wind, fog, storm) and a level-wide tide. Hidden in play.',
  size: [1.6, 2, 1.6], scaleMode: 'none',
  props: {
    clock: { type: 'bool', label: 'Day / night cycle', default: true },
    start: { type: 'number', label: 'Start hour (0-24)', default: 8, min: 0, max: 24, step: 0.5 },
    speed: { type: 'number', label: 'Speed (1 = 4 min day, 0 = frozen)', default: 1, min: 0, max: 20, step: 0.25 },
    weather: { type: 'select', label: 'Weather', options: ['level', ...KINDS], default: 'level' },
    intensity: { type: 'number', label: 'Weather intensity', default: 1, min: 0.1, max: 1, step: 0.1 },
    windDir: { type: 'number', label: 'Wind direction (deg)', default: 60, min: 0, max: 359, step: 15 },
    cold: { type: 'bool', label: 'Freezing (snow drains warmth)', default: false },
    tide: { type: 'bool', label: 'Level-wide tide', default: false },
    tideLow: { type: 'number', label: 'Tide low (y)', default: -2, min: -40, max: 60, step: 0.5 },
    tideHigh: { type: 'number', label: 'Tide high (y)', default: 2, min: -40, max: 80, step: 0.5 },
    tidePeriod: { type: 'number', label: 'Tide period (s)', default: 60, min: 6, max: 600, step: 2 },
    tideChannel: chProp('none', 'Channel forces high tide'),
    hideInPlay: { type: 'bool', label: 'Hide in play', default: true },
  },
  buildMesh: (part, kit) => {
    const g = kit.group();
    g.add(kit.cyl(0.7, 0.8, 0.3, 0xb08040, 20), kit.at(kit.cyl(0.12, 0.16, 0.8, 0xd8a84a, 12), 0, 0.3));
    const orbit = kit.group(); orbit.position.y = 1.25; g.add(orbit);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.035, 8, 40), kit.mat(0xd8a84a)); orbit.add(ring);
    const sun = kit.sphere(0.17, 0xffd23f, { emissive: 0xffa020 }); sun.position.set(0.55, -0.17, 0); orbit.add(sun);
    const moon = kit.sphere(0.13, 0xe8f0ff, { emissive: 0x6a7ab0 }); moon.position.set(-0.55, -0.13, 0); orbit.add(moon);
    const globe = kit.sphere(0.24, 0x4d8dff); globe.position.y = 1.01; g.add(globe);
    const cl = kit.cloud ? kit.cloud(0.35, 'cloud') : kit.sphere(0.2, 'cloud'); cl.position.set(0.2, 1.2, 0.1); g.add(cl);
    g.userData.refs = { orbit };
    return g;
  },
  create: (part, ctx) => new SkyController(part, ctx),
};

// ------------------------------------------------------------------ weather machine (channel switches weather)
class WeatherMachine extends Mech {
  constructor(part, ctx) { super(part, ctx); this.ch = chOf(part, 'channel', 'A'); this.on = false; this.spin = 0; }
  _apply(on,quiet=false) {
    this.on=on;this.commanded=true;
    const w=this.ctx.weather;if(!w||this.inactive)return;
    const k = on ? str(this.part, 'onKind', 'storm', KINDS) : str(this.part, 'offKind', 'level', ['level', ...KINDS]);
    const opts={intensity:num(this.part,'intensity',1)};
    if(w.setMachine)w.setMachine(this,k,opts);
    else if(k==='level')w.set(w.levelKind || 'clear',{intensity:w.levelIntensity??1});
    else w.set(k,opts);
    if(!quiet){this.sfx('switch');this.burst(on?'shock':'poof',this.world(0,2.6,0),{count:8})}
    const r = this.refs; swapMat(r.lamp, on ? r.onM : r.offM);
  }
  onSignal(ch, on) { if (this.ch && ch === this.ch) this._apply(on); }
  onActiveChange(active) {
    if(!active)this.ctx.weather?.setMachine?.(this,'level');
    else if(this.commanded)this._apply(this.on,true);
  }
  dispose() { this.ctx.weather?.setMachine?.(this,'level'); }
  step(dt, ctx) {
    if(!this.seeded){
      this.seeded=true;
      if(this.ch&&!this.commanded&&ctx.signals?.get?.(this.ch))this._apply(true,true);
    }
    const r = this.refs; const w = ctx.weather; const ws = w ? w.windVec.length() : 1;
    this.spin += dt * (2 + ws * 1.5 + (this.on ? 6 : 0)); if (r.cups) r.cups.rotation.y = this.spin;
    if (r.dish) r.dish.rotation.y = Math.sin(this.t * 0.6) * 0.8;
  }
}
export const weatherMachine = {
  id: 'weather_machine', category: 'contraptions', label: 'Weather Machine', tier: 1, tags: ['weather', 'storm', 'rain', 'snow', 'machine', 'switch', 'signal'],
  description: 'Switches the level weather when its channel turns on (and back when it turns off). Wire a lever or button to it.',
  size: [2, 3, 2], scaleMode: 'uniform',
  props: { channel: chProp('A'), onKind: { type: 'select', label: 'Weather when ON', options: KINDS, default: 'storm' }, offKind: { type: 'select', label: 'Weather when OFF', options: ['level', ...KINDS], default: 'level' }, intensity: { type: 'number', label: 'Intensity', default: 1, min: 0.1, max: 1, step: 0.1 } },
  buildMesh: (part, kit) => {
    const g = kit.group();
    g.add(kit.roundedBox(1.8, 1.1, 1.6, 0.18, 0x5a7ab0), kit.at(kit.roundedBox(1.5, 0.12, 1.3, 0.05, 0xd8e2f0), 0, 1.1));
    for (let i = 0; i < 3; i++) g.add(kit.at(kit.cyl(0.09, 0.09, 0.06, [0xff4d4d, 0xffd23f, 0x52d06a][i], 12), -0.5 + i * 0.25, 0.75, 0.8, 0, Math.PI / 2));
    const offM = kit.mat(0x4a5060), onM = glowMat(kit, 0x7df0ff);
    const lamp = kit.sphere(0.16, 0x4a5060); lamp.material = offM; lamp.position.set(0.55, 1.18, 0.4); g.add(lamp);
    g.add(kit.at(kit.cyl(0.07, 0.09, 1.5, 'metal', 10), -0.3, 1.2, -0.2));
    const cups = kit.group(); cups.position.set(-0.3, 2.7, -0.2); g.add(cups);
    for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2; const arm = kit.box(0.5, 0.04, 0.04, 'metal'); arm.position.set(Math.cos(a) * 0.25, 0, Math.sin(a) * 0.25); arm.rotation.y = -a; cups.add(arm); const c = kit.sphere(0.1, 0xff9a2e); c.position.set(Math.cos(a) * 0.5, -0.08, Math.sin(a) * 0.5); cups.add(c); }
    const dish = kit.group(); dish.position.set(0.45, 1.2, -0.35); g.add(dish);
    const d = kit.cyl(0.42, 0.12, 0.16, 0xe8eef6, 20); d.rotation.x = -0.9; d.position.y = 0.35; dish.add(d, kit.cyl(0.05, 0.05, 0.4, 'metal', 8));
    g.userData.refs = { cups, dish, lamp, onM, offM };
    return g;
  },
  colliders: () => [box(1.8, 1.2, 1.6)],
  create: (part, ctx) => new WeatherMachine(part, ctx),
};

// ------------------------------------------------------------------ weather zone (walk-in area)
class WeatherZone extends Mech {
  constructor(part, ctx) { super(part, ctx); this.object3D.visible = false; this.tok = null; this.lastT = -1; }
  onContact(player, c) { if (c.kind !== 'overlap') return; this.lastT = this.t; if (this.tok == null && this.ctx.weather) this.tok = this.ctx.weather.push(str(this.part, 'kind', 'snow', KINDS), { intensity: num(this.part, 'intensity', 1) }); }
  step() { if (this.tok != null && this.t - this.lastT > 0.15) this.dispose(); }
  onActiveChange(active) { if(!active)this.dispose(); }
  dispose() { if (this.tok != null) { try { this.ctx.weather?.pop(this.tok); } catch (e) {} this.tok = null; } }
}
export const weatherZone = {
  id: 'weather_zone', category: 'contraptions', label: 'Weather Zone', tier: 0, tags: ['weather', 'zone', 'area', 'trigger', 'snow', 'rain', 'fog'],
  description: 'Invisible area: the weather changes while the player is inside (snowy cave, foggy swamp, stormy peak). Scale it to fit.',
  size: [8, 5, 8], scaleMode: 'xyz',
  props: { kind: { type: 'select', label: 'Weather inside', options: KINDS, default: 'snow' }, intensity: { type: 'number', label: 'Intensity', default: 1, min: 0.1, max: 1, step: 0.1 } },
  buildMesh: (part, kit) => {
    const g = kit.group();
    const b = new THREE.Mesh(new THREE.BoxGeometry(8, 5, 8).translate(0, 2.5, 0), kit.mat(0x9fd8ff, { transparent: true, opacity: 0.16 })); b.castShadow = false; g.add(b);
    const e = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(8, 5, 8).translate(0, 2.5, 0)), new THREE.LineBasicMaterial({ color: 0x6fc0ff })); g.add(e);
    const cl = kit.cloud ? kit.cloud(0.8, 'cloud') : kit.sphere(0.6, 'cloud'); cl.position.y = 5.1; g.add(cl);
    return g;
  },
  colliders: () => [sensor(8, 5, 8)],
  create: (part, ctx) => new WeatherZone(part, ctx),
};

// ------------------------------------------------------------------ rain cloud (bouncy platform that rains below)
let rainTex = null;
const rainTexture = (kit) => { if (rainTex !== null) return rainTex; const t = kit.tex('streaks'); rainTex = t ? t.clone() : false; if (rainTex) { rainTex.needsUpdate = true; rainTex.repeat.set(3, 1); } return rainTex; };
class RainCloud extends Mech {
  constructor(part, ctx) { super(part, ctx); this.isRain = true; this.rainR = 1.8 * this.scale.x; this.drift = num(part, 'drift', 4); this.speed = num(part, 'speed', 0.6); this.acc = 0; this.ch = chOf(part, 'channel', 'none'); this.raining = !this.ch; }
  onSignal(ch, on) { if (this.ch && ch === this.ch) this.raining = on; }
  step(dt, ctx) {
    if (this.drift > 0) { const x = Math.sin(this.t * this.speed) * this.drift; this.pos.set(this.home.x + Math.cos(this.yaw0) * x, this.home.y + Math.sin(this.t * 1.3) * 0.15, this.home.z - Math.sin(this.yaw0) * x); }
    const r = this.refs; setVis(r.rain, this.raining);
    if (rainTex) rainTex.offset.y = (ctx.time * 2.2) % 1;
    if (this.raining && ctx.player && this.pos.distanceToSquared(ctx.player.pos) < 900) {
      this.acc += dt * 8;
      while (this.acc >= 1) { this.acc -= 1; const a = Math.random() * 6.283, rr = Math.random() * this.rainR; const x = this.pos.x + Math.cos(a) * rr, z = this.pos.z + Math.sin(a) * rr; try { const g = ctx.world.groundAt(x, z, this.pos.y - 0.5, 30); if (g) burst(ctx, 'raindrop', _v.set(x, g.y + 0.03, z)); } catch (e) {} }
    }
  }
  onContact(player, c) { if (c.kind === 'ground') this.burst('poof', this.world(0, 1, 0), { count: 3, size: 0.6 }); }
}
export const rainCloud = {
  id: 'rain_cloud', category: 'land', label: 'Rain Cloud', tier: 1, tags: ['cloud', 'rain', 'weather', 'bouncy', 'platform', 'water'],
  description: 'A grumpy little cloud that drifts back and forth raining underneath. Bounce on top! Douses campfires below. Optional channel = rain only while on.',
  size: [4, 1.6, 3], scaleMode: 'uniform',
  props: { drift: { type: 'number', label: 'Drift distance', default: 4, min: 0, max: 20, step: 0.5 }, speed: { type: 'number', label: 'Drift speed', default: 0.6, min: 0.1, max: 3, step: 0.1 }, channel: chProp('none', 'Rain only while channel on') },
  buildMesh: (part, kit) => {
    const g = kit.group(); const cm = kit.mat(0xdfe6f0, { emissive: 0x30343c });
    const puffs = [[0, 0.6, 0, 0.9], [-1.1, 0.45, 0.1, 0.65], [1.1, 0.5, -0.1, 0.7], [0.4, 0.95, 0.3, 0.6], [-0.5, 0.9, -0.3, 0.55]];
    for (const [x, y, z, r] of puffs) { const p = kit.sphere(r, 0xdfe6f0); p.material = cm; p.position.set(x, y - r, z); p.scale.y = 0.8; g.add(p); }
    const flat = kit.blob(1.0, 0xc8d0dc, undefined, 1.8, 0.35, 1.2); flat.position.y = 0.0; g.add(flat);
    const eyes = kit.eyes(0.12, 0.2); eyes.position.set(0, 0.55, 0.85); g.add(eyes);
    const tx = rainTexture(kit);
    const rain = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.8, 6, 16, 1, true).translate(0, -3, 0), new THREE.MeshBasicMaterial({ color: 0xbfe0ff, map: tx || null, transparent: true, opacity: 0.38, depthWrite: false, side: THREE.DoubleSide }));
    rain.castShadow = false; g.add(rain);
    g.userData.refs = { rain };
    return g;
  },
  colliders: () => [box(3.2, 0.8, 2.2, [0, 0.4, 0], { bouncy: 15 })],
  create: (part, ctx) => new RainCloud(part, ctx),
};

// ------------------------------------------------------------------ snow / fog machines
class AtmoMachine extends Mech {
  constructor(part, ctx, kind) { super(part, ctx); this.kind = kind; this.ch = chOf(part, 'channel', 'none'); this.on = !this.ch; this.tok = null; this.acc = 0; this.global = bool(part, 'global', true); }
  onSignal(ch,on) {
    if(this.ch&&ch===this.ch){this.on=on;this.seeded=true;this._weather()}
  }
  _weather() {
    if(!this.global||!this.ctx.weather)return;
    if(!this.on||this.inactive)this.dispose();
    else if(this.tok==null)this.tok=this.ctx.weather.push(this.kind,{intensity:num(this.part,'intensity',1)});
  }
  onActiveChange(active) { if(!active)this.dispose();else this._weather(); }
  step(dt, ctx) {
    if(!this.seeded){
      this.seeded=true;
      if(this.ch)this.on=!!ctx.signals?.get?.(this.ch);
      this._weather();
    }
    const r = this.refs; if (r.fan) r.fan.rotation.z += dt * (this.on ? 14 : 1);
    if (this.on && ctx.player && this.pos.distanceToSquared(ctx.player.pos) < 1600) {
      this.acc += dt * (this.kind === 'snow' ? 6 : 3);
      while (this.acc >= 1) { this.acc -= 1; const p = this.world(0, this.kind === 'snow' ? 1.3 : 1.6, this.kind === 'snow' ? 1.2 : 0); burst(ctx, this.kind === 'snow' ? 'snowpuff' : 'steam', p, this.kind === 'snow' ? { count: 3, speed: 1.6, size: 1.2 } : { count: 2, size: 2.2, speed: 0.8 }); }
    }
  }
  dispose() { if (this.tok != null) { try { this.ctx.weather?.pop(this.tok); } catch (e) {} this.tok = null; } }
}
const machineProps = (kind) => ({ channel: chProp('none', 'Channel (none = always on)'), global: { type: 'bool', label: `Make the whole level ${kind === 'snow' ? 'snow' : 'foggy'} while on`, default: true }, intensity: { type: 'number', label: 'Intensity', default: kind === 'fog' ? 0.8 : 1, min: 0.1, max: 1, step: 0.1 } });
export const snowMachine = {
  id: 'snow_machine', category: 'contraptions', label: 'Snow Machine', tier: 1, tags: ['snow', 'weather', 'winter', 'machine', 'cold'],
  description: 'Blows snow out of its fan and makes the whole level snow while on (channel optional).',
  size: [1.6, 2, 1.6], scaleMode: 'uniform', props: machineProps('snow'),
  buildMesh: (part, kit) => {
    const g = kit.group(); g.add(kit.roundedBox(1.4, 0.9, 1.3, 0.15, 0x7fb8e8), kit.at(kit.cone(0.55, 0.6, 0xe8f4ff, 16), 0, 0.9));
    g.add(kit.at(kit.torus(0.48, 0.08, 0xe8f4ff), 0, 0.8, 0.66, 0, Math.PI / 2));
    const fan = kit.group(); fan.position.set(0, 1.28, 0.7); g.add(fan);
    for (let i = 0; i < 4; i++) { const b = kit.box(0.14, 0.4, 0.03, 0xffffff); b.position.y = -0.2; const piv = kit.group(b); piv.rotation.z = (i * Math.PI) / 2; fan.add(piv); }
    for (const x of [-0.45, 0.45]) g.add(kit.at(kit.cyl(0.1, 0.1, 0.1, 0x3a4a6a, 10), x, 0, 0));
    const flake = kit.box(0.5, 0.06, 0.06, 0xffffff, { emissive: 0x6fb0ff }); flake.position.set(0, 0.5, 0.66); g.add(flake);
    g.userData.refs = { fan }; return g;
  },
  colliders: () => [box(1.4, 1, 1.3)],
  create: (part, ctx) => new AtmoMachine(part, ctx, 'snow'),
};
export const fogMachine = {
  id: 'fog_machine', category: 'contraptions', label: 'Fog Machine', tier: 1, tags: ['fog', 'mist', 'weather', 'machine', 'spooky'],
  description: 'Puffs out mist and rolls thick fog over the level while on (channel optional).',
  size: [1.6, 1.8, 1.6], scaleMode: 'uniform', props: machineProps('fog'),
  buildMesh: (part, kit) => {
    const g = kit.group(); g.add(kit.roundedBox(1.5, 0.8, 1.3, 0.12, 0x6a5a8a));
    for (const x of [-0.4, 0.4]) { g.add(kit.at(kit.cyl(0.18, 0.22, 0.7, 'metalDark', 12), x, 0.8, 0)); g.add(kit.at(kit.torus(0.18, 0.04, 'metal'), x, 1.42, 0)); }
    g.add(kit.at(kit.box(0.9, 0.18, 0.04, 0xc0f0ff, { emissive: 0x4a90a0 }), 0, 0.45, 0.66));
    return g;
  },
  colliders: () => [box(1.5, 0.9, 1.3)],
  create: (part, ctx) => new AtmoMachine(part, ctx, 'fog'),
};

// ------------------------------------------------------------------ sun dial (stand on it: next time of day)
const NEXT = { dawn: 'day', day: 'dusk', dusk: 'night', night: 'dawn' };
class SunDial extends Mech {
  constructor(part, ctx) { super(part, ctx); this.cd = 0; this.wasOn = false; }
  step(dt, ctx) {
    if (this.cd > 0) this.cd -= dt;
    const on = this.standing({ x: 0, z: 0, hx: 1.6, hz: 1.6, top: 0.4 });
    if (on && !this.wasOn && this.cd <= 0) {
      const c = ctx.clock; if (c) {
        const mode = str(this.part, 'mode', 'next', ['next', 'set']);
        if (mode === 'set') c.set(num(this.part, 'hour', 21)); else c.skipTo(NEXT[c.phase] || 'day');
        this.cd = 1.2; this.sfx('powerup', { pitch: 1.4 }); this.burst('sparkle', this.world(0, 1.4, 0), { count: 14, color: 0xffe080 });
        try { ctx.game?.toast?.(c.phase === 'night' ? 'Night falls...' : c.phase === 'dawn' ? 'Dawn breaks' : c.phase === 'dusk' ? 'Dusk settles' : 'Good morning!'); } catch (e) {}
      }
    }
    this.wasOn = on;
    const r = this.refs; const c = ctx.clock; if (r.shadow) r.shadow.rotation.y = c?.active ? -((c.hours - 12) / 12) * Math.PI : 0;
  }
}
export const sunDial = {
  id: 'sun_dial', category: 'contraptions', label: 'Sun Dial', tier: 1, tags: ['clock', 'time', 'sun', 'day', 'night', 'puzzle'],
  description: 'Stone sun dial: step onto it to jump to the next time of day (dawn, day, dusk, night). Mode "set" jumps to a fixed hour.',
  size: [3.4, 1.6, 3.4], scaleMode: 'uniform',
  props: { mode: { type: 'select', label: 'Mode', options: ['next', 'set'], default: 'next' }, hour: { type: 'number', label: 'Hour (set mode)', default: 21, min: 0, max: 24, step: 0.5 } },
  buildMesh: (part, kit) => {
    const g = kit.group(); g.add(kit.cyl(1.7, 1.8, 0.4, 0xd8cfc0, 28), kit.at(kit.cyl(1.5, 1.5, 0.04, 0xf0e8d8, 28), 0, 0.4));
    for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; const m = kit.box(0.08, 0.04, i % 3 ? 0.18 : 0.32, i % 3 ? 0x8a7a60 : 0xb08a3a); m.position.set(Math.sin(a) * 1.3, 0.42, Math.cos(a) * 1.3); m.rotation.y = a; g.add(m); }
    const gn = kit.wedge ? kit.wedge(0.12, 1.0, 1.1, 0xc09040) : kit.box(0.12, 1, 1, 0xc09040); gn.position.set(0, 0.44, -0.1); g.add(gn);
    const shadow = kit.group(); shadow.position.y = 0.442; const sh = kit.box(0.14, 0.01, 1.2, 0x3a3020); sh.position.z = 0.6; shadow.add(sh); g.add(shadow);
    const sun = kit.sphere(0.16, 0xffd23f, { emissive: 0xff9a20 }); sun.position.set(0, 1.5, -0.1); g.add(sun);
    g.userData.refs = { shadow }; return g;
  },
  colliders: () => [cyl(1.72, 0.44), box(.12,1,1,[0,.44,-.1])],
  create: (part, ctx) => new SunDial(part, ctx),
};

// ------------------------------------------------------------------ moon altar
class MoonAltar extends Mech {
  constructor(part, ctx) { super(part, ctx); this.ch = chOf(part, 'channel', 'A'); this.state = null; this.cd = 0; this.day = bool(part, 'dayAltar', false); }
  step(dt, ctx) {
    if (this.cd > 0) this.cd -= dt;
    const n = nightK(ctx); const lit = this.day ? n < 0.3 : n > 0.6;
    if (lit !== this.state) {
      this.state = lit; if (this.ch) ctx.signals?.set(this.ch, lit);
      const r = this.refs; swapMat(r.orb, lit ? r.onM : r.offM);
      if (lit && this.t > 0.1) { this.sfx('star', { pitch: 0.8 }); this.burst('magic', this.world(0, 2.2, 0), { count: 16 }); }
    }
    const r = this.refs; if (r.orb) { r.orb.position.y = 1.9 + Math.sin(this.t * 1.5) * 0.12; r.orb.rotation.y += dt * (lit ? 1.5 : 0.3); }
  }
  onContact(player, c) {
    if (!bool(this.part, 'summon', true) || this.cd > 0 || c.kind === 'ground') return;
    const ck = this.ctx.clock; if (!ck) return; this.cd = 2;
    ck.skipTo(nightK(this.ctx) > 0.5 ? 'dawn' : 'night'); this.sfx('cast'); this.burst('magic', this.world(0, 2, 0), { count: 20, color: 0xb0c0ff });
  }
}
export const moonAltar = {
  id: 'moon_altar', category: 'contraptions', label: 'Moon Altar', tier: 2, tags: ['moon', 'night', 'altar', 'signal', 'clock', 'magic', 'puzzle'],
  description: 'Its moon orb lights up at night and turns its channel ON (day altar: by day). Touch it to call the night (or the dawn).',
  size: [1.6, 2.6, 1.6], scaleMode: 'uniform',
  props: { channel: chProp('A'), summon: { type: 'bool', label: 'Touch swaps day / night', default: true }, dayAltar: { type: 'bool', label: 'Day altar (lit by day)', default: false } },
  buildMesh: (part, kit) => {
    const g = kit.group(); g.add(kit.cyl(0.8, 0.9, 0.3, 0x7a86a8, 8), kit.at(kit.cyl(0.45, 0.55, 1.1, 0x9aa4c4, 8), 0, 0.3), kit.at(kit.cyl(0.7, 0.55, 0.22, 0x7a86a8, 8), 0, 1.4));
    for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + 0.4; const c = kit.cone(0.1, 0.35, 0x8fd0ff, 6, { emissive: 0x2a4a8a }); c.position.set(Math.cos(a) * 0.55, 1.6, Math.sin(a) * 0.55); g.add(c); }
    const offM = kit.mat(0xc8d0e0), onM = glowMat(kit, 0xd8e4ff);
    const orb = kit.sphere(0.32, 0xc8d0e0); orb.material = offM; orb.position.y = 1.9; orb.castShadow = false; g.add(orb);
    const bite = kit.sphere(0.27, 0x7a86a8); bite.position.set(0.2, 0.06, 0.12); orb.add(bite);
    g.userData.refs = { orb, onM, offM }; return g;
  },
  colliders: () => [box(1.4, 1.6, 1.4)],
  halo: { y: 2.2, size: 3.6, color: 0xb8c8ff },
  create: (part, ctx) => new MoonAltar(part, ctx),
};

// ------------------------------------------------------------------ lightning rod
class LightningRod extends Mech {
  constructor(part, ctx) { super(part, ctx); this.isLightningRod = true; this.strikeHeight = 6.3 * this.scale.y; this.ch = chOf(part, 'channel', 'A'); this.charge = 0; this.hold = num(part, 'hold', 5); this.onT = 0; }
  onLightning(ctx) { this._zap(); }
  onHit(hit) { if (hit?.kind === 'shock' || hit?.element === 'shock') this._zap(); }
  _zap() {
    this.charge = 1; this.sfx('zap'); this.burst('shock', this.world(0, 6.3, 0), { count: 18 });
    if (this.ch) { if (this.hold > 0) { this.ctx.signals?.set(this.ch, true); this.onT = this.hold; } else this.ctx.signals?.toggle(this.ch); }
  }
  step(dt, ctx) {
    if (this.onT > 0) { this.onT -= dt; if (this.onT <= 0 && this.ch) ctx.signals?.set(this.ch, false); }
    const r = this.refs; const was = this.charge > 0.02;
    this.charge = Math.max(0, this.charge - dt * 0.4);
    const now = this.charge > 0.02; if (was !== now || (now && Math.random() < dt * 8)) swapMat(r.coil, now && Math.random() < 0.85 ? r.onM : r.offM);
    if (now && Math.random() < dt * 6) this.burst('shock', this.world((Math.random() - 0.5) * 0.6, 1 + Math.random() * 5, 0), { count: 2, noGlow: true });
  }
}
export const lightningRod = {
  id: 'lightning_rod', category: 'contraptions', label: 'Lightning Rod', tier: 1, tags: ['lightning', 'storm', 'metal', 'signal', 'shock', 'weather'],
  description: 'Storms always strike the rod (it saves you!). Each strike - or a shock hit - powers its channel for a few seconds (0 = toggle).',
  size: [1.2, 6.6, 1.2], scaleMode: 'uniform', material: 'metal',
  props: { channel: chProp('A'), hold: { type: 'number', label: 'Power time (s, 0 = toggle)', default: 5, min: 0, max: 60, step: 1 } },
  buildMesh: (part, kit) => {
    const g = kit.group(); g.add(kit.cyl(0.55, 0.65, 0.3, 'stoneDark', 10), kit.at(kit.cyl(0.08, 0.11, 5.8, 'metal', 10), 0, 0.3), kit.at(kit.cone(0.16, 0.6, 0xd8a84a, 8), 0, 6.0));
    const offM = kit.mat(0xb87a3a), onM = glowMat(kit, 0x9fe8ff);
    const coil = kit.group(); for (let i = 0; i < 6; i++) { const t = kit.torus(0.17, 0.04, 0xb87a3a); t.position.y = 1.4 + i * 0.6; t.material = offM; coil.add(t); } g.add(coil);
    for (const a of [0, 2.1, 4.2]) { const f = kit.box(0.05, 0.9, 0.05, 'metalDark'); f.position.set(Math.cos(a) * 0.35, 0.3, Math.sin(a) * 0.35); f.rotation.set(Math.sin(a) * 0.35, 0, -Math.cos(a) * 0.35); g.add(f); }
    g.userData.refs = { coil, onM, offM }; return g;
  },
  colliders: () => [box(0.4, 6.2, 0.4), box(1.2, 0.3, 1.2)],
  create: (part, ctx) => new LightningRod(part, ctx),
};

// ------------------------------------------------------------------ rainbow bridge
const RB_COLS = [0xff4d4d, 0xff9a2e, 0xffd23f, 0x52d06a, 0x4d8dff, 0x9b6bff];
const rbGeoCache = new Map();
function rainbowGeo(W, H, D) {
  const key = W + '|' + H + '|' + D; if (rbGeoCache.has(key)) return rbGeoCache.get(key);
  // deck: 6 coloured lanes across the width; both sides: 6 stacked bands (a real rainbow seen from the side); underside violet
  const N = 32, L = RB_COLS.length, B = 0.16; const pos = [], col = [], idx = []; const c = new THREE.Color();
  const yAt = (v) => H * Math.cos((v * Math.PI) / 2);
  const strip = (fn, color, flip) => { // fn(i) -> [x0,y0,z0, x1,y1,z1] edge pair along the arc
    const base = pos.length / 3; c.set(color);
    for (let i = 0; i <= N; i++) { const e = fn(-1 + (2 * i) / N); pos.push(...e); col.push(c.r, c.g, c.b, c.r, c.g, c.b); }
    for (let i = 0; i < N; i++) { const a = base + i * 2, b2 = a + 2; if (flip) idx.push(a, a + 1, b2 + 1, a, b2 + 1, b2); else idx.push(a, b2, b2 + 1, a, b2 + 1, a + 1); }
  };
  for (let l = 0; l < L; l++) { const x0 = -W / 2 + (W / L) * l, x1 = x0 + W / L; strip((v) => [x0, yAt(v), (v * D) / 2, x1, yAt(v), (v * D) / 2], RB_COLS[l], false); }
  for (const sx of [-1, 1]) for (let k = 0; k < L; k++) strip((v) => [sx * W / 2, yAt(v) - B * k, (v * D) / 2, sx * W / 2, yAt(v) - B * (k + 1), (v * D) / 2], RB_COLS[k], sx > 0);
  strip((v) => [-W / 2, yAt(v) - B * L, (v * D) / 2, W / 2, yAt(v) - B * L, (v * D) / 2], RB_COLS[L - 1], true);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
  g.userData.shared = true; rbGeoCache.set(key, g); return g;
}
class RainbowBridge extends Mech {
  constructor(part, ctx) {
    super(part, ctx); this.mode = str(part, 'mode', 'afterRain', ['afterRain', 'channel', 'always', 'night', 'day']); this.ch = chOf(part, 'channel', 'A'); this.sig = false; this.k = this.mode === 'always' ? 1 : 0; this.show = false;
    this.mat = null; this.object3D.traverse((o) => { if (o.isMesh && o.name === 'rb') { o.material = o.material.clone(); this.mat = o.material; } });
    this._applyK();
  }
  onSignal(ch, on) { if (ch === this.ch) this.sig = on; }
  _applyK() { if (this.mat) { this.mat.opacity = 0.85 * this.k; this.object3D.visible = this.k > 0.01; } this.setColEnabled(0, this.k > 0.6); }
  step(dt, ctx) {
    const w = ctx.weather; let want;
    switch (this.mode) { case 'channel': want = this.sig; break; case 'always': want = true; break; case 'night': want = nightK(ctx) > 0.6; break; case 'day': want = nightK(ctx) < 0.3; break; default: want = !!w && (w.justRained || (this.ch && this.sig)); }
    if (want && !this.show && this.t > 0.2) { this.sfx('star', { pitch: 1.2 }); this.burst('sparkle', this.world(0, num(this.part, 'height', 3), 0), { count: 20 }); }
    this.show = want;
    const k0 = this.k; this.k = Math.max(0, Math.min(1, this.k + (want ? dt : -dt) * 0.8));
    if (k0 !== this.k) this._applyK();
  }
  dispose() { this.mat?.dispose(); }
}
const rbDims = (part) => [3, Math.max(1, num(part, 'height', 3)), Math.max(6, num(part, 'length', 14))];
export const rainbowBridge = {
  id: 'rainbow_bridge', category: 'land', label: 'Rainbow Bridge', tier: 2, tags: ['rainbow', 'bridge', 'weather', 'rain', 'magic', 'platform'],
  description: 'A walkable rainbow that fades in after it rains (or by channel, at night, by day, or always). Solid only while visible.',
  size: [3, 3, 14], scaleMode: 'uniform',
  props: { mode: { type: 'select', label: 'Appears', options: ['afterRain', 'channel', 'always', 'night', 'day'], default: 'afterRain' }, channel: chProp('A', 'Channel (also shows it after rain)'), height: { type: 'number', label: 'Arch height', default: 3, min: 1, max: 8, step: 0.5 }, length: { type: 'number', label: 'Length', default: 14, min: 6, max: 30, step: 1 } },
  buildMesh: (part, kit) => {
    const [W, H, D] = rbDims(part);
    const m = new THREE.Mesh(rainbowGeo(W, H, D), new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.85, toneMapped: false, side: THREE.DoubleSide, depthWrite: false }));
    m.name = 'rb'; m.castShadow = false; m.renderOrder = 2;
    const g = kit.group(m);
    for (const z of [-D / 2, D / 2]) { const c = kit.cloud ? kit.cloud(0.8, 'cloud') : kit.sphere(0.6, 'cloud'); c.position.set(0, -0.5, z); g.add(c); }
    return g;
  },
  colliders: (part) => { const [W, H, D] = rbDims(part); return [surface(W, H, D, (u, v) => Math.cos((v * Math.PI) / 2), [0, 0, 0], {}, (u, v) => Math.max(0, Math.cos((v * Math.PI) / 2) - 0.4 / H))]; },
  create: (part, ctx) => new RainbowBridge(part, ctx),
};

// ------------------------------------------------------------------ tide gauge
class TideGauge extends Mech {
  constructor(part, ctx) { super(part, ctx); this.ch = chOf(part, 'channel', 'A'); this.at = num(part, 'at', 0.85); this.state = null; this.my = 0; }
  step(dt, ctx) {
    const t = ctx.tide; let level = null, phase = null;
    if (t?.active) { level = t.level; phase = t.phase; }
    else { try { const w = ctx.world.waterAt(_v.set(this.pos.x, this.pos.y + 6 * this.scale.y, this.pos.z), 0) || ctx.world.waterAt(_v.set(this.pos.x, this.pos.y + 1, this.pos.z), 6); if (w) level = w.surfaceY; } catch (e) {} }
    const top = 6 * this.scale.y; const ly = level == null ? 0.2 : Math.max(0.2, Math.min(top - 0.3, level - this.pos.y));
    this.my += (ly - this.my) * Math.min(1, dt * 4);
    const r = this.refs; if (r.marker) { r.marker.position.y = this.my / this.scale.y + Math.sin(this.t * 2) * 0.03; r.marker.rotation.y += dt * 0.6; }
    const hi = phase != null ? phase >= this.at : level != null && level - this.pos.y >= top * this.at;
    if (hi !== this.state) { this.state = hi; if (this.ch) ctx.signals?.set(this.ch, hi); swapMat(r.flag, hi ? r.onM : r.offM); if (hi && this.t > 0.2) this.sfx('switch', { pitch: 1.3 }); }
  }
}
export const tideGauge = {
  id: 'tide_gauge', category: 'water', label: 'Tide Gauge', tier: 1, tags: ['tide', 'water', 'gauge', 'signal', 'sea'],
  description: 'Striped post with a float that shows the water level. Turns its channel ON when the tide is above the mark.',
  size: [1, 6.4, 1], scaleMode: 'uniform',
  props: { channel: chProp('A'), at: { type: 'number', label: 'Mark (0 = low tide, 1 = high)', default: 0.85, min: 0, max: 1, step: 0.05 } },
  buildMesh: (part, kit) => {
    const g = kit.group(); g.add(kit.cyl(0.35, 0.45, 0.3, 'stoneDark', 10));
    for (let i = 0; i < 6; i++) g.add(kit.at(kit.cyl(i % 2 ? 0.13 : 0.136, i % 2 ? 0.13 : 0.136, 1, i % 2 ? 0xffffff : 0xff4d4d, 12), 0, 0.3 + i * 0.95));
    for (let i = 1; i < 6; i++) g.add(kit.at(kit.box(0.42, 0.04, 0.06, 'black'), 0, 0.3 + i * 0.95, 0.12));
    const marker = kit.group(); const ring = kit.torus(0.3, 0.1, 0xffd23f); ring.rotation.x = Math.PI / 2; ring.position.y = 0; marker.add(ring); g.add(marker);
    const offM = kit.mat(0x5d6673), onM = glowMat(kit, 0x4dffb0);
    const flag = kit.box(0.5, 0.3, 0.04, 0x5d6673); flag.material = offM; flag.position.set(0.32, 6.1, 0); g.add(flag);
    g.userData.refs = { marker, flag, onM, offM }; return g;
  },
  colliders: () => [box(0.3, 6, 0.3)],
  create: (part, ctx) => new TideGauge(part, ctx),
};

// ------------------------------------------------------------------ floaters (buoy, raft)
class Floater extends Mech {
  constructor(part, ctx, draft = 0.5) { super(part, ctx); this.floats = true; this.y0 = this.pos.y; this.draft = draft * this.scale.y; this.vy = 0; this.inWater = false; this.dinged = 0; }
  step(dt, ctx) {
    let target = this.y0, surf = null;
    try { const w = ctx.world.waterAt(_v.set(this.pos.x, this.pos.y + this.draft, this.pos.z), 1.5); if (w && w.collider?.owner !== this) surf = w.surfaceY; } catch (e) {}
    if (surf != null && surf - this.draft > this.y0) target = surf - this.draft;
    const was = this.inWater; this.inWater = surf != null && target > this.y0;
    if (this.inWater && !was && this.t > 0.3) burst(ctx, 'splash', _w.set(this.pos.x, surf, this.pos.z), { count: 6 });
    const bob = this.inWater ? Math.sin(this.t * 1.8) * 0.07 : 0;
    // spring toward the target (water) or fall back to the placed height
    const want = target + bob; this.vy += ((want - this.pos.y) * 30 - this.vy * 8) * dt; if (!this.inWater && this.pos.y > want) this.vy -= 20 * dt;
    this.pos.y += this.vy * dt; if (this.pos.y < this.y0) { this.pos.y = this.y0; this.vy = 0; }
    const r = this.refs; if (r.tilt) { const k = this.inWater ? 1 : 0; r.tilt.rotation.x = Math.sin(this.t * 1.3) * 0.06 * k; r.tilt.rotation.z = Math.cos(this.t * 1.1) * 0.07 * k; }
    if (this.dinged > 0) this.dinged -= dt;
  }
  onContact(player, c) { if (c.kind === 'ground') { this.vy -= this.inWater ? 0.6 : 0; if (this.dinged <= 0 && this.refs.bell) { this.dinged = 2; this.sfx('coin', { pitch: 0.55 }); } this.dinged = Math.max(this.dinged, 0.5); } }
}
export const floatingBuoy = {
  id: 'floating_buoy', category: 'water', label: 'Floating Buoy', tier: 0, tags: ['buoy', 'float', 'water', 'tide', 'platform', 'sea'],
  description: 'Striped bell buoy: floats on any water (and rides the tide) - stand on top. Rests at its placed height when the water is low.',
  size: [1.6, 2.6, 1.6], scaleMode: 'uniform', props: {},
  buildMesh: (part, kit) => {
    const g = kit.group(); const tilt = kit.group(); g.add(tilt);
    tilt.add(kit.cyl(0.8, 0.6, 0.8, 0xff4d4d, 18), kit.at(kit.cyl(0.82, 0.82, 0.18, 0xffffff, 18), 0, 0.55), kit.at(kit.cyl(0.7, 0.8, 0.12, 0xff4d4d, 18), 0, 0.73));
    for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2; const s = kit.box(0.08, 1.1, 0.08, 'metal'); s.position.set(Math.cos(a) * 0.4, 0.85, Math.sin(a) * 0.4); s.rotation.set(Math.sin(a) * -0.3, 0, Math.cos(a) * 0.3); tilt.add(s); }
    const bell = kit.cone(0.25, 0.35, 0xffc61a, 14); bell.position.y = 1.45; tilt.add(bell, kit.at(kit.sphere(0.12, 0xffd23f, { emissive: 0xff9a20 }), 0, 2.0));
    g.userData.refs = { tilt, bell }; return g;
  },
  colliders: () => [box(1.5, 0.85, 1.5)],
  halo: { y: 2.1, size: 2.2, color: 0xffd27a },
  create: (part, ctx) => new Floater(part, ctx, 0.45),
};
export const floatingRaft = {
  id: 'floating_raft', category: 'water', label: 'Floating Raft', tier: 0, tags: ['raft', 'float', 'water', 'tide', 'platform', 'wood'],
  description: 'Log raft that floats on any water and rises and falls with the tide. Placed height = resting height.',
  size: [3.2, 0.6, 3.2], scaleMode: 'xyz', props: {deck:{type:'bool',label:'Flat decking',default:false,tip:'Always used above double height.'}},
  buildMesh: (part, kit) => {
    const g = kit.group(); const tilt = kit.group(); g.add(tilt);
    for (let i = 0; i < 5; i++) { const l = kit.cyl(0.3, 0.3, 3.2, i % 2 ? 'wood' : 'woodDark', 10); l.rotation.z = Math.PI / 2; l.position.set(1.6, 0.3, -1.28 + i * 0.64); tilt.add(l); }
    if(!((part.scale?.[1]||1)>2||part.props?.deck))for (const x of [-1.1, 1.1]) { const b = kit.box(0.2, 0.12, 3.2, 'woodDark'); b.position.set(x, 0.52, 0); tilt.add(b); }
    // A boarded top leaves the round log ends exposed and gives the rider a level deck.
    if((part.scale?.[1]||1)>2||part.props?.deck){
      const deck=kit.box(3.22,.15,3.2,'wood');deck.position.y=.5;tilt.add(deck);
      for(const x of [-1.1,1.1]){const b=kit.box(.15,.025,3.18,'woodDark');b.position.set(x,.65,0);tilt.add(b)}
    }
    g.userData.refs = { tilt }; return g;
  },
  colliders: p => [box(3.2,(p?.scale?.[1]||1)>2||p?.props?.deck ? .65 : .6, 3.2)],
  create: (part, ctx) => new Floater(part, ctx, 0.3),
};

// ------------------------------------------------------------------ campfire
class Campfire extends Mech {
  constructor(part, ctx) { super(part, ctx); this.heat = num(part, 'warmth', 4.5); this.heatRadius = this.heat; this.lit = true; this.acc = 0; this.restT = 0; this.rainCd = 0; }
  step(dt, ctx) {
    // doused by rain (global or a rain cloud overhead)
    let wet = !!ctx.weather?.wet && bool(this.part, 'rainDouses', true);
    if (!wet && (this.rainCd -= dt) <= 0) { this.rainCd = 0.5; this._cloud = false; try { for (const e of ctx.world.entitiesInRadius(this.pos, 30, (x) => x.isRain && x.raining)) if (Math.hypot(e.pos.x - this.pos.x, e.pos.z - this.pos.z) < e.rainR && e.pos.y > this.pos.y) { this._cloud = true; break; } } catch (e) {} }
    wet = wet || this._cloud;
    const lit = !wet;
    if (lit !== this.lit) { this.lit = lit; this.heatRadius = lit ? this.heat : 0; this.burst(lit ? 'fire' : 'steam', this.world(0, 0.6, 0), { count: 10 }); this.sfx(lit ? 'fire' : 'splash', { pitch: lit ? 1 : 1.6 }); }
    const r = this.refs;
    setVis(r.flames, lit);
    if (r.flames && lit) { const s = 1 + Math.sin(this.t * 13) * 0.08 + Math.sin(this.t * 7.3) * 0.06; r.flames.scale.set(s, 1 + Math.sin(this.t * 9.1) * 0.15, s); r.flames.rotation.y += dt * 1.5; }
    const near = ctx.player && this.pos.distanceToSquared(ctx.player.pos) < 1600;
    if (near) { this.acc += dt * (lit ? 5 : 2); while (this.acc >= 1) { this.acc -= 1; burst(ctx, lit ? 'ember' : 'steam', this.world((Math.random() - 0.5) * 0.4, lit ? 0.7 : 0.4, (Math.random() - 0.5) * 0.4), lit ? { count: 1, size: 0.6, speed: 0.6, noGlow: Math.random() < 0.6 } : { count: 1, size: 0.5, speed: 0.6 }); } }
    // rest by the fire: +1 heart every 4 s
    const p = ctx.player;
    if (lit && p && !p.dead && bool(this.part, 'heals', true) && Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z) < 2.6 && Math.abs(p.pos.y - this.pos.y) < 1.5) {
      this.restT += dt; const g = ctx.game;
      if (this.restT > 4 && g && g.hearts < g.maxHearts) { this.restT = 0; g.heal?.(1); this.sfx('heal'); this.burst('sparkle', p.pos.clone().setY(p.pos.y + 1.8), { count: 8, color: 0xff7ab8 }); }
    } else this.restT = 0;
  }
}
export const campfire = {
  id: 'campfire', category: 'land', label: 'Campfire', tier: 0, tags: ['fire', 'camp', 'warm', 'heal', 'snow', 'cold', 'night', 'light'],
  description: 'Crackling campfire: keeps you warm in freezing snow, rest beside it to regain hearts. Rain (or a rain cloud) puts it out until it dries.',
  size: [1.8, 1.4, 1.8], scaleMode: 'uniform',
  props: { warmth: { type: 'number', label: 'Warmth radius', default: 4.5, min: 2, max: 12, step: 0.5 }, heals: { type: 'bool', label: 'Rest to heal', default: true }, rainDouses: { type: 'bool', label: 'Rain puts it out', default: true } },
  buildMesh: (part, kit) => {
    const g = kit.group();
    for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2; const s = kit.blob(0.2, 'stoneDark', undefined, 1.2, 0.8, 1); s.position.set(Math.cos(a) * 0.75, 0, Math.sin(a) * 0.75); g.add(s); }
    for (let i = 0; i < 4; i++) { const l = kit.cyl(0.09, 0.11, 1.1, 'woodDark', 8); l.rotation.set(0.9, (i / 4) * Math.PI * 2, 0); l.position.y = 0.1; const piv = kit.group(l); piv.rotation.y = (i / 4) * Math.PI * 2; g.add(piv); }
    const flames = kit.group(); flames.position.y = 0.15;
    flames.add(new THREE.Mesh(new THREE.ConeGeometry(0.38, 0.9, 7).translate(0, 0.45, 0), kit.glow(0xff7a2a)), kit.at(new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.7, 6).translate(0, 0.35, 0), kit.glow(0xffd23f)), 0.06, 0, 0.04), kit.at(new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.5, 6).translate(0, 0.25, 0), kit.glow(0xffe8a0)), -0.1, 0.02, -0.06));
    flames.traverse((o) => { if (o.isMesh) o.castShadow = false; });
    g.add(flames); g.userData.refs = { flames }; return g;
  },
  halo: { y: 0.7, size: 5, color: 0xff9a40 },
  create: (part, ctx) => new Campfire(part, ctx),
};

// ------------------------------------------------------------------ night lamp
class NightLamp extends Mech {
  constructor(part, ctx) { super(part, ctx); this.on = null; this.always = bool(part, 'always', false); }
  step(dt, ctx) { const on = this.always || lampsOn(ctx); if (on !== this.on) { this.on = on; const r = this.refs; swapMat(r.bulb, on ? r.onM : r.offM); } }
}
const LAMP_COL = { warm: 0xffd27a, cool: 0xbfe0ff, pink: 0xff8ad8, green: 0x9affb0 };
export const nightLamp = {
  id: 'night_lamp', category: 'land', label: 'Night Lamp', tier: 0, tags: ['lamp', 'light', 'night', 'street', 'clock', 'decor'],
  description: 'Old-fashioned street lamp that switches on by itself at dusk and off at dawn (glows with a soft halo at night).',
  size: [1, 4, 1], scaleMode: 'uniform',
  props: { color: { type: 'select', label: 'Light', options: Object.keys(LAMP_COL), default: 'warm' }, always: { type: 'bool', label: 'Always on', default: false } },
  buildMesh: (part, kit) => {
    const c = LAMP_COL[str(part, 'color', 'warm', Object.keys(LAMP_COL))] ?? 0xffd27a;
    const g = kit.group(); g.add(kit.cyl(0.3, 0.38, 0.25, 0x2f3a4a, 10), kit.at(kit.cyl(0.07, 0.1, 3.2, 0x2f3a4a, 10), 0, 0.25), kit.at(kit.cyl(0.16, 0.12, 0.15, 0x2f3a4a, 10), 0, 3.4));
    const offM = kit.mat(0xd8dce4, { transparent: true, opacity: 0.85 }), onM = glowMat(kit, c);
    const bulb = kit.sphere(0.26, 0xd8dce4); bulb.material = offM; bulb.position.y = 3.45; bulb.castShadow = false; g.add(bulb);
    g.add(kit.at(kit.cone(0.38, 0.32, 0x2f3a4a, 8), 0, 3.92));
    g.userData.refs = { bulb, onM, offM }; return g;
  },
  colliders: () => [box(0.3, 3.6, 0.3)],
  halo: { y: 3.7, size: 4.4 },
  create: (part, ctx) => new NightLamp(part, ctx),
};

// ------------------------------------------------------------------ wind vane
class WindVane extends Mech {
  constructor(part, ctx) { super(part, ctx); this.a = 0; this.spin = 0; }
  step(dt, ctx) {
    const w = ctx.weather?.windVec; const sp = w ? Math.hypot(w.x, w.z) : 0.8;
    const want = w && sp > 0.05 ? Math.atan2(w.x, w.z) - this.yaw : this.t * 0.1;
    let d = want - this.a; d = Math.atan2(Math.sin(d), Math.cos(d)); this.a += d * Math.min(1, dt * 2) + Math.sin(this.t * 3.1) * 0.004 * sp;
    const r = this.refs; if (r.arrow) r.arrow.rotation.y = this.a; this.spin += dt * (1 + sp * 2); if (r.cups) r.cups.rotation.y = this.spin;
  }
}
export const windVane = {
  id: 'wind_vane', category: 'land', label: 'Wind Vane', tier: 0, tags: ['wind', 'weather', 'vane', 'rooster', 'decor'],
  description: 'Rooster weather vane: the arrow points where the wind blows and the cups spin faster in strong wind.',
  size: [1.2, 3.6, 1.2], scaleMode: 'uniform', props: {},
  buildMesh: (part, kit) => {
    const g = kit.group(); g.add(kit.cyl(0.3, 0.35, 0.2, 'stoneDark', 8), kit.at(kit.cyl(0.05, 0.06, 2.8, 'metalDark', 8), 0, 0.2));
    const arrow = kit.group(); arrow.position.y = 2.7; g.add(arrow);
    const shaft = kit.box(0.06, 0.06, 1.3, 'metalDark'); shaft.position.y = -0.03; arrow.add(shaft);
    const tip = kit.cone(0.12, 0.3, 0xd8a84a, 6); tip.rotation.x = Math.PI / 2; tip.position.set(0, 0, 0.65); arrow.add(tip);
    const tail = kit.box(0.04, 0.35, 0.3, 0xd8a84a); tail.position.set(0, -0.15, -0.6); arrow.add(tail);
    const rooster = kit.blob(0.16, 0xd8a84a, undefined, 0.7, 1, 1.4); rooster.position.set(0, 0.05, -0.05); arrow.add(rooster);
    const comb = kit.box(0.04, 0.1, 0.12, 0xff4d4d); comb.position.set(0, 0.36, 0.12); arrow.add(comb);
    const cups = kit.group(); cups.position.y = 2.1; g.add(cups);
    for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2; const c = kit.sphere(0.08, 0xffffff); c.position.set(Math.cos(a) * 0.35, -0.08, Math.sin(a) * 0.35); cups.add(c, kit.at(kit.box(0.35, 0.02, 0.02, 'metal'), Math.cos(a) * 0.17, 0, Math.sin(a) * 0.17, -a)); }
    for (const [lbl, a] of [['N', 0], ['E', 1], ['S', 2], ['W', 3]]) { const m = kit.box(0.12, 0.12, 0.02, a === 0 ? 0xff4d4d : 'metalDark'); m.position.set(Math.sin((a * Math.PI) / 2) * 0.4, 2.4, Math.cos((a * Math.PI) / 2) * 0.4); m.rotation.y = (a * Math.PI) / 2; g.add(m); }
    g.userData.refs = { arrow, cups }; return g;
  },
  colliders: () => [box(0.2, 2.8, 0.2)],
  create: (part, ctx) => new WindVane(part, ctx),
};

// ------------------------------------------------------------------ firefly swarm (night only)
const FF_N = 14;
class FireflySwarm extends Mech {
  constructor(part, ctx) {
    super(part, ctx); this.k = 0; this.R = num(part, 'radius', 3) * this.scale.x;
    this.seeds = Array.from({ length: FF_N }, () => [Math.random() * 6.28, Math.random() * 6.28, 0.4 + Math.random() * 0.8, Math.random()]);
    this.pts = this.object3D.getObjectByName('ff');
  }
  step(dt, ctx) {
    const want = bool(this.part, 'always', false) || nightK(ctx) > 0.5 ? 1 : 0; this.k += (want - this.k) * Math.min(1, dt * 1.5);
    const p = this.pts; if (!p) return; setVis(p, this.k > 0.02); if (!p.visible) return;
    if (ctx.player && this.pos.distanceToSquared(ctx.player.pos) > 3600) return;
    const a = p.geometry.attributes.position, s = this.seeds, R = this.R / this.scale.x;
    for (let i = 0; i < FF_N; i++) { const q = s[i], t = this.t * q[2]; a.setXYZ(i, Math.sin(t + q[0]) * R * (0.4 + 0.6 * q[3]), 0.6 + 1.2 * q[3] + Math.sin(t * 1.7 + q[1]) * 0.5, Math.cos(t * 0.8 + q[1]) * R * (0.4 + 0.6 * q[3])); }
    a.needsUpdate = true; p.material.uniforms.k.value = this.k; p.material.uniforms.time.value = this.t;
  }
  dispose() { this.pts?.material?.dispose(); }
}
let ffMat = null;
export const fireflySwarm = {
  id: 'firefly_swarm', category: 'land', label: 'Firefly Swarm', tier: 0, tags: ['firefly', 'night', 'bugs', 'glow', 'decor', 'swamp'],
  description: 'A cloud of blinking fireflies that comes out at night (or always).',
  size: [6, 3, 6], scaleMode: 'uniform', props: { radius: { type: 'number', label: 'Radius', default: 3, min: 1, max: 10, step: 0.5 }, always: { type: 'bool', label: 'Always out', default: false } },
  buildMesh: (part, kit) => {
    if (!ffMat) ffMat = new THREE.ShaderMaterial({ uniforms: { k: { value: 1 }, time: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `uniform float time; varying float vB; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; float ph = float(gl_VertexID) * 1.7; vB = 0.35 + 0.65 * smoothstep(0.2, 1.0, sin(time * 2.3 + ph)); gl_PointSize = 70.0 / max(1.0, -mv.z) * (0.6 + vB); }`,
      fragmentShader: `uniform float k; varying float vB; void main(){ float d = length(gl_PointCoord - 0.5); float a = 1.0 - smoothstep(0.0, 0.5, d); gl_FragColor = vec4(vec3(0.85, 1.0, 0.35) * a * a * vB * k * 1.2, 1.0); }` });
    const geo = new THREE.BufferGeometry(); const pos = new Float32Array(FF_N * 3); for (let i = 0; i < FF_N; i++) pos.set([Math.sin(i) * 1.5, 1 + (i % 3) * 0.4, Math.cos(i * 1.3) * 1.5], i * 3); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const m = ffMat.clone(); const p = new THREE.Points(geo, m); p.name = 'ff'; p.frustumCulled = false;
    const g = kit.group(p);
    const jar = kit.cyl(0.18, 0.18, 0.3, 0xd8f0a0, 10, { transparent: true, opacity: 0.5 }); jar.userData.editorOnly = true; jar.castShadow = false; g.add(jar);
    return g;
  },
  create: (part, ctx) => new FireflySwarm(part, ctx),
};

// ------------------------------------------------------------------ sunflower (tracks the sun, closes at night)
class Sunflower extends Mech {
  step(dt, ctx) {
    const r = this.refs; if (!r.head) return;
    const d = sunDir(ctx, _v); const n = nightK(ctx);
    const yaw = Math.atan2(d.x, d.z) - this.yaw, pitch = -Math.asin(Math.max(-1, Math.min(1, d.y))) * 0.6 + Math.PI * 0.1;
    let dy = yaw - r.head.rotation.y; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    r.head.rotation.y += dy * Math.min(1, dt * 1.2);
    const droop = n * 0.9; r.tilt.rotation.x += (pitch * (1 - n) + droop - r.tilt.rotation.x) * Math.min(1, dt * 1.2);
    const open = 1 - n * 0.6; for (const p of r.petals) p.scale.y += (open - p.scale.y) * Math.min(1, dt * 2);
  }
}
export const sunflower = {
  id: 'sunflower', category: 'land', label: 'Sunflower', tier: 0, tags: ['flower', 'sun', 'plant', 'clock', 'decor', 'meadow'],
  description: 'Tall sunflower that turns to follow the sun across the sky and droops shut at night.',
  size: [1.2, 3.2, 1.2], scaleMode: 'uniform', props: {},
  buildMesh: (part, kit) => {
    const g = kit.group(); g.add(kit.cyl(0.07, 0.09, 2.6, 0x4fae35, 8));
    for (const [y, s] of [[0.9, 1], [1.6, -1]]) { const l = kit.blob(0.22, 0x52d06a, undefined, 1.6, 0.25, 0.8); l.position.set(s * 0.25, y, 0); l.rotation.z = s * 0.4; g.add(l); }
    const head = kit.group(); head.position.y = 2.6; g.add(head);
    const tilt = kit.group(); head.add(tilt);
    const face = kit.cyl(0.36, 0.36, 0.14, 0x6a3a1a, 18); face.rotation.x = Math.PI / 2; face.position.z = 0.05; tilt.add(face);
    const petals = [];
    for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; const pv = kit.group(); pv.rotation.z = a; pv.position.z = 0.03; const pt = kit.blob(0.12, 0xffd23f, undefined, 0.8, 2.4, 0.3); pt.position.y = 0.34; pv.add(pt); tilt.add(pv); petals.push(pt); }
    const e = kit.eyes(0.08, 0.12); e.position.set(0, -0.05, 0.13); tilt.add(e);
    g.userData.refs = { head, tilt, petals }; return g;
  },
  create: (part, ctx) => new Sunflower(part, ctx),
};

// ------------------------------------------------------------------ day / night door
class DayNightDoor extends Mech {
  constructor(part, ctx) { super(part, ctx); this.openAt = str(part, 'openAt', 'night', ['day', 'night']); this.k = 0; this.open = null; }
  step(dt, ctx) {
    const n = nightK(ctx); const open = this.openAt === 'night' ? n > 0.6 : n < 0.3;
    if (open !== this.open) { if (this.open !== null) { this.sfx('door'); this.burst(this.openAt === 'night' ? 'magic' : 'sparkle', this.world(0, 2, 0.4), { count: 12 }); } this.open = open; this.setColEnabled(2, !open); }
    const k0 = this.k; this.k = Math.max(0, Math.min(1, this.k + (open ? dt : -dt) * 1.4));
    const r = this.refs; if (r.door && k0 !== this.k) { r.door.position.y = -this.k * 3.1; r.door.visible = this.k < 0.99; }
    if (r.emblem) r.emblem.rotation.z += dt * 0.5;
  }
}
export const dayNightDoor = {
  id: 'day_night_door', category: 'contraptions', label: 'Day / Night Door', tier: 1, tags: ['door', 'gate', 'night', 'day', 'clock', 'puzzle'],
  description: 'Stone gate with a sun or moon crest: it only opens at night (or only by day). Pair it with a sun dial or moon altar.',
  size: [4, 4.2, 1], scaleMode: 'uniform',
  props: { openAt: { type: 'select', label: 'Open at', options: ['night', 'day'], default: 'night' } },
  buildMesh: (part, kit) => {
    const night = str(part, 'openAt', 'night', ['day', 'night']) === 'night';
    const g = kit.group(); const st = night ? 0x6a6a90 : 0xd8c8a0;
    g.add(kit.at(kit.box(0.8, 4, 1, st), -1.6, 0), kit.at(kit.box(0.8, 4, 1, st), 1.6, 0), kit.at(kit.box(4, 0.6, 1.1, st), 0, 3.6));
    const door = kit.group(); door.add(kit.box(2.4, 3.1, 0.4, night ? 0x3a3a5a : 0x9a7a4a)); door.position.y = 0;
    for (const x of [-0.6, 0, 0.6]) door.add(kit.at(kit.box(0.08, 3.13, 0.44, 'metalDark'), x, 0));
    g.add(door);
    const emblem = night ? kit.sphere(0.3, 0xd8e4ff, { emissive: 0x6070b0 }) : kit.star ? kit.star(0.35, 0.15, 'gold') : kit.sphere(0.3, 0xffd23f);
    emblem.position.set(0, 3.55, 0.55); g.add(emblem);
    g.userData.refs = { door, emblem }; return g;
  },
  colliders: () => [box(0.8, 4, 1, [-1.6, 0, 0]), box(0.8, 4, 1, [1.6, 0, 0]), box(2.4, 3.3, 0.5, [0, 0, 0]), box(4, 0.6, 1.1, [0, 3.6, 0])],
  halo: { y: 3.85, size: 2.6, color: 0xc8d4ff },
  create: (part, ctx) => new DayNightDoor(part, ctx),
};

export default [skyController, weatherMachine, weatherZone, rainCloud, snowMachine, fogMachine, sunDial, moonAltar, lightningRod, rainbowBridge, tideGauge, floatingBuoy, floatingRaft, campfire, nightLamp, windVane, fireflySwarm, sunflower, dayNightDoor];
