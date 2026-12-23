// What a death undoes: level.settings.onDeath (see rewind.js). Pure, shared by the game and the editor.
export const DEATH_RULES = ['checkpoint', 'keep'];
const MATCH_WINS = new Set(['survive', 'score', 'versus', 'last', 'best', 'collect']);
// one running match: the clock, score and waves carry on over a death (a mode's own lives / rounds decide when it is over)
export function matchLike(level) {
  const m = level?.ext?.mode, s = level?.settings || {};
  if (m && typeof m === 'object' && MATCH_WINS.has(m.win)) return true;
  return !!(s.match?.sport || s.party || s.hostility === 'ffa');
}
export function deathRule(level) {
  const v = level?.settings?.onDeath;
  return DEATH_RULES.includes(v) ? v : matchLike(level) ? 'keep' : 'checkpoint';
}
