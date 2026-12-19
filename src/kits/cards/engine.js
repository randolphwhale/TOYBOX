// W3-06 Shelf Scuffle rules engine (design 2.8 / 2.9). Pure and deterministic: the whole duel is one plain object (cloneable), all
// randomness comes from a seeded generator stored in the state, so AI search, replays and dev/qa/w3_cards.test.mjs sims agree.
//
// Board: each side has a Shelf of `width` slots (default 4) facing the other: slot i faces slot i (a lane). Slots 0 and width-1 are the edges.
// Turn: Wind (Batteries = your turn number, max 8; statuses tick; Wind-up turns; Grow) -> Draw -> Play (Toys into empty slots arrive
// Boxed, Tricks, Gadgets on lanes, a Scene, one Nudge for 1) -> End: Scuffle (Zap + turrets, then lanes left to right: the attacker
// deals its Power to the Toy opposite or to the Toybox; only the attacker deals damage) -> Tidy. Shoved past an edge = falls off:
// back to hand Dented (+1 cost). Toybox at 0 Stuffing loses.
//
// API
//   newDuel({decks:[[ids],[ids]], names, seed, first, rules, quirk}) -> state
//   legal(S) -> [action]   action: {type:'play', i, slot?, tgt?:{side, slot} | {lane}} | {type:'nudge', from, to} | {type:'mull'} | {type:'end'}
//   apply(S, action) -> events[]   (mutates S; events also go to the hook set by setEventHook(fn(ev, S)) for the UI)
//   costOf(S, side, i), canPlay(S, i), targetsFor(S, i) -> [{side, slot} | {lane}], slotsFor(S, i) -> [slot]
//   effPow(S, side, slot), isHidden(S, side, slot), sceneKind(S), preview(S) -> per-lane scuffle forecast for the active player
//   clone(S), endTurn(S) (also via apply {type:'end'}), simulateEnd(S) (scuffle + tidy on a clone, no turn switch) -> clone
//   DEFAULT_RULES, toyCard(t) (the card behind a shelf Toy)
import { getCard } from './gen.js';
import { QUIRKS } from './data.js';

export const DEFAULT_RULES = { width: 4, stuffing: 20, batteryCap: 8, handMax: 8, hand0: 4, draw: 1, shoveBonus: 0, costMod: 0 };
const MAX_ACTIONS_PER_TURN = 60;
let HOOK = null;
export function setEventHook(fn) { HOOK = typeof fn === 'function' ? fn : null; }

// ------------------------------------------------------------------ rng (state lives in S.rs)
function rnd(S) { S.rs = (S.rs + 0x6d2b79f5) | 0; let t = S.rs; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
const rint = (S, n) => Math.floor(rnd(S) * n);
function shuffle(S, a) { for (let i = a.length - 1; i > 0; i--) { const j = rint(S, i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; }
const hashStr = (s) => { let h = 0x811c9dc5; s = String(s); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); } return h | 0; };

// ------------------------------------------------------------------ clone (hand-written: much faster than structuredClone in AI search)
const cToy = (t) => (t ? { ...t, kw: { ...t.kw } } : null);
const cP = (p) => ({ ...p, deck: p.deck.slice(), hand: p.hand.map((h) => ({ ...h })), discard: p.discard.slice(), shelf: p.shelf.map(cToy), gad: p.gad.map((g) => (g ? { ...g } : null)) });
export function clone(S) { return { ...S, rules: S.rules, scene: S.scene ? { ...S.scene } : null, p: [cP(S.p[0]), cP(S.p[1])], ev: [], log: S.log }; }

// ------------------------------------------------------------------ setup
export function newDuel(o = {}) {
  const quirk = QUIRKS[o.quirk] || QUIRKS.none;
  const rules = { ...DEFAULT_RULES, ...(quirk.rules || {}), ...(o.rules || {}) };
  rules.width = Math.max(3, Math.min(5, rules.width | 0 || 4));
  const S = { v: 1, seed: o.seed ?? 1, rs: hashStr('duel:' + (o.seed ?? 1)), turn: 0, active: 0, phase: 'play', winner: -1, rules, quirk: o.quirk || 'none', scene: null, uid: 1, ev: [], log: [], acts: 0, p: [] };
  const names = o.names || ['You', 'Rival'];
  for (let s = 0; s < 2; s++) {
    let deck = (o.decks?.[s] || []).filter((id) => getCard(id));
    if (s === 1 && rules.mirrorMatch && o.decks?.[1]) deck = o.decks[1].slice();
    if (s === 0 && rules.mirrorMatch && o.decks?.[1]) deck = o.decks[1].slice();
    if (rules.deckCut && deck.length > rules.deckCut) deck = deck.slice(0, rules.deckCut);
    const stuff = s === 1 && rules.foeStuffing ? rules.foeStuffing : rules.stuffing;
    S.p.push({ name: names[s], deck: [], hand: [], discard: [], shelf: new Array(rules.width).fill(null), gad: new Array(rules.width).fill(null),
      box: stuff, boxMax: stuff, bat: 0, batMax: 0, turns: 0, nudged: false, played: 0, toysPlayed: 0, fatigue: 0, carry: 0, scrap: 0, manorUsed: false, mulled: false });
    S.p[s].deck = shuffle(S, deck.slice());
  }
  S.first = o.first === 1 ? 1 : o.first === 0 ? 0 : rint(S, 2);
  S.active = S.first;
  for (let s = 0; s < 2; s++) {
    const P = S.p[s];
    for (let i = 0; i < rules.hand0; i++) drawOne(S, s, true);
    if (rules.startToy) placeToken(S, s, rules.startToy.card, rules.startToy.slot);
    if (rules.startWalls) for (let l = 0; l < rules.width; l++) P.gad[l] = { uid: S.uid++, id: 'basic_26', owner: s, g: { kind: 'wall', n: rules.startWalls }, n: rules.startWalls, wind: 0 };
  }
  // the second player gets a Spare Battery and one extra card
  S.p[1 - S.first].hand.push({ uid: S.uid++, id: 'token_spare' }); drawOne(S, 1 - S.first, true); // and one extra card (first-player edge)
  startTurn(S);
  return S;
}
function placeToken(S, side, cardId, slot) {
  const c = getCard(cardId); if (!c) return null; const P = S.p[side];
  if (slot == null) slot = P.shelf.findIndex((x) => !x); if (slot < 0 || slot >= P.shelf.length || P.shelf[slot]) return null;
  const t = makeToy(S, side, { id: cardId }, c); t.boxed = false; P.shelf[slot] = t; return t;
}

// ------------------------------------------------------------------ helpers
const card = (id) => getCard(id) || { id, name: id, type: 'toy', cost: 0, pow: 0, hp: 1, kw: {}, fx: [] };
export const toyCard = (t) => card(t.id);
export const sceneKind = (S) => S.scene?.kind || S.rules.scene || null;
const W = (S) => S.rules.width;
const opp = (s) => 1 - s;
function emit(S, ev) { S.ev.push(ev); if (HOOK) { try { HOOK(ev, S); } catch (e) { console.error('[scuffle hook]', e); } } }
function makeToy(S, side, h, c) {
  const ghost = !!h.ghost;
  const kw = { ...(c.kw || {}) }; if (ghost) delete kw.haunt;
  return { uid: S.uid++, id: c.id, owner: side, pow: ghost ? 1 : c.pow | 0, hp: ghost ? 1 : Math.max(1, c.hp | 0), maxHp: ghost ? 1 : Math.max(1, c.hp | 0), kw, boxed: true,
    soggy: false, burning: 0, frozen: false, stuck: false, bubble: !!kw.bubble, attacked: false, wind: 0, pep: 0, luckyUsed: false, mirrorUsed: false,
    dent: h.dent | 0, ghost, token: !!c.token, sp: ghost ? null : c.sp || null, manored: !!h.manored, cost: c.cost | 0 };
}
export function isHidden(S, side, slot) {
  const t = S.p[side].shelf[slot]; if (!t || t.attacked) return false;
  if (t.kw.hidden) return true;
  const sk = sceneKind(S);
  if (sk === 'night' && (t.cost | 0) <= 2) return true;
  if (sk === 'grass' && (slot === 0 || slot === W(S) - 1)) return true;
  return false;
}
const padOf = (S, side, slot) => { const g = S.p[side].gad[slot]; return g && g.g.kind === 'pad' ? g.g : null; };
function armourOf(S, side, slot) {
  const t = S.p[side].shelf[slot]; let a = t.kw.armour | 0;
  const pad = padOf(S, side, slot); if (pad?.kw === 'armour') a += pad.n | 1;
  if (S.p[side].shelf.some((o) => o && o !== t && o.sp === 'keep')) a += 1;
  return a;
}
function hasKw(S, side, slot, k) {
  const t = S.p[side].shelf[slot]; if (!t) return false; if (t.kw[k]) return true;
  const pad = padOf(S, side, slot); return pad?.kw === k;
}
export function effPow(S, side, slot) {
  const P = S.p[side], t = P.shelf[slot]; if (!t) return 0;
  let p = t.pow + t.pep;
  for (const d of [-1, 1]) { const n = P.shelf[slot + d]; if (n && n.kw.cheer) p += 1; }
  if (t.kw.laststand && P.box <= 8) p += 2;
  if (t.kw.teamup) { const fr = card(t.id).fr; if (fr && P.shelf.some((o) => o && o !== t && card(o.id).fr === fr)) p += 1; }
  if (t.soggy) p -= 1;
  if (sceneKind(S) === 'sun' && slot > 0 && slot < W(S) - 1) p += 1;
  const pad = padOf(S, side, slot); if (pad?.also === 'pow') p += 1;
  if (t.sp === 'sphinx' && isHidden(S, side, slot)) p += 2;
  return Math.max(0, p);
}
export function effHp(S, side, slot) { const t = S.p[side].shelf[slot]; if (!t) return 0; let h = t.hp; if (t.kw.teamup) { const fr = card(t.id).fr; if (fr && S.p[side].shelf.some((o) => o && o !== t && card(o.id).fr === fr)) h += 1; } return h; }
const immovable = (S, t, slot) => !t || t.kw.anchored || t.stuck || (S.rules.anchorSlot != null && slot === S.rules.anchorSlot);
const slotOf = (S, side, uid) => S.p[side].shelf.findIndex((x) => x && x.uid === uid);
function checkWin(S) {
  if (S.phase === 'over') return true;
  const a = S.p[0].box <= 0, b = S.p[1].box <= 0;
  if (a || b) { S.phase = 'over'; S.winner = a && b ? opp(S.active) : a ? 1 : 0; emit(S, { k: 'win', side: S.winner }); return true; }
  return false;
}

// ------------------------------------------------------------------ cards in hand
export function costOf(S, side, i) {
  const h = S.p[side].hand[i]; if (!h) return 99; const c = card(h.id);
  if (h.zero) return 0;
  let k = h.ghost ? 1 : (c.cost | 0);
  k += (h.dent | 0) + (h.mod | 0);
  if (!c.token) k += S.rules.costMod | 0;
  if (c.type === 'trick') { if (sceneKind(S) === 'market') k -= 1; if (S.p[side].shelf.some((t) => t && t.sp === 'courier')) k -= 1; }
  return Math.max(0, k);
}
export function slotsFor(S, i) {
  const side = S.active, P = S.p[side], h = P.hand[i]; if (!h) return [];
  const c = card(h.id);
  if (c.type === 'toy') return P.shelf.map((t, s) => (t ? -1 : s)).filter((s) => s >= 0);
  if (c.type === 'gadget') return P.gad.map((_, s) => s);
  return [];
}
export function targetsFor(S, i) {
  const side = S.active, h = S.p[side].hand[i]; if (!h) return [];
  const c = card(h.id); if (c.type !== 'trick') return [];
  const out = []; const e = opp(side);
  const bounceMax = (c.fx || []).find((f) => f.do === 'bounce')?.max;
  const okBounce = (t) => !bounceMax || (t.cost | 0) <= bounceMax;
  const needsBounce = (c.fx || []).some((f) => f.do === 'bounce');
  const enemy = () => S.p[e].shelf.forEach((t, s) => { if (t && !isHidden(S, e, s) && (!needsBounce || (okBounce(t) && !immovable(S, t, -1)))) out.push({ side: e, slot: s }); });
  const friend = () => S.p[side].shelf.forEach((t, s) => { if (t && (!needsBounce || okBounce(t))) out.push({ side, slot: s }); });
  switch (c.tgt) {
    case 'enemy': enemy(); break;
    case 'friend': friend(); break;
    case 'anyToy': enemy(); friend(); break;
    case 'lane': for (let l = 0; l < W(S); l++) { const t = S.p[e].shelf[l]; if ((t && !isHidden(S, e, l)) || S.p[e].gad[l]) out.push({ lane: l }); } break;
    default: break;
  }
  return out;
}
export function canPlay(S, i) {
  if (S.phase !== 'play') return false;
  const side = S.active, P = S.p[side], h = P.hand[i]; if (!h) return false;
  if (costOf(S, side, i) > P.bat) return false;
  const c = card(h.id);
  if (c.type === 'toy') return P.shelf.some((t) => !t);
  if (c.type === 'trick' && c.tgt && c.tgt !== 'none') return targetsFor(S, i).length > 0;
  return true;
}
export function legal(S) {
  if (S.phase !== 'play') return [];
  const side = S.active, P = S.p[side], out = [];
  if (S.acts < MAX_ACTIONS_PER_TURN) {
    P.hand.forEach((h, i) => {
      if (!canPlay(S, i)) return;
      const c = card(h.id);
      if (c.type === 'toy' || c.type === 'gadget') for (const slot of slotsFor(S, i)) out.push({ type: 'play', i, slot });
      else if (c.type === 'trick' && c.tgt && c.tgt !== 'none') for (const tgt of targetsFor(S, i)) out.push({ type: 'play', i, tgt });
      else out.push({ type: 'play', i });
    });
    if (!P.nudged && P.bat >= 1 && sceneKind(S) !== 'mud') {
      P.shelf.forEach((t, s) => { if (!t || immovable(S, t, s)) return; for (const d of [-1, 1]) { const to = s + d; if (to >= 0 && to < W(S) && !P.shelf[to] && !(S.rules.anchorSlot === to && false)) out.push({ type: 'nudge', from: s, to }); } });
    }
    if (P.turns === 1 && P.played === 0 && !P.mulled && P.hand.length) out.push({ type: 'mull' });
  }
  out.push({ type: 'end' });
  return out;
}

// ------------------------------------------------------------------ draw / hand
function drawOne(S, side, silent) {
  const P = S.p[side];
  if (!P.deck.length) { P.fatigue++; P.box -= P.fatigue; emit(S, { k: 'fatigue', side, n: P.fatigue }); checkWin(S); return null; }
  const id = P.deck.pop();
  if (P.hand.length >= S.rules.handMax) { P.discard.push(id); emit(S, { k: 'burn', side, id }); return null; }
  const h = { uid: S.uid++, id }; P.hand.push(h); if (!silent) emit(S, { k: 'draw', side, id: side === 0 || S.rules.open ? id : null });
  return h;
}
function addToHand(S, side, h) { const P = S.p[side]; if (P.hand.length >= S.rules.handMax) { emit(S, { k: 'burn', side, id: h.id }); return false; } P.hand.push({ uid: S.uid++, ...h }); emit(S, { k: 'tohand', side, id: h.id }); return true; }

// ------------------------------------------------------------------ damage, topple, fall, movement
// -> {dealt, overflow, toppled}
function damage(S, side, slot, n, o = {}) {
  const P = S.p[side], t = P.shelf[slot]; if (!t || n <= 0) return { dealt: 0, overflow: 0, toppled: false };
  if (o.zap) { if (t.soggy) n += 2; }
  if (!o.pierce) { n -= armourOf(S, side, slot); if (n > 0 && t.bubble) { t.bubble = false; emit(S, { k: 'pop', side, slot }); n = 0; } }
  n = Math.max(0, n);
  if (n <= 0) { emit(S, { k: 'block', side, slot }); return { dealt: 0, overflow: 0, toppled: false }; }
  const before = t.hp; t.hp -= n;
  emit(S, { k: 'dmg', side, slot, n, src: o.src || null });
  let toppled = false, overflow = 0;
  if (t.hp <= 0) { overflow = n - before; toppled = topple(S, side, slot); if (!toppled) overflow = 0; }
  return { dealt: n, overflow: Math.max(0, overflow), toppled };
}
function topple(S, side, slot) {
  const P = S.p[side], t = P.shelf[slot]; if (!t) return false;
  if (t.kw.lucky && !t.luckyUsed) { t.luckyUsed = true; if (rnd(S) < 0.5) { t.hp = 1; emit(S, { k: 'lucky', side, slot, saved: true }); return false; } emit(S, { k: 'lucky', side, slot, saved: false }); }
  P.shelf[slot] = null;
  emit(S, { k: 'topple', side, slot, id: t.id });
  const c = card(t.id);
  if (!t.token && !t.ghost) P.discard.push(t.id);
  let returned = false;
  if (!t.token && !t.ghost && !t.manored && P.shelf.concat([t]).some((o) => o && o.sp === 'manor')) { addToHand(S, side, { id: t.id, zero: true, manored: true }); returned = true; }
  else if (!t.token && !t.ghost && sceneKind(S) === 'manor' && !P.manorUsed) { P.manorUsed = true; addToHand(S, side, { id: t.id, zero: true, manored: true }); returned = true; }
  if (returned) P.discard.pop();
  if (t.kw.haunt && !t.ghost) addToHand(S, side, { id: t.id, ghost: true });
  if (t.kw.scrap) P.scrap += t.kw.scrap | 0;
  if (t.sp === 'cake') for (let i = 0; i < Math.min(3, Math.max(1, t.pow)); i++) addToHand(S, side, { id: 'token_slice' });
  for (const f of c.fx || []) if (f.when === 'topple' && !t.ghost) runFx(S, side, f, { src: t, slot });
  return true;
}
function fall(S, side, slot) {
  const P = S.p[side], t = P.shelf[slot]; if (!t) return;
  P.shelf[slot] = null;
  emit(S, { k: 'fall', side, slot, id: t.id });
  if (!t.token) addToHand(S, side, { id: t.id, dent: (t.dent | 0) + 1, ghost: t.ghost || undefined });
}
function pushOne(S, side, slot, dir) {
  const sh = S.p[side].shelf, t = sh[slot]; if (!t) return true;
  if (immovable(S, t, slot)) return false;
  const nx = slot + dir;
  if (nx < 0 || nx >= sh.length) { fall(S, side, slot); return true; }
  if (sh[nx] && !pushOne(S, side, nx, dir)) return false;
  sh[nx] = t; sh[slot] = null; emit(S, { k: 'move', side, from: slot, to: nx, why: 'shove' });
  return true;
}
function shove(S, side, slot, n) {
  const t = S.p[side].shelf[slot]; if (!t || n <= 0) return;
  n += (S.rules.shoveBonus | 0) + (sceneKind(S) === 'ice' ? 1 : 0);
  const w = W(S); const dir = slot < (w - 1) / 2 ? -1 : slot > (w - 1) / 2 ? 1 : (rnd(S) < 0.5 ? -1 : 1);
  emit(S, { k: 'shove', side, slot, n, dir });
  for (let i = 0; i < n; i++) { const at = slotOf(S, side, t.uid); if (at < 0) break; if (!pushOne(S, side, at, dir)) { emit(S, { k: 'block', side, slot: at }); break; } }
}
function gust(S, side, slot, prefer) {
  const sh = S.p[side].shelf, t = sh[slot]; if (!t || immovable(S, t, slot)) return false;
  const w = sh.length; const near = slot < (w - 1) / 2 ? -1 : 1; const dirs = prefer ? [prefer, -prefer] : [near, -near];
  for (const d of dirs) { const nx = slot + d; if (nx >= 0 && nx < w && !sh[nx]) { sh[nx] = t; sh[slot] = null; emit(S, { k: 'move', side, from: slot, to: nx, why: 'gust' }); return true; } }
  return false;
}
function bounce(S, side, slot) {
  const P = S.p[side], t = P.shelf[slot]; if (!t || t.kw.anchored || t.stuck) return false;
  P.shelf[slot] = null; emit(S, { k: 'bounce', side, slot, id: t.id });
  if (!t.token) addToHand(S, side, { id: t.id, dent: t.dent || undefined, ghost: t.ghost || undefined });
  return true;
}
function setStatus(S, side, slot, st, n) {
  const t = S.p[side].shelf[slot]; if (!t) return;
  if (st === 'soggy') { t.soggy = true; t.burning = 0; }
  else if (st === 'burning') t.burning = Math.max(t.burning, n || 2);
  else if (st === 'frozen') t.frozen = true;
  else if (st === 'stuck') t.stuck = true;
  emit(S, { k: 'status', side, slot, st });
}
function hitBox(S, side, lane, n, o = {}) {
  if (n <= 0) return 0;
  const P = S.p[side];
  if (sceneKind(S) === 'fog' && !o.direct) n = Math.max(1, n - 1);
  const g = lane != null ? P.gad[lane] : null;
  if (g && g.g.kind === 'wall' && !o.direct) {
    const a = Math.min(g.n, n); g.n -= a; n -= a; emit(S, { k: 'wall', side, lane, n: a });
    if (g.n <= 0) { P.gad[lane] = null; P.discard.push(g.id); emit(S, { k: 'gadgetGone', side, lane }); }
  }
  if (n <= 0) return 0;
  P.box -= n; emit(S, { k: 'box', side, n, lane: lane ?? null });
  checkWin(S);
  return n;
}

// ------------------------------------------------------------------ effects
function tgtList(S, side, f, cx) {
  const e = opp(side), slot = cx.slot, out = [];
  const add = (sd, s) => { if (s >= 0 && s < W(S) && S.p[sd].shelf[s]) out.push({ side: sd, slot: s }); };
  switch (f.tgt) {
    case 'opp': add(e, slot); break;
    case 'self': if (cx.src) { const s = slotOf(S, side, cx.src.uid); if (s >= 0) add(side, s); } break;
    case 'neighbours': add(side, slot - 1); add(side, slot + 1); break;
    case 'oppNeighbours': add(e, slot - 1); add(e, slot + 1); break;
    case 'allEnemy': for (let s = 0; s < W(S); s++) add(e, s); break;
    case 'allFriend': for (let s = 0; s < W(S); s++) { const t = S.p[side].shelf[s]; if (t && (!cx.src || t.uid !== cx.src.uid || f.do === 'pep')) add(side, s); } break;
    case 'randEnemy': { const l = []; for (let s = 0; s < W(S); s++) if (S.p[e].shelf[s]) l.push(s); if (l.length) add(e, l[rint(S, l.length)]); break; }
    default: if (cx.target && cx.target.side != null) add(cx.target.side, cx.target.slot); else if (cx.target && cx.target.lane != null) add(e, cx.target.lane);
  }
  return out;
}
function runFx(S, side, f, cx) {
  if (!f || S.phase === 'over') return;
  const e = opp(side);
  const each = (fn) => { for (const t of tgtList(S, side, f, cx)) { if (S.phase === 'over') return; const live = S.p[t.side].shelf[t.slot]; if (live) fn(t.side, t.slot, live); } };
  const n = f.n ?? f.amount ?? 1;
  switch (f.do) {
    case 'dmg': each((sd, s) => damage(S, sd, s, n, { src: cx.src ? { side, slot: cx.slot } : null })); break;
    case 'aoe': for (const sd of f.side === 'all' ? [0, 1] : [e]) for (let s = 0; s < W(S); s++) if (S.p[sd].shelf[s]) damage(S, sd, s, n); break;
    case 'volley': for (let k = 0; k < (f.k || 1); k++) { const l = []; for (let s = 0; s < W(S); s++) if (S.p[e].shelf[s] && !isHidden(S, e, s)) l.push(s); if (!l.length) { hitBox(S, e, null, f.n || 1, { direct: true }); continue; } damage(S, e, l[rint(S, l.length)], f.n || 1); } break;
    case 'face': hitBox(S, e, null, n, { direct: true }); break;
    case 'drainBox': hitBox(S, e, null, n, { direct: true }); S.p[side].box = Math.min(S.p[side].boxMax, S.p[side].box + n); emit(S, { k: 'heal', side, box: true, n }); break;
    case 'heal': each((sd, s, t) => { const a = Math.min(n, t.maxHp - t.hp); if (a > 0) { t.hp += a; emit(S, { k: 'heal', side: sd, slot: s, n: a }); } }); break;
    case 'healBox': { const P = S.p[side]; const a = Math.min(n, P.boxMax - P.box); if (a > 0) { P.box += a; emit(S, { k: 'heal', side, box: true, n: a }); } break; }
    case 'buff': each((sd, s, t) => { t.pow += f.pow | 0; t.hp += f.hp | 0; t.maxHp += f.hp | 0; emit(S, { k: 'buff', side: sd, slot: s, pow: f.pow | 0, hp: f.hp | 0 }); }); break;
    case 'pep': each((sd, s, t) => { t.pep += f.pow | 0; emit(S, { k: 'buff', side: sd, slot: s, pow: f.pow | 0, hp: 0, temp: true }); }); break;
    case 'status': each((sd, s) => setStatus(S, sd, s, f.status, f.n)); break;
    case 'shove': each((sd, s) => shove(S, sd, s, n)); break;
    case 'bounce': each((sd, s, t) => { if (!f.max || (t.cost | 0) <= f.max) bounce(S, sd, s); }); break;
    case 'gust': each((sd, s) => gust(S, sd, s)); break;
    case 'draw': for (let k = 0; k < (f.amount ?? 1); k++) drawOne(S, side); break;
    case 'rummage': { for (let k = 0; k < n; k++) drawOne(S, side); const P = S.p[side]; if (P.hand.length) { let bi = 0; P.hand.forEach((h, i) => { if (card(h.id).cost > card(P.hand[bi].id).cost) bi = i; }); const h = P.hand.splice(bi, 1)[0]; P.deck.unshift(h.id); emit(S, { k: 'rummage', side }); } break; }
    case 'battery': S.p[side].bat += n; emit(S, { k: 'battery', side, n }); break;
    case 'token': for (let k = 0; k < (f.amount ?? 1); k++) addToHand(S, side, { id: f.card }); break;
    case 'giveKw': each((sd, s, t) => { t.kw[f.kw] = (t.kw[f.kw] | 0) + (f.n || 1); if (f.kw === 'bubble') t.bubble = true; emit(S, { k: 'buff', side: sd, slot: s, kw: f.kw }); }); break;
    case 'smashLane': { const l = cx.target?.lane ?? cx.slot; if (l != null && S.p[e].gad[l]) { S.p[e].discard.push(S.p[e].gad[l].id); S.p[e].gad[l] = null; emit(S, { k: 'gadgetGone', side: e, lane: l }); } break; }
    case 'swapEnemy': { const l = []; for (let s = 0; s < W(S); s++) if (S.p[e].shelf[s] && !immovable(S, S.p[e].shelf[s], s)) l.push(s); l.sort((a, b) => effPow(S, e, b) - effPow(S, e, a)); if (l.length >= 2) { const sh = S.p[e].shelf; [sh[l[0]], sh[l[1]]] = [sh[l[1]], sh[l[0]]]; emit(S, { k: 'swap', side: e, a: l[0], b: l[1] }); } break; }
    default: break;
  }
}

// ------------------------------------------------------------------ actions
export function apply(S, a) {
  S.ev = [];
  if (S.phase !== 'play' || !a) return S.ev;
  const side = S.active, P = S.p[side];
  S.acts++;
  if (a.type === 'end') { endTurn(S); return S.ev; }
  if (a.type === 'mull') {
    if (P.mulled || P.played) return S.ev;
    P.mulled = true; const n = P.hand.filter((h) => h.id !== 'token_spare').length; const keep = P.hand.filter((h) => h.id === 'token_spare');
    for (const h of P.hand) if (h.id !== 'token_spare') P.deck.push(h.id);
    P.hand = keep; shuffle(S, P.deck); for (let i = 0; i < n; i++) drawOne(S, side, true);
    emit(S, { k: 'mull', side, n }); return S.ev;
  }
  if (a.type === 'nudge') {
    const t = P.shelf[a.from]; if (!t || P.nudged || P.bat < 1 || immovable(S, t, a.from) || Math.abs(a.to - a.from) !== 1 || P.shelf[a.to] || sceneKind(S) === 'mud') return S.ev;
    P.bat -= 1; P.nudged = true; P.shelf[a.to] = t; P.shelf[a.from] = null; emit(S, { k: 'move', side, from: a.from, to: a.to, why: 'nudge' });
    return S.ev;
  }
  if (a.type !== 'play' || !canPlay(S, a.i)) return S.ev;
  const h = P.hand[a.i], c = card(h.id), k = costOf(S, side, a.i);
  if (c.type === 'toy' || c.type === 'gadget') { if (!slotsFor(S, a.i).includes(a.slot)) return S.ev; }
  if (c.type === 'trick' && c.tgt && c.tgt !== 'none') { const ok = targetsFor(S, a.i).some((t) => (t.lane != null ? t.lane === a.tgt?.lane : t.side === a.tgt?.side && t.slot === a.tgt?.slot)); if (!ok) return S.ev; }
  P.bat -= k; P.hand.splice(a.i, 1);
  const combo = P.played > 0; P.played++;
  emit(S, { k: 'play', side, id: c.id, type: c.type, slot: a.slot ?? null, tgt: a.tgt || null, cost: k });
  if (c.type === 'toy') playToy(S, side, h, c, a.slot, combo);
  else if (c.type === 'trick') playTrick(S, side, h, c, a.tgt, combo);
  else if (c.type === 'gadget') {
    const old = P.gad[a.slot]; if (old) { P.discard.push(old.id); emit(S, { k: 'gadgetGone', side, lane: a.slot }); }
    const g = c.g || { kind: 'wall', n: 3 }; P.gad[a.slot] = { uid: S.uid++, id: c.id, owner: side, g, n: g.n | 0, wind: 0 };
    emit(S, { k: 'gadget', side, lane: a.slot, id: c.id });
  } else if (c.type === 'scene') {
    if (S.scene) S.p[S.scene.owner].discard.push(S.scene.id);
    S.scene = { id: c.id, owner: side, kind: c.scene || 'sun' }; emit(S, { k: 'scene', side, id: c.id, kind: S.scene.kind });
  }
  checkWin(S);
  return S.ev;
}
function playToy(S, side, h, c, slot, combo) {
  const P = S.p[side], e = opp(side);
  const t = makeToy(S, side, h, c); P.shelf[slot] = t;
  if (t.kw.zippy || padOf(S, side, slot)?.kw === 'zippy') t.boxed = false;
  if (sceneKind(S) === 'snow' && (c.cost | 0) >= 5) t.frozen = true;
  if (S.rules.arriveBurning) t.burning = Math.max(t.burning, S.rules.arriveBurning);
  P.toysPlayed++;
  for (const o of P.shelf) if (o && o !== t && o.kw.rally) { o.pep += 1; }
  if (!h.ghost) for (const f of c.fx || []) {
    if (f.when === 'unbox') runFx(S, side, f, { src: t, slot });
    if (f.when === 'combo' && combo) runFx(S, side, f, { src: t, slot });
  }
  // signatures that act on arrival
  if (t.sp === 'crane') { const o = S.p[e].shelf[slot]; if (o) { if (o.pow > t.pow) t.pow = o.pow; if (o.hp > t.hp) { t.hp = o.hp; t.maxHp = Math.max(t.maxHp, o.hp); } for (const [k, v] of Object.entries(o.kw)) if (!(k in t.kw)) t.kw[k] = v; emit(S, { k: 'buff', side, slot, copy: true }); } }
  if (t.sp === 'sphinx') { if (S.p[e].shelf[slot]) bounce(S, e, slot); }
  if (t.sp === 'avalanche') { for (const sd of [0, 1]) for (let s = 0; s < W(S); s++) { const o = S.p[sd].shelf[s]; if (o && o !== t) shove(S, sd, slotOf(S, sd, o.uid), 1); } }
  if (t.sp === 'combiner') { for (const d of [-1, 1]) { const at = slotOf(S, side, t.uid); const n = P.shelf[at + d]; if (n) { t.pow += n.pow; t.hp += n.hp; t.maxHp += n.hp; P.shelf[at + d] = null; if (!n.token) P.discard.push(n.id); emit(S, { k: 'absorb', side, slot: at + d }); } } }
  // an enemy rex opposite bites newcomers
  const rex = S.p[e].shelf[slot]; if (rex && rex.sp === 'rex' && slotOf(S, side, t.uid) === slot) { emit(S, { k: 'attack', side: e, slot, lane: slot, bite: true }); damage(S, side, slot, effPow(S, e, slot), { src: { side: e, slot } }); }
}
function playTrick(S, side, h, c, tgt, combo) {
  const P = S.p[side], e = opp(side);
  let target = tgt || null;
  if (target && target.side === e) { const t = S.p[e].shelf[target.slot]; if (t && t.kw.mirror && !t.mirrorUsed) { t.mirrorUsed = true; const mine = []; P.shelf.forEach((o, s) => { if (o) mine.push(s); }); emit(S, { k: 'mirror', side: e, slot: target.slot }); if (!mine.length) { finishTrick(S, side, h, c); return; } target = { side, slot: mine[rint(S, mine.length)] }; } }
  for (const f of c.fx || []) {
    if (S.phase === 'over') break;
    if (f.when === 'combo' && !combo) continue;
    // a trick's chosen target applies to its targeted verbs; area verbs ignore it
    const cx = { src: null, slot: target?.slot ?? target?.lane ?? null, target };
    runFx(S, side, f, cx);
  }
  finishTrick(S, side, h, c);
}
function finishTrick(S, side, h, c) {
  const P = S.p[side];
  if (c.kw?.echo && !h.echoed) { addToHand(S, side, { id: c.id, mod: (h.mod | 0) + 2, echoed: true }); emit(S, { k: 'echo', side, id: c.id }); }
  else if (!c.token) P.discard.push(c.id);
}

// ------------------------------------------------------------------ turn flow
export function endTurn(S) {
  if (S.phase !== 'play') return;
  scuffle(S); if (S.phase === 'over') return;
  tidy(S); if (S.phase === 'over') return;
  S.active = opp(S.active); startTurn(S);
}
function startTurn(S) {
  const side = S.active, P = S.p[side], e = opp(side);
  S.turn++; S.acts = 0; P.turns++;
  let bat = Math.min(S.rules.batteryCap, P.turns) + P.carry + P.scrap; P.carry = 0; P.scrap = 0;
  if (side === 1 && P.turns === 1 && S.rules.foeBattery) bat += S.rules.foeBattery;
  P.bat = bat; P.batMax = Math.min(S.rules.batteryCap, P.turns);
  P.nudged = false; P.played = 0; P.toysPlayed = 0; P.manorUsed = false;
  emit(S, { k: 'turn', side, turn: P.turns, bat });
  // statuses and wind-ups on the active shelf
  for (let s = 0; s < W(S); s++) {
    const t = P.shelf[s]; if (!t) continue;
    if (t.burning > 0) { t.burning--; damage(S, side, s, 1, { pierce: true }); if (S.phase === 'over') return; }
  }
  for (let s = 0; s < W(S); s++) {
    const t = P.shelf[s]; if (!t) continue;
    if (t.kw.grow) { t.pow += 1; emit(S, { k: 'buff', side, slot: s, pow: 1, hp: 0 }); }
    const c = card(t.id);
    for (const f of c.fx || []) if (f.when === 'windup' && !t.ghost) { t.wind++; if (t.wind >= (f.every || 2)) { t.wind = 0; emit(S, { k: 'windup', side, slot: s }); runFx(S, side, f, { src: t, slot: s }); } }
    if (S.phase === 'over') return;
  }
  // gadgets
  for (let l = 0; l < W(S); l++) {
    const g = P.gad[l]; if (!g) continue;
    if (g.g.kind === 'engine') { g.wind++; if (g.wind >= (g.g.every || 2)) { g.wind = 0; emit(S, { k: 'gadgetFire', side, lane: l }); if (g.g.give === 'draw') drawOne(S, side); else { P.bat += 1; emit(S, { k: 'battery', side, n: 1 }); } } }
  }
  for (let l = W(S) - 1; l >= 0; l--) { const g = P.gad[l]; if (g && g.g.kind === 'conveyor' && P.shelf[l] && l + 1 < W(S) && !P.shelf[l + 1] && !immovable(S, P.shelf[l], l)) { P.shelf[l + 1] = P.shelf[l]; P.shelf[l] = null; emit(S, { k: 'move', side, from: l, to: l + 1, why: 'conveyor' }); } }
  // signatures
  for (const t of P.shelf.slice()) {
    if (!t || slotOf(S, side, t.uid) < 0) continue; const s = slotOf(S, side, t.uid);
    if (t.sp === 'sprouter') { const free = P.shelf.findIndex((x) => !x); if (free >= 0) { placeToken(S, side, 'token_sprout', free); emit(S, { k: 'spawn', side, slot: free }); } }
    if (t.sp === 'kraken') for (let k = 0; k < W(S); k++) { const o = S.p[e].shelf[k]; if (o) { const at = slotOf(S, e, o.uid); if (at >= 0) shove(S, e, at, 1); } }
    if (t.sp === 'loco') { const to = (s + 1) % W(S); if (!P.shelf[to]) { P.shelf[to] = t; P.shelf[s] = null; emit(S, { k: 'move', side, from: s, to, why: 'loco' }); } }
    if (t.sp === 'trophy' && P.shelf.every((x) => x)) { emit(S, { k: 'trophy', side }); hitBox(S, e, null, 4, { direct: true }); }
    if (t.sp === 'galleon') { for (let k = W(S) - 2; k >= 0; k--) { const o = S.p[e].shelf[k]; if (o && !S.p[e].shelf[k + 1] && !immovable(S, o, k)) { S.p[e].shelf[k + 1] = o; S.p[e].shelf[k] = null; emit(S, { k: 'move', side: e, from: k, to: k + 1, why: 'gust' }); } } }
    if (S.phase === 'over') return;
  }
  if (P.shelf.some((t) => t && t.sp === 'ringmaster')) rotate(S, side);
  // scenes
  const sk = sceneKind(S);
  if (sk === 'feast') for (let s = 0; s < W(S); s++) { const t = P.shelf[s]; if (t && t.hp < t.maxHp) { t.hp++; emit(S, { k: 'heal', side, slot: s, n: 1 }); } }
  if (sk === 'storm') for (const sd of [side, e]) { const l = []; for (let s = 0; s < W(S); s++) if (S.p[sd].shelf[s]) l.push(s); if (l.length) { emit(S, { k: 'zap', side: sd, slot: -1 }); damage(S, sd, l[rint(S, l.length)], 1, { pierce: true }); if (S.phase === 'over') return; } }
  if (S.rules.turnToken) addToHand(S, side, { id: S.rules.turnToken });
  // draw (the very first turn of the game skips it)
  if (!(S.turn === 1)) for (let i = 0; i < (S.rules.draw || 1); i++) drawOne(S, side);
  checkWin(S);
}
function rotate(S, side) {
  const sh = S.p[side].shelf; const w = sh.length; if (!sh.some(Boolean)) return;
  const fixed = sh.map((t, s) => !!t && immovable(S, t, s));
  if (fixed.some(Boolean)) return; // something anchored jams the carousel
  const last = sh[w - 1]; for (let s = w - 1; s > 0; s--) sh[s] = sh[s - 1]; sh[0] = last;
  emit(S, { k: 'rotate', side });
}
function attack(S, side, s, done) {
  const P = S.p[side], e = opp(side), E = S.p[e], t = P.shelf[s];
  if (!t || done.has(t.uid)) return; done.add(t.uid);
  if (t.boxed) return;
  if (t.frozen) { t.frozen = false; emit(S, { k: 'thaw', side, slot: s }); return; }
  const times = t.sp === 'loco' ? 2 : 1;
  for (let k = 0; k < times && S.phase !== 'over'; k++) {
    const at = slotOf(S, side, t.uid); if (at < 0) return;
    // Guard pulls the attack into its lane
    let lane = at;
    if (!(E.shelf[at] && E.shelf[at].kw.guard)) for (const d of [-1, 1]) { const g = E.shelf[at + d]; if (g && g.kw.guard) { lane = at + d; break; } }
    const pow = effPow(S, side, at);
    emit(S, { k: 'attack', side, slot: at, lane, pow });
    if (t.kw.smash && E.gad[lane]) { E.discard.push(E.gad[lane].id); E.gad[lane] = null; emit(S, { k: 'gadgetGone', side: e, lane }); }
    const d = E.shelf[lane];
    const floatOver = t.kw.floaty && sceneKind(S) !== 'rain' && (!d || !(d.kw.floaty || hasKw(S, e, lane, 'reach')));
    if (!d || floatOver) {
      let n = pow; if (floatOver && S.rules.floatyDoubleLane === lane) n *= 2;
      const dealt = hitBox(S, e, lane, n, {});
      if (dealt > 0 && t.kw.drain) { P.box = Math.min(P.boxMax, P.box + dealt); emit(S, { k: 'heal', side, box: true, n: dealt }); }
    } else {
      const prickly = (d.kw.prickly | 0) + (padOf(S, e, lane)?.kw === 'prickly' ? padOf(S, e, lane).n | 1 : 0);
      const r = damage(S, e, lane, pow, { pierce: !!t.kw.pierce, src: { side, slot: at } });
      if (r.dealt > 0 && !r.toppled) {
        if (t.kw.sticky) setStatus(S, e, lane, 'stuck');
        if (t.kw.freeze) setStatus(S, e, lane, 'frozen');
        if (t.kw.soak) setStatus(S, e, lane, 'soggy');
        if (t.kw.scorch) setStatus(S, e, lane, 'burning', t.kw.scorch);
      }
      if (r.overflow > 0 && t.kw.trample) { const dealt = hitBox(S, e, lane, r.overflow, {}); if (dealt > 0 && t.kw.drain) { P.box = Math.min(P.boxMax, P.box + dealt); emit(S, { k: 'heal', side, box: true, n: dealt }); } }
      if (S.phase === 'over') return;
      if (t.kw.shove && !r.toppled && E.shelf[lane]) shove(S, e, lane, t.kw.shove | 0);
      if (prickly > 0 && slotOf(S, side, t.uid) >= 0) { emit(S, { k: 'prick', side, slot: slotOf(S, side, t.uid), n: prickly }); damage(S, side, slotOf(S, side, t.uid), prickly, { pierce: true }); }
    }
    if (t.kw.sweep) for (const dd of [-1, 1]) { if (E.shelf[lane + dd]) damage(S, e, lane + dd, pow, { pierce: !!t.kw.pierce, src: { side, slot: at } }); }
    if (t.sp === 'saucer') { let n = 0; for (let l = 0; l < W(S); l++) if (l !== lane && !E.shelf[l]) n++; if (n) hitBox(S, e, null, n, { direct: true }); }
    if (S.phase === 'over') return;
    t.attacked = true;
    const at2 = slotOf(S, side, t.uid);
    if (at2 >= 0) {
      for (const f of card(t.id).fx || []) if (f.when === 'encore' && !t.ghost) runFx(S, side, f, { src: t, slot: at2 });
      if (t.kw.juggle) { const at3 = slotOf(S, side, t.uid); for (const dd of [1, -1]) { const o = P.shelf[at3 + dd]; if (o && !immovable(S, o, at3 + dd) && !immovable(S, t, at3)) { P.shelf[at3 + dd] = t; P.shelf[at3] = o; emit(S, { k: 'swap', side, a: at3, b: at3 + dd }); break; } } }
    }
  }
}
function scuffle(S) {
  const side = S.active, e = opp(side), P = S.p[side];
  emit(S, { k: 'scuffle', side });
  const zapBonus = sceneKind(S) === 'rain' ? 1 : 0;
  for (let s = 0; s < W(S); s++) {
    const t = P.shelf[s]; if (!t || !t.kw.zap) continue;
    if (S.p[e].shelf[s] && !isHidden(S, e, s)) { emit(S, { k: 'zap', side, slot: s }); damage(S, e, s, (t.kw.zap | 0) + zapBonus, { zap: true, src: { side, slot: s } }); }
  }
  for (let l = 0; l < W(S); l++) { const g = P.gad[l]; if (g && g.g.kind === 'turret' && S.p[e].shelf[l]) { emit(S, { k: 'gadgetFire', side, lane: l }); damage(S, e, l, g.g.n | 1, { src: null }); } }
  if (S.phase === 'over') return;
  const done = new Set();
  for (let s = 0; s < W(S); s++) { attack(S, side, s, done); if (S.phase === 'over') return; }
}
function tidy(S) {
  const side = S.active, P = S.p[side];
  for (const t of P.shelf) if (t) { t.pep = 0; if (t.boxed) t.boxed = false; t.soggy = false; t.stuck = false; }
  let bank = 0; for (const t of P.shelf) if (t && t.kw.bank) bank += t.kw.bank | 0; for (const g of P.gad) if (g && g.g.kind === 'bank') bank += g.g.n | 0;
  P.carry = Math.min(bank, Math.max(0, P.bat));
  if (sceneKind(S) === 'wind') for (const sd of [0, 1]) { const sh = S.p[sd].shelf; for (let k = W(S) - 2; k >= 0; k--) if (sh[k] && !sh[k + 1] && !immovable(S, sh[k], k)) { sh[k + 1] = sh[k]; sh[k] = null; emit(S, { k: 'move', side: sd, from: k, to: k + 1, why: 'wind' }); } }
  if (S.rules.rotate) { rotate(S, 0); rotate(S, 1); }
  emit(S, { k: 'tidy', side });
}
// scuffle + tidy on a clone (AI evaluation): no turn switch, events dropped
export function simulateEnd(S) { const C = clone(S); const h = HOOK; HOOK = null; try { scuffle(C); if (C.phase !== 'over') tidy(C); } finally { HOOK = h; } return C; }
// per-lane forecast of the active player's Scuffle: [{lane, kind:'toy'|'box'|'none'|'wall', dmg, topple, fell}], boxDmg, selfDmg
export function preview(S) {
  const side = S.active, e = opp(side);
  const C = clone(S); const evs = [];
  const h = HOOK; HOOK = (ev) => evs.push(ev);
  try { scuffle(C); } finally { HOOK = h; }
  const lanes = []; for (let l = 0; l < W(S); l++) lanes.push({ lane: l, kind: 'none', dmg: 0, topple: false, fell: false, wall: 0, attacker: !!S.p[side].shelf[l] && !S.p[side].shelf[l].boxed });
  let boxDmg = 0;
  for (const ev of evs) {
    if (ev.k === 'dmg' && ev.side === e) { lanes[ev.slot].dmg += ev.n; if (lanes[ev.slot].kind === 'none') lanes[ev.slot].kind = 'toy'; }
    if (ev.k === 'topple' && ev.side === e) lanes[ev.slot].topple = true;
    if (ev.k === 'fall' && ev.side === e) lanes[ev.slot].fell = true;
    if (ev.k === 'box' && ev.side === e) { boxDmg += ev.n; if (ev.lane != null) { lanes[ev.lane].kind = 'box'; lanes[ev.lane].box = (lanes[ev.lane].box || 0) + ev.n; } }
    if (ev.k === 'wall' && ev.side === e) { lanes[ev.lane].wall += ev.n; if (lanes[ev.lane].kind === 'none') lanes[ev.lane].kind = 'wall'; }
  }
  return { lanes, boxDmg, lethal: C.phase === 'over' && C.winner === side };
}

// Align shared copies to identical shuffle slots, including when editing moved a
// replacement to the end. Only the changed slots can affect a paired opening.
export function compareOpenings(before, after) {
  if (before.length !== after.length || !before.length) return null;
  const remaining = after.slice();
  const aligned = before.map(id => {
    const i = remaining.indexOf(id);
    return i < 0 ? null : remaining.splice(i, 1)[0];
  });
  const removed = before.filter((_, i) => aligned[i] == null);
  const added = remaining.slice();
  const paired = aligned.map(id => id ?? remaining.shift());
  function sample(deck) {
    let toys = 0, playable = 0;
    const cheap = deck.filter(id => getCard(id)?.cost <= 2).length;
    for (let seed = 1; seed <= 10; seed++) {
      const S = newDuel({ first: 0, seed, decks: [deck, before] });
      const plays = legal(S).filter(a => a.type === 'play');
      if (plays.length) playable++;
      if (plays.some(a => getCard(S.p[0].hand[a.i].id).type === 'toy')) toys++;
    }
    return { toys, playable, cheap };
  }
  return { before: sample(before), after: sample(paired), removed, added };
}
