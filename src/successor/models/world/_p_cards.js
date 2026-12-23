// Second round, shared by the card table and the binder: one plump toy card.
import { M, extrude, starPts, roundPath } from '../worldkit.js';
export const toy = () => M(0xffffff, { kind: 'gloss', reflect: 0.06 }); // coloured by the vertices, so all cards are one draw
export const CARD = { red: 0xf0464f, blue: 0x3f9bf0, yellow: 0xffd23c, white: 0xffffff };
const rect = (w, h, r, steps) => roundPath([[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]], r, steps);
// A card standing on its middle, face to +Z, t thick. star: a white star on both sides (or one).
export function card(m, tone, w, h, t, o = {}, star = 0, steps = 1) {
  m.add(extrude(rect(w, h, w * 0.18, steps), t, { bevel: 0, round: 0 }), toy(), { ...o, tone });
  if (star) m.add(extrude(starPts(w * 0.34, w * 0.19), t + 0.03, { bevel: 0, round: 0 }), toy(), { ...o, tone: CARD.white });
}
