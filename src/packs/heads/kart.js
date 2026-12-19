// G0.5 pack head (app chunk): the rule / editor registrations of src/parts/kit_kart_race.js / kit_kart_track.js, kept out of its lazy body so the Rules panel, menus
// and rules work before the body chunk loads. The body imports this file (Node: same order as before).
import { registerTriggers } from '../../logic/vocab.js';
import { registerAction } from '../../logic/actions.js';
import { packNS } from '../ns.js';
export const KART_TRIGGERS = {
  kartRaceStart: { fam: 'Racing', label: 'the race starts (GO!)' },
  kartCountdown: { fam: 'Racing', label: 'the countdown shows N', slots: ['group'] },
  kartLap: { fam: 'Racing', label: 'WHO starts lap N', slots: ['group'], match: (w, p) => (!w.n || +w.n === +p.lap) && (!w.who || w.who === 'any' || w.who === p.who) },
  kartFinalLap: { fam: 'Racing', label: 'WHO starts the final lap', slots: ['group'], match: (w, p) => !w.who || w.who === 'any' || w.who === p.who },
  kartFinish: { fam: 'Racing', label: 'WHO finishes in place N or better', slots: ['group', 'n'], match: (w, p) => (!w.n || +p.place <= +w.n) && (!w.who || w.who === 'any' || w.who === p.who) },
  kartPlace: { fam: 'Racing', label: 'the hero moves into place N', slots: ['n'], match: (w, p) => !w.n || +w.n === +p.place },
  kartItemUsed: { fam: 'Racing', label: 'WHO uses ITEM', slots: ['group', 'item'], match: (w, p) => (!w.item || w.item === 'any' || w.item === p.item) && (!w.who || w.who === 'any' || w.who === p.who) },
  kartHit: { fam: 'Racing', label: 'WHO is hit (by ITEM)', slots: ['group', 'item'], match: (w, p) => (!w.item || w.item === 'any' || w.item === p.by) && (!w.who || w.who === 'any' || w.who === p.who) },
  kartCoins: { fam: 'Racing', label: 'the hero has N race coins', slots: ['n'], match: (w, p) => p.who === 'player' && (!w.n || +p.coins >= +w.n) },
  kartBalloon: { fam: 'Racing', label: 'WHO loses a balloon', slots: ['group'] },
  kartBattleOver: { fam: 'Racing', label: 'the battle ends (hero in place N or better)', slots: ['n'], match: (w, p) => !w.n || +p.place <= +w.n },
  kartEliminated: { fam: 'Racing', label: 'a racer is towed out (Last Wheel)', slots: ['group'] },
};
const KART_REPEATS = ['kartCountdown', 'kartLap', 'kartPlace', 'kartItemUsed', 'kartHit', 'kartCoins', 'kartBalloon', 'kartEliminated'];
const kartAction = (verb) => (X, a) => { const k = X.ctx?.kits?.kart; if (k?.ruleAction) { k.ruleAction(verb, a); return; } X.log?.(`kart kit not loaded: ${verb} skipped`, 'warn'); };
export const KART_ACTIONS = ['kartGiveItem', 'kartBoost', 'kartSlow', 'kartCoins', 'kartSetLaps', 'kartEndRace', 'kartRestart', 'kartTow', 'kartSetDifficulty'];
export function registerKartVocab() {
  registerTriggers(KART_TRIGGERS, KART_REPEATS);
  for (const id of KART_ACTIONS) registerAction(id, kartAction(id));
}
try { registerKartVocab(); } catch (e) { console.warn('[kart] vocab', e); }

import { registerSelectionAction, registerCommand } from '../../editor/tools/registry.js';
const isPiece = (p) => !!p && !!packNS('kit_kart_track')?.isRibPiece?.(p);
const lazyEditor = () => import('../../kits/kart/track/editor.js');
const runLazy = (fn) => (ed, parts, btn) => { lazyEditor().then((m) => m[fn]?.(ed, parts, btn)).catch((e) => { console.error('[kart editor]', e); ed?.ui?.toast?.('The kart track tools failed to load', 'bad', 2500); }); };
try {
  registerSelectionAction({id:'kt_shape',icon:'flag',tip:'Shape road',sub:'Edit bends, climbs and twists in 3D',order:29,when:(ed,ps)=>ps.length===1&&ps[0].type==='kt_gravity_run',run:runLazy('shapeGravity')});
  registerSelectionAction({ id: 'kt_next', icon: 'plus', tip: 'Next piece', sub: 'Add a track piece snapped to the open end', order: 30, color: '#ff8a1f', when: (ed, ps) => ps.length === 1 && isPiece(ps[0]), run: runLazy('openNextPicker') });
  registerSelectionAction({ id: 'kt_snap', icon: 'magnet', tip: 'Snap to track', sub: 'Move this piece onto the nearest open track end', order: 31, when: (ed, ps) => ps.length === 1 && isPiece(ps[0]), run: runLazy('snapSelected') });
  registerSelectionAction({ id: 'kt_close', icon: 'loop', tip: 'Close the loop', sub: 'Fit a connector from this open end back to the start', order: 32, when: (ed, ps) => ps.length === 1 && isPiece(ps[0]), run: runLazy('closeLoop') });
  registerSelectionAction({ id: 'kt_drive', icon: 'play', tip: 'Drive from here', sub: 'Test-drive a kart starting on this piece', order: 33, when: (ed, ps) => ps.length === 1 && isPiece(ps[0]), run: runLazy('driveFromHere') });
  registerCommand({ id: 'kart.starter', label: 'New kart track (starter circuit)', group: 'Build', icon: 'flag', keywords: 'kart race track circuit template starter', run: (ed) => lazyEditor().then((m) => m.placeStarter?.(ed)) });
  registerCommand({ id: 'kart.doctor', label: 'Track Doctor (check this kart track)', group: 'Build', icon: 'check', keywords: 'kart track doctor check validate', run: (ed) => lazyEditor().then((m) => m.trackDoctor?.(ed)) });
} catch (e) { /* editor registry unavailable (headless) */ }
