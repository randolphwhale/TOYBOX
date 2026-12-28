// Wave 6 content (W6-02 'volley'): net sports with rules and AI rivals (systems/volley.js).
//  volley_net         court + net (sport: tennis | volleyball | badminton | tabletennis | dodgeball); each net is one court.
//  volley_controller  umpire chair: sport (auto = the net's), points / games to win, rival skill, auto-swing, win level.
//  volley_rival       AI returner / thrower (team rival or player partner, skill 1-5).
//  volley_pingpong_ball  light bouncy ball for table tennis.
//  Table tennis is a close-up minigame by default (controller props minigame / difficulty / bestOf / personality / pace / hint).
//  Showcase: export volleyShowcase (Net Sports Park: five courts side by side; walk onto one to play it).
import * as THREE from 'three';
import { box, cyl } from '../../collision/shapes.js';
import { defineProp } from '../../systems/api.js';
import { Entity } from '../../play/Entity.js';
import { Court, VolleyAI, volleyHub, courtDims, volleyPlayerMesh, racketMesh, SPORTS, SPORT_LABEL } from '../../systems/volley.js';

const sportProp = { type: 'select', label: 'Sport', options: SPORTS, default: 'tennis' };

// ------------------------------------------------------------------ net + court
class VolleyNet extends Entity {
  constructor(part, ctx) {
    super(part, ctx); this.isVolleyNet = true; this.alwaysActive = true; this.noSlow = true;
    this.court = new Court(this, ctx); volleyHub(ctx).add('nets', this);
  }
  update() {}
  dispose() { try { this.ctx.volley?.remove('nets', this); } catch (e) {} this.court?.dispose(); }
}
function line(kit, g, w, d, x, z, y, c = 0xffffff) { const b = kit.box(w, 0.012, d, c); b.position.set(x, y, z); b.receiveShadow = true; b.castShadow = false; g.add(b); }
function courtMesh(part, kit) {
  const D = courtDims(part.props?.sport, part.props || {}), g = kit.group(), L = D.halfLen, W = D.halfW, M = D.margin, s = D.sport;
  if (D.floor > 0) {
    const slab = kit.roundedBox((W + M) * 2, D.floor, (L + M) * 2, 0.05, s === 'tabletennis' ? D.out : D.out); g.add(slab);
    if (!D.table) { const inner = kit.box(W * 2, 0.01, L * 2, D.court); inner.position.y = D.floor; g.add(inner); }
  }
  const y = D.surfY + 0.006;
  if (D.table) { // big toy ping-pong table
    const top = kit.roundedBox(W * 2, 0.1, L * 2, 0.03, D.court); top.position.y = D.surfY - 0.1; g.add(top);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const leg = kit.cyl(0.07, 0.07, D.table - 0.1, 0x2a3252, 10); leg.position.set(sx * (W - 0.3), D.floor, sz * (L - 0.4)); g.add(leg); }
    const brace = kit.box(W * 2 - 0.6, 0.08, 0.08, 0x2a3252); brace.position.set(0, D.floor + 0.35, 0); g.add(brace);
  }
  // lines
  const t = s === 'tabletennis' ? 0.05 : 0.09;
  for (const sx of [-1, 1]) line(kit, g, t, L * 2, sx * (W - t / 2), 0, y);
  for (const sz of [-1, 1]) line(kit, g, W * 2, t, 0, sz * (L - t / 2), y);
  if (s === 'tennis') { for (const sz of [-1, 1]) line(kit, g, W * 1.6, t, 0, sz * L * 0.55, y); line(kit, g, t, L * 1.1, 0, 0, y); for (const sx of [-1, 1]) line(kit, g, t, L * 2, sx * W * 0.8, 0, y); }
  else if (s === 'badminton') { for (const sz of [-1, 1]) { line(kit, g, W * 2, t, 0, sz * L * 0.3, y); line(kit, g, W * 2, t, 0, sz * (L - 0.6), y); } for (const sz of [-1, 1]) line(kit, g, t, L * 0.7, 0, sz * (L * 0.3 + L * 0.35), y); }
  else if (s === 'volleyball') { for (const sz of [-1, 1]) line(kit, g, W * 2, t, 0, sz * L * 0.43, y); }
  else if (s === 'tabletennis') { line(kit, g, 0.03, L * 2, 0, 0, y); }
  else if (s === 'dodgeball') { line(kit, g, W * 2 + 1, 0.22, 0, 0, y, 0xff4d4d); const ring = kit.torus(1.4, 0.06, 0xff4d4d); ring.rotation.x = Math.PI / 2; ring.position.y = y + 0.02; ring.scale.set(1, 1, 0.05); g.add(ring); for (const sz of [-1, 1]) line(kit, g, W * 2, 0.12, 0, sz * L * 0.75, y, 0x3d7bff); }
  // net
  if (D.net > 0) {
    const nw = W * 2 + (D.table ? 0.3 : 0.6), bandH = D.band > 0 ? D.band : D.net, y0 = D.netTop - bandH;
    const net = kit.box(nw, bandH - 0.08, 0.03, 0x1f2438, { transparent: true, opacity: 0.55 }); net.position.y = y0; net.castShadow = false; g.add(net);
    const cells = Math.max(4, Math.round(nw / 0.35));
    for (let i = 1; i < cells; i++) { const st = kit.box(0.015, bandH - 0.08, 0.035, 0x9aa3c7); st.position.set(-nw / 2 + (nw / cells) * i, y0, 0); st.castShadow = false; g.add(st); }
    const tape = kit.box(nw, 0.08, 0.05, 0xffffff); tape.position.y = D.netTop - 0.08; g.add(tape);
    const postH = D.netTop - (D.table ? D.surfY : D.floor) + 0.05, py = D.table ? D.surfY : D.floor;
    for (const sx of [-1, 1]) { const post = kit.cyl(D.table ? 0.04 : 0.08, D.table ? 0.04 : 0.08, postH, D.table ? 0x2a3252 : 0xdfe4f2, 10); post.position.set(sx * (nw / 2 + 0.02), py, 0); g.add(post); const cap = kit.sphere(D.table ? 0.05 : 0.1, 0xff4d4d); cap.position.set(sx * (nw / 2 + 0.02), py + postH - 0.05, 0); g.add(cap); }
  } else { // dodgeball: low cones on the centre line ends
    for (const sx of [-1, 1]) { const c = kit.cone(0.3, 0.6, 0xff8a1a, 12); c.position.set(sx * (W + 0.6), D.floor, 0); g.add(c); }
  }
  return g;
}
const volleyNet = {
  id: 'volley_net', category: 'sports', label: 'Volley Court', tags: ['volley', 'net', 'court', 'tennis', 'volleyball', 'badminton', 'table tennis', 'ping pong', 'dodgeball', 'rules', 'sports'],
  description: 'A net-sport court with rules: tennis, volleyball, badminton, table tennis or dodgeball. Your side is -Z. Walk onto it to play; adds a ball and a rival if missing.',
  size: [12, 1.2, 21], scaleMode: 'none',
  measures: { x: { prop: 'width', from: 4 }, z: { prop: 'length', from: 6 } }, // 0 is the sport's own size, so an arrow never goes there
  sizeFor: (part) => { const D = courtDims(part?.props?.sport, part?.props || {}), m = D.floor > 0 ? D.margin : 0; return [(D.halfW + (m || 0.35)) * 2, Math.max(0.6, D.netTop + 0.05), (D.halfLen + m) * 2]; },
  props: {
    sport: sportProp,
    length: { type: 'number', label: 'Court length (0 = standard)', default: 0, min: 0, max: 60, step: 1 },
    width: { type: 'number', label: 'Court width (0 = standard)', default: 0, min: 0, max: 40, step: 1 },
    floor: { type: 'bool', label: 'Court floor slab', default: true },
  },
  buildMesh: (part, kit) => { try { return courtMesh(part, kit); } catch (e) { console.error('[volley_net]', e); return kit.box(2, 1, 2, 0xff00ff); } },
  colliders: (part) => {
    const D = courtDims(part?.props?.sport, part?.props || {}), out = [];
    if (D.floor > 0) out.push(box((D.halfW + D.margin) * 2, D.floor, (D.halfLen + D.margin) * 2));
    if (D.table) out.push(box(D.halfW * 2, 0.1, D.halfLen * 2, [0, D.surfY - 0.1, 0]));
    if (D.net > 0) { const bandH = D.band > 0 ? D.band : D.net; out.push(box(D.halfW * 2 + (D.table ? 0.3 : 0.6), bandH, 0.1, [0, D.netTop - bandH, 0])); }
    return out;
  },
  create: (part, ctx) => new VolleyNet(part, ctx),
};

// ------------------------------------------------------------------ controller (umpire chair)
class VolleyController extends Entity {
  constructor(part, ctx) { super(part, ctx); this.isVolleyCtrl = true; this.alwaysActive = true; this._court = null; volleyHub(ctx).add('ctrls', this); this.flag = this.object3D.getObjectByName('flag'); this.t = 0; }
  update(dt) { this.t += dt; if (this.flag) this.flag.rotation.y = Math.sin(this.t * 3) * 0.25; }
  dispose() { if (this._court?.ctrl === this) this._court.ctrl = null; try { this.ctx.volley?.remove('ctrls', this); } catch (e) {} }
}
const SPORT_COL = { auto: 0xffc61a, tennis: 0xd7f04a, volleyball: 0xffffff, badminton: 0xffc61a, tabletennis: 0xff8a1a, dodgeball: 0xe03f3f };
const volleyController = {
  id: 'volley_controller', category: 'sports', label: 'Umpire Chair', tags: ['volley', 'umpire', 'rules', 'match', 'tennis', 'volleyball', 'badminton', 'dodgeball', 'controller'],
  description: 'Sets the rules of the nearest Volley Court: sport, points (games for tennis) to win, rival skill, auto-swing, and whether winning wins the level. Table tennis: minigame, rival level and style, best of, ball speed.',
  size: [1.4, 3.2, 1.4], scaleMode: 'none',
  props: {
    sport: { type: 'select', label: 'Sport', options: ['auto', ...SPORTS], default: 'auto' },
    target: { type: 'number', label: 'Points to win (0 = standard; tennis: games)', default: 0, min: 0, max: 30, step: 1 },
    skill: { type: 'number', label: 'Rival skill (0 = each rival\'s own)', default: 0, min: 0, max: 5, step: 1 },
    autoSwing: { type: 'bool', label: 'Auto-swing (easy)', default: false },
    giveRacket: { type: 'bool', label: 'Give the player a racket', default: true },
    balls: { type: 'number', label: 'Dodgeballs', default: 3, min: 1, max: 6, step: 1 },
    winLevel: { type: 'bool', label: 'Winning the match wins the level', default: true },
    winChannel: { type: 'channel', label: 'Channel ON when you win', default: '' },
    // table tennis minigame (src/minigames/pingpong)
    minigame: { type: 'bool', label: 'Table tennis: close-up minigame', default: true, tip: 'Off = the old walk-around table tennis' },
    difficulty: { type: 'select', label: 'Table tennis: rival level', options: ['choose', 'auto', 'easy', 'medium', 'hard', 'pro'], default: 'choose', tip: 'choose = the player picks before the match; auto = from the rival skill' },
    bestOf: { type: 'select', label: 'Table tennis: best of (games)', options: ['1', '3', '5', '7'], default: '1' },
    personality: { type: 'select', label: 'Table tennis: rival style', options: ['allround', 'attacker', 'defender', 'trickster'], default: 'allround', tip: 'attacker loops and smashes; defender chops deep; trickster: short serves, drops, side spin' },
    pace: { type: 'select', label: 'Table tennis: ball speed', options: ['slow', 'normal', 'fast'], default: 'normal' },
    hint: { type: 'select', label: 'Table tennis: path hint', options: ['auto', 'on', 'off'], default: 'auto', tip: 'auto = only against an Easy rival' },
  },
  buildMesh: (part, kit) => {
    const g = kit.group(), wood = 0x2f6fe6, c = SPORT_COL[part.props?.sport] ?? 0xffc61a;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const leg = kit.cyl(0.05, 0.06, 2.0, 0xdfe4f2, 8); leg.position.set(sx * 0.45, 0, sz * 0.45); leg.rotation.set(sz * 0.06, 0, -sx * 0.06); g.add(leg); }
    for (let i = 0; i < 4; i++) { const rung = kit.box(0.9, 0.05, 0.05, 0xdfe4f2); rung.position.set(0, 0.4 + i * 0.4, -0.47); g.add(rung); }
    const seat = kit.roundedBox(1.0, 0.16, 1.0, 0.05, wood); seat.position.y = 2.0; g.add(seat);
    const back = kit.roundedBox(1.0, 0.8, 0.12, 0.05, wood); back.position.set(0, 2.15, 0.45); g.add(back);
    const board = kit.roundedBox(1.2, 0.55, 0.1, 0.06, 0x1c2033); board.position.set(0, 2.55, 0.5); g.add(board);
    for (const [x, col] of [[-0.3, 0xff8a5c], [0.3, 0x5a95ff]]) { const d = kit.box(0.4, 0.3, 0.02, col); d.position.set(x, 2.67, 0.44); g.add(d); }
    const pole = kit.cyl(0.03, 0.03, 0.7, 0xdfe4f2, 6); pole.position.set(0.45, 3.1, 0.45); g.add(pole);
    const flag = kit.group(); flag.name = 'flag'; flag.position.set(0.45, 3.5, 0.45); const fl = kit.box(0.4, 0.26, 0.02, c); fl.position.set(0.2, 0, 0); flag.add(fl); g.add(flag);
    const ball = kit.sphere(0.16, c); ball.position.set(-0.3, 2.16, -0.2); g.add(ball);
    return g;
  },
  colliders: () => [cyl(0.6, 2.2)],
  create: (part, ctx) => new VolleyController(part, ctx),
};

// ------------------------------------------------------------------ rival / partner
const volleyRival = {
  id: 'volley_rival', category: 'sports', label: 'Volley Rival', tags: ['volley', 'rival', 'ai', 'tennis', 'volleyball', 'badminton', 'dodgeball', 'opponent', 'partner'],
  description: 'AI player for the nearest Volley Court: runs to where the ball will come down and hits it back (misses more at low skill). Team "player" = your doubles partner.',
  size: [0.9, 1.7, 0.9], scaleMode: 'none',
  props: {
    team: { type: 'select', label: 'Team', options: ['rival', 'player'], default: 'rival' },
    skill: { type: 'number', label: 'Skill (1-5)', default: 3, min: 1, max: 5, step: 1 },
    name: { type: 'text', label: 'Name', default: '' },
    num: { type: 'number', label: 'Shirt number', default: 9, min: 0, max: 99, step: 1 },
  },
  buildMesh: (part, kit) => { const m = volleyPlayerMesh(kit, { team: part.props?.team, num: Math.max(0, Math.min(99, +part.props?.num || 9)) }); return m; },
  create: (part, ctx) => new VolleyAI(part, ctx),
};

// ------------------------------------------------------------------ balls
const pingpong = defineProp({ id: 'volley_pingpong_ball', label: 'Ping-Pong Ball', radius: 0.12, mass: 0.2, bounce: 0.84, gravityScale: 0.8, throwSpeed: 14, carry: 'hand', shape: 'ball', color: 0xfff2dc, category: 'sports', tags: ['volley', 'table tennis', 'ball'], description: 'Tiny, light and very bouncy. Made for Table Tennis on a Volley Court.' });
// decorative ball cart (scenery)
const ballCart = {
  id: 'volley_ball_cart', category: 'sports', label: 'Ball Cart', tags: ['volley', 'tennis', 'decor', 'basket'], description: 'Wire cart piled with tennis balls and shuttlecocks (scenery).',
  size: [1, 1.1, 0.8], scaleMode: 'uniform', props: {},
  buildMesh: (part, kit) => {
    const g = kit.group();
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const l = kit.cyl(0.025, 0.025, 0.7, 0xb8c0d8, 6); l.position.set(sx * 0.4, 0.05, sz * 0.3); g.add(l); const w = kit.sphere(0.06, 0x2a3252); w.position.set(sx * 0.4, 0, sz * 0.3); g.add(w); }
    const bin = kit.box(0.9, 0.35, 0.7, 0x9aa3c7, { transparent: true, opacity: 0.5 }); bin.position.y = 0.7; g.add(bin);
    for (let i = 0; i < 14; i++) { const b = kit.sphere(0.09, i % 4 ? 0xd7f04a : 0xffffff); b.position.set(((i % 5) - 2) * 0.16, 0.72 + Math.floor(i / 5) * 0.12, ((i * 7) % 3 - 1) * 0.18); g.add(b); }
    const r = racketMesh(kit, 'tennis'); r.position.set(0.3, 1.05, 0); r.rotation.set(0.2, 0, -1.1); g.add(r);
    return g;
  },
  colliders: () => [box(0.9, 1.05, 0.7)],
};

// ------------------------------------------------------------------ showcase: Net Sports Park
function buildVolleyShowcase() {
  const P = []; let n = 0;
  const add = (type, pos, o = {}) => P.push({ id: 'vp' + ++n, type, pos, rot: 0, yaw: o.yaw || 0, scale: o.scale || [1, 1, 1], props: o.props || {} });
  const Y = 1, CZ = 3;
  add('ground_slab', [0, 0, 0], { scale: [9, 1, 7] });
  add('start', [0, Y, -20]);
  const courts = [
    { sport: 'tennis', x: -27, ctrl: { target: 2, winLevel: true }, ais: [{ skill: 3, name: 'Ace Avery', num: 1 }] },
    { sport: 'volleyball', x: -12, ctrl: { target: 7, winLevel: false }, ais: [{ skill: 3, num: 4 }, { skill: 2, num: 7 }, { team: 'player', skill: 3, num: 10 }] },
    { sport: 'badminton', x: 1, ctrl: { target: 7, winLevel: false }, ais: [{ skill: 3, name: 'Birdie Bo', num: 3 }] },
    { sport: 'tabletennis', x: 12, ctrl: { target: 11, bestOf: '1', difficulty: 'choose', personality: 'allround', winLevel: false }, ais: [{ skill: 3, name: 'Paddle Pip', num: 8 }] },
    { sport: 'dodgeball', x: 27, ctrl: { target: 5, winLevel: false, balls: 4 }, ais: [{ skill: 2, num: 2 }, { skill: 3, num: 5 }, { skill: 2, num: 6 }, { team: 'player', skill: 3, num: 11 }] },
  ];
  for (const c of courts) {
    const D = courtDims(c.sport, {});
    add('volley_net', [c.x, Y, CZ], { props: { sport: c.sport } });
    add('volley_controller', [c.x - D.halfW - D.margin + 0.8, Y, CZ - D.halfLen - D.margin - 1.6], { yaw: 180, props: { sport: 'auto', ...c.ctrl } });
    const riv = c.ais.filter((a) => a.team !== 'player'), par = c.ais.filter((a) => a.team === 'player');
    riv.forEach((a, i) => add('volley_rival', [c.x + (riv.length > 1 ? (i - (riv.length - 1) / 2) * D.halfW * 0.8 : 0), Y + D.floor, CZ + (D.table ? D.halfLen + 1.1 : D.halfLen * 0.6)], { yaw: 180, props: { team: 'rival', ...a } }));
    par.forEach((a) => add('volley_rival', [c.x + D.halfW * 0.45, Y + D.floor, CZ - D.halfLen * 0.55], { props: { ...a } }));
    // bleachers behind the far baseline
    add('champ_bleachers', [c.x, Y, CZ + D.halfLen + D.margin + 2.2], { yaw: 180 });
  }
  // R3-A wayfinding: what to do, stated at the start (tennis is the court that wins the park)
  add('signpost', [-2.6, Y, -15], { scale: [1.3, 1.3, 1.3], props: { text: 'Walk onto any court to play!' } });
  add('signpost', [2.6, Y, -15], { scale: [1.3, 1.3, 1.3], props: { text: 'Beat Ace Avery at tennis to win' } });
  add('volley_ball_cart', [-21.5, Y, -9.5]); add('volley_ball_cart', [6.5, Y, -8.5], { yaw: 30 });
  for (const [x, z, v] of [[-33, -24, 'pine'], [-20, -25, ''], [20, -25, ''], [33, -24, 'pine'], [-34, 24, ''], [34, 24, 'pine'], [-6, -24, 'pine'], [7, -24, '']]) add('tree', [x, Y, z], v ? { props: { variant: v } } : {});
  for (const [x, z] of [[-4, -16], [4, -16], [-14, -13], [16, -13]]) add('flowers', [x, Y, z]);
  return {
    version: 1, name: 'Net Sports Park', settings: { sky: 'day', killY: -20, timeLimit: 0, gravity: 1, objectives: [
      { type: 'score', tag: 'volley', count: 1, label: 'Warm-up: walk onto a court and score a point', optional: true }], objectiveMode: 'all' }, parts: P,


  };
}
let _show = null;
export const volleyShowcase = () => (_show ||= buildVolleyShowcase());
void THREE; void SPORT_LABEL;

export default [volleyNet, volleyController, volleyRival, pingpong, ballCart].filter(Boolean);
