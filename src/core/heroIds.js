// The classic hero is Lad. Until 24 December 2026 his id was `pip`, and levels, games, saves and outfits made before then still say so.
// They are read through here. Pure data: no imports, usable from any chunk.
export const CLASSIC_HERO = 'lad';
const OLD = 'pip';
export const heroIdNow = (id) => (id === OLD ? CLASSIC_HERO : id);
// Opening an old level: its starting hero and its Hero Pedestals. Mutates and returns the level.
export function renameHeroes(level) {
  if (level?.settings?.hero === OLD) level.settings.hero = CLASSIC_HERO;
  for (const p of level?.parts || []) if (p?.type === 'hero_pedestal' && p.props?.hero === OLD) p.props.hero = CLASSIC_HERO;
  return level;
}
// Skills learnt in an RPG save, { hero: ['hero.branch1', ...] }. Mutates and returns them.
export function renameSkills(skills) {
  if (!Array.isArray(skills?.[OLD])) return skills;
  const old = skills[OLD].map((id) => String(id).replace(OLD + '.', CLASSIC_HERO + '.')); delete skills[OLD];
  skills[CLASSIC_HERO] = [...new Set([...(skills[CLASSIC_HERO] || []), ...old])];
  return skills;
}
