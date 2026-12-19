// G0.5 pack head (app chunk): the rule / editor registrations of src/parts/kit_cards.js, kept out of its lazy body so the Rules panel, menus
// and rules work before the body chunk loads. The body imports this file (Node: same order as before).
import { registerTriggers } from '../../logic/vocab.js';
import { registerAction } from '../../logic/actions.js';
const anyOpen = () => typeof document !== 'undefined' && !!document.querySelector('.scx'); // same test as kit_cards.js
// ------------------------------------------------------------------ rule vocabulary (runtime install; see header)
(function installVocab() {
  registerTriggers({
    duelWon: { fam: 'Cards', label: 'the hero wins a card duel against GROUP', slots: ['group'] },
    duelLost: { fam: 'Cards', label: 'the hero loses a card duel to GROUP', slots: ['group'] },
    setComplete: { fam: 'Cards', label: 'the hero completes the card set GROUP', slots: ['group'] },
    packOpened: { fam: 'Cards', label: 'the hero opens a card pack (GROUP: pack line)', slots: ['group'] },
    cardGot: { fam: 'Cards', label: 'the hero gets a new card (GROUP: card id or set)', slots: ['group'] },
  }, ['duelWon', 'duelLost', 'packOpened', 'cardGot']);
  const kitOf = (X, verb) => { const k = X.ctx.kits?.cards; if (!k) X.log?.(`${verb}: the Trading Cards kit is not in this level (place any card_ part)`, 'warn'); return k; };
  registerAction('giveCardPack', (X, a) => { const k = kitOf(X, 'giveCardPack'); if (k) k.givePack(String(a.value ?? a.line ?? 'basics'), Math.max(1, Math.round(+(a.n ?? 1) || 1)), { why: a.text || '' }); });
  registerAction('giveCard', (X, a) => { const k = kitOf(X, 'giveCard'); if (k) k.giveCard(String(a.value ?? a.card ?? ''), { foil: !!a.foil }); });
  registerAction('giveLint', (X, a) => { const k = kitOf(X, 'giveLint'); if (k) k.giveLint(Math.max(1, Math.round(+(a.n ?? a.value ?? 10) || 10))); });
  registerAction('openBinder', (X) => { const k = kitOf(X, 'openBinder'); if (k && !anyOpen()) k.openBinder({}); });
  registerAction('startDuel', (X, a, info) => {
    const list = X.resolve?.(a.entity ?? a.group ?? a.target, info) || [];
    for (const e of list) if (typeof e.onRuleAction === 'function' && e.onRuleAction('startDuel', a, X.ctx)) return;
    const k = kitOf(X, 'startDuel'); if (k && !anyOpen()) k.startDuel({ duelist: a.value || 'nan_thimble' });
  });
})();
