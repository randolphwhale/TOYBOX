// G0.5 pack head (app chunk): the rule / editor registrations of src/parts/kit_quest.js, kept out of its lazy body so the Rules panel, menus
// and rules work before the body chunk loads. The body imports this file (Node: same order as before).
import { registerPanel } from '../../editor/panels/registry.js';
import { registerCommand } from '../../editor/tools/registry.js';
import { registerTriggers } from '../../logic/vocab.js';
import { registerAction } from '../../logic/actions.js';
const norm = (s) => String(s ?? '').trim().toLowerCase().replace(/\s+/g, '_');
// ================================================================================================================ rule vocabulary
(function installVocab() {
  try {
    registerTriggers({
      abilityGained: { fam: 'Exploration', label: 'the hero gains the ability GROUP', slots: ['group'] },
      gateOpened: { fam: 'Exploration', label: 'the gate GROUP opens', slots: ['group'] },
      roomEntered: { fam: 'Exploration', label: 'the hero enters room GROUP', slots: ['group'] },
      areaComplete: { fam: 'Exploration', label: 'every shard of area GROUP is found', slots: ['group'] },
    }, ['roomEntered', 'gateOpened']);
    const Q = (X) => X?.ctx?.kits?.quest || null;
    registerAction('giveAbility', (X, a) => { Q(X)?.grant?.(norm(a.value ?? a.ability ?? ''), { from: 'rule' }); });
    registerAction('takeAbility', (X, a) => { Q(X)?.revoke?.(norm(a.value ?? a.ability ?? '')); });
    registerAction('revealMap', (X, a) => { Q(X)?.revealArea?.(String(a.value ?? a.area ?? 'all')); });
  } catch (e) { /* vocab unavailable */ }
})();
// ================================================================================================================ editor (lazy: loads the kit)
const withKit = (fn) => import('../../kits/load.js').then((L) => L.ensureKits(['quest']).then(() => { const k = L.getKit('quest'); if (k) fn(k); })).catch((e) => console.warn('[quest] editor tools failed to load', e));
try {
  registerPanel({
    id: 'quest', title: 'Exploration', icon: 'map', dock: 'float', order: 72, keywords: 'quest metroidvania ability gate key door wizard doctor reachability softlock map room exploration backtrack',
    tip: 'Exploration tools: the gate / ability wizard, the Reachability doctor (softlocks, one-way traps) and the level\'s exploration settings',
    build(el, ed) { const win = el.parentElement; if (win) { win.style.width = 'min(560px, 94vw)'; win.style.maxHeight = '86vh'; } el.textContent = 'Loading exploration tools...'; withKit((k) => { el.textContent = ''; try { k.editorPanel?.(el, ed); } catch (e) { console.error('[quest panel]', e); } }); },
    onShow(el) { el.__view?.render?.(); },
  });
  registerCommand({ id: 'quest.open', label: 'Open Exploration tools (gate wizard, reachability doctor)', group: 'Build', icon: 'map', keywords: 'metroidvania ability gate doctor softlock map', run: (ed) => ed?.ui?.openPanel?.('quest') });
  registerCommand({ id: 'quest.doctor', label: 'Check reachability (softlocks, one-way traps)', group: 'Build', icon: 'map', keywords: 'doctor softlock reachability metroidvania', run: (ed) => { ed?.ui?.openPanel?.('quest'); } });
} catch (e) { /* editor registries unavailable (headless) */ }
