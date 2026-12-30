// The successor's karts: each is a piece of its own, not a body of the Racing Kart (gfx/kartModels.js has their looks)
// traits.push: how much harder it pulls away · traits.charge: how much faster drift sparks build
export const OWN_KARTS = {
  ladmobile: { id: 'ladmobile', label: 'Ladmobile', style: 'slide', d: {}, traits: {} },
  // w: "lower top speed but maybe better acceleration or drift or something"
  lassmobile: { id: 'lassmobile', label: 'Lassmobile', style: 'slide', d: { speed: -3, accel: 3, handling: 1, turbo: 2, weight: -1 }, traits: { push: 1.35, charge: 1.2 } },
};
export const isKartPiece = (type) => type === 'kart_racer' || Object.hasOwn(OWN_KARTS, type);
