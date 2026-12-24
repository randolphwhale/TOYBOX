// The fire styles w can choose between. Each is only flame: nothing is burning, nothing is attached.
// up: standing on the ground. ball: the same style thrown, its head at the origin and its tail along +y.
const POOL = { kind: 'pool', s0: 1.6, s1: 1.6, vary: 0, alpha: 0.6, add: 0.1, colours: ['#ffc860', '#ff7a20'] }, lamp = (colour) => ({ colour, power: 4.5, reach: 7, y: 0.7 });
export const FIRES = {
  brush: { name: 'Brush fire', fps: 12, reach: 2.2, light: lamp(0xffb040), bits: [POOL],
    folds: [ // each: how many tongues, radius, height, how high the dips between them are; colours: lit side, far side, foot
      { n: 5, r: 0.28, h: 1.95, valley: 0.95, beat: 1.3, close: 0.7, colours: ['#d63a55', '#a81f42', '#d63a55'] },
      { n: 6, r: 0.38, h: 1.55, valley: 0.55, beat: 1.5, close: 0.8, colours: ['#f7a51a', '#dd7a12', '#f7a51a'] },
      { n: 7, r: 0.48, h: 1.12, valley: 0.28, beat: 1.7, close: 0.86, colours: ['#ffe32a', '#f5bd16', '#ffee70'] },
      { n: 8, r: 0.56, h: 0.52, valley: 0.05, beat: 1.9, close: 0.92, colours: ['#fff9c4', '#ffee8a', '#fffbe0'] }] },
  tongues: { name: 'Tongue fire', reach: 2, light: lamp(0xffa040), bits: [POOL], tongues: { n: 5, r: 0.27, h: 1.95, s: 0.33, colours: ['#f4430f', '#ff9a18', '#ffe04a'] } },
  flakes: { name: 'Flake fire', reach: 2, light: lamp(0xffa840), bits: [POOL], flakes: { n: 170, r: 0.5, h: 2.1, s: 0.105, colours: ['#e2320f', '#ff8214', '#ffcb26', '#fff6bc'] } },
  boil: { name: 'Boiling fire', reach: 2, light: lamp(0xffa83a), bits: [POOL], boil: { r: 0.5, h: 2.25, foot: 0.17, colours: ['#dd3a0c', '#ff8a14', '#ffd21e', '#fff6a8'] } },
  lantern: { name: 'Lantern flame', reach: 2, light: lamp(0xffb050),
    cards: [{ w: 0.66, h: 1.8, fx: 0.32, fy: 0.34, rise: 0.58, amp: 0.55, taper: 0.8, foot: 0.24, soft: 0.3, blur: 0.2, sway: 0.75, erode: 0.35, add: 0.1, alpha: 0.95, colours: ['#ee3a10', '#ff6a12', '#ff9a1c', '#ffbe34'] },
      { w: 0.4, h: 1.05, y: 0.04, push: 0.06, fx: 0.32, fy: 0.34, rise: 0.62, amp: 0.4, taper: 0.8, foot: 0.26, soft: 0.3, blur: 0.22, sway: 0.75, erode: 0.25, add: 0.1, seed: 0, colours: ['#ffa820', '#ffc832', '#ffe678', '#fff8d2'] }],
    bits: [{ kind: 'pool', s0: 2, s1: 2, vary: 0, alpha: 0.75, add: 0.15, colours: ['#ffc860', '#ff7a20'] }, { kind: 'glow', y0: 0.7, y1: 0.7, s0: 1.8, s1: 1.8, vary: 0, alpha: 0.5, add: 0.45, colours: ['#ff9a30'] },
      { kind: 'spark', n: 12, life: 1.8, in: 0.3, out: 0.35, y0: 0.6, y1: 2.4, s0: 0.03, s1: 0.012, spin: 2.5, add: 0.4, colours: ['#fff2b0', '#ffb43a', '#ff5a1a'] }] },
};
// thrown
const F = FIRES, BALL = ({ light }, more) => ({ light: { ...light, y: 0, power: 3 }, bits: [], ...more });
F.brush.ball = BALL(F.brush, { tail: 0.3, folds: F.brush.folds.map((c, i) => ({ ...c, r: [0.2, 0.27, 0.33, 0.34][i], ...(i === 3 ? { colours: ['#fff3a0', '#ffcf40', '#ffee90'] } : {}), valley: c.valley * 0.7, h: c.h * 0.9 })) });
F.tongues.ball = BALL(F.tongues, { tongues: { ...F.tongues.tongues, r: 0.12, s: 0.31, h: 1.8, y: -0.34, foot: 0.27 } });
F.boil.ball = BALL(F.boil, { boil: { ...F.boil.boil, r: 0.4, h: 1.95, y: -0.4, foot: 0.27 } });
F.flakes.ball = BALL(F.flakes, { flakes: { ...F.flakes.flakes, r: 0.36, h: 1.8, y: -0.34, foot: 0.26, s: 0.09 } });
F.lantern.ball = BALL(F.lantern, { bits: F.lantern.bits.filter((b) => b.kind !== 'pool').map((b) => (b.kind === 'glow' ? { ...b, y0: 0.1, y1: 0.1 } : { ...b, in: 0.3, out: 0.36, y0: 0, y1: 1.8 })), cards: F.lantern.cards.map((c, i) => ({ ...c, near: 0.3, y: [-0.42, -0.32][i], foot: [0.3, 0.36][i], w: [0.6, 0.42][i] })) });
