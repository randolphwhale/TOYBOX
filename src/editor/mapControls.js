// The map's settings (core/map.js), the same for a level or area (LevelSettings.js) and the whole game (game/TitleDesigner.js).
//   -> [nodes], laid out by row(label, control...) and note(text) of whoever shows them. put(map | undefined, label)
import { TRAVEL, cleanMap, mapOf } from '../core/map.js';
import { h } from './dom.js';

export function mapControls(st, why, put, { level = {}, row, note, cls = 'tb-select' }) {
  const M = mapOf(st, level), runs = M.on ?? !!why, set = (patch, label) => put(cleanMap({ ...M, ...patch }) || undefined, label);
  const pick = (opts, v, label, key, on) => h('select', { class: cls, 'aria-label': label, 'data-map': key, onchange: (e) => on(e.target.value) }, opts.map(([k, l]) => h('option', { value: k, selected: k === v }, l)));
  const out = [row('Map', pick([['', 'When needed'], ['on', 'On'], ['off', 'Off']], M.on === undefined ? '' : M.on ? 'on' : 'off', 'Map', 'on', (v) => set({ on: v === '' ? undefined : v === 'on' }, 'Map')))];
  if (!runs) return [...out, note(M.on === false ? 'There is no map here.' : 'A Waypost or a Map Marker brings the map, or turn it on here.')];
  out.push(row('Unseen places', pick([['', 'Hidden until found'], ['no', 'There from the start']], M.fog ? '' : 'no', 'Unseen places', 'fog', (v) => set({ fog: v !== 'no' }, 'Unseen places'))),
    row('Pins', pick([['', 'Shown'], ['no', 'None']], M.marks ? '' : 'no', 'Pins', 'marks', (v) => set({ marks: v !== 'no' }, 'Pins on the map'))),
    row('Fast travel', pick(TRAVEL, M.travel, 'Fast travel', 'travel', (travel) => set({ travel }, 'Fast travel'))));
  return [...out, note(M.on === undefined && why ? `There is a map because ${why}. It is a page of the journal.` : 'The map is a page of the journal. Goals always show on it.')];
}
