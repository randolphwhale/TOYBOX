// W3-04 Clockwork Sky. createClock(ctx, deps) -> ctx.clock
// settings.clock = { start: hours 0..24 (default 12), speed: 1 = one full day per 4 real minutes (0 = frozen),
//   dayLength?: seconds per day (overrides speed) }. No settings.clock => inactive (legacy: the level's sky as-is), but
//   a part may call ctx.clock.configure({start, speed}) (sky_controller / sun dial) to switch it on.
// ctx.clock: { active, hours, speed, phase ('dawn'|'day'|'dusk'|'night'), night (0..1), isNight, configure(o), set(h), setSpeed(s), update(h) }
// Signals: 'time:dawn' | 'time:day' | 'time:dusk' | 'time:night' (exactly one is on), events 'time' (phase, hours).
// Night halos: one additive Points cloud (single draw call) over lamp-like parts, faded by the night factor.
import { createCalendar, localTime } from './calendar.js';
import { timeSource } from './sky.js';
import * as THREE from 'three';

export const PHASES = ['dawn', 'day', 'dusk', 'night'];
export const phaseOf = (h) => { h = ((h % 24) + 24) % 24; return h >= 5 && h < 7.5 ? 'dawn' : h >= 7.5 && h < 17 ? 'day' : h >= 17 && h < 19.5 ? 'dusk' : 'night'; };
// night factor matching gfx/environment.js keyframes (night 1, dawn 0.3, day 0, dusk 0.25)
const TRACK = [[0, 1], [4.6, 1], [6, 0.3], [7.8, 0], [16.2, 0], [18, 0.25], [19.4, 1], [24, 1]];
export function nightOf(h) {
  h = ((h % 24) + 24) % 24; let i = 0; while (i < TRACK.length - 2 && h >= TRACK[i + 1][0]) i++;
  const [h0, a] = TRACK[i], [h1, b] = TRACK[i + 1]; let f = (h - h0) / (h1 - h0); f = f * f * (3 - 2 * f); return a + (b - a) * f;
}
const SKY_PHASE = { night: 'night', neon: 'night', space: 'night', nebula: 'night', sunset: 'dusk', dawn: 'dawn' };
const fin = (v, d) => (Number.isFinite(+v) && v !== null && v !== '' ? +v : d);

export function createClock(ctx, deps = {}) {
  const env = deps.env || null;
  const settings = ctx.settings || {};
  const clock = {
    active: false, hours: 12, speed: 0, phase: SKY_PHASE[settings.sky] || 'day', night: 0, isNight: false, _sent: null, _halo: null, _jumps: 0, realNow: deps.calendarNow || localTime,
    configure(o = {}) {
      if (this.calendar) return;
      this.active = true;
      if (o.start != null) this.hours = ((fin(o.start, 12) % 24) + 24) % 24;
      if (o.dayLength != null && fin(o.dayLength, 0) > 0) this.speed = 24 / fin(o.dayLength, 240);
      else if (o.speed != null) this.speed = Math.max(0, Math.min(40, fin(o.speed, 1))) * 0.1; // game hours / s
      this._apply();
    },
    set(h) { this._jumps++; if (this.calendar) return this.calendar.setHour(h); if (!Number.isFinite(+h)) return; if (!this.active) this.configure({ start: h, speed: 0 }); else { this.hours = ((+h % 24) + 24) % 24; this._apply(); } },
    setSpeed(s) { if (this.calendar) return; if (!this.active) this.configure({ speed: s }); else this.speed = Math.max(0, fin(s, 0)) * 0.1; },
    // advance by game hours (used by sun dials: "skip to night")
    skipTo(phase) { if (ctx.sky?.owns) { ctx.sky.skipTo(phase); return; } const H = { dawn: 6, day: 12, dusk: 18, night: 22 }[phase]; if (H != null) this.set(H); },
    _apply() {
      if (!this.active) return;
      this.night = nightOf(this.hours); this.isNight = this.night > 0.6;
      this.phase = phaseOf(this.hours);
      if (!this._held) try { env?.setClock?.(this.hours); } catch (e) {}
      this._emit();
    },
    // a rule's sky stays up until a rule brings the level's own sky back
    holdSky(on) { this._held = !!on; if (on) try { env?.setClock?.(null); } catch (e) {} },
    _emit() {
      if (this._sent === this.phase) return;
      const prev = this._sent; this._sent = this.phase;
      try {
        if (prev) ctx.signals?.set('time:' + prev, false);
        ctx.signals?.set('time:' + this.phase, true);
        ctx.events?.emit('time', this.phase, this.hours);
      } catch (e) { console.error('[clock]', e); }
    },
    update(h) {
      if (this.calendar) this.calendar.update(h);
      else if (this.active) {
        if (this.speed > 0) { this.hours = (this.hours + this.speed * h) % 24; this._acc = (this._acc || 0) + h; if (this._acc >= 1 / 30) { this._acc = 0; this._apply(); } }
        else if (!this._sent) this._apply();
      } else if (!this._sent) { this.night = SKY_PHASE[settings.sky] === 'night' ? 1 : 0; this.isNight = this.night > 0.6; this._emit(); }
      if (this._halo) this._halo.update(this.active ? this.night : (env?.clockInfo?.().night ?? this.night));
    },
    dispose() { try { env?.setClock?.(null); } catch (e) {} this._halo?.dispose(); this._halo = null; },
  };
  const src = timeSource(settings), c = src.clock; // settings.time (the level's Sky settings) or the older clock / calendar
  if (['computer', 'simulated', 'story'].includes(src.calendar?.source)) createCalendar(ctx, clock, src.calendar, deps.calendarNow);
  else if (c && typeof c === 'object' && (c.start != null || c.speed != null || c.dayLength != null)) clock.configure({ start: c.start ?? 12, speed: c.speed ?? 1, dayLength: c.dayLength });
  return clock;
}

// ---------------------------------------------------------------- night halos (lamp-like parts glow at night)
const LAMP_RE = /lamp|lantern|torch|candle|brazier|campfire|beacon|streetlight|chandelier|neon_sign/i;
const NO_HALO_CAT = new Set(['enemies', 'gear', 'spells', 'pickups']);
const _b = new THREE.Box3();
// world: World instance. Collects halos from def.halo ({y, size, color}) or lamp-like ids (top of the bounding box).
export function buildNightHalos(world) {
  const pts = [], cols = [], sizes = [];
  for (const e of world.entities) {
    const def = e.def; if (!def || !e.object3D || e.alive === false) continue;
    let h = def.halo;
    if (!h) { if (NO_HALO_CAT.has(def.category) || !LAMP_RE.test(def.id)) continue; h = {}; }
    if (h === false) continue;
    let y;
    if (h.y != null) y = e.pos.y + h.y * (e.scale?.y || 1);
    else { try { e.object3D.updateMatrixWorld(true); _b.setFromObject(e.object3D); y = _b.max.y - 0.25; if (!Number.isFinite(y)) y = e.pos.y + 2; } catch (err) { y = e.pos.y + 2; } }
    pts.push(e.pos.x, y, e.pos.z);
    const c = new THREE.Color(h.color ?? 0xffc46a); cols.push(c.r, c.g, c.b); sizes.push((h.size ?? 3.2) * 0.75 * (e.scale?.x || 1));
    if (pts.length > 3 * 400) break;
  }
  if (!pts.length) return null;
  // camera-facing quads (billboarded in the vertex shader), one InstancedMesh = one draw call
  const n = sizes.length, geo = new THREE.PlaneGeometry(1, 1);
  const mat = new THREE.ShaderMaterial({
    uniforms: { amount: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    vertexShader: `varying vec2 vUv; varying vec3 vC; void main(){ vUv = uv; vC = vec3(1.0);
      #ifdef USE_INSTANCING_COLOR
        vC = instanceColor;
      #endif
      vec4 c = modelViewMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0); float s = length(instanceMatrix[0].xyz);
      c.xy += position.xy * s; c.z += s * 0.3; gl_Position = projectionMatrix * c; }`,
    fragmentShader: `uniform float amount; varying vec2 vUv; varying vec3 vC; void main(){ float d = length(vUv - 0.5) * 2.0; float a = max(0.0, 1.0 - d); a = a * a * (0.6 + 0.4 * a) + (1.0 - smoothstep(0.0, 0.3, d)) * 0.35; gl_FragColor = vec4(vC * a * amount * 0.6, 1.0); }`,
  });
  const p = new THREE.InstancedMesh(geo, mat, n); p.frustumCulled = false; p.renderOrder = 5; p.name = 'nightHalos'; p.visible = false; p.castShadow = p.receiveShadow = false;
  const m4 = new THREE.Matrix4(), c3 = new THREE.Color();
  for (let i = 0; i < n; i++) { const s = sizes[i]; m4.makeScale(s, s, s).setPosition(pts[i * 3], pts[i * 3 + 1], pts[i * 3 + 2]); p.setMatrixAt(i, m4); p.setColorAt(i, c3.setRGB(cols[i * 3], cols[i * 3 + 1], cols[i * 3 + 2])); }
  world.root.add(p);
  return {
    points: p,
    update(night) { const a = Math.max(0, (night - 0.25) / 0.75); p.visible = a > 0.02; mat.uniforms.amount.value = a; },
    dispose() { p.parent?.remove(p); geo.dispose(); mat.dispose(); p.dispose?.(); },
  };
}
