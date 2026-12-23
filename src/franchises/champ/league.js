// champ SIGNATURE GENRE: the sports league with brackets (PLAN4 section 3; mode kit K2). Three real minigame sports, each a palette
// station (walk up, {action} to play: the minigame takes over the view), and a League Board that runs an eight-entrant knock-out
// cup across them: quarter-final, semi-final, final, each on the next sport in the board's order, each rival a tier stronger.
//   champ_arena_airpuck    Air Puck table   (air hockey: first to N; real puck physics, mallet speed caps)
//   champ_arena_spotkick   Spot Kick pitch  (a penalty shootout: you kick and keep in turn, the keeper reads habits)
//   champ_arena_curling    Stone Slide sheet (curling: ends of 4 stones each, draws / guards / take-outs, sweeping)
//   champ_league_board     the bracket board: entrants, results, the next match lit up; ties the cup to the level's mode card
// The minigames live in sports/ (lazy chunk: imported on the first match). Their rival AIs are balance-tested by sims
// (dev/qa/w4_champ_sports.mjs: a decent human-like player is a coin flip against Club, wins most against Rookie, rarely beats a
// Champion; the obvious exploits (park in the goal, always the same corner, stand in the middle, hurl every stone) lose).
// Mode kit: with level.ext.mode (e.g. {win: 'score', target: 3, scoreVar: 'Wins', lives: 2}) every won match is addScore(1) and a
// lost one loseLife() (the round is replayed against the same rival while lives remain); with no mode card the final wins the
// level (ctx.game.win) and a loss just lets you try again. Stations also work alone (no board): pick the level on the intro card;
// a win pulses the station's channel. Rules: ctx.events 'champLeague' {kind: 'match' | 'champion', won, round, sport, rival}.
import { strikeBtn } from '../../input/strike.js';
import * as THREE from 'three';
import { Mech, num, str, chan, toast } from '../../parts/mech_util.js';
import { box } from '../../collision/shapes.js';
import { MinigamePrompt } from '../../ui/minigames/prompt.js';
import { fillFit } from '../../gfx/signText.js';
import { C } from './models.js';
import { airTableMesh, pitchMesh, sheetMesh, AP, SK, CU, figure } from './sports/models.js';
import { hype } from './hype.js';

export const SPORTS = { airpuck: 'Air Puck', spotkick: 'Spot Kick', curling: 'Stone Slide' };
export const TIER_LABEL = { easy: 'Rookie', medium: 'Club', hard: 'Pro', pro: 'Champion' };
const ROUND = ['Quarter-final', 'Semi-final', 'Final'];
export const CUPS = {
  rookie: { label: 'Rookie Cup', tiers: ['easy', 'easy', 'medium'] },
  club: { label: "Champions' Cup", tiers: ['easy', 'medium', 'hard'] },
  champions: { label: 'Grand Slam', tiers: ['medium', 'hard', 'pro'] },
};
const ENTRANTS = [
  ['Juno Splitsecond', 0xe0453a], ['Tess Topspin', 0xd7f04a], ['Big Benny Bumper', 0x8a5cff], ['Mo Marathon', 0x2ec4b6],
  ['Rita Rebound', 0xff7ab8], ['Captain Clutch', 0x23306b], ['The Unbeaten Mascot', 0xffc61a],
];
const RATING = { easy: 1, medium: 2, hard: 3, pro: 4 };
function lcg(seed) { let s = (seed >>> 0) || 1; return () => ((s = (Math.imul(s, 1103515245) + 12345) >>> 0) / 4294967296); }
const sound = (ctx, n, o) => { try { ctx?.audio?.play?.(n, o || {}); } catch (e) {} };

// ================================================================================================================ the league state
// One per World (the first League Board makes it). Entrants 0 = you; bracket slots QF: (0,1) (2,3) (4,5) (6,7); SF: winners of
// (0,1)+(2,3), (4,5)+(6,7); F. The other matches are decided by the entrants' form (seeded, so a retry replays the same cup).
export class League {
  constructor(ctx, board) {
    this.ctx = ctx; this.board = board; const p = board.part.props || {};
    this.cup = CUPS[p.cup] || CUPS.club; this.order = String(p.order || 'airpuck,spotkick,curling').split(',').map((s) => s.trim()).filter((s) => SPORTS[s]);
    if (!this.order.length) this.order = ['airpuck', 'spotkick', 'curling'];
    const r = lcg(num(board.part, 'seed', 7)); const pool = ENTRANTS.map((e, i) => ({ name: e[0], color: e[1], i })).sort(() => r() - 0.5);
    this.entrants = [{ name: 'YOU', color: C.track, you: true }, ...pool.map((e, i) => ({ ...e, form: [1, 2, 2, 2, 3, 3, 3][i] }))];
    this.round = 0; this.winners = [[], [], []]; this.done = false; this.lost = 0; this.rng = r;
    this._simRound(0);
  }
  get roundName() { return ROUND[Math.min(2, this.round)]; }
  sportOf(round = this.round) { return this.order[round % this.order.length]; }
  tierOf(round = this.round) { return this.cup.tiers[Math.min(2, round)]; }
  // who you meet this round (the entrant in your slot's pair)
  opponent() { const W = this.round === 0 ? this.entrants : this.winners[this.round - 1]; const me = W.findIndex((e) => e?.you); const o = W[me ^ 1]; return o || null; }
  _simRound(rd) { // decide every other match of this round by form (yours waits for you)
    const W = rd === 0 ? this.entrants : this.winners[rd - 1]; const out = this.winners[rd];
    for (let i = 0; i + 1 < W.length; i += 2) { const a = W[i], b = W[i + 1]; if (!a || !b || a.you || b.you) continue; const pa = (a.form || 2) / ((a.form || 2) + (b.form || 2)); out[i / 2] = this.rng() < pa ? a : b; }
  }
  report(won) {
    if (this.done) return; const ctx = this.ctx, M = ctx.kits?.mode, opp = this.opponent(), rd = this.round, name = ROUND[rd], sport = this.sportOf();
    try { ctx.events?.emit?.('champLeague', { kind: 'match', won, round: rd + 1, roundName: name, sport, rival: opp?.name }); } catch (e) {}
    if (won) {
      const W = rd === 0 ? this.entrants : this.winners[rd - 1]; const me = W.findIndex((e) => e?.you); this.winners[rd][me >> 1] = W[me];
      try { hype(ctx)?.add?.(25, name + ' won'); } catch (e) {}
      this.round++;
      if (this.round >= 3) { this.done = true; try { ctx.events?.emit?.('champLeague', { kind: 'champion', cup: this.cup.label }); } catch (e) {} toast(ctx, `CHAMPIONS! You won the ${this.cup.label}!`); }
      else { this._simRound(this.round); toast(ctx, `${name} won! Next: the ${this.roundName} at ${SPORTS[this.sportOf()]} vs ${this.opponent()?.name}`); }
      if (M?.addScore) M.addScore(1, { source: name, noCombo: true });
      else if (this.done) { try { ctx.game?.win?.(); } catch (e) {} }
    } else {
      this.lost++;
      if (M?.loseLife && M.cfg?.lives > 0) M.loseLife(`Knocked out in the ${name}`);
      else if (M?.endGame && M.cfg?.on) M.endGame(false, `Knocked out in the ${name}`);
      else toast(ctx, `Knocked out in the ${name}... shake hands and try again!`);
    }
    this.board?.redraw();
  }
}
export const leagueOf = (ctx) => ctx?.champLeague || null;

// ================================================================================================================ the board
class LeagueBoard extends Mech {
  constructor(part, ctx) {
    super(part, ctx); this.alwaysActive = true; this.face = this.object3D.getObjectByName('face');
    if (!ctx.champLeague) ctx.champLeague = new League(ctx, this); this.league = ctx.champLeague; this._drawn = '';
  }
  redraw() {
    const L = this.league; if (!this.face || typeof document === 'undefined' || document.__qaStub) return;
    const key = JSON.stringify([L.round, L.done, L.winners.map((w) => w.map((e) => e?.name || ''))]); if (key === this._drawn) return; this._drawn = key;
    const cv = this._cv || (this._cv = document.createElement('canvas')); cv.width = 1024; cv.height = 576; const g = cv.getContext('2d'); if (!g) return;
    g.fillStyle = '#14182e'; g.fillRect(0, 0, 1024, 576); g.fillStyle = '#ffc61a'; g.textAlign = 'center'; fillFit(g, L.cup.label.toUpperCase(), 512, 54, 900, { size: 40, min: 20, weight: 900 });
    g.textAlign = 'left'; const colX = [40, 290, 540, 790], slotW = 200, slotH = 44, top = 92;
    const drawSlot = (x, y, e, hot, out) => { g.fillStyle = hot ? '#ffc61a' : out ? '#2a2f4a' : '#23306b'; g.fillRect(x, y, slotW, slotH); g.fillStyle = e ? '#' + (e.color ?? 0xffffff).toString(16).padStart(6, '0') : '#555'; g.fillRect(x, y, 10, slotH); g.fillStyle = hot ? '#1a1a1a' : out ? '#8a90a8' : '#fff'; fillFit(g, e ? e.name : '?', x + 18, y + 30, slotW - 24, { size: 22, min: 12, weight: 800 }); };
    const opp = L.opponent();
    for (let i = 0; i < 8; i++) { const e = L.entrants[i]; const y = top + i * 56; const out = L.winners[0][i >> 1] && L.winners[0][i >> 1] !== e; drawSlot(colX[0], y, e, L.round === 0 && (e.you || e === opp), out); }
    for (let i = 0; i < 4; i++) { const e = L.winners[0][i]; const y = top + 28 + i * 112; const out = L.winners[1][i >> 1] && L.winners[1][i >> 1] !== e; drawSlot(colX[1], y, e, L.round === 1 && e && (e.you || e === opp), out); }
    for (let i = 0; i < 2; i++) { const e = L.winners[1][i]; const y = top + 84 + i * 224; const out = L.winners[2][0] && L.winners[2][0] !== e; drawSlot(colX[2], y, e, L.round === 2 && e && (e.you || e === opp), out); }
    drawSlot(colX[3], top + 196, L.winners[2][0], L.done, false);
    g.strokeStyle = '#ffffff55'; g.lineWidth = 3; for (let c = 0; c < 3; c++) { const n = [8, 4, 2][c], step = [56, 112, 224][c], off = [0, 28, 84][c]; for (let i = 0; i < n; i += 2) { const y1 = top + off + i * step + slotH / 2, y2 = y1 + step, xm = colX[c] + slotW + 25; g.beginPath(); g.moveTo(colX[c] + slotW, y1); g.lineTo(xm, y1); g.lineTo(xm, y2); g.lineTo(colX[c] + slotW, y2); g.moveTo(xm, (y1 + y2) / 2); g.lineTo(colX[c + 1], (y1 + y2) / 2); g.stroke(); } }
    g.fillStyle = '#fff'; ROUND.forEach((r, i) => fillFit(g, `${r}: ${SPORTS[L.sportOf(i)]} (${TIER_LABEL[L.tierOf(i)]})`, colX[i] + 4, 560, 240, { size: 17, min: 10, weight: 700 }));
    g.fillStyle = '#ffe14d'; fillFit(g, L.done ? 'CHAMPIONS!' : `Next: ${L.roundName} vs ${opp?.name || '?'}`, colX[3], top + 300, 230, { size: 22, min: 12, weight: 900 });
    const tex = this._tex || (this._tex = new THREE.CanvasTexture(cv)); tex.needsUpdate = true; try { tex.colorSpace = THREE.SRGBColorSpace; } catch (e) {}
    this.face.material = new THREE.MeshBasicMaterial({ map: tex });
  }
  step() { if (!this._first) { this._first = true; this.redraw(); } }
}
function boardMesh(part, kit) {
  const g = kit.group(); for (const s of [-1, 1]) { const post = kit.box(0.4, 6.4, 0.4, C.navy); post.position.set(s * 4.4, 0, -0.1); g.add(post); }
  const frame = kit.roundedBox(9.4, 5.6, 0.4, 0.15, C.gold); frame.position.set(0, 2.2, 0); g.add(frame);
  const face = new THREE.Mesh(new THREE.PlaneGeometry(8.8, 4.95), kit.mat(0x14182e)); face.name = 'face'; face.position.set(0, 2.2 + 2.8, 0.21); g.add(face);
  const cap = kit.roundedBox(4, 0.8, 0.5, 0.2, C.track); cap.position.set(0, 7.7, 0); g.add(cap);
  for (const s of [-1, 1]) { const st = kit.sphere(0.35, C.gold, { emissive: 0x664400 }); st.position.set(s * 1.6, 7.75, 0.1); g.add(st); }
  return g;
}
export const leagueBoard = {
  id: 'champ_league_board', category: 'contraptions', franchise: 'champ', label: 'League Bracket Board', tier: 1, signature: true, w4: true,
  tags: ['champ', 'league', 'bracket', 'tournament', 'cup', 'sports', 'minigame', 'mode', 'signature', 'genre'], size: [9.6, 8.2, 0.6], scaleMode: 'none',
  description: 'Runs an eight-entrant knock-out cup across the sports stations in this level: quarter-final, semi-final and final, each on the next sport and each rival a level tougher. It shows the bracket and lights the next match. With a mode card (Level Settings: How to win, e.g. Score target 3, Lives 2) every won match scores 1 and a lost one costs a life.',
  props: { cup: { type: 'select', label: 'Cup', options: Object.keys(CUPS), default: 'club', tip: 'rookie: Rookie, Rookie, Club. club: Rookie, Club, Pro. champions: Club, Pro, Champion' },
    order: { type: 'text', label: 'Sport order', default: 'airpuck,spotkick,curling', tip: 'Sport for each round, comma separated: airpuck, spotkick, curling' },
    seed: { type: 'number', label: 'Draw (seed)', default: 7, min: 1, max: 999, step: 1, tip: 'Shuffles who is in the cup and how the other matches go' } },
  buildMesh: (part, kit) => boardMesh(part, kit), colliders: () => [box(9.6, 8, 0.5, [0, 0, 0])], create: (part, ctx) => new LeagueBoard(part, ctx),
};

// ================================================================================================================ the stations
class Station extends Mech {
  constructor(part, ctx, sport) { super(part, ctx); this.sport = sport; this.alwaysActive = true; this.prompt = null; this.lamp = this.object3D.getObjectByName('lamp'); }
  get hostsLeague() { const L = leagueOf(this.ctx); if (!L || L.done) return false; const mine = [...(this.ctx.world?.entities || [])].filter((e) => e instanceof Station && e.sport === L.sportOf()); return mine[0] === this || (!mine.length && this.sport === 'airpuck'); }
  near() { const l = this.playerLocal(); if (!l) return false; const R = this.reach(); return Math.abs(l.x) < R[0] && Math.abs(l.z - R[2]) < R[1] && Math.abs(l.y) < 3; }
  step(dt) {
    const ctx = this.ctx; const L = leagueOf(ctx); const host = this.hostsLeague;
    if (this.lamp) this.lamp.visible = host && (Math.floor(this.t * 2) % 2 === 0);
    if (this.mini || this._opening) { this.prompt?.show(null); return; }
    const near = this.near();
    if (near && !this.prompt && typeof document !== 'undefined') this.prompt = new MinigamePrompt();
    if (this.prompt) {
      if (!near) this.prompt.show(null);
      else if (L && !L.done && !host) this.prompt.show({ title: SPORTS[this.sport], sub: `Cup: the ${L.roundName} is at ${SPORTS[L.sportOf()]}`, key: '{action}', verb: 'Practise' });
      else if (L && host) { const o = L.opponent(); this.prompt.show({ title: `${L.roundName}: ${SPORTS[this.sport]}`, sub: `vs ${o?.name} (${TIER_LABEL[L.tierOf()]})`, key: '{action}', verb: 'Play' }); }
      else this.prompt.show({ title: SPORTS[this.sport], sub: 'a match against a rival of your choice', key: '{action}', verb: 'Play' });
    }
    const inp = ctx.input; if (near && (inp?.action?.pressed || strikeBtn(inp)?.pressed)) this.open();
  }
  open() {
    if (this.mini || this._opening) return; this._opening = true; const ctx = this.ctx, L = leagueOf(ctx), host = this.hostsLeague && L, p = this.part.props || {};
    const tierProp = str(this.part, 'tier', 'auto'); const opp = host ? L.opponent() : null;
    const cfg = { sport: this.sport, tier: host ? L.tierOf() : tierProp === 'auto' ? 'choose' : tierProp, rivalName: opp?.name || p.rival || 'Rival', target: num(this.part, 'target', host ? 5 : 7), ends: num(this.part, 'ends', 2), hint: str(this.part, 'hint', 'auto'),
      seed: (num(this.part, 'seed', 1) * 7919 + (host ? L.round * 31 + L.lost * 7 : 0) + (this._plays = (this._plays || 0) + 1)) | 0, title: host ? L.roundName.toUpperCase() : '', sub: host ? `${L.cup.label} · ${TIER_LABEL[L.tierOf()]}` : '' };
    import('./sports/mode.js').then(({ SportsMode }) => {
      this._opening = false; if (this.disposed) return;
      this.mini = new SportsMode(this, ctx, { ...cfg, onExit: (res) => this._done(res, !!host) }); this.mini.open();
    }).catch((e) => { this._opening = false; console.error('[champ sport]', e); });
  }
  _done(res, league) {
    this.mini = null; const ctx = this.ctx;
    if (!res.over) return; // left mid-match: nothing counts
    if (league) leagueOf(ctx)?.report(res.won);
    else if (res.won) { const ch = chan(this.part, 'channel', ''); if (ch) { try { ctx.signals?.set?.(ch, true); setTimeout(() => { try { ctx.signals?.set?.(ch, false); } catch (e) {} }, 1000); } catch (e) {} } try { hype(ctx)?.add?.(15, SPORTS[this.sport] + ' win'); } catch (e) {} try { ctx.kits?.mode?.addScore?.(1, { source: SPORTS[this.sport], noCombo: true }); } catch (e) {} }
    try { ctx.events?.emit?.('champSport', { sport: this.sport, won: res.won, score: res.score, tier: res.tier }); } catch (e) {}
  }
  dispose() { this.prompt?.dispose?.(); this.prompt = null; this.mini?.exit?.('closed'); super.dispose?.(); }
}
const STATION_PROPS = (extra = {}) => ({
  tier: { type: 'select', label: 'Rival level', options: ['auto', 'easy', 'medium', 'hard', 'pro'], default: 'auto', tip: 'auto: chosen on the intro card (or by the League Board when this station hosts a cup round). easy Rookie, medium Club, hard Pro, pro Champion' },
  rival: { type: 'text', label: 'Rival name', default: 'Rival' }, hint: { type: 'select', label: 'Aim hints', options: ['auto', 'on', 'off'], default: 'auto', tip: 'auto: only against a Rookie' },
  channel: { type: 'text', label: 'Win channel', default: '', tip: 'Pulsed for a second when you win a match here (not in a cup)' }, seed: { type: 'number', label: 'Seed', default: 1, min: 1, max: 999, step: 1 }, ...extra,
});
function lampOn(kit, g, x, y, z) { const l = kit.sphere(0.22, C.yellow, { emissive: C.yellow, emissiveIntensity: 1.2 }); l.name = 'lamp'; l.position.set(x, y, z); l.visible = false; g.add(l); }
function pennant(kit, g, text, x, y, z, c) { const p = kit.box(0.08, 2.4, 0.08, C.silver); p.position.set(x, y, z); g.add(p); const f = kit.box(0.04, 0.6, 1.1, c); f.position.set(x, y + 1.7, z + 0.55); g.add(f); void text; }
class AirStation extends Station { constructor(part, ctx) { super(part, ctx, 'airpuck'); } reach() { return [AP.W * AP.k / 2 + 1.2, 1.6, -(AP.L * AP.k / 2 + 0.9)]; } }
class KickStation extends Station { constructor(part, ctx) { super(part, ctx, 'spotkick'); this.decor = this.object3D.getObjectByName('keeperDecor'); } reach() { return [2.2, 2.2, -0.5]; } step(dt) { if (this.decor) this.decor.visible = !this.mini; super.step(dt); } }
class SlideStation extends Station { constructor(part, ctx) { super(part, ctx, 'curling'); } reach() { return [2.4, 1.8, -1]; } }
const ST = (o) => ({ category: 'sports', franchise: 'champ', tier: 1, scaleMode: 'none', signature: true, w4: true, ...o, tags: ['champ', 'sports', 'minigame', 'league', 'station', 'genre', ...(o.tags || [])] });
export const arenaAirPuck = ST({ id: 'champ_arena_airpuck', label: 'Air Puck Table', tags: ['air hockey', 'table', 'puck'], size: [3.4, 1.2, 5.8],
  description: 'A giant toy air-hockey table: walk up to your end (-Z) and press Interact to play. Real puck physics; your mallet stays in your half and out of the crease. Rivals from Rookie to Champion.',
  props: STATION_PROPS({ target: { type: 'number', label: 'Goals to win', default: 7, min: 3, max: 15, step: 1 } }),
  buildMesh: (part, kit) => { const g = airTableMesh(kit); lampOn(kit, g, 0, AP.top + 1.4, -(AP.L * AP.k / 2 + 0.3)); pennant(kit, g, 'Air Puck', -(AP.W * AP.k / 2 + 0.6), 0, -(AP.L * AP.k / 2), C.track); return g; },
  colliders: () => [box(AP.W * AP.k + 0.5, AP.top, AP.L * AP.k + 0.5)], create: (part, ctx) => new AirStation(part, ctx) });
export const arenaSpotKick = ST({ id: 'champ_arena_spotkick', label: 'Spot Kick Pitch', tags: ['penalty', 'soccer', 'football', 'goal', 'shootout'], size: [16, 2.6, 17],
  description: 'A penalty spot and a full goal (the part origin is the spot; the goal is 9 m down +Z). Press Interact on the spot for a shootout: five kicks each, you kick and keep in turn, then sudden death. The keeper remembers your favourite corner.',
  props: STATION_PROPS(), buildMesh: (part, kit) => { const g = pitchMesh(kit); lampOn(kit, g, 0, SK.GH * SK.k + 0.6, SK.DIST * SK.k); const k = figure(kit, 1.5, C.lime, C.black, { gloves: C.orange }); k.position.set(0, 0, SK.DIST * SK.k - 0.3); k.rotation.y = Math.PI; k.name = 'keeperDecor'; g.add(k); return g; },
  colliders: () => [box(SK.GW * SK.k, SK.GH * SK.k, 0.1, [0,0,SK.DIST * SK.k + 1.7]), box(16, 0.01, 17, [0, -0.01, SK.DIST * SK.k - 6.5]), box(0.24, SK.GH * SK.k, 0.24, [-SK.GW * SK.k / 2, 0, SK.DIST * SK.k]), box(0.24, SK.GH * SK.k, 0.24, [SK.GW * SK.k / 2, 0, SK.DIST * SK.k]), box(SK.GW * SK.k, 0.3, 1.8, [0, SK.GH * SK.k * 0.99, SK.DIST * SK.k + 0.85])],
  create: (part, ctx) => new KickStation(part, ctx) });
export const arenaCurling = ST({ id: 'champ_arena_curling', label: 'Stone Slide Sheet', tags: ['curling', 'ice', 'stones', 'sheet'], size: [3.6, 0.3, 25],
  description: 'A curling sheet: the hack at the part origin, the house (rings) 21 m down +Z. Press Interact at the hack for a match: ends of four stones each; aim, pick the curl, time the weight, then hold Jump to sweep. Nearest the button scores.',
  props: STATION_PROPS({ ends: { type: 'number', label: 'Ends', default: 2, min: 1, max: 6, step: 1 } }),
  buildMesh: (part, kit) => { const g = sheetMesh(kit); lampOn(kit, g, -(CU.W * CU.k / 2 + 0.6), 2.2, 0); pennant(kit, g, 'Stone Slide', CU.W * CU.k / 2 + 0.6, 0, -0.5, C.foam); return g; },
  colliders: () => [box(CU.W * CU.k + 0.4, 0.01, (CU.BACK + 2) * CU.k, [0, -0.01, (CU.BACK + 1.4) * CU.k / 2 - 1.2])], create: (part, ctx) => new SlideStation(part, ctx) });
export const LEAGUE = [leagueBoard, arenaAirPuck, arenaSpotKick, arenaCurling];
