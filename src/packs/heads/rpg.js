// G0.5 pack head (app chunk): the rule / editor registrations of src/parts/kit_rpg.js, kept out of its lazy body so the Rules panel, menus
// and rules work before the body chunk loads. The body imports this file (Node: same order as before).
import { registerTriggers } from '../../logic/vocab.js';
import { registerAction } from '../../logic/actions.js';
// ------------------------------------------------------------------ rule vocabulary (runtime install; docs/HOOKS3.md "Wave 3 requests" W3-08)
(function installVocab() {
  registerTriggers({
    chestOpened: { fam: 'RPG', label: 'a loot chest GROUP is opened', slots: ['group'] },
  }, ['chestOpened']);
  registerAction('giveRpgItem', (X, a) => { X.ctx.bag?.add(String(a.value ?? a.item ?? ''), Math.max(1, Math.round(+a.n || 1))); });
})();
