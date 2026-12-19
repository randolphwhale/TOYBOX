// fx_pingpong: the in-world table-tennis MINIGAME mode. A Table Tennis court (systems/volley.js) opens it when the player
// engages the table; it takes over the view and the controls until the player leaves (Esc, through the uiStack modal).
//   const m = new PingPongMode(court, ctx, cfg); m.open();   court.update -> m.step(dt) (match time), hub.frameUpdate -> m.frame(dt)
//   cfg: {difficulty: 'choose'|easy|medium|hard|pro, personality, points, bestOf, pace: slow|normal|fast, hint: auto|on|off,
//         rivalName, onPoint(side), onExit({played, won, games, score})}
// View: the match (physics/rules in real units, game.js) is drawn onto the court's own toy table (non-uniform scale: the toy
// table's length / width); a fixed camera hint (rig.pushHint, mode 'fixed', guard off, live Vector3 pos) sits low behind the
// player's paddle and follows it a little, so the table fills the screen. The hero is held hidden at the near end
// (player.hold('pingpong', {hide}) / release); the court's rival AI body stands behind the rival paddle.
// Feedback: ball shadow (table / floor), spin-coloured trail and seam (orange topspin, blue backspin), bounce rings, hit-quality
// flash, rally counter, scoreboard (games, points, serve dot, deuce / game / match point), point calls; on Easy (or hint: on)
// the ball's path to your paddle and the meeting point are drawn.
import * as THREE from 'three';
import { openModal, requestLock, locked } from '../../input/uiStack.js';
import { TABLE, BALL, DT, simulate, topspinOf } from './physics.js';
import { PingPongGame, PACE, HUMAN, toSide } from './game.js';
import { PingPongAI, TIERS, TIER_IDS, PERSONALITIES } from './ai.js';
import { createPingPongInput } from './input.js';
import { PingPongHud } from '../../ui/minigames/pingpong_hud.js';

const sound = (ctx, n, o) => { try { ctx?.audio?.play?.(n, o || {}); } catch (e) {} };
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _q = new THREE.Quaternion(), _ax = new THREE.Vector3();
const MOUSE_SENS = 0.0026; // match metres per pixel
const KIND_NAME = { drive: 'drive', loop: 'topspin', smash: 'smash', push: 'push', block: 'block', drop: 'drop shot', lob: 'lob', long: 'long serve', short: 'short serve', fast: 'fast serve' };
const WHY_SUB = { 'OUT!': 'it missed the table', 'NET!': 'into the net', 'FAULT!': '', 'ACE!': 'unreturned serve', 'WINNER!': '', 'VOLLEY!': 'hit before it bounced', 'DOUBLE HIT': '', 'DEAD BALL': '' };

export class PingPongMode {
  constructor(court, ctx, cfg = {}) {
    this.court = court; this.ctx = ctx;
    this.cfg = { difficulty: 'medium', personality: 'allround', points: 11, bestOf: 3, pace: 'normal', hint: 'auto', rivalName: 'Rival', ...cfg };
    this.tier = TIERS[this.cfg.difficulty] ? this.cfg.difficulty : 'medium';
    this.choose = this.cfg.difficulty === 'choose'; this.pickI = TIER_IDS.indexOf(this.tier);
    this.state = 'intro'; this.t = 0; this.game = null; this.closed = false; this.anchor = null; this.hold = 0; this.flashT = 0; this.trail = []; this.marks = []; this.hintT = 0;
    this.camPos = new THREE.Vector3(); this.camLook = new THREE.Vector3(); this.camHint = 0; this.camObj = null; this.lastHitLabel = null;
  }
  // ---------------------------------------------------------------- lifecycle
  open() {
    const ctx = this.ctx, c = this.court, p = ctx.player;
    c.frame?.();
    this.D = c.D; this.kL = this.D.halfLen / TABLE.halfL; this.kW = this.D.halfW / TABLE.halfW; this.kY = this.kL;
    this.anchor = p?.pos ? p.pos.clone() : null;
    this.input = typeof window !== 'undefined' ? createPingPongInput() : null;
    this.hud = new PingPongHud();
    this._build();
    try { this.modal = openModal('pingpong', { pointer: false, block: true, kind: 'minigame', back: () => this.exit('esc'), close: () => this.exit('closed', true) }); } catch (e) { this.modal = null; }
    // camera: our own fixed shot (live pos / target vectors), blended in
    this._camTarget(true);
    const rig = ctx.camera?.rig || null;
    try {
      if (rig?.pushHint) {
        // a Vector3 pos is kept by reference by the rig (F-INT2: live hint pos), so moving camPos moves the shot
        this.camHint = rig.pushHint({ mode: 'fixed', priority: 95, blend: 0.9, pos: this.camPos, target: this.camLook, fov: 58, guard: false, allowManual: 'none', seeThrough: 'never', source: 'pingpong' });
      } else if (ctx.camera?.hint) this.camHint = ctx.camera.hint({ mode: 'fixed', priority: 95, blend: 0.9, pos: [this.camPos.x, this.camPos.y, this.camPos.z], target: this.camLook, fov: 54, guard: false });
    } catch (e) { console.error('[pingpong camera]', e); }
    // the world ball sits this out
    const wb = c.ball; if (wb) { this._wb = { b: wb, vis: wb.object3D?.visible }; if (wb.object3D) wb.object3D.visible = false; }
    for (const a of c.aisHere || []) { const r = a.rig?.armR?.getObjectByName('racket'); if (r) r.visible = false; }
    if (!this.choose) this._newGame(); else this.state = 'intro';
    sound(ctx, 'whistle', { volume: 0.5 });
    return this;
  }
  _newGame() {
    const cfg = this.cfg;
    this.game = new PingPongGame({ points: cfg.points, bestOf: cfg.bestOf, winBy2: cfg.winBy2 !== false, pace: PACE[cfg.pace] || PACE.normal, firstServer: Math.random() < 0.5 ? 'player' : 'rival', seed: (Math.random() * 2 ** 31) | 0 });
    const g = this.game; g.paddles.player.mode = this.input?.scheme === 'mouse' ? 'mouse' : 'keys';
    this.ai = new PingPongAI({ tier: this.tier, personality: cfg.personality }); g.setController('rival', this.ai);
    this.stats = { perfect: 0, hits: 0, longest: 0, winners: 0 };
    g.on((type, d) => this._event(type, d));
    this.state = this.choose && !this._picked ? 'intro' : 'ready'; this.readyT = 0;
    if (this.state === 'ready') g.start();
  }
  exit(reason = 'esc', fromStack = false) {
    if (this.closed) return; this.closed = true;
    const ctx = this.ctx, c = this.court, g = this.game;
    try { if (!fromStack) this.modal?.close(); } catch (e) {}
    try { const rig = ctx.camera?.rig; if (rig?.popHint && this.camHint) rig.popHint(this.camHint, 0.7); else if (this.camHint) ctx.camera?.clearHint?.(this.camHint); } catch (e) {}
    const p = ctx.player; if (p?.release) p.release('pingpong'); if (p?.object3D) p.object3D.visible = true;
    if (this._wb?.b?.object3D) this._wb.b.object3D.visible = this._wb.vis !== false;
    for (const a of c.aisHere || []) { const r = a.rig?.armR?.getObjectByName('racket'); if (r) r.visible = true; }
    this.root?.parent?.remove(this.root); this.root?.traverse?.((o) => { o.geometry?.dispose?.(); });
    try { this.hud?.dispose(); } catch (e) {} try { this.input?.dispose(); } catch (e) {}
    const res = { reason, played: !!(g && g.stats.points.length), won: !!(g?.score.over && g.score.winner === 'player'), over: !!g?.score.over, games: g ? { ...g.score.games } : null, history: g ? g.score.history.slice() : [] };
    try { this.cfg.onExit?.(res); } catch (e) { console.error(e); }
  }
  // ---------------------------------------------------------------- per substep (match time is paced inside the game)
  step(dt) {
    if (this.closed) return;
    this.t += dt;
    this._holdHero();
    const g = this.game;
    if (g && (this.state === 'play' || this.state === 'ready')) g.update(dt);
    this._camTarget(false, dt);
    this._rivalBody(dt);
  }
  _holdHero() {
    const p = this.ctx.player; if (!p?.pos || !this.anchor || p.dead) return;
    // held by the minigame through the player's hold API (frozen, hidden, no footstep FX); released in exit()
    if (p.hold) { if (!p.isHeldBy?.('pingpong')) p.hold('pingpong', { hide: true, pos: this.anchor }); return; }
    // (older controller without hold(): written every substep, PlayerController treats it as 'held')
    this.hold ^= 1; p.pos.set(this.anchor.x, this.anchor.y + this.hold * 2e-4, this.anchor.z); p.vel?.set?.(0, 0, 0);
    if (p.object3D) p.object3D.visible = false;
  }
  // ---------------------------------------------------------------- per render frame: input, view, HUD
  frame(dt) {
    if (this.closed) return;
    const f = this.input?.frame() || null, g = this.game;
    if (f && (f.lmb || f.rmb) && !locked()) { try { requestLock(); } catch (e) {} }
    if (this.state === 'intro') { this._intro(f); }
    else if (this.state === 'end') { this._endInput(f); }
    else if (g && f) this._play(f, dt);
    if (this.state === 'ready' && g && g.state !== 'idle') this.state = 'play';
    if (g?.state === 'over' && this.state === 'play') { this.endT = (this.endT || 0) + dt; if (this.endT > 1.4) this._showEnd(); }
    this._view(dt); this._hudFrame(dt);
  }
  _intro(f) {
    const opts = TIER_IDS.map((k) => TIERS[k].label);
    if (f?.leftE) this.pickI = (this.pickI + opts.length - 1) % opts.length;
    if (f?.rightE) this.pickI = (this.pickI + 1) % opts.length;
    this.hud?.card({ title: 'TABLE TENNIS', sub: `vs ${this.cfg.rivalName} · ${PERSONALITIES[this.cfg.personality]?.label || ''} · to ${this.cfg.points}, best of ${this.cfg.bestOf}`,
      pick: { options: opts, index: this.pickI }, lines: ['{left} {right} choose the rival\'s level', ...controlLines('both')], choices: ['{attack} Play', 'Esc Leave'] });
    if (f?.confirm) { this.tier = TIER_IDS[this.pickI]; this._picked = true; this.hud?.card(null); this._newGame(); }
  }
  _endInput(f) {
    if (f?.confirm && this.t - this.endAt > 0.6) { this.hud?.card(null); this.endT = 0; this._newGame(); }
  }
  _showEnd() {
    const g = this.game, won = g.score.winner === 'player'; this.state = 'end'; this.endAt = this.t;
    const hist = g.score.history.map((h) => `${h.player}-${h.rival}`).join(', ');
    this.hud?.card({ title: won ? 'YOU WIN!' : `${this.cfg.rivalName.toUpperCase()} WINS`, sub: `${g.score.games.player} - ${g.score.games.rival}` + (g.score.bestOf > 1 ? `  (${hist})` : `  (${hist})`),
      lines: [`Longest rally: ${this.stats.longest} shots`, `Perfect hits: ${this.stats.perfect} of ${this.stats.hits}`, `Winners: ${this.stats.winners}`, `Rival: ${TIERS[this.tier].label}`], choices: ['{attack} Rematch', 'Esc Leave'] });
    sound(this.ctx, won ? 'cheer' : 'whistle');
    if (won) { try { this.ctx.particles?.burst?.('confetti', this._world(0, 0.6, 0, new THREE.Vector3()), { count: 80 }); } catch (e) {} }
    try { this.cfg.onMatch?.({ won, games: { ...g.score.games } }); } catch (e) {}
  }
  _play(f, dt) {
    const g = this.game, P = g.paddles.player;
    const scheme = f.scheme; P.mode = scheme === 'mouse' ? 'mouse' : 'keys'; P.reach = P.mode === 'mouse' ? HUMAN.reachMouse : HUMAN.reachKeys;
    // right = -x in the match frame
    if (P.mode === 'mouse') {
      P.tx = clamp(P.tx - f.dx * MOUSE_SENS, -1.5, 1.5); P.ty = clamp(P.ty - f.dy * MOUSE_SENS, -0.1, 0.9);
      P.mods = { top: f.up, back: f.down, smash: f.lmb || f.smash, drop: f.rmb || f.drop };
    } else {
      P.moveX = -f.moveX; P.tx = P.x; P.ty = P.y;
      P.mods = { top: f.up, back: f.down, smash: f.smash, drop: f.drop, aim: f.moveX };
    }
    if (f.hit) g.press('player', { ...P.mods, kind: g.state === 'serve' || g.state === 'toss' ? undefined : undefined });
  }
  // ---------------------------------------------------------------- events -> feedback
  _event(type, d) {
    const ctx = this.ctx, g = this.game;
    if (type === 'hit') {
      const pos = this._world(g.ball.p.x, g.ball.p.y, g.ball.p.z, new THREE.Vector3());
      sound(ctx, 'clang', { pos, pitch: 2.1 + Math.random() * 0.2 + (d.kind === 'smash' ? -0.4 : 0), volume: d.kind === 'smash' ? 0.9 : 0.6 });
      if (d.side === 'player') {
        this.stats.hits++; if (d.label === 'PERFECT') this.stats.perfect++;
        this.hud?.flash(d.label, KIND_NAME[d.kind] || d.kind);
        if (d.kind === 'smash') { try { ctx.camera?.shake?.(0.08, 120); } catch (e) {} }
      }
      this.pop = { t: 0.25, pos: pos.clone(), big: d.kind === 'smash' }; // a small contact flash (world particles are sized for the hero, too big this close)
      this.stats.longest = Math.max(this.stats.longest, d.shots || 0);
    } else if (type === 'bounce') {
      sound(ctx, 'bounce', { pitch: 2.4, volume: 0.35 }); this._mark(d.x, d.z);
    } else if (type === 'net') sound(ctx, 'bonk', { pitch: 1.7, volume: 0.5 });
    else if (type === 'whiff' && d.side === 'player') this.hud?.flash('LATE', 'too late');
    else if (type === 'miss' && d.side === 'player') this.hud?.flash('MISS', '');
    else if (type === 'point') {
      const mine = d.winner === 'player'; if (mine && (d.why === 'WINNER!' || d.why === 'ACE!')) this.stats.winners++;
      const s = d.score, sub = (mine ? 'Your point' : `${this.cfg.rivalName}'s point`) + ` · ${s.pts.player} - ${s.pts.rival}` + (WHY_SUB[d.why] ? ` · ${WHY_SUB[d.why]}` : '');
      if (d.game) this.hud?.banner(d.match ? (d.match === 'player' ? 'MATCH!' : 'MATCH LOST') : d.game === 'player' ? 'GAME!' : 'GAME LOST', `${g.score.games.player} - ${g.score.games.rival} in games`, d.game, 2.2);
      else this.hud?.banner(d.why, sub, d.winner);
      sound(ctx, mine ? 'coin' : 'whistle', mine ? { pitch: 1.3, volume: 0.6 } : { volume: 0.4 });
      try { this.cfg.onPoint?.(d.winner); } catch (e) {}
    } else if (type === 'let') this.hud?.banner('LET', 'net on the serve · serve again', '');
  }
  // ---------------------------------------------------------------- view
  _world(x, y, z, out) { this.root.updateMatrixWorld?.(); out.set(x * this.kW, this.D.surfY + y * this.kY, z * this.kL); return this.root.localToWorld(out); }
  _local(x, y, z, out) { return out.set(x * this.kW, this.D.surfY + y * this.kY, z * this.kL); }
  _build() {
    const ctx = this.ctx, kit = ctx.kit, n = this.court.net, root = this.root = new THREE.Group(); root.name = 'pingpong';
    root.position.copy(n.pos); root.rotation.y = n.yaw;
    (ctx.root || ctx.scene)?.add(root); root.updateMatrixWorld(true);
    const mk = (geo, c, o) => (kit?.mesh ? kit.mesh(geo, c, o) : new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: c, ...(o || {}) })));
    const R = 0.055;
    this.ballM = mk(new THREE.SphereGeometry(R, 20, 14), 0xfff4e2); this.ballM.castShadow = false;
    this.seam = mk(new THREE.TorusGeometry(R * 1.005, R * 0.16, 6, 24), 0xff8a1a); this.ballM.add(this.seam);
    root.add(this.ballM);
    const shGeo = new THREE.CircleGeometry(1, 20); shGeo.rotateX(-Math.PI / 2);
    this.shadow = new THREE.Mesh(shGeo, new THREE.MeshBasicMaterial({ color: 0x0a0c1e, transparent: true, opacity: 0.45, depthWrite: false })); this.shadow.renderOrder = 3; root.add(this.shadow);
    // trail: fading ghost balls tinted by the spin (orange topspin, blue backspin, white flat)
    const TN = 7; this.trailN = TN; this.trailL = new THREE.Group(); root.add(this.trailL); this.ghosts = [];
    const gg = new THREE.SphereGeometry(R * 0.85, 10, 8);
    for (let i = 0; i < TN; i++) { const m = new THREE.Mesh(gg, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false })); m.renderOrder = 5; this.trailL.add(m); this.ghosts.push(m); }
    this.popM = new THREE.Mesh(new THREE.RingGeometry(0.6, 1, 24), new THREE.MeshBasicMaterial({ color: 0xfff1b0, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide })); this.popM.renderOrder = 8; this.popM.visible = false; root.add(this.popM);
    // paddles
    this.padP = paddleMesh(mk, 0xe03f3f, true); this.padR = paddleMesh(mk, 0x1f2438, false); root.add(this.padP, this.padR);
    const rg = new THREE.RingGeometry(0.93, 1, 40);
    this.reachM = new THREE.Mesh(rg, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide })); this.reachM.renderOrder = 6; root.add(this.reachM);
    // aim ghost (mouse target) and easy-mode path / meeting point
    this.ghost = new THREE.Mesh(new THREE.RingGeometry(0.75, 1, 24), new THREE.MeshBasicMaterial({ color: 0xffe14d, transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide })); this.ghost.renderOrder = 6; root.add(this.ghost);
    const PN = 28; const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(PN * 3), 3));
    this.pathM = new THREE.Points(pg, new THREE.PointsMaterial({ color: 0xffe14d, size: 0.07, transparent: true, opacity: 0.8, depthWrite: false })); this.pathM.frustumCulled = false; this.pathN = PN; root.add(this.pathM);
    this.meet = new THREE.Mesh(new THREE.RingGeometry(0.8, 1, 28), new THREE.MeshBasicMaterial({ color: 0x7dff6a, transparent: true, opacity: 0.7, depthWrite: false, side: THREE.DoubleSide })); this.meet.renderOrder = 6; root.add(this.meet);
    // bounce marks
    for (let i = 0; i < 4; i++) { const m = new THREE.Mesh(new THREE.RingGeometry(0.7, 1, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false })); m.renderOrder = 4; m.visible = false; root.add(m); this.marks.push({ m, t: 0 }); }
  }
  _mark(x, z) { const k = this.marks.reduce((a, b) => (a.t <= b.t ? a : b)); k.t = 0.9; k.m.visible = true; this._local(x, 0, z, k.m.position); k.m.position.y += 0.012; }
  showHint() { const h = this.cfg.hint; return h === 'on' || (h !== 'off' && this.tier === 'easy'); }
  _view(dt) {
    const g = this.game; if (!this.root) return;
    const b = g ? g.ball : null, vis = !!b && this.state !== 'intro';
    this.ballM.visible = this.shadow.visible = this.trailL.visible = vis;
    if (vis) {
      this._local(b.p.x, b.p.y, b.p.z, this.ballM.position);
      // seam turns with the spin (visible rate, not the true one: 25 rev/s would strobe)
      const w = b.w, wm = Math.hypot(w.x, w.y, w.z);
      if (wm > 1) { _ax.set(w.x, w.y, w.z).normalize(); _q.setFromAxisAngle(_ax, Math.min(1, wm / 250) * 22 * dt); this.ballM.quaternion.premultiply(_q); }
      const top = topspinOf(b); this.seam.material.color?.setHex?.(top > 40 ? 0xff8a1a : top < -40 ? 0x3d8bff : 0xbfc6dc);
      // shadow on the table top (over it) or on the floor
      const over = Math.abs(b.p.x) <= TABLE.halfW && Math.abs(b.p.z) <= TABLE.halfL, h = over ? Math.max(0, b.p.y) : b.p.y - TABLE.floorY;
      this._local(b.p.x, over ? 0 : TABLE.floorY, b.p.z, this.shadow.position); this.shadow.position.y += over ? 0.008 : 0.02;
      if (!over) this.shadow.position.y = Math.max(this.shadow.position.y, this.D.floor + 0.02);
      const s = 0.05 * (1 + h * 0.8); this.shadow.scale.set(s, 1, s); this.shadow.material.opacity = clamp(0.55 - h * 0.35, 0.12, 0.55);
      // trail (sampled every ~25 ms of match time)
      this.trailAcc = (this.trailAcc || 0) + dt;
      if (this.trailAcc > 0.035) { this.trailAcc = 0; this.trail.unshift({ x: b.p.x, y: b.p.y, z: b.p.z, top }); if (this.trail.length > this.trailN) this.trail.length = this.trailN; }
      const fast = Math.hypot(b.v.x, b.v.y, b.v.z) > 2.5 && g.state === 'rally';
      for (let i = 0; i < this.trailN; i++) {
        const m = this.ghosts[i], t = this.trail[i];
        if (!t || !fast) { m.visible = false; continue; }
        m.visible = true; this._local(t.x, t.y, t.z, m.position); m.scale.setScalar(1 - i * 0.1);
        m.material.color.setHex(t.top > 40 ? 0xffa040 : t.top < -40 ? 0x5aa8ff : 0xf2f4ff); m.material.opacity = 0.5 * (1 - i / this.trailN);
      }
    }
    // paddles
    if (g) {
      const P = g.paddles.player, Q = g.paddles.rival;
      this._local(P.x, P.y, P.z, this.padP.position); this.padP.rotation.set(-clamp(P.svy * 0.18, -0.6, 0.6), clamp(P.svx * 0.12, -0.5, 0.5) + (P.swingAnim > 0 ? Math.sin(P.swingAnim / 0.22 * Math.PI) * 0.5 : 0), 0);
      this._local(-Q.x, Q.y, -Q.z, this.padR.position); this.padR.rotation.set(clamp(Q.svy * 0.18, -0.6, 0.6), Math.PI + (Q.swingAnim > 0 ? Math.sin(Q.swingAnim / 0.22 * Math.PI) * 0.6 : 0), 0);
      const R = P.reach; this._local(P.x, P.y, P.z + 0.005, this.reachM.position);
      if (P.mode === 'keys') this.reachM.scale.set(R * this.kW, 0.06 * this.kY, 1); else this.reachM.scale.set(R * this.kW, R * this.kY, 1);
      this.reachM.visible = this.state === 'play';
      this.ghost.visible = P.mode === 'mouse' && this.state === 'play' && Math.hypot(P.tx - P.x, P.ty - P.y) > 0.05;
      if (this.ghost.visible) { this._local(P.tx, P.ty, P.z, this.ghost.position); this.ghost.scale.setScalar(0.06 * this.kW); }
      // easy: the path to your paddle and where to meet it
      const showPath = this.showHint() && this.state === 'play' && g.state === 'rally' && g.rally.lastHitter === 'rival' && g.pred.player?.ok;
      this.pathM.visible = this.meet.visible = !!showPath;
      if (showPath && (this.hintT -= dt) <= 0) {
        this.hintT = 1 / 20; const pr = g.pred.player, pa = this.pathM.geometry.attributes.position, N = this.pathN; let i = 0, k = 0;
        simulate(b, { maxT: Math.min(2, pr.t + 0.02), onStep: (s) => { if ((k++ % 4) === 0 && i < N) { this._local(s.p.x, s.p.y, s.p.z, _v); pa.setXYZ(i++, _v.x, _v.y, _v.z); } return false; } });
        for (; i < N; i++) pa.setXYZ(i, _v.x, _v.y, _v.z);
        pa.needsUpdate = true; this._local(pr.x, pr.y, P.z, this.meet.position); this.meet.scale.setScalar(0.05 * this.kW);
      }
    }
    if (this.pop) { const P = this.pop; P.t -= dt; this.popM.visible = P.t > 0; if (P.t > 0) { this.popM.position.copy(this.root.worldToLocal(_v.copy(P.pos))); const k = 1 - P.t / 0.25, s = (P.big ? 0.35 : 0.2) * (0.4 + k); this.popM.scale.setScalar(s); this.popM.material.opacity = 0.8 * (1 - k); } else this.pop = null; }
    for (const k of this.marks) { if (k.t > 0) { k.t -= dt; k.m.material.opacity = Math.max(0, k.t / 0.9) * 0.7; const s = 0.06 + (0.9 - k.t) * 0.1; k.m.scale.set(s * this.kW, 1, s * this.kL); if (k.t <= 0) k.m.visible = false; } }
  }
  _camTarget(snap = false, dt = 0) {
    const g = this.game, P = g?.paddles.player, px = P ? P.x : 0, py = P ? P.y : 0.2, pz = P ? P.z : -1.75;
    // low behind the paddle, drifting with it a little; looking down the table at the far end
    const want = this._local(px * 0.45, 0.4 + py * 0.25, pz - 0.8, _v), look = this._local(px * 0.2, -0.04, 0.7, _w);
    this.root?.localToWorld?.(want); this.root?.localToWorld?.(look);
    if (!this.root) return;
    const k = snap ? 1 : 1 - Math.exp(-dt * 5);
    this.camPos.lerp(want, k); this.camLook.lerp(look, k);
    if (snap) { this.camPos.copy(want); this.camLook.copy(look); }
  }
  _rivalBody(dt) {
    const g = this.game, ai = (this.court.aisHere || []).find((a) => a.side === 'rival'); if (!ai || !g) return;
    const Q = g.paddles.rival; // body stands behind / left of the paddle (paddle in its right hand)
    const tgt = this._world(-Q.x - 0.18, 0, -Q.z + 0.35, _v); tgt.y = ai.pos.y;
    ai._mini = { target: tgt.clone(), look: this._world(0, 0, 0, _w).clone(), swing: Q.swingAnim > 0 };
  }
  _hudFrame(dt) {
    const g = this.game, h = this.hud; if (!h) return;
    if (!g) return;
    const S = g.score, st = S.status(), P = g.paddles.player;
    const incoming = g.state === 'rally' && g.rally.lastHitter === 'rival';
    let spin = null;
    if (incoming && (this.tier === 'easy' || this.tier === 'medium' || this.cfg.hint === 'on')) { const t = g.spinSeenBy('player'); spin = { kind: t > 40 ? 'top' : t < -40 ? 'back' : 'flat', amount: t }; }
    const serving = (g.state === 'serve' || g.state === 'toss') && g.rally.server === 'player';
    const hints = this.state !== 'play' ? [] : serving ? (g.state === 'serve' ? [P.mode === 'mouse' ? 'LMB toss the ball' : '{attack} toss the ball', P.mode === 'mouse' ? 'move: aim the serve' : '{left} {right} move · hold {up} topspin {down} backspin', '{crouch} short · {jump} fast'] : [P.mode === 'mouse' ? 'LMB again as it falls: serve!' : '{attack} again as it falls: serve!'])
      : controlLines(P.mode);
    h.update({ you: 'YOU', youSub: P.mode === 'mouse' ? 'mouse' : 'keys', rival: this.cfg.rivalName, rivalSub: TIERS[this.tier].label, pts: S.pts, games: S.games, server: S.server, gameNo: S.gameNo, bestOf: S.bestOf, points: S.points, status: st, over: S.over, rally: g.state === 'rally' || g.state === 'point' ? g.rally.shots : 0, spin, hints: [...hints, 'Esc leave'] }, dt);
  }
}
export function controlLines(mode) {
  if (mode === 'mouse') return ['Mouse: move the paddle into the ball', 'swing up = topspin, down = backspin, sideways = aim', 'hold LMB smash · RMB drop'];
  if (mode === 'keys') return ['{left} {right} move', '{attack} hit on time (early = left, late = right)', 'hold {up} topspin · {down} backspin · {jump} smash · {crouch} drop'];
  return ['Mouse: move the paddle through the ball · swing up topspin, down backspin', 'Keys: {left} {right} move · {attack} hit on time · {up} {down} {jump} {crouch} spin / smash / drop'];
}
function paddleMesh(mk, rubber, see) {
  const g = new THREE.Group(), r = 0.175;
  const blade = mk(new THREE.CylinderGeometry(r, r, 0.02, 28).rotateX(Math.PI / 2), rubber, see ? { transparent: true, opacity: 0.55 } : undefined);
  const back = mk(new THREE.CylinderGeometry(r * 0.98, r * 0.98, 0.012, 28).rotateX(Math.PI / 2), 0x1b1b24, see ? { transparent: true, opacity: 0.45 } : undefined); back.position.z = -0.016;
  const rim = mk(new THREE.TorusGeometry(r, 0.012, 6, 32), 0xf5e6c8);
  const handle = mk(new THREE.BoxGeometry(0.06, 0.2, 0.05), 0xb07a45); handle.position.set(0, -r - 0.09, -0.01);
  for (const m of [blade, back, rim, handle]) { m.castShadow = false; g.add(m); }
  if (see) { blade.renderOrder = 7; back.renderOrder = 7; }
  return g;
}
function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
void BALL; void DT; void toSide;
