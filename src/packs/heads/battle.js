// G0.5 pack head (app chunk): the rule / editor registrations of src/parts/kit_battle.js, kept out of its lazy body so the Rules panel, menus
// and rules work before the body chunk loads. The body imports this file (Node: same order as before).
import { registerTriggers } from '../../logic/vocab.js';
import { registerAction } from '../../logic/actions.js';
// ------------------------------------------------------------------ rule vocabulary (runtime install; see header)
(function installVocab() {
  registerTriggers({
    battleWon: { fam: 'Pets', label: 'the hero wins a pet battle against GROUP', slots: ['group'] },
    battleLost: { fam: 'Pets', label: 'the hero loses a pet battle to GROUP', slots: ['group'] },
    battleStart: { fam: 'Pets', label: 'a pet battle with GROUP starts', slots: ['group'] },
    petBefriended: { fam: 'Pets', label: 'the hero befriends a pet (GROUP: species or zone)', slots: ['group'] },
  }, ['battleStart', 'petBefriended', 'battleLost']);
  registerAction('givePet', (X, a) => { const k = X.ctx.kits?.battle; if (!k) { X.log?.('givePet: the Pet Battles kit is not in this level', 'warn'); return; } k.givePet(a.value ?? a.species, Math.max(1, Math.round(+(a.n ?? a.level ?? 5) || 5)), { how: 'gift' }); });
  registerAction('healParty', (X) => { const k = X.ctx.kits?.battle; if (k) { k.healParty(); X.ctx.game?.toast?.('Your pets are fully healed!'); } });
})();
