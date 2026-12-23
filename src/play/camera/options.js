// Wave 1 Camera stream. Camera options (camera.md section 12) resolved from the settings stores of CONTRACTS3.md:
//   1. defaults below
//   2. toybox.camera.v1 (STORAGE_KEYS.camera): camera-only options saved by saveCameraSettings()
//   3. toybox.controls.v1 `opts` block (Controls panel, controls.md 6.3): mouseSens, keyLook, keyLookStyle, invertX/Y,
//      follow, zoom, fov, shake, fallLook (null = scheme default)
//   4. the live Bindings object (src/input/Bindings.js, read-only here): bindings.sens {mouse, keyLook, invertX, invertY}
//      and bindings.mouseLook (scheme: false = Two Hands on Keys -> camera follow defaults to High)
//   5. level.ext.camera (maker): follow / preset when not 'player'
// The result is the rig's `settings` object (CONTRACTS3 section 9):
//   { align:'off'|'low'|'normal'|'high', zoom:0|1|2, invertX, invertY, sens, keySens, keyStyle:'smooth'|'stepped',
//     fov, shake (0..1), fallLook }
// Bindings source: ctx.bindings || ctx.input.bindings || loadBindings() (cached per rig). localStorage is always in try/catch.
import { STORAGE_KEYS } from '../../core/constants.js';
import { loadBindings } from '../../input/Bindings.js';

export const ALIGN_K = { off: 0, low: 0.6, normal: 1.1, high: 1.8 };
export const ALIGN_LEVELS = ['off', 'low', 'normal', 'high'];
// zoom presets: distance (m) and rest pitch (deg)
export const ZOOM_PRESETS = [{ name: 'close', dist: 6, pitch: 16 }, { name: 'normal', dist: 9, pitch: 22 }, { name: 'far', dist: 13, pitch: 30 }];
export const DEFAULT_SETTINGS = { align: null, zoom: 1, invertX: false, invertY: false, sens: 1, keySens: 1, keyStyle: 'smooth', fov: 60, shake: 1, fallLook: true, gravityTurn: 'normal' };

const num = (v, a, b, d) => { const n = +v; return v === null || v === undefined || v === '' || !Number.isFinite(n) ? d : Math.min(b, Math.max(a, n)); };
const zoomIdx = (v, d) => { if (typeof v === 'number' && v >= 0 && v <= 2) return Math.round(v); const i = ZOOM_PRESETS.findIndex((z) => z.name === String(v || '').toLowerCase()); return i >= 0 ? i : d; };
const alignOf = (v, d) => { const s = String(v ?? '').toLowerCase(); return ALIGN_LEVELS.includes(s) ? s : d; };

function readJSON(key) { try { const s = globalThis.localStorage?.getItem(key); return s ? JSON.parse(s) : null; } catch (e) { return null; } }
export function saveCameraSettings(patch) {
  const cur = readJSON(STORAGE_KEYS.camera) || {};
  const next = { ...cur, ...patch, v: 1 };
  try { globalThis.localStorage?.setItem(STORAGE_KEYS.camera, JSON.stringify(next)); return true; } catch (e) { return false; }
}

export function findBindings(ctx, cache) {
  const b = ctx?.bindings || ctx?.input?.bindings;
  if (b && typeof b === 'object') return b;
  if (cache && cache.b !== undefined) return cache.b;
  let lb = null; try { lb = loadBindings(); } catch (e) { lb = null; }
  if (cache) cache.b = lb;
  return lb;
}

// resolve all sources into `out` (mutated, returned)
export function resolveCameraSettings(ctx, out = {}, cache = {}) {
  const s = { ...DEFAULT_SETTINGS };
  const cam = readJSON(STORAGE_KEYS.camera);
  if (cam && typeof cam === 'object') {
    s.align = alignOf(cam.align, s.align); s.zoom = zoomIdx(cam.zoom, s.zoom); s.invertX = !!(cam.invertX ?? s.invertX); s.invertY = !!(cam.invertY ?? s.invertY);
    s.sens = num(cam.sens, 0.2, 3, s.sens); s.keySens = num(cam.keySens, 0.5, 2, s.keySens); s.keyStyle = cam.keyStyle === 'stepped' ? 'stepped' : s.keyStyle;
    s.fov = num(cam.fov, 50, 75, s.fov); s.shake = num(cam.shake, 0, 1, s.shake); if (cam.fallLook != null) s.fallLook = !!cam.fallLook;
    if (['slow', 'normal', 'fast', 'instant'].includes(cam.gravityTurn)) s.gravityTurn = cam.gravityTurn; // how fast the view follows a change of gravity
  }
  const ctl = readJSON(STORAGE_KEYS.controls); const o = ctl && typeof ctl.opts === 'object' && ctl.opts ? ctl.opts : null;
  if (o) {
    s.sens = num(o.mouseSens, 0.2, 3, s.sens); s.keySens = num(o.keyLook, 0.5, 2, s.keySens);
    if (o.keyLookStyle) s.keyStyle = o.keyLookStyle === 'stepped' ? 'stepped' : 'smooth';
    if (o.invertX != null) s.invertX = !!o.invertX; if (o.invertY != null) s.invertY = !!o.invertY;
    s.align = alignOf(o.follow, s.align); if (o.zoom != null) s.zoom = zoomIdx(o.zoom, s.zoom);
    s.fov = num(o.fov, 50, 75, s.fov); s.shake = num(o.shake, 0, 1, s.shake); if (o.fallLook != null) s.fallLook = !!o.fallLook;
  }
  const b = findBindings(ctx, cache);
  let mouseLook = true;
  if (b) {
    const bs = b.sens;
    if (bs && typeof bs === 'object') {
      s.sens = num(bs.mouse, 0.2, 3, s.sens); s.keySens = num(bs.keyLook, 0.5, 2, s.keySens);
      if (bs.invertX != null) s.invertX = !!bs.invertX; if (bs.invertY != null) s.invertY = !!bs.invertY;
      if (bs.follow != null) s.align = alignOf(bs.follow, s.align);
    }
    try { mouseLook = b.mouseLook !== false; } catch (e) { mouseLook = true; }
  }
  if (!s.align) s.align = mouseLook ? 'normal' : 'high';
  // maker overrides (level settings)
  const lc = ctx?.level?.ext?.camera || ctx?.worldRef?.level?.ext?.camera;
  if (lc && typeof lc === 'object') {
    const f = String(lc.follow ?? '').toLowerCase(); if (ALIGN_LEVELS.includes(f)) s.align = f;
  }
  s.mouseLook = mouseLook;
  return Object.assign(out, s);
}

// level-wide camera settings (camera.md 9.2) with defaults
export function levelCamera(ctx) {
  const lc = ctx?.level?.ext?.camera || ctx?.worldRef?.level?.ext?.camera || {};
  const D = Math.PI / 180;
  const pmin = num(lc.pitchMin, -25, 75, -25), pmax = num(lc.pitchMax, -25, 80, 75);
  const dmin = num(lc.distMin, 2, 40, 4), dmax = num(lc.distMax, 2, 60, 16);
  return {
    preset: lc.preset != null ? zoomIdx(lc.preset, null) : null,
    style: ['free', 'side2d', 'topdown', 'fixed-rooms'].includes(lc.style) ? lc.style : 'free',
    pitchMin: Math.min(pmin, pmax) * D, pitchMax: Math.max(pmin, pmax) * D,
    distMin: Math.min(dmin, dmax), distMax: Math.max(dmin, dmax),
    startYaw: Number.isFinite(+lc.startYaw) && lc.startYaw !== null && lc.startYaw !== '' ? +lc.startYaw * D : null,
    startPitch: Number.isFinite(+lc.startPitch) && lc.startPitch !== null && lc.startPitch !== '' ? +lc.startPitch * D : null,
    styleYaw: Number.isFinite(+lc.styleYaw) ? +lc.styleYaw : 0,
    // F5 maker control (level-wide; cam_volume limits narrow these further where they apply):
    //   manual 'full'|'limited'|'none' (player look), seeThrough 'auto'|'never' (no dither / silhouette / looking through
    //   walls anywhere), yawRange deg (+ yawCentre deg): the camera stays within ±range of that direction,
    //   photo 'free'|'near'|'off' + photoRadius m (photo mode camera: collides always; near = within photoRadius of the
    //   gameplay lens; off = no flying), limited: pitchMin / pitchMax / distMin / distMax given -> enforced as hard limits
    manual: ['full', 'limited', 'none'].includes(lc.manual) ? lc.manual : 'full',
    seeThrough: lc.seeThrough === 'never' || lc.seeThrough === false ? 'never' : 'auto',
    yawRange: +lc.yawRange > 0 && +lc.yawRange < 180 ? +lc.yawRange * D : null,
    yawC: Number.isFinite(+lc.yawCentre) && lc.yawCentre !== null && lc.yawCentre !== '' ? +lc.yawCentre * D : 0,
    photo: ['free', 'near', 'off'].includes(lc.photo) ? lc.photo : 'free',
    photoRadius: num(lc.photoRadius, 1, 90, 6),
    limited: lc.pitchMax != null || lc.distMax != null || lc.pitchMin != null || lc.distMin != null,
  };
}
