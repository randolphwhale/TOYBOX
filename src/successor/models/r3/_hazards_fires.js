// The fire styles w can choose between: brush, embers, comet, molten, lantern. Each is only flame: nothing is burning, nothing is attached.
// embers, comet and molten carry the look of the first versions (dev/models/firstfires) in the flame itself. tongues, flakes and boil are spare ideas.
// up: standing on the ground. ball: the same style thrown, its head at the origin and its tail along +y.
const POOL = { kind: 'pool', s0: 1.6, s1: 1.6, vary: 0, alpha: 0.6, add: 0.1, colours: ['#ffc860', '#ff7a20'] }, lamp = (colour) => ({ colour, power: 4.5, reach: 7, y: 0.7 });
export const FIRES = {
  brush: { name: 'Brush fire', fps: 12, reach: 2.2, light: lamp(0xffb040), bits: [POOL],
    folds: [ // each: how many tongues, radius, height, how high the dips between them are; colours: lit side, far side, foot
      { n: 5, r: 0.28, h: 1.95, valley: 0.95, beat: 1.3, close: 0.7, colours: ['#d63a55', '#a81f42', '#d63a55'] },
      { n: 6, r: 0.38, h: 1.55, valley: 0.55, beat: 1.5, close: 0.8, colours: ['#f7a51a', '#dd7a12', '#f7a51a'] },
      { n: 7, r: 0.48, h: 1.12, valley: 0.28, beat: 1.7, close: 0.86, colours: ['#ffe32a', '#f5bd16', '#ffee70'] },
      { n: 8, r: 0.56, h: 0.52, valley: 0.05, beat: 1.9, close: 0.92, colours: ['#fff9c4', '#ffee8a', '#fffbe0'] }] },
  embers: { name: 'Ember bed', reach: 2, light: lamp(0xff8a38), bits: [POOL],
    plates: { n: 74, r: 0.52, h: 1.7, s: 0.47, foot: 0.24, blunt: 0.9, colours: ['#47141f', '#7c1c1e', '#cc2e1a', '#ff6a18'], edge: '#a02a18', heat: ['#e0301a', '#ff7a1a', '#ffbe30', '#ffee9c'] },
    folds: [{ n: 4, r: 0.2, h: 1.95, valley: 0.7, beat: 1.4, close: 0.6, colours: ['#e8321a', '#b81c22', '#e8321a'] }, { n: 5, r: 0.24, h: 1.45, valley: 0.6, beat: 1.7, close: 0.65, colours: ['#ff961e', '#f26a14', '#ff961e'] }, { n: 5, r: 0.27, h: 1.05, valley: 0.4, beat: 1.9, close: 0.7, colours: ['#ffe98c', '#ffc93a', '#ffe98c'] }] },
  comet: { name: 'Comet', reach: 2.2, light: lamp(0xffb840), bits: [POOL, { kind: 'glow', y0: 0.6, y1: 0.6, s0: 1.5, s1: 1.5, vary: 0, alpha: 0.45, add: 0.45, colours: ['#ffd22a'] }], tongues: { n: 2, r: 0.08, around: 8, up: 8, h: 1.7, s: 0.4, foot: 0.28, colours: ['#ffa21c', '#ffdc30', '#fffac0'] }, puffs: { n: 20, r: 0.38, h: 1.85, s: 0.33, colours: ['#ee5a1a', '#ff9418', '#ffbe1e', '#ffe23a'] } },
  molten: { name: 'Molten burst', reach: 2.2, light: lamp(0xff8a30), bits: [POOL], sheets: { n: 3, r: 0.6, h: 1.3, colours: ['#ec2c0e', '#ff7a12', '#ffc21c', '#fff08a'] }, tongues: { n: 5, around: 6, up: 9, r: 0.15, h: 1.65, s: 0.28, y: 0.4, pull: 0.12, colours: ['#ec2c0e', '#ff8414'] } },
  tongues: { name: 'Tongue fire', reach: 2, light: lamp(0xffa040), bits: [POOL], tongues: { n: 5, r: 0.27, h: 1.95, s: 0.33, colours: ['#f4430f', '#ff9a18', '#ffe04a'] } },
  flakes: { name: 'Flake fire', reach: 2, light: lamp(0xffa840), bits: [POOL], flakes: { n: 170, r: 0.5, h: 2.1, s: 0.105, colours: ['#e2320f', '#ff8214', '#ffcb26', '#fff6bc'] } },
  boil: { name: 'Boiling fire', reach: 2, light: lamp(0xffa83a), bits: [POOL], boil: { r: 0.5, h: 2.25, foot: 0.17, colours: ['#dd3a0c', '#ff8a14', '#ffd21e', '#fff6a8'] } },
  lantern: { name: 'Lantern flame', reach: 2, light: lamp(0xffb050),
    cards: [{ w: 0.66, h: 1.8, fx: 0.32, fy: 0.34, rise: 0.58, amp: 0.55, taper: 0.8, foot: 0.24, soft: 0.3, blur: 0.2, sway: 0.75, erode: 0.35, add: 0.1, alpha: 0.95, colours: ['#ee3a10', '#ff6a12', '#ff9a1c', '#ffbe34'] },
      { w: 0.4, h: 1.05, y: 0.04, push: 0.06, fx: 0.32, fy: 0.34, rise: 0.62, amp: 0.4, taper: 0.8, foot: 0.26, soft: 0.3, blur: 0.22, sway: 0.75, erode: 0.25, add: 0.1, seed: 0, colours: ['#ffa820', '#ffc832', '#ffe678', '#fff8d2'] }],
    bits: [{ kind: 'pool', s0: 2, s1: 2, vary: 0, alpha: 0.75, add: 0.15, colours: ['#ffc860', '#ff7a20'] }, { kind: 'glow', y0: 0.7, y1: 0.7, s0: 1.8, s1: 1.8, vary: 0, alpha: 0.5, add: 0.45, colours: ['#ff9a30'] },
      { kind: 'spark', n: 12, life: 1.8, in: 0.3, out: 0.35, y0: 0.6, y1: 2.4, s0: 0.03, s1: 0.012, spin: 2.5, add: 0.4, colours: ['#fff2b0', '#ffb43a', '#ff5a1a'] }] },
};
// the merger of molten and lantern: the lantern's soft body and white-hot heart, with the molten sheets surging up through it
FIRES.hearth = { name: 'Molten lantern', reach: 2.2, light: lamp(0xffa040),
  cards: [{ w: 0.84, h: 2.05, fx: 0.34, fy: 0.3, rise: 0.62, amp: 0.52, taper: 0.72, foot: 0.22, soft: 0.12, blur: 0.09, sway: 0.7, erode: 0.42, add: 0.05, colours: ['#e8300e', '#f8540f', '#ff8a18', '#ffb02a'] }],
  veils: { n: 4, r: 0.46, h: 1.8, foot: 0.24, colours: ['#ee3a10', '#ff7d14', '#ffc428', '#fff6c8'] },
  bits: [{ kind: 'pool', s0: 1.9, s1: 1.9, vary: 0, alpha: 0.75, add: 0.15, colours: ['#ffc860', '#ff7a20'] }, { kind: 'glow', y0: 0.7, y1: 0.7, s0: 1.7, s1: 1.7, vary: 0, alpha: 0.45, add: 0.45, colours: ['#ff9a30'] }] };
// the same on a handheld budget: three coarser sheets, one picture lookup a layer, no big haze
FIRES.lean = { ...FIRES.hearth, name: 'Molten lantern, light', cards: [{ ...FIRES.hearth.cards[0], lean: true, w: 0.9, fx: 0.55, fy: 0.42, rise: 0.8, amp: 0.42, taper: 1.0, erode: 0.1 }], veils: { ...FIRES.hearth.veils, lean: true, n: 3, around: 24, up: 6 }, bits: [{ ...FIRES.hearth.bits[0], s0: 1.6, s1: 1.6 }] };
// thrown
const F = FIRES, BALL = ({ light }, more) => ({ thrown: true, light: { ...light, y: 0, power: 3 }, bits: [], ...more });
F.brush.ball = BALL(F.brush, { tail: 0.3, folds: F.brush.folds.map((c, i) => ({ ...c, r: [0.2, 0.27, 0.33, 0.34][i], ...(i === 3 ? { colours: ['#fff3a0', '#ffcf40', '#ffee90'] } : {}), valley: c.valley * 0.7, h: c.h * 0.9 })) });
F.embers.ball = BALL(F.embers, { plates: { ...F.embers.plates, n: 56, r: 0.44, h: 1.6, y: -0.36, foot: 0.3, blunt: 1 }, tail: 0.1, folds: F.embers.folds.map((c) => ({ ...c, y: -0.2 })) });
F.comet.ball = BALL(F.comet, { bits: [{ ...F.comet.bits[1], y0: 0.1, y1: 0.1, s0: 1.2, s1: 1.2 }], tongues: { ...F.comet.tongues, r: 0.05, s: 0.36, h: 1.7, y: -0.38, foot: 0.24 }, puffs: { ...F.comet.puffs, y: -0.36, r: 0.3, s: 0.24 } });
F.molten.ball = BALL(F.molten, { sheets: { ...F.molten.sheets, thrown: true, n: 2, r: 0.34, h: 0.9 }, tongues: { ...F.molten.tongues, y: -0.1, r: 0.14, s: 0.26, h: 1.5 } });
F.tongues.ball = BALL(F.tongues, { tongues: { ...F.tongues.tongues, r: 0.12, s: 0.31, h: 1.8, y: -0.34, foot: 0.27 } });
F.boil.ball = BALL(F.boil, { boil: { ...F.boil.boil, r: 0.4, h: 1.95, y: -0.4, foot: 0.27 } });
F.flakes.ball = BALL(F.flakes, { flakes: { ...F.flakes.flakes, r: 0.36, h: 1.8, y: -0.34, foot: 0.26, s: 0.09 } });
F.lantern.ball = BALL(F.lantern, { bits: F.lantern.bits.filter((b) => b.kind !== 'pool').map((b) => (b.kind === 'glow' ? { ...b, y0: 0.1, y1: 0.1 } : { ...b, in: 0.3, out: 0.36, y0: 0, y1: 1.8 })), cards: F.lantern.cards.map((c, i) => ({ ...c, near: 0.3, y: [-0.42, -0.32][i], foot: [0.3, 0.36][i], w: [0.6, 0.42][i] })) });
F.hearth.ball = BALL(F.hearth, { bits: [{ ...F.hearth.bits[1], y0: 0.1, y1: 0.1, s0: 1.3, s1: 1.3 }], cards: [{ ...F.hearth.cards[0], near: 0.3, y: -0.4, foot: 0.26, w: 0.7 }], veils: { ...F.hearth.veils, r: 0.4, h: 1.5, y: -0.4, foot: 0.32 } });
F.lean.ball = BALL(F.lean, { cards: [{ ...F.lean.cards[0], near: 0.3, y: -0.4, foot: 0.26, w: 0.74 }], veils: { ...F.lean.veils, r: 0.4, h: 1.5, y: -0.4, foot: 0.32 } });
