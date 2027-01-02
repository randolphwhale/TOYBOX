// "When the hero dies": the two presets, and under them what comes back and what stays, kind by kind (play/deathRule.js). The same rows for the
// whole game (game/TitleDesigner.js) and for a level or area (LevelSettings.js); one placed piece has a choice of its own (PropsPanel.js).
//   comeBackControls({ own, now, scope: 'game' | 'level', base, who, auto, put({ onDeath?, comeBack? }, label) }) -> [nodes]
//     own   { onDeath, comeBack } of this step     now  every group filled in (deathRule.js comeBack): what is in force (null for a game that leaves it to its levels)
//     base  what the step below is called, when it says something; then a row that is set here has a way back
import { KINDS, KIND_IDS, cleanComeBack, comeBack, groupsIn, groupOf, kindOf, kindsOf, presetOf, withKind } from '../play/deathRule.js';
import { h } from './dom.js';
import { icon } from './icons.js';

export const PRESETS = [['checkpoint', 'Rewind the level', 'Everything goes back to how it was when the checkpoint was reached'], ['keep', 'Keep progress', 'Only the hero goes back: coins stay collected and enemies stay beaten']];
const words = (l) => (l.length < 2 ? l.join('') : l.slice(0, -1).join(', ') + ' and ' + l[l.length - 1]);
const verb = (l, many, one) => (l.length === 1 && l[0].single ? one : many);
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
export function describeComeBack(now, who = 'Lad') {
  const p = presetOf(now), says = kindsOf(now), stay = KINDS.filter((k) => says[k.id] === 'stay'), back = KINDS.filter((k) => says[k.id] === 'back');
  if (p === 'checkpoint') return 'Everything goes back to how it was when the checkpoint was first reached. Before any checkpoint: to the start of the level.';
  if (p === 'keep') return `Only ${who} goes back to the checkpoint. What was collected or beaten stays that way.`;
  const part = KINDS.filter((k) => says[k.id] === 'part'); if (part.length) return `This level was made when the kinds were cut differently: only some of the ${words(part.map((k) => k.one))} come back. Choose one to change that.`;
  const few = stay.length <= back.length ? stay : back;
  return few === stay ? `${cap(words(stay.map((k) => k.one)))} ${verb(stay, 'stay', 'stays')} as ${stay.length === 1 && stay[0].single ? 'it is' : 'they are'}. Everything else goes back to the checkpoint.` : `${cap(words(back.map((k) => k.one)))} ${verb(back, 'go', 'goes')} back to the checkpoint. Everything else stays as it is.`;
}
export function comeBackControls({ own, now, scope, base = null, who = 'Lad', auto = null, put }) {
  const mine = kindsOf(groupsIn(own.comeBack)), any = !!cleanComeBack(own.comeBack), all = now && kindsOf(now), game = scope === 'game', free = game && !own.onDeath, preset = now && presetOf(now), seg = game ? 'gb-seg' : 'tb-seg';
  const pick = (k, v) => {
    const next = withKind(own.comeBack, k.id, game && free && mine[k.id] === v ? undefined : v);
    const p = now && presetOf(groupsIn(withKind(now, k.id, v))); // all the same again: that is a preset
    put(p && !free ? { onDeath: p, comeBack: undefined } : { onDeath: own.onDeath, comeBack: next }, `${k.label}: ${v === 'stay' ? 'stay' : 'come back'}`);
  };
  const btn = (on, label, tip, click, id) => h('button', { class: on ? 'on' : '', 'aria-pressed': String(!!on), 'data-tip': label, 'data-sub': tip, 'data-v': id, style: { whiteSpace: 'nowrap', flex: '1 0 auto' }, onclick: click }, label);
  const presets = [...(game ? [['', 'As each level says', 'Levels choose for themselves']] : []), ...PRESETS];
  const on = (id) => (game ? (own.onDeath || '') === id && !any : preset === id);
  return [
    h('div', { class: seg, 'data-comeback': 'preset', style: game ? {} : { flexWrap: 'wrap', rowGap: '4px' } }, presets.map(([id, label, tip]) => btn(on(id), label, tip, () => put({ onDeath: id || undefined, comeBack: undefined }, 'When the hero dies: ' + label), id))),
    h('div', { class: 'cb-kinds' }, KINDS.map((k) => { const v = free ? mine[k.id] : all[k.id];
      return h('div', { class: 'cb-row', 'data-comeback': k.id }, h('label', { 'data-tip': k.label, 'data-sub': k.blurb }, k.label), h('div', { class: seg }, btn(v === 'back', 'Come back', 'As they were at the checkpoint', () => pick(k, 'back'), 'back'), btn(v === 'stay', 'Stay', 'As they were when ' + who + ' died', () => pick(k, 'stay'), 'stay')),
        base && mine[k.id] && !own.onDeath ? h('button', { class: 'dy-back', 'aria-label': `Back to the ${base}\u2019s setting`, 'data-tip': `Back to the ${base}\u2019s setting`, onclick: () => { put({ onDeath: own.onDeath, comeBack: withKind(own.comeBack, k.id) }, `${k.label}: same as ${base}`); }, html: icon('undo', 13) }) : null); })),
    h('p', { class: 'cb-note', 'data-comeback': 'note' }, free ? (any ? 'Chosen for every level. The rest is as each level says.' : 'Each level chooses.') : describeComeBack(now, who)),
    auto,
  ];
}
// one placed piece, or several: $dies
export const pieceSays = (def, level) => (comeBack(level)[groupOf(def)] === 'stay' ? 'stay' : 'back');
export const DIES = { back: 'Comes back', stay: 'Stays as it is' };
export const kindName = (def) => KINDS[KIND_IDS.indexOf(kindOf(def))].one;
export const asKind = (def) => { const k = KINDS[KIND_IDS.indexOf(kindOf(def))]; return `As ${k.one} ${k.single ? 'does' : 'do'} here`; };
