import { projectProgress } from '../../game/PlaySettings.js';
// W3-06 Cards kit: the collection (binder data, packs, Lint, crafting, decks, trades, set rewards). One store per backing:
//   inside a game  -> ctx.save.data.cards (GameSave slot; committed through ctx.save.commit())
//   outside a game -> localStorage 'toybox.cards.v1' (try/catch; memory fallback when storage is blocked)
// Data: { v, own:{id:[n, foil]}, seen:{id:1}, lint, packs:{line:n}, decks:[{name, cards:[ids], sleeve}], deck (index), starter, pity:{line:{E,L}},
//         beat:{duelist:wins}, lost:{duelist:n}, rewards:{set:{18|30|36:1}}, sleeves:[set], mats:[set], stats:{opened, crafted, shredded, duels, wins, trades},
//         autoShred:true, played:{fr:n}, sleeve, mat }
// API: getStore(ctx?) -> store (see the object at the bottom); packLines() -> [{id, label, desc, color, kind}]; packLabel(line);
//      rollPack(line, rng, store?) -> [{id, foil}] (pure apart from pity); buildDeck(spec, o) -> [ids]; validateDeck(cards, o) -> {ok, reasons};
//      deckCode(cards) / readDeckCode(code); tradeOffers(seed, store, o) -> [offer]; SET_THRESHOLDS(set)
import { RARITY, RARITY_ORDER, FOIL_ODDS, PACK_THEMED, FRANCHISE_PACK_NAMES, PITY, STARTERS, DUELIST, SET_REWARDS, PACK_PRICES } from './data.js';
import { allCards, getCard, cardsOfSet, SETS, SET } from './gen.js';
import { FRANCHISES } from '../../core/constants.js';
import { createRng, hashSeed } from '../../core/rng.js';

const KEY = 'toybox.cards.v1';
export const DECK_SIZE = 20;
export const MAX_DECKS = 8;
const empty = () => ({ v: 1, own: {}, seen: {}, lint: 0, packs: {}, decks: [], deck: 0, starter: null, pity: {}, beat: {}, lost: {}, rewards: {}, sleeves: [], mats: [],
  stats: { opened: 0, crafted: 0, shredded: 0, duels: 0, wins: 0, trades: 0 }, autoShred: true, played: {}, sleeve: null, mat: null, gotOrder: [] });
function migrate(d) {
  const e = empty(); if (!d || typeof d !== 'object') return e;
  for (const k of Object.keys(e)) if (d[k] === undefined) d[k] = e[k];
  if (!d.stats || typeof d.stats !== 'object') d.stats = e.stats; for (const k of Object.keys(e.stats)) d.stats[k] ??= 0;
  return d;
}
let memData = null;
function readLocal() { try { const s = globalThis.localStorage?.getItem(KEY); if (s) return migrate(JSON.parse(s)); } catch (e) {} return memData || (memData = empty()); }
function writeLocal(d) { memData = d; try { globalThis.localStorage?.setItem(KEY, JSON.stringify(d)); return true; } catch (e) { return false; } }

// ------------------------------------------------------------------ pack lines
export function packLines() {
  return [...PACK_THEMED.map((p) => ({ ...p, kind: 'themed' })), ...FRANCHISES.map((f) => ({ id: f.id, label: FRANCHISE_PACK_NAMES[f.id] || f.label + ' Booster', desc: `Only cards from ${f.label}.`,
    color: SET[f.id]?.color || '#888', accent: SET[f.id]?.accent, slots: ['C', 'C', 'C', 'U', 'R'], how: `Clearing ${f.label} levels, its duellist and card shops`, kind: 'franchise', glyph: f.glyph }))];
}
const LINE = () => (LINE.m ||= Object.fromEntries(packLines().map((l) => [l.id, l])));
export const packLine = (id) => LINE()[id] || LINE().any;
export const packLabel = (id) => packLine(id).label;
export const packPrice = (id) => PACK_PRICES[id] ?? (LINE()[id]?.kind === 'franchise' ? PACK_PRICES.franchise : 60);
function poolOf(line) {
  const all = allCards();
  if (SET[line] && line !== 'basics') return cardsOfSet(line);
  switch (line) {
    case 'basics': return cardsOfSet('basics');
    case 'critter': return all.filter((c) => c.type === 'toy');
    case 'workshop': return all.filter((c) => c.type === 'trick' || c.type === 'gadget');
    case 'postcard': return all.filter((c) => c.type === 'scene' || c.type === 'gadget' || (c.type === 'toy' && /vehicle|ship|sub|sled|glider|kart|boat|train/i.test(c.name)));
    case 'boss': return all.filter((c) => RARITY_ORDER[c.rarity] >= 2);
    default: return all;
  }
}
const ODDS = ['C', 'U', 'R', 'E', 'L'].map((r) => [r, RARITY[r].odds]);
function rollRarity(rng, min) {
  const opts = ODDS.filter(([r]) => RARITY_ORDER[r] >= RARITY_ORDER[min]); const tot = opts.reduce((s, [, p]) => s + p, 0);
  let x = rng() * tot; for (const [r, p] of opts) { if ((x -= p) <= 0) return r; } return opts[opts.length - 1][0];
}
// -> [{id, foil}]; store (optional) supplies pity counters and duplicate protection
export function rollPack(lineId, rng, store = null) {
  const line = packLine(lineId), pool = poolOf(line.id);
  const byR = {}; for (const c of pool) (byR[c.rarity] ||= []).push(c);
  const pity = store ? (store.data.pity[line.id] ||= { E: 0, L: 0 }) : { E: 0, L: 0 };
  const out = []; let gotE = false, gotL = false;
  const slots = line.slots;
  for (let i = 0; i < slots.length; i++) {
    let r = rollRarity(rng, slots[i]);
    const last = i === slots.length - 1;
    if (last && !gotL && pity.L + 1 >= PITY.L && byR.L?.length) r = 'L';
    else if (last && !gotE && !gotL && pity.E + 1 >= PITY.E && byR.E?.length && RARITY_ORDER[r] < 3) r = 'E';
    while (!byR[r]?.length && RARITY_ORDER[r] > 0) r = ['C', 'U', 'R', 'E', 'L'][RARITY_ORDER[r] - 1];
    let cands = byR[r] || pool;
    if (store && RARITY_ORDER[slots[i]] >= 2) { const need = cands.filter((c) => store.count(c.id) < RARITY[c.rarity].limit && !out.some((o) => o.id === c.id)); if (need.length) cands = need; }
    const fresh = cands.filter((c) => !out.some((o) => o.id === c.id)); if (fresh.length) cands = fresh;
    const c = cands[Math.floor(rng() * cands.length)];
    if (c.rarity === 'L') gotL = true; if (c.rarity === 'E') gotE = true;
    out.push({ id: c.id, foil: rng() < (line.foilOdds || FOIL_ODDS) });
  }
  for (let k = 0; k < (line.foil || 0); k++) { if (!out.some((o) => o.foil)) out[out.length - 1 - k].foil = true; }
  pity.L = gotL ? 0 : pity.L + 1; pity.E = gotE || gotL ? 0 : pity.E + 1;
  // reveal order: commons first, best card last
  out.sort((a, b) => RARITY_ORDER[getCard(a.id).rarity] - RARITY_ORDER[getCard(b.id).rarity] || (a.foil - b.foil));
  return out;
}

// ------------------------------------------------------------------ decks
export function deckFranchises(cards) { const s = new Set(); for (const id of cards) { const c = getCard(id); if (c && c.set !== 'basics') s.add(c.set); } return [...s]; }
export function validateDeck(cards, o = {}) {
  const reasons = []; const size = o.size ?? DECK_SIZE; const counts = {};
  if (cards.length !== size) reasons.push(cards.length < size ? `Needs ${size - cards.length} more card${size - cards.length === 1 ? '' : 's'} (exactly ${size}).` : `${cards.length - size} too many cards (exactly ${size}).`);
  for (const id of cards) counts[id] = (counts[id] || 0) + 1;
  for (const [id, n] of Object.entries(counts)) {
    const c = getCard(id); if (!c) { reasons.push(`Unknown card ${id}.`); continue; }
    const lim = RARITY[c.rarity]?.limit ?? 2; if (n > lim) reasons.push(`${c.name}: at most ${lim} cop${lim === 1 ? 'y' : 'ies'}.`);
    if (o.store && o.store.countAll(id) < n) reasons.push(`${c.name}: you own ${o.store.countAll(id)}.`);
  }
  const frs = deckFranchises(cards); if (frs.length > 2) reasons.push(`Cards from ${frs.length} worlds: at most 2 worlds plus Shelf Basics.`);
  return { ok: !reasons.length, reasons };
}
const CURVE = { 1: 2, 2: 4, 3: 4, 4: 4, 5: 3, 6: 2, 7: 1, 8: 0 };
// fill `cards` up to 20 from `avail` (ids, repeats allowed up to limits) following a mana curve; deterministic
export function autoFinish(cards, avail, o = {}) {
  const out = cards.slice(); const size = o.size ?? DECK_SIZE; const count = (id) => out.filter((x) => x === id).length;
  const frs = new Set(deckFranchises(out));
  const ok = (c) => c && !c.token && count(c.id) < (RARITY[c.rarity]?.limit ?? 2) && (c.set === 'basics' || frs.has(c.set) || frs.size < 2) && (!o.store || o.store.countAll(c.id) > count(c.id));
  const val = (c) => (c.type === 'toy' ? (c.pow + c.hp) / Math.max(1, c.cost) + Object.keys(c.kw || {}).length * 0.4 + (c.fx?.length || 0) * 0.5 : 1.6 + RARITY_ORDER[c.rarity] * 0.3) + RARITY_ORDER[c.rarity] * 0.15;
  const pool = [...new Set(avail)].map(getCard).filter(Boolean).sort((a, b) => val(b) - val(a) || (a.id < b.id ? -1 : 1));
  let guard = 0;
  while (out.length < size && guard++ < 200) {
    const have = {}; for (const id of out) { const c = getCard(id); if (c) have[c.cost] = (have[c.cost] || 0) + 1; }
    const tricks = out.filter((id) => getCard(id)?.type !== 'toy').length;
    const wantNonToy = tricks < Math.round(size * 0.3);
    let pick = null, best = -Infinity;
    for (const c of pool) {
      if (!ok(c)) continue;
      const gap = (CURVE[Math.min(8, c.cost)] ?? 0) - (have[c.cost] || 0);
      const s = val(c) + gap * 1.2 + (wantNonToy && c.type !== 'toy' ? 1.5 : 0) - (c.type === 'scene' && out.some((id) => getCard(id)?.type === 'scene') ? 3 : 0);
      if (s > best) { best = s; pick = c; }
    }
    if (!pick) break;
    out.push(pick.id); if (pick.set !== 'basics') frs.add(pick.set);
  }
  return out;
}
export function themeDeck(fr, level = 0) {
  const set = cardsOfSet(fr);
  const core = set.filter((c) => c.rarity === 'C' || c.rarity === 'U');
  const extra = level > 0 ? set.filter((c) => c.rarity === 'R' || (level > 1 && c.rarity === 'E')) : [];
  const start = [];
  const pool = [...core, ...extra].map((c) => c.id);
  const deck = autoFinish(start, [...pool, ...pool], { size: 12 + Math.min(4, level * 2) });
  return autoFinish(deck, cardsOfSet('basics').map((c) => c.id));
}
export function buildDeck(spec, o = {}) {
  const s = String(spec || '');
  if (s.startsWith('starter:')) return (STARTERS.find((x) => x.id === s.slice(8)) || STARTERS[0]).cards.slice();
  if (s.startsWith('theme:')) return themeDeck(s.slice(6), o.level | 0);
  if (s.startsWith('mix:')) { const [a, b] = s.slice(4).split('+'); const A = themeDeck(a, o.level | 0).filter((id) => getCard(id)?.set !== 'basics'); const B = themeDeck(b, o.level | 0).filter((id) => getCard(id)?.set !== 'basics'); return autoFinish([...A.slice(0, 12), ...B.slice(0, 12)], cardsOfSet('basics').map((c) => c.id), { size: o.size || 30 }); }
  if (s === 'legend') {
    const all = allCards(); const pick = [];
    const add = (list, n) => { for (const c of list) { if (n <= 0) break; if (!pick.includes(c.id)) { pick.push(c.id); n--; } } };
    const by = (r, maxCost) => all.filter((c) => c.rarity === r && c.cost <= maxCost).sort((a, b) => (a.id < b.id ? -1 : 1));
    add(by('R', 4).filter((_, i) => i % 5 === 0), 8); add(by('E', 6).filter((_, i) => i % 4 === 0), 6); add(by('L', 8).filter((_, i) => i % 6 === 0), 3);
    add(cardsOfSet('basics').filter((c) => c.type !== 'toy'), 20 - pick.length);
    return pick.slice(0, 20);
  }
  if (s === 'champion') {
    const fr = o.favourite && SET[o.favourite] && o.favourite !== 'basics' ? o.favourite : 'realm';
    const set = cardsOfSet(fr); const best = set.filter((c) => c.rarity !== 'C').map((c) => c.id);
    return autoFinish(autoFinish([], [...best, ...best], { size: 14 }), cardsOfSet('basics').map((c) => c.id));
  }
  if (s.startsWith('cards:')) return s.slice(6).split(',').filter((id) => getCard(id));
  return STARTERS[0].cards.slice();
}
export function duelistDeck(id, o = {}) {
  const d = DUELIST[id]; if (!d) return buildDeck('starter:quick_paws');
  const level = Math.min(2, o.rematch | 0);
  return buildDeck(d.deck, { level, favourite: o.favourite, size: d.quirk === 'twins' ? 30 : 20 });
}
// short text code for a deck: ids joined, base64 (text only: no network). Readers ignore unknown ids.
export function deckCode(cards, name = '') { try { const s = JSON.stringify({ n: name, c: cards }); return 'SCF1-' + (typeof btoa === 'function' ? btoa(unescape(encodeURIComponent(s))) : Buffer.from(s).toString('base64')); } catch (e) { return ''; } }
export function readDeckCode(code) {
  try { const b = String(code || '').trim().replace(/^SCF1-/, ''); const s = typeof atob === 'function' ? decodeURIComponent(escape(atob(b))) : Buffer.from(b, 'base64').toString(); const o = JSON.parse(s); return { name: String(o.n || 'Imported deck').slice(0, 24), cards: (o.c || []).filter((id) => getCard(id)).slice(0, 40) }; } catch (e) { return null; }
}

// ------------------------------------------------------------------ trades
// offers rotate with the day number; each: {id, kind, label, give:[{id|any:{set,rarity}, n}], get:{id|pack|lint}, ok(store)}
export function tradeOffers(seed, store, o = {}) {
  const rng = createRng(hashSeed('trade:' + seed));
  const sets = o.sets?.length ? o.sets : SETS.map((s) => s.id).filter((s) => s !== 'basics');
  const offers = [];
  const fr = sets[Math.floor(rng() * sets.length)];
  const up = cardsOfSet(fr).filter((c) => c.rarity === 'U');
  offers.push({ id: 'spares:' + fr, kind: 'spares', label: `2 ${SET[fr]?.label} Commons for an Uncommon`, give: [{ any: { set: fr, rarity: 'C' }, n: 2 }], get: { id: up[Math.floor(rng() * up.length)]?.id } });
  offers.push({ id: 'epic', kind: 'pack', label: 'Any Epic card for a Deluxe Pack', give: [{ any: { rarity: 'E' }, n: 1 }], get: { pack: 'deluxe' } });
  const all = allCards().filter((c) => c.rarity === 'R' || c.rarity === 'U');
  const wantC = all[Math.floor(rng() * all.length)], giveC = all.filter((c) => c.rarity === wantC.rarity && c.set !== wantC.set)[Math.floor(rng() * 50)] || all[0];
  offers.push({ id: 'swap:' + wantC.id, kind: 'swap', label: `Your ${wantC.name} for my ${giveC.name}`, give: [{ id: wantC.id, n: 1 }], get: { id: giveC.id } });
  offers.push({ id: 'lint', kind: 'lint', label: 'Any 3 spare cards for 40 Lint', give: [{ any: { spare: true }, n: 3 }], get: { lint: 40 } });
  return offers;
}

// ------------------------------------------------------------------ store
const stores = new WeakMap(); let localStore = null;
export function SET_THRESHOLDS(set) { const n = SET[set]?.size || 36; return n === 36 ? [18, 30, 36] : [Math.round(n / 2), Math.round(n * 5 / 6), n]; }
export function getStore(ctx = null) {
  const save = projectProgress(ctx); const inGame = !!save;
  if (inGame) { let s = stores.get(save); if (!s) { s = makeStore(() => { const d = save.data; d.cards = migrate(d.cards && Object.keys(d.cards).length ? d.cards : empty()); return d.cards; }, () => { try { save.commit?.(); } catch (e) {} }, 'game'); stores.set(save, s); } return s; }
  return localStore || (localStore = makeStore(() => readLocal(), (d) => writeLocal(d), 'local'));
}
export function _resetLocalStore() { localStore = null; memData = null; try { globalThis.localStorage?.removeItem(KEY); } catch (e) {} }
function makeStore(load, persist, scope) {
  let data = null; const subs = new Set(); let saveT = null;
  const D = () => data || (data = load());
  const changed = (kind, detail) => {
    for (const f of [...subs]) { try { f(kind, detail); } catch (e) { console.error('[cards store]', e); } }
    if (saveT) return; const flush = () => { saveT = null; persist(D()); };
    if (typeof setTimeout === 'function') saveT = setTimeout(flush, 250); else flush();
  };
  const S = {
    scope, get data() { return D(); },
    flush() { if (saveT) { clearTimeout(saveT); saveT = null; } persist(D()); },
    onChange(f) { subs.add(f); return () => subs.delete(f); },
    count: (id) => D().own[id]?.[0] | 0, foils: (id) => D().own[id]?.[1] | 0, countAll: (id) => (D().own[id]?.[0] | 0) + (D().own[id]?.[1] | 0),
    owns: (id) => S.countAll(id) > 0, seen: (id) => !!D().seen[id] || S.owns(id),
    markSeen(id) { const d = D(); if (!getCard(id) || d.seen[id]) return false; d.seen[id] = 1; changed('seen', { id }); return true; },
    uniqueOwned() { return Object.keys(D().own).filter((id) => S.countAll(id) > 0 && getCard(id) && !getCard(id).token).length; },
    setProgress(set) { const list = cardsOfSet(set); let got = 0, foil = 0; for (const c of list) { if (S.owns(c.id)) got++; if (S.foils(c.id)) foil++; } return { got, total: list.length, foil, done: got >= list.length }; },
    // add a card: -> {isNew, shredded (lint gained by auto-shred), rewards:[...]}
    add(id, foil = false, o = {}) {
      const c = getCard(id); if (!c || c.token) return { isNew: false, shredded: 0, rewards: [] };
      const d = D(); const isNew = !S.owns(id); const rec = d.own[id] || (d.own[id] = [0, 0]); rec[foil ? 1 : 0]++;
      d.seen[id] = 1; if (isNew) d.gotOrder.push(id);
      let shredded = 0;
      if (d.autoShred && !foil && !o.noShred && rec[0] > (RARITY[c.rarity]?.limit ?? 2)) { rec[0]--; shredded = RARITY[c.rarity].shred; d.lint += shredded; d.stats.shredded++; }
      const rewards = isNew ? S.checkRewards(c.set) : [];
      changed('add', { id, foil, isNew, shredded });
      return { isNew, shredded, rewards };
    },
    take(id, n = 1, foilFirst = false) { const d = D(); const r = d.own[id]; if (!r || S.countAll(id) < n) return false; for (let i = 0; i < n; i++) { if (foilFirst ? r[1] > 0 : r[0] <= 0) r[1]--; else r[0]--; } changed('take', { id, n }); return true; },
    shred(id, foil = false) { const c = getCard(id); const d = D(); const r = d.own[id]; if (!c || !r || !(r[foil ? 1 : 0] > 0)) return 0; r[foil ? 1 : 0]--; const lint = RARITY[c.rarity].shred * (foil ? 2 : 1); d.lint += lint; d.stats.shredded++; changed('shred', { id, foil, lint }); return lint; },
    craftCost: (id) => RARITY[getCard(id)?.rarity || 'C'].craft,
    canCraft(id) { const c = getCard(id); return !!c && !c.token && S.seen(id) && D().lint >= S.craftCost(id); },
    craft(id) { if (!S.canCraft(id)) return false; const d = D(); d.lint -= S.craftCost(id); d.stats.crafted++; S.add(id, false, { noShred: true }); changed('craft', { id }); return true; },
    addLint(n) { const d = D(); d.lint = Math.max(0, d.lint + (n | 0)); changed('lint', { n }); return d.lint; },
    // unopened packs
    packCount: (line) => D().packs[line] | 0, packTotal: () => Object.values(D().packs).reduce((s, n) => s + (n | 0), 0),
    addPack(line, n = 1) { const d = D(); line = packLine(line).id; d.packs[line] = (d.packs[line] | 0) + n; changed('pack', { line, n }); return d.packs[line]; },
    // open one pack of `line` (from the stock if it has one): -> [{id, foil, isNew, shredded, rarity}]
    openPack(line, seed) {
      const d = D(); line = packLine(line).id;
      if ((d.packs[line] | 0) > 0) d.packs[line]--;
      const rng = createRng(hashSeed('pack:' + (seed ?? (d.stats.opened + ':' + line + ':' + Date.now()))));
      const pulls = rollPack(line, rng, S).map((p) => ({ ...p, rarity: getCard(p.id).rarity, ...S.add(p.id, p.foil) }));
      d.stats.opened++; changed('open', { line, pulls });
      return pulls;
    },
    // set completion rewards: -> [{set, at, kind}] newly granted
    checkRewards(set) {
      if (!SET[set]) return []; const d = D(); const r = d.rewards[set] || (d.rewards[set] = {}); const pr = S.setProgress(set); const th = SET_THRESHOLDS(set); const out = [];
      SET_REWARDS.forEach((rw, i) => {
        const at = th[i]; if (pr.got < at || r[rw.at]) return; r[rw.at] = 1; out.push({ set, at, kind: rw.kind, label: rw.label });
        if (rw.kind === 'sleeve' && !d.sleeves.includes(set)) d.sleeves.push(set);
        if (rw.kind === 'mat') { if (!d.mats.includes(set)) d.mats.push(set); d.packs.deluxe = (d.packs.deluxe | 0) + 1; }
        if (rw.kind === 'master') for (const c of cardsOfSet(set)) if (c.rarity === 'L') { const rec = d.own[c.id] || (d.own[c.id] = [0, 0]); rec[1]++; }
      });
      if (out.length) changed('reward', { set, rewards: out });
      return out;
    },
    // decks
    decks: () => D().decks, activeDeck() { const d = D(); return d.decks[d.deck] || d.decks[0] || null; },
    saveDeck(i, deck) { const d = D(); const rec = { name: String(deck.name || 'Deck').slice(0, 24), cards: (deck.cards || []).filter((id) => getCard(id)).slice(0, 40), sleeve: deck.sleeve || null };
      if (i == null || i < 0 || i >= d.decks.length) { if (d.decks.length >= MAX_DECKS) return -1; d.decks.push(rec); i = d.decks.length - 1; } else d.decks[i] = rec; changed('deck', { i }); return i; },
    deleteDeck(i) { const d = D(); if (i < 0 || i >= d.decks.length) return false; d.decks.splice(i, 1); if (d.deck >= d.decks.length) d.deck = Math.max(0, d.decks.length - 1); changed('deck', { i }); return true; },
    setActive(i) { const d = D(); if (i >= 0 && i < d.decks.length) { d.deck = i; changed('deck', { i }); } },
    chooseStarter(id) {
      const st = STARTERS.find((s) => s.id === id) || STARTERS[0]; const d = D(); if (d.starter) return false;
      d.starter = st.id; for (const cid of st.cards) S.add(cid, false, { noShred: true });
      S.saveDeck(null, { name: st.name, cards: st.cards.slice() }); d.deck = d.decks.length - 1; changed('starter', { id: st.id }); return true;
    },
    playableDeck() { const dk = S.activeDeck(); if (dk && validateDeck(dk.cards, { store: S }).ok) return dk; return null; },
    // duel bookkeeping
    recordDuel(who, won, o = {}) {
      const d = D(); d.stats.duels++; if (won) { d.stats.wins++; d.beat[who] = (d.beat[who] | 0) + 1; } else d.lost[who] = (d.lost[who] | 0) + 1;
      for (const id of o.deck || []) { const c = getCard(id); if (c && c.set !== 'basics') d.played[c.set] = (d.played[c.set] | 0) + 1; }
      for (const id of o.seen || []) if (getCard(id) && !getCard(id).token) d.seen[id] = 1;
      changed('duel', { who, won }); return d.beat[who] | 0;
    },
    beaten: (who) => D().beat[who] | 0, favourite() { const p = D().played; let b = null, bn = 0; for (const [k, n] of Object.entries(p)) if (n > bn) { bn = n; b = k; } return b; },
    // trades: -> {ok, why?, got?}
    canTrade(offer) { return S._tradePick(offer) != null; },
    _tradePick(offer) {
      const picks = [];
      for (const g of offer.give || []) {
        if (g.id) { if (S.countAll(g.id) < (g.n || 1)) return null; picks.push([g.id, g.n || 1]); continue; }
        const a = g.any || {}; let need = g.n || 1;
        const cand = Object.keys(D().own).map(getCard).filter((c) => c && !c.token && (!a.set || c.set === a.set) && (!a.rarity || c.rarity === a.rarity))
          .sort((x, y) => (S.countAll(y.id) - S.countAll(x.id)) || (x.id < y.id ? -1 : 1));
        for (const c of cand) {
          const spare = a.spare ? Math.max(0, S.countAll(c.id) - (RARITY[c.rarity].limit)) : a.rarity === 'C' ? Math.max(0, S.countAll(c.id) - 1) : S.countAll(c.id);
          const used = picks.filter((p) => p[0] === c.id).reduce((s, p) => s + p[1], 0);
          const k = Math.min(need, spare - used); if (k > 0) { picks.push([c.id, k]); need -= k; } if (!need) break;
        }
        if (need > 0) return null;
      }
      return picks;
    },
    trade(offer) {
      const picks = S._tradePick(offer); if (!picks) return { ok: false, why: 'You do not have the cards this trade needs.' };
      for (const [id, n] of picks) S.take(id, n);
      const d = D(); d.stats.trades++; let got = null;
      if (offer.get?.id) { got = S.add(offer.get.id, false); got.id = offer.get.id; }
      if (offer.get?.pack) S.addPack(offer.get.pack, 1);
      if (offer.get?.lint) S.addLint(offer.get.lint);
      changed('trade', { offer: offer.id }); return { ok: true, gave: picks, got };
    },
    reset() { data = empty(); changed('reset', null); },
  };
  return S;
}
