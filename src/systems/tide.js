// W3-03 Level-wide tide. createTide(ctx, deps) -> ctx.tide
// settings.tide = { low: y (default -2), high: y (default 2), period: s per full cycle (default 60), channel: '' (on => high
//   tide), lowChannel: '' (on => low tide), start: 'low'|'high' } — active when settings.tide is an object, or when a part
//   calls ctx.tide.configure({...}) (sky_controller / tide gauge).
// ctx.tide: { active, level (water surface y), low, high, period, phase (0..1, 0 = low), rising, force ('high'|'low'|null),
//   configure(o), update(h), floats() } — one big water collider (MASK.WATER, so swimming, buoyant PhysProps and floaters
//   just work), a camera-following animated water plane, generic floaters: any part with props.floats (or def.floats) rides
//   the tide (entities that set this.floats themselves handle it). Signals: 'tide:high' / 'tide:low' near the extremes.
// V1-07: the plane is the shared sea surface (water/render.js: distance-capped sheet to the horizon, same look as water_sea);
//   ctx.tide.hold(y|null, seconds?) parks the tide at y (rule action waterLevel on 'tide' / null) until hold(null) lets the
//   cycle resume; the camera-underwater view moved to ctx.water (water/underwater.js), which covers the tide too.
//   Air: bubble streams refill it (ctx.water zones), and so does being within 1 m of a floating blob's boundary.
// Air meter (any water): head under water > 2 s drains air over 10 s, then 1 heart every 1.5 s. On when the tide is active or
//   settings.air === true; off with settings.air === false. meterUI(ctx, id, colour, label) is the tiny shared HUD meter.
import * as THREE from 'three';
import { waterVolume } from '../collision/shapes.js';
import { waterMaterial, seaSurface } from '../water/render.js';

const fin = (v, d) => (v !== null && v !== '' && v !== undefined && Number.isFinite(+v) ? +v : d);
const DEPTH = 400, SPAN = 6000;
const _v = new THREE.Vector3();

export function createTide(ctx, deps = {}) {
  const S = ctx.settings || {};
  const col = ctx.world?.collision;
  const owner = { pos: new THREE.Vector3(0, -DEPTH, 0), yaw: 0, scale: new THREE.Vector3(1, 1, 1), isTide: true, alive: true, colliders: [] };
  const T = {
    active: false, level: 0, low: -2, high: 2, period: 60, channel: '', lowChannel: '', phase: 0, rising: true, force: null, t: 0, _col: null, _plane: null, _floaters: [],
    tint: 0x3aa6e0, _hold: null, _holdV: 0,
    // park the tide at y (null releases it back onto its cycle); seconds = how long the move takes (default 3)
    hold(y, seconds = 3) {
      if (y == null || !Number.isFinite(+y)) { this._hold = null; return; }
      this._hold = +y; const s = Math.max(0.01, Number.isFinite(+seconds) ? +seconds : 3);
      this._holdV = Math.max(0.3, Math.abs(this._hold - this.level) / s);
    },
    configure(o = {}) {
      this.low = fin(o.low, this.low); this.high = fin(o.high, this.high);
      if (this.high < this.low) { const k = this.low; this.low = this.high; this.high = k; }
      this.period = Math.max(4, fin(o.period, this.period));
      if (typeof o.channel === 'string') this.channel = o.channel;
      if (typeof o.lowChannel === 'string') this.lowChannel = o.lowChannel;
      if (!this.active) { this.active = true; this.t = o.start === 'high' ? this.period / 2 : 0; this.level = o.start === 'high' ? this.high : this.low; this._build(); }
      this._place();
    },
    _build() {
      if (col && !this._col) { this._col = col.add(waterVolume(SPAN, DEPTH, SPAN, [0, 0, 0], { tag: 'tide' }), owner); }
      if (!this._plane && ctx.root) { this._plane = tidePlane(); ctx.root.add(this._plane); }
      this.scanFloats();
    },
    _place() {
      owner.pos.y = this.level - DEPTH;
      if (this._col) col.refresh(this._col);
    },
    scanFloats() {
      this._floaters.length = 0;
      for (const e of ctx.entities || []) {
        if (!e || e.alive === false || e.floats === true || e.isTide || !e.pos) continue;
        if (!(e.part?.props?.floats === true || e.def?.floats === true)) continue;
        if (e._static) { e._static = false; if (e.object3D) e.object3D.matrixAutoUpdate = true; }
        const sz = e.def?.size?.[1] ?? 1;
        this._floaters.push({ e, y0: e.pos.y, draft: fin(e.part?.props?.draft, Math.min(0.6, sz * 0.35)) * (e.scale?.y || 1), ph: Math.abs(Math.sin(e.pos.x * 12.9898 + e.pos.z * 78.233) * 43758.5453) % 6 });
      }
    },
    update(h) {
      if (this.active) {
        this.t += h;
        const sg = ctx.signals; let target = null;
        if (this.channel && sg?.get(this.channel)) target = this.high; else if (this.lowChannel && sg?.get(this.lowChannel)) target = this.low;
        this.force = target == null ? null : target === this.high ? 'high' : 'low';
        const prev = this.level;
        if (this._hold != null && target == null) {
          this.force = 'hold';
          this.level += Math.max(-this._holdV * h, Math.min(this._holdV * h, this._hold - this.level));
          const k = (this.level - this.low) / Math.max(1e-3, this.high - this.low); const ph = Math.acos(Math.max(-1, Math.min(1, 1 - 2 * k))) / (Math.PI * 2);
          this.t = (this.level >= prev ? ph : 1 - ph) * this.period;
        } else if (target == null) {
          const w = (this.t / this.period) * Math.PI * 2; const k = 0.5 - 0.5 * Math.cos(w);
          const want = this.low + (this.high - this.low) * k;
          const maxV = ((this.high - this.low) * Math.PI) / this.period * 1.6 + 0.2; // ease back onto the cycle after a forced tide
          this.level += Math.max(-maxV * h, Math.min(maxV * h, want - this.level));
        } else {
          const v = Math.max(0.6, ((this.high - this.low) * 2.5) / this.period);
          this.level += Math.max(-v * h, Math.min(v * h, target - this.level));
          // keep the cycle clock in step so letting go continues smoothly
          const k = (this.level - this.low) / Math.max(1e-3, this.high - this.low); const ph = Math.acos(Math.max(-1, Math.min(1, 1 - 2 * k))) / (Math.PI * 2);
          this.t = (this.level >= prev ? ph : 1 - ph) * this.period;
        }
        this.rising = this.level >= prev;
        this.phase = (this.level - this.low) / Math.max(1e-3, this.high - this.low);
        if (this.level !== prev) this._place();
        const hi = this.phase > 0.97, lo = this.phase < 0.03;
        if (hi !== this._hi) { this._hi = hi; try { sg?.set('tide:high', hi); } catch (e) {} }
        if (lo !== this._lo) { this._lo = lo; try { sg?.set('tide:low', lo); } catch (e) {} }
        // floaters
        const tt = ctx.time;
        for (const f of this._floaters) {
          const e = f.e; if (e.alive === false) continue;
          const want = Math.max(f.y0, this.level - f.draft + Math.sin(tt * 1.6 + f.ph) * 0.06);
          if (Math.abs(want - e.pos.y) > 1e-4) e.pos.y = want;
        }
        // the sheet follows the camera (else the player); snapped to 2 m so its rings do not crawl (ripples are world-space)
        if (this._plane) {
          const cam = deps.camera; let x = 0, z = 0;
          if (cam?.matrixWorld) { x = cam.matrixWorld.elements[12]; z = cam.matrixWorld.elements[14]; } else if (ctx.player?.pos) { x = ctx.player.pos.x; z = ctx.player.pos.z; }
          this._plane.position.set(Math.round(x / 2) * 2, this.level, Math.round(z / 2) * 2);
        }
      }
      air(h);
    },
    dispose() { if (this._col) { try { col.remove(this._col); } catch (e) {} this._col = null; } if (this._plane) { this._plane.parent?.remove(this._plane); this._plane = null; } meter?.dispose(); meter = null; },
  };

  // ---- air meter
  const airOn = S.air === true || (S.air !== false && S.sky !== 'undersea');
  let airV = 1, subT = 0, hurtT = 0, meter = null;
  const _ws = {};
  function air(h) {
    const p = ctx.player; if (!p || !p.pos) return;
    // level.ext.player.air (swim.js) owns the air: this meter only draws it, so there is never a second meter (HOOKS3 integrator)
    if (p.airMax > 0) { if (ctx.hud?.ownsAir) { meter?.set(1, false); return; } const v = Math.max(0, Math.min(1, p.airLeft / p.airMax)), show = v < 0.999 && !p.dead; if (show && !meter) meter = meterUI(ctx, 'air', '#5fd0ff', 'AIR'); meter?.set(v, show); return; }
    if (!(airOn && (T.active || S.air === true))) return;
    if (p.dead) { airV = 1; subT = 0; meter?.set(1, false); return; }
    const head = _v.set(p.pos.x, p.pos.y + (p.height ?? 1.6) * 0.9 * (p.scale ?? 1), p.pos.z);
    let under = false; try { const w = ctx.world.waterAt(head, 0); under = !!w && w.surfaceY > head.y; } catch (e) {}
    if (p.mounted || p.invincible) under = false;
    let refill = false;
    if (under && ctx.water?.sample) { // bubble streams refill; a floating blob's boundary counts as air within 1 m
      const s = ctx.water.sample(head, _ws);
      if (s?.air) refill = true; else if (s && s.mode === 'blob' && (s.dist ?? 9) < 1) under = false;
    }
    if (refill) { subT = 0; airV = Math.min(1, airV + h * 2); }
    else if (under) { subT += h; if (subT > 2) airV = Math.max(0, airV - h / 10); }
    else { subT = 0; airV = Math.min(1, airV + h * 0.6); }
    if (airV <= 0) { hurtT -= h; if (hurtT <= 0) { hurtT = 1.5; try { p.hurt?.(1, { from: p.pos.clone().setY(p.pos.y + 2), knockback: false, reason: 'drown' }); ctx.particles?.burst('bubble', head, { count: 8 }); } catch (e) {} } }
    else hurtT = 0.4;
    if (under && subT > 2 && Math.random() < h * 3) ctx.particles?.burst('bubble', head, { count: 1, size: 0.6, speed: 0.3 });
    const show = (under && subT > 2) || airV < 0.999;
    if (show && !meter) meter = meterUI(ctx, 'air', '#5fd0ff', 'AIR');
    meter?.set(airV, show);
  }

  const c = S.tide;
  if (c && typeof c === 'object' && (c.low != null || c.high != null || c.period != null)) T.configure({ ...c, low: c.low ?? -2, high: c.high ?? 2 });
  ctx.rewind?.add({ name: 'tide', get: () => [airV, subT, hurtT], set: (v) => { [airV, subT, hurtT] = v; } }); // checkpoint rewind (play/rewind.js)
  return T;
}

// tide surface: the shared level-wide sea sheet (dense near the camera, reaches ~2 km), choppy toon water, visible from below
function tidePlane() {
  const m = new THREE.Mesh(seaSurface(), waterMaterial('surface', { tint: 0x3aa6e0, style: 'choppy', shore: false }));
  m.name = 'tidePlane'; m.renderOrder = 1; m.frustumCulled = false; m.raycast = () => {};
  const grp = new THREE.Group(); grp.add(m); grp.name = 'tide';
  return grp;
}

// ---------------------------------------------------------------- tiny HUD meters (air / warmth)
let host = null; const meters = new Map();
export function meterUI(ctx, id, colour, label) {
  if (typeof document === 'undefined') return null;
  if (meters.has(id)) return meters.get(id);
  if (!host || !host.isConnected) {
    host = document.createElement('div');
    host.style.cssText = 'position:fixed;left:50%;bottom:118px;transform:translateX(-50%);display:flex;flex-direction:column;gap:6px;align-items:center;pointer-events:none;z-index:30;font:800 11px/1 system-ui,sans-serif;letter-spacing:.08em';
    document.body.appendChild(host);
  }
  const row = document.createElement('div');
  row.style.cssText = 'display:none;align-items:center;gap:8px;padding:5px 10px;border-radius:999px;background:rgba(18,24,40,.55);color:#fff;box-shadow:0 2px 10px rgba(0,0,0,.25);transition:opacity .3s';
  const lb = document.createElement('span'); lb.textContent = label;
  const bar = document.createElement('div'); bar.style.cssText = 'width:150px;height:10px;border-radius:6px;background:rgba(255,255,255,.18);overflow:hidden';
  const fill = document.createElement('div'); fill.style.cssText = `height:100%;width:100%;border-radius:6px;background:${colour};transition:width .12s linear`;
  bar.appendChild(fill); row.append(lb, bar); host.appendChild(row);
  let lastW = -1, lastShow = null;
  const m = {
    set(v, show) {
      if (show !== lastShow) { lastShow = show; row.style.display = show ? 'flex' : 'none'; }
      if (!show) return;
      const w = Math.round(Math.max(0, Math.min(1, v)) * 100); if (w !== lastW) { lastW = w; fill.style.width = w + '%'; fill.style.background = w < 25 ? '#ff5a5a' : colour; }
    },
    dispose() { row.remove(); meters.delete(id); if (host && !host.children.length) { host.remove(); host = null; } },
  };
  meters.set(id, m); return m;
}
