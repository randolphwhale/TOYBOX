// Lad's health: how it is shown, how much he starts with, and what an ordinary hit takes. The maker sets it in Level Settings (Hero), for the
// whole game in the Title Designer (game.options.health), and as an exception in a level or area (game/forPlay.js). It needs no RPG.
//   settings.health = { show: 'hearts' | 'number' | 'bar', max, hit }      absent = 3 hearts, and a hit takes one
// Hearts are whole. A number and a bar count in points (100, and 10 a hit), so a hit can also take 12.
//
// ctx.game.hearts counts ORDINARY HITS while points are used, not points: 100 points at 10 a hit are 10. So everything that says "one heart"
// (a pickup, a potion, a garment, a spike) is worth one ordinary hit in either way of counting, and nothing else had to learn about points.
// game.health and game.maxHealth are what the player reads: hearts, or points.
export const HEALTH = { hearts: { show: 'hearts', max: 3, hit: 1 }, points: { max: 100, hit: 10 } };
export const HEALTH_SHOWN = [['hearts', 'Hearts'], ['number', 'A number'], ['bar', 'A bar']];
export const MOST = { hearts: 10, points: 9999 };
export const inPoints = (show) => show === 'number' || show === 'bar';
const whole = (v, d, top) => { const n = Math.round(+v); return v != null && n >= 1 ? Math.min(top, n) : d; };
// -> { show, points, max, hit }: max and hit in what is shown (hearts or points)
export function healthOf(settings) {
  const h = settings?.health, show = inPoints(h?.show) ? h.show : 'hearts', points = show !== 'hearts', usual = points ? HEALTH.points : HEALTH.hearts, max = whole(h?.max, usual.max, points ? MOST.points : MOST.hearts);
  return { show, points, max, hit: Math.min(max, whole(h?.hit, usual.hit, max)) };
}
// only what differs from the usual three hearts is worth storing
export const cleanHealth = (h) => { const { show, max, hit } = healthOf({ health: h }); return show === 'hearts' && max === HEALTH.hearts.max && hit === HEALTH.hearts.hit ? undefined : { show, max, hit }; };
// "2 hearts", "20 health": n is a number of ordinary hits
export const healthWords = (h, n) => (h?.points ? `${Math.max(1, Math.round(n * h.hit))} health` : `${n} heart${n === 1 ? '' : 's'}`);
