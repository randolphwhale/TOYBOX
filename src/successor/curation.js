// Successor curation: what the editor offers while the legacy library is hidden (Settings > Show legacy library off).
// Nothing here changes loading or play: an old level keeps every value it has, and a value already set on a piece or in the
// level settings is always shown in its picker, legacy or not. Only the choices offered for new values are trimmed.
// The slice content itself (1-2 pieces per mechanic) is listed in /mnt/project-files/successor/plan/SLICE.md.
import { registry } from '../registry.js';
import { FRANCHISES } from '../core/constants.js';

export const legacyHidden = () => !registry.showLegacy?.();

// system content (not pieces) offered with the legacy library off
const SLICE = {
  weapon: new Set(['base_wooden_sword', 'base_toy_mallet', 'base_slingshot', 'base_bow', 'base_grappling_hook', 'base_toy_blaster', 'gallery_pump']),
  spell: new Set(['fireball', 'shield_bubble']),
  mount: new Set(['travel_bounder', 'travel_zoomstrut']),
  craft: new Set(['travel_paper_glider']),
  costume: new Set(),
  hero: new Set(['lad']),
  powerup: new Set(['boots', 'cape']),
};
// kind: weapon | spell | mount | craft | costume | hero | powerup | projectile
export function inSlice(kind, id) {
  if (!legacyHidden()) return true;
  if (kind === 'projectile') return typeof id === 'string' && id.startsWith('base_');
  return !!SLICE[kind]?.has(id);
}
// filter a list of records ({id}) for a picker, keeping `keep` (the value already set) whatever it is
export function sliceList(kind, list, keep = []) {
  if (!legacyHidden()) return list;
  const k = new Set([].concat(keep).filter(Boolean));
  return list.filter((r) => r && (k.has(r.id) || inSlice(kind, r.id)));
}

const WORLD = new Set(FRANCHISES.map((f) => f.id));
const worldRef = (v) => { if (/^mode:[A-Za-z]+(#\d+)?$/.test(v)) return true; const m = /^([a-z]+)(#\d+)?$/.exec(v); return !!m && WORLD.has(m[1]); }; // 'tide', 'meadow#2', built-in showcase 'mode:raceShowcase'
const recordKind = (v) => (registry.getWeapon?.(v) ? 'weapon' : registry.getSpell?.(v) ? 'spell' : registry.getMount?.(v) ? 'mount'
  : registry.getCraft?.(v) ? 'craft' : registry.getCostume?.(v) ? 'costume' : registry.getProjectile?.(v) ? 'projectile' : null);

// A select's options ([{value,label}]) with legacy content taken out. Decided per list, so a word that merely happens to be a
// legacy id ('heart', 'lava', 'brick') in an ordinary list of settings is left alone:
// - a list of world names or built-in (legacy) showcase levels (three or more of them) loses those entries;
// - a list that is mostly piece ids loses the legacy pieces; mostly weapon, spell, mount, craft, costume or projectile ids
//   keeps only the slice ones.
export function curateOptions(opts) {
  if (!legacyHidden() || !Array.isArray(opts) || opts.length < 3) return opts;
  const vals = opts.map((o) => o?.value).filter((v) => typeof v === 'string' && v);
  if (!vals.length) return opts;
  let drop = null;
  if (vals.filter(worldRef).length >= 3) drop = worldRef;
  else if (vals.filter(recordKind).length * 2 >= vals.length) drop = (v) => { const k = recordKind(v); return !!k && !inSlice(k, v); }; // before pieces: projectiles are hidden pieces too
  else if (vals.filter((v) => registry.getDef(v)).length * 2 >= vals.length) drop = (v) => !!registry.getDef(v) && registry.isLegacy(v);
  if (!drop) return opts;
  const out = opts.filter((o) => !(typeof o?.value === 'string' && o.value && drop(o.value)));
  return out; // may be empty: the picker then shows only the value already set
}
