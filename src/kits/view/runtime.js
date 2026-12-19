import { blendView } from '../../play/camera/blendView.js';
// k1_view runtime: ctx.kits.view (API in ./index.js). One service per World build:
//   * resolves the active view every substep: a View Zone (highest priority) > a quest side-view room (mv_room view side) > the level
//     preset (side / top / rooms / free), with View Rooms as fixed screens (rooms) or soft bounds (top / side);
//   * drives the camera through ONE authored 'fixed' hint with live pos / target vectors (CameraRig public hint API, CONTRACTS3 9 / 19):
//     side = look-ahead along the lane + vertical platform lock; top = soft room bounds; rooms = one framed shot per room with scroll /
//     flip / cut transitions; switching views blends the pose (free 3D: the hint is pushed / popped with the blend);
//   * the player profile (src/play/player/viewProfile.js): 2D lane movement, 8-way top-down; lane hold + depth layers + Layer Doors;
//     2D tuning (snappy turns, more air control, run ramp), optional no-jump, facing lock while attacking;
//   * aim: twin-stick aim cursor (mouse, or the look keys in Two Hands), the aim service ray along the aim direction (shots go where
//     the cursor points; the HUD reticle sits on the aim point), loadout facing follows it;
//   * rooms: enemies in other rooms wait (time scale 0), optional reset when you come back, Shutters lock a room until it is clear.
import * as THREE from 'three';
import { viewConfig } from '../../packs/heads/view.js';
import { setViewProfile, sideWish, topWish } from '../../play/player/viewProfile.js';
import { getAim } from '../../systems/aim.js';
import { createPart } from './parts.js';
import { createViewHud } from '../../ui/view/hud.js';

const DEG = Math.PI / 180;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const damp = (a, b, tau, dt) => (tau <= 0 ? b : a + (b - a) * (1 - Math.exp(-dt / tau)));
const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const HINT_PRIORITY = 20; // above maker cam volumes (<= 9) and quest side rooms (2); below setMode shots (50) and glances
const CLIMBISH = new Set(['ladder', 'pole', 'hang', 'rope', 'climb', 'ledge', 'net', 'bars']);
const ASPECT = 16 / 9, TAN30 = Math.tan(30 * DEG);
// a narrower lens than the follow camera (flatter, more '2D'); distances are given for a 60 deg lens and scaled to keep the framing
export const VIEW_FOV = { side: 34, top: 46, room: 46 };
const lensK = (kind) => TAN30 / Math.tan(((VIEW_FOV[kind] || 60) / 2) * DEG);
const TAN_V = Math.tan((VIEW_FOV.room / 2) * DEG);
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _l = { x: 0, y: 0, z: 0 };

// a lane: axis a (rad; run direction A = (sin a, cos a)), camera side C = (-cos a, sin a) (screen right of a camera at +C looking -C is A)
export function makeLane(a, ox, oz, layers = 1, spacing = 6) { return { a, ax: Math.sin(a), az: Math.cos(a), cx: -Math.cos(a), cz: Math.sin(a), ox, oz, layers: Math.max(1, layers | 0), spacing }; }
export const laneS = (L, p) => (p.x - L.ox) * L.ax + (p.z - L.oz) * L.az;
export const laneD = (L, p) => (p.x - L.ox) * L.cx + (p.z - L.oz) * L.cz;

export function createView(ctx, world) {
  const level = ctx.level || world?.level || {};
  const parts = Array.isArray(level.parts) ? level.parts : [];
  const cfg = viewConfig(level.ext?.view);
  const start = parts.find((p) => p?.type === 'start');
  const P0 = start ? { x: +start.pos[0] || 0, z: +start.pos[2] || 0 } : { x: 0, z: 0 };
  const la = cfg.side.axis * DEG, levelLane = makeLane(la, P0.x + -Math.cos(la) * (cfg.side.depth ?? 0), P0.z + Math.sin(la) * (cfg.side.depth ?? 0), cfg.side.layers, cfg.side.spacing);
  // quest side-view rooms (mv_room view: side): this kit takes them over with its side camera + 2D movement
  const qrooms = parts.filter((p) => p?.type === 'mv_room' && p.props?.view === 'side').map((p) => {
    const s = Array.isArray(p.scale) ? p.scale : [1, 1, 1]; const yaw = ((+p.yaw || 0) + (+p.rot || 0) * 90) * DEG;
    return { id: 'q' + p.id, x: +p.pos[0] || 0, y: +p.pos[1] || 0, z: +p.pos[2] || 0, yaw, c: Math.cos(yaw), s: Math.sin(yaw), hx: 8 * Math.abs(+s[0] || 1), hz: 8 * Math.abs(+s[2] || 1), h: 8 * Math.abs(+s[1] || 1),
      lane: makeLane(yaw + (Number.isFinite(+p.props.sideYaw) ? +p.props.sideYaw : 90) * DEG, +p.pos[0] || 0, +p.pos[2] || 0) };
  });
  const inQ = (r, p) => { const dx = p.x - r.x, dz = p.z - r.z; const lx = dx * r.c - dz * r.s, lz = dx * r.s + dz * r.c; return Math.abs(lx) <= r.hx && Math.abs(lz) <= r.hz && p.y >= r.y - 2 && p.y <= r.y + r.h; };

  const V = {
    id: 'view', ctx, world, cfg, levelLane, zones: [], rooms: [], doors: [], shutters: [], backdrops: [],
    kind: 'free', key: '', lane: null, layer: 0, room: null, zone: null, topYaw: cfg.top.yaw * DEG,
    pos: new THREE.Vector3(), look: new THREE.Vector3(), // the live hint pose
    aim: { dir: new THREE.Vector3(0, 0, 1), cursor: new THREE.Vector3(), src: 'facing', t: 99 },
    stats: { switches: 0, transitions: 0, resets: 0, cleared: 0 },
  };
  const hud = createViewHud(ctx);
  const offs = [];
  const on = (name, fn) => { try { const off = ctx.events?.on?.(name, fn); offs.push(typeof off === 'function' ? off : () => { try { ctx.events?.off?.(name, fn); } catch (e) {} }); } catch (e) {} };
  const fire = (trigger, payload = {}) => { try { ctx.rules?.fire?.(trigger, payload); } catch (e) {} };
  const sfx = (name, o) => { try { ctx.audio?.play?.(name, { volume: 0.7, ...(o || {}) }); } catch (e) {} };
  const toast = (t) => { try { ctx.game?.toast?.(t); } catch (e) {} };
  const P = () => { const p = ctx.player; return p && p.pos ? p : null; };
  V.create = (part, c) => createPart(part, c || ctx, V);
  V.forget = (e) => { for (const k of ['zones', 'rooms', 'doors', 'shutters', 'backdrops']) { const i = V[k].indexOf(e); if (i >= 0) V[k].splice(i, 1); } };
  V.preset = () => cfg.preset;

  // ------------------------------------------------------------------------------------------------ view resolution
  let forced = null; // rule action setView
  V.setView = (v) => { excursion=null; forced = ['side', 'top', 'free', 'rooms','first'].includes(v) ? v : null; };
  const roomAt = (p, pad = 0, prefer = null) => {
    if (prefer && prefer.enabled && prefer.contains(p, 0.6)) return prefer;
    let best = null, bv = Infinity; for (const r of V.rooms) if (r.enabled && r.contains(p, pad) && r.volume < bv) { bv = r.volume; best = r; } return best;
  };
  const zoneAt = (p) => {
    let best = null;
    for (const z of V.zones) {
      if (z.part?.type==='vw_move_zone'||!z.enabled || !z.contains(p, z === V.zone ? 0.6 : 0)) continue;
      if (!best || z.priority > best.priority || (z.priority === best.priority && z.volume < best.volume)) best = z;
    }
    return best;
  };
  function resolve(p) {
    const out = { kind: 'free', key: 'free', lane: null, blend: 0.8, dist: 0, yaw: V.topYaw, room: null, zone: null, shot: null, bounds: null };
    const room = roomAt(p.pos, 0, V.room); out.room = room;
    const zone = zoneAt(p.pos); out.zone = zone;
    if (ctx.battle?.active || ctx.kits?.kart?.race?.busy || p.mounted?.isKart || p.mounted?.isCraft) return out;
    const preset = forced || cfg.preset;
    if (zone) {
      if(zone.view==='first'){out.key='first';return out}
      out.kind = zone.view; out.key = 'z' + (zone.id ?? V.zones.indexOf(zone)); out.blend = zone.blend; out.dist = zone.dist;
      if (zone.view === 'side') out.lane = makeLane(zone.yaw + zone.dir, zone.pos.x, zone.pos.z);
      if (zone.view === 'top') out.yaw = V.topYaw + zone.yaw;
      out.bounds = room; return out;
    }
    if(preset==='first'){out.key='first';return out}
    // Overlaid quest and camera rooms describe the same doorway. Use the
    // camera room's hysteresis instead of switching the control frame twice.
    const q = qrooms.find(r=>inQ(r,p.pos)&&!(preset==='rooms'&&V.rooms.some(a=>
      a.enabled&&a.cam==='side'&&Math.abs(a.pos.x-r.x)<.01&&Math.abs(a.pos.z-r.z)<.01&&
      Math.abs(a.hx-r.hx)<.01&&Math.abs(a.hz-r.hz)<.01&&Math.cos(a.yaw+Math.PI/2-r.lane.a)>.9999)));
    if (q) { out.kind = 'side'; out.key = q.id; out.lane = q.lane; out.blend = 0.6; return out; }
    if (preset === 'side') { out.kind = 'side'; out.key = 'side'; out.lane = levelLane; out.bounds = room; return out; }
    if (preset === 'top') { out.kind = 'top'; out.key = 'top'; out.bounds = room; return out; }
    if (preset === 'rooms') {
      if (!room) { out.kind = 'top'; out.key = 'top'; return out; }
      const cam = room.cam === 'level' ? cfg.rooms.camera : room.cam;
      out.key = 'r' + room.key; out.blend = 0.6;
      if (cam === 'side') { out.kind = 'side'; out.lane = makeLane(room.yaw + Math.PI / 2, room.pos.x, room.pos.z); out.bounds = room; return out; }
      if (cam === 'follow') { out.kind = 'top'; out.bounds = room; return out; }
      out.kind = 'room'; out.shot = cam; out.yaw = room.yaw; out.bounds = room; return out;
    }
    return out;
  }

  // ------------------------------------------------------------------------------------------------ camera poses
  const cam = { la: 0, laDir: 1, groundY: null, focusY: null, focus: new THREE.Vector3(), hasFocus: false, from: null, blendT: 1, blendDur: 0, hint: 0 };
  const fromPlayer = new THREE.Vector3(), fromPos = new THREE.Vector3(), fromLook = new THREE.Vector3(), wantPos = new THREE.Vector3(), wantLook = new THREE.Vector3();
  const layerDepth = (L, i) => -(i || 0) * (L?.spacing || 6);
  // soft bounds: clamp a focus point into a room rectangle shrunk by the view half size (centred when the room is smaller)
  function bound(room, pt, halfW, halfD) {
    if (!room) return pt;
    room.local(pt, _l);
    const mx = Math.max(0, room.hx - halfW), mz = Math.max(0, room.hz - halfD);
    const lx = clamp(_l.x, -mx, mx), lz = clamp(_l.z, -mz, mz);
    room.world(lx, lz, pt); return pt;
  }
  // A side camera ordinarily stays on the authored line. A pipe can cross
  // the entire distance to that lens. Translate both ends of the shot until
  // the rider has settled onto the destination layer (or the original lane).
  let pipeOrigin = null;
  on('respawn', () => { pipeOrigin = null; });
  on('playerTeleported', () => { pipeOrigin = null; });
  function sidePose(p, R, dt, snap) {
    const riding = !!world?.pipes?.ride;
    if (snap || p.dead) pipeOrigin = null;
    const L = R.lane, S = cfg.side, dist = (R.dist || S.dist) * lensK('side');
    const sAlong = laneS(L, p.pos), vA = p.vel.x * L.ax + p.vel.z * L.az;
    if (Math.abs(vA) > 1.6) cam.laDir = vA > 0 ? 1 : -1;
    const laT = cam.laDir * S.lookAhead * clamp(Math.abs(vA) / 4, 0.35, 1);
    cam.la = snap ? laT : damp(cam.la, laT, 0.75, dt);
    // vertical platform lock: the camera height changes when the hero lands on a new height, or leaves the safe band
    const st = p.stateClass || 'ground', y = p.pos.y;
    if (cam.groundY == null || snap || riding) cam.groundY = y;
    else if ((st === 'ground' && p.grounded) || st === 'climb' || st === 'swim' || CLIMBISH.has(p.state)) cam.groundY = y;
    else if (y < cam.groundY - 2.2) cam.groundY = y + 2.2 * 0.5;
    else if (y > cam.groundY + 4.2) cam.groundY = y - 4.2;
    const fy = cam.groundY + S.height;
    cam.focusY = cam.focusY == null || snap ? fy : damp(cam.focusY, fy, riding ? .055 : y < cam.focusY - S.height - 1 ? 0.08 : 0.28, dt);
    // A typed jet speed can move several metres in one frame. Retain the
    // ordinary easing at low speed and carry excess shaft motion with the lens.
    if (riding) cam.focusY = clamp(cam.focusY, fy - 1.45, fy + 1.45);
    let along = sAlong + cam.la;
    if (R.bounds) { const half = dist * Math.tan((VIEW_FOV.side / 2) * DEG) * ASPECT * 0.92; _v.set(L.ox + L.ax * along, 0, L.oz + L.az * along); bound(R.bounds, _v, half, 0.01); along = laneS(L, _v); }
    const depth = R.key === 'side' ? layerDepth(L, V.layer) : 0;
    let focus = depth, shift = 0;
    if (riding || pipeOrigin != null) {
      pipeOrigin ??= depth;
      focus = laneD(L, p.pos);
      if (!riding) pipeOrigin = damp(pipeOrigin, depth, .32, dt);
      shift = focus - pipeOrigin;
      if (!riding && Math.abs(shift) < .08 && Math.abs(focus - depth) < .08) pipeOrigin = null;
    }
    const bx = L.ox + L.ax * along, bz = L.oz + L.az * along;
    wantLook.set(bx + L.cx * focus, cam.focusY, bz + L.cz * focus);
    wantPos.set(bx + L.cx * (dist + shift), cam.focusY + dist * Math.tan(7 * DEG), bz + L.cz * (dist + shift));
  }
  function topPose(p, R, dt, snap) {
    const T = cfg.top, Y = R.yaw, fx = Math.sin(Y), fz = Math.cos(Y), pitch = T.pitch * DEG, dist = (R.dist || T.dist) * lensK('top');
    // lead a little toward the motion and the aim cursor
    _v.set(p.pos.x + clamp(p.vel.x * 0.16, -1.6, 1.6), p.pos.y, p.pos.z + clamp(p.vel.z * 0.16, -1.6, 1.6));
    if (V.aim.t < 2.5) { _v.x += V.aim.cursor.x * 0.18; _v.z += V.aim.cursor.z * 0.18; }
    if (R.bounds) bound(R.bounds, _v, dist * Math.tan((VIEW_FOV.top / 2) * DEG) * ASPECT * 0.85, dist * Math.tan((VIEW_FOV.top / 2) * DEG) * 0.7);
    if (!cam.hasFocus || snap) { cam.focus.copy(_v); cam.hasFocus = true; }
    else { cam.focus.x = damp(cam.focus.x, _v.x, 0.14, dt); cam.focus.z = damp(cam.focus.z, _v.z, 0.14, dt); cam.focus.y = damp(cam.focus.y, _v.y, 0.3, dt); }
    if (world?.pipes?.ride) {
      const lag = cam.focus.distanceTo(_v), limit = dist * .16;
      if (lag > limit) cam.focus.lerp(_v, 1 - limit / lag);
    }
    wantLook.set(cam.focus.x, cam.focus.y + 0.6, cam.focus.z);
    wantPos.set(cam.focus.x - fx * dist * Math.cos(pitch), cam.focus.y + 0.6 + dist * Math.sin(pitch), cam.focus.z - fz * dist * Math.cos(pitch));
  }
  // one framed shot of the whole room (follows inside the room when it is bigger than a screen)
  function roomPose(p, R, dt, snap) {
    const r = R.bounds, pitch = (R.shot === 'top' ? 78 : 56) * DEG, Y = R.yaw, fx = Math.sin(Y), fz = Math.cos(Y);
    const tanH = TAN_V * ASPECT;
    // (INT-P1) the vertical fit counts the hero's height above the room floor (a ledge / balcony along the far wall put his chest
    // above the top of the frame: camera.metrics safe 80% in Hollowbell Keep); grounded height only, so a jump does not zoom
    if (p.grounded || cam.roomElev == null || snap) cam.roomElev = clamp(p.pos.y - r.pos.y, 0, 12);
    const fit = Math.max((r.hx + 0.6) / (tanH * 0.96), ((r.hz + 0.6) * Math.sin(pitch) + (1.5 + cam.roomElev) * Math.cos(pitch)) / (TAN_V * 0.96)) + 1.2;
    const dist = Math.min(fit, 40);
    _v.set(r.pos.x, r.pos.y + 0.5, r.pos.z);
    if (fit > 40) { _v.set(p.pos.x, r.pos.y + 0.5, p.pos.z); bound(r, _v, dist * tanH * 0.9, dist * 0.4); }
    // the framed centre sits a little toward the camera so the far wall is not cut off at the top of the screen
    _v.x -= fx * 0.6; _v.z -= fz * 0.6;
    if (!cam.hasFocus || snap || fit <= 40) { cam.focus.copy(_v); cam.hasFocus = true; } else { cam.focus.x = damp(cam.focus.x, _v.x, 0.14, dt); cam.focus.z = damp(cam.focus.z, _v.z, 0.14, dt); cam.focus.y = _v.y; }
    wantLook.copy(cam.focus);
    wantPos.set(cam.focus.x - fx * dist * Math.cos(pitch), cam.focus.y + dist * Math.sin(pitch), cam.focus.z - fz * dist * Math.cos(pitch));
  }
  function pushHint(blend) {
    const rig = ctx.camera; if (!rig?.hint && !rig?.rig?.pushHint) return 0;
    const spec = { mode: 'fixed', priority: HINT_PRIORITY, blend, pos: V.pos, target: V.look, fov: VIEW_FOV[R.kind] || VIEW_FOV.top, guard: false, allowManual: 'none', source: 'view' };
    try { return rig.hint ? rig.hint(spec) : rig.rig.pushHint(spec); } catch (e) { return 0; }
  }
  function popHint(blend) { const rig = ctx.camera; if (!cam.hint) return; try { if (rig?.rig?.popHint) rig.rig.popHint(cam.hint, blend); else rig?.clearHint?.(cam.hint); } catch (e) {} cam.hint = 0; }

  // ------------------------------------------------------------------------------------------------ transitions
  const R = { kind: 'free', key: '' };
  let layerAnim = null, scroll = null, pausedByUs = false, runK = 0, runDir = 0, runFull = false, lockYaw = null, lockT = 0;
  function enter(N, p, first) {
    cam.rejoin=null;p._laneOffset=null;
    const prev = R; const prevKind = prev.kind; Object.assign(R, N);
    V.kind = N.kind; V.key = N.key; V.lane = N.lane; V.zone = N.zone;
    const roomChanged = (N.room || null) !== (V.room || null); const oldRoom = V.room; V.room = N.room || null;
    if (roomChanged) onRoomChange(oldRoom, V.room, p, first);
    if (!first) { V.stats.switches++; if (prevKind !== N.kind) fire('viewChanged', { group: N.kind, value: N.kind }); }
    if (N.kind === 'free') { if(N.key==='excursion'){hud.layer(0,0);hud.tip('explore')} popHint(first ? 0 : N.blend ?? 0.8); cam.from = null; return; }
    if (N.kind !== 'side') V.layer = 0;
    if (first && N.kind === 'side' && N.lane) { p.yaw = Math.atan2(N.lane.ax, N.lane.az); if ('facing' in p) p.facing = p.yaw; }
    // a fresh pose for the new view (snap its springs), blended from where the camera is now
    cam.groundY = null; cam.focusY = null; cam.hasFocus = false; cam.la = 0;
    pose(p, 0, true);
    if(!cam.hint && !first && prevKind==='free' && cam.returnShot && N.kind==='side'){
      // The player has already been validated and placed in the lane. Start
      // the authored orbit at the actual outgoing lens, including manual aim.
      const shot=cam.returnShot;cam.returnShot=null;
      fromPos.copy(shot.pos);fromLook.copy(shot.look);fromPlayer.copy(p.pos);
      V.pos.copy(fromPos);V.look.copy(fromLook);
      cam.arc=null;cam.followBlend=true;cam.from=true;cam.blendT=0;
      cam.blendDur=shot.duration;cam.rejoin=shot.offset;
      cam.hint=pushHint(0);
    }
    else if (!cam.hint) { V.pos.copy(wantPos); V.look.copy(wantLook); cam.hint = pushHint(first ? 0 : N.blend ?? 0.8); cam.from = null; }
    else {
      // the lens of the view (CameraRig honours a fixed hint's fov, blended with the hint weight and the rig's own FOV smoothing)
      try { (ctx.camera?.rig?.updateHint ? ctx.camera.rig : ctx.camera)?.updateHint?.(cam.hint, { fov: VIEW_FOV[N.kind] || VIEW_FOV.top }); } catch (e) {}
      let dur = N.blend ?? 0.8;
      const rt = N.blend !== 0 && N.room && cfg.preset === 'rooms' && prevKind !== 'free' && oldRoom && roomChanged ? (N.room.transition === 'level' ? cfg.rooms.transition : N.room.transition) : null;
      if (rt === 'cut') dur = 0;
      // Preserve the room's camera transition. The pipe already owns the
      // crossing, so a second hold mustn't take the player out of the tube.
      if (rt === 'flip') {
        dur = 0; hud.flash(0.22);
        if (!world?.pipes?.ride) {
          try { p.hold?.('view-room', { hide: false }); } catch (e) {}
          scroll = { t: 0, dur: 0.16, hold: true, from: p.pos.clone(), to: p.pos.clone() };
        }
      }
      if (rt === 'scroll') {
        dur = world?.pipes?.ride ? .35 : .75;
        if (!world?.pipes?.ride) startScroll(p, dur);
      }
      if (rt) V.stats.transitions++;
      cam.arc = null;
      cam.followBlend = !rt && prevKind !== 'room' && N.kind !== 'room';
      fromPlayer.copy(p.pos);
      fromPos.copy(V.pos); fromLook.copy(V.look); cam.from = dur > 0 ? true : null; cam.blendT = 0; cam.blendDur = dur;
    }
    if (!first || N.kind !== 'free') hud.tip(N.kind === 'side' ? 'side' : N.kind === 'top' || N.kind === 'room' ? 'top' : '', { jump: cfg.top.jump });
    if(N.kind==='side'&&cfg.side.flip)hud.tip('sideFlip');
    if (N.kind === 'side' && N.key === 'side' && levelLane.layers > 1) { hud.tip('sideDoor'); hud.layer(V.layer, levelLane.layers); } else hud.layer(0, 0);
  }
  function startScroll(p, dur) {
    // classic adventure screens: the world waits, the hero is carried a short step through the doorway while the screen slides over
    const d = _w.set(p.vel.x, 0, p.vel.z); if (d.lengthSq() < 0.5) d.set(Math.sin(p.yaw || 0), 0, Math.cos(p.yaw || 0)); d.normalize();
    scroll = { t: 0, dur, hold: true, from: p.pos.clone(), to: p.pos.clone().addScaledVector(d, 1.6) };
    try { p.hold?.('view-room', { hide: false }); } catch (e) {}
    if (!ctx.paused) { try { ctx.paused = true; pausedByUs = true; } catch (e) {} }
  }
  function stepScroll(p, dt) {
    if (!scroll) return; scroll.t += dt; const k = smooth(scroll.t / scroll.dur);
    try { p.hold?.('view-room', { hide: false, pos: _v.copy(scroll.from).lerp(scroll.to, k) }); } catch (e) {}
    if (scroll.t >= scroll.dur) { try { p.release?.('view-room'); } catch (e) {} scroll = null; if (pausedByUs) { try { ctx.paused = false; } catch (e) {} pausedByUs = false; } }
  }
  function pose(p, dt, snap) { if (R.kind === 'side') sidePose(p, R, dt, snap); else if (R.kind === 'top') topPose(p, R, dt, snap); else if (R.kind === 'room') roomPose(p, R, dt, snap); }
  function camStep(p, dt) {
    if (R.kind === 'free' || !cam.hint) return;
    pose(p, dt, false);
    if (cam.from) {
      cam.blendT += dt;
      const k = smooth(cam.blendT / Math.max(0.01, cam.blendDur));
      V.pos.copy(fromPos); V.look.copy(fromLook);
      if (cam.followBlend) {
        _v.subVectors(p.pos, fromPlayer);
        V.pos.add(_v); V.look.add(_v);
      }
      blendView(V.pos, V.look, wantPos, wantLook, k, cam);
      // Match the visual depth change to the moving camera pivot. Collision
      // and trigger tests only ever see the checked destination.
      if(cam.rejoin){
        if(k>=1||p.dead||p.held||p.mounted||ctx.cutscene){p._laneOffset=null;cam.rejoin=null}
        else (p._laneOffset ||= new THREE.Vector3()).copy(cam.rejoin).multiplyScalar(1-k);
      }
      if (cam.blendT >= cam.blendDur) cam.from = null;
    }
    else { V.pos.copy(wantPos); V.look.copy(wantLook); }
  }

  // ------------------------------------------------------------------------------------------------ rooms: enemies, shutters
  const tracked = new Map(); // entity -> {home, yaw, part, room}
  const gone = []; // defeated enemies waiting for a room reset: {part, home, yaw, room}
  let scanned = false;
  const isEnemy = (e) => e && e.isEnemy && !e.isProjectile && !e.isBoss && !e.def?.boss;
  const alive = (e) => e && !e.dead && e.alive !== false && !e._removed;
  function track(e) { if (!isEnemy(e) || tracked.has(e)) return; const room = roomAt(e.pos, 0.2); tracked.set(e, { home: e.pos.clone(), yaw: e.yaw || 0, part: e.part, room }); if (room) room.enemies.add(e); }
  function scan() { scanned = true; for (const e of ctx.entities || []) track(e); }
  on('entitySpawned', (e) => { if (scanned) track(e); });
  on('entityRemoved', (e) => {
    const t = tracked.get(e); if (!t) return; tracked.delete(e); t.room?.enemies.delete(e);
    if (t.room && t.part && !e._vwReset) gone.push({ part: t.part, home: t.home, yaw: t.yaw, room: t.room });
  });
  const resetOn = (room) => !!room && (room.reset === 'yes' || (room.reset === 'level' && cfg.preset === 'rooms' && cfg.rooms.reset));
  V.liveIn = (room) => { let n = 0; for (const e of room?.enemies || []) if (alive(e)) n++; return n; };
  function onRoomChange(from, to, p, first) {
    if (from && resetOn(from)) {
      for (const e of from.enemies) { const t = tracked.get(e); if (!t || !alive(e)) continue; try { e.pos.copy(t.home); e.vel?.set?.(0, 0, 0); if (Number.isFinite(e.maxHp)) e.hp = e.maxHp; e.yaw = t.yaw; } catch (err) {} }
    }
    if (to && resetOn(to)) {
      for (let i = gone.length - 1; i >= 0; i--) {
        const g = gone[i]; if (g.room !== to) continue; gone.splice(i, 1);
        try { const e = ctx.spawn?.(g.part.type, { pos: [g.home.x, g.home.y, g.home.z], yawRad: g.yaw, scale: g.part.scale, props: structuredClone(g.part.props || {}) }); if (e) { tracked.set(e, { home: g.home.clone(), yaw: g.yaw, part: g.part, room: to }); to.enemies.add(e); V.stats.resets++; } } catch (err) {}
      }
    }
    if (to) { to.cleared = V.liveIn(to) === 0; if (!first) { fire('roomEntered', { group: to.name || to.key, value: to.name || to.key }); if (cfg.preset === 'rooms' || to.lock === 'clear') hud.room(to.name); } }
  }
  // freeze the enemies of other rooms (fixed rooms: off-screen rooms wait)
  function freezeOthers() {
    if (cfg.preset !== 'rooms') return;
    for (const [e, t] of tracked) {
      const want = t.room && t.room !== V.room ? 0 : 1;
      if (want === 0 && !e._vwFrozen) { e._vwFrozen = true; e.timeScale = 0; }
      else if (want === 1 && e._vwFrozen) { e._vwFrozen = false; e.timeScale = 1; }
    }
  }
  V.roomLocked = (sh) => {
    const p = P(); if (!p) return false;
    const room = sh._room !== undefined ? sh._room : (sh._room = (sh.roomName && V.rooms.find((r) => r.name === sh.roomName)) || roomAt(sh.pos, 0.8));
    if (!room || room.lock !== 'clear' || V.room !== room || scroll) return false;
    if (!room.contains(p.pos, -1.6)) return !!sh.closed && V.liveIn(room) > 0; // stays shut while you are in the doorway
    return V.liveIn(room) > 0;
  };
  function clearCheck() {
    const r = V.room; if (!r || r.lock !== 'clear' || r.cleared) return;
    if (V.liveIn(r) === 0) { r.cleared = true; V.stats.cleared++; fire('roomCleared', { group: r.name || r.key, value: r.name || r.key }); sfx('chime', { pitch: 1.1 }); hud.room((r.name ? r.name + ': ' : '') + 'clear!'); }
  }

  // Let the pipe preview the short alignment onto a destination plane.
  // A flip excursion remains attached to its original return layer.
  V.pipeDestination = (at,frame) => {
    const L = levelLane;
    if (excursion || layerAnim || scroll || L.layers < 2 || resolve({pos:at}).key !== 'side') return;
    const across = new THREE.Vector3(L.cx,0,L.cz);
    if (frame?.q) across.applyQuaternion(frame.q);
    const d = at.dot(across) - _w.set(L.ox, L.oy || 0, L.oz).dot(across);
    const to = clamp(Math.round(-d / L.spacing), 0, L.layers - 1);
    const shift = layerDepth(L, to) - d;
    if (to === V.layer || Math.abs(shift) >= Math.min(1.6, L.spacing / 2)) return;
    return {to, shift:across.multiplyScalar(shift)};
  };
  V.arriveByPipe = p => {
    if (!p || p.dead || p.mounted) return;
    const to = V.pipeDestination(p.pos,p.gravityFrame)?.to;
    if (to == null) return;
    V.layer = to;
    hud.layer(to, levelLane.layers);
    const value = String(to + 1);
    fire('layerChanged', {group:value, value});
  };

  // ------------------------------------------------------------------------------------------------ layers + doors
  V.canUseDoor = (door) => {
    const p = P(); if (!p || layerAnim || R.kind !== 'side' || R.key !== 'side' || levelLane.layers < 2) return false;
    return Math.abs(laneD(levelLane, door.pos) - layerDepth(levelLane, V.layer)) < 1.6;
  };
  V.useDoor = (door) => {
    const L = levelLane; const n = L.layers; let to = door.to === 'next' ? (V.layer + 1) % n : clamp((+door.to || 1) - 1, 0, n - 1);
    if (to === V.layer) to = (V.layer + 1) % n;
    V.setLayer(to + 1, door);
  };
  V.setLayer = (v, door = null) => {
    const p = P(); const L = levelLane; if (!p || excursion || L.layers < 2 || layerAnim) return false;
    let to = v === 'next' ? (V.layer + 1) % L.layers : clamp(Math.round(+v || 1) - 1, 0, L.layers - 1);
    if (to === V.layer) return false;
    const from = p.pos.clone(); const dd = layerDepth(L, to) - laneD(L, p.pos);
    const toP = from.clone(); toP.x += L.cx * dd; toP.z += L.cz * dd;
    if (door) { const s = laneS(L, door.pos) - laneS(L, from); toP.x += L.ax * s; toP.z += L.az * s; }
    layerAnim = { t: 0, dur: 0.5, from, to: toP, layer: to, yaw0: p.yaw };
    try { p.hold?.('view-layer', { hide: false }); } catch (e) {}
    sfx('door', { pitch: 1.1 }); V.layer = to; hud.layer(to, L.layers);
    fire('layerChanged', { group: String(to + 1), value: String(to + 1) });
    return true;
  };
  function stepLayer(p, dt) {
    if (!layerAnim) return; const A = layerAnim; A.t += dt; const k = smooth(A.t / A.dur);
    _v.copy(A.from).lerp(A.to, k); _v.y += Math.sin(k * Math.PI) * 0.5;
    try { p.hold?.('view-layer', { hide: false, pos: _v }); } catch (e) {}
    p.yaw = Math.atan2(-levelLane.cx, -levelLane.cz); // walking into the screen
    if (A.t >= A.dur) { try { p.release?.('view-layer'); } catch (e) {} p.yaw = Math.atan2(levelLane.ax, levelLane.az); layerAnim = null; }
  }
  // lane hold: cancel drift across the lane, ease back onto the current layer's line (also after a top-down courtyard)
  function laneHold(p) {
    const L = R.lane; if (!L || R.kind !== 'side' || layerAnim || scroll || p.mounted || p.dead || CLIMBISH.has(p.state) || p.isHeldBy?.('view-layer')) return;
    const target = R.key === 'side' ? layerDepth(L, V.layer) : 0;
    const off = laneD(L, p.pos) - target, vp = p.vel.x * L.cx + p.vel.z * L.cz, want = clamp(-off * 7, -9, 9);
    p.vel.x += (want - vp) * L.cx; p.vel.z += (want - vp) * L.cz;
  }

  // ------------------------------------------------------------------------------------------------ profile, tuning, input
  // A held direction belongs to the view where the gesture began. Project it
  // onto a new lane once, then return control to the new view on steering.
  let carry=null, lastWish=null;
  const aligned=(m,a)=>a&&m&&(m.x*a.mx+m.z*a.mz)>.94*Math.max(.16,Math.hypot(m.x,m.z));
  function handoff(m,n,reset){
    if(reset||!aligned(m,lastWish)){lastWish=carry=null;return}
    if(R.key===n.key&&R.kind===n.kind)return;
    carry=null;
    if(R.kind==='free'||n.kind==='free')return;
    const a={...lastWish};
    if(n.kind==='side'&&n.lane){
      const L=n.lane,d=a.x*L.ax+a.z*L.az;
      if(Math.abs(d)<.15){
        // A perpendicular arrival has no forward component along this lane.
        // Don't turn it into an unintended sideways step during the blend.
        a.x=a.z=0;carry=a;return;
      }
      a.x=L.ax*Math.sign(d);a.z=L.az*Math.sign(d);
    }
    carry=a;
  }
  setViewProfile(ctx, {
    id: 'view',
    wish(pl, w, move) {
      const len=Math.hypot(move.x,move.z);
      if(aligned(move,carry)){
        w.x=carry.x;w.z=carry.z;w.mag=!(w.x||w.z)?0:Math.min(1,len*(R.kind==='side'||cfg.top.eight?1.42:1));
      }else{
        carry=null;
        if (R.kind === 'side' && R.lane) sideWish(w, move, R.lane.a);
        if (R.kind === 'top' || R.kind === 'room') topWish(w, move, R.yaw ?? V.topYaw, cfg.top.eight);
      }
      if(w.mag>.08&&len>.08)Object.assign(lastWish??={}, {mx:move.x/len,mz:move.z/len,x:w.x,z:w.z});
      else if(!carry)lastWish=null;
      return w;
    },
  });
  const tune = (t) => {
    if (R.kind === 'side') { t.turnRate = Math.max(t.turnRate || 0, 40); t.airAccel = (t.airAccel || 28) * 1.45; t.airDecel = Math.max(t.airDecel || 0, 14); if (cfg.side.run) t.runSpeed = (t.runSpeed || 8.5) * (0.84 + 0.3 * runK); }
    else if (R.kind === 'top' || R.kind === 'room') { t.turnRate = Math.max(t.turnRate || 0, 30); t.groundDecel = (t.groundDecel || 50) * 1.3; }
  };
  let tunedOn = null, unFacing = null;
  function attachPlayer(p) {
    if (tunedOn === p) return; tunedOn = p;
    try { p.tuningMods?.add?.(tune); } catch (e) {}
    
    const lo = p.loadout;
    if (lo?.setFacingProvider) unFacing = lo.setFacingProvider(() => (aimActive() ? aimYaw() : null));
  }
  // ------------------------------------------------------------------------------------------------ aim
  const aimActive = () => !world?.pipes?.ride && (R.kind === 'side' || R.kind === 'top' || R.kind === 'room');
  const aimYaw = () => { const d = V.aim.dir; if (R.kind === 'side' && R.lane) { const s = d.x * R.lane.ax + d.z * R.lane.az; return Math.atan2(R.lane.ax * (s >= 0 ? 1 : -1), R.lane.az * (s >= 0 ? 1 : -1)); } return Math.atan2(d.x, d.z); };
  V.aimDir = () => V.aim.dir.clone(); V.aimYaw = aimYaw; V.aimActive = aimActive;
  let S = null; try { S = getAim(ctx); } catch (e) { S = null; }
  const unAim = [];
  if (S?.setRayProvider) {
    unAim.push(S.setRayProvider('view', (o, d) => { const p = P(); if (!p || !aimActive()) return false; d.copy(V.aim.dir); o.set(p.pos.x, p.pos.y + 1.2 * (p.scale || 1), p.pos.z).addScaledVector(d, -0.5); return true; }, 10));
    unAim.push(S.setReticleProvider('view', (out) => {
      const p = P(); const c = ctx.camera?.camera;
      if (out?.mode === 'aim' && p && aimActive() && c?.isCamera) { const tr = S.trace(); c.updateMatrixWorld?.(); _v.copy(tr.point).project(c); if (_v.z < 1) { out.ndcX = clamp(_v.x, -0.95, 0.95); out.ndcY = clamp(_v.y, -0.92, 0.92); } }
    }, 10));
  }
  // reticle ring (top-down: on the ground at the cursor; side: in the lane plane)
  let ring = null;
  const scene = ctx.root || world?.root || ctx.scene || null;
  if (scene && typeof THREE.RingGeometry === 'function') {
    ring = new THREE.Mesh(new THREE.RingGeometry(0.34, 0.5, 28), new THREE.MeshBasicMaterial({ color: 0xffe36b, transparent: true, opacity: 0.85, depthTest: false, depthWrite: false, side: THREE.DoubleSide }));
    const dot = new THREE.Mesh(new THREE.CircleGeometry(0.09, 12), ring.material); ring.add(dot); ring.renderOrder = 30; ring.visible = false; ring.name = 'vw_reticle'; scene.add(ring);
  }
  function aimFrame(p, dt) {
    const A = V.aim, inp = ctx.input; A.t += dt;
    if (!aimActive()) { if (ring) ring.visible = false; return; }
    const side = R.kind === 'side' && R.lane;
    // screen axes of the view: top = (right r, up f) on the ground; side = (lane axis, world up)
    const Y = R.yaw ?? V.topYaw, fx = Math.sin(Y), fz = Math.cos(Y), rx = -fz, rz = fx;
    const mdx = +inp?.lookMouse?.dx || 0, mdy = +inp?.lookMouse?.dy || 0, kx = +inp?.lookKeys?.x || 0, ky = +inp?.lookKeys?.y || 0;
    if (Math.abs(mdx) + Math.abs(mdy) > 0.5) {
      const k = 0.022; A.src = 'mouse'; A.t = 0;
      if (side) { const L = R.lane; A.cursor.x += L.ax * mdx * k; A.cursor.z += L.az * mdx * k; A.cursor.y -= mdy * k; }
      else { A.cursor.x += (rx * mdx - fx * mdy) * k; A.cursor.z += (rz * mdx - fz * mdy) * k; A.cursor.y = 0; }
      if (A.cursor.length() > 7) A.cursor.setLength(7);
    } else if (kx || ky) {
      A.src = 'keys'; A.t = 0;
      if (side) { const L = R.lane, s = kx || (A.cursor.x * L.ax + A.cursor.z * L.az >= 0 ? 1 : -1); A.cursor.set(L.ax * s, -ky, L.az * s).setLength(3.2); }
      else A.cursor.set(rx * kx - fx * ky, 0, rz * kx - fz * ky).setLength(3.2);
    } else if (A.t > 2.5) {
      // idle: the aim follows the hero's facing (on the lane: the way they look)
      let fy = p.yaw || 0; if (side) { const s = Math.sin(fy) * R.lane.ax + Math.cos(fy) * R.lane.az; fy = Math.atan2(R.lane.ax * (s >= 0 ? 1 : -1), R.lane.az * (s >= 0 ? 1 : -1)); }
      _w.set(Math.sin(fy) * 3.2, 0, Math.cos(fy) * 3.2); A.cursor.lerp(_w, 1 - Math.exp(-dt / 0.15)); A.src = 'facing';
    }
    if (side) { const L = R.lane, s = A.cursor.x * L.ax + A.cursor.z * L.az; A.cursor.set(L.ax * s, A.cursor.y, L.az * s); }
    if (A.cursor.lengthSq() > 0.04) A.dir.copy(A.cursor).normalize();
    if (ring) {
      const armed = !!(p.loadout?.eq?.active || p.loadout?.carry?.item) || !!inp?.aim?.held;
      ring.visible = armed && cfg.top.aim !== false && !p.dead;
      if (ring.visible) {
        if (side) { ring.position.set(p.pos.x + A.dir.x * 2.6, p.pos.y + 1.2 + A.dir.y * 2.6, p.pos.z + A.dir.z * 2.6); ring.rotation.set(0, Math.atan2(R.lane.cx, R.lane.cz), 0); }
        else { const L = A.src === 'mouse' ? A.cursor.length() : 3.2; ring.position.set(p.pos.x + A.dir.x * L, p.pos.y + 0.08, p.pos.z + A.dir.z * L); ring.rotation.set(-Math.PI / 2, 0, 0); }
      }
    }
  }

  // ------------------------------------------------------------------------------------------------ systems
  // Remember the actual lane and layer. Exploring in depth must not
  // accidentally select a second side camera or activate a Layer Door.
  let excursion=null,marker=null;
  const upright=new THREE.Vector3(0,1,0);
  function preview(at,up,status){
    if(!scene)return;
    if(!marker){
      marker=new THREE.Mesh(new THREE.RingGeometry(.39,.5,32),new THREE.MeshBasicMaterial({transparent:true,opacity:.86,side:THREE.DoubleSide,depthWrite:false,depthTest:false}));
      marker.renderOrder=31;marker.name='Return to lane';scene.add(marker);
    }
    marker.position.copy(at).addScaledVector(up,.06);
    marker.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),up);
    marker.userData.returnStatus=status;
    marker.material.color.setHex(status==='direct'?0x35f6ce:status==='blocked'?0xff405b:0xffb238);
    marker.visible=true;
  }
  function flipView(p,dt){
    if(marker)marker.visible=false;
    if(!cfg.side.flip)return;
    if(p.dead||cam.respawned){excursion=null;return}
    if(ctx.battle?.active||ctx.cutscene||p.mounted||p.held||layerAnim||scroll||CLIMBISH.has(p.state))return;
    const pressed=ctx.input?.flipView?.pressed;
    if(pressed)ctx.input.flipView.pressed=false;
    if(!excursion){
      if(!pressed||R.kind!=='side'||!R.lane)return;
      excursion={lane:R.lane,layer:V.layer,key:R.key,origin:p.pos.clone(),time:cfg.side.flipTime};
      sfx('chime');return;
    }
    const f=excursion;
    if(f.time>0){
      const before=Math.ceil(f.time);
      f.time=Math.max(0,f.time-dt);
      if(before!==Math.ceil(f.time)&&before<=4&&f.time>0)hud.room('Back to 2D in '+Math.ceil(f.time));
    }
    const passive=!pressed&&(!cfg.side.flipTime||f.time>0);
    const L=f.lane;
    const depth=f.key==='side'?layerDepth(L,f.layer):0;
    const shift=depth-laneD(L,p.pos);
    const target=p.pos.clone();target.x+=L.cx*shift;target.z+=L.cz*shift;
    const radius=p.radius||.42,height=p.height||1.6;
    const up=p.gravityFrame?upright.clone().applyQuaternion(p.gravityFrame.q):upright;
    function clear(at){
      const view=resolve({pos:at});
      if(view.key!==f.key||view.kind!=='side')return false;
      if(up.y<.9999){
        const pos=new THREE.Vector3();
        for(const d of [radius,height*.5,height-radius]){
          pos.copy(at).addScaledVector(up,d);
          if(world.col.overlapSphere(pos,Math.max(.02,radius-.025)).some(c=>c.flags.solid&&!c.flags.sensor&&!c.flags.oneWay&&c.owner!==p))return false;
        }
        return true;
      }
      for(const c of world.col.query(at.x-radius,at.z-radius,at.x+radius,at.z+radius)){
        if(!c.enabled||c.removed||!c.flags.solid||c.flags.sensor||c.flags.oneWay||c.owner===p)continue;
        if(c.cylOverlap(at.x,at.z,radius,at.y+.035,at.y+height-.015))return false;
      }
      return true;
    }
    // Try nearby spots along the original line.
    // A fully blocked return goes back to the launch spot if it is clear.
    const exact=clear(target);
    if(passive&&exact){f.hint=null;preview(target,up,'direct');return}
    // Only slow down the expensive search when the projected point is
    // occupied. A button press or timeout always rechecks moving blockers.
    if(passive&&f.hint&&f.hint.until>ctx.time&&target.distanceToSquared(f.hint.target)<.025){
      preview(f.hint.at,up,f.hint.status);return;
    }
    let landing=exact?target:null;
    for(let i=1;!landing&&i<=12;i++){
      for(const sign of [-1,1]){
        const at=target.clone();
        at.x+=sign*L.ax*i*.25;at.z+=sign*L.az*i*.25;
        if(clear(at)){landing=at;break}
      }
    }
    let fallback=false;
    if(!landing){
      fallback=true;
      const start=f.origin.clone(),off=depth-laneD(L,start);
      start.x+=L.cx*off;start.z+=L.cz*off;
      if(clear(start))landing=start;
    }
    if(passive){
      f.hint={until:ctx.time+.1,target,at:landing||target,status:!landing?'blocked':fallback?'origin':'nearby'};
      preview(f.hint.at,up,f.hint.status);return;
    }
    if(!landing){
      toast('Lane blocked. Move along the path and try again.');
      f.time=cfg.side.flipTime?2:0;return;
    }
    const speed=p.vel.dot(new THREE.Vector3(L.ax,0,L.az)),vy=p.vel.y;
    const lens=ctx.camera?.camera,rig=ctx.camera?.rig;
    if(lens && rig){
      const pos=lens.position.clone(),look=lens.getWorldDirection(new THREE.Vector3());
      const dist=Math.max(1,pos.distanceTo(p.pos));
      look.multiplyScalar(dist).add(pos);
      cam.returnShot={pos,look,offset:p.pos.clone().sub(landing),duration:Math.min(.95,.46+p.pos.distanceTo(landing)*.032)};
      rig.follow?.lastPos?.copy(landing);
    }
    p.teleport(landing,Math.atan2(L.ax,L.az)+(speed<0?Math.PI:0),!!cam.returnShot);
    p.vel.set(speed*L.ax,vy,speed*L.az);
    V.layer=f.layer;excursion=null;
    sfx('chime',{pitch:1.3});
  }
  // Compose each field independently. The underlying unlocks survive field exit.
  const localMoves={},owners={};
  function moveFields(p){
    for(const k in localMoves){delete localMoves[k];delete owners[k]}
    const apply=z=>{
      const moves=z.part?.props?.$moves;
      if(!moves||!z.enabled)return;
      if(z.part.type==='vw_move_zone'){
        const dx=p.pos.x-z.pos.x,dz=p.pos.z-z.pos.z,c=Math.cos(z.yaw),s=Math.sin(z.yaw);
        if(Math.abs(dx*c-dz*s)>z.hx||Math.abs(dx*s+dz*c)>z.hz||p.pos.y<z.pos.y-.025||p.pos.y>z.pos.y+z.h)return;
      }else if(!z.contains(p.pos))return;
      for(const k in moves){
        if(typeof moves[k]!=='boolean')continue;
        const prev=owners[k],priority=z.priority??1;
        if(!prev||priority>(prev.priority??1)||(priority===(prev.priority??1)&&z.volume<prev.volume)){
          localMoves[k]=moves[k];owners[k]=z;
        }
      }
    };
    V.zones.forEach(apply);V.rooms.forEach(apply);
    if((R.kind==='top'||R.kind==='room')&&!cfg.top.jump&&localMoves.jump===undefined)localMoves.jump=false;
    if(R.kind==='side'&&!cfg.side.wallJump&&localMoves.wallKick===undefined)localMoves.wallKick=false;
    p._zoneMoves=localMoves;
  }
  let first = true;
  on('respawn', () => { cam.respawned = true; });
  const pre = {
    update(dt) {
      const p = P(); if (!p) return;
      attachPlayer(p); if (!scanned) scan();
      flipView(p,dt);
      const N = resolve(p);
      if(excursion)Object.assign(N,{kind:'free',key:'excursion',lane:null,zone:null,blend:.45});
      else if(R.key==='excursion')N.blend=.45;
      // (INT-P1) a respawn into another view or room cuts to it: blending (or scrolling) from the old room's far-away shot left
      // the hero off screen (behind the lens) for most of a second
      const respawned = cam.respawned; cam.respawned = false;
      if(carry&&!aligned(ctx.input?.move,carry))carry=null;
      handoff(ctx.input?.move,N,first||respawned||p.dead||p.mounted||layerAnim);
      if (first || N.key !== R.key || N.kind !== R.kind) { if (respawned && !first && N.kind !== 'free') N.blend = 0; enter(N, p, first); first = false; }
      else { R.room = N.room; R.zone = N.zone; R.bounds = N.bounds; }
      const inp = ctx.input;
      moveFields(p);
      // facing lock while attacking (top-down): face the aim, keep that facing through the swing
      if (inp?.attack?.pressed && (R.kind === 'top' || R.kind === 'room') && !p.mounted) {
        if (V.aim.src !== 'facing' && V.aim.t < 3) p.yaw = aimYaw();
        lockYaw = p.yaw; lockT = 0.34;
      }
    },
  };
  const mid = { update() { const p = P(); if (p) laneHold(p); } };
  const post = {
    dispose() { V.dispose(); },
    update(dt) {
      const p = P(); if (!p) return;
      stepLayer(p, dt); stepScroll(p, dt);
      if (lockT > 0) { lockT -= dt; if (lockYaw != null) p.yaw = lockYaw; }
      // run ramp: holding one direction on the ground builds speed (2D)
      if (R.kind === 'side' && cfg.side.run) {
        const mx = +ctx.input?.move?.x || 0, dir = Math.abs(mx) > 0.3 ? Math.sign(mx) : 0;
        if (dir && dir === runDir) { if (p.grounded || runK > 0) runK = Math.min(1, runK + dt / 0.9); } else { runK = dir ? 0 : Math.max(0, runK - dt * 4); runDir = dir; }
        if (runK >= 1 && !runFull && p.grounded) { runFull = true; try { ctx.particles?.burst?.('dust', p.pos.clone(), { count: 8 }); } catch (e) {} } else if (runK < 0.9) runFull = false;
      } else runK = 0;
      freezeOthers(); clearCheck();
      camStep(p, dt);
    },
    frameUpdate(dt) {
      const p = P(); if (p) aimFrame(p, dt);
      // lens: the hint carries the view's fov (CameraRig blends it with the hint weight; W4K hook)
      hud.update(dt);
      const c = ctx.camera?.camera; if (c?.position) for (const b of V.backdrops) b.follow(c.position);
    },
  };
  const unreg = [];
  try { unreg.push(ctx.registerSystem?.(pre, { phase: 'pre', name: 'view.pre', pausable: false, builtin: true })); } catch (e) {}
  try { unreg.push(ctx.registerSystem?.(mid, { phase: 'world', name: 'view.lane', pausable: false, builtin: true })); } catch (e) {}
  try { unreg.push(ctx.registerSystem?.(post, { phase: 'post', name: 'view.post', pausable: false, builtin: true })); } catch (e) {}

  V.state = () => ({ kind: R.kind, key: R.key, layer: V.layer, room: V.room?.name || V.room?.key || null, zone: V.zone?.name || null, hint: cam.hint, scrolling: !!scroll, layerAnim: !!layerAnim, runK });
  let disposed = false;
  V.dispose = () => {
    if(P())P()._laneOffset=null;
    if (disposed) return; disposed = true;
    for (const u of unreg) { try { u?.(); } catch (e) {} }
    for (const o of offs) { try { o(); } catch (e) {} }
    popHint(0); hud.dispose(); setViewProfile(ctx, null);
    if (scroll) { try { ctx.player?.release?.('view-room'); } catch (e) {} if (pausedByUs) { try { ctx.paused = false; } catch (e) {} } }
    if (layerAnim) { try { ctx.player?.release?.('view-layer'); } catch (e) {} }
    try { tunedOn?.tuningMods?.delete?.(tune); if(tunedOn)tunedOn._zoneMoves=null; } catch (e) {}
    try { unFacing?.(); } catch (e) {} unFacing = null;
    for (const u of unAim) { try { u(); } catch (e) {} } unAim.length = 0;
    if(marker){marker.removeFromParent();marker.geometry.dispose();marker.material.dispose()}
    if (ring) { try { ring.parent?.remove(ring); ring.geometry.dispose(); ring.material.dispose(); } catch (e) {} }
  };
  return V;
}
