// The successor's karts: each is a piece of its own, not a body of the Racing Kart (gfx/kartModels.js has their looks)
// d: the seven stats, as steps from an ordinary kart's 5 (kits/kart/drive/stats.js)
export const OWN_KARTS = {
  ladmobile: { id: 'ladmobile', label: 'Ladmobile', style: 'slide', d: { offroad: 0, arsenal: 0 }, traits: {} },
  // w: "lower top speed but maybe better acceleration or drift or something"
  lassmobile: { id: 'lassmobile', label: 'Lassmobile', style: 'slide', d: { speed: -2, accel: 3, handling: 0, offroad: -1, weight: -2, turbo: 2, arsenal: 0 }, traits: {} },
};
export const isKartPiece = (type) => type === 'kart_racer' || Object.hasOwn(OWN_KARTS, type);
