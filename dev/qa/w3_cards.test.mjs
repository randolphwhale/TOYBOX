// W3-06 trading cards tests: content counts and integrity (606 cards, 17 sets, rarity spread, texts, art sources), Shelf Scuffle engine
// invariants over random and AI games, determinism, the AI ladder, collection (packs, pity, dupes, craft/shred, rewards, decks,
// codes, trades), duellist decks, palette parts (meshes at every option, props with tips) and the showcase.
// Usage: node dev/qa/w3_cards.test.mjs [--json] [--quick]
import { finish, log, flag, silence } from './lib.mjs';

const s0 = silence();
let G, D, E, AI, C, P, REG, KIT;
try {
  REG = (await import('../../src/registry.js')).registry;
  G = await import('../../src/kits/cards/gen.js');
  D = await import('../../src/kits/cards/data.js');
  E = await import('../../src/kits/cards/engine.js');
  AI = await import('../../src/kits/cards/ai.js');
  C = await import('../../src/kits/cards/collection.js');
  P = (await import('../../src/parts/kit_cards.js'));
  KIT = (await import('../../src/gfx/meshkit.js')).kit;
  await new Promise((r) => setTimeout(r, 50));
} finally { s0.restore(); }
const quick = flag('quick');
let pass = 0, fail = 0; const fails = [];
const ok = (c, name, extra = '') => { if (c) pass++; else { fail++; fails.push(name + (extra !== '' ? ': ' + extra : '')); log('FAIL ' + name + (extra !== '' ? ': ' + extra : '')); } };
const metrics = {};

// ── 1. content ──
const cards = G.allCards();
// 606 frozen cards (picks.gen.js) + the hand-authored Legendary toys of each world (defineLegendCard, CONTRACTS3 19)
const nLegends = cards.filter((c) => c.legend).length;
ok(cards.length - nLegends === 606, 'cards = 606 frozen + legends', `${cards.length - nLegends} + ${nLegends}`);
ok(G.SETS.length === 17, 'sets = 17 (basics + 16 worlds)', G.SETS.length);
ok(new Set(cards.map((c) => c.id)).size === cards.length, 'card ids unique');
ok(G.cardsOfSet('basics').length === 30, 'Shelf Basics = 30');
const WANT = { L: 2, E: 4, R: 6, U: 10, C: 14 };
for (const s of G.SETS) {
  if (s.id === 'basics') continue;
  const full = G.cardsOfSet(s.id), list = full.filter((c) => !c.legend);
  ok(list.length === 36, `${s.id}: 36 cards (+ legends)`, list.length);
  ok(full.every((c) => !c.legend || (c.rarity === 'L' && c.type === 'toy')), `${s.id}: legends are Legendary toys`);
  const r = {}; for (const c of list) r[c.rarity] = (r[c.rarity] || 0) + 1;
  ok(Object.entries(WANT).every(([k, v]) => r[k] === v), `${s.id}: rarity 2L 4E 6R 10U 14C`, JSON.stringify(r));
  const t = {}; for (const c of list) t[c.type] = (t[c.type] || 0) + 1;
  ok(t.toy === 20 && t.trick === 8 && t.gadget === 6 && t.scene === 2, `${s.id}: 20 toys 8 tricks 6 gadgets 2 scenes`, JSON.stringify(t));
  ok(new Set(full.map((c) => c.name)).size === full.length, `${s.id}: names unique in set`, full.map((c) => c.name).filter((n, i, a) => a.indexOf(n) !== i).join(', '));
  ok(list.some((c) => c.sp), `${s.id}: has a signature legend`);
}
ok(D.KEYWORDS.length >= 40, 'keywords >= 40', D.KEYWORDS.length);
const used = new Set(); for (const c of cards) { for (const k of Object.keys(c.kw || {})) used.add(k); for (const f of c.fx || []) if (f.when) used.add(f.when); }
const unusedKw = D.KEYWORDS.map((k) => k.id).filter((k) => !used.has(k));
ok(unusedKw.length <= 3, 'almost every keyword appears on a card', unusedKw.join(','));
metrics.keywords = D.KEYWORDS.length; metrics.keywordsUsed = D.KEYWORDS.length - unusedKw.length;
const FIG = new Set((await import('../../src/kits/cards/art.js')).FIGURES);
let badArt = [], badText = [], badStat = [], badName = [];
for (const c of cards) {
  if (c.fig) { if (!FIG.has(c.fig)) badArt.push(c.id); } else if (!c.art || !REG.getDef(c.art)) badArt.push(c.id + '<-' + c.art);
  const vanilla = c.type === 'toy' && !Object.keys(c.kw || {}).length && !(c.fx || []).length && !c.sp;
  if ((!vanilla && (!c.text || c.text.length < 4)) || (vanilla && !c.flavour) || /undefined|NaN|\[object/.test(c.text + (c.flavour || ''))) badText.push(c.id);
  if (!(c.cost >= 0 && c.cost <= 10) || (c.type === 'toy' && !(c.pow >= 0 && c.hp >= 1))) badStat.push(c.id);
  if (!c.name || /[:/]|undefined/.test(c.name) || c.name.length > 26) badName.push(c.id + ' ' + c.name);
  for (const k of Object.keys(c.kw || {})) if (!D.KW[k]) badText.push(c.id + ' kw ' + k);
}
ok(!badArt.length, 'every card has art (a registry part or a figurine)', badArt.slice(0, 5).join(' '));
ok(!badText.length, 'every card has clean rule text', badText.slice(0, 5).join(' '));
ok(!badStat.length, 'stats in range', badStat.slice(0, 5).join(' '));
ok(!badName.length, 'names clean and short', badName.slice(0, 5).join(' | '));
ok(D.DUELISTS.length === 20, 'duellists = 20', D.DUELISTS.length);
ok(Object.keys(D.QUIRKS).length >= 20, 'house rules >= 20');
ok(D.STARTERS.length === 4 && D.STARTERS.every((s) => C.validateDeck(s.cards).ok), '4 legal starter decks');

// ── 2. engine ──
const deckOf = (i) => D.STARTERS[i % 4].cards;
function randomGame(seed, quirk = 'none') {
  const S = E.newDuel({ decks: [deckOf(seed), deckOf(seed + 1)], seed, quirk });
  let r = seed * 9301 + 49297; const rnd = () => ((r = (r * 9301 + 49297) % 233280) / 233280);
  let n = 0;
  while (S.phase === 'play' && n++ < 3000) {
    const L = E.legal(S); if (!L.length) throw new Error('no legal action');
    const a = rnd() < 0.15 ? { type: 'end' } : L[Math.floor(rnd() * L.length)];
    E.apply(S, a);
    for (const P_ of S.p) { if (P_.shelf.length !== S.rules.width || P_.gad.length !== S.rules.width) throw new Error('shelf width changed'); if (P_.hand.length > 12) throw new Error('hand overflow'); if (P_.bat < 0) throw new Error('negative batteries'); }
  }
  return S;
}
let stuck = 0, errs = []; const quirks = Object.keys(D.QUIRKS);
const NR = quick ? 60 : 300;
for (let g = 0; g < NR; g++) { try { const S = randomGame(g, quirks[g % quirks.length]); if (S.phase !== 'over') stuck++; } catch (e) { errs.push(g + ':' + quirks[g % quirks.length] + ' ' + e.message); } }
ok(!errs.length, `random games (${NR}, every house rule) never throw`, errs.slice(0, 3).join(' | '));
ok(stuck === 0, 'random games all finish', stuck);
// determinism
const replay = (seed) => { const S = E.newDuel({ decks: [deckOf(1), deckOf(2)], seed }); let n = 0; while (S.phase === 'play' && n++ < 200) { const seq = AI.think(S, 1); for (const a of seq) { const t = S.turn; E.apply(S, a); if (S.turn !== t || S.phase !== 'play') break; } } return JSON.stringify({ w: S.winner, t: S.turn, b: S.p.map((p) => p.box) }); };
ok(replay(42) === replay(42), 'same seed, same game');
// every card can be played in some state without throwing
let playErr = [];
for (const c of cards) {
  try {
    const S = E.newDuel({ decks: [deckOf(0), deckOf(1)], seed: 3, first: 0 });
    for (let i = 0; i < 6; i++) { E.apply(S, { type: 'end' }); }
    const P0 = S.p[S.active]; P0.hand.push({ uid: S.uid++, id: c.id }); P0.bat = 10;
    const i = P0.hand.length - 1; const L = E.legal(S).filter((a) => a.type === 'play' && a.i === i);
    if (L.length) E.apply(S, L[0]); E.apply(S, { type: 'end' }); E.apply(S, { type: 'end' });
  } catch (e) { playErr.push(c.id + ' ' + e.message); }
}
ok(!playErr.length, 'all 606 cards resolve when played', playErr.slice(0, 4).join(' | '));
// AI ladder
function aiGames(n, t0, t1) {
  const w = [0, 0]; let first = 0, half = [];
  for (let g = 0; g < n; g++) {
    const S = E.newDuel({ decks: [deckOf(g), deckOf(g >> 2)], seed: 1000 + g }); let guard = 0;
    while (S.phase === 'play' && guard++ < 300) { const seq = AI.think(S, S.active === 0 ? t0 : t1, { budgetMs: 40 }); for (const a of seq) { const t = S.turn; E.apply(S, a); if (S.turn !== t || S.phase !== 'play') break; } }
    if (S.phase === 'over') { w[S.winner]++; if (S.winner === S.first) first++; half.push(S.turn); }
  }
  half.sort((a, b) => a - b);
  return { w, first: first / Math.max(1, w[0] + w[1]), median: half[half.length >> 1] || 0, done: w[0] + w[1] };
}
const NA = quick ? 30 : 80;
const mirror = aiGames(NA, 1, 1); const ladder = aiGames(NA, 2, 1);
ok(mirror.done === NA && ladder.done === NA, 'AI games all finish');
ok(ladder.w[0] / NA >= 0.55, 'tier 2 beats tier 1 (>= 55%)', ladder.w.join('-'));
ok(mirror.median >= 8 && mirror.median <= 30, 'games last 4-15 turns each', mirror.median);
metrics.ai = { mirrorT1: mirror, t2vsT1: ladder };
const t0 = Date.now(); { const S = E.newDuel({ decks: [deckOf(0), deckOf(3)], seed: 9 }); for (let i = 0; i < 8; i++) E.apply(S, { type: 'end' }); AI.think(S, 3); } const tThink = Date.now() - t0;
ok(tThink < 900, 'tier 3 thinks in under 0.9 s', tThink); metrics.tier3ms = tThink;

// ── 3. collection ──
C._resetLocalStore();
const st = C.getStore(null);
ok(st.uniqueOwned() === 0, 'fresh store is empty');
ok(st.chooseStarter('quick_paws') && st.playableDeck(), 'starter gives a playable deck');
ok(!st.chooseStarter('block_fort'), 'only one starter');
let pulls = st.openPack('basics', 1); ok(pulls.length === 5 && pulls.every((p) => G.getCard(p.id)?.set === 'basics'), 'Shelf Basics pack: 5 basics');
pulls = st.openPack('star', 2); ok(pulls.length === 5 && pulls.every((p) => G.getCard(p.id)?.set === 'star'), 'world booster: 5 from that world');
ok(pulls.some((p) => ['R', 'E', 'L'].includes(p.rarity)), 'booster has a Rare-or-better slot');
let gotL = -1; for (let i = 0; i < 40 && gotL < 0; i++) if (st.openPack('meadow', 100 + i).some((p) => p.rarity === 'L')) gotL = i;
ok(gotL >= 0 && gotL < 30, 'Legendary pity within 30 packs', gotL);
const boss = st.openPack('boss', 5); ok(boss.length === 3 && boss.every((p) => ['R', 'E', 'L'].includes(p.rarity)), 'Boss Pack: 3 Rare-or-better');
const lint0 = st.data.lint; const some = Object.keys(st.data.own).find((id) => st.count(id) > 0); const got = st.shred(some); ok(got > 0 && st.data.lint === lint0 + got, 'shred gives Lint');
st.addLint(5000); const want0 = G.cardsOfSet('frost').find((c) => c.rarity === 'E'); ok(!st.canCraft(want0.id), 'unseen cards cannot be crafted'); st.markSeen(want0.id); const want = G.cardsOfSet('frost').find((c) => c.rarity === 'E'); const had = st.count(want.id); ok(st.craft(want.id) && st.count(want.id) === had + 1, 'craft spends Lint for a card');
const big = []; for (const c of G.cardsOfSet('fold')) big.push(c.id); for (const id of big) st.add(id); const rw = st.checkRewards('fold');
ok(st.setProgress('fold').got === big.length && st.setProgress('fold').done && st.data.rewards.fold && Object.keys(st.data.rewards.fold).length === 3, 'set completion rewards granted', JSON.stringify(rw));
const code = C.deckCode(D.STARTERS[1].cards, 'Fort'); const back = C.readDeckCode(code); ok(back && back.cards.join() === D.STARTERS[1].cards.join(), 'deck code round-trips');
const offers = C.tradeOffers(7, st); ok(offers.length >= 4 && offers.every((o) => o.label && o.get), 'trade offers', offers.length);
let badDeck = [];
for (const d of D.DUELISTS) for (const lv of [0, 1, 2]) { const dk = C.duelistDeck(d.id, { rematch: lv }); if (dk.length < 20 || dk.some((id) => !G.getCard(id))) badDeck.push(d.id + '@' + lv + ':' + dk.length); }
ok(!badDeck.length, 'every duellist deck (3 rematch levels) is complete', badDeck.join(' '));
// rival decks follow the copy limits (the 2-world limit is for players: Curator Vesper's museum deck spans many worlds)
for (const d of D.DUELISTS) { const dk = C.duelistDeck(d.id); const r = C.validateDeck(dk, { size: dk.length }).reasons.filter((x) => !/worlds/.test(x)); ok(!r.length, `${d.id} deck within copy limits`, r.join(' ')); }
ok(C.packLines().length === 24, '24 pack lines (8 themed + 16 boosters)', C.packLines().length);
C._resetLocalStore();

// ── 4. parts and showcase ──
const defs = P.default;
ok(defs.length === 7 && defs.every((d) => d.id.startsWith('card_')), '7 card_ parts');
for (const d of defs) {
  for (const [k, p] of Object.entries(d.props || {})) ok(!!p.tip && !!p.label, `${d.id}.${k} has label + tip`);
  ok(d.description?.length > 30 && d.tags?.length >= 5, `${d.id} described and tagged`);
}
const variants = { card_pack: ['line', C.packLines().map((l) => l.id)], card_duelist: ['duelist', D.DUELISTS.map((x) => x.id)], card_figurine: ['figure', [...FIG]], card_table: ['table', ['felt', 'wood', 'night']] };
let meshErr = [], meshes = 0;
for (const d of defs) {
  const [k, vals] = variants[d.id] || ['x', [undefined]];
  for (const v of vals) { try { const o = d.buildMesh({ type: d.id, pos: [0, 0, 0], props: v === undefined ? {} : { [k]: v } }, KIT); let n = 0; o.traverse((x) => { if (x.isMesh) n++; }); if (!n) meshErr.push(d.id + ':' + v + ' empty'); meshes++; } catch (e) { meshErr.push(d.id + ':' + v + ' ' + e.message); } }
}
ok(!meshErr.length, `every part option builds a mesh (${meshes})`, meshErr.slice(0, 4).join(' | '));
const sc = P.cardsShowcase(); const Rules = await import('../../src/logic/Rules.js');
ok(sc.parts.every((p) => REG.getDef(p.type) || p.type.startsWith('card_')), 'showcase parts exist', sc.parts.filter((p) => !REG.getDef(p.type)).map((p) => p.type).join(','));
ok(sc.ext.rules.every((r) => Rules.normalizeRule(r)), 'showcase rules valid (native duelWon / packOpened triggers)');
ok(sc.parts.filter((p) => p.type === 'card_duelist').length >= 4 && sc.parts.filter((p) => p.type === 'card_pack').length >= 4, 'showcase: 4 rivals, 4 packs');

metrics.pass = pass; metrics.fail = fail;
finish({ name: 'w3_cards', status: fail ? 'FAIL' : 'PASS', summary: `${pass} passed, ${fail} failed; 606 cards, AI t2 vs t1 ${ladder.w.join('-')}, first-player ${mirror.first.toFixed(2)}`, metrics, offenders: fails });
