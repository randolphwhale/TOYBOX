// champ sports league: the in-world MINIGAME mode for the three league sports (Air Puck, Spot Kick, Stone Slide). Loaded lazily by
// a station part (league.js) when the player engages it; it takes over the view and the controls until the match ends or the
// player leaves (Esc, through the uiStack modal), like the table tennis minigame (src/minigames/pingpong).
//   const m = new SportsMode(station, ctx, {sport, tier: 'choose'|easy|medium|hard|pro, rivalName, target, ends, seed, hint,
//            title, sub, onExit({played, won, over, score, reason, tier})}); m.open()
// The match runs in the sport's own deterministic core (airpuck.js / spotkick.js / curling.js: rules, physics, rival AI tiers,
// all balance-tested by dev/qa/w4_champ_sports.mjs); this file only draws it on the station (station frame, its scale), moves a
// fixed camera hint, reads the input (keys or mouse, the player's own bindings) and drives the HUD (sports/hud.js).
import * as THREE from 'three';
import { openModal, requestLock, locked } from '../../../input/uiStack.js';
import { createPingPongInput } from '../../../minigames/pingpong/input.js';
import { SportsHud } from './hud.js';
import * as AP from './airpuck.js';
import * as SKc from './spotkick.js';
import * as CUc from './curling.js';
import { AP as APD, SK as SKD, CU as CUD, stoneMesh, figure } from './models.js';
import { C } from '../models.js';

const sound = (ctx, n, o) => { try { ctx?.audio?.play?.(n, o || {}); } catch (e) {} };
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const _v = new THREE.Vector3(), _w = new THREE.Vector3();
export const SPORT_INFO = {
  airpuck: { label: 'Air Puck', tiers: AP.TIERS, rules: (c) => `First to ${c.target} goals. Your mallet stays in your half, out of the crease.` },
  spotkick: { label: 'Spot Kick', tiers: SKc.TIERS, rules: () => 'Five penalties each, then sudden death. You kick and keep in turn.' },
  curling: { label: 'Stone Slide', tiers: CUc.TIERS, rules: (c) => `${c.ends} ends, 4 stones each. Nearest the button scores.` },
};
const TIER_IDS = ['easy', 'medium', 'hard', 'pro'];

export class SportsMode {
  constructor(station, ctx, cfg = {}) {
    this.station = station; this.ctx = ctx; this.cfg = { sport: 'airpuck', tier: 'medium', rivalName: 'Rival', target: 7, ends: 2, hint: 'auto', ...cfg };
    this.sport = SPORT_INFO[this.cfg.sport] ? this.cfg.sport : 'airpuck'; this.info = SPORT_INFO[this.sport];
    this.choose = this.cfg.tier === 'choose'; this.tier = TIER_IDS.includes(this.cfg.tier) ? this.cfg.tier : 'medium'; this.pickI = TIER_IDS.indexOf(this.tier);
    this.state = 'intro'; this.t = 0; this.closed = false; this.camPos = new THREE.Vector3(); this.camLook = new THREE.Vector3(); this.seedN = (cfg.seed ?? 1) | 0;
  }
  open() {
    const ctx = this.ctx, p = ctx.player; this.anchor = p?.pos ? p.pos.clone() : null;
    this.input = typeof window !== 'undefined' ? createPingPongInput() : null; this.hud = new SportsHud();
    const root = this.root = new THREE.Group(); root.name = 'champ_sport'; const s = this.station;
    root.position.copy(s.pos); root.rotation.y = s.yaw || 0; (ctx.root || ctx.scene)?.add(root); root.updateMatrixWorld(true);
    this.view = VIEWS[this.sport](this, ctx.kit);
    try { this.modal = openModal('champ_sport', { pointer: false, block: true, kind: 'minigame', back: () => this.exit('esc'), close: () => this.exit('closed', true) }); } catch (e) { this.modal = null; }
    this._cam(true); const rig = ctx.camera?.rig;
    try { if (rig?.pushHint) this.camHint = rig.pushHint({ mode: 'fixed', priority: 95, blend: 0.9, pos: this.camPos, target: this.camLook, fov: 55, guard: false, allowManual: 'none', seeThrough: 'never', source: 'champ_sport' }); } catch (e) { console.error('[champ sport camera]', e); }
    try { this.unsys = ctx.registerSystem?.({ update: (dt) => this.step(dt), frameUpdate: (dt) => this.frame(dt), dispose: () => this.exit('closed') }, { phase: 'post', name: 'champSport', pausable: false }); } catch (e) { this.unsys = null; }
    if (!this.choose) this._newGame();
    sound(ctx, 'whistle', { volume: 0.5 });
    return this;
  }
  _newGame() {
    const c = this.cfg, seed = (this.seedN = (this.seedN * 1103515245 + 12345) & 0x7fffffff) || 7;
    if (this.sport === 'airpuck') { this.game = new AP.AirPuckGame({ seed, target: c.target, firstServe: 'rival' }); this.game.setController('rival', new AP.AirPuckAI({ tier: this.tier })); this.mt = { tx: 0, tz: -0.7 }; }
    else if (this.sport === 'spotkick') { this.game = new SKc.SpotKickGame({ seed, first: seed % 2 ? 'player' : 'rival' }); this.game.setController('rival', new SKc.SpotKickAI({ tier: this.tier })); }
    else { this.game = new CUc.CurlingGame({ seed, ends: c.ends, stones: 4, hammer: 'player' }); this.game.setController('rival', new CUc.CurlingAI({ tier: this.tier })); }
    this.game.on((type, d) => this._event(type, d)); this.state = 'play'; this.endT = 0; this.view.reset?.();
    this.hud?.card(null);
  }
  exit(reason = 'esc', fromStack = false) {
    if (this.closed) return; this.closed = true; const ctx = this.ctx, g = this.game;
    try { if (!fromStack) this.modal?.close(); } catch (e) {}
    try { const rig = ctx.camera?.rig; if (rig?.popHint && this.camHint) rig.popHint(this.camHint, 0.7); } catch (e) {}
    try { this.unsys?.(); } catch (e) {}
    const p = ctx.player; try { p?.release?.('champ_sport'); } catch (e) {} if (p?.object3D) p.object3D.visible = true;
    this.root?.parent?.remove(this.root); this.root?.traverse?.((o) => { if (!o.geometry?.userData?.shared) o.geometry?.dispose?.(); });
    try { this.hud?.dispose(); } catch (e) {} try { this.input?.dispose(); } catch (e) {}
    const over = !!(g && g.state === 'over'); const res = { reason, played: !!g, over, won: over && g.winner === 'player', score: g ? { ...g.score } : null, tier: this.tier, sport: this.sport };
    try { this.cfg.onExit?.(res); } catch (e) { console.error(e); }
  }
  step(dt) {
    if (this.closed) return; this.t += dt; const p = this.ctx.player;
    if (p?.hold && this.anchor && !p.isHeldBy?.('champ_sport')) p.hold('champ_sport', { hide: true, pos: this.anchor });
    if (this.game && this.state === 'play') this.game.update(dt);
  }
  frame(dt) {
    if (this.closed) return; const f = this.input?.frame() || null, g = this.game;
    if (f && (f.lmb || f.rmb) && !locked()) { try { requestLock(); } catch (e) {} }
    if (this.state === 'intro') this._intro(f);
    else if (this.state === 'end') { if (f?.confirm && this.t - this.endAt > 0.8) this.exit('done'); }
    else if (g && f) this.view.input(f, dt);
    if (g?.state === 'over' && this.state === 'play') { this.endT += dt; if (this.endT > 1.6) this._showEnd(); }
    if (g) this.view.draw(dt);
    this._cam(false, dt); this._hud(dt); this.hud?.frame(dt);
  }
  _intro(f) {
    const opts = TIER_IDS.map((k) => this.info.tiers[k].label);
    if (f?.leftE) this.pickI = (this.pickI + opts.length - 1) % opts.length; if (f?.rightE) this.pickI = (this.pickI + 1) % opts.length;
    this.hud?.card({ title: this.info.label.toUpperCase(), sub: `vs ${this.cfg.rivalName} · ${this.info.rules(this.cfg)}`, pick: { options: opts, index: this.pickI }, lines: ['{left} {right} choose the rival\'s level', ...this.view.help()], choices: ['{attack} Play', 'Esc Leave'] });
    if (f?.confirm) { this.tier = TIER_IDS[this.pickI]; this._newGame(); }
  }
  _showEnd() {
    const g = this.game, won = g.winner === 'player'; this.state = 'end'; this.endAt = this.t;
    this.hud?.card({ title: won ? 'YOU WIN!' : `${String(this.cfg.rivalName).toUpperCase()} WINS`, sub: `${g.score.player} - ${g.score.rival}  ·  ${this.info.label} vs ${this.info.tiers[this.tier].label}`, lines: this.view.stats(), choices: ['{attack} Continue'] });
    sound(this.ctx, won ? 'cheer' : 'whistle'); if (won) { try { this.ctx.particles?.burst?.('confetti', this.root.localToWorld(_v.set(0, 2, 0)), { count: 70 }); } catch (e) {} }
  }
  _event(type, d) { this.view.event?.(type, d); }
  _cam(snap, dt = 0) {
    if (!this.root || !this.view) return; const c = this.view.camera(); if (!c) return;
    const want = this.root.localToWorld(_v.set(...c.pos)), look = this.root.localToWorld(_w.set(...c.look));
    const k = snap ? 1 : 1 - Math.exp(-dt * (c.rate || 4)); this.camPos.lerp(want, k); this.camLook.lerp(look, k); if (snap) { this.camPos.copy(want); this.camLook.copy(look); }
  }
  _hud() { if (!this.hud || !this.game) { this.hud?.hints(['Esc leave']); return; } const g = this.game; const b = this.view.board(); this.hud.board({ you: 'YOU', rival: String(this.cfg.rivalName).slice(0, 16), mine: g.score.player, theirs: g.score.rival, title: this.cfg.title || this.info.label, mid: this.cfg.sub || this.info.tiers[this.tier].label, ...b }); this.hud.meter(this.view.meter?.() || null); this.hud.hints(this.state === 'play' ? [...this.view.hints(), 'Esc leave'] : []); }
  showHint() { const h = this.cfg.hint; return h === 'on' || (h !== 'off' && this.tier === 'easy'); }
}

// ======================================================================================================================== views
const mk = (kit, geo, c, o) => (kit?.mesh ? kit.mesh(geo, c, o) : new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: c, ...(o || {}) })));
const glowMat = (c, op = 0.85) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: op, depthWrite: false, side: THREE.DoubleSide });
const VIEWS = {
  // -------------------------------------------------------------------------------------------------------------- Air Puck
  airpuck(M, kit) {
    const k = APD.k, top = APD.top, T = AP.TABLE, root = M.root;
    const puck = mk(kit, new THREE.CylinderGeometry(T.PR * k, T.PR * k, 0.07, 24), C.black); root.add(puck);
    const prim = mk(kit, new THREE.TorusGeometry(T.PR * k * 0.8, 0.012, 6, 24).rotateX(Math.PI / 2), C.gold); puck.add(prim); prim.position.y = 0.036;
    const mallet = (c) => { const g = new THREE.Group(); const base = mk(kit, new THREE.CylinderGeometry(T.MR * k, T.MR * k * 1.05, 0.08, 28), c); base.position.y = 0.04; g.add(base); const knob = mk(kit, new THREE.CylinderGeometry(T.MR * k * 0.35, T.MR * k * 0.45, 0.2, 16), c); knob.position.y = 0.18; g.add(knob); const ball = mk(kit, new THREE.SphereGeometry(T.MR * k * 0.4, 12, 8), C.chalk); ball.position.y = 0.3; g.add(ball); root.add(g); return g; };
    const mP = mallet(C.track), mR = mallet(C.foam);
    const dots = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(30 * 3), 3)), new THREE.PointsMaterial({ color: 0xffe14d, size: 0.09, transparent: true, opacity: 0.8, depthWrite: false })); dots.frustumCulled = false; root.add(dots);
    const flash = new THREE.Mesh(new THREE.RingGeometry(0.7, 1, 24).rotateX(-Math.PI / 2), glowMat(0xfff1b0, 0)); flash.visible = false; root.add(flash); let flashT = 0;
    const L = (x, y, z, o) => o.position.set(x * k, top + y, z * k);
    return {
      help: () => ['{left} {right} {up} {down} move your mallet (or the mouse)', 'Hit the puck into the far slot. Banks off the rails count!'],
      hints: () => ['{left} {right} {up} {down} or mouse: move', 'hit through the puck to shoot'],
      input(f) {
        const g = M.game, P = g.paddle.player;
        if (f.scheme === 'mouse') { P.cap = AP.HUMAN.mouse; M.mt.tx = clamp(M.mt.tx - f.dx * 0.0022, -0.6, 0.6); M.mt.tz = clamp(M.mt.tz - f.dy * 0.0022, -1, 0); P.inp = { mode: 'mouse', tx: M.mt.tx, tz: M.mt.tz }; }
        else { P.cap = AP.HUMAN.keys; P.inp = { mode: 'keys', mx: -f.moveX, mz: (f.up ? 1 : 0) - (f.down ? 1 : 0) }; M.mt.tx = P.x; M.mt.tz = P.z; }
      },
      draw(dt) {
        const g = M.game, p = g.puck; L(p.x, 0.035, p.z, puck); puck.visible = g.state !== 'point' || g.stateT < 0.25;
        L(g.paddle.player.x, 0, g.paddle.player.z, mP); L(g.paddle.rival.x, 0, g.paddle.rival.z, mR);
        const show = M.showHint() && g.state === 'play' && p.vz < -0.3; dots.visible = show;
        if (show) { const a = dots.geometry.attributes.position; let { x, z, vx, vz } = p; const xr = T.W / 2 - T.PR; for (let i = 0; i < 30; i++) { for (let j = 0; j < 4; j++) { x += vx / 120; z += vz / 120; if (x > xr) { x = 2 * xr - x; vx = -vx; } else if (x < -xr) { x = -2 * xr - x; vx = -vx; } } a.setXYZ(i, x * k, top + 0.03, Math.max(z, -T.L / 2) * k); } a.needsUpdate = true; }
        if (flashT > 0) { flashT -= dt; flash.visible = true; flash.material.opacity = flashT * 1.5; flash.scale.setScalar(0.2 + (0.6 - flashT)); } else flash.visible = false;
      },
      event(type, d) {
        const ctx = M.ctx;
        if (type === 'hit') { sound(ctx, 'clang', { pitch: 1.6 + Math.min(0.6, d.speed * 0.1), volume: 0.4 + Math.min(0.5, d.speed * 0.1) }); flashT = 0.35; L(d.x, 0.02, d.z, flash); }
        else if (type === 'wall') sound(ctx, 'bonk', { pitch: 2, volume: 0.25 });
        else if (type === 'goal') { const me = d.side === 'player'; M.hud?.banner(me ? 'GOAL!' : 'CONCEDED', `${d.score.player} - ${d.score.rival}`, d.side, 1.3); sound(ctx, me ? 'coin' : 'whistle', { volume: 0.6 }); }
        else if (type === 'foul') M.hud?.banner('POSSESSION', 'five seconds idle: the puck changes sides', '', 1.4);
      },
      camera() { const g = M.game, P = g?.paddle.player; const x = P ? P.x * 0.3 : 0; return { pos: [x * k, top + 3.6, -T.L / 2 * k - 2.4], look: [x * k * 0.5, top, 0.35 * k], rate: 3 }; },
      board: () => ({ extra: `first to ${M.game.target}` }),
      stats() { const s = M.game.stats; return [`Shots: ${s.shots.player} (rival ${s.shots.rival})`, `Saves: ${s.saves.player}`, `Longest rally: ${s.longest} touches`]; },
    };
  },
  // -------------------------------------------------------------------------------------------------------------- Spot Kick
  spotkick(M, kit) {
    const k = SKD.k, GW = SKD.GW * k, GH = SKD.GH * k, Z = SKD.DIST * k, root = M.root;
    const gx = (x) => -x * GW / 2, gy = (y) => y * GH; // goal frame (as seen by the kicker: +x right) -> local
    const ball = mk(kit, new THREE.SphereGeometry(0.16, 18, 12), C.chalk); ball.add(mk(kit, new THREE.TorusGeometry(0.162, 0.015, 6, 20), C.black)); root.add(ball);
    const keeper = figure(kit, 1.5, C.lime, C.black, { gloves: C.orange }); root.add(keeper); keeper.rotation.y = Math.PI; // faces the spot
    const kicker = figure(kit, 1.4, C.track, C.gold); root.add(kicker);
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.2, 0.28, 24), glowMat(0xffe14d, 0.9)); root.add(ring);
    const cross = new THREE.Mesh(new THREE.CircleGeometry(0.05, 10), glowMat(0xffe14d, 0.9)); ring.add(cross);
    let ballT = 0, keepTilt = 0;
    return {
      help: () => ['Kicking: {left} {right} {up} {down} aim, {attack} run up, {attack} again on the green to strike', 'Keeping: read the run-up, hold a direction ({up} = high) and {attack} to dive'],
      hints() { const g = M.game; if (g.kicker === 'player') return g.state === 'aim' ? ['{left} {right} {up} {down} aim the ring', '{attack} run up'] : g.state === 'runup' ? ['{attack} strike on the green!'] : []; return g.state === 'aim' || g.state === 'runup' || g.state === 'flight' ? ['watch the run-up lean', 'hold {left} / {right} (+ {up} high) and {attack} dive', '{attack} alone: stand tall'] : []; },
      input(f, dt) {
        const g = M.game;
        if (g.kicker === 'player') { if (f.scheme === 'mouse') g.aimTo(g.k.aimX + f.dx * 0.004, g.k.aimY - f.dy * 0.004, dt); else g.aim(f.moveX, (f.up ? 1 : 0) - (f.down ? 1 : 0), dt); if (f.hit) g.press('player'); }
        else if (f.hit) g.dive('player', -f.moveX, f.up); // you face the kicker: your right is the kicker's left
      },
      draw(dt) {
        const g = M.game, K = g.k, kp = K.keeper;
        keeper.position.set(gx(kp.x), Math.max(0, (kp.y - 0.45) * GH * 0.5), Z - 0.3); keepTilt += ((kp.commitT >= 0 && kp.commit ? -kp.commit * 1.1 : 0) - keepTilt) * Math.min(1, dt * 10); keeper.rotation.z = keepTilt; const arms = keeper.getObjectByName('arms'); if (arms) arms.rotation.z = kp.high ? 0 : 0;
        const run = g.state === 'runup' ? clamp(K.runT / 0.25, 0, 1) : g.state === 'aim' ? 0 : 1; kicker.position.set(-1.2 + run * 1.0 + K.lean * 0.25 * run, 0, -2.2 + run * 1.9); kicker.rotation.y = 0.5 - run * 0.5 + K.lean * 0.35 * run; kicker.visible = g.kicker === 'rival' || g.state !== 'result';
        if (K.ball) { ballT = Math.min(1, K.flight / K.ball.T); const b = K.ball, q = g.state === 'result' ? 1 : ballT; ball.position.set(gx(b.x) * q, gy(b.y) * q + Math.sin(q * Math.PI) * 0.4, Z * q); if (g.state === 'result' && K.result === 'goal') ball.position.z = Z + 0.8; } else ball.position.set(0, 0, 0);
        ring.visible = g.kicker === 'player' && (g.state === 'aim' || g.state === 'runup'); ring.position.set(gx(K.aimX), gy(K.aimY), Z + 0.05); ring.rotation.y = Math.PI;
      },
      event(type, d) {
        const ctx = M.ctx, g = M.game;
        if (type === 'strike') sound(ctx, 'kick', { pitch: 0.8 + d.power * 0.4 });
        else if (type === 'dive' && d.side === 'player' && d.early) M.hud?.banner('EARLY!', 'a sharp kicker can switch now', '', 0.8);
        else if (type === 'result') {
          const me = d.kicker === 'player', T = { goal: me ? 'GOAL!' : 'GOAL', save: me ? 'SAVED' : 'SAVE!', miss: 'WIDE!', post: 'POST!' }[d.res] || '';
          const good = (d.res === 'goal') === me; M.hud?.banner(T, `${d.score.player} - ${d.score.rival}` + (d.read && d.res === 'save' && me ? ' · the keeper read your run-up' : ''), good ? 'player' : 'rival', 1.4); sound(ctx, good ? 'coin' : 'whistle', { volume: 0.6 }); void g;
        } else if (type === 'kick') M.hud?.banner(d.kicker === 'player' ? 'YOUR KICK' : 'YOU KEEP', d.sudden ? 'sudden death' : `kick ${d.n} of 5`, '', 1.0);
      },
      camera() { const g = M.game; if (!g) return { pos: [0, 2, -4], look: [0, 1, Z] }; if (g.kicker === 'player') return { pos: [0, 1.7, -3.4], look: [gx(g.k.aimX) * 0.3, 1.0, Z], rate: 4 }; return { pos: [0, 1.6, Z + 3.4], look: [0, 0.8, 0], rate: 4 }; },
      meter() { const g = M.game; if (g.kicker !== 'player' || g.state !== 'runup') return null; return { show: true, label: 'POWER', value: SKc.needle(Math.max(0, g.k.runT - 0.25)), zone: [0.7, 0.85], hot: 0.88 }; },
      board() { const g = M.game; const marks = (s) => g.log.filter((l) => l.kicker === s).map((l) => (l.res === 'goal' ? '●' : '○')).join(''); return { mineSub: marks('player'), theirSub: marks('rival'), extra: g.kicker === 'player' ? 'you kick' : 'you keep' }; },
      stats() { const g = M.game, L = g.log; const n = (s, r) => L.filter((l) => l.kicker === s && l.res === r).length; return [`Your kicks: ${n('player', 'goal')} scored, ${n('player', 'save')} saved, ${n('player', 'miss') + n('player', 'post')} missed`, `Your saves: ${n('rival', 'save')} of ${L.filter((l) => l.kicker === 'rival').length}`]; },
    };
  },
  // -------------------------------------------------------------------------------------------------------------- Stone Slide
  curling(M, kit) {
    const k = CUD.k, root = M.root, r = CUD.R * k; const pool = { player: [], rival: [] };
    const stoneFor = (s) => { const list = pool[s.team]; let m = list.find((o) => o.userData.s === s); if (!m) { m = list.find((o) => !o.userData.s) || null; if (!m) { m = stoneMesh(kit, r, s.team); root.add(m); list.push(m); } m.userData.s = s; } return m; };
    const sweepers = [figure(kit, 0.9, C.track, C.gold), figure(kit, 0.9, C.track, C.gold)]; for (const s of sweepers) { s.visible = false; root.add(s); }
    const aimLine = new THREE.Mesh(new THREE.PlaneGeometry(0.04, 1).rotateX(-Math.PI / 2), glowMat(0xffe14d, 0.7)); root.add(aimLine);
    const curlArrow = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.3, 3).rotateX(Math.PI / 2), glowMat(0xffe14d, 0.9)); root.add(curlArrow);
    const dots = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(80 * 3), 3)), new THREE.PointsMaterial({ color: 0x7dff6a, size: 0.1, transparent: true, opacity: 0.85, depthWrite: false })); dots.frustumCulled = false; root.add(dots);
    let prevT = -1, sweepT = 0;
    return {
      reset() { for (const t of ['player', 'rival']) for (const m of pool[t]) { m.userData.s = null; m.visible = false; } },
      help: () => ['{left} {right} aim, {up} / {down} pick the curl, {attack} then {attack} on the needle for the weight', 'While it slides: HOLD {jump} to sweep (further and straighter)'],
      hints() { const g = M.game; if (g.thrower !== 'player' && g.state !== 'slide') return ['the rival is throwing']; if (g.state === 'aim') return ['{left} {right} aim', `{up} {down} curl: ${g.shot.spin > 0 ? 'left' : 'right'}`, '{attack} weight']; if (g.state === 'weight') return ['{attack} release on the needle']; if (g.state === 'slide' && g.shot.stone?.team === 'player') return ['HOLD {jump} sweep']; return []; },
      input(f, dt) {
        const g = M.game; if (g.thrower === 'player') { g.aim(-f.moveX, dt); if (f.up) g.setSpin(-1); if (f.down) g.setSpin(1); if (f.hit) g.press('player'); }
        g.sweep('player', !!(f.smash || f.lmb));
      },
      draw(dt) {
        const g = M.game; const tz = (z) => z * k;
        for (const t of ['player', 'rival']) for (const m of pool[t]) { if (m.userData.s && !g.stones.includes(m.userData.s)) { m.userData.s = null; } m.visible = false; }
        for (const s of g.stones) { const m = stoneFor(s); m.visible = s.live; m.position.set(s.x * k, 0.01, tz(s.z)); if (s.moving && s.spin) m.rotation.y += s.spin * dt * 1.5; }
        const aiming = g.state === 'aim' && g.thrower === 'player'; aimLine.visible = curlArrow.visible = aiming;
        if (aiming) { const a = g.shot.angle, len = tz(CUD.TEE + 2); aimLine.scale.z = len; aimLine.position.set(Math.sin(a) * len / 2, 0.02, Math.cos(a) * len / 2); aimLine.rotation.y = a; curlArrow.position.set(Math.sin(a) * 3, 0.15, 3); curlArrow.rotation.y = a + (g.shot.spin > 0 ? 0.9 : -0.9); }
        const hint = aiming && M.showHint(); dots.visible = hint;
        if (hint && g.t - prevT > 0.1) { prevT = g.t; const pts = g.preview(g.shot.angle, g.shot.spin, 0.42); const a = dots.geometry.attributes.position; for (let i = 0; i < 80; i++) { const p = pts[Math.min(pts.length - 1, Math.floor(i * pts.length / 80))]; a.setXYZ(i, p[0] * k, 0.05, tz(p[1])); } a.needsUpdate = true; }
        const st = g.shot.stone, sweeping = g.state === 'slide' && st?.moving && g.shot.sweep > 0; sweepT += dt;
        sweepers.forEach((s, i) => { s.visible = !!(g.state === 'slide' && st?.moving && st.z < CUD.TEE); if (s.visible) { s.position.set(st.x * k + (i ? 0.45 : -0.45), 0, tz(st.z) + 0.5 + (sweeping ? Math.sin(sweepT * 18 + i * 3) * 0.08 : 0)); s.rotation.y = Math.PI + (i ? -0.5 : 0.5); } });
      },
      event(type, d) {
        const ctx = M.ctx;
        if (type === 'release') sound(ctx, 'whoosh', { pitch: 0.6, volume: 0.5 });
        else if (type === 'settle') { if (d.out === 'hog') M.hud?.banner('HOGGED', 'it did not pass the red line', '', 1.1); else if (d.inHouse) sound(ctx, 'blip', { pitch: 1.4 }); }
        else if (type === 'endScore') { M.hud?.banner(d.team ? (d.team === 'player' ? `+${d.pts} FOR YOU` : `+${d.pts} RIVAL`) : 'BLANK END', `end ${d.end}: ${d.score.player} - ${d.score.rival}`, d.team || '', 2); sound(ctx, d.team === 'player' ? 'coin' : 'whistle', { volume: 0.6 }); }
        else if (type === 'end') M.hud?.banner(`END ${d.end}`, d.hammer === 'player' ? 'you have the hammer (last stone)' : 'the rival has the hammer', '', 1.4);
      },
      camera() {
        const g = M.game, st = g?.shot?.stone;
        if (g?.state === 'slide' && st && st.z < CUD.HOG - 2) return { pos: [st.x * k, 1.6, st.z * k - 3.2], look: [st.x * k, 0.2, st.z * k + 4], rate: 6 };
        if (g && (g.state === 'slide' || g.state === 'settled' || g.state === 'endScore')) return { pos: [0, 6.5, CUD.TEE * k - 4.2], look: [0, 0, CUD.TEE * k], rate: 3 };
        return { pos: [0, 2.3, -2.6], look: [0, 0, CUD.TEE * k], rate: 3 };
      },
      meter() { const g = M.game; if (g.thrower !== 'player' || g.state !== 'weight') return null; return { show: true, label: 'WEIGHT  (guard · draw · take-out)', value: CUc.needle(Math.max(0, g.shot.needleT - 0.15)), zone: [0.36, 0.5], hot: 0.8 }; },
      board() { const g = M.game; return { extra: `end ${g.end} of ${g.ends} · stones ${g.perSide - g.thrown.player} / ${g.perSide - g.thrown.rival}`, mineSub: g.hammer === 'player' ? 'hammer' : '', theirSub: g.hammer === 'rival' ? 'hammer' : '' }; },
      stats() { const s = M.game.stats; return [`Stones in the house that scored: ${s.inHouse.player}`, `Take-outs: ${s.takeouts.player}`, `Hogged: ${s.hogged.player}`]; },
    };
  },
};
