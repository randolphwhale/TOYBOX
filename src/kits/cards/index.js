// Wave 3 kit 'cards' entry (chunk assets/kit-cards.js). Contract: CONTRACTS3.md section 17. W3-06 trading cards + Shelf Scuffle.
// install(ctx, world) -> ctx.kits.cards = service:
//   store                         the collection (collection.js getStore(ctx): GameSave slot in a game, localStorage otherwise)
//   openBinder({tab, set, readOnly, onClose})    binder + deck builder + packs shelf (ui/cards/binder.js)
//   openPack(line, {count, onClose})             pack-opening moment; opens stocked packs of `line` (adds one first when {grant:true})
//   givePack(line, n, {why, open}) / giveCard(id, {foil, why}) / giveLint(n)   rewards (toast + 'cards' event)
//   startDuel({duelist, name, deck, quirk, rules, ai, table, onEnd(result)})   opens the duel table (ui/cards/duel.js)
//   openShop({stock, price, title, lintShop, onClose}) / openTrade({seed, title, onClose})
//   on(kind, fn) -> off           kit events: 'duelWon' 'duelLost' 'packOpened' 'cardGot' 'setComplete' 'reward' (also ctx.events 'cards' {kind, ...})
// Rules (until native triggers exist, docs/HOOKS3.md): every event sets the game flags 'cards:<kind>' and 'cards:<kind>:<name>'
// (rule trigger "the game remembers FLAG"), bumps counters 'cardsDuelsWon' / 'cardsSetsDone' / 'cardsPacksOpened' (varCompare) and
// pulses the channels card parts name (card_event relay, duellist `onWin`, ...).
// Level hooks: first clear of a level with any card_ part gives a booster of the level's main world (once per save / browser);
// defeating a boss for the first time gives a Boss Pack; ext.cards = {clearPack: false} turns the clear reward off.
import { getStore, packLabel, packLine, duelistDeck, buildDeck } from './collection.js';
import { figure, FIGURES, FIGURE_LABELS } from './art.js';
import { getCard, allCards, cardsOfSet, SETS, SET } from './gen.js';
import { DUELIST } from './data.js';
import { FRANCHISES } from '../../core/constants.js';
import { openBinder } from '../../ui/cards/binder.js';
import { openPackUI } from '../../ui/cards/packs.js';
import { openDuel } from '../../ui/cards/duel.js';
import { openCardShop, openTradeUI, openStarterPicker } from '../../ui/cards/shop.js';
import { bindCardsLib } from '../../ui/cards/lib.js';
import * as M_data from './data.js';
import * as M_gen from './gen.js';
import * as M_col from './collection.js';
import * as M_eng from './engine.js';
import * as M_ai from './ai.js';
import * as M_art from './art.js';
// the screens (src/ui/cards, bundled in app.js) reach the kit through this late binding: see src/ui/cards/lib.js
bindCardsLib({ ...M_data, ...M_gen, ...M_col, ...M_eng, ...M_ai, ...M_art });

export const id = 'cards';
export { getStore, getCard, allCards, cardsOfSet, SETS, figure, FIGURES, FIGURE_LABELS };
export { artUrl, requestArt } from './art.js';
const FIRE = new Set(['duelWon', 'duelLost', 'cardGot', 'setComplete', 'packOpened']);

function dominantFranchise(level) {
  const n = {}; for (const p of level?.parts || []) { const m = /^([a-z]+)_/.exec(p.type || ''); const fr = m && FRANCHISES.some((f) => f.id === m[1]) ? m[1] : null; if (fr) n[fr] = (n[fr] || 0) + 1; }
  let best = 'meadow', bn = 0; for (const [k, v] of Object.entries(n)) if (v > bn) { bn = v; best = k; } return best;
}
// Screens need a DOM: in a headless World (node tests, a worker) opening one is a no-op that returns null, never a throw
const hasDom = () => typeof document !== 'undefined' && typeof document.createElement === 'function';
const screen = (open) => (o) => (hasDom() ? open(o) : null);
export function install(ctx, world) {
  const subs = new Map(); const offs = [];
  const store = getStore(ctx);
  const toast = (t) => { try { ctx.game?.toast?.(t); } catch (e) {} };
  const emit = (kind, p = {}) => {
    for (const f of subs.get(kind) || []) { try { f(p); } catch (e) { console.error('[cards]', e); } }
    try { ctx.events?.emit?.('cards', { kind, ...p }); } catch (e) {}
    const R = ctx.rules;
    // native rule triggers (installed by src/parts/kit_cards.js until docs/HOOKS3.md W3-06 lands): group = duellist / pack / set / card name
    if (FIRE.has(kind)) { try { const g = [p.name, p.who, p.set, p.line, p.id].filter(Boolean).map(String); R?.fire?.(kind, { group: g[0] || '', groups: g, _internal: true }); } catch (e) {} }
    // game flags only for the milestones (a flag per card would bloat the save)
    if (kind === 'duelWon' || kind === 'setComplete') { try { R?.flags?.set?.('cards:' + kind, true); if (p.name) R?.flags?.set?.('cards:' + kind + ':' + p.name, true); } catch (e) {} }
    try { const v = { duelWon: 'cardsDuelsWon', setComplete: 'cardsSetsDone', packOpened: 'cardsPacksOpened', cardGot: 'cardsGot', duelLost: 'cardsDuelsLost' }[kind]; if (v) R?.vars?.add?.(v, 1); } catch (e) {}
  };
  const watchRewards = (rewards) => { for (const r of rewards || []) { emit('reward', r); if (r.kind === 'master') emit('setComplete', { name: r.set, set: r.set }); toast(`${SET[r.set]?.label}: ${r.label}!`); } };
  const S = {
    id, store, ctx,
    on(kind, fn) { if (!subs.has(kind)) subs.set(kind, new Set()); subs.get(kind).add(fn); return () => subs.get(kind)?.delete(fn); },
    emit,
    openBinder(o = {}) { return screen(openBinder)({ ctx, store, service: S, inPlay: true, ...o }); },
    openPack(line, o = {}) {
      line = packLine(line).id; if (o.grant) store.addPack(line, o.grant === true ? 1 : o.grant);
      return screen(openPackUI)({ ctx, store, line, count: o.count, inPlay: true, service: S, onClose: o.onClose,
        onOpened: (pulls) => { emit('packOpened', { name: line, line, pulls }); for (const p of pulls) { if (p.isNew) emit('cardGot', { name: p.id, id: p.id, rarity: p.rarity, set: getCard(p.id)?.set }); watchRewards(p.rewards); } } });
    },
    givePack(line, n = 1, o = {}) { line = packLine(line).id; store.addPack(line, n); toast(`${n > 1 ? n + ' x ' : ''}${packLabel(line)}${o.why ? ' - ' + o.why : ''}!`); emit('packGot', { name: line, line, n }); if (o.open) return S.openPack(line, { onClose: o.onClose }); return true; },
    giveCard(cid, o = {}) { const c = getCard(cid); if (!c) return false; const r = store.add(cid, !!o.foil); toast(`New card: ${c.name}${o.foil ? ' (foil)' : ''}`); if (r.isNew) emit('cardGot', { name: cid, id: cid, rarity: c.rarity, set: c.set }); watchRewards(r.rewards); return r; },
    giveLint(n) { store.addLint(n); toast(`+${n} Lint`); return store.data.lint; },
    startDuel(o = {}) {
      if (!o.practice && !store.data.starter) { return screen(openStarterPicker)({ ctx, store, inPlay: true, onClose: (picked) => { if (picked) S.startDuel(o); else o.onEnd?.(null); } }); }
      const d = o.duelist ? DUELIST[o.duelist] : null;
      const rematch = d && !o.practice ? store.beaten(d.id) : 0;
      let spec = o.deck; if (typeof spec === 'string' && spec.trim()) { try { spec = buildDeck(spec.trim()); } catch (e) { spec = null; } }
      const foeDeck = Array.isArray(spec) && spec.length >= 10 ? spec : duelistDeck(d?.id || 'nan_thimble', { rematch, favourite: store.favourite() });
      const mine = store.playableDeck() || (o.practice ? { cards: buildDeck('starter:quick_paws') } : null);
      if (!mine) { toast('Build a legal 20-card deck in your binder first!'); return S.openBinder({ tab: 'decks', onClose: () => o.onEnd?.(null) }); }
      return screen(openDuel)({ ctx, store, service: S, inPlay: true, duelist: d, name: (o.practice ? 'Practice · ' : '') + (o.name || d?.name || 'Rival'), look: d?.look, lines: { ...(d?.lines || {}), ...(o.lines || {}) },
        quirk: o.quirk || d?.quirk || 'none', rules: o.rules, ai: o.ai || d?.ai || 2, myDeck: mine.cards.slice(), foeDeck, table: o.table, mat: o.mat || store.data.mat, seed: o.seed,
        onEnd: (res) => {
          if (!o.practice && res && !res.conceded && res.winner != null) {
            const won = res.winner === 0; const who = d?.id || o.name || 'rival';
            store.recordDuel(who, won, { deck: mine.cards, seen: res.seen });
            if (won) {
              const first = store.beaten(who) === 1; const rw = o.reward || d?.reward || {};
              if (first && rw.pack) store.addPack(rw.pack, 1);
              const lint = (rw.lint || 10) + (first ? 25 : 0); store.addLint(lint);
              res.reward = { pack: first ? rw.pack : null, lint };
              emit('duelWon', { name: o.name || d?.name || 'rival', who, first });
            } else emit('duelLost', { name: o.name || d?.name || 'rival', who });
          }
          try { o.onEnd?.(res); } catch (e) { console.error(e); }
        } });
    },
    openShop(o = {}) { return screen(openCardShop)({ ctx, store, service: S, inPlay: true, ...o }); },
    openTrade(o = {}) { return screen(openTradeUI)({ ctx, store, service: S, inPlay: true, ...o }); },
  };
  // level hooks: clear reward and first boss
  const level = ctx.level || world?.level;
  const usesCards = (level?.parts || []).some((p) => String(p.type || '').startsWith('card_'));
  if (ctx.events?.on) {
    offs.push(ctx.events.on('win', () => {
      if (!usesCards || level?.ext?.cards?.clearPack === false) return;
      const key = 'clear:' + (ctx.gameInfo?.levelId || level?.name || 'level'); const d = store.data; d.clears ||= {};
      if (d.clears[key]) return; d.clears[key] = 1;
      const fr = dominantFranchise(level); S.givePack(fr, 1, { why: 'level clear reward' });
    }));
    offs.push(ctx.events.on('enemyDied', (p) => {
      const def = p?.entity?.def || (p?.type && ctx.registry?.getDef?.(p.type)); const isBoss = def && (def.boss || def.isBoss || (def.tags || []).includes('boss') || /boss/.test(p?.type || ''));
      if (!isBoss || !usesCards) return; const d = store.data; d.bosses ||= {}; if (d.bosses[p.type]) return; d.bosses[p.type] = 1; S.givePack('boss', 1, { why: 'first boss defeat' });
    }));
  }
  S.dispose = () => { for (const f of offs) { try { f?.(); } catch (e) {} } store.flush?.(); };
  try { ctx.registerSystem?.({ name: 'cardsKit', update() {}, dispose: () => S.dispose() }, { phase: 'post', name: 'cardsKit', builtin: true }); } catch (e) {}
  return S;
}
export default { id, install };
