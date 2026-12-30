// The controls of the coin bonus (core/coinBonus.js), the same for a level or area (LevelSettings.js) and the whole game (game/TitleDesigner.js).
//   b: what is in force   put(bonus | undefined, label): undefined = the usual, a heart every 100   powers: [{ id, label }]
import { CHANNELS } from '../core/constants.js';
import { COIN_BONUS } from '../core/coinBonus.js';
import { h } from './dom.js';

export function coinBonusControls(b, put, powers, cls = { select: 'tb-select', num: 'tb-num wide' }) {
  const id = b.give.startsWith('power:') ? b.give.slice(6) : '';
  const set = (patch) => { const n = { ...b, ...patch }; if (n.give !== 'channel') delete n.channel; put(n.every === COIN_BONUS.every && n.give === COIN_BONUS.give ? undefined : n, 'Coin bonus'); };
  const opt = (v, l) => h('option', { value: v, selected: b.give === v }, l);
  return {
    what: h('select', { class: cls.select, 'data-coin-bonus': '', onchange: (e) => set({ give: e.target.value }) }, opt('heart', 'A heart'), opt('life', 'A life'), opt('key', 'A key'), opt('channel', 'Turn on a channel'), opt('none', 'Nothing'),
      h('optgroup', { label: 'A powerup' }, powers.map((p) => opt('power:' + p.id, p.label)), id && !powers.some((p) => p.id === id) ? opt(b.give, id) : null)),
    every: b.give === 'none' ? null : h('input', { class: cls.num, type: 'number', min: 1, max: 9999, step: 1, value: b.every, 'data-coin-every': '', 'aria-label': 'Coins for each bonus', onkeydown: (e) => { e.stopPropagation(); if (e.key === 'Enter') e.target.blur(); }, onchange: (e) => set({ every: Math.max(1, Math.min(9999, Math.round(+e.target.value) || COIN_BONUS.every)) }) }),
    channel: b.give !== 'channel' ? null : h('select', { class: cls.select, onchange: (e) => set({ channel: e.target.value }) }, CHANNELS.map((c) => h('option', { value: c, selected: b.channel === c }, 'Channel ' + c))),
    note: ({ heart: `Every ${b.every} coins heal one heart, or add one more when all are full (up to three more than Lad starts with).`, life: `Every ${b.every} coins give one more life. Where lives are unlimited, it is a heart instead.`, none: 'Coins are only money here.', channel: `Every ${b.every} coins turn channel ${b.channel} on for a moment. A rule or a piece that listens to it can then do anything.` }[b.give] || `Lad gets this every ${b.every} coins.`)
      + (b.give === 'none' ? '' : ' It goes by coins picked up in the level, so spending them never sets Lad back.'),
  };
}
