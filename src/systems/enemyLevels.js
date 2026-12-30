// How strong an enemy is. Level is the master: it moves Health, Damage and XP together, and each of the three can be adjusted alone, as so many
// times what the level gives, so an adjustment stays when the level moves. It needs no RPG (systems/toughness.js gives it to every enemy).
// No imports: the core game, the RPG kit and the editor all read it.
//   props.$lvl    1 to 50. 0 or absent = Auto: a Level Zone it stands in, else the level set for the place (settings.enemyLevel), else Lad's own
//   props.$hp     times the health its level gives      props.$power  times the damage      props.$xp  times the XP
//   props.$rank   from before Rank went ('elite' | 'boss'): it counts as so many times more health and XP
export const enemyHpMul = (L) => 1 + 0.22 * (Math.max(1, L) - 1);
export const enemyDmgMul = (L) => 1 + 0.15 * (Math.max(1, L) - 1);
export const TOP_LEVEL = 50;
const OLD_RANK = { elite: { $hp: 2.2, $xp: 3 }, boss: { $hp: 1.5, $xp: 10 } };
const own = (p, k) => (Number.isFinite(+p?.[k]) && p[k] !== null && +p[k] >= (k === '$xp' ? 0 : 0.01) ? +p[k] : 1) * (OLD_RANK[p?.$rank]?.[k] || 1);
export const ofLevel = { $hp: enemyHpMul, $power: enemyDmgMul, $xp: (L) => Math.max(1, L) }; // what a level gives, as times "as made"
export const wholeLevel = (v) => { const n = Math.round(+v); return n >= 1 ? Math.min(TOP_LEVEL, n) : 0; }; // 0 = Auto
// the level set for a place: 0 = none, so its enemies follow Lad. settings: what is in force. An older RPG level kept it with its RPG settings
export const placeLevel = (settings, ext) => (settings?.enemyLevel != null && settings.enemyLevel !== '' ? wholeLevel(settings.enemyLevel) : wholeLevel(ext?.rpg?.enemyLevel));
// -> { lvl, health, damage, xp }: times as made
export const strengthOf = (props, lvl) => ({ lvl, health: ofLevel.$hp(lvl) * own(props, '$hp'), damage: ofLevel.$power(lvl) * own(props, '$power'), xp: ofLevel.$xp(lvl) * own(props, '$xp') });
export const adjusted = (props, key) => own(props, key) !== 1;
// what to store so that the total comes out as asked at this level; undefined = as its level gives
export const adjustTo = (props, key, total, lvl) => { const k = +(total / ofLevel[key](lvl) / (OLD_RANK[props?.$rank]?.[key] || 1)).toFixed(3); return k === 1 ? undefined : k; };
