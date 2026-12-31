// Party members: playable characters the hero meets (piece party_member) and the player can switch between. Pure data, shared by the piece, the
// maker's panel, the save and the party page.
//   a member: { id, name, who: 'lad' | 'lass', wear, outfit, level, buffs: [{ id, value }], says: [{ when, name?, text }] }
//     id      from the name: the same name in another level of the game is the same person
//     level   the level they join at. buffs: effects (play/effects.js) they have for as long as they are the one played
//     says    what they say in the party page. The first line whose moment is now wins over the lines for any time
import { featuresOf } from './features.js';
import { cleanWear } from '../play/player/ladwear.js';

export const MOST_MEMBERS = 7; // beside the hero
export const JOINS = [{ value: 'asked', label: 'When talked to' }, { value: 'start', label: 'Is there from the start' }, { value: 'rule', label: 'Only when a rule says so' }];
// moments a line can be for. `named`: which quest or flag
export const MOMENTS = [
  ['', 'Any time'], ['hurt', 'Player badly hurt'], ['tired', 'They are badly hurt'], ['foes', 'Enemies are near'], ['played', 'They are played'], ['points', 'Points to spend'],
  ['water', 'In the water'], ['night', 'At night'], ['quest', 'During a quest'], ['done', 'After a quest'], ['flag', 'A flag is on'],
];
export const NAMED = new Set(['quest', 'done', 'flag']);
const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v), text = (v, n) => String(v ?? '').trim().slice(0, n);
export const memberId = (name) => text(name, 40).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '_').replace(/^_+|_+$/g, '') || 'friend';
export const cleanBuffs = (list) => (Array.isArray(list) ? list : []).filter((e) => isObj(e) && /^[\w:-]{1,60}$/.test(e.id || '') && (e.value === true || Number.isFinite(+e.value))).slice(0, 12).map((e) => ({ id: e.id, value: e.value === true ? true : +e.value }));
export const cleanSays = (list) => (Array.isArray(list) ? list : []).filter((s) => isObj(s) && text(s.text, 200)).slice(0, 30).map((s) => { const when = MOMENTS.some(([k]) => k === s.when) ? s.when : '', name = NAMED.has(when) ? text(s.name, 60) : ''; return { when, ...(name ? { name } : {}), text: text(s.text, 200) }; });
// a member as the piece describes them. outfits: settings.wardrobe.outfits
export function memberOf(part, outfits = null) {
  const p = part?.props || {}, name = text(p.name, 40) || 'Robin', outfit = outfits?.[p.outfit] ? p.outfit : null;
  const features = featuresOf(p);
  if (part?.type === 'townsperson' && !p.faceStyle) features.faceStyle = 'button';
  return { ...features, id: memberId(name), name, who: p.who === 'lad' ? 'lad' : 'lass', wear: cleanWear(outfit ? outfits[outfit].wear : p.wear) || {}, outfit, level: Math.min(99, Math.max(1, Math.round(+p.level) || 1)), buffs: cleanBuffs(p.buffs), says: cleanSays(p.says) };
}
// one read back from a save
export function cleanMember(m) {
  if (!isObj(m) || !text(m.name, 40)) return null;
  return { ...m, id: text(m.id, 60) || memberId(m.name), name: text(m.name, 40), who: m.who === 'lad' ? 'lad' : 'lass', wear: cleanWear(m.wear) || {}, level: Math.max(1, m.level | 0), buffs: cleanBuffs(m.buffs), says: cleanSays(m.says) };
}
// everyone a level has, by name, for menus: [id, name]
export const membersIn = (level) => [...new Map((level?.parts || []).filter((p) => p?.type === 'party_member').map((p) => { const m = memberOf(p); return [m.id, m.name]; }))];
