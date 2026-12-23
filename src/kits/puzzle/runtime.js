// k3_puzzle runtime: ctx.kits.puzzle (API in ./index.js). One service per World build: every Puzzle Room of the level as a live
// grid (./model.js rules), its pieces as entities snapped to the grid, the hero layer (push stance, grab + pull, turning mirrors,
// stepping on switches / teleports / reset buttons, one-way clamps, no jumping in classic rooms, pits set the hero back), the turn
// (moves -> conveyors -> gates / beams / plates), undo / reset (exact snapshots of every piece + the hero), beams, the solved state
// (rule triggers, exit door, signal, chests, best moves), camera hints per room and the HUD.
import * as THREE from 'three';
import { Entity } from '../../play/Entity.js';
import { Mech } from '../../parts/mech_util.js';
import { levelRooms, cellWorld, cellOf, inGrid, columns, topOf, blockAt, evaluate, tryPush, tryPull, tryRotate, stepSwitch, applyMove, cloneState, exactKey, DX, DZ, PULLABLE, doorCell } from './model.js';
import { solveRoom } from './solver.js';
import { roomMesh, roomColliders, beamCol, drawBoard, C0 } from '../../parts/kit_puzzle.js';
import { createPuzzleHud, starsFor } from '../../ui/puzzle/hud.js';
import { rewindKeep } from '../../play/rewindOrder.js';

const TAU = Math.PI * 2;
const MEM = new WeakMap();
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const ease = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const rotY = (x, z, a) => { const c = Math.cos(a), s = Math.sin(a); return [x * c + z * s, -x * s + z * c]; };
const partYaw = (p) => ((+p.rot || 0) * Math.PI) / 2 + ((+p.yaw || 0) * Math.PI) / 180;
const quarter = (a) => ((Math.round(a / (Math.PI / 2)) % 4) + 4) % 4;
const _v = new THREE.Vector3();
const STATIC = new Set(['pz_wall', 'pz_ledge', 'pz_ice_tile', 'pz_oneway_tile']);
const SLIDE_T = 0.17, ICE_T = 0.085, FALL_T = 0.2, TELE_T = 0.28, PUSH_DELAY = 0.2, HEAVY_DELAY = 0.6, PULL_DELAY = 0.1;

// a pz_ piece: a Mech whose step() is driven by the room (visual state); `role` says what it shows
class Piece extends Mech {
  constructor(part, ctx, opts, rr) { super(part, ctx, opts); this.rr = rr; this.noSlow = true; this.alwaysActive = true; this.anim = null; this.vis = {}; }
  step(dt) { this.rr?.pieceStep?.(this, dt); }
}

export function createPuzzle(ctx, world) {
  const level = ctx.level || world?.level || {};
  const getDef = (t) => ctx.registry?.getDef?.(t);
  const cfg = (level.ext && typeof level.ext.puzzle === 'object' && level.ext.puzzle) || {};
  const levelKey = String(ctx.gameInfo?.levelId || level.id || level.name || 'level');
  const inGame = !!ctx.save?.active;
  let SAVE;
  if (inGame) { const d = ctx.save.data; SAVE = d.puzzle && typeof d.puzzle === 'object' ? d.puzzle : (d.puzzle = { best: {} }); }
  else { const key = world || ctx; SAVE = MEM.get(key); if (!SAVE) { SAVE = { best: {} }; MEM.set(key, SAVE); } }
  SAVE.best ||= {}; rewindKeep(SAVE);
  const { rooms: R0, loose } = levelRooms(level, getDef);
  const fire = (trigger, payload = {}) => { try { ctx.rules?.fire?.(trigger, payload); } catch (e) {} };
  const emit = (kind, detail = {}) => { try { ctx.events?.emit?.('puzzle', { kind, ...detail }); } catch (e) {} };
  const sfx = (name, pos, o) => { try { ctx.audio?.play?.(name, { pos, volume: 0.7, ...(o || {}) }); } catch (e) {} };
  const burst = (kind, pos, o) => { try { ctx.particles?.burst?.(kind, pos, o || {}); } catch (e) {} };
  const showHud = cfg.hud !== false, allowUndo = cfg.undo !== false, allowHints = cfg.hints !== false;

  // ------------------------------------------------------------------------------------------------ rooms
  const rooms = R0.map((R) => {
    const holes = new Set(); R.cells.forEach((c, k) => { if (c.floor < 0) holes.add(k); });
    const rr = { R, S: cloneState(R.init), D: null, moves: 0, undo: [], solved: false, best: SAVE.best[levelKey + ':' + R.id] || 0, holes, ents: new Map(), anims: new Map(), busy: 0, beamG: null, hintId: null, view: { mirrors: {}, colors: {} }, roomEnt: null, solvedAt: -1 };
    rr.D = evaluate(R, rr.S);
    rr.k = R.cell / C0; rr.lockExit = R.part.props?.lockExit !== false; rr.undoKeys = allowUndo && R.part.props?.undo !== false;
    rr.pieceStep = (e, dt) => pieceStep(rr, e, dt);
    return rr;
  });
  const roomOfPid = new Map(); for (const rr of rooms) { roomOfPid.set(rr.R.id, rr); for (const pid of rr.R.pieceIds) roomOfPid.set(pid, rr); }
  const roomByName = (name) => (name ? rooms.find((r) => r.R.name === name || r.R.id === name) : null) || K.room || rooms[0] || null;

  const K = {
    id: 'puzzle', ctx, world, rooms, room: null, loose: loose.length, version: 0,
    get player() { const p = ctx.player; return p && p.pos && !p.dead ? p : null; },
    create(part, c) { try { return createPart(part, c); } catch (e) { console.error('[puzzle create ' + part?.type + ']', e); return undefined; } },
    moves(name) { return roomByName(name)?.moves ?? 0; },
    state(name) { const rr = roomByName(name); return rr ? cloneState(rr.S) : null; },
    stateKey(name) { const rr = roomByName(name); return rr ? exactKey(rr.S) : ''; },
    derived(name) { return roomByName(name)?.D || null; },
    undo(name) { const rr = roomByName(name); return rr ? undo(rr) : false; },
    reset(name) { const rr = roomByName(name); return rr ? reset(rr) : false; },
    forceSolve(name) { const rr = roomByName(name); if (rr && !rr.solved) solved(rr, true); },
    snapshot(name) { const rr = roomByName(name); return rr ? snap(rr) : null; },
    restore(s, name) { const rr = roomByName(name); if (rr && s) restoreSnap(rr, s, true); },
    get beams() { return rooms.map((r) => r.D?.beams || []); },
    pairs(name) { return roomByName(name)?.R.pads || {}; },
    hint(name) { const rr = roomByName(name); return rr ? hintFor(rr) : null; },
    // test / bot helpers: the hero's grid cell in the room and a direct move
    heroCell(rr = K.room) { const p = K.player; return rr && p ? heroCell(rr, p) : null; },
    tryMove(kind, d, name) { const rr = roomByName(name); const p = K.player; if (!rr || !p) return false; const h = heroCell(rr, p); if (!h) return false; const f = { push: tryPush, pull: tryPull, rotate: tryRotate, crank: tryRotate, switch: (R, S, D, h, c) => stepSwitch(R, S, c) }[kind]; const mv = f?.(rr.R, rr.S, rr.D, h, d); if (!mv) return false; commit(rr, mv); return true; },
    busy(name) { const rr = roomByName(name); return !!rr && rr.anims.size > 0; },
    dispose() {},
  };

  // ------------------------------------------------------------------------------------------------ entities
  function snappedPart(part, rr, o = {}) {
    const R = rr.R; const q = Array.isArray(part.pos) ? part.pos : [0, 0, 0]; const [i, j] = cellOf(R, +q[0] || 0, +q[2] || 0);
    const [x, z] = cellWorld(R, clamp(i, 0, R.cols - 1), clamp(j, 0, R.rows - 1)); const c = R.cells[clamp(j, 0, R.rows - 1) * R.cols + clamp(i, 0, R.cols - 1)];
    const y = o.y ?? (R.y + (o.floor === false ? 0 : Math.max(0, c.floor)) * R.H);
    const qn = quarter(partYaw(part) - R.yaw);
    return { ...part, pos: [x, y, z], rot: 0, yaw: ((R.yaw + (o.noTurn ? 0 : qn) * Math.PI / 2) * 180) / Math.PI, scale: [rr.k, rr.k, rr.k], _i: i, _j: j, _q: qn };
  }
  function createPart(part, c) {
    const def = getDef(part.type); const type = def?.puzzleBase || part.type; const pid = String(part.id ?? '');
    const rr = roomOfPid.get(pid);
    if (type === 'pz_room') { if (!rr) return undefined; return roomEntity(part, c, rr); }
    if (type === 'pz_scoreboard' || type === 'pz_reward') return helperEntity(part, c, type);
    if (!rr) return undefined; // a loose piece: plain scenery (the doctor reports it)
    const R = rr.R;
    const blk = rr.S.blocks.find((b) => b.pid === pid);
    if (blk) {
      const sp = snappedPart(part, rr, { y: R.y + blk.z * R.H, noTurn: true });
      const e = new Piece(sp, c, {}, rr); e.role = 'block'; e.kind = blk.kind; e.pid = pid; rr.ents.set(pid, e); e.isPuzzleBlock = true;
      if (blk.kind === 'mirror') setPane(e, blk.ang, 0);
      return e;
    }
    const isPit = type === 'pz_pit';
    const sp = snappedPart(part, rr, { floor: !(isPit || type === 'pz_ledge' || type === 'pz_wall') });
    if (STATIC.has(type) || isPit) {
      const e = new Entity(sp, c); if (isPit) { const cv = e.object3D.userData?.refs?.cover || e.object3D.getObjectByName('cover'); if (cv) cv.visible = false; }
      e._static = true; return e;
    }
    const e = new Piece(sp, c, {}, rr); e.role = type; e.pid = pid; e.cell = sp._j * R.cols + sp._i; e.q = sp._q; rr.ents.set(pid, e);
    if (type === 'pz_mirror') setPane(e, rr.S.mirrors[e.cell] ?? 0, 0);
    return e;
  }
  function setPane(e, o, t = 0) { const pane = e.refs?.pane; if (!pane) return; const q = e.role === 'block' ? quarter(e.yaw - e.rr.R.yaw) : e.q || 0; const want = (((o ? 135 : 45) - q * 90) * Math.PI) / 180; e.paneFrom = pane.rotation.y; e.paneTo = want; e.paneT = t > 0 ? 0 : 1; if (t <= 0) pane.rotation.y = want; }
  function roomEntity(part, c, rr) {
    const obj = roomMesh(part, c.kit, rr.holes); const cols = roomColliders(part, rr.holes);
    const e = new Piece(part, c, { object3D: obj, colliders: cols }, rr); e.role = 'room'; rr.roomEnt = e; e.exitCol = cols.findIndex((d) => d.flags?.tag === 'pz_exit'); e.doorT = 0;
    if (e.exitCol >= 0 && !rr.lockExit) e.setColEnabled(e.exitCol, false);
    // beams live under the room
    rr.beamG = new THREE.Group(); rr.beamG.name = 'pz_beams'; obj.add(rr.beamG);
    return e;
  }
  const helpers = [];
  function helperEntity(part, c, type) {
    const e = new Piece(part, c, {}, null); e.role = type; e.roomName = String(part.props?.room || ''); helpers.push(e); e.rr = null; e.lastKey = '';
    e.step = (dt) => helperStep(e, dt); return e;
  }
  function helperRoom(e) {
    if (e.rr) return e.rr; if (!rooms.length) return null;
    if (e.roomName) e.rr = rooms.find((r) => r.R.name === e.roomName || r.R.id === e.roomName) || null;
    if (!e.rr) { let best = null, bd = Infinity; for (const r of rooms) { const d = Math.hypot(r.R.x - e.pos.x, r.R.z - e.pos.z); if (d < bd) { bd = d; best = r; } } e.rr = best; }
    return e.rr;
  }
  function helperStep(e, dt) {
    const rr = helperRoom(e); if (!rr) return;
    if (e.role === 'pz_scoreboard') {
      if (e.boardVersion === K.version && e.boardRoom === rr && e.boardBest === rr.best) return;
      e.boardVersion = K.version; e.boardRoom = rr; e.boardBest = rr.best;
      const d = { title: e.part.props?.title || rr.R.name, moves: rr.moves, par: rr.R.par, best: rr.best, stars: rr.best ? starsFor(rr.best, rr.R.par) || 1 : 0 }; const key = JSON.stringify(d);
      if (key !== e.lastKey) { e.lastKey = key; const tex = e.object3D.userData?.refs?.tex; if (tex) drawBoard(tex, d); }
    } else if (e.role === 'pz_reward') {
      const lid = e.refs.lid, star = e.refs.star;
      if (rr.solved && !e.opened) {
        e.opened = true; e.openT = 0; const gold = rr.R.par > 0 && rr.solvedMoves <= rr.R.par;
        try { const n = Math.round(+e.part.props?.coins || 5); if (n > 0) ctx.game?.addCoins?.(n); } catch (er) {}
        if (gold) { try { ctx.game?.addStar?.(); } catch (er) {} if (star) star.visible = true; }
        sfx('chest', e.pos.clone()); burst('sparkle', e.pos.clone().add(_v.set(0, 1.2, 0)), { count: 30, color: gold ? 0xffd23f : 0xffffff });
      }
      if (e.opened && lid) { e.openT = Math.min(1, e.openT + dt * 2.2); lid.rotation.x = -ease(e.openT) * 1.9; }
      if (star?.visible) { star.rotation.y += dt * 2; star.position.y = 1.6 + Math.sin(e.t * 2.4) * 0.12; }
    }
  }

  // ------------------------------------------------------------------------------------------------ visuals per piece
  const worldOf = (rr, i, j, z) => { const [x, w] = cellWorld(rr.R, i, j); return _v.set(x, rr.R.y + z * rr.R.H, w); };
  function pieceStep(rr, e, dt) {
    const R = rr.R, D = rr.D, S = rr.S;
    switch (e.role) {
      case 'block': blockAnim(rr, e, dt); if (e.refs.pane && e.paneT < 1) { e.paneT = Math.min(1, e.paneT + dt / 0.25); e.refs.pane.rotation.y = e.paneFrom + (e.paneTo - e.paneFrom) * ease(e.paneT); } break;
      case 'room': {
        const want = rr.solved || !rr.lockExit ? 1 : 0; const door = e.refs.exitDoor;
        if (door && e.doorT !== want) { e.doorT = clamp(e.doorT + (want ? dt / 1.1 : -dt / 0.5), 0, 1); door.position.y = -ease(e.doorT) * R.H * 2.6; door.visible = e.doorT < 0.999; }
        break;
      }
      case 'pz_goal': { const top = (columns(R, S)[e.cell] || [])[0]; const on = !!top && top.z === R.cells[e.cell].floor; if (on !== e.vis.on) { e.vis.on = on; e.object3D.traverse((m) => { if (m.isMesh && m.material?.emissive && m.name !== 'glyph') { if (!m.userData.own) { m.material = m.material.clone(); m.userData.own = true; } m.material.emissiveIntensity = on ? 1.6 : 0.7; } }); if (on) { burst('sparkle', e.pos.clone().add(_v.set(0, 0.6, 0)), { count: 14, color: 0xffd23f }); sfx('coin', e.pos.clone(), { pitch: 1.3 }); } } break; }
      case 'pz_plate': case 'pz_scale_plate': { const on = !!D?.plates?.[e.cell]; const top = e.refs.top; if (top) { const want = on ? -0.09 : 0; top.position.y += (want - top.position.y) * Math.min(1, dt * 14); } if (on !== e.vis.on) { if (e.vis.on !== undefined) sfx(on ? 'switch' : 'click', e.pos.clone(), { pitch: on ? 1 : 0.8 }); e.vis.on = on; } break; }
      case 'pz_color_switch': { const c = R.cells[e.cell].tile?.color; const on = !!S.colors[c]; const b = e.refs.btn; if (b) { const want = on ? -0.12 : 0; b.position.y += (want - b.position.y) * Math.min(1, dt * 12); } break; }
      case 'pz_color_gate': { const open = D?.open?.[e.cell] !== false; const bars = e.refs.bars; if (bars) { const want = open ? -R.H * 2 / rr.k + 0.08 : 0; const y0 = bars.position.y; bars.position.y += (want - y0) * Math.min(1, dt * 7); bars.visible = bars.position.y > -R.H * 2 / rr.k + 0.1; } setCols(e, !open); break; }
      case 'pz_gate': { const open = D?.open?.[e.cell] !== false; e.gT = clamp((e.gT ?? 0) + (open ? dt / 0.6 : -dt / 0.5), 0, 1); for (const L of e.refs.leaves || []) L.position.x = L.userData.side * ease(e.gT) * 0.62; e.colliders?.[0] && (e.colliders[0].enabled = !open); if (open !== e.vis.open) { if (e.vis.open !== undefined) sfx('door', e.pos.clone(), { pitch: open ? 1 : 0.8 }); e.vis.open = open; } break; }
      case 'pz_teleport': if (e.refs.swirl) e.refs.swirl.rotation.y += dt * 1.6; break;
      case 'pz_conveyor': { const ch = e.refs.chev; if (ch) { e.cT = Math.max(0, (e.cT || 0) - dt); ch.position.z = ((1 - e.cT / 0.3) % 1) * 0.5 * (e.cT > 0 ? 1 : 0); } break; }
      case 'pz_turntable': { const d = e.refs.disc; if (d && e.spinT > 0) { e.spinT -= dt; d.rotation.y += dt * 5 * (R.cells[e.cell].tile?.cw === false ? 1 : -1); } break; }
      case 'pz_mirror': if (e.refs.pane && e.paneT < 1) { e.paneT = Math.min(1, e.paneT + dt / 0.3); e.refs.pane.rotation.y = e.paneFrom + (e.paneTo - e.paneFrom) * ease(e.paneT); } break;
      case 'pz_receiver': { const lit = !!D?.lit?.has(e.cell); const orb = e.refs.orb; if (orb) { if (!orb.userData.own) { orb.material = orb.material.clone(); orb.userData.own = true; } const want = lit ? 2.2 : 0.12; orb.material.emissiveIntensity += (want - orb.material.emissiveIntensity) * Math.min(1, dt * 8); orb.scale.setScalar(lit ? 1 + Math.sin(e.t * 6) * 0.05 : 1); } if (lit !== e.vis.lit) { if (lit && e.vis.lit !== undefined) { sfx('chime', e.pos.clone()); burst('sparkle', e.pos.clone().add(_v.set(0, 1, 0)), { count: 16, color: 0xfff6d8 }); } e.vis.lit = lit; } break; }
      case 'pz_crank': if (e.refs.wheel && e.spinT > 0) { e.spinT -= dt; e.refs.wheel.rotation.z += dt * 9; } break;
      case 'pz_reset_button': { const b = e.refs.btn; if (b) { const want = e.pressT > 0 ? -0.12 : 0; if (e.pressT > 0) e.pressT -= dt; b.position.y += (want - b.position.y) * Math.min(1, dt * 14); } break; }
      default: break;
    }
  }
  function setCols(e, on) { for (const c of e.colliders || []) c.enabled = on; }
  // block animation along queued waypoints (world positions)
  function blockAnim(rr, e, dt) {
    const a = e.anim; if (!a) return;
    a.t += dt; const seg = a.segs[a.k];
    if (!seg) { e.anim = null; rr.anims.delete(e.pid); return; }
    const f = clamp(a.t / seg.dur, 0, 1);
    if (seg.k === 'tele') { const s = f < 0.5 ? 1 - f * 2 : (f - 0.5) * 2; e.visScale.set(Math.max(0.05, s), Math.max(0.05, s), Math.max(0.05, s)); e.setPose(f < 0.5 ? seg.from : seg.to); }
    else if (seg.k === 'fall') { const hz = ease(Math.min(1, f * 1.6)), vy = f * f; _v.set(seg.from.x + (seg.to.x - seg.from.x) * hz, seg.from.y + (seg.to.y - seg.from.y) * vy, seg.from.z + (seg.to.z - seg.from.z) * hz); e.setPose(_v); }
    else { const g = seg.lin ? f : ease(f); _v.copy(seg.from).lerp(seg.to, g); e.setPose(_v); }
    if (f >= 1) {
      e.visScale.set(1, 1, 1); a.k++; a.t = 0;
      if (seg.land) { sfx(seg.k === 'fall' ? 'thud' : 'stomp', seg.to.clone(), { pitch: seg.heavy ? 0.6 : 1, volume: 0.5 }); burst('dust', seg.to.clone(), { count: seg.k === 'fall' ? 10 : 5, speed: 2 }); if (seg.k === 'fall') { try { ctx.camera?.shake?.(0.08, 140); } catch (er) {} } }
      if (seg.k === 'tele') { sfx('warp', seg.to.clone()); burst('sparkle', seg.to.clone().add(_v.set(0, 0.8, 0)), { count: 16, color: 0xb06bff }); }
      if (!a.segs[a.k]) { e.anim = null; rr.anims.delete(e.pid); e.setPose(seg.to); }
    }
  }
  function queueAnim(rr, records) {
    const R = rr.R; const byPid = new Map(rr.S.blocks.map((b) => [b.pid, b]));
    for (const r of records) {
      const last = r.path[r.path.length - 1];
      for (const pid of r.pids) {
        const e = rr.ents.get(pid); const b = byPid.get(pid); if (!e || !b) continue;
        const off = b.z - last.z; const a = e.anim || (e.anim = { segs: [], k: 0, t: 0 }); rr.anims.set(pid, e);
        let from = a.segs.length ? a.segs[a.segs.length - 1].to.clone() : e.pos.clone();
        r.path.forEach((p, n) => {
          const to = worldOf(rr, p.i, p.j, p.z + off).clone(); const ice = b.kind === 'ice' || R.cells[p.j * R.cols + p.i].tile?.kind === 'ice';
          const dur = p.k === 'tele' ? TELE_T : p.k === 'fall' ? FALL_T : (ice || r.conveyor ? ICE_T * 1.6 : SLIDE_T) * (b.kind === 'heavy' ? 1.35 : 1);
          a.segs.push({ from, to, k: p.k, dur, lin: ice && n > 0, land: n === r.path.length - 1 || p.k === 'fall', heavy: b.kind === 'heavy' }); from = to;
        });
      }
      if (r.conveyor) { const e0 = rr.ents.get(r.pids[0]); for (const pe of rr.ents.values()) if (pe.role === 'pz_conveyor') pe.cT = 0.3; void e0; }
      for (const p of r.path) if (p.k === 'turn') { for (const pe of rr.ents.values()) if (pe.role === 'pz_turntable' && pe.cell === p.j * R.cols + p.i) pe.spinT = 0.35; }
    }
  }
  function snapBlocks(rr) {
    for (const b of rr.S.blocks) { const e = rr.ents.get(b.pid); if (!e) continue; e.anim = null; e.visScale.set(1, 1, 1); e.setPose(worldOf(rr, b.i, b.j, b.z).clone()); if (b.kind === 'mirror') setPane(e, b.ang, 0); }
    rr.anims.clear();
    for (const e of rr.ents.values()) if (e.role === 'pz_mirror') setPane(e, rr.S.mirrors[e.cell] ?? 0, 0);
  }
  // beams: thin glowing cylinders per segment (rebuilt when the beam set changes)
  const BEAM_GEO = new THREE.CylinderGeometry(1, 1, 1, 8, 1, true); BEAM_GEO.rotateX(Math.PI / 2); BEAM_GEO.userData.shared = true;
  const beamMats = new Map(); const beamMat = (c, a) => { const k = c + '|' + a; let m = beamMats.get(k); if (!m) { m = new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: a, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending }); beamMats.set(k, m); } return m; };
  function drawBeams(rr) {
    const g = rr.beamG; if (!g) return; // Every move, reset or undo replaces the derived state.
    if (rr.beamState === rr.D) return;
    rr.beamState = rr.D;
    const key = JSON.stringify(rr.D?.beams || []); if (key === rr.beamKey) return; rr.beamKey = key;
    g.clear(); const R = rr.R; const y = R.H * 0.5 + 0.05;
    for (const b of rr.D?.beams || []) {
      const ax = (b.a[0] - (R.cols - 1) / 2) * R.cell, az = (b.a[1] - (R.rows - 1) / 2) * R.cell, bx = (b.b[0] - (R.cols - 1) / 2) * R.cell, bz = (b.b[1] - (R.rows - 1) / 2) * R.cell;
      const len = Math.hypot(bx - ax, bz - az); if (len < 0.01) continue; const lvl = (b.level || 0) * R.H; const col = beamCol(b.color);
      for (const [r, a] of [[0.06, 0.95], [0.17, 0.35]]) { const m = new THREE.Mesh(BEAM_GEO, beamMat(col, a)); m.scale.set(r, r, len); m.position.set((ax + bx) / 2, y + lvl, (az + bz) / 2); m.lookAt(m.position.x + (bx - ax), m.position.y, m.position.z + (bz - az)); m.castShadow = false; m.renderOrder = 3; m.userData.noBatch = true; g.add(m); }
    }
  }

  // ------------------------------------------------------------------------------------------------ moves, undo, reset
  function heroCell(rr, p) {
    const R = rr.R; const [i, j, lx, lz] = cellOf(R, p.pos.x, p.pos.z); if (!inGrid(R, i, j)) return null;
    const level = Math.round((p.pos.y - R.y) / R.H); return { idx: j * R.cols + i, level, i, j, lx, lz };
  }
  function snap(rr) { const p = K.player; return { S: cloneState(rr.S), moves: rr.moves, hero: p ? { pos: p.pos.clone(), yaw: p.yaw } : null }; }
  function remember(rr) {
    if (rr.undo.length >= 600) rr.undo.shift();
    rr.undo.push(snap(rr));
    if (rr === K.room) clearHint();
  }
  function commit(rr, mv, o = {}) {
    remember(rr);
    const p = K.player; const h = p ? heroCell(rr, p) : null;
    const res = applyMove(rr.R, mv, h ? { idx: mv.heroTo ?? h.idx, level: h.level } : null, rr.D);
    rr.S = res.S; rr.D = res.D; rr.moves++; K.version++;
    queueAnim(rr, res.anim);
    if (mv.kind === 'rotate' || mv.kind === 'crank') for (const e of rr.ents.values()) { if (e.role === 'pz_mirror') setPane(e, rr.S.mirrors[e.cell] ?? 0, 1); if (e.role === 'block' && e.kind === 'mirror') { const b = rr.S.blocks.find((x) => x.pid === e.pid); if (b) setPane(e, b.ang, 1); } if (e.role === 'pz_crank' && e.cell === mv.cell) e.spinT = 0.5; }
    if (mv.toggled?.length || res.anim.some((a) => a.toggled?.length)) sfx('switch', p?.pos?.clone(), { pitch: 1.2 });
    if (mv.kind === 'push' || mv.kind === 'pull') sfx('stomp', p?.pos?.clone(), { pitch: mv.heavy ? 0.55 : 0.9, volume: 0.45 });
    if (mv.kind === 'rotate' || mv.kind === 'crank') sfx('click', p?.pos?.clone(), { pitch: 1.1 });
    fire('puzzleMove', { group: rr.R.name }); emit('move', { room: rr.R.id, kind: mv.kind, moves: rr.moves });
    rr.hintPid = null;
    if (rr.D.solved && !rr.solved) solved(rr, false);
    return true;
  }
  function undo(rr) {
    const s = rr.undo.pop(); if (!s) { K.hud?.flash('Nothing to undo'); return false; }
    if (K.room === rr) clearHint();
    restoreSnap(rr, s, K.room === rr); rr.moves = s.moves; sfx('click', K.player?.pos?.clone(), { pitch: 0.7 }); emit('undo', { room: rr.R.id, moves: rr.moves }); return true;
  }
  function restoreSnap(rr, s, hero) {
    rr.S = cloneState(s.S); rr.moves = s.moves ?? rr.moves; const p = K.player; const h = p ? heroCell(rr, p) : null;
    rr.D = evaluate(rr.R, rr.S, null); K.version++; snapBlocks(rr); endGrab();
    if (hero && s.hero && p) { try { p.teleport(s.hero.pos.clone(), s.hero.yaw); } catch (e) {} K.lastCell = null; }
    void h;
  }
  function reset(rr, quiet = false) {
    remember(rr); const p = K.player;
    rr.S = cloneState(rr.R.init); rr.D = evaluate(rr.R, rr.S); rr.moves = 0; K.version++; snapBlocks(rr); endGrab();
    const ent = doorCell(rr.R, rr.R.entrance, rr.R.entranceAt) || { i: (rr.R.cols / 2) | 0, j: rr.R.rows - 1, d: 1 };
    if (p && rr === K.room) { const [x, z] = cellWorld(rr.R, ent.i, ent.j); const [fx, fz] = rotY(-DX[ent.d], -DZ[ent.d], rr.R.yaw); try { p.teleport(new THREE.Vector3(x, rr.R.y + Math.max(0, rr.R.cells[ent.j * rr.R.cols + ent.i].floor) * rr.R.H + 0.05, z), Math.atan2(fx, fz)); } catch (e) {} K.lastCell = null; }
    if (!quiet) { K.hud?.flash('Room reset'); sfx('warp', p?.pos?.clone(), { pitch: 0.8 }); burst('poof', p?.pos?.clone() || new THREE.Vector3(rr.R.x, rr.R.y, rr.R.z), { count: 18 }); }
    fire('puzzleReset', { group: rr.R.name }); emit('reset', { room: rr.R.id });
    return true;
  }
  function solved(rr, forced) {
    rr.solved = true; rr.solvedMoves = rr.moves; const R = rr.R; const under = R.par > 0 && rr.moves <= R.par;
    const key = levelKey + ':' + R.id; if (!forced && (!SAVE.best[key] || rr.moves < SAVE.best[key])) { SAVE.best[key] = rr.moves; rr.best = rr.moves; if (inGame) { try { ctx.save.commit?.(); } catch (e) {} } }
    const stars = forced ? 0 : starsFor(rr.moves, R.par) || 1;
    K.hud?.banner(under ? 'Solved within par!' : 'Solved!', forced ? R.name : `${R.name}: ${rr.moves} move${rr.moves === 1 ? '' : 's'}${R.par ? ' (par ' + R.par + ')' : ''} ${'★'.repeat(stars)}`);
    sfx('fanfare', K.player?.pos?.clone()); if (rr.roomEnt) burst('sparkle', rr.roomEnt.pos.clone().add(_v.set(0, 2, 0)), { count: 40, color: 0xffd23f });
    if (rr.roomEnt?.exitCol >= 0) rr.roomEnt.setColEnabled(rr.roomEnt.exitCol, false);
    fire('puzzleSolved', { group: R.name }); if (under) fire('puzzleUnderPar', { group: R.name });
    const sig = String(R.part.props?.signal || R.part.props?.solveChannel || '').trim(); if (sig) { try { ctx.signals?.set?.(sig, true); } catch (e) {} }
    emit('solved', { room: R.id, name: R.name, moves: rr.moves, par: R.par, under });
  }
  function hintFor(rr) {
    const p = K.player; const h = p ? heroCell(rr, p) : null; if (!h) return null;
    const request = rr.D;
    if (rr.hintCache?.state === request && rr.hintCache.cell === h.idx) return rr.hintCache.answer;
    const res = solveRoom(rr.R, { from: { S: rr.S, heroIdx: h.idx }, maxStates: 40000, maxMs: 1500 }); // a one-off pause when the stone is asked; sample rooms finish well inside it
    if (!res.ok) return { text: res.capped ? 'Too many possibilities from here: try undoing a few moves' : 'No way to solve it from here: undo or reset', ok: false };
    if (!res.path.length) return { text: 'Already solved!', ok: true };
    const s = res.path[0]; rr.hintPid = s.block || null; rr.hintT = 5;
    const answer = { text: `${s.text} (${res.moves} move${res.moves === 1 ? '' : 's'} to go)`, ok: true, step: s, moves: res.moves };
    rr.hintCache = {state: request, cell: h.idx, answer}; return answer;
  }

  // ------------------------------------------------------------------------------------------------ hero layer (system, phase 'pre')
  let grab = null, hintArrow = null; const H = { pushT: 0, pushD: -1, swapT: 0, swapHeld: false, safe: null, lastIdx: -1, padLock: -1, stance: false, lean: 0 };
  function endGrab() { if (grab) { try { K.player?.release?.('puzzle'); } catch (e) {} grab = null; } }
  function roomAt(p) { let best = null, bv = Infinity; for (const rr of rooms) { const R = rr.R; const [lx, lz] = rotY(p.pos.x - R.x, p.pos.z - R.z, -R.yaw); if (Math.abs(lx) <= (R.cols * R.cell) / 2 + 0.2 && Math.abs(lz) <= (R.rows * R.cell) / 2 + 0.2 && p.pos.y > R.y - 4 * R.H - 1 && p.pos.y < R.y + 5 * R.H) { const v = R.cols * R.rows; if (v < bv) { bv = v; best = rr; } } } return best; }
  const localDir = (rr, wx, wz) => { const [lx, lz] = rotY(wx, wz, -rr.R.yaw); const ax = Math.abs(lx), az = Math.abs(lz); if (Math.max(ax, az) < 1e-4) return { d: -1, k: 0 }; if (ax >= az) return { d: lx > 0 ? 0 : 2, k: ax / Math.hypot(lx, lz) }; return { d: lz > 0 ? 1 : 3, k: az / Math.hypot(lx, lz) }; };
  const worldYawOf = (rr, d) => { const [x, z] = rotY(DX[d], DZ[d], rr.R.yaw); return Math.atan2(x, z); };
  function enterRoom(rr) {
    if (K.room === rr) return; leaveRoom(); K.room = rr; H.lastIdx = -1; H.padLock = -1;
    K.hud?.show(showHud); camHint(rr, true); emit('enter', { room: rr.R.id });
  }
  function clearHint() {
    if (!hintArrow) return;
    hintArrow.obj.removeFromParent();
    hintArrow.obj.traverse(o => { if (o.geometry && !o.geometry.userData.shared) o.geometry.dispose(); });
    hintArrow = null;
  }
  function leaveRoom() { if (!K.room) return;
    clearHint(); H.swapHeld = false; H.swapT = 0; H.pushT = 0; H.pushD = -1; H.safe = null;
     camHint(K.room, false); endGrab(); K.room = null; K.hud?.show(false); K.hud?.hint(''); stance(false); }
  function camHint(rr, on) {
    const cam = ctx.camera; if (!cam?.hint) return;
    if (!on) { if (rr.hintId != null) { try { cam.clearHint(rr.hintId); } catch (e) {} rr.hintId = null; } return; }
    const R = rr.R; let mode = String(R.part.props?.camera || 'auto'); const preset = ctx.kits?.view?.preset?.();
    if (mode === 'auto') mode = preset && preset !== 'free' ? 'free' : 'overview';
    if (mode === 'free') return;
    const size = Math.max(R.cols, R.rows) * R.cell;
    let spec;
    // look in from the entrance side (S entrance: the camera faces north), so the stick / keys line up with the grid
    const side = { N: [0, -1], E: [1, 0], W: [-1, 0] }[R.entrance] || [0, 1]; const [nx, nz] = rotY(side[0], side[1], R.yaw);
    const inYaw = (Math.atan2(-nx, -nz) * 180) / Math.PI;
    if (mode === 'top') spec = { mode: 'topdown', yaw: inYaw, pitch: 66, dist: clamp(size * 1.05, 12, 34), priority: 3, blend: 0.8, source: 'pz' };
    else if (mode === 'side') { const [ex, ez] = rotY(1, 0, R.yaw); spec = { mode: 'side2d', yaw: (Math.atan2(ex, ez) * 180) / Math.PI, dist: clamp(R.cols * R.cell * 0.62, 10, 26), pitch: 8, priority: 3, blend: 0.8, source: { pos: new THREE.Vector3(R.x, R.y, R.z) } }; }
    else spec = { mode: 'topdown', yaw: inYaw, pitch: 56, dist: clamp(size * 1.15, 12, 30), priority: 2, blend: 0.9, allowManual: 'limited', source: 'pz' }; // overview
    try { rr.hintId = cam.hint(spec); } catch (e) { rr.hintId = null; }
  }
  function stance(on, lean = 0.32) { const p = K.player; H.stance = on; H.lean = on ? lean : 0; try { p?.model?.setCarry?.(on ? 'hand' : null); } catch (e) {} }
  const btn = (inp, k) => inp?.[k] || null;
  function update(dt) {
    const p = K.player; const inp = ctx.input;
    if (!p) { if (K.room) leaveRoom(); return; }
    const rr = roomAt(p); if (rr !== K.room) { if (rr) enterRoom(rr); else leaveRoom(); }
    if (hintArrow) { hintArrow.t -= dt; if (hintArrow.t <= 0) clearHint(); }
    if (!rr) return;
    const R = rr.R; const h = heroCell(rr, p); const grounded = !!p.grounded;
    // no jumping in classic rooms (on the grid)
    if (!R.jump && h) { const j = btn(inp, 'jump'); if (j) { j.pressed = false; j.held = false; } }
    // undo / reset on the swap key: tap = undo, hold = reset
    if (rr.undoKeys) {
      const s = btn(inp, 'swap');
      if (s?.pressed) { H.swapHeld = true; H.swapT = 0; s.pressed = false; }
      if (H.swapHeld) {
        if (s?.held) {
          H.swapT += dt;
          if (H.swapT >= .75) {
            H.swapHeld = false; reset(rr); K.hud?.hint(''); return;
          }
        } else {
          H.swapHeld = false;
          if (rr.anims.size) finishAnims(rr);
          undo(rr); K.hud?.hint(''); return;
        }
        if (H.swapT > .12) {
          K.hud?.hint('Hold to reset ' + Math.floor(H.swapT/.75*10)*10 + '% · Release to undo');
          return;
        }
      }
    }
    if (!h) { stance(false); return; }
    const cell = R.cells[h.idx]; const col = columns(R, rr.S); const top = topOf(R, col, h.idx);
    // pits: the hero who drops into a hole is set back on the last safe ground
    if (grounded && top >= 0 && Math.abs(p.pos.y - (R.y + top * R.H)) < 0.4) H.safe = { pos: p.pos.clone(), yaw: p.yaw, room: rr };
    if (top < 0 && p.pos.y < R.y - 0.5 && H.safe?.room === rr) { try { p.teleport(H.safe.pos.clone(), H.safe.yaw); } catch (e) {} burst('poof', H.safe.pos.clone(), { count: 12 }); sfx('buzz', H.safe.pos.clone(), { volume: 0.4 }); K.hud?.flash('Fill the pit with a block first'); return; }
    // one-way tiles: the hero crosses them only along the arrow
    onewayClamp(rr, p, h);
    // stepping on things (cell transitions at floor level)
    if (h.idx !== H.lastIdx) {
      const prev = H.lastIdx; H.lastIdx = h.idx;
      if (H.padLock >= 0 && h.idx !== H.padLock) H.padLock = -1;
      if (prev >= 0 && grounded !== false && h.level === cell.floor && (col[h.idx]?.length || 0) === 0) {
        if (cell.tile?.kind === 'switch' && rr.anims.size === 0) { const mv = stepSwitch(R, rr.S, h.idx); if (mv) commit(rr, mv); }
        if (cell.tile?.kind === 'reset') { for (const e of rr.ents.values()) if (e.role === 'pz_reset_button' && e.cell === h.idx) e.pressT = 0.4; reset(rr); return; }
        if (cell.tile?.kind === 'teleport' && H.padLock !== h.idx) {
          const list = R.pads[cell.tile.pair] || []; const pt = list.length > 1 ? list[(list.indexOf(h.idx) + 1) % list.length] : -1;
          if (pt >= 0 && topOf(R, col, pt) === R.cells[pt].floor) { const [x, z] = cellWorld(R, pt % R.cols, (pt / R.cols) | 0); try { p.teleport(new THREE.Vector3(x, R.y + R.cells[pt].floor * R.H + 0.1, z), p.yaw); } catch (e) {} H.padLock = pt; H.lastIdx = pt; sfx('warp', p.pos.clone()); burst('sparkle', p.pos.clone().add(_v.set(0, 1, 0)), { count: 16, color: 0xb06bff }); return; }
        }
      }
    }
    if (grab) { grabStep(rr, p, inp, dt); return; }
    // context: facing piece
    const face = localDir(rr, Math.sin(p.yaw), Math.cos(p.yaw)); const fd = face.d; let ctxHint = '';
    const ni = h.i + DX[fd], nj = h.j + DZ[fd]; const nIdx = inGrid(R, ni, nj) ? nj * R.cols + ni : -1;
    const near = nIdx >= 0 && nearFace(rr, h, fd, p, R.cell / 2 - 0.15); // anywhere in the front half of the cell
    let target = null;
    if (near) {
      const fx = R.cells[nIdx].fixed; const b = blockAt(col, nIdx, h.level);
      if (fx?.kind === 'mirror' || fx?.kind === 'crank') target = { kind: 'rotate', label: fx.kind === 'crank' ? 'Turn the crank' : 'Turn the mirror' };
      else if (fx?.kind === 'hint' && allowHints) target = { kind: 'hint', label: 'Ask the hint stone' };
      else if (b?.kind === 'mirror') target = { kind: 'rotate', label: 'Turn the mirror' };
      else if (b && PULLABLE[b.kind]) target = { kind: 'grab', label: 'Grab (then back away to pull)' };
    }
    if (target) ctxHint = `{action} ${target.label}`;
    const act = btn(inp, 'action');
    if (target && act?.pressed && grounded && rr.anims.size === 0) {
      act.pressed = false;
      if (target.kind === 'rotate') { const mv = tryRotate(R, rr.S, rr.D, h, fd); if (mv) commit(rr, mv); }
      else if (target.kind === 'hint') { const r = hintFor(rr); K.hud?.flash(r?.text || 'The stone is silent'); if (r?.step?.block) showArrow(rr, r.step); }
      else if (target.kind === 'grab') { grab = { d: fd, t: 0, pullT: 0, tween: null }; try { p.hold('puzzle', { hide: false }); } catch (e) {} p.yaw = worldYawOf(rr, fd); stance(true, -0.22); sfx('click', p.pos.clone(), { pitch: 0.7 }); }
    }
    // pushing: walk into a block at your level, squarely
    const w = p._w || { x: 0, z: 0, mag: 0 }; let pushing = false;
    if (grounded && w.mag > 0.35 && rr.anims.size === 0) {
      const ld = localDir(rr, w.x, w.z);
      if (ld.k > 0.8) {
        const d = ld.d, mi = h.i + DX[d], mj = h.j + DZ[d];
        if (inGrid(R, mi, mj)) {
          const m = mj * R.cols + mi; const b = blockAt(col, m, h.level);
          if (b && nearFace(rr, h, d, p)) {
            pushing = true; if (H.pushD !== d) { H.pushD = d; H.pushT = 0; }
            H.pushT += dt; p.yaw = angApproach(p.yaw, worldYawOf(rr, d), dt * 12);
            const heavy = (col[m] || []).some((x) => x.z >= h.level && x.kind === 'heavy');
            if (heavy && H.pushT > 0.08 && (H.pushT * 10 | 0) % 3 === 0) { const e = rr.ents.get(b.pid); if (e) e.visScale.set(1.01, 0.99, 1.01); }
            if (H.pushT >= (heavy ? HEAVY_DELAY : PUSH_DELAY)) {
              const mv = tryPush(R, rr.S, rr.D, h, d);
              if (mv) commit(rr, mv); else { H.pushT = -0.35; const e = rr.ents.get(b.pid); if (e && !e.anim) { sfx('bump', e.pos.clone(), { volume: 0.35 }); } K.hud?.flash(blockedWhy(rr, h, d)); }
            }
          }
        }
      }
    }
    if (!pushing) { H.lostT = (H.lostT || 0) + dt; if (H.pushT < 0) H.pushT = Math.min(0, H.pushT + dt); else if (H.lostT > 0.12) { H.pushT = 0; H.pushD = -1; } } // a frame or two off the face keeps the count
    else H.lostT = 0;
    stance(pushing && H.pushT > 0.04, 0.34);
    K.hud?.hint(pushing ? (H.pushT < 0 ? '' : 'Pushing...') : ctxHint);
    if (K.hud && ((K.uT = (K.uT || 0) - dt) <= 0)) { K.uT = 0.1; K.hud.update({ name: R.name, moves: rr.moves, par: R.par, solved: rr.solved, best: rr.best, bestNow: rr.solvedMoves, undo: rr.undoKeys }); }
  }
  function blockedWhy(rr, h, d) {
    const R = rr.R; const i = h.i + 2 * DX[d], j = h.j + 2 * DZ[d]; if (!inGrid(R, i, j)) return 'It is against the wall';
    const k = j * R.cols + i, c = R.cells[k]; if (c.wall || c.fixed) return 'Something solid is in the way'; if (rr.D.open[k] === false) return 'A closed gate is in the way';
    if (c.tile?.kind === 'oneway') return 'The arrow tile only lets things across one way'; return 'It will not budge that way';
  }
  function finishAnims(rr) { for (const e of rr.anims.values()) { const a = e.anim; if (a) { const last = a.segs[a.segs.length - 1]; e.setPose(last.to); e.visScale.set(1, 1, 1); e.anim = null; } } rr.anims.clear(); }
  const angApproach = (a, b, k) => { let d = Math.atan2(Math.sin(b - a), Math.cos(b - a)); return a + d * Math.min(1, k); };
  // the hero is close to the face of cell h+d, roughly centred on it
  function nearFace(rr, h, d, p, reach = 0.45) {
    const R = rr.R; const [cx, cz] = [(h.i - (R.cols - 1) / 2) * R.cell, (h.j - (R.rows - 1) / 2) * R.cell];
    const along = (h.lx - cx) * DX[d] + (h.lz - cz) * DZ[d], lat = Math.abs((h.lx - cx) * DZ[d] - (h.lz - cz) * DX[d]);
    const r = (p.radius ?? 0.4) * (p.scale || 1);
    return along > R.cell / 2 - r - reach && lat < R.cell * 0.34;
  }
  function grabStep(rr, p, inp, dt) {
    const R = rr.R; const g = grab; const h = heroCell(rr, p);
    const act = btn(inp, 'action'); if (act?.pressed) { act.pressed = false; endGrab(); stance(false); return; }
    if (!h) { endGrab(); stance(false); return; }
    if (g.tween) { g.tween.t += dt; const f = ease(g.tween.t / g.tween.dur); p.pos.copy(g.tween.from).lerp(g.tween.to, f); if (g.tween.t >= g.tween.dur) { p.pos.copy(g.tween.to); g.tween = null; } return; }
    if (rr.anims.size) return;
    const col = columns(R, rr.S); const ni = h.i + DX[g.d], nj = h.j + DZ[g.d]; const b = inGrid(R, ni, nj) ? blockAt(col, nj * R.cols + ni, h.level) : null;
    if (!b || !PULLABLE[b.kind]) { endGrab(); stance(false); return; }
    K.hud?.hint('Back away to pull · push to shove · {action} let go');
    const w = p._w || { x: 0, z: 0, mag: 0 }; const m = inp?.move; let wx = w.x, wz = w.z, mag = w.mag;
    if (!(mag > 0) && m && Math.hypot(m.x || 0, m.z || 0) > 0.3) { const cam = ctx.camera; const cy = (Number.isFinite(cam?.inputYaw) ? cam.inputYaw : cam?.yaw) ?? p.yaw; const fx = Math.sin(cy), fz = Math.cos(cy); wx = -fz * m.x + fx * m.z; wz = fx * m.x + fz * m.z; mag = Math.hypot(wx, wz); }
    if (mag < 0.35) { g.pullT = 0; return; }
    const ld = localDir(rr, wx, wz); if (ld.k < 0.75) return;
    if (ld.d === (g.d + 2) % 4 || ld.d === g.d) {
      g.pullT += dt; if (g.pullT < PULL_DELAY) return; g.pullT = 0;
      const pull = ld.d !== g.d; const mv = pull ? tryPull(R, rr.S, rr.D, h, g.d) : tryPush(R, rr.S, rr.D, h, g.d);
      if (!mv) { K.hud?.flash(pull ? 'No room to back away' : blockedWhy(rr, h, g.d)); g.pullT = -0.4; return; }
      commit(rr, mv);
      const [x, z] = cellWorld(R, mv.heroTo % R.cols, (mv.heroTo / R.cols) | 0);
      if (pull) { const to = new THREE.Vector3(x, p.pos.y, z); g.tween = { from: p.pos.clone(), to, t: 0, dur: SLIDE_T }; }
      else { endGrab(); stance(false); }
    } else { endGrab(); stance(false); }
  }
  function onewayClamp(rr, p, h) {
    const R = rr.R; const r = (p.radius ?? 0.4) * 0.9; const c = R.cell; const [cx, cz] = [(h.i - (R.cols - 1) / 2) * c, (h.j - (R.rows - 1) / 2) * c];
    let lx = h.lx, lz = h.lz, changed = false;
    const me = R.cells[h.idx].tile;
    if (me?.kind === 'oneway') { // inside: may leave only through the front edge
      const d = me.dir; const ax = DX[d], az = DZ[d];
      const along = (lx - cx) * ax + (lz - cz) * az; const lat = (lx - cx) * az - (lz - cz) * ax; const lim = c / 2 - r;
      let A = along, L = lat; if (A < -c / 2 + 0.02) A = -c / 2 + 0.02; if (L > lim) L = lim; if (L < -lim) L = -lim;
      if (A !== along || L !== lat) { lx = cx + A * ax + L * az; lz = cz + A * az - L * ax; changed = true; }
    } else for (let d = 0; d < 4; d++) { // next to one: may enter only along its arrow
      const ni = h.i + DX[d], nj = h.j + DZ[d]; if (!inGrid(R, ni, nj)) continue; const t = R.cells[nj * R.cols + ni].tile; if (t?.kind !== 'oneway' || t.dir === d) continue;
      const along = (lx - cx) * DX[d] + (lz - cz) * DZ[d]; const lim = c / 2 - 0.02;
      if (along > lim) { lx -= (along - lim) * DX[d]; lz -= (along - lim) * DZ[d]; changed = true; }
    }
    if (changed) { const [wx, wz] = rotY(lx, lz, R.yaw); p.pos.x = R.x + wx; p.pos.z = R.z + wz; }
  }
  function showArrow(rr, step) {
    const e = rr.ents.get(step.block); if (!e) return;
    clearHint();
    const g = new THREE.Group(); const m = ctx.kit.mesh(new THREE.ConeGeometry(0.35, 0.7, 12), 0x7fe3ff, { emissive: 0x7fe3ff, emissiveIntensity: 1 }); m.rotation.x = Math.PI; g.add(m);
    const d = step.kind === 'pull' ? (step.d + 2) % 4 : step.d; const [x, z] = rotY(DX[d], DZ[d], rr.R.yaw);
    const ar = ctx.kit.mesh(new THREE.ConeGeometry(0.3, 0.6, 10), 0xffd23f, { emissive: 0xffd23f, emissiveIntensity: 0.8 }); ar.rotation.x = Math.PI / 2; const holder = new THREE.Group(); holder.add(ar); holder.rotation.y = Math.atan2(x, z); holder.position.set(x * 0.9, -0.6, z * 0.9); g.add(holder);
    g.position.copy(e.pos).add(_v.set(0, rr.R.H + 1, 0)); (ctx.scene || world?.root)?.add?.(g); hintArrow = { obj: g, y:g.position.y, t: 5 };
  }
  const sys = {
    update(dt) { if (K.disposed) return; try { update(dt); for (const rr of rooms) drawBeams(rr); } catch (e) { if (!K._err) { K._err = true; console.error('[puzzle]', e); } } },
    frameUpdate(dt) {
      if (K.disposed) return; try { K.hud?.frame(dt); } catch (e) {}
      if (H.stance && H.lean) { const m = K.player?.model; if (m?.leanG) m.leanG.rotation.x += H.lean; }
      if (hintArrow) hintArrow.obj.position.y = hintArrow.y + Math.sin((ctx.time || 0) * 5) * 0.09;
    },
    dispose() { K.dispose(); },
  };
  K.dispose = () => { if (K.disposed) return; K.disposed = true; endGrab(); try { K.hud?.dispose(); } catch (e) {} clearHint(); for (const rr of rooms) camHint(rr, false); BEAM_GEO.dispose(); for (const m of beamMats.values()) m.dispose(); };
  try { ctx.registerSystem?.(sys, { phase: 'pre', name: 'puzzle', pausable: true, builtin: true }); } catch (e) { console.error('[puzzle] registerSystem', e); }
  try { if (typeof document !== 'undefined' && document.body && !document.__qaStub && showHud) K.hud = createPuzzleHud(ctx); } catch (e) { console.error('[puzzle hud]', e); }
  K._commit = (rr, mv) => commit(rr, mv);
  ctx.rewind?.add({ name: 'puzzle', roots: [rooms, H], get: () => [grab], set: (v) => { [grab] = v; } }); // checkpoint rewind (play/rewind.js)
  return K;
}
