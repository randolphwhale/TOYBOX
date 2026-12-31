// Weapons: one window for what a maker says about them (settings.weapons of a level, or the options of a whole game; game/weaponsRecord.js).
//
//   openWeaponsMenu(ed, { scope: 'level' | 'game', weapon: id })
//
//   May he own more than he carries? And weapon by weapon: does it wear out, what does carrying it do, what becomes of it when he dies.
// How many he can carry is a rule of the game, not a setting (systems/hands.js); the window says it. The look is the wardrobe window's.
import '../wardrobe/wardrobe.css';
import { h } from '../dom.js';
import { heroWords } from '../heroWords.js';
import { icon } from '../icons.js';
import { Batch, SetSettings } from '../History.js';
import { currentGame, editingLevel, editGame } from '../game/GameBoard.js';
import { mainArea, settingsOf, gameSettings } from '../../game/forPlay.js';
import { moveOptions } from '../statsControls.js';
import { mergeWeapons, cleanWeapons, usesOf, carryEffects, MOST_USES } from '../../game/weaponsRecord.js';
import { sliceList } from '../../successor/curation.js';
import { handsOf } from '../../systems/hands.js';
import * as API from '../../systems/api.js';
import { effectIds, effectKind, effectText, isMove, nameStats } from '../../play/effects.js';
import { statsOf } from '../../core/stats.js';
import { inForce } from '../SystemsDisplays.js';
import { gearPicture, cutout } from '../../ui/handheld/gearPicture.js';

export const DIES_SAYS = { keep: 'Kept', lose: 'Lost', rest: 'Like the rest of the level' };
const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null), clone = (v) => (v === undefined ? undefined : structuredClone(v));
const inGame = () => (currentGame() && editingLevel() ? currentGame() : null);
const beneath = (level) => mergeWeapons(inGame()?.options?.weapons, mainArea(level)?.settings?.weapons);
export const weaponsNow = (level) => mergeWeapons(beneath(level), level.settings?.weapons);
// what a weapon does here, in a few words: '' when there is nothing to say
export function weaponSays(w, id) {
  const uses = usesOf(w, id), does = effectText(carryEffects(w, id)), dies = w.kinds?.[id]?.dies;
  return [uses ? `breaks after ${uses} use${uses === 1 ? '' : 's'}` : '', does && `while carried: ${does}`, dies === 'keep' ? 'kept when dying' : dies === 'lose' ? 'lost when dying' : ''].filter(Boolean).join(' \u00b7 ');
}
export function weaponsSummary(level) { const w = weaponsNow(level), n = Object.keys(w.kinds || {}).filter((id) => weaponSays(w, id)).length; return [w.own ? 'can own more than are carried' : 'only what is carried', n ? `${n} weapon${n === 1 ? '' : 's'} with rules of ${n === 1 ? 'its' : 'their'} own` : ''].filter(Boolean).join(' \u00b7 '); }

export function openWeaponsMenu(ed, opts = {}) {
  const level = () => ed.store.getLevel(), W = heroWords(level()), U = { scope: opts.scope === 'game' && inGame() ? 'game' : 'level', id: opts.weapon || null, done: [], undone: [] };
  const root = h('div', { class: 'we-root wm-root' }), side = h('div', { class: 'wm-side' }), page = h('div', { class: 'we-page' }), foot = h('div', { class: 'we-foot' }); let open = true;
  let own, below, eff; const read = () => { own = (U.scope === 'game' ? inGame()?.options?.weapons : level().settings.weapons) || {}; below = U.scope === 'game' ? {} : beneath(level()); eff = mergeWeapons(below, own); nameStats(statsOf(U.scope === 'game' ? inGame()?.options : inForce(level())).list); }; read();
  const placed = () => level().parts.filter((p) => p.type.startsWith('gear_')).map((p) => p.type.slice(5)).filter((id) => API.getWeapon(id));
  const all = () => { const ids = new Set([...sliceList('weapon', [...(API.allWeapons?.() || [])]).filter((r) => r.slot !== 'back').map((r) => r.id), ...placed(), ...Object.keys(eff.kinds || {}), U.id].filter(Boolean)); return [...ids].map((id) => API.getWeapon(id)).filter(Boolean).sort((a, b) => a.label.localeCompare(b.label)); };
  U.id ||= all()[0]?.id;

  // ---- writing: every change is one undo step
  function write(next, label) {
    next = cleanWeapons(next) || undefined; if (same(next, cleanWeapons(own))) return draw(); let go, back;
    if (U.scope === 'game') { const was = clone(inGame().options?.weapons), put = (v) => () => editGame(label, (g) => { g.options ||= {}; if (v) g.options.weapons = clone(v); else delete g.options.weapons; }); go = put(next); back = put(was); go(); }
    else { ed.history.push(new Batch([new SetSettings({ weapons: clone(level().settings.weapons) }, { weapons: next })], label)); go = () => ed.redo(); back = () => ed.undo(); }
    U.done.push({ label, back, go }); U.undone.length = 0; read(); draw();
  }
  const undo = () => { const s = U.done.pop(); if (s) { s.back(); U.undone.push(s); read(); draw(); } }, redo = () => { const s = U.undone.pop(); if (s) { s.go(); U.done.push(s); read(); draw(); } };
  const kind = (key, v, label) => { const mine = { ...own.kinds?.[U.id] }, under = below.kinds?.[U.id]?.[key], nil = key === 'uses' ? 0 : key === 'effects' ? [] : 'level'; if (same(v, under ?? nil)) delete mine[key]; else mine[key] = v; if (key === 'dies' && v === 'level') delete mine.dies; write({ ...own, kinds: { ...own.kinds, [U.id]: mine } }, label); };

  const note = (...t) => h('p', { class: 'we-note' }, ...t), toggle = (on, label, says, fn) => h('label', { class: 'we-tog' }, h('input', { type: 'checkbox', checked: on, 'aria-label': label, onchange: (e) => fn(e.target.checked) }), h('span', {}, h('b', {}, label), says ? h('small', {}, says) : null));
  function effectList(l, set) {
    const free = effectIds().filter((k) => !l.some((e) => e.id === k)), put = (i, v) => set(v === null ? l.filter((_, j) => j !== i) : l.map((e, j) => (j === i ? { ...e, value: v } : e)));
    return h('div', { class: 'we-fx' }, l.map((e, i) => { const k = effectKind(e.id); if (!k) return null; return h('div', { class: 'we-fxrow' }, h('b', {}, k.label), k.kind === 'switch' ? h('span', {}, 'on') : h('span', { class: 'n' }, h('input', { type: 'number', min: k.min, max: k.max, step: k.step, value: e.value, 'aria-label': k.label, onchange: (ev) => { const v = Math.min(k.max, Math.max(k.min, +ev.target.value || 0)); put(i, v || null); } }), k.kind === 'percent' ? '%' : ''), h('button', { class: 'we-x', 'aria-label': 'Remove ' + k.label, html: icon('close', 14), onclick: () => put(i, null) })); }),
      l.length ? h('p', { class: 'we-says' }, W('Lad ') + effectText(l).replace(/^\+/, 'has +') + '.') : null, l.some((e) => isMove(e.id)) ? note(W('A move given here is his only while he carries the weapon.')) : null, l.map((e) => effectKind(e.id)?.note).filter(Boolean).map((t) => note(t)),
      free.length ? h('select', { class: 'tb-select', 'aria-label': 'Add an effect', onchange: (e) => { const k = e.target.value; if (k) set([...l, { id: k, value: effectKind(k).kind === 'switch' ? true : effectKind(k).d ?? 1 }]); } }, h('option', { value: '' }, '+ Add an effect\u2026'), free.map((k) => h('option', { value: k }, effectKind(k).label)), moveOptions(l)) : null);
  }
  function tile(r) {
    const c = h('canvas', { width: 192, height: 192 }), b = h('button', { class: 'we-tile' + (r.id === U.id ? ' on' : ''), 'aria-pressed': String(r.id === U.id), 'data-weapon': r.id, onclick: () => { U.id = r.id; draw(); } }, c, h('span', {}, r.label), weaponSays(eff, r.id) ? h('small', {}, usesOf(eff, r.id) ? `${usesOf(eff, r.id)} uses` : 'Own rules') : null);
    gearPicture(r, (img) => { const g = c.getContext('2d'); if (img) { g.setTransform(2, 0, 0, 2, 0, 0); cutout(g, img, 48, 50, 78); } }); return b;
  }
  function draw() {
    if (!open) return; const g = inGame(), r = API.getWeapon(U.id), uses = usesOf(eff, U.id), does = carryEffects(eff, U.id), dies = eff.kinds?.[U.id]?.dies || 'level', top = side.scrollTop, focus = document.activeElement?.getAttribute?.('aria-label');
    const rule = settingsOf(level(), gameSettings(g)).dying?.gear || 'rest', pick = (v, l, says) => h('button', { role: 'radio', 'aria-checked': String(dies === v), class: dies === v ? 'on' : '', 'data-dies': v, onclick: () => kind('dies', v, `${r.label}: ${l.toLowerCase()}`) }, h('b', {}, l), h('small', {}, W(says)));
    side.replaceChildren(h('div', { class: 'we-tiles' }, all().map(tile)));
    page.replaceChildren(...[
      h('h3', {}, W('How much Lad carries')), note(W('Three weapons at most: one in each hand and one on his back. Two at most as soon as one of them takes both hands. C puts the next one into his right hand.')),
      toggle(!!eff.own, W('He can own more than he carries'), W('What he finds and can\u2019t carry goes into the Weapons menu (in the pause menu), where he chooses what to take along. Off: it changes places with the weapon in his right hand.'), (v) => write({ ...own, own: v === !!below.own ? undefined : v }, v ? 'Can own more weapons' : 'Only owns what is carried')),
      r && h('h3', { style: { marginTop: '24px' } }, r.label), r && note(handsOf(r) === 2 ? 'Takes both hands.' : r.slot === 'back' ? 'Worn on the back.' : 'Takes one hand.'),
      r && toggle(uses > 0, 'It wears out', eff.own ? W('Only a hit on an enemy or a breakable object counts as a use. Used up, it breaks. He can collect several and use them one after another.') : 'Only a hit on an enemy or a breakable object counts as a use. Used up, it breaks.', (v) => kind('uses', v ? 20 : 0, r.label + (v ? ' wears out' : ' never breaks'))),
      r && uses > 0 && h('div', { class: 'we-fxrow', style: { maxWidth: '320px' } }, h('b', {}, 'Uses before it breaks'), h('span', { class: 'n' }, h('input', { type: 'number', min: 1, max: MOST_USES, step: 1, value: uses, 'aria-label': 'Uses before it breaks', onchange: (e) => kind('uses', Math.max(1, Math.min(MOST_USES, Math.round(+e.target.value) || 1)), r.label + ': uses') }))),
      r && h('h3', {}, W('While he carries it')), r && note(W('In either hand or on his back, whether he is using it or not.')), r && h('div', { class: 'we-brings' }, effectList(does, (l) => kind('effects', l, 'Carrying the ' + r.label))),
      r && h('h3', {}, W('When he dies')), r && h('div', { class: 'we-radios', role: 'radiogroup' }, pick('level', 'As set for the level', { rest: 'Now: like the rest of the level (\u201cWhen the hero dies\u201d).', keep: 'Now: weapons are kept.', lose: 'Now: weapons are lost.' }[rule]), pick('rest', 'Like the rest', 'Goes back to the checkpoint if the level does.'), pick('keep', 'Kept', 'He still has it, also if he found it after the checkpoint.'), pick('lose', 'Lost', 'It lies again where he found it. Starting gear stays.')),
    ].filter(Boolean));
    root.replaceChildren(side, h('div', { class: 'we-main' }, g ? h('div', { class: 'we-scopes' }, [['game', 'Whole game'], ['level', 'This level']].map(([id, l]) => h('button', { class: U.scope === id ? 'on' : '', onclick: () => { U.scope = id; read(); draw(); } }, l)), h('small', {}, U.scope === 'game' ? `Every level of ${g.title || 'this game'} starts from this.` : 'Only in this level. Anything you leave alone follows the whole game.')) : null, page));
    side.scrollTop = top; if (focus && !root.contains(document.activeElement)) [...root.querySelectorAll('[aria-label]')].find((x) => x.getAttribute('aria-label') === focus)?.focus({ preventScroll: true });
    const act = (label, ico, fn, list) => h('button', { class: 'tb-act', disabled: !list.length, 'data-tip': list.length ? `${label}: ${list.at(-1).label}` : null, onclick: fn, html: icon(ico, 16) + ' ' + label });
    foot.replaceChildren(act('Undo', 'undo', undo, U.done), act('Redo', 'redo', redo, U.undone), h('span', { style: { flex: '1' } }), h('button', { class: 'tb-act primary', onclick: () => ed.ui.modal.close() }, 'Done'));
  }
  const onKey = (e) => { if (!(e.ctrlKey || e.metaKey) || (e.code !== 'KeyZ' && e.code !== 'KeyY') || e.target?.type === 'text') return; e.preventDefault(); e.stopImmediatePropagation(); if (e.code === 'KeyY' || e.shiftKey) redo(); else undo(); };
  addEventListener('keydown', onKey, true);
  ed.ui.modal.show({ title: 'Weapons', iconName: 'gear', color: '#ff8a3d', body: root, foot, size: 'we-modal', onClose: () => { open = false; removeEventListener('keydown', onKey, true); try { ed.ui.schedulePanel(true); } catch (e) {} } });
  draw(); return { U, draw };
}
