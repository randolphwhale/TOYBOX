// W6-06 Style meter parts (shown under franchise 'meadow'). Runtime: src/systems/style.js; HUD: src/ui/hud/style.js.
//   style_judge  judge's desk: turns the style meter on for the level (hold seconds, gain, movement / combat / sparks toggles)
//   style_gate   barrier that opens at a chosen style rank (D..S); latch keeps it open; optional signal channel output
//   style_hoop   floating trick hoop: pass through it in mid-air for movement style points
// Showcase: export styleShowcase (arena + obstacle playground: wall-jump chimney, ledges, rails, zipline, rope, enemies).
import * as THREE from 'three';
import { Mech, num, bool, str, V3 } from '../../parts/mech_util.js';
import { box, sensor, sensorCyl } from '../../collision/shapes.js';
import { ensureStyle, releaseStyle, getStyle, RANKS } from '../../systems/style.js';

const RANK_IDS = ['D', 'C', 'B', 'A', 'S'];
const rankIndex = (v) => { if (typeof v === 'string') { const i = RANK_IDS.indexOf(v.toUpperCase()); if (i >= 0) return i + 1; } const n = Math.round(+v); return Number.isFinite(n) ? Math.max(1, Math.min(5, n)) : 3; };
const hexN = (s) => parseInt(String(s).slice(1), 16);

// ---- shared geometry / letter materials (lazy, cached; never disposed by World)
const G = {};
const sg = (k, mk) => { let g = G[k]; if (!g) { g = mk(); g.userData.shared = true; G[k] = g; } return g; };
const LETTER = {};
function letterMat(id, color) {
  const key = id + color; if (LETTER[key] !== undefined) return LETTER[key];
  const doc = globalThis.document; if (!doc?.createElement) return (LETTER[key] = null);
  const c = doc.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); if (!g) return (LETTER[key] = null);
  g.fillStyle = '#1c2033'; g.beginPath(); g.roundRect ? g.roundRect(4, 4, 120, 120, 22) : g.rect(4, 4, 120, 120); g.fill();
  g.lineWidth = 8; g.strokeStyle = color; g.stroke();
  g.font = '900 86px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = '#0008'; g.fillText(id, 66, 72); g.fillStyle = color; g.fillText(id, 64, 68);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  return (LETTER[key] = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
}
function letterPlane(kit, id, color, size) {
  const m = letterMat(id, color);
  const mesh = m ? new THREE.Mesh(sg('plane', () => new THREE.PlaneGeometry(1, 1)), m) : kit.box(1, 1, 0.05, hexN(color));
  mesh.scale.set(size, size, 1); return mesh;
}

// =====================================================================================================  style_judge
function judgeMesh(part, kit) {
  const g = kit.group();
  const desk = kit.roundedBox(2.6, 1.0, 1.0, 0.1, 0x8a5a3b); g.add(desk);
  const top = kit.roundedBox(2.8, 0.12, 1.15, 0.05, 0x5e3b25); top.position.y = 1.0; g.add(top);
  const skirt = kit.box(2.62, 0.4, 0.04, 0xff4dc4); skirt.position.set(0, 0.45, 0.51); g.add(skirt);
  const star = kit.mesh(sg('star', () => { const s = new THREE.Shape(); for (let i = 0; i < 10; i++) { const r = i % 2 ? 0.13 : 0.3, a = (i / 10) * Math.PI * 2 + Math.PI / 2; const x = Math.cos(a) * r, y = Math.sin(a) * r; i ? s.lineTo(x, y) : s.moveTo(x, y); } return new THREE.ExtrudeGeometry(s, { depth: 0.06, bevelEnabled: false }); }), 0xffd23f, { emissive: kit.col(0x806000) });
  star.position.set(0, 0.62, 0.53); g.add(star);
  const cards = [];
  [-0.85, 0, 0.85].forEach((x, i) => {
    const arm = kit.group(); arm.position.set(x, 1.1, -0.15); g.add(arm);
    const stick = kit.cyl(0.04, 0.04, 0.7, 0xd9c7a0, 8); arm.add(stick);
    const card = kit.group(); card.position.y = 0.7; arm.add(card);
    const back = kit.roundedBox(0.62, 0.62, 0.06, 0.04, 0xffffff); back.position.y = -0.31; card.add(back);
    const face = letterPlane(kit, '?', '#9aa3b8', 0.54); face.position.set(0, 0, 0.035); card.add(face);
    cards.push({ arm, card, face, i });
  });
  g.userData.refs = { cards, star };
  return g;
}
class StyleJudge extends Mech {
  constructor(part, ctx) {
    super(part, ctx);
    this.style = ensureStyle(ctx, this, { hold: num(part, 'hold', 3), gain: num(part, 'gain', 1), movement: bool(part, 'movement', true), combat: bool(part, 'combat', true), sparks: bool(part, 'sparks', true), hud: bool(part, 'hud', true) });
    this.shown = -1; this.lift = 0;
  }
  step(dt) {
    const S = this.style; if (!S) return; S.tick?.(dt);
    const r = S.rank, refs = this.refs;
    if (r !== this.shown) {
      this.shown = r;
      const info = RANKS[r]; const kit = this.ctx.kit;
      for (const c of refs.cards || []) {
        const m = letterMat(r > 0 ? info.id : '?', r > 0 ? info.color : '#9aa3b8');
        if (m) c.face.material = m;
        c.flip = 1; // flip animation
      }
      if (r > 0) { this.sfx('cheer', { pitch: 1 + r * 0.05, volume: 0.4 }); this.burst('sparkle', this.world(0, 2, 0), { count: 8 + r * 3, color: hexN(info.color), speed: 4 }); }
      void kit;
    }
    this.lift += ((r > 0 ? 1 : 0) - this.lift) * Math.min(1, dt * 6);
    for (const c of refs.cards || []) {
      if (c.flip > 0) c.flip = Math.max(0, c.flip - dt * 2.4);
      c.card.rotation.y = c.flip * Math.PI * 2;
      c.arm.position.y = 1.1 + this.lift * (0.25 + Math.sin(this.t * 3 + c.i) * 0.05);
      c.arm.rotation.z = Math.sin(this.t * 2 + c.i * 1.7) * 0.06 * this.lift;
    }
    if (refs.star) refs.star.rotation.z = this.t * (0.5 + r * 0.6);
  }
  dispose() { releaseStyle(this.ctx, this); }
}
const styleJudge = {
  id: 'style_judge', category: 'logic', label: 'Style Judge', description: 'Turns on the style meter for this level: combos, variety and slick moves earn ranks D to S and bonus sparks',
  size: [2.8, 2.4, 1.2], scaleMode: 'none', tags: ['style', 'combo', 'rules'],
  props: {
    hold: { type: 'number', label: 'Hold seconds', default: 3, min: 1, max: 10, step: 0.5 },
    gain: { type: 'number', label: 'Gain multiplier', default: 1, min: 0.25, max: 4, step: 0.25 },
    movement: { type: 'bool', label: 'Movement style', default: true },
    combat: { type: 'bool', label: 'Combat style', default: true },
    sparks: { type: 'bool', label: 'Rank-up sparks', default: true },
    hud: { type: 'bool', label: 'Show meter', default: true },
  },
  buildMesh: judgeMesh,
  colliders: () => [box(2.8, 1.1, 1.15)],
  create: (part, ctx) => new StyleJudge(part, ctx),
};

// =====================================================================================================  style_gate
const gateW = (part) => Math.max(2, Math.min(12, num(part, 'width', 4)));
const GATE_H = 3.6;
function gateMesh(part, kit) {
  const w = gateW(part), r = rankIndex(part?.props?.rank ?? 3), info = RANKS[r];
  const g = kit.group();
  for (const s of [-1, 1]) {
    const post = kit.roundedBox(0.6, GATE_H + 0.4, 0.7, 0.1, 0x3b4257); post.position.x = s * (w / 2 + 0.3); g.add(post);
    const cap = kit.roundedBox(0.8, 0.25, 0.9, 0.08, hexN(info.color)); cap.position.set(s * (w / 2 + 0.3), GATE_H + 0.4, 0); g.add(cap);
  }
  const lintel = kit.roundedBox(w + 1.4, 0.7, 0.8, 0.12, 0x2a2f45); lintel.position.y = GATE_H + 0.65; g.add(lintel);
  for (const z of [0.41, -0.41]) {
    const plate = letterPlane(kit, info.id, info.color, 0.62); plate.position.set(0, GATE_H + 1.0, z); if (z < 0) plate.rotation.y = Math.PI; g.add(plate);
  }
  const lamps = [];
  for (let i = 0; i < r; i++) {
    for (const z of [0.42, -0.42]) {
      const l = kit.sphere(0.1, 0x555b70); l.position.set((i - (r - 1) / 2) * 0.32 + (i >= r / 2 ? 0.5 : -0.5), GATE_H + 0.46, z); g.add(l); lamps.push({ m: l, i });
    }
  }
  const barrier = kit.group(); g.add(barrier);
  const fc = hexN(info.color); const field = kit.box(w, GATE_H, 0.16, fc, { transparent: true, opacity: 0.45, emissive: kit.col(fc), emissiveIntensity: 0.5 }); barrier.add(field);
  const n = Math.max(2, Math.round(w / 0.8));
  for (let i = 0; i <= n; i++) { const bar = kit.box(0.12, GATE_H, 0.26, 0xffffff); bar.position.x = -w / 2 + (w * i) / n; barrier.add(bar); }
  for (const y of [0.05, GATE_H - 0.15]) { const rail = kit.box(w, 0.12, 0.3, 0xffffff); rail.position.y = y; barrier.add(rail); }
  g.userData.refs = { barrier, lamps, field };
  return g;
}
class StyleGate extends Mech {
  constructor(part, ctx) {
    super(part, ctx);
    this.need = rankIndex(part.props?.rank ?? 3); this.latch = bool(part, 'latch', true); this.ch = str(part, 'channel', '');
    this.style = ensureStyle(ctx, this); this.open = false; this.k = 0; this.lit = -1; this.nagT = 0;
    const kit = ctx.kit; this.mOff = kit.mat(0x555b70); const rc = hexN(RANKS[this.need].color); this.mOn = kit.mat(rc, { emissive: rc });
  }
  step(dt) {
    const S = this.style; if (!S) return; S.tick?.(dt);
    const want = S.rank >= this.need || (this.latch && this.open);
    if (want !== this.open) {
      this.open = want; this.setColEnabled(0, !want);
      if (this.ch) { try { this.ctx.signals?.set?.(this.ch, want); } catch (e) {} }
      this.sfx(want ? 'unlock' : 'clang', { pitch: want ? 1.1 : 0.8 });
      if (want) { this.burst('sparkle', this.world(0, GATE_H / 2, 0), { count: 24, color: hexN(RANKS[this.need].color), speed: 6 }); try { this.ctx.game?.toast?.(RANKS[this.need].name + ' gate opened!'); } catch (e) {} }
    }
    this.k += ((this.open ? 1 : 0) - this.k) * Math.min(1, dt * 5);
    const refs = this.refs;
    if (refs.barrier) { refs.barrier.position.y = -this.k * (GATE_H + 0.1); refs.barrier.visible = this.k < 0.98; }
    const lit = this.open ? 99 : S.rank;
    if (lit !== this.lit) { this.lit = lit; for (const l of refs.lamps || []) l.m.material = l.i < lit ? this.mOn : this.mOff; }
    // nudge: bumping a closed gate tells you what it needs
    this.nagT -= dt;
  }
  onContact(player, c) {
    if (this.open || this.nagT > 0 || !c || c.kind !== 'side') return;
    this.nagT = 3; const info = RANKS[this.need];
    try { this.ctx.game?.toast?.('Style rank ' + info.id + ' (' + info.name + ') opens this gate'); } catch (e) {}
  }
  dispose() { releaseStyle(this.ctx, this); }
}
const styleGate = {
  id: 'style_gate', category: 'logic', label: 'Style Gate', description: 'Barrier that opens when your style rank reaches the chosen letter (D, C, B, A, S)',
  size: [6, 4.6, 0.9], scaleMode: 'none', tags: ['style', 'gate', 'door'],
  props: {
    rank: { type: 'select', label: 'Opens at rank', options: RANK_IDS, default: 'B' },
    latch: { type: 'bool', label: 'Stay open', default: true },
    width: { type: 'number', label: 'Width', default: 4, min: 2, max: 12, step: 0.5 },
    channel: { type: 'string', label: 'Signal when open', default: '' },
  },
  buildMesh: gateMesh,
  colliders: (part) => { const w = gateW(part); return [box(w, GATE_H, 0.4), box(0.6, GATE_H + 0.4, 0.7, [-(w / 2 + 0.3), 0, 0]), box(0.6, GATE_H + 0.4, 0.7, [w / 2 + 0.3, 0, 0]), box(w + 1.4, 0.8, 0.8, [0, GATE_H + 0.3, 0])]; },
  create: (part, ctx) => new StyleGate(part, ctx),
};

// =====================================================================================================  style_hoop
function hoopMesh(part, kit) {
  const g = kit.group();
  const spin = kit.group(); spin.name = 'spin'; spin.position.y = 1.4; g.add(spin);
  const ring = kit.mesh(sg('hoop', () => new THREE.TorusGeometry(1.25, 0.14, 10, 32)), 0xff4dc4, { emissive: kit.col(0x7a1060) }); spin.add(ring);
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; const s = kit.sphere(0.1, 0xffd23f, { emissive: kit.col(0x806000) }); s.position.set(Math.cos(a) * 1.25, Math.sin(a) * 1.25 - 0.1, 0); spin.add(s); }
  g.userData.refs = { spin, ring };
  return g;
}
class StyleHoop extends Mech {
  constructor(part, ctx) { super(part, ctx); this.style = ensureStyle(ctx, this); this.cd = 0; this.pop = 0; this.pts = num(part, 'points', 16); }
  step(dt) {
    this.style?.tick?.(dt); this.cd -= dt;
    const sp = this.refs.spin; if (sp) { this.pop = Math.max(0, this.pop - dt * 3); const s = 1 + this.pop * 0.35; sp.scale.set(s, s, s); sp.rotation.z = this.t * 0.6; }
  }
  onContact(player, c) {
    if (!c || c.kind !== 'overlap' || this.cd > 0 || player.grounded) return;
    this.cd = 1.2; this.pop = 1;
    this.style?.gain?.(this.pts, 'Trick Hoop', { move: true, color: '#ff9de6' });
    this.sfx('pickup', { pitch: 1.3 }); this.burst('sparkle', this.world(0, 1.4, 0), { count: 16, color: 0xff4dc4, speed: 5 });
  }
  dispose() { releaseStyle(this.ctx, this); }
}
const styleHoop = {
  id: 'style_hoop', category: 'logic', label: 'Trick Hoop', description: 'Jump or fly through it in mid-air for style points (needs the style meter: any style part turns it on)',
  size: [2.8, 2.8, 0.4], scaleMode: 'none', tags: ['style', 'ring'],
  props: { points: { type: 'number', label: 'Style points', default: 16, min: 4, max: 60, step: 2 } },
  buildMesh: hoopMesh,
  colliders: () => [sensorCyl(1.1, 2.2, [0, 0.3, 0])],
  create: (part, ctx) => new StyleHoop(part, ctx),
};
void sensor; void V3; void getStyle;

export default [styleJudge, styleGate, styleHoop];

// =====================================================================================================  showcase
function buildStyleShowcase() {
  const P = []; let n = 0;
  const add = (type, pos, o = {}) => P.push({ id: 'sty' + ++n, type, pos, rot: 0, yaw: o.yaw || 0, scale: o.scale || [1, 1, 1], props: o.props || {} });
  const blk = (pos, scale, color, pattern = 'checker') => add('block', pos, { scale, props: { color, pattern } }); // block = 2 x 1 x 2 per scale unit
  add('ground_slab', [0, 0, 0], { scale: [9, 1, 6] }); // x -36..36, z -24..24, top y 1
  add('ground_slab', [0, 0, 30], { scale: [3, 1, 1.5] }); // vault terrace x -12..12, z 24..36
  // ---- 1. Arena (centre): judge, enemies to juggle, a sword, a slingshot and a spell for variety
  add('start', [0, 1, -12]);
  add('style_judge', [0, 1, -17]);
  add('signpost', [3.5, 1, -13], { yaw: -20, props: { text: 'Mix it up for style! Ranks open gates.' } });
  add('gear_base_wooden_sword', [-3, 1, -9]); add('gear_base_slingshot', [3, 1, -9]); add('spell_fireball', [0, 1, -8]);
  for (const [x, z, t] of [[-5, -2, 'enemy_walker'], [5, -2, 'enemy_walker'], [-6, 4, 'enemy_bouncer'], [6, 4, 'enemy_shell'], [0, 2, 'enemy_walker'], [-3, 8, 'enemy_charger'], [3, 8, 'enemy_walker'], [0, 6, 'enemy_flyer'], [-8, 10, 'enemy_walker'], [8, 10, 'enemy_bouncer']]) add(t, [x, 1, z]);
  add('coin_ring', [0, 1, -3]);
  add('style_hoop', [7, 3.2, -6]);
  add('trampoline', [-9, 1, -6]); add('style_hoop', [-9, 7, -6]);
  // ---- 2. West playground: wall-jump chimney, ledge-grab staircase, rope swing
  blk([-21.5, 1, 4], [0.5, 7, 3], '#6aa1ff'); blk([-25.5, 1, 4], [0.5, 5, 3], '#6aa1ff'); // 3 m chimney: east wall top y 8, west y 6
  blk([-28.5, 1, 4], [2, 5, 3], '#4d6fd0'); // landing deck at the chimney top (west side)
  add('style_hoop', [-23.5, 5, 4]);
  add('coin_line', [-28.5, 6, 1], { props: { count: 3, spacing: 1.5 } });
  ['#ff8a3d', '#ffd23f', '#52d06a', '#6fd3ff'].forEach((c, i) => blk([-31, 1, -16 + i * 3], [2, 1.8 + i * 1.8, 1.5], c)); // ledge steps, 1.8 m risers
  add('big_coin', [-31, 8.3, -7]);
  add('swing_rope', [-30, 1, 16], { yaw: 90, props: { length: 5 } });
  blk([-22, 1, 16], [2, 2, 2], '#ffd23f'); add('style_hoop', [-26, 4.5, 16], { yaw: 90 });
  // ---- 3. East playground: grind rails, tower + zipline, trampoline big air
  add('grind_rail', [20, 1, -14], { props: { offset: [0, 2, 16], speed: 12 } });
  add('grind_rail', [30, 3, 4], { props: { offset: [0, -2, -16], speed: 12 } });
  add('style_hoop', [25, 3.5, -6], { yaw: 90 });
  blk([26, 1, 14], [2, 4, 2], '#9b6bff'); // tower x 24..28, top y 5
  blk([29.5, 1, 14], [1.5, 2.6, 2], '#b9a6ff'); blk([32.5, 1, 14], [1.5, 1.3, 2], '#d6ccff'); // steps up
  add('zipline', [25.5, 5, 14], { props: { offset: [-14, -4, 0], speed: 18 } });
  add('trampoline', [16, 1, -18]); add('style_hoop', [16, 8, -18]);
  // ---- 4. North wall with rank gates: C and B open the garden, S opens the vault
  add('style_gate', [-4, 1, 18], { props: { rank: 'C', width: 5 } });
  add('style_gate', [4, 1, 18], { props: { rank: 'B', width: 5 } });
  blk([0, 1, 18], [0.9, 6, 0.3], '#3b4257', 'stone');
  for (const s of [-1, 1]) blk([s * 21.55, 1, 18], [7.25, 6, 0.3], '#3b4257', 'stone');
  for (const [x, z] of [[-4, 21], [4, 21], [-8, 22], [8, 22], [-12, 21], [12, 21]]) add('big_coin', [x, 1, z]);
  add('heart', [0, 1, 21]);
  add('style_gate', [0, 1, 27], { props: { rank: 'S', width: 4 } });
  for (const s of [-1, 1]) blk([s * 7.45, 1, 27], [4.55, 6, 0.3], '#3b4257', 'stone');
  blk([0, 1, 32], [2, 0.4, 2], '#ffd23f', 'stone');
  add('goal_star', [0, 1.6, 32]);
  for (const [x, z] of [[-14, -21], [14, -21], [-34, -21], [34, -21], [-34, 22], [34, 22]]) add('tree', [x, 1, z]);
  add('flowers', [-8, 1, -19]); add('flowers', [8, 1, -19]); add('bush', [-16, 1, 8]); add('bush', [16, 1, 8]);
  return { version: 1, name: 'Style Showcase: Combo Carnival', settings: { sky: 'day', killY: -20, timeLimit: 0, gravity: 1, objectives: [{ type: 'reach_goal', label: 'Reach S rank to open the vault and grab the star' }], objectiveMode: 'all' }, parts: P };
}
let _show = null;
export const styleShowcase = () => (_show ||= buildStyleShowcase());
