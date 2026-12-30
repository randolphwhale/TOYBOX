// What dying costs, and what happens when it is game over. One small record, the same shape wherever it is kept:
//
//   { lives, per, life, coins, gear, short, overCoins, overTo }
//
//     lives      how many he has: 1 to 99, 0 = unlimited
//     per        'level' (each level hands them out again) | 'game' (one stock for the whole game). Only a game says this: a level or
//                area that sets its own number of lives counts them by itself
//     life       false: dying here costs no life
//     coins      what each death takes from the coins he has
//     gear       his weapons: 'rest' (they go by "When the hero dies", like all else in the level) | 'keep' (he has them still) | 'lose' (what he
//                carried is gone, and lies again where he found it). A kind of weapon or one placed weapon can say otherwise (weaponsRecord.js)
//     short      when he cannot pay that: 'take' (what he has) | 'over' (it is game over)
//     overCoins  what a game over takes on top
//     overTo     then: 'restart' (the level) | 'leave' (back to the hub or map) | 'over' (the Game over screen)
//
// Every key is optional, and an absent key means "whatever the step below says": game.options.dying, then level.settings.dying, then the
// area's, then a zone's ($dying: life, coins, gear and short only), then a rule while playing. The later one wins, key by key (forPlay.js).
// So "nothing is lost here" is just { life: false, coins: 0 } on a level, an area or a zone. Pure; shared by the game and the editor.
export const FREE = { life: false, coins: 0 };
export const ZONE_KEYS = ['life', 'coins', 'gear', 'short'];
export const MAX_LIVES = 99, MAX_COINS = 999;
export const GEAR = ['rest', 'keep', 'lose'];
export const OVER_TO = ['restart', 'leave', 'over'];
const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const whole = (v, max) => (v === null || v === '' || typeof v === 'boolean' || !Number.isFinite(+v) ? undefined : Math.max(0, Math.min(max, Math.round(+v))));
const oneOf = (v, list) => (list.includes(v) ? v : undefined);

// a tidy copy of anything stored; undefined when it says nothing
export function cleanDying(o) {
  if (!isObj(o)) return undefined;
  const r = { lives: whole(o.lives, MAX_LIVES), per: oneOf(o.per, ['level', 'game', 'area']), life: typeof o.life === 'boolean' ? o.life : undefined, coins: whole(o.coins, MAX_COINS),
    gear: oneOf(o.gear, GEAR), short: oneOf(o.short, ['take', 'over']), overCoins: whole(o.overCoins, MAX_COINS), overTo: oneOf(o.overTo, OVER_TO) };
  for (const k in r) if (r[k] === undefined) delete r[k];
  return Object.keys(r).length ? r : undefined;
}
// later layers win, key by key
export const mergeDying = (...layers) => Object.assign({}, ...layers.map((l) => cleanDying(l)).filter(Boolean));
// What one level or area says itself. A Game mode card with lives (Arena survival, Sneak in) sets them too, until the level sets its own.
export function ownDying(level, per = 'level') {
  const card = whole(level?.ext?.mode?.lives, MAX_LIVES), o = mergeDying(card ? { lives: card, overTo: 'over' } : null, level?.settings?.dying);
  if (o.lives !== undefined) o.per = per; else delete o.per;
  return o;
}
// games made before this record had options.lives: a number of tries for each visit to a level, then back to the hub or map
export const gameDying = (options) => cleanDying(isObj(options?.dying) ? options.dying : whole(options?.lives, MAX_LIVES) ? { lives: options.lives, per: 'level', overTo: 'leave' } : null);

// every key filled in. inGame: a level played on its own has no hub to go back to
export function fullDying(o, inGame = false) {
  const r = { lives: 0, per: 'level', life: true, coins: 0, gear: 'rest', short: 'take', overCoins: 0, overTo: inGame ? 'leave' : 'over', ...cleanDying(o) };
  if (!inGame && r.overTo === 'leave') r.overTo = 'over';
  return r;
}
export const costsLife = (r) => r.lives > 0 && r.life;
export const canEnd = (r) => costsLife(r) || (r.coins > 0 && r.short === 'over');
export const costsAnything = (r) => costsLife(r) || r.coins > 0;

const count = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
// the whole rule in plain words, for the editor. who: 'Lad' | 'Lass'
export function describeDying(o, { inGame = false, who = 'Lad', zone = false } = {}) {
  const r = fullDying(o, inGame), out = [], price = [costsLife(r) ? 'a life' : '', r.coins ? count(r.coins, 'coin') : ''].filter(Boolean).join(' and ');
  out.push(price ? `Each death costs ${price}${r.coins && r.short === 'take' ? ', or what is left' : ''}.` : r.gear === 'lose' ? 'Dying costs no life and no coins.' : 'Dying costs nothing.');
  if (r.gear !== 'rest') out.push(r.gear === 'keep' ? `${who} keeps the weapons.` : `${who} loses the weapons in hand and on the back. They lie again where ${who} found them.`);
  if (zone) { if (r.coins && r.short === 'over') out.push(`With fewer than ${count(r.coins, 'coin')} it is game over.`); return out.join(' '); }
  if (costsLife(r)) out.unshift(`${who} has ${count(r.lives, 'life', 'lives')} ${r.per === 'game' ? 'for the whole game' : r.per === 'area' ? 'in this area' : inGame ? 'in each level' : 'in this level'}.`);
  if (canEnd(r)) {
    const when = [costsLife(r) ? 'the last life is gone' : '', r.coins && r.short === 'over' ? `${who} cannot pay` : ''].filter(Boolean).join(' or ');
    const then = { restart: 'the level starts again', leave: 'it is back to the hub or map', over: inGame ? 'the Game over screen leads to the title' : 'the Game over screen comes up' }[r.overTo];
    out.push(`When ${when}, it is game over: ${r.overCoins ? `${count(r.overCoins, r.coins ? 'more coin' : 'coin')} ${r.overCoins === 1 ? 'goes' : 'go'}, and ` : ''}${then}.`);
  }
  return out.join(' ');
}
