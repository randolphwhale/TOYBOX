// The coin bonus: what Lad gets each time he has picked up another so many coins. The maker sets both in Level Settings (Coins), for
// the whole game in the Title Designer (game.options.coinBonus), and as an exception in a level or area (game/forPlay.js).
//   settings.coinBonus = { every: 1..9999, give: 'heart' | 'life' | 'none' | 'key' | 'power:<id>' | 'channel', channel?: 'A' }
// Absent = a heart every 100, as it always was. 'heart' heals one heart, or adds one more when all are full (up to three more than he starts with).
// 'life' is one more life (play/lives.js); where lives are unlimited it is a heart.
export const COIN_BONUS = { every: 100, give: 'heart' };
export function coinBonus(settings) {
  const b = settings?.coinBonus, every = Math.round(+b?.every), give = typeof b?.give === 'string' && b.give ? b.give : COIN_BONUS.give;
  return { every: every >= 1 ? Math.min(9999, every) : COIN_BONUS.every, give, channel: b?.channel || 'A' };
}
