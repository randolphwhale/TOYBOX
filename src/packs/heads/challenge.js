// G0.5 pack head (app chunk): the rule / editor registrations of src/parts/kit_challenge.js, kept out of its lazy body so the Rules panel, menus
// and rules work before the body chunk loads. The body imports this file (Node: same order as before).
import { registerTriggers } from '../../logic/vocab.js';
// rule vocabulary (HOOKS3 W3-09): the kit fires these through ctx.rules.fire with {entity, ...}; GROUP = the part's group / name
registerTriggers({
  courseStart: { fam: 'Challenge', label: 'a course GROUP starts', slots: ['group'] }, courseSplit: { fam: 'Challenge', label: 'a split gate GROUP is passed', slots: ['group'] },
  courseClear: { fam: 'Challenge', label: 'the course GROUP is cleared', slots: ['group'] }, courseFail: { fam: 'Challenge', label: 'the course GROUP is failed', slots: ['group'] },
  bellClear: { fam: 'Challenge', label: 'the timer bells GROUP are all rung', slots: ['group'] }, ringClear: { fam: 'Challenge', label: 'the gem rings GROUP are all collected', slots: ['group'] },
  hoopsDone: { fam: 'Challenge', label: 'the hoops GROUP are all passed', slots: ['group'] }, slam: { fam: 'Challenge', label: 'GROUP slams down', slots: ['group'] },
  tripped: { fam: 'Challenge', label: 'the tripwire GROUP is tripped', slots: ['group'] }, beat: { fam: 'Challenge', label: 'the beat conductor GROUP ticks', slots: ['group'] },
}, ['courseStart', 'courseSplit', 'courseClear', 'courseFail', 'bellClear', 'ringClear', 'hoopsDone', 'slam', 'tripped', 'beat']);
