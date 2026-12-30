// Levels made when RPG was one switch: ext.rpg held its settings, or Systems & displays had it on. They open with every part in use (levels, stats,
// skills, the map). It is read, never written, and what a maker sets for a part wins. Quests and loot tables kept in ext.rpg say nothing about the rest.
export const oldRpg = (level) => (Object.keys(level?.ext?.rpg || {}).some((k) => k !== 'quests' && k !== 'loot') || level?.settings?.systems?.rpg?.on === true) && level?.settings?.systems?.rpg?.on !== false && 'this is an older RPG level';
