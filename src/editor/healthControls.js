// The controls of Lad's health (core/health.js), the same for a level or area (LevelSettings.js) and the whole game (game/TitleDesigner.js).
//   h: what is in force   put(health | undefined, label): undefined = the usual three hearts
import { HEALTH, HEALTH_SHOWN, MOST, cleanHealth, inPoints } from '../core/health.js';
import { h } from './dom.js';

export function healthControls(now, put, cls = { select: 'tb-select', num: 'tb-num wide' }) {
  const set = (patch, label) => put(cleanHealth({ show: now.show, max: now.max, hit: now.hit, ...patch }), label);
  const num = (key, label, top) => h('input', { class: cls.num, style: cls.width ? { width: cls.width, flex: 'none' } : {}, type: 'number', min: 1, max: top, step: 1, value: now[key], 'data-health': key, 'aria-label': label,
    onkeydown: (e) => { e.stopPropagation(); if (e.key === 'Enter') e.target.blur(); }, onchange: (e) => set({ [key]: Math.max(1, Math.min(top, Math.round(+e.target.value) || 1)) }, label) });
  const hits = Math.ceil(now.max / now.hit), times = hits === 1 ? 'one hit' : `${hits} hits`;
  return {
    show: h('select', { class: cls.select, 'data-health': 'show', 'aria-label': 'Health shown as', onchange: (e) => { const show = e.target.value; set(inPoints(show) === now.points ? { show } : { show, ...(inPoints(show) ? HEALTH.points : { max: HEALTH.hearts.max, hit: HEALTH.hearts.hit }) }, 'Health'); } }, // hearts and points each start from their usual amounts
      HEALTH_SHOWN.map(([v, l]) => h('option', { value: v, selected: now.show === v }, l))),
    max: num('max', 'Full health', now.points ? MOST.points : MOST.hearts), hit: num('hit', 'An ordinary hit takes', now.max),
    unit: (key) => (now.points ? 'point' : 'heart') + (now[key] === 1 ? '' : 's'),
    note: `Lad is out after ${times} from full. ` + (now.points ? 'An enemy with more or less Power takes more or less than that, to the point. A heart he picks up gives back as much as one hit takes.' : 'Hearts are whole: whatever hits him takes at least one.'),
  };
}
