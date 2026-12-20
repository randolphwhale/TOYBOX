// A playing copy gets the same project settings in the editor and in a campaign.
// Resolve them before registry.ensureFor so a kit can work in an otherwise empty room.
import { inheritMagic } from './Magic.js';
import { balance } from './Balance.js';

// The game switch controls installation in otherwise empty rooms. Defaults
// still belong to a level where a placed part or local settings request RPG.
export function rpgDefaults(game) {
  const active = game?.systems?.rpg || game?.options?.kitDefaults?.rpg;
  return active && typeof active === 'object' ? active : {};
}
export function playBalance(levelBalance, game) {
  const settings = game?.options?.balance;
  return settings ? balance({ ...settings, ...levelBalance }) : levelBalance || {};
}

// Arcade, no-save games and editor previews each own a temporary file.
// Never route their cards, party or furnishings to the standalone collection
// merely because saving to disk is disabled.
export function projectProgress(ctx) {
  return ctx?.save?.data && (ctx.save.active || ctx.gameInfo?.game || ctx.level?.ext?.gamePreview) ? ctx.save : null;
}

export function playSettings(level, game, levelId, preview = false) {
  if (!game) return level;
  const { options = {}, story = {}, systems = {} } = game;
  // A standalone level's kit shelf travels with its file. Inside a project the
  // game switches replace it. Placed parts, local extensions and rules always count.
  level.settings = { ...level.settings, kits: Object.keys(systems).filter(k => systems[k]) };
  const ext = level.ext = { ...level.ext };
  for (const key of ['dialogues', 'cutscenes']) {
    if (Object.keys(story[key] || {}).length) ext[key] = { ...structuredClone(story[key]), ...ext[key] };
  }
  if (options.magic) Object.assign(level.settings, inheritMagic(options.magic, level.settings));
  if (options.obstruction) ext.gameObstruction = options.obstruction;
  if (options.balance) {
    // Preserve the legacy per-level school window, including explicit zero
    // or the default. A local rule outranks a game-wide balance change.
    const local = ext.balance?.window ?? level.settings.pairWindow;
    ext.balance = playBalance(ext.balance,game);
    if (Number.isFinite(local)) ext.balance.window = Math.max(0, Math.min(15, local));
  }
  if (options.learnsets || options.evolutions) {
    const battle = ext.battle = { ...ext.battle };
    if (options.learnsets) battle.learnsets = { ...structuredClone(options.learnsets), ...battle.learnsets };
    if (options.evolutions) {
      const paths = structuredClone(options.evolutions);
      for (const [from, row] of Object.entries(battle.evolutions || {})) paths[from] = { ...paths[from], ...row };
      battle.evolutions = paths;
    }
  }
  if (preview) {
    // A preview has no runner or durable file. Do not give it campaign UI or let
    // its Story page create new saves. Only expose data needed by those two tools.
    if (options.threads) ext.threadPreview = { ...structuredClone(options.threads), testLevel: levelId };
    ext.gamePreview = structuredClone({ id: levelId, memory: options.memory,
      systems: { rpg: rpgDefaults(game) }, story: { quests: story.quests } });
  }
  return level;
}

// Build 39 used a display name before the first attachWorld, then a stable
// project ID on restart. Seed missing ID entries from those early saves once.
// Never replace newer progress or discard name-keyed data used by older builds.
export function restoreLevelKeys(data, name, id, levels) {
  if (!name || name === id || !data || Object.hasOwn(levels, name)) return;
  function seed(dict, old, key) {
    if (dict && Object.hasOwn(dict, old) && !Object.hasOwn(dict, key)) dict[key] = structuredClone(dict[old]);
  }
  function prefix(dict, old, key) {
    for (const k of Object.keys(dict || {})) if (k.startsWith(old)) seed(dict, k, key + k.slice(old.length));
  }
  const q = data.quest;
  if (q) {
    for (const key of ['rooms', 'mapped', 'opened', 'warps']) seed(q[key], name, id);
    if (Array.isArray(q.got)) {
      const got = new Set(q.got);
      for (const k of [...got]) if (typeof k === 'string' && k.startsWith(name + ':')) got.add(id + k.slice(name.length));
      if (got.size > q.got.length) q.got = [...got];
    }
    if (q.lastSave?.level === name) q.lastSave.level = id;
  }
  seed(data.rpg?.map, name, id);
  for (const dict of [data.puzzle?.best, data.rpg?.shrines, data.rpg?.signposts]) prefix(dict, name + ':', id + ':');
  prefix(data.home?.plots, '@house/' + name + '/', '@house/' + id + '/');
  prefix(data.cards?.found, name + '@', id + '@');
}
