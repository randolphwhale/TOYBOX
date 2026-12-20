// W3-16 Director's Chair, rewritten for v3 by V2-09 Story. Scripted cutscenes: a timeline of camera shots (cut / glide / arc /
// push-in transitions; still, dolly, push, pull, pan, crane, orbit and follow moves; look-at tracking), actor moves along paths,
// speaker captions, signals, sounds and screen effects. One Director per play ctx: director(ctx).
//
// Cutscene data (level.ext.cutscenes[name], GameProject story.cutscenes[name]):
//   { title?, subtitle?, color?, opts?: { skippable=true, freezeHero=true, freezeEnemies=true, once=false (once per save / run),
//       letterbox=true, start: 'rule'|'levelStart'|'entrance', entrance?: name },
//     tracks: [
//       { kind:'camera', shots:[{ pos:[x,y,z], look:[x,y,z], trans:'cut'|'glide'|'arc'|'push', dur (transition s), hold (s),
//                                 ease, fov, move:'still'|'dolly'|'push'|'pull'|'pan'|'crane'|'orbit'|'follow', to:[x,y,z] (dolly end),
//                                 lookTo:[x,y,z] (pan end), amount (push / pull share, crane metres), target:'@hero'|name (look-at
//                                 tracking; follow keeps the offset), orbit:{deg:true, from, to, radius?, height?}, shake, caption }] },
//       { kind:'actor', target:'@hero'|name|$group, keys:[{ at, dur?, do:'walk'|'run'|'move'|'jump'|'teleport'|'face'|'emote'|
//                                 'appear'|'vanish', pts:[[x,y,z]...], to:[x,y,z], face:[x,y,z], yaw (deg), value (emote) }] },
//       { kind:'words', items:[{ at, dur?, text, who?, wait? (pause until a key press) }] },
//       { kind:'signal', items:[{ at, channel?, pulse?=true, rule?, action?:{do...} }] },
//       { kind:'sound', items:[{ at, kind:'sfx'|'music'|'silence', value }] },
//       { kind:'screen', items:[{ at, dur?, fx:'fadeOut'|'fadeIn'|'flash'|'shake'|'letterboxOn'|'letterboxOff'|'title', text?, sub?,
//                                 value?, color? }] } ] }
//   Legacy shots arrays ({pos, look (Vector3 | entity), dur, hold, ease, fov, caption, shake, orbit:{center, radius, height,
//   from, to (radians)}}) play unchanged through play(shots, opts) and as `cs.shots`.
//
// API (director(ctx)):
//   play(shots, opts) -> bool      opts: {title, subtitle, color, letterbox=true, lockControls=true, skippable=true, freeze=true,
//                                  onEnd(skipped), channelOut, priority=0}
//   playCutscene(nameOrSpec, opts) -> bool   (opts as play + {name, force (ignore once)})
//   stop(skipped) (a skip fast-forwards: remaining signals fire, actors land on their final poses) / active / t / length /
//   tick(dt) (repeated calls in one substep are ignored) / update / frameUpdate / dispose / reset.
//   ctx.cutscenes = { play(name, opts) -> false when there is no such cutscene, stop(skip), has(name), names(), active, director }
//   Events: ctx.events 'cutscene' {name, start:true} / {name, done:true, skipped}.
//   Level-start cutscenes (opts.start 'levelStart', or 'entrance' + ctx.gameInfo.entrance) play once per play session.
// Pure helpers (editor preview + tests share them with play): normalizeShot, normalizeCutscene, cutsceneLength, shotPose,
//   sampleCamera, actorPose, CUT_TRACK_KINDS, SHOT_MOVES, SHOT_TRANS, ACTOR_DOS, SCREEN_FX.
//   bossIntro(ctx, entity, {title, subtitle}) -> orbiting reveal of a boss (def.intro {title, subtitle, color, dist, height, dur}).
// Camera: while a cutscene plays ctx.cutscene = true; the camera rig stands down and the director drives the THREE camera from
// frameUpdate (shots are kept out of walls by _unclip); afterwards the rig blends back (CameraRig) or the director's own 0.6 s blend.
import * as THREE from 'three';
import { cutsceneUI } from '../ui/hud/cutscene.js';
import { makePath } from '../motion/Path.js';

const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
export const EASES = {
  linear: (t) => t,
  smooth: (t) => t * t * (3 - 2 * t),
  in: (t) => t * t * t,
  out: (t) => 1 - (1 - t) ** 3,
  inOut: (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2),
  back: (t) => { const c = 1.70158; return 1 + (c + 1) * (t - 1) ** 3 + c * (t - 1) ** 2; },
  cut: () => 1,
};
export const EASE_NAMES = Object.keys(EASES);
export const CUT_TRACK_KINDS = ['camera', 'actor', 'words', 'signal', 'sound', 'screen'];
export const SHOT_TRANS = ['cut', 'glide', 'arc', 'push'];
export const SHOT_MOVES = ['still', 'dolly', 'push', 'pull', 'pan', 'crane', 'orbit', 'follow'];
export const ACTOR_DOS = ['walk', 'run', 'move', 'jump', 'teleport', 'face', 'emote', 'appear', 'vanish'];
export const SCREEN_FX = ['fadeOut', 'fadeIn', 'flash', 'shake', 'letterboxOn', 'letterboxOff', 'title'];
const WALK = 2.2, RUN = 5.5;
const num = (v, d) => (v !== '' && v != null && Number.isFinite(+v) ? +v : d);
const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const arr3 = (p) => (Array.isArray(p) && p.length >= 3 ? [num(p[0], 0), num(p[1], 0), num(p[2], 0)] : null);
const v3 = (p, out = new THREE.Vector3()) => (p?.isVector3 ? out.copy(p) : Array.isArray(p) ? out.set(+p[0] || 0, +p[1] || 0, +p[2] || 0) : p?.pos?.isVector3 ? out.copy(p.pos) : p && typeof p === 'object' && Number.isFinite(p.x) ? out.set(p.x, p.y, p.z) : out.set(0, 0, 0));
const LOCK_KEYS = ['jump', 'crouch', 'action', 'attack', 'aim', 'cast', 'swap', 'drop', 'respawn'];
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _o = new THREE.Vector3(), _d = new THREE.Vector3(), _e = new THREE.Vector3();
const dirs = new WeakMap();

// ------------------------------------------------------------------ data
export function normalizeShot(s) {
  if (!isObj(s)) return null;
  const ease = EASES[s.ease] ? s.ease : 'smooth';
  const trans = SHOT_TRANS.includes(s.trans) ? s.trans : ease === 'cut' ? 'cut' : 'glide';
  let dur = Math.max(0, num(s.dur, trans === 'cut' ? 0 : 1.5)); if (trans === 'cut') dur = 0;
  const o = { ...s, trans, dur, hold: Math.max(0, num(s.hold, 0.6)), ease: trans === 'cut' ? 'cut' : ease, move: SHOT_MOVES.includes(s.move) ? s.move : s.orbit ? 'orbit' : 'still' };
  if (s.fov != null) o.fov = Math.min(110, Math.max(10, num(s.fov, 60)));
  return o;
}
const asTracks = (cs) => (Array.isArray(cs) ? [{ kind: 'camera', shots: cs }] : Array.isArray(cs?.tracks) ? cs.tracks : Array.isArray(cs?.shots) ? [{ kind: 'camera', shots: cs.shots }] : []);
export function normalizeCutscene(cs) {
  const out = { shots: [], actors: [], words: [], signals: [], sounds: [], screen: [], opts: {}, title: '', subtitle: '', color: null };
  if (!cs) return finish(out);
  if (isObj(cs)) { out.title = typeof cs.title === 'string' ? cs.title : ''; out.subtitle = typeof cs.subtitle === 'string' ? cs.subtitle : ''; out.color = cs.color ?? null; out.opts = isObj(cs.opts) ? { ...cs.opts } : {}; }
  for (const tr of asTracks(cs)) {
    if (!isObj(tr)) continue;
    const kind = tr.kind || (Array.isArray(tr.shots) ? 'camera' : Array.isArray(tr.keys) ? 'actor' : 'words');
    if (kind === 'camera') for (const s of tr.shots || []) { const n = normalizeShot(s); if (n) out.shots.push(n); }
    else if (kind === 'actor') { const keys = (tr.keys || []).filter(isObj).map((k) => normKey(k)).filter(Boolean).sort((a, b) => a.at - b.at); if (keys.length) out.actors.push({ target: String(tr.target ?? '@hero'), keys }); }
    else {
      const list = (tr.items || []).filter(isObj).map((it) => ({ ...it, at: Math.max(0, num(it.at, 0)) })).sort((a, b) => a.at - b.at);
      if (kind === 'words') for (const w of list) { const text = String(w.text ?? ''); if (text || w.dialogue) out.words.push({ ...w, text, dur: Math.max(0.4, num(w.dur, 1.2 + text.length * 0.055)) }); }
      else if (kind === 'signal') out.signals.push(...list);
      else if (kind === 'sound') out.sounds.push(...list);
      else if (kind === 'screen') for (const f of list) out.screen.push({ ...f, fx: SCREEN_FX.includes(f.fx) ? f.fx : 'flash', dur: Math.max(0, num(f.dur, f.fx === 'flash' ? 0.35 : f.fx === 'shake' ? 0.6 : f.fx === 'title' ? 2.6 : 0.8)) });
    }
  }
  return finish(out);
}
function normKey(k) {
  const d = ACTOR_DOS.includes(k.do) ? k.do : 'move';
  const o = { ...k, do: d, at: Math.max(0, num(k.at, 0)) };
  if (Array.isArray(k.pts)) o.pts = k.pts.map(arr3).filter(Boolean);
  if (k.to) o.to = arr3(k.to);
  if (k.face) o.face = arr3(k.face);
  if (d === 'walk' || d === 'run' || d === 'move') { if (!o.pts?.length && o.to) o.pts = [o.to]; if (!o.pts?.length) return null; }
  if (d === 'jump' && !o.to && o.pts?.length) o.to = o.pts[o.pts.length - 1];
  if ((d === 'jump' || d === 'teleport') && !o.to) return null;
  return o;
}
function finish(o) {
  let camT = 0; for (const s of o.shots) { s.t0 = camT; camT += s.dur + s.hold; s.t1 = camT; }
  let len = camT;
  for (const a of o.actors) { // durations follow from path lengths: walk them in order (start = first point; the real start differs a little)
    let pos = null;
    for (const k of a.keys) {
      if (!pos) pos = [...(k.pts?.[0] || k.to || [0, 0, 0])];
      const d = keyDuration(k, pos); k.estDur = d; len = Math.max(len, k.at + d);
      if (k.pts?.length) pos = [...k.pts[k.pts.length - 1]]; else if (k.to) pos = [...k.to];
    }
  }
  for (const w of o.words) len = Math.max(len, w.at + w.dur);
  for (const s of [...o.signals, ...o.sounds]) len = Math.max(len, s.at + 0.05);
  for (const f of o.screen) len = Math.max(len, f.at + f.dur);
  o.camLength = camT; o.length = len; return o;
}
export const cutsceneLength = (cs) => (cs?.length != null && Array.isArray(cs.shots) && cs.camLength != null ? cs.length : normalizeCutscene(cs).length);

// ------------------------------------------------------------------ camera sampling (pure; resolve(name) -> Vector3 | null)
function lookPoint(s, resolve, out) {
  if (s.target != null && s.target !== '') { const p = resolve?.(s.target); if (p) { out.copy(p); return true; } }
  if (s.look?.isActor || (s.look?.pos?.isVector3 && s.look.body)) { v3(s.look, out); out.y += (s.look.body?.height ?? 1.5) * 0.6; return true; }
  v3(s.look, out); return false;
}
// shot's own pose at u in [0, 1] across its whole time (transition + hold)
export function shotPose(s, u, resolve, outPos, outLook) {
  const k = EASES.smooth(clamp01(u));
  if (s.orbit && (s.move === 'orbit' || !s.pos)) {
    const o = s.orbit;
    if (o.deg) {
      const c = lookPoint(s, resolve, _e); if (!c && o.center) v3(o.center, _e);
      const base = s.pos ? v3(s.pos, _d) : _d.set(_e.x, _e.y + 3, _e.z + 8);
      const dx = base.x - _e.x, dz = base.z - _e.z;
      const r = num(o.radius, Math.max(1.5, Math.hypot(dx, dz))), h = num(o.height, base.y - _e.y);
      const a0 = Math.atan2(dx, dz), a = a0 + ((num(o.from, 0) + (num(o.to, 90) - num(o.from, 0)) * k) * Math.PI) / 180;
      outPos.set(_e.x + Math.sin(a) * r, _e.y + h, _e.z + Math.cos(a) * r); outLook.copy(_e); return;
    }
    const c = v3(o.center, _e); const a = (o.from ?? 0) + ((o.to ?? 0) - (o.from ?? 0)) * clamp01(u);
    outPos.set(c.x + Math.sin(a) * (o.radius ?? 6), c.y + (o.height ?? 2), c.z + Math.cos(a) * (o.radius ?? 6));
    if (s.look != null || s.target) lookPoint(s, resolve, outLook); else outLook.copy(c);
    return;
  }
  v3(s.pos, outPos);
  const tracked = lookPoint(s, resolve, outLook);
  switch (s.move) {
    case 'dolly': if (s.to) { v3(s.to, _d); outPos.lerp(_d, k); } break;
    case 'push': case 'pull': { const amt = num(s.amount, 0.35) * (s.move === 'pull' ? -1 : 1); _d.copy(outLook).sub(outPos); outPos.addScaledVector(_d, amt * k); break; }
    case 'crane': outPos.y += num(s.amount, 3) * k; break;
    case 'pan': if (s.lookTo && !tracked) { v3(s.lookTo, _d); outLook.lerp(_d, k); } break;
    case 'follow': if (tracked && s.look) { const l0 = v3(s.look, _d); outPos.add(_c.copy(outLook).sub(l0)); } break;
    default: break;
  }
}
// camera at timeline t: blends from `start` ({pos, look, fov}) into shot 0, then shot to shot. out = {pos, look, fov, idx, k}
export function sampleCamera(C, t, start, resolve, out = { pos: new THREE.Vector3(), look: new THREE.Vector3(), fov: 60, idx: -1, k: 1 }) {
  const shots = C.shots; if (!shots.length) { out.pos.copy(start.pos); out.look.copy(start.look); out.fov = start.fov ?? 60; out.idx = -1; return out; }
  let i = 0; while (i < shots.length - 1 && t >= shots[i].t1) i++;
  const s = shots[i], lt = Math.max(0, t - s.t0), span = Math.max(1e-3, s.dur + s.hold);
  const fromPos = _a, fromLook = _b; let fovA;
  if (i === 0) { fromPos.copy(start.pos); fromLook.copy(start.look); fovA = start.fov ?? 60; }
  else { const p = shots[i - 1]; shotPose(p, 1, resolve, fromPos, fromLook); fovA = p.fov ?? start.fov ?? 60; }
  const tp = new THREE.Vector3(), tl = new THREE.Vector3();
  shotPose(s, lt / span, resolve, tp, tl);
  const k = s.trans === 'cut' || s.dur <= 0 ? 1 : (EASES[s.ease] || EASES.smooth)(clamp01(lt / s.dur));
  out.look.copy(fromLook).lerp(tl, k);
  if (s.trans === 'arc' && k < 1) { // swing around the look point: interpolate yaw / pitch / distance
    const a = _c.copy(fromPos).sub(out.look), b = _d.copy(tp).sub(out.look);
    const ra = a.length() || 1, rb = b.length() || 1, ya = Math.atan2(a.x, a.z); let yb = Math.atan2(b.x, b.z);
    while (yb - ya > Math.PI) yb -= Math.PI * 2; while (yb - ya < -Math.PI) yb += Math.PI * 2;
    const pa = Math.asin(Math.max(-1, Math.min(1, a.y / ra))), pb = Math.asin(Math.max(-1, Math.min(1, b.y / rb)));
    const y = ya + (yb - ya) * k, p = pa + (pb - pa) * k, r = ra + (rb - ra) * k;
    out.pos.set(out.look.x + Math.sin(y) * Math.cos(p) * r, out.look.y + Math.sin(p) * r, out.look.z + Math.cos(y) * Math.cos(p) * r);
  } else out.pos.copy(fromPos).lerp(tp, k);
  if (s.trans === 'push' && k < 1) { const d = _c.copy(out.look).sub(out.pos); out.pos.addScaledVector(d, 0.18 * Math.sin(k * Math.PI)); }
  const fovB = s.fov ?? fovA; out.fov = fovA + (fovB - fovA) * k;
  if (s.trans === 'push') out.fov -= 6 * Math.sin(k * Math.PI);
  out.idx = i; out.k = k; out.u = lt / span;
  return out;
}

// ------------------------------------------------------------------ actor sampling (pure)
const pathCache = new WeakMap();
function keyPath(k, from) {
  let c = pathCache.get(k);
  const fx = Math.round(from[0] * 100), fz = Math.round(from[2] * 100), fy = Math.round(from[1] * 100);
  if (c && c.fx === fx && c.fy === fy && c.fz === fz) return c.path;
  const pts = [from, ...k.pts];
  if (Math.hypot(k.pts[0][0] - from[0], k.pts[0][2] - from[2]) < 0.05) pts.shift();
  const path = makePath({ pts: pts.length >= 2 ? pts : [from, from], curve: pts.length > 2 ? 'smooth' : 'line' });
  pathCache.set(k, { fx, fy, fz, path }); return path;
}
export function keyDuration(k, from) {
  if (k.do === 'walk' || k.do === 'run' || k.do === 'move') { if (k.dur > 0) return +k.dur; const L = keyPath(k, from).length; return Math.max(0.3, L / (k.do === 'run' ? RUN : k.do === 'walk' ? WALK : 3.5)); }
  if (k.do === 'jump') return k.dur > 0 ? +k.dur : 0.8;
  if (k.do === 'face') return k.dur > 0 ? +k.dur : 0.35;
  return 0;
}
// pose of an actor track at t, starting from base {pos:[x,y,z], yaw (rad)} -> {pos, yaw, speed, moving, visible, key}
export function actorPose(keys, t, base, out = {}) {
  const pos = [...(base.pos || [0, 0, 0])]; let yaw = base.yaw || 0, speed = 0, moving = false, visible = base.visible !== false, cur = null;
  const tmp = { x: 0, y: 0, z: 0 };
  for (const k of keys) {
    if (k.at > t) break;
    const dur = keyDuration(k, pos), u = dur > 0 ? clamp01((t - k.at) / dur) : 1, active = t < k.at + dur;
    switch (k.do) {
      case 'walk': case 'run': case 'move': {
        const path = keyPath(k, pos), e = k.do === 'move' ? EASES.smooth(u) : u;
        const s = path.length * e; path.at(s, tmp); const tg = path.tangentAt(Math.min(path.length, s + 0.01), {});
        pos[0] = tmp.x; pos[1] = tmp.y; pos[2] = tmp.z;
        if (Math.hypot(tg.x, tg.z) > 1e-3 && path.length > 0.05) yaw = Math.atan2(tg.x, tg.z);
        if (active) { moving = true; speed = path.length / Math.max(0.1, dur); cur = k; }
        break;
      }
      case 'jump': {
        const to = k.to, h = num(k.height, Math.max(1.2, Math.hypot(to[0] - pos[0], to[2] - pos[2]) * 0.3));
        const ny = pos[1] + (to[1] - pos[1]) * u + Math.sin(u * Math.PI) * h;
        if (Math.hypot(to[0] - pos[0], to[2] - pos[2]) > 0.05) yaw = Math.atan2(to[0] - pos[0], to[2] - pos[2]);
        pos[0] += (to[0] - pos[0]) * u; pos[2] += (to[2] - pos[2]) * u; pos[1] = ny;
        if (active) { moving = true; cur = k; }
        break;
      }
      case 'teleport': pos[0] = k.to[0]; pos[1] = k.to[1]; pos[2] = k.to[2]; if (k.yaw != null) yaw = (num(k.yaw, 0) * Math.PI) / 180; break;
      case 'face': {
        let want = k.face ? Math.atan2(k.face[0] - pos[0], k.face[2] - pos[2]) : (num(k.yaw, 0) * Math.PI) / 180;
        let d = want - yaw; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; yaw += d * EASES.smooth(u); if (active) cur = k;
        break;
      }
      case 'appear': visible = true; break;
      case 'vanish': visible = false; break;
      default: break;
    }
  }
  out.pos = pos; out.yaw = yaw; out.speed = speed; out.moving = moving; out.visible = visible; out.key = cur;
  return out;
}

// ------------------------------------------------------------------ the Director
class Director {
  constructor(ctx) {
    this.ctx = ctx; this.active = false; this.C = null; this.opts = {}; this.t = 0; this.total = 0; this._lastT = -1; this.name = '';
    this.pos = new THREE.Vector3(); this.look = new THREE.Vector3(); this.fov = 60; this._fov0 = 60;
    this._start = { pos: new THREE.Vector3(), look: new THREE.Vector3(), fov: 60 };
    this._blendT = 0; this._endPos = new THREE.Vector3(); this._endQ = new THREE.Quaternion(); this._endFov = 60;
    this._frozen = new Map(); this._idx = -1; this._caption = null; this._sample = { pos: new THREE.Vector3(), look: new THREE.Vector3(), fov: 60, idx: -1, k: 1 };
    this._autoPlayed = new Set(); this._autoChecked = false; this._shake = 0; this._shakeT = 0; this._fade = 0; this._fadeColor = '#000';
    this._installApi();
  }
  get shots() { return this.C?.shots || []; }
  get length() { return this.total; }
  get cam() { return this.ctx.camera?.camera || this.ctx.worldRef?.deps?.camera || null; }
  _installApi() {
    const D = this;
    this.ctx.cutscenes = {
      director: D,
      play: (name, o) => (D.cutsceneData(name) ? D.playCutscene(name, o) !== null : false),
      stop: (skip = true) => D.stop(skip),
      has: (name) => !!D.cutsceneData(name),
      names: () => Object.keys(D.ctx.level?.ext?.cutscenes || {}),
      get active() { return D.active; },
    };
  }
  cutsceneData(name) { const all = this.ctx.level?.ext?.cutscenes; return name != null && all && Object.prototype.hasOwnProperty.call(all, name) ? all[name] : null; }
  // World system hooks
  update(dt) { this.tick(dt); }
  frameUpdate(dt) {
    if (this.active && this.ctx.cutscene) { try { this.apply(dt); } catch (e) { console.error('[director]', e); } }
    else if (this._blendT > 0) this._blendOut(dt);
  }
  dispose() { this.reset(); try { cutsceneUI().reset(); } catch (e) {} }
  // legacy entry point: an array of shots
  play(shots, opts = {}) {
    if (!Array.isArray(shots) || !shots.length) return false;
    return this._begin(normalizeCutscene({ tracks: [{ kind: 'camera', shots }] }), { letterbox: true, lockControls: true, skippable: true, freeze: true, ...opts });
  }
  // name (level ext.cutscenes) or spec -> true when it started; null when it does not exist; false when refused (busy / once)
  playCutscene(src, o = {}) {
    const name = typeof src === 'string' ? src : o.name || '';
    const cs = typeof src === 'string' ? this.cutsceneData(src) : src;
    if (!cs) return null;
    const C = normalizeCutscene(cs); const co = C.opts;
    const onceKey = 'cutscene:' + name;
    if (co.once && name && !o.force && this._flag(onceKey)) return false;
    const ok = this._begin(C, {
      title: C.title, subtitle: C.subtitle, color: C.color, letterbox: co.letterbox !== false, lockControls: co.freezeHero !== false, skippable: co.skippable !== false,
      freeze: co.freezeEnemies !== false, priority: 0, ...o, name,
    });
    if (ok && co.once && name) this._flag(onceKey, true);
    return ok;
  }
  _flag(k, set) {
    const f = this.ctx.rules?.flags, s = this.ctx.save;
    if (set) { try { if (f?.set) f.set(k, true); else if (s?.active) s.setFlag(k, true); else (this._mem ||= new Set()).add(k); } catch (e) {} return true; }
    try { return f?.get ? !!f.get(k) : s?.active ? !!s.getFlag(k) : !!this._mem?.has(k); } catch (e) { return false; }
  }
  _begin(C, opts) {
    if (!C.length && !C.shots.length) return false;
    if (this.active && (opts.priority ?? 0) <= (this.opts.priority ?? 0)) return false;
    if (this.active) this.stop(true, true);
    const cam = this.cam; if (!cam && C.shots.length) return false;
    this.C = C; this.total = Math.max(C.length, 0.1); this.opts = opts; this.name = opts.name || '';
    this.t = 0; this.active = true; this._idx = -1; this._blendT = 0; this._waitKey = false; this._holdSkip = 0; this._shake = 0; this._fade = 0;
    this._ev = { signals: 0, sounds: 0, screen: 0, words: -1, actorEv: new Set() };
    this._lb = opts.letterbox !== false;
    if (cam) {
      // A battle reward can start a scene while the arena is wiping out.
      // Blend from the playable camera, never the temporary battle lens.
      const base=this.ctx.battle?.stage?.cameraBase;
      this._fov0=base?.fov || cam.fov || 60;this.fov=this._fov0;
      this._start.pos.copy(base?.pos || cam.position);
      if(base)_a.set(0,0,-1).applyQuaternion(base.q);
      else cam.getWorldDirection(_a);
      this._start.look.copy(this._start.pos).addScaledVector(_a,10);this._start.fov=this._fov0;
    }
    this.ctx.cutscene = C.shots.length > 0; this._camOwned = C.shots.length > 0;
    this._initActors();
    const ui = cutsceneUI();
    if (this._lb) ui.letterbox(true);
    if (opts.title) ui.title(opts.title, opts.subtitle || '', Math.min(3.2, Math.max(1.6, this.total - 0.4)), opts.color);
    ui.skipHint(!!opts.skippable && opts.lockControls !== false);
    try { this.ctx.audio?.play?.('whoosh', { pitch: 0.7 }); } catch (e) {}
    try { this.ctx.events?.emit?.('cutscene', { name: this.name, start: true }); } catch (e) {}
    if (cam && this._camOwned && !this.ctx.battle?.stage?.open) this.apply(0);
    return true;
  }
  // actors: resolve targets now, remember their pose; frozen while their track drives them
  _initActors() {
    this._actors = [];
    for (const tr of this.C.actors) {
      const list = this.resolveAll(tr.target);
      for (const e of list) {
        const base = { pos: [e.pos.x, e.pos.y, e.pos.z], yaw: e.yaw || 0, visible: !e.inactive };
        const rec = { tr, e, base, ts: e.timeScale, hero: e === this.ctx.player, pose: {}, vis: base.visible };
        if (!rec.hero) e.timeScale = 0;
        this._actors.push(rec);
      }
    }
  }
  resolveAll(name) {
    const ctx = this.ctx, s = String(name ?? '').trim(); if (!s) return [];
    if (s === '@hero' || s === 'hero') return ctx.player ? [ctx.player] : [];
    let list = []; try { list = ctx.rules?.groups?.get?.(s) || []; } catch (e) { list = []; }
    list = list.filter((e) => e && e.alive !== false && e.pos);
    if (!list.length) { const ls = s.toLowerCase(); list = (ctx.entities || []).filter((e) => e.alive !== false && e.pos && (String(e.part?.props?.name || '').toLowerCase() === ls || String(e.displayName || '').toLowerCase() === ls || e.part?.type === s)); }
    return list;
  }
  resolvePoint(name, out = new THREE.Vector3()) {
    const e = this.resolveAll(name)[0]; if (!e) return null;
    out.copy(e.pos); out.y += (e.body?.height ?? e.height ?? 1.4) * 0.65; return out;
  }
  stop(skipped = false, silent = false) {
    if (this.ctx?.player) this.ctx.player.cutsceneSafe = false;
    if (!this.active) return;
    if (skipped && !silent) this._fastForward();
    this.active = false; this.ctx.cutscene = false;
    this._releaseScore?.();this._releaseScore=null;
    const cam = this.cam;
    if (this._camOwned) {
      if (this.ctx.camera?.rig) this._blendT = 0; // the camera rig blends the hand-back itself (collision + framing guard)
      else if (cam) { this._endPos.copy(cam.position); this._endQ.copy(cam.quaternion); this._endFov = cam.fov; this._blendT = 0.6; }
    }
    this._releaseActors();
    for (const [e, ts] of this._frozen) { if (ts === undefined) delete e.timeScale; else e.timeScale = ts; }
    this._frozen.clear();
    const ui = cutsceneUI(); ui.letterbox(false); ui.caption(null); ui.say?.(null); ui.skipHint(false); ui.fade?.(0); ui.skipProgress?.(0); if (skipped) ui.title(null);
    this._caption = null;
    const o = this.opts, name = this.name; this.opts = {}; this.name = '';
    if (!silent) {
      if (o.channelOut) { try { this.ctx.signals?.pulse ? this.ctx.signals.pulse(o.channelOut) : this.ctx.signals?.set?.(o.channelOut, true); } catch (e) { console.error(e); } }
      try { this.ctx.events?.emit?.('cutscene', { name, done: true, skipped: !!skipped }); } catch (e) {}
      try { o.onEnd?.(skipped); } catch (e) { console.error('[director onEnd]', e); }
    }
  }
  // a skipped scene still leaves the world as the scene would have: remaining signals fire, actors land on their final poses
  _fastForward() {
    const C = this.C; if (!C) return;
    for (let i = this._ev.signals; i < C.signals.length; i++) this._signal(C.signals[i]);
    this._ev.signals = C.signals.length;
    this.t = this.total; this._driveActors(0, true);
  }
  _releaseActors() {
    for (const r of this._actors || []) {
      const e = r.e;
      if (!r.hero) { if (r.ts === undefined) delete e.timeScale; else e.timeScale = r.ts; }
      if (e.home?.isVector3) e.home.copy(e.pos); // townsfolk stay where the scene left them
      if (e.body?.vel) { e.body.vel.x = 0; e.body.vel.z = 0; }
    }
    this._actors = [];
  }
  // substep tick (time, control lock, freeze, events, skip)
  tick(dt) {
    const now = this.ctx.time;
    if (now < this._lastT) { this.reset(); this._autoChecked = false; } // world restarted
    if (now === this._lastT) return; this._lastT = now;
    if (!this._autoChecked) { this._autoChecked = true; this._autoStart(); }
    if (!this.active) return;
    const o = this.opts, inp = this.ctx.input, p = this.ctx.player;
    let tap = false;
    if (o.lockControls !== false && inp) {
      const held = !!(inp.jump?.held || inp.action?.held || inp.attack?.held);
      tap = !!(inp.jump?.pressed || inp.action?.pressed || inp.attack?.pressed);
      if (o.skippable && this.t > 0.35 && held) { this._holdSkip += dt; if (this._holdSkip >= 0.75) { this.stop(true); return; } } else this._holdSkip = Math.max(0, this._holdSkip - dt * 3);
      try { cutsceneUI().skipProgress?.(this._holdSkip / 0.75); } catch (e) {}
      if (inp.move) { inp.move.x = 0; inp.move.z = 0; }
      if (inp.moveTap) { inp.moveTap.x = 0; inp.moveTap.z = 0; }
      for (const k of LOCK_KEYS) { const b = inp[k]; if (b && typeof b === 'object') { b.pressed = false; b.held = false; } }
      if (inp.look) { inp.look.dx = 0; inp.look.dy = 0; }
      if (p) { if (p.vel?.isVector3 && p.grounded && !this._actors?.some((r) => r.hero)) { p.vel.x *= 0.8; p.vel.z *= 0.8; } p.iframes = Math.max(p.iframes || 0, 0.15); p.cutsceneSafe = true; }
    }
    if (o.freeze) for (const e of this.ctx.entities) {
      if (!e.isActor || e === p || e.isProjectile || e.alive === false || this._frozen.has(e) || e.isPal) continue;
      if (p && p.mounted === e) continue;
      this._frozen.set(e, e.timeScale); e.timeScale = 0;
    }
    // a caption that waits for a key press holds the clock
    if (this._waitKey) { if (tap || this._autoAdvance) { this._waitKey = false; this._autoAdvance = false; try { cutsceneUI().say?.({ ...this._waitWord, wait: false, shown: Infinity }); } catch (e) {} } else { this._driveActors(dt); return; } }
    this.t += dt;
    this._events(dt);
    this._driveActors(dt);
    if (this.t >= this.total) this.stop(false);
  }
  _autoStart() {
    const all = this.ctx.level?.ext?.cutscenes; if (!all || this.active) return;
    const ent = this.ctx.gameInfo?.entrance || null;
    for (const [name, cs] of Object.entries(all)) {
      const st = cs?.opts?.start; if (!st || st === 'rule') continue;
      if (st === 'entrance' && (!ent || ent !== cs.opts.entrance)) continue;
      if (st !== 'levelStart' && st !== 'entrance') continue;
      if (this._autoPlayed.has(name)) continue;
      this._autoPlayed.add(name);
      if (this.playCutscene(name)) return;
    }
  }
  _events() {
    const C = this.C, t = this.t, ev = this._ev, ui = cutsceneUI();
    while (ev.signals < C.signals.length && C.signals[ev.signals].at <= t) this._signal(C.signals[ev.signals++]);
    while (ev.sounds < C.sounds.length && C.sounds[ev.sounds].at <= t) this._sound(C.sounds[ev.sounds++]);
    while (ev.screen < C.screen.length && C.screen[ev.screen].at <= t) this._screenStart(C.screen[ev.screen++]);
    // words: the item covering t
    let wi = -1; for (let i = 0; i < C.words.length; i++) { const w = C.words[i]; if (w.at <= t && t < w.at + w.dur) wi = i; }
    if (wi !== ev.words) {
      const prev = ev.words >= 0 ? C.words[ev.words] : null;
      if (prev?.wait && !this._waited?.has(ev.words) && t >= prev.at + prev.dur) { // hold at the end of a waiting line
        (this._waited ||= new Set()).add(ev.words); this._waitKey = true; this._waitWord = this._wordView(prev); this.t = prev.at + prev.dur - 1e-4;
        try { ui.say?.({ ...this._waitWord, wait: true, shown: Infinity }); } catch (e) {}
        return;
      }
      ev.words = wi;
      try { ui.say?.(wi >= 0 ? this._wordView(C.words[wi]) : null); } catch (e) {}
    }
    // legacy per-shot captions
    const si = this._sampleIdx(t);
    if (si !== this._idx) { this._idx = si; const s = C.shots[si]; const c = s?.caption || null; if (c !== this._caption) { this._caption = c; ui.caption(c); } if (s?.shake) { this._shake = Math.max(this._shake, +s.shake || 0); this._shakeT = 0.45; } }
    // fades
    let fade = 0, col = '#000';
    for (const f of C.screen) {
      if (f.fx !== 'fadeOut' && f.fx !== 'fadeIn' && f.fx !== 'flash') continue;
      if (t < f.at) continue;
      const u = f.dur > 0 ? clamp01((t - f.at) / f.dur) : 1;
      if (f.fx === 'fadeOut') { fade = u; col = f.color || '#000'; }
      else if (f.fx === 'fadeIn') { fade = 1 - u; col = f.color || '#000'; }
      else if (u < 1) { fade = Math.max(fade, 1 - u); col = f.color || '#fff'; }
    }
    if (Math.abs(fade - this._fade) > 0.004 || col !== this._fadeColor) { this._fade = fade; this._fadeColor = col; try { ui.fade?.(fade, col); } catch (e) {} }
  }
  _sampleIdx(t) { const sh = this.C.shots; let i = 0; while (i < sh.length - 1 && t >= sh[i].t1) i++; return sh.length ? i : -1; }
  _wordView(w) {
    const ctx = this.ctx; let name = '', color = null;
    const who = String(w.who || '').trim();
    if (who === '@hero' || /^(hero|you)$/i.test(who)) { name = ctx.settings?.heroName || 'You'; color = 0xff8a3d; }
    else if (who) { const e = this.resolveAll(who)[0]; name = e?.displayName || who; color = e?.color ?? null; try { e?.emote?.(w.emote ? ({ happy: 'heart', angry: 'angry', surprised: 'alarm', worried: 'question' }[w.emote] || w.emote) : 'note', Math.min(2, w.dur)); } catch (err) {} }
    let text = w.text; try { const hub = ctx._npcHub; if (hub && /\{/.test(text)) text = text.replace(/\{hero\}/gi, ctx.settings?.heroName || 'friend'); } catch (e) {}
    return { who: name, text, color, wait: !!w.wait };
  }
  _signal(s) {
    const ctx = this.ctx;
    try {
      if (s.channel) { if (s.pulse === false) ctx.signals?.set?.(s.channel, s.value !== false); else ctx.signals?.pulse ? ctx.signals.pulse(s.channel) : ctx.signals?.set?.(s.channel, true); }
      if (s.rule) ctx.rules?.runRule?.(s.rule);
      if (isObj(s.action) && s.action.do) ctx.rules?.run?.({ ...s.action });
      if (s.flag) ctx.rules?.flags?.set?.(s.flag, true);
    } catch (e) { console.error('[director signal]', e); }
  }
  _sound(s) {
    const ctx = this.ctx;
    try {
      if(s.kind==='music'||s.kind==='silence'){
        const theme=s.kind==='silence'?'silence':s.value;
        const previous=this._releaseScore;
        if(s.duringScene&&ctx.music?.scene){
          const next=ctx.music.scene(theme);
          if(next){this._releaseScore=next;previous?.()}
        }else{
          if(ctx.rules?.run)ctx.rules.run({do:'music',value:theme});
          else ctx.events?.emit?.('music',{theme});
          previous?.();this._releaseScore=null;
        }
      }
      else ctx.audio?.play?.(String(s.value || 'chime'), { volume: num(s.volume, 0.8) });
    } catch (e) {}
  }
  _screenStart(f) {
    const ui = cutsceneUI();
    try {
      if (f.fx === 'letterboxOn') { this._lb = true; ui.letterbox(true); }
      else if (f.fx === 'letterboxOff') { this._lb = false; ui.letterbox(false); }
      else if (f.fx === 'shake') { this._shake = Math.max(this._shake, num(f.value, 0.35)); this._shakeT = Math.max(0.1, f.dur); }
      else if (f.fx === 'title') ui.title(f.text || this.opts.title || '', f.sub || '', Math.max(0.8, f.dur), f.color ?? this.opts.color);
    } catch (e) {}
  }
  _driveActors(dt, final = false) {
    const t = final ? Infinity : this.t;
    for (const r of this._actors || []) {
      const e = r.e; if (e.alive === false) continue;
      const P = actorPose(r.tr.keys, t, r.base, r.pose);
      // one-shot actor events (emote / appear / vanish) as their time passes
      for (const k of r.tr.keys) {
        if (k.at > t) break;
        if (k.do !== 'emote' && k.do !== 'appear' && k.do !== 'vanish') continue;
        const id = k; if (this._ev.actorEv.has(id) && !final) continue; this._ev.actorEv.add(id);
        try { if (k.do === 'emote') { if (!final) e.emote?.({ happy: 'heart', angry: 'angry', surprised: 'alarm', worried: 'question', sad: 'sad', love: 'heart' }[k.value] || k.value || 'note', num(k.dur, 1.6)); } else if (k.do === 'appear') { if (e.inactive) e.setActive?.(true, { fx: !final }); } else if (e.setActive && !e.inactive) e.setActive(false, { fx: !final }); } catch (err) {}
      }
      const x = P.pos[0], y = P.pos[1], z = P.pos[2];
      const lastX = e.pos.x, lastZ = e.pos.z;
      if (r.hero) {
        e.pos.set(x, y, z); e.yaw = P.yaw;
        if (e.vel?.isVector3) { const k = dt > 0 ? 1 / dt : 0; e.vel.x = P.moving ? (x - lastX) * k * 0.5 : 0; e.vel.z = P.moving ? (z - lastZ) * k * 0.5 : 0; if (P.moving && P.key?.do === 'jump') e.vel.y = 0; }
        try { this.ctx.world?._refreshOwner?.(e); } catch (err) {}
      } else {
        if (e.setPose) e.setPose(_o.set(x, y, z), P.yaw); else { e.pos.set(x, y, z); e.yaw = P.yaw; }
        if (e.body?.vel && dt > 0) { e.body.vel.x = P.moving ? (x - lastX) / dt : 0; e.body.vel.z = P.moving ? (z - lastZ) / dt : 0; }
        if (dt > 0) { try { e.puppetStep?.(dt); } catch (err) {} }
      }
    }
  }
  // per render frame: set the THREE camera from the timeline
  apply(dt = 0) {
    const cam = this.cam; if (!cam || !this.C?.shots.length) return;
    const S = sampleCamera(this.C, this.t, this._start, (n) => this.resolvePoint(n, new THREE.Vector3()), this._sample);
    this.pos.copy(S.pos); this.look.copy(S.look);
    cam.position.copy(this.pos);
    this._unclip(cam.position, this.look);
    if (this._shakeT > 0) {
      this._shakeT = Math.max(0, this._shakeT - dt); const a = this._shake * Math.min(1, this._shakeT / 0.3) * 0.35, tt = this.t * 37;
      cam.position.x += Math.sin(tt * 1.3) * a; cam.position.y += Math.sin(tt * 1.7 + 1) * a; cam.position.z += Math.cos(tt * 1.1) * a;
      if (this._shakeT <= 0) this._shake = 0;
    }
    if (cam.position.distanceToSquared(this.look) > 1e-6) cam.lookAt(this.look);
    if (Math.abs(cam.fov - S.fov) > 0.01) { cam.fov = S.fov; cam.updateProjectionMatrix(); }
    cam.updateMatrixWorld();
  }
  // keep shot cameras out of walls: pull the lens in along the look line to just in front of the first big solid between the
  // subject and the camera. Small props (< 2.3 m) and one-way platforms are ignored, as in the follow camera.
  _unclip(pos, look) {
    const rc = this.ctx.world?.raycast; if (!rc) return;
    _c.copy(pos).sub(look); const d = _c.length(); if (d < 1.6) return; _c.divideScalar(d);
    let from = 0.8, h = null;
    for (let k = 0; k < 4; k++) {
      try { h = rc.call(this.ctx.world, _o.copy(look).addScaledVector(_c, from), _c, d - from + 0.3, 1); } catch (e) { h = null; }
      if (!h) return;
      const cc = h.collider, small = cc && cc.maxX - cc.minX < 2.3 && cc.maxZ - cc.minZ < 2.3 && cc.maxY - cc.minY < 2.3;
      if (cc && (cc.flags?.oneWay || cc.flags?.camIgnore || small)) { from += h.dist + 0.05; h = null; continue; }
      break;
    }
    if (!h) return;
    const nd = Math.max(1.5, from + h.dist - 0.35);
    if (nd < d) pos.copy(look).addScaledVector(_c, nd);
  }
  _blendOut(dt) {
    const cam = this.cam; if (!cam) { this._blendT = 0; return; }
    this._blendT = Math.max(0, this._blendT - dt);
    const k = EASES.smooth(this._blendT / 0.6); // 1 -> 0
    if (k <= 0) return;
    cam.position.lerp(this._endPos, k); cam.quaternion.slerp(this._endQ, k);
    const f = cam.fov + (this._endFov - cam.fov) * k; if (Math.abs(f - cam.fov) > 0.01) { cam.fov = f; cam.updateProjectionMatrix(); }
    cam.updateMatrixWorld();
  }
  reset() {
    this._releaseScore?.();this._releaseScore=null;
    if (this.active) { this.active = false; this.ctx.cutscene = false; }
    for (const r of this._actors || []) { if (!r.hero) { if (r.ts === undefined) delete r.e.timeScale; else r.e.timeScale = r.ts; } }
    this._actors = [];
    for (const [e, ts] of this._frozen) { if (ts === undefined) delete e.timeScale; else e.timeScale = ts; }
    this._frozen.clear(); this.C = null; this.opts = {}; this._blendT = 0; this._lastT = -1; this._caption = null; this._waitKey = false; this._waited = null;
    try { const ui = cutsceneUI(); ui.letterbox(false); ui.caption(null); ui.say?.(null); ui.skipHint(false); ui.title(null); ui.fade?.(0); ui.skipProgress?.(0); } catch (e) {}
  }
}

export function director(ctx) {
  if (!ctx) return null;
  let d = dirs.get(ctx); if (!d) { d = new Director(ctx); dirs.set(ctx, d); }
  else if (ctx.cutscenes?.director !== d) d._installApi();
  return d;
}
export const hasDirector = (ctx) => !!ctx && dirs.has(ctx);

// Orbiting reveal of a boss with a title card. Uses def.intro when present.
export function bossIntro(ctx, e, o = {}) {
  if (!ctx || !e?.pos) return false;
  const def = e.def || ctx.registry?.getDef?.(e.part?.type) || {};
  const intro = def.intro && typeof def.intro === 'object' ? def.intro : {};
  const size = Array.isArray(def.size) ? Math.max(+def.size[0] || 1, +def.size[2] || 1) * (e.scale?.x || 1) : 2;
  const h = e.body?.height ?? (Array.isArray(def.size) ? +def.size[1] || 2 : 2);
  const dist = intro.dist ?? Math.min(26, size * 1.6 + 5), height = intro.height ?? Math.min(10, h * 0.55 + 1);
  const yaw = Number.isFinite(e.yaw) ? e.yaw : 0;
  const center = new THREE.Vector3(e.pos.x, e.pos.y + h * 0.55, e.pos.z);
  const dur = intro.dur ?? 2.8;
  const name = o.title ?? intro.title ?? String(def.label || e.part?.type || 'Boss').replace(/\s*\((mini-?boss|boss)\)\s*/i, '');
  const sub = o.subtitle ?? intro.subtitle ?? ((def.tags || []).includes('miniboss') ? 'Mini-boss' : 'Boss');
  return director(ctx).play([
    { orbit: { center, radius: dist, height, from: yaw - 0.55, to: yaw + 0.35 }, look: center, dur: 0.9, hold: dur - 0.9, ease: 'out', fov: 48, shake: 0.15 },
  ], { title: name, subtitle: sub, color: intro.color ?? 0xff4d4d, priority: o.priority ?? 1, freeze: true, onEnd: o.onEnd });
}

// =====================================================================================================================
// W3-12 squad director (docs/design/mech_combat.md B9.2). ctx.combat.squad = squadDirector(ctx) (built by createCombat):
// at most N foes near the hero may be in an attack COMMIT at once (gentle 1, normal 2, sharp 3; level setting
// combatPace, override settings.squadTokens); the others circle / feint until a token frees up.
//   request(e, {range = 12}) -> bool   a foe asks before it starts an attack telegraph; true = go (token held until release)
//   release(e)                         after its recover beat (auto-released after 4 s or when the foe dies)
//   holders() -> Entity[]  |  tokens   |  circle(e, dt, {radius = 4.5, speed = 2.4}) -> {x, z} desired velocity while waiting
// =====================================================================================================================
export function squadDirector(ctx) {
  const PACE = { gentle: 1, normal: 2, sharp: 3 };
  const st = ctx.settings || {};
  const tokens = Math.max(1, Math.min(8, +st.squadTokens || PACE[st.combatPace] || 2));
  const held = new Map(); // entity -> time taken
  const prune = () => { const t = ctx.time || 0; for (const [e, t0] of held) if (!e || e.dead || e.alive === false || t - t0 > 4) held.delete(e); };
  return {
    tokens,
    request(e, o = {}) {
      if (!e) return false; prune();
      if (held.has(e)) return true;
      const p = ctx.player; const r = o.range ?? 12;
      if (p?.pos && e.pos && Math.hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z) > r) return true; // far foes do not count
      let near = 0; for (const [x] of held) if (p?.pos && Math.hypot(x.pos.x - p.pos.x, x.pos.z - p.pos.z) <= r) near++;
      if (near >= tokens) return false;
      held.set(e, ctx.time || 0); return true;
    },
    release(e) { held.delete(e); },
    holders() { prune(); return [...held.keys()]; },
    circle(e, dt, o = {}) {
      const p = ctx.player; if (!p?.pos || !e?.pos) return { x: 0, z: 0 };
      const R = o.radius ?? 4.5, sp = o.speed ?? 2.4;
      const dx = e.pos.x - p.pos.x, dz = e.pos.z - p.pos.z, d = Math.hypot(dx, dz) || 1;
      const side = (e._sqSide ||= (((e.id ?? '') + '').length % 2 ? 1 : -1));
      const tx = -dz / d * side, tz = dx / d * side, rad = (R - d) * 0.8;
      return { x: (tx * sp + (dx / d) * rad), z: (tz * sp + (dz / d) * rad) };
    },
    dispose() { held.clear(); },
  };
}
