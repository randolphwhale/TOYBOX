// The hero's name and "he" in the editor's own words follow the Hero chosen on the start piece.
//   const W = heroWords(level); W('He keeps on what he wore.')  ->  'She keeps on what she wore.' when the level's hero is Lass
// Only wrap words written in the code, never a name the maker typed.
import { whoPlays } from '../game/Areas.js';
const HERS = { Lad: 'Lass', He: 'She', he: 'she', His: 'Her', his: 'her', Him: 'Her', him: 'her' };
export const heroOf = (level) => (whoPlays(level) === 'lass' ? 'lass' : 'lad');
export function heroWords(level) {
  if (heroOf(level) !== 'lass') return (text) => text;
  return (text) => String(text).replace(/\b(always )his\b/g, '$1hers').replace(/\b(Lad|He|he|His|his|Him|him)\b/g, (w) => HERS[w]);
}
