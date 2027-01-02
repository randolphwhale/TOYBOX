// What kind of hit it is, and whether it is Lad's. No imports: the hero's own strength (play/heroHits.js) and the RPG kit both ask.
// hit kind -> damage family
const MELEE = new Set(['slash', 'blunt', 'pierce', 'bash', 'spin', 'thrown', 'ball']);
const MOVE = new Set(['stomp', 'pound', 'dive', 'roll', 'dash', 'head', 'shell', 'kick']);
const SPELL = new Set(['magic', 'fire', 'ice', 'shock', 'water', 'storm', 'bloom', 'frost', 'wind', 'light', 'dark', 'spell']);
export function hitFamily(hit) {
  const k = String(hit?.kind || '');
  if (hit?.spell || SPELL.has(k)) return 'spell';
  if (MOVE.has(k)) return 'move';
  if (k === 'shot' || k === 'arrow' || hit?.projectile) return 'ranged';
  if (MELEE.has(k)) return 'melee';
  return 'melee';
}
export const FAMILIES = [['melee', 'Punches and hand weapons'], ['ranged', 'Shots'], ['spell', 'Spells'], ['move', 'Jumps on foes and other moves']];
export function isHeroHit(ctx, hit) { const f = hit?.from, o = hit?.owner, P = ctx.player; return !!P && (f === P || o === P || f === 'player' || o === 'player' || !!f?.isPlayer || !!f?.fromPlayer || !!hit?.fromPlayer); }
