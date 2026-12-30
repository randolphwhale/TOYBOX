// The controls for what dying costs (game/dying.js). The same rows for the whole game (game/TitleDesigner.js), a level or area
// (LevelSettings.js) and a zone (PropsPanel.js): what is set here wins, everything else shows what the step below says.
//   dyingControls({ own, below, scope: 'game' | 'level' | 'area' | 'zone', base, inGame, who, put(record | undefined, label) }) -> [nodes]
//     own    the record of this step (may be undefined)     below  what is in force without it (merged)
//     base   what the step below is called ('game' | 'level'); null = nothing below, so there is nothing to go back to
import { cleanDying, costsLife, canEnd, describeDying, fullDying, mergeDying, FREE, MAX_COINS, MAX_LIVES } from '../game/dying.js';
import { h } from './dom.js';
import { icon } from './icons.js';

const LABEL = { lives: 'Lives', per: 'Lives are counted', cost: 'What a death costs', gear: 'His weapons when he dies', short: 'When coins run short', overCoins: 'What a game over costs', overTo: 'After a game over' };
export function dyingControls({ own, below = {}, scope, base = null, inGame = false, who = 'Lad', put }) {
  own = cleanDying(own) || {}; const now = mergeDying(below, own), r = fullDying(now, inGame), zone = scope === 'zone';
  if (scope === 'area' && own.lives !== undefined) r.per = 'area';
  const set = (patch, label) => put(cleanDying({ ...own, ...patch }), label);
  const wide = scope === 'game', seg = (list, cur, on, off) => h('div', { class: wide ? 'gb-seg' : 'tb-seg' }, list.map(([v, l, tip]) => h('button', { class: cur === v ? 'on' : '', disabled: off || null, 'aria-pressed': String(cur === v), 'data-tip': tip ? l : null, 'data-sub': tip || null, onclick: () => on(v) }, l)));
  const num = (v, min, max, label, on, off) => h('input', { class: 'tb-num', type: 'number', min, max, step: 1, value: v, disabled: off || null, 'aria-label': label, onkeydown: (e) => { e.stopPropagation(); if (e.key === 'Enter') e.target.blur(); }, onchange: (e) => on(Math.max(min, Math.min(max, Math.round(+e.target.value) || min))) });
  // one row; keys: what it sets. Rows that do nothing at the moment stay where they are, greyed out
  const row = (id, title, keys, off, ...ctl) => h('div', { class: 'tb-row dy-row' + (off ? ' dy-off' : '') + (wide || id === 'overCoins' ? '' : ' dy-col'), 'data-dying': id }, h('label', {}, title), h('div', { class: 'tb-ctl' }, ctl,
    base && keys.some((k) => own[k] !== undefined) ? h('button', { class: 'dy-back', 'aria-label': `Back to the ${base}\u2019s setting`, 'data-tip': `Back to the ${base}\u2019s setting`, onclick: () => set(Object.fromEntries(keys.map((k) => [k, undefined])), LABEL[id] + ': same as ' + base), html: icon('undo', 13) }) : null));
  const out = [], same = !Object.keys(own).length, free = own.life === false && own.coins === 0 && (own.gear || 'rest') === 'rest' && !Object.keys(own).some((k) => !['life', 'coins', 'gear'].includes(k));
  if (base) out.push(h('div', { class: 'dy-which' }, seg([['same', 'Same as ' + base], ['free', 'Free', `Nothing is lost: dying only puts ${who} back at the checkpoint: no life and no coins`], ['own', 'Own rule', 'Choose below what a death costs here']], same ? 'same' : free ? 'free' : 'own',
    (v) => put(v === 'same' ? undefined : v === 'free' ? { ...FREE, ...(below.gear === 'lose' && { gear: 'rest' }) } : free ? { life: true, coins: below.coins || 0 } : same ? { life: r.life, coins: r.coins } : own, v === 'same' ? 'Dying: same as ' + base : v === 'free' ? 'Dying costs nothing' : 'What dying costs'))));
  const limited = r.lives > 0;
  if (!zone) {
    out.push(row('lives', 'Lives', ['lives'], false, seg([[false, 'Unlimited'], [true, 'Limited']], limited, (v) => { if (v !== limited) set({ lives: v ? 3 : 0 }, v ? '3 lives' : 'Unlimited lives'); }), num(limited ? r.lives : 3, 1, MAX_LIVES, 'How many lives', (v) => set({ lives: v }, `${v} lives`), !limited)));
    if (scope === 'game') out.push(row('per', 'For', ['per'], !limited, seg([['level', 'Each level', 'Every level hands them out again'], ['game', 'The whole game', 'One stock, kept in the save file']], r.per, (v) => set({ per: v }, LABEL.per), !limited)));
  }
  out.push(row('cost', 'Each death costs', ['life', 'coins'], false,
    h('button', { class: 'dy-chip' + (r.life && limited ? ' on' : ''), disabled: limited ? null : true, 'aria-pressed': String(r.life), 'data-tip': 'A life', 'data-sub': limited ? 'Off: dying here costs no life' : 'Lives are unlimited', onclick: () => set({ life: !r.life }, r.life ? 'Dying costs no life' : 'Dying costs a life') }, h('i', { html: icon(r.life && limited ? 'check' : 'close', 12) }), 'A life'),
    num(r.coins, 0, MAX_COINS, 'Coins for each death', (v) => set({ coins: v }, `${v} coins for each death`)), h('small', {}, 'coins')));
  out.push(row('gear', 'Weapons', ['gear'], false, seg([['rest', 'Like the rest', 'They go by \u201cWhen the hero dies\u201d. If the level goes back to the checkpoint, so do they'], ['keep', 'Kept', `${who} still has them, also the ones found since the checkpoint`], ['lose', 'Lost', `What ${who} carried is gone, and lies again where ${who} found it. Starting gear stays`]], r.gear, (v) => set({ gear: v }, 'Weapons when ' + who + ' dies'))));
  out.push(row('short', 'With too few coins', ['short'], !r.coins, seg([['take', 'Take the rest', `${who} loses what is left and goes on`], ['over', 'Game over', `Dying with fewer coins than the price is game over`]], r.short, (v) => set({ short: v }, LABEL.short), !r.coins)));
  if (!zone) {
    const end = canEnd(r), to = [['restart', 'Start the level again'], ...(inGame ? [['leave', 'Back to the hub or map']] : []), ['over', 'Game over screen']];
    out.push(row('overCoins', 'Game over costs', ['overCoins'], !end, num(r.overCoins, 0, MAX_COINS, 'Coins for a game over', (v) => set({ overCoins: v }, `${v} coins for a game over`), !end), h('small', {}, 'more coins')));
    out.push(row('overTo', 'And then', ['overTo'], !end, h('select', { class: 'tb-select', disabled: end ? null : true, onchange: (e) => set({ overTo: e.target.value }, LABEL.overTo) }, to.map(([v, l]) => h('option', { value: v, selected: r.overTo === v }, l)))));
  }
  out.push(h('p', { class: 'dy-note' }, describeDying({ ...now, ...(scope === 'area' && own.lives !== undefined ? { per: 'area' } : {}) }, { inGame, who, zone })));
  return out;
}
export const dyingSummary = (own) => { const o = cleanDying(own); return !o ? '' : costsLife(fullDying({ lives: 1, ...o })) || o.coins || o.gear === 'lose' ? 'Its own price' : 'Nothing is lost'; };
