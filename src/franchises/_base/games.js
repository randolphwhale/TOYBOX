// W3-games stream: Grand Circuit (W3-11) + Match Day (W3-12) parts. Shown under franchise 'meadow'.
//  Racing: circuit_start_gate (race controller: laps, 3-2-1 lights, lap line), circuit_finish (lap counter finish arch),
//          circuit_rival (AI racer: vehicle, skill), circuit_boost_pad, circuit_item_box (random gear/spell for 10 s)
//  Match:  match_controller (sport, team size, time), match_player (team, role, sport), match_referee, match_field,
//          match_goal_red / match_goal_blue (box goals), match_hoop_red / match_hoop_blue (ring goals)
//  Showcases: export raceShowcase (kart circuit on curves + banked turns) and matchShowcase (3v3 soccer).
import { fillFit } from '../../gfx/signText.js';
import * as THREE from 'three';
import { Entity } from '../../play/Entity.js';
import { box } from '../../collision/shapes.js';
import { makeGoalPart, TEAM_COLORS } from '../../systems/sports.js';
import { RaceState, RivalRacer, rivalMesh, grantRandomItem, boostPlayer, VEHICLES, ordinal } from '../../systems/racing.js';
import { MatchState, TeamPlayer, Referee, teamPlayerMesh, refereeMesh, SPORTS, SPORT_LABEL } from '../../systems/match.js';
import { RaceHud } from '../../ui/hud/race2.js';
import { MatchHud } from '../../ui/hud/match.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const _a = new THREE.Vector3();
const sound = (ctx, n, o) => { try { ctx?.audio?.play?.(n, o || {}); } catch (e) {} };
const burst = (ctx, k, p, o) => { try { ctx?.particles?.burst?.(k, p, o || {}); } catch (e) {} };
const num = (part, k, d) => { const v = +part?.props?.[k]; return Number.isFinite(v) ? v : d; };
const str = (part, k, d = '') => { const v = part?.props?.[k]; return typeof v === 'string' ? v : d; };
const G = {};
const sharedGeo = (k, mk) => { let g = G[k]; if (!g) { g = mk(); g.userData.shared = true; G[k] = g; } return g; };

// small canvas board (<= 256 px) for live text; null in headless runs
function makeBoard(w = 256, h = 128) {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas'); c.width = w; c.height = h; const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false });
  return { c, g: c.getContext('2d'), tex, mat, sig: '' };
}
function checker(kit, w, d, n, y = 0.02, h = 0.03) {
  const g = kit.group(); const cw = w / n, rows = 2;
  for (let r = 0; r < rows; r++) for (let i = 0; i < n; i++) { const b = kit.box(cw, h, d / rows, (i + r) % 2 ? 0x1f2438 : 0xffffff); b.position.set(-w / 2 + cw * (i + 0.5), y, -d / 2 + (d / rows) * (r + 0.5)); g.add(b); }
  return kit.shadowless(g);
}

// ================================================================== RACING
class StartGate extends Entity {
  constructor(part, ctx) {
    super(part, ctx); this.alwaysActive = true; this.noSlow = true; this.t = 0;
    this.autoStart = part.props?.autoStart !== false; this.channel = str(part, 'channel', ''); this.winChannel = str(part, 'winChannel', '');
    this.lamps = [0, 1, 2].map((i) => this.object3D.getObjectByName('lamp' + i)).filter(Boolean);
    const kit = ctx.kit; this.mats = { off: kit.mat(0x30343c), red: kit.mat(0xff3b3b, { emissive: 0xff2020, emissiveIntensity: 1 }), green: kit.mat(0x4dff7a, { emissive: 0x20ff50, emissiveIntensity: 1 }) };
    this.race = new RaceState(this, ctx); this.hud = null; this._lampSig = '';
  }
  update(dt, ctx) {
    if (ctx.racing !== this.race || ctx.paused) return;
    this.t += dt; const R = this.race; R.update(dt);
    if (ctx._starDash > 0) ctx._starDash -= dt;
    if (ctx.input?.cast?.pressed && ctx._kartItem && ctx.player?.mounted) R.useKartItem();
    if (!this.hud) this.hud = new RaceHud();
    this.hud.update(R, dt);
    let sig = 'off';
    if (R.state === 'countdown') sig = 'r' + Math.max(1, 4 - Math.ceil(R.cd)); else if (R.state === 'racing' || R.state === 'done') sig = 'go';
    if (sig !== this._lampSig) { this._lampSig = sig; const n = sig[0] === 'r' ? +sig[1] : 0; this.lamps.forEach((l, i) => { l.material = sig === 'go' ? this.mats.green : i < n ? this.mats.red : this.mats.off; }); }
    if (R.results?.won && this.winChannel && !this._sent) { this._sent = true; try { ctx.signals?.set?.(this.winChannel, true); } catch (e) {} }
  }
  onSignal(ch, on) { if (on && this.channel && ch === this.channel) this.race.start(); }
  dispose() {
    this.hud?.dispose(); this.hud = null;
    if (this.ctx.racing === this.race) { this.ctx.racing = null; this.ctx._kartItem = null; }
  }
}
const gateW = (part) => Math.max(4, Math.min(24, num(part, 'width', 8)));
const startGate = {
  id: 'circuit_start_gate', category: 'sports', label: 'Race Start Gate', tags: ['race', 'start', 'kart', 'circuit', 'lap', 'countdown', 'grand circuit'],
  description: 'Grand Circuit controller: line up behind it (karts!), 3-2-1 lights, then race through the numbered Race Rings for N laps. Also the lap line unless a Lap Counter Finish exists.',
  size: [9, 5, 1], scaleMode: 'none',
  props: {
    laps: { type: 'number', label: 'Laps', default: 3, min: 1, max: 9, step: 1 },
    width: { type: 'number', label: 'Track width', default: 8, min: 4, max: 24, step: 1 },
    winPlace: { type: 'number', label: 'Win if you finish in top', default: 3, min: 1, max: 8, step: 1 },
    autoStart: { type: 'bool', label: 'Auto start when you line up', default: true },
    channel: { type: 'channel', label: 'Start on channel', default: '' },
    winChannel: { type: 'channel', label: 'Channel ON when you win', default: '' },
    surface: { type: 'select', label: 'Track surface', options: ['ground', 'water'], default: 'ground', tip: 'Water: rival racers and ride recovery stay on the water surface (a regatta)' },
  },
  buildMesh: (part, kit) => {
    const W = gateW(part), g = kit.group();
    for (const s of [-1, 1]) {
      const post = kit.roundedBox(0.5, 4.4, 0.5, 0.1, 0x2a3252); post.position.set(s * (W / 2 + 0.3), 0, 0); g.add(post);
      for (let i = 0; i < 5; i++) { const b = kit.box(0.54, 0.3, 0.54, i % 2 ? 0xffffff : 0xff4d4d); b.position.set(s * (W / 2 + 0.3), 0.3 + i * 0.6, 0); g.add(b); }
    }
    const beam = kit.roundedBox(W + 1.2, 0.9, 0.6, 0.12, 0x2a3252); beam.position.y = 4.2; g.add(beam);
    const ban = checker(kit, W, 0.62, 16, 0, 0.3); ban.position.y = 4.7; ban.rotation.x = 0; g.add(ban);
    for (let i = 0; i < 3; i++) {
      const hood = kit.cyl(0.32, 0.32, 0.25, 0x1a1d2a, 16); hood.rotation.x = Math.PI / 2; hood.position.set((i - 1) * 0.9, 4.65, -0.42); g.add(hood);
      const l = kit.sphere(0.26, 0x30343c); l.name = 'lamp' + i; l.position.set((i - 1) * 0.9, 4.38, -0.42); l.castShadow = false; g.add(l);
      const l2 = kit.sphere(0.2, 0x30343c); l2.name = 'lampB' + i; l2.position.set((i - 1) * 0.9, 4.42, 0.32); g.add(l2);
    }
    g.add(checker(kit, W, 0.8, Math.round(W * 1.5)));
    // grid slot marks behind the line
    for (let k = 0; k < 4; k++) for (const s of [-1, 1]) { const m = kit.box(1.4, 0.025, 0.12, 0xffffff); m.position.set(s * W * 0.2, 0.02, -3 - k * 3 - (s > 0 ? 1.5 : 0)); g.add(kit.shadowless(m)); }
    return g;
  },
  colliders: (part) => { const W = gateW(part); return [box(0.5, 4.4, 0.5, [-(W / 2 + 0.3), 0, 0]), box(0.5, 4.4, 0.5, [W / 2 + 0.3, 0, 0]), box(W + 1.2, 0.9, 0.6, [0, 4.2, 0])]; },
  create: (part, ctx) => new StartGate(part, ctx),
};

class FinishArch extends Entity {
  constructor(part, ctx) { super(part, ctx); this.alwaysActive = true; this.board = makeBoard(256, 96); const scr = this.object3D.getObjectByName('screen'); if (scr && this.board) { scr.material = this.board.mat; } this.t = 0; this.flag = this.object3D.getObjectByName('flag'); }
  update(dt, ctx) {
    this.t += dt; if (this.flag) this.flag.rotation.x = Math.sin(this.t * 2.6) * 0.08;
    const B = this.board; if (!B) return; const R = ctx.racing;
    const txt = !R ? 'LAP -/-' : R.player.finished ? `${ordinal(R.player.place || 1).toUpperCase()}!` : R.state === 'grid' || R.state === 'countdown' ? `${R.laps} LAPS` : R.player.lap === R.laps ? 'FINAL LAP' : `LAP ${R.player.lap}/${R.laps}`;
    if (B.sig === txt) return; B.sig = txt; const g = B.g;
    g.fillStyle = '#1a1d2e'; g.fillRect(0, 0, 256, 96); g.strokeStyle = '#ffd23f'; g.lineWidth = 6; g.strokeRect(4, 4, 248, 88);
    g.fillStyle = txt === 'FINAL LAP' ? '#ff6b6b' : '#ffd23f'; g.textAlign = 'center'; g.textBaseline = 'middle'; fillFit(g, txt, 128, 50, 236, { size: 46, min: 20, weight: 900 }); // fx_signs
    B.tex.needsUpdate = true;
  }
  dispose() { if (this.board) { this.board.tex.dispose(); this.board.mat.dispose(); } }
}
const finishArch = {
  id: 'circuit_finish', category: 'sports', label: 'Lap Counter Finish', tags: ['race', 'finish', 'lap', 'circuit', 'kart', 'grand circuit'],
  description: 'Lap line + lap counter board for a Grand Circuit (needs a Race Start Gate). Cross it after every ring to complete a lap.',
  size: [9, 6, 1], scaleMode: 'none', props: { width: { type: 'number', label: 'Track width', default: 8, min: 4, max: 24, step: 1 } },
  buildMesh: (part, kit) => {
    const W = gateW(part), g = kit.group();
    for (const s of [-1, 1]) { const post = kit.roundedBox(0.6, 5.2, 0.6, 0.12, 0xffffff); post.position.set(s * (W / 2 + 0.35), 0, 0); g.add(post); const cap = kit.sphere(0.4, 0xffd23f); cap.position.set(s * (W / 2 + 0.35), 5.1, 0); g.add(cap); }
    const flag = kit.group(); flag.name = 'flag'; flag.position.y = 4.4; flag.add(checker(kit, W + 0.4, 0.12, 20, -0.4, 0.8)); flag.children[0].rotation.x = Math.PI / 2; g.add(flag);
    const frame = kit.roundedBox(3.4, 1.5, 0.3, 0.1, 0x2a3252); frame.position.set(0, 5.4, 0); g.add(frame);
    for (const s of [-1, 1]) { const hanger = kit.box(0.1, 1.1, 0.1, 0x2a3252); hanger.position.set(s * 1.3, 4.4, 0); g.add(hanger); } // board hangs from the banner
    for (const z of [0.16, -0.16]) { const scr = new THREE.Mesh(sharedGeo('lapScreen', () => new THREE.PlaneGeometry(3.0, 1.12)), kit.mat(0x1a1d2e, { emissive: 0x2a2a10 })); scr.name = 'screen'; scr.position.set(0, 6.15, z); if (z < 0) scr.rotation.y = Math.PI; g.add(scr); }
    g.add(checker(kit, W, 1, Math.round(W * 1.5)));
    return g;
  },
  colliders: (part) => { const W = gateW(part); return [box(0.6, 5.2, 0.6, [-(W / 2 + 0.35), 0, 0]), box(0.6, 5.2, 0.6, [W / 2 + 0.35, 0, 0])]; },
  create: (part, ctx) => new FinishArch(part, ctx),
};

const rival = {
  id: 'circuit_rival', category: 'sports', label: 'Rival Racer', tags: ['race', 'rival', 'ai', 'kart', 'opponent', 'driver', 'circuit'],
  description: 'AI racer: drives its vehicle around the Race Rings of a Grand Circuit (needs a Race Start Gate). Skill 1-5; rubber-bands to keep it close.',
  size: [1.5, 1.6, 2.3], scaleMode: 'none',
  props: {
    vehicle: { type: 'select', label: 'Vehicle', options: VEHICLES, default: 'kart' },
    skill: { type: 'number', label: 'Skill (1-5)', default: 3, min: 1, max: 5, step: 1 },
    name: { type: 'text', label: 'Name (blank = random)', default: '' },
    color: { type: 'color', label: 'Colour', default: '#ff5a5a' },
  },
  buildMesh: (part, kit) => rivalMesh(part, kit),
  create: (part, ctx) => new RivalRacer(part, ctx),
};

class BoostPad extends Entity {
  constructor(part, ctx) { super(part, ctx); this.alwaysActive = true; this.chev = []; for (let i = 0; i < 3; i++) { const c = this.object3D.getObjectByName('chev' + i); if (c) this.chev.push(c); } this.t = 0; this.on = false; this.reg = null; }
  contains(p) { const s = this.scale.x || 1, c = Math.cos(-this.yaw), sn = Math.sin(-this.yaw), dx = p.x - this.pos.x, dz = p.z - this.pos.z; const lx = dx * c + dz * sn, lz = -dx * sn + dz * c, ly = p.y - this.pos.y; return Math.abs(lx) < 1.6 * s && Math.abs(lz) < 2.1 * s && ly > -0.6 && ly < 2; }
  update(dt, ctx) {
    if (ctx.paused) return;
    this.t += dt; for (let i = 0; i < this.chev.length; i++) this.chev[i].position.z = -1.4 + (((this.t * 3 + i) % 3) / 3) * 2.8;
    const R = ctx.racing; if (R && this.reg !== R) { this.reg = R; if (!R.pads.includes(this)) R.pads.push(this); }
    const p = ctx.player; const on = !!(p?.pos && !p.dead && this.contains(p.pos));
    if (on) {
      const f = _a.set(Math.sin(this.yaw), 0, Math.cos(this.yaw));
      if (p.mounted) boostPlayer(ctx, 1.1, 1.65); else p.addExternalVelocity?.(f.multiplyScalar(num(this.part, 'power', 14)));
      if (!this.on) { sound(ctx, 'whoosh', { pos: this.pos, pitch: 1.4 }); burst(ctx, 'trail', p.pos.clone().setY(p.pos.y + 0.5), { count: 6, color: 0xffb000 }); try { ctx.camera?.shake?.(0.08, 120); } catch (e) {} }
    }
    this.on = on;
  }
}
const boostPad = {
  id: 'circuit_boost_pad', category: 'sports', label: 'Boost Pad', tags: ['race', 'boost', 'speed', 'kart', 'dash', 'circuit'],
  description: 'Glowing chevrons: karts, rides and rivals get a speed burst; on foot it flings you forward.',
  size: [3.2, 0.08, 4.2], scaleMode: 'uniform', props: { power: { type: 'number', label: 'On-foot push', default: 14, min: 4, max: 30, step: 1 } },
  buildMesh: (part, kit) => {
    const g = kit.group(); const base = kit.roundedBox(3.2, 0.06, 4.2, 0.03, 0x2a2140); g.add(base);
    for (const s of [-1, 1]) { const rail = kit.box(0.14, 0.07, 4.2, 0xffb000, { emissive: 0xff8a00, emissiveIntensity: 0.8 }); rail.position.set(s * 1.5, 0.01, 0); g.add(rail); }
    for (let i = 0; i < 3; i++) {
      const c = kit.group(); c.name = 'chev' + i; c.position.set(0, 0.05 + (i % 2) * 0.006, -1.4 + (i / 3) * 2.8);
      for (const s of [-1, 1]) { const b = kit.box(1.2, 0.04, 0.3, i % 2 ? 0xffd23f : 0xff8a1f, { emissive: i % 2 ? 0xffc000 : 0xff6000, emissiveIntensity: 0.9 }); b.position.set(s * 0.48, 0, 0); b.rotation.y = s * 0.7; c.add(b); }
      g.add(c);
    }
    return kit.shadowless(g);
  },
  colliders: () => [],
  create: (part, ctx) => new BoostPad(part, ctx),
};

// '?' glyph from pixels (3x5)
const QMARK = ['111', '001', '011', '000', '010'];
const BOX_COLS = [0xff5a8a, 0xffc61a, 0x34c768, 0x4d8dff, 0x9b6bff];
class ItemBox extends Entity {
  constructor(part, ctx) {
    super(part, ctx); this.alwaysActive = true; this.spin = this.object3D.getObjectByName('spin'); this.cube = this.object3D.getObjectByName('cube'); this.t = Math.random() * 5; this.ready = true; this.cd = 0; this.reg = null;
    this.mats = BOX_COLS.map((c) => ctx.kit.mat(c, { emissive: c, emissiveIntensity: 0.35, transparent: true, opacity: 0.88 })); this.ci = 0; this.cT = 0;
  }
  take(by) {
    if (!this.ready || this.ctx.paused || by?.dead) return false;
    if (by===this.ctx.player) {
      if (this.retry>0) return false;
      if (!grantRandomItem(this.ctx,by)) {this.retry=.35;return false}
    }
    this.ready = false; this.cd = num(this.part, 'respawn', 3);
    if (this.spin) this.spin.visible = false;
    const c = V(this.pos.x, this.pos.y + 1, this.pos.z); burst(this.ctx, 'confetti', c, { count: 24 }); burst(this.ctx, 'sparkle', c, { count: 12 }); sound(this.ctx, 'pickup', { pos: c, pitch: 1.2 });

    return true;
  }
  update(dt, ctx) {
    if (ctx.paused) return;
    this.t += dt; if (this.retry>0) this.retry-=dt; const R = ctx.racing; if (R && this.reg !== R) { this.reg = R; if (!R.boxes.includes(this)) R.boxes.push(this); }
    if (!this.ready) { this.cd -= dt; if (this.cd <= 0) { this.ready = true; if (this.spin) { this.spin.visible = true; this.spin.scale.setScalar(0.1); } } return; }
    if (this.spin) { this.spin.rotation.y += dt * 1.6; this.spin.rotation.x = Math.sin(this.t * 1.3) * 0.3; this.spin.position.y = 1 + Math.sin(this.t * 2.4) * 0.15; const s = Math.min(1, this.spin.scale.x + dt * 4); this.spin.scale.setScalar(s); }
    if ((this.cT -= dt) <= 0 && this.cube) { this.cT = 0.35; this.ci = (this.ci + 1) % this.mats.length; this.cube.material = this.mats[this.ci]; }
    const p = ctx.player; if (!p?.pos || p.dead) return;
    const dx = p.pos.x - this.pos.x, dz = p.pos.z - this.pos.z, dy = p.pos.y - this.pos.y;
    if (dx * dx + dz * dz < 1.7 * 1.7 && dy > -1 && dy < 2.2) this.take(p);
  }

}
const itemBox = {
  id: 'circuit_item_box', category: 'sports', label: 'Item Box', tags: ['race', 'item', 'random', 'mystery', 'kart', 'powerup', 'circuit'],
  description: 'Borrow gear or a spell for 10 s. On a race vehicle, press Trick to use Turbo, Zap Bolt or Star Dash. The box respawns.',
  size: [1.2, 1.8, 1.2], scaleMode: 'none', props: { respawn: { type: 'number', label: 'Respawn (s)', default: 3, min: 1, max: 30, step: 1 } },
  buildMesh: (part, kit) => {
    const g = kit.group(); const spin = kit.group(); spin.name = 'spin'; spin.position.y = 1;
    const cube = kit.roundedBox(1, 1, 1, 0.16, 0xff5a8a, { emissive: 0xff5a8a, emissiveIntensity: 0.35, transparent: true, opacity: 0.88 }); cube.name = 'cube'; cube.position.y = -0.5; spin.add(cube);
    for (const [face, ry] of [[1, 0], [-1, Math.PI], [1, Math.PI / 2], [-1, -Math.PI / 2]]) {
      const q = kit.group(); q.rotation.y = ry;
      QMARK.forEach((row, r) => [...row].forEach((ch, c) => { if (ch !== '1') return; const px = kit.box(0.14, 0.14, 0.05, 0xffffff, { emissive: 0xffffff, emissiveIntensity: 0.5 }); px.position.set((c - 1) * 0.15, 0.3 - r * 0.15 - 0.07, 0.52); q.add(px); }));
      spin.add(q);
    }
    g.add(spin);
    const sh = kit.cyl(0.5, 0.5, 0.02, 0x000000, 16, { transparent: true, opacity: 0.18 }); g.add(kit.shadowless(sh));
    return g;
  },
  colliders: () => [],
  create: (part, ctx) => new ItemBox(part, ctx),
};

// ================================================================== MATCH DAY
class MatchController extends Entity {
  constructor(part, ctx) {
    super(part, ctx); this.alwaysActive = true; this.noSlow = true; this.winChannel = str(part, 'winChannel', '');
    this.match = new MatchState(this, ctx); this.hud = null; this.board = makeBoard(256, 128);
    if (this.board) this.object3D.traverse((o) => { if (o.name === 'screen') o.material = this.board.mat; });
  }
  update(dt, ctx) {
    if (ctx.match !== this.match) return;
    const M = this.match; M.update(dt);
    if (!this.hud) this.hud = new MatchHud();
    this.hud.update(M, dt);
    const B = this.board;
    if (B) {
      const t = Math.max(0, Math.ceil(M.golden ? M.goldenT : M.clock)), clk = `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
      const sig = `${M.score.red}|${M.score.blue}|${clk}|${M.state}`;
      if (sig !== B.sig) {
        B.sig = sig; const g = B.g; g.fillStyle = '#141826'; g.fillRect(0, 0, 256, 128);
        g.fillStyle = '#e03f3f'; g.fillRect(8, 8, 110, 70); g.fillStyle = '#2f6fe6'; g.fillRect(138, 8, 110, 70);
        g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '900 54px system-ui, sans-serif'; g.fillText(String(M.score.red), 63, 46); g.fillText(String(M.score.blue), 193, 46);
        g.fillStyle = M.state === 'over' ? '#ffd23f' : '#9dffb0'; g.font = '900 34px system-ui, sans-serif'; g.fillText(M.state === 'over' ? 'FULL TIME' : M.golden ? 'GOLDEN ' + clk : clk, 128, 104);
        B.tex.needsUpdate = true;
      }
    }
    if (M.result?.won && this.winChannel && !this._sent) { this._sent = true; try { ctx.signals?.set?.(this.winChannel, true); } catch (e) {} }
  }
  dispose() { this.hud?.dispose(); this.hud = null; if (this.board) { this.board.tex.dispose(); this.board.mat.dispose(); } if (this.ctx.match === this.match) this.ctx.match = null; }
}
const matchController = {
  id: 'match_controller', category: 'sports', label: 'Match Controller', tags: ['match', 'team', 'soccer', 'kickball', 'hockey', 'hoops', 'basketball', 'scoreboard', 'referee', 'ai', 'match day'],
  description: 'Match Day: runs a team match (you are RED). Kickoff, clock, goals, golden goal, win/lose. Adds missing goals, ball and AI players (team size). Level setting match {sport, teamSize, time} overrides.',
  size: [3.4, 5.6, 1.2], scaleMode: 'none',
  props: {
    sport: { type: 'select', label: 'Sport', options: SPORTS, default: 'soccer' },
    teamSize: { type: 'number', label: 'Players per team', default: 3, min: 1, max: 6, step: 1 },
    time: { type: 'number', label: 'Match length (s)', default: 120, min: 20, max: 900, step: 10 },
    difficulty: { type: 'number', label: 'Blue team skill (1-5)', default: 3, min: 1, max: 5, step: 1 },
    winChannel: { type: 'channel', label: 'Channel ON when you win', default: '' },
  },
  buildMesh: (part, kit) => {
    const g = kit.group();
    for (const s of [-1, 1]) { const leg = kit.roundedBox(0.36, 3.4, 0.36, 0.08, 0x8f97b8); leg.position.set(s * 1.2, 0, 0); g.add(leg); }
    const brace = kit.box(2.4, 0.16, 0.16, 0x8f97b8); brace.position.y = 1.6; g.add(brace);
    const frame = kit.roundedBox(3.4, 2.1, 0.6, 0.14, 0x2a3252); frame.position.y = 3.3; g.add(frame);
    for (const z of [0.31, -0.31]) { const scr = new THREE.Mesh(sharedGeo('matchScreen', () => new THREE.PlaneGeometry(3.0, 1.5)), kit.mat(0x141826, { emissive: 0x101020 })); scr.name = 'screen'; scr.position.set(0, 4.35, z); if (z < 0) scr.rotation.y = Math.PI; g.add(scr); }
    for (const [x, c] of [[-1.1, TEAM_COLORS.red], [1.1, TEAM_COLORS.blue]]) { const f = kit.cone(0.25, 0.6, c, 4); f.position.set(x, 5.4, 0); g.add(f); }
    const ball = kit.sphere(0.35, 0xffffff); ball.position.set(0, 5.4, 0); g.add(ball);
    return g;
  },
  colliders: () => [box(0.36, 3.4, 0.36, [-1.2, 0, 0]), box(0.36, 3.4, 0.36, [1.2, 0, 0]), box(3.4, 2.1, 0.6, [0, 3.3, 0])],
  create: (part, ctx) => new MatchController(part, ctx),
};

const ROLE_NUM = { keeper: 1, defender: 4, mid: 8, striker: 9 };
const matchPlayer = {
  id: 'match_player', category: 'sports', label: 'Team Player', tags: ['match', 'team', 'player', 'ai', 'soccer', 'striker', 'keeper', 'goalie', 'defender', 'teammate', 'opponent'],
  description: 'AI team player for a Match Controller. Red = your team, Blue = rivals. Keeper guards the goal, defender marks, striker attacks, mid does both.',
  size: [0.9, 1.75, 0.9], scaleMode: 'none',
  props: {
    team: { type: 'select', label: 'Team', options: ['red', 'blue'], default: 'blue' },
    role: { type: 'select', label: 'Role', options: ['striker', 'defender', 'keeper', 'mid'], default: 'striker' },
    sport: { type: 'select', label: 'Sport', options: ['auto', ...SPORTS], default: 'auto' },
  },
  buildMesh: (part, kit) => teamPlayerMesh(kit, { team: part.props?.team === 'red' ? 'red' : 'blue', role: part.props?.role || 'striker', sport: part.props?.sport || 'auto', num: ROLE_NUM[part.props?.role] ?? 7 }),
  create: (part, ctx) => new TeamPlayer(part, ctx),
};
const referee = {
  id: 'match_referee', category: 'sports', label: 'Referee', tags: ['match', 'referee', 'ref', 'whistle', 'official'],
  description: 'Runs the touchline with the ball and blows the whistle for kickoffs, goals, outs and full time.',
  size: [0.9, 1.75, 0.9], scaleMode: 'none', props: {},
  buildMesh: (part, kit) => refereeMesh(kit),
  create: (part, ctx) => new Referee(part, ctx),
};

const FIELD_STYLE = { turf: [0x4cbf56, 0x43ad4d], court: [0xe0a865, 0xd49a58], ice: [0xe8f6ff, 0xd8eefc], sand: [0xf2d896, 0xe8cc85] };
const fieldDims = (part) => [Math.max(8, Math.min(60, num(part, 'width', 20))), Math.max(10, Math.min(90, num(part, 'length', 32)))];
const matchField = {
  id: 'match_field', category: 'sports', label: 'Match Field', tags: ['match', 'pitch', 'field', 'court', 'rink', 'soccer', 'hockey', 'hoops', 'lines'],
  description: 'Playing surface with lines (turf, court, ice, sand). A Match Controller uses it for the field size and direction (length runs along Z).',
  size: [20, 0.1, 32], scaleMode: 'none',
  props: {
    width: { type: 'number', label: 'Width', default: 20, min: 8, max: 60, step: 1 }, length: { type: 'number', label: 'Length', default: 32, min: 10, max: 90, step: 1 },
    style: { type: 'select', label: 'Surface', options: Object.keys(FIELD_STYLE), default: 'turf' },
  },
  buildMesh: (part, kit) => {
    const [W, L] = fieldDims(part), st = FIELD_STYLE[part.props?.style] || FIELD_STYLE.turf, g = kit.group();
    const n = Math.max(4, Math.round(L / 4));
    for (let i = 0; i < n; i++) { const s = kit.box(W, 0.1, L / n, i % 2 ? st[0] : st[1]); s.position.z = -L / 2 + (L / n) * (i + 0.5); s.castShadow = false; s.receiveShadow = true; g.add(s); }
    const line = (w, d, x, z) => { const b = kit.box(w, 0.012, d, 0xffffff); b.position.set(x, 0.1, z); b.castShadow = false; g.add(b); };
    const t = 0.14;
    line(W, t, 0, -L / 2 + t / 2); line(W, t, 0, L / 2 - t / 2); line(t, L, -W / 2 + t / 2, 0); line(t, L, W / 2 - t / 2, 0); line(W, t, 0, 0);
    const ring = new THREE.Mesh(sharedGeo('fieldRing', () => { const r = new THREE.RingGeometry(2.8, 2.95, 40); r.rotateX(-Math.PI / 2); return r; }), kit.glow(0xffffff)); ring.position.y = 0.105; g.add(ring);
    const spot = kit.cyl(0.18, 0.18, 0.012, 0xffffff, 12); spot.position.y = 0.1; g.add(spot);
    for (const s of [-1, 1]) { const bw = Math.min(W - 2, 10), bd = Math.min(L * 0.18, 5); line(bw, t, 0, s * (L / 2 - bd)); line(t, bd, -bw / 2, s * (L / 2 - bd / 2)); line(t, bd, bw / 2, s * (L / 2 - bd / 2)); }
    return g;
  },
  colliders: (part) => { const [W, L] = fieldDims(part); return [box(W, 0.1, L)]; },
};

// team goals: the point goes to the OTHER team (red goal = blue scores); goals only count during play
function teamGoal(id, label, side, shape) {
  const col = TEAM_COLORS[side];
  const ring = shape === 'ring';
  const def = makeGoalPart({
    id, label, shape, tag: ring ? 'hoop' : 'goal', color: col, points: 1, size: ring ? [1.6, 3.6, 1.6] : [4.2, 2.3, 1.8], tags: ['match', 'team', side, ring ? 'hoop' : 'goal', ring ? 'basketball' : 'soccer'],
    description: `${side === 'red' ? 'Red' : 'Blue'} team ${ring ? 'hoop' : 'goal'} (defended by ${side}). ${side === 'red' ? 'Blue' : 'You (red)'} score${side === 'red' ? 's' : ''} here. Front faces +Z.`,
    sensor: ring ? { ring: { r: 0.45, y: 3.05, z: 0.55, depth: 0.7 }, descending: true } : { box: { hx: 1.85, hy: 1.0, hz: 0.45, y0: 0 } },
    props: { resetBall: { type: 'bool', default: false, label: 'Return ball after goal' } },
    onScore: (goal, e, ctx) => { ctx.match?.onGoal?.(goal); },
    buildMesh: (kit) => {
      const g = kit.group();
      if (ring) {
        g.add(kit.roundedBox(0.9, 0.3, 0.9, 0.1, 0x2a3252));
        const pole = kit.cyl(0.09, 0.11, 3.2, col, 12); pole.position.set(0, 0.3, -0.25); g.add(pole);
        const board = kit.roundedBox(1.4, 0.95, 0.08, 0.04, 0xffffff); board.position.set(0, 2.75, 0.05); g.add(board);
        const sq = kit.box(0.5, 0.36, 0.09, col); sq.position.set(0, 2.9, 0.07); g.add(sq); const sq2 = kit.box(0.4, 0.26, 0.1, 0xffffff); sq2.position.set(0, 2.95, 0.07); g.add(sq2);
        const rim = new THREE.Mesh(sharedGeo('mHoopRim', () => { const t = new THREE.TorusGeometry(0.42, 0.035, 8, 28); t.rotateX(Math.PI / 2); return t; }), kit.mat(0xff6a1a)); rim.position.set(0, 3.05, 0.55); g.add(rim);
        for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; const s = kit.box(0.02, 0.4, 0.02, 0xffffff); s.position.set(Math.cos(a) * 0.36, 2.65, 0.55 + Math.sin(a) * 0.36); g.add(s); }
        const flash = kit.group(); flash.name = 'flash'; flash.visible = false; const fl = kit.box(1.44, 0.08, 0.14, col, { emissive: col }); fl.position.set(0, 3.25, 0.06); flash.add(fl); g.add(flash);
        return g;
      }
      const W = 4.2, H = 2.3, D = 1.8;
      for (const s of [-1, 1]) { const p = kit.cyl(0.11, 0.11, H, 0xffffff, 12); p.position.set(s * W / 2, 0, 0.5); g.add(p); for (let k = 0; k < 4; k++) { const b = kit.cyl(0.115, 0.115, 0.25, col, 12); b.position.set(s * W / 2, 0.2 + k * 0.55, 0.5); g.add(b); } const bp = kit.cyl(0.06, 0.06, H * 0.6, col, 8); bp.position.set(s * W / 2, 0, -D + 0.5); g.add(bp); }
      const bar = kit.cyl(0.11, 0.11, W + 0.2, 0xffffff, 12); bar.rotation.z = Math.PI / 2; bar.position.set(W / 2 + 0.1, H - 0.11, 0.5); g.add(bar);
      const netM = kit.mat(col, { transparent: true, opacity: 0.55 });
      for (let i = 0; i <= 8; i++) { const v = kit.box(0.03, H - 0.1, 0.03, netM); v.position.set(-W / 2 + (W * i) / 8, 0, -D + 0.55); g.add(v); }
      for (let i = 0; i <= 4; i++) { const hz = kit.box(W, 0.03, 0.03, netM); hz.position.set(0, (H - 0.15) * (i / 4), -D + 0.55); g.add(hz); }
      for (const s of [-1, 1]) for (let i = 0; i <= 3; i++) { const sd = kit.box(0.03, 0.03, D - 0.5, netM); sd.position.set(s * W / 2, (H - 0.15) * (i / 3), -0.15); g.add(sd); }
      for (let i = 0; i <= 3; i++) { const tp = kit.box(0.03, 0.03, D - 0.5, netM); tp.position.set(-W / 2 + (W * i) / 3, H - 0.12, -0.15); g.add(tp); }
      const flash = kit.group(); flash.name = 'flash'; flash.visible = false; const lamp = kit.box(W, 0.14, 0.14, col, { emissive: col }); lamp.position.set(0, H + 0.05, 0.5); flash.add(lamp); g.add(flash);
      const mat = kit.box(W, 0.03, D - 0.3, side === 'red' ? 0xffe0e0 : 0xe0e8ff); mat.position.set(0, 0, -0.15); g.add(mat);
      return g;
    },
    colliders: ring ? () => [box(0.9, 0.3, 0.9), box(0.24, 3.2, 0.24, [0, 0.3, -0.25]), box(1.4, 0.95, 0.12, [0, 2.3, 0.05])]
      : () => [box(0.24, 2.3, 0.24, [-2.1, 0, 0.5]), box(0.24, 2.3, 0.24, [2.1, 0, 0.5]), box(4.4, 0.2, 0.24, [0, 2.1, 0.5]), box(4.2, 2.2, 0.1, [0, 0, -0.85]), box(0.1, 1.6, 1.3, [-2.1, 0, -0.2]), box(0.1, 1.6, 1.3, [2.1, 0, -0.2])],
  });
  if (!def) return null;
  delete def.props.team; delete def.props.accepts;
  const create = def.create;
  def.create = (part, ctx) => {
    const e = create(part, ctx); e._matchSide = side; e.team = side === 'red' ? 'rival' : 'player';
    const up = e.update.bind(e);
    e.update = (dt, c) => { const M = c.match; if (M && M.ctrl?.alive !== false && M.state !== 'play') { e.sensor.step(c); return; } up(dt, c); };
    return e;
  };
  return def;
}

// ================================================================== showcases
const deg = Math.PI / 180;
const rotY = (x, z, yaw) => { const c = Math.cos(yaw), s = Math.sin(yaw); return [x * c + z * s, -x * s + z * c]; };
// centred-footprint frame of a land_curves arc (same maths as parts/land_curves.js centre()): entry / mid / exit in local space
function arcFrame(R, w, angDeg) {
  const ang = angDeg * deg; const raw = (t, s) => { const a = ang * t, rho = R + (s * w) / 2; return [-R + Math.cos(a) * rho, Math.sin(a) * rho]; };
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (let i = 0; i <= 24; i++) for (const s of [-1, 0, 1]) { const [x, z] = raw(i / 24, s); x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
  const bx = (x0 + x1) / 2, bz = (z0 + z1) / 2, sh = ([x, z]) => [x - bx, z - bz];
  return { entry: sh(raw(0, 0)), mid: sh(raw(0.5, 0)), exit: sh(raw(1, 0)), ang };
}
function buildRaceShowcase() {
  const P = []; let n = 0;
  const add = (type, pos, o = {}) => { P.push({ id: 'gc' + ++n, type, pos: pos.map((v) => +(+v).toFixed(3)), rot: 0, yaw: +(o.yaw || 0).toFixed(2), scale: o.scale || [1, 1, 1], props: o.props || {} }); };
  const Y = 1, TOP = 1.5, W = 6, R = 9;
  const head = { x: 0, z: -24, h: 0 }; const rings = []; const marks = {};
  const fwd = (h) => [Math.sin(h), Math.cos(h)];
  const straight = (L, tag) => {
    const [fx, fz] = fwd(head.h);
    add('block', [head.x + fx * L / 2, Y, head.z + fz * L / 2], { yaw: head.h / deg, scale: [W / 2, 0.5, L / 2], props: { color: '#5d6577', pattern: 'stone' } });
    for (const s of [-1, 1]) for (let i = 0; i < L / 4; i++) { const lx = fz * s * (W / 2 + 0.3), lz = -fx * s * (W / 2 + 0.3); const d = 2 + i * 4; add('block', [head.x + fx * d + lx, Y, head.z + fz * d + lz], { yaw: head.h / deg, scale: [0.3, 0.35, 1], props: { color: i % 2 ? '#ffffff' : '#ff4d4d', pattern: 'checker' } }); }
    marks[tag] = { x: head.x, z: head.z, h: head.h, L };
    rings.push({ x: head.x + fx * L / 2, z: head.z + fz * L / 2, h: head.h });
    head.x += fx * L; head.z += fz * L;
  };
  const corner = (type, props) => {
    const f = arcFrame(R, W, 90), yaw = head.h;
    const [ex, ez] = rotY(f.entry[0], f.entry[1], yaw); const px = head.x - ex, pz = head.z - ez;
    add(type, [px, Y, pz], { yaw: yaw / deg, props: { radius: R, width: W, angle: 90, thick: 0.5, style: 'stone', ...props } });
    const [mx, mz] = rotY(f.mid[0], f.mid[1], yaw); rings.push({ x: px + mx, z: pz + mz, h: yaw - f.ang / 2 });
    const [xx, xz] = rotY(f.exit[0], f.exit[1], yaw); head.x = px + xx; head.z = pz + xz; head.h = yaw - f.ang;
  };
  add('ground_slab', [-19, 0, 0], { scale: [8.5, 1, 10.5] });
  straight(48, 's1'); corner('banked_curve', { bank: 0.75 }); straight(20, 's2'); corner('curve_path', {}); straight(48, 's3'); corner('banked_curve', { bank: 0.75 }); straight(20, 's4'); corner('curve_path', {});
  // rings: skip the start straight's midpoint (the lap line lives there); ring 1 sits near its end
  const ringList = [{ x: 0, z: 14, h: 0 }, ...rings.slice(1)];
  ringList.forEach((r, i) => add('race_ring', [r.x, TOP, r.z], { yaw: r.h / deg, scale: [1.8, 1.8, 1.8], props: { index: i + 1 } }));
  // start gate (also the lap line) + grid
  add('circuit_start_gate', [0, TOP, -4], { props: { laps: 3, width: 7, winPlace: 3, autoStart: true } });
  const grid = [[-1.5, -7], [1.5, -9.5], [-1.5, -12], [1.5, -14.5], [-1.5, -17]];
  const rivals = [['kart', 4, '#4d8dff', 'Turbo Tilly'], ['travel_zoomstrut', 3, '#ffc61a', 'Captain Cog'], ['kart', 3, '#34c768', 'Nitro Nell'], ['volt_monowheel', 2, '#9b6bff', 'Bolt Bramble']];
  rivals.forEach(([vehicle, skill, color, name], i) => add('circuit_rival', [grid[i][0], TOP, grid[i][1]], { props: { vehicle, skill, color, name } }));
  add('champ_race_kart', [grid[4][0], TOP, grid[4][1]]);
  add('start', [1.5, TOP, -18]);
  // boost pads + item boxes
  add('circuit_boost_pad', [0, TOP, 6]); add('circuit_boost_pad', [-38, TOP, 10], { yaw: 180 }); add('circuit_boost_pad', [-19, TOP, -33], { yaw: 90 }); add('circuit_boost_pad', [-21, TOP, 33], { yaw: -90 });
  for (const l of [-2, 0, 2]) { add('circuit_item_box', [-26, TOP, 33 + l]); add('circuit_item_box', [-12, TOP, -33 + l]); add('circuit_item_box', [-38 + l, TOP, -12]); }
  // scenery: grandstands, infield park, flags
  for (const z of [-14, -2, 10]) add('champ_bleachers', [9.5, Y, z], { yaw: -90 });
  add('champ_trophy_statue', [-19, Y, 0]); add('champ_scoreboard', [-19, Y, 12], { yaw: 180 });
  for (const [x, z, v] of [[-12, -16, ''], [-26, -18, 'pine'], [-27, 16, ''], [-11, 18, 'pine'], [-30, 0, 'pine'], [-8, 0, '']]) add('tree', [x, Y, z], v ? { props: { variant: v } } : {});
  for (const [x, z] of [[-15, -8], [-23, 8], [-16, 22], [-22, -24]]) add('bush', [x, Y, z]);
  for (const [x, z] of [[-19, 6], [-19, -6]]) add('flowers', [x, Y, z]);
  for (const [x, z] of [[-48, 0], [-48, 30], [-48, -30], [6, 34], [6, -34]]) add('pillar', [x, Y, z], { scale: [1, 1.5, 1] });
  return { version: 1, name: 'Grand Circuit: Meadow Speedway', settings: { sky: 'day', killY: -20, timeLimit: 0, gravity: 1, objectives: [{ type: 'race', time: 0, label: 'Finish the Grand Circuit in the top 3' }], objectiveMode: 'all' }, parts: P };
}
function buildMatchShowcase() {
  const P = []; let n = 0;
  const add = (type, pos, o = {}) => P.push({ id: 'md' + ++n, type, pos, rot: 0, yaw: o.yaw || 0, scale: o.scale || [1, 1, 1], props: o.props || {} });
  const F = 1.1; // field top
  add('ground_slab', [0, 0, 0], { scale: [6.5, 1, 5.5] });
  add('match_field', [0, 1, 0], { props: { width: 20, length: 32, style: 'turf' } });
  add('match_goal_red', [0, F, -16], { yaw: 0 }); add('match_goal_blue', [0, F, 16], { yaw: 180 });
  // boards around the pitch (gaps for the goals)
  const board = (x, z, sx, sz, c) => add('block', [x, F, z], { scale: [sx, 0.35, sz], props: { color: c, pattern: 'checker' } });
  for (const s of [-1, 1]) board(s * 10.4, 0, 0.15, 16.6, '#ffffff');
  for (const s of [-1, 1]) for (const e of [-1, 1]) board(e * 6.35, s * 16.4, 4.05, 0.15, s < 0 ? '#ff6b6b' : '#6aa1ff');
  add('start', [0, F, -5]);
  add('champ_soccer_ball', [0, F + 0.3, 0]);
  add('match_player', [0, F, -14.6], { props: { team: 'red', role: 'keeper', sport: 'auto' } });
  add('match_player', [-4, F, -9], { props: { team: 'red', role: 'defender', sport: 'auto' } });
  add('match_player', [0, F, 14.6], { yaw: 180, props: { team: 'blue', role: 'keeper', sport: 'auto' } });
  add('match_player', [4, F, 9], { yaw: 180, props: { team: 'blue', role: 'defender', sport: 'auto' } });
  add('match_player', [-3, F, 4], { yaw: 180, props: { team: 'blue', role: 'striker', sport: 'auto' } });
  add('match_referee', [11.6, 1, 0], { yaw: -90 });
  add('match_controller', [-14.5, 1, 0], { yaw: 90, props: { sport: 'soccer', teamSize: 3, time: 120, difficulty: 3 } });
  for (const z of [-9, 9]) add('champ_bleachers', [17, 1, z], { yaw: -90 });
  for (const z of [-9, 9]) add('champ_bleachers', [-18, 1, z], { yaw: 90 });
  for (const [x, z] of [[-22, -18], [22, -18], [-22, 18], [22, 18]]) add('tree', [x, 1, z]);
  add('flowers', [14, 1, -19]); add('flowers', [-14, 1, 19]);
  return { version: 1, name: 'Match Day: 3v3 Soccer Showdown', settings: { sky: 'day', killY: -20, timeLimit: 0, gravity: 1, match: { sport: 'soccer', teamSize: 3, time: 120 }, objectives: [], objectiveMode: 'all' }, parts: P };
}
let _race = null, _match = null;
export const raceShowcase = () => (_race ||= buildRaceShowcase());
export const matchShowcase = () => (_match ||= buildMatchShowcase());

export default [startGate, finishArch, rival, boostPad, itemBox, matchController, matchPlayer, referee, matchField,
  teamGoal('match_goal_red', 'Red Team Goal', 'red', 'box'), teamGoal('match_goal_blue', 'Blue Team Goal', 'blue', 'box'),
  teamGoal('match_hoop_red', 'Red Team Hoop', 'red', 'ring'), teamGoal('match_hoop_blue', 'Blue Team Hoop', 'blue', 'ring')].filter(Boolean);
