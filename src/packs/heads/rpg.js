// G0.5 pack head (app chunk): the rule / editor registrations of src/parts/kit_rpg.js, kept out of its lazy body so the Rules panel, menus
// and rules work before the body chunk loads. The body imports this file (Node: same order as before).
import { registerPanel } from '../../editor/panels/registry.js';
import { registerCommand } from '../../editor/tools/registry.js';
import { registerTriggers } from '../../logic/vocab.js';
import { registerAction } from '../../logic/actions.js';
const norm = (s) => String(s || '').trim().toLowerCase().replace(/\s+/g, '_');
// ------------------------------------------------------------------ rule vocabulary (runtime install; docs/HOOKS3.md "Wave 3 requests" W3-08)
(function installVocab() {
  registerTriggers({
    levelReached: { fam: 'RPG', label: 'the hero reaches level GROUP', slots: ['group'] },
    questDone: { fam: 'RPG', label: 'the quest GROUP is finished', slots: ['group'] },
    questStep: { fam: 'RPG', label: 'the quest GROUP moves on a step', slots: ['group'] },
    chestOpened: { fam: 'RPG', label: 'a loot chest GROUP is opened', slots: ['group'] },
  }, ['questStep', 'chestOpened']);
  registerAction('giveXp', (X, a) => { const k = X.ctx.kits?.rpg; if (k) k.giveXp(Math.max(0, Math.round(+(a.n ?? a.value) || 0)), 'rule'); });
  registerAction('startQuest', (X, a) => { const k = X.ctx.kits?.rpg; if (k) { const v = String(a.value ?? a.quest ?? ''); const w = norm(v); for (const [id, d] of k.quests) if (id === v || norm(d.name) === w) { k.startQuest(id); break; } } });
  registerAction('giveRpgItem', (X, a) => { const k = X.ctx.kits?.rpg; if (k) k.addItem(String(a.value ?? a.item ?? ''), Math.max(1, Math.round(+a.n || 1))); });
})();

// ------------------------------------------------------------------ editor (lazy: the panel and section bodies live in the kit chunk)
// kits/load.js is reached lazily (its Node @eager block imports every kit engine; see CONTRACTS3 19)
let L = null; const loadL = () => import('../../kits/load.js').then((m) => (L = m));
const getKit = (n) => L?.getKit(n) || null;
const usesRpg = (ed) => { try { return !!L?.kitUsed('rpg', ed?.store?.getLevel?.()); } catch (e) { return false; } };
// the kit's editor side: { on: this level or its game uses RPG, kit } (null until it is here; `ready` is called then). Used by editor/insideTable.js
export function rpgTools(ed, ready, needed = false) {
  if (!L) { loadL().then(ready).catch(() => {}); return { on: false, kit: null }; }
  const on = L.kitsFor(ed.store.getLevel(), true).includes('rpg'), kit = getKit('rpg') || null; if ((on || needed) && !kit) withKit(ready);
  return { on, kit };
}
const withKit = (fn) => loadL().then(() => L.ensureKits(['rpg'])).then(() => { const k = getKit('rpg'); if (k) fn(k); }).catch((e) => console.warn('[rpg] editor failed to load', e));
try {
  // keep the (wide) float window inside the viewport once it has been placed
  const fitWin = (win) => { const fit = () => { try { const r = win.getBoundingClientRect(); const vw = window.innerWidth; if (r.width && r.right > vw - 8) win.style.left = Math.max(8, vw - r.width - 8) + 'px'; } catch (e) {} }; try { requestAnimationFrame(fit); setTimeout(fit, 120); setTimeout(fit, 400); } catch (e) {} };
  registerPanel({
    id: 'rpg', title: 'RPG', icon: 'star', dock: 'float', order: 70, keywords: 'rpg quest quests loot table stats level xp journal companion',
    tip: 'RPG layer: quests (14 step types), loot tables and the level\'s RPG settings',
    build(el, ed) { const win = el.parentElement; if (win) { win.style.width = 'min(860px, 94vw)'; win.style.maxHeight = '86vh'; fitWin(win); } el.textContent = 'Loading the RPG tools...'; withKit((k) => { el.textContent = ''; el.__view = k.buildEditor(el, ed); }); },
    onShow(el) { if (el.parentElement) fitWin(el.parentElement); el.__view?.render?.(); },
  });
  registerCommand({ id: 'rpg.open', label: 'Open RPG tools (quests, loot, settings)', group: 'Build', icon: 'star', keywords: 'rpg quest loot stats', run: (ed) => ed?.ui?.openPanel?.('rpg') });
} catch (e) { /* editor registries unavailable (headless) */ }
if (typeof window !== 'undefined') {
  loadL().catch(() => {}); import('../../editor/PropsPanel.js').then((m) => {
    m.registerPropSection?.({
      id: 'rpg_enemy', title: 'RPG', icon: 'star', order: 40,
      appliesTo: (c) => c.defs?.length > 0 && c.defs.every((d) => d?.category === 'enemies'),
      summary: (c) => { if(!usesRpg(c.ed))return 'Set enemy level'; const k = getKit('rpg'); return k?.enemySummary ? k.enemySummary(c) : ''; },
      render(el, c) { const k = getKit('rpg'); if (k) k.renderEnemySection(el, c); else { el.textContent = 'Loading...'; withKit((kk) => kk.renderEnemySection(el, c)); } },
    });
  }).catch(() => {});
}
