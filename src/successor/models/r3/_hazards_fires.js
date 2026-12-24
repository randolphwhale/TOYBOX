// The fire recipes w can choose between. up: standing on the ground. ball: thrown, its tail along +y.
const BALL = ({ bits, light }, more) => ({ light: { ...light, y: 0, power: 3 }, bits: bits.filter((b) => b.kind !== 'pool' && b.kind !== 'ripple').map((b) => (b.kind === 'glow' ? { ...b, y0: 0.1, y1: 0.1 } : b)), ...more });
export const FIRES = {
  // 1 and 2 come from the painted cartoon fire, 3 and 4 from the handheld game's fireball and lava burst, 5 is ours
  brush: { name: 'Brush fire', fps: 12, wash: 0.75, reach: 2.2, light: { colour: 0xffb040, power: 4.5, reach: 7, y: 0.8 },
    cards: [
      { w: 0.87, h: 2.15, push: -0.12, fx: 0.62, fy: 0.13, rise: 0.42, amp: 0.38, taper: 0.22, foot: 0.05, soft: 0, blur: 0.012, sway: 0.12, erode: 1.25, seed: 0.2, arc: 0.2, near: 0.5, colours: ['#b8264a', '#cf3b4c', '#e2553f', '#e2553f'] },
      { w: 0.88, h: 1.5, push: 0, fx: 0.55, fy: 0.12, rise: 0.36, amp: 0.36, taper: 0.2, foot: 0.05, soft: 0, blur: 0.012, sway: 0.12, erode: 1.2, seed: 0.55, arc: 0.4, colours: ['#e08a12', '#f0ac10', '#f7c81a', '#f7c81a'] },
      { w: 0.87, h: 1.02, push: 0.12, fx: 0.5, fy: 0.12, rise: 0.3, amp: 0.36, taper: 0.22, foot: 0.08, soft: 0, blur: 0.02, sway: 0.1, erode: 1.05, seed: 0.83, arc: 0.6, near: 0.9, colours: ['#f2c414', '#ffe21f', '#fff04a', '#fffbc0'] }],
    bits: [{ kind: 'pool', s0: 1.9, s1: 1.9, vary: 0, alpha: 0.7, add: 0.15, colours: ['#fff2a0', '#ffb43a'] }, { kind: 'glow', y0: 0.7, y1: 0.7, s0: 1.7, s1: 1.7, vary: 0, alpha: 0.3, add: 0.45, colours: ['#ffc040'] },
      { kind: 'fleck', n: 5, life: 0.9, in: 0.55, out: 0.62, y0: 0.9, y1: 2.0, s0: 0.09, s1: 0.045, colours: ['#ffd21f', '#e2553f', '#b8264a'] }] },
  embers: { name: 'Ember bed', reach: 2, light: { colour: 0xffa040, power: 4.5, reach: 6, y: 0.7 },
    body: { kind: 'crust', shape: 'coals', scale: 0.62, lumps: [[0, 0.1, 0.05, 0.34], [0.38, 0.06, 0.2, 0.25], [-0.36, 0.07, 0.24, 0.27], [0.02, 0.05, 0.5, 0.22], [0.34, 0.08, -0.26, 0.28], [-0.3, 0.09, -0.24, 0.29], [0.03, 0.05, -0.5, 0.21], [0.63, 0.02, -0.02, 0.16], [-0.62, 0.02, 0.0, 0.17]], colours: ['#3a1220', '#7c1c1c', '#ff7a1a', '#fff3a8'] },
    cards: [{ w: 0.5, h: 1.75, y: 0.1, push: -0.1, fx: 0.5, fy: 0.28, rise: 0.6, amp: 0.8, taper: 0.9, foot: 0.12, soft: 0.04, blur: 0.05, sway: 0.6, erode: 0.75, seed: 0.1, colours: ['#c81e2c', '#f04a1c', '#ff8a1c', '#ffc22e'] },
      { w: 0.34, h: 1.15, y: 0.14, push: 0.1, fx: 0.5, fy: 0.3, rise: 0.7, amp: 0.7, taper: 0.9, foot: 0.12, soft: 0.04, blur: 0.05, sway: 0.6, erode: 0.6, seed: 0.6, colours: ['#ff8a1c', '#ffc22e', '#fff08a', '#fffbd8'] }],
    bits: [{ kind: 'pool', s0: 1.7, s1: 1.7, vary: 0, alpha: 0.75, add: 0.15, colours: ['#ffb050', '#e03a10'] }, { kind: 'glow', y0: 0.5, y1: 0.5, s0: 1.4, s1: 1.4, vary: 0, alpha: 0.35, add: 0.45, colours: ['#ff8a30'] },
      { kind: 'spark', n: 22, life: 1.5, in: 0.55, out: 0.5, y0: 0.2, y1: 2.2, s0: 0.024, s1: 0.009, long: 2.5, spin: 1.6, add: 0.3, colours: ['#fff6b0', '#ffb02a', '#e0341c'] }] },
  comet: { name: 'Comet', reach: 2.2, light: { colour: 0xffb040, power: 4.5, reach: 7, y: 0.6 },
    cards: [{ w: 0.74, h: 2.0, push: 0.05, fx: 0.35, fy: 0.28, rise: 0.6, amp: 0.6, taper: 0.7, foot: 0.2, soft: 0.22, blur: 0.18, sway: 0.5, erode: 0.45, colours: ['#ff8a14', '#ffb81c', '#ffe02a', '#fff9b0'] }],
    bits: [{ kind: 'pool', s0: 1.7, s1: 1.7, vary: 0, alpha: 0.75, add: 0.15, colours: ['#fff080', '#ff9a20'] }, { kind: 'glow', y0: 0.55, y1: 0.55, s0: 1.5, s1: 1.5, vary: 0, alpha: 0.6, add: 0.45, colours: ['#ffd22a'] },
      { kind: 'puff', back: true, n: 24, life: 1.4, in: 0.3, out: 0.24, y0: 0.5, y1: 2.2, s0: 0.3, s1: 0.4, vary: 0.25, ease: 1.15, add: 0.1, colours: ['#fff056', '#ff9d1c', '#8a5a62'] },
      { kind: 'ring', n: 5, life: 1.0, in: 0.5, out: 0.6, y0: 0.7, y1: 1.8, s0: 0.05, s1: 0.11, colours: ['#fff39a', '#ffc21f', '#e07818'] },
      { kind: 'spark', n: 14, life: 0.9, in: 0.45, out: 0.75, y0: 0.4, y1: 1.7, s0: 0.05, s1: 0.015, long: 1.3, colours: ['#fffbd0', '#ffd22a', '#ff7a14'] }] },
  molten: { name: 'Molten burst', reach: 2.2, light: { colour: 0xff8a30, power: 4.5, reach: 7, y: 0.7 },
    cards: [{ w: 0.92, h: 2.25, y: 0.1, push: -0.2, near: 0, fx: 0.4, fy: 0.24, rise: 0.45, amp: 0.6, taper: 0.45, foot: 0.1, soft: 0.02, blur: 0.02, sway: 0.4, erode: 0.7, seed: 0.4, colours: ['#f23a0e', '#ff7a10', '#ffb41c', '#ffe03a'] }],
    body: { kind: 'molten', shape: 'dome', points: [[0, 0], [0.74, 0], [0.64, 0.05], [0.6, 0.16], [0.59, 0.34], [0.58, 0.55], [0.54, 0.74], [0.45, 0.9], [0.31, 1.01], [0.16, 1.06], [0, 1.08]], bob: 0.035, heave: 0.12, scale: 2.1, colours: ['#ee2c0c', '#ff7d10', '#ffe51a', '#fff7a0'] },
    bits: [{ kind: 'pool', s0: 1.7, s1: 1.7, vary: 0, alpha: 0.85, add: 0.1, colours: ['#ffd030', '#ff4a10'] }, { kind: 'ripple', n: 3, life: 1.8, s0: 0.6, s1: 1.5, vary: 0, alpha: 1, colours: ['#fff48a', '#ffe020', '#ff9a14'] }, { kind: 'glow', y0: 0.6, y1: 0.6, s0: 1.5, s1: 1.5, vary: 0, alpha: 0.35, add: 0.45, colours: ['#ff9030'] },
      { kind: 'puff', n: 26, life: 1.6, in: 0.72, out: 0.98, y0: 0.2, y1: 0.75, s0: 0.22, s1: 0.36, vary: 0.35, ease: 2, alpha: 0.9, colours: ['#ffd84a', '#ff9018', '#f0601a'] },
      { kind: 'spark', n: 16, life: 1.1, in: 0.4, out: 1.25, y0: 0.9, y1: 1.9, fall: 1.7, s0: 0.05, s1: 0.03, colours: ['#fff9b0', '#ffe020', '#ff8a14'] }] },
  lantern: { name: 'Lantern flame', reach: 2, light: { colour: 0xffb050, power: 4.5, reach: 7, y: 0.7 },
    cards: [{ w: 0.66, h: 1.8, fx: 0.32, fy: 0.34, rise: 0.58, amp: 0.55, taper: 0.8, foot: 0.24, soft: 0.3, blur: 0.2, sway: 0.75, erode: 0.35, add: 0.1, alpha: 0.95, colours: ['#ee3a10', '#ff6a12', '#ff9a1c', '#ffbe34'] },
      { w: 0.4, h: 1.05, y: 0.04, push: 0.06, fx: 0.32, fy: 0.34, rise: 0.62, amp: 0.4, taper: 0.8, foot: 0.26, soft: 0.3, blur: 0.22, sway: 0.75, erode: 0.25, add: 0.1, seed: 0, colours: ['#ffa820', '#ffc832', '#ffe678', '#fff8d2'] }],
    bits: [{ kind: 'pool', s0: 2, s1: 2, vary: 0, alpha: 0.75, add: 0.15, colours: ['#ffc860', '#ff7a20'] }, { kind: 'glow', y0: 0.7, y1: 0.7, s0: 1.8, s1: 1.8, vary: 0, alpha: 0.5, add: 0.45, colours: ['#ff9a30'] },
      { kind: 'spark', n: 12, life: 1.8, in: 0.3, out: 0.35, y0: 0.6, y1: 2.4, s0: 0.03, s1: 0.012, spin: 2.5, add: 0.4, colours: ['#fff2b0', '#ffb43a', '#ff5a1a'] }] },
};
// the same five thrown: a round head at the origin and the tail behind it along +y
const F = FIRES, cards = (k, f) => F[k].cards.map((c, i) => ({ ...c, arc: 0, near: 0.3, ...f(c, i) }));
Object.assign(F.brush, { ball: BALL(F.brush, { cards: cards('brush', (c, i) => ({ y: -0.34 + i * 0.05, w: [0.5, 0.46, 0.4][i], h: [2.0, 1.55, 1.0][i], foot: [0.2, 0.25, 0.36][i], taper: 0.45, erode: [0.95, 0.85, 0.6][i], amp: 0.4 })) }) });
Object.assign(F.embers, { ball: BALL(F.embers, { body: { kind: 'crust', shape: 'coals', centre: true, tumble: 2, scale: 0.75, lumps: [[0, 0, 0, 0.27], [0.12, 0.06, 0.1, 0.17], [-0.12, -0.08, 0.08, 0.18], [0.02, 0.1, -0.13, 0.17], [0.04, -0.12, -0.08, 0.16]], colours: F.embers.body.colours }, cards: cards('embers', (c, i) => ({ y: [-0.38, -0.02][i], w: [0.68, 0.36][i], h: [2.0, 1.1][i], foot: [0.22, 0.34][i], erode: 0.6, amp: 0.5, push: [-0.15, 0.12][i], near: [0.2, 0.4][i], alpha: [1, 0.92][i] })) }) });
Object.assign(F.comet, { ball: BALL(F.comet, { cards: cards('comet', () => ({ y: -0.4, w: 0.56, h: 2.1, foot: 0.22, push: -0.1, near: 0.2 })), body: { kind: 'ball', r: 0.36, scale: 0.36, roll: [0.03, 0.2, 0.02], colours: ['#f0ae12', '#ffd814', '#fff27a', '#fff9b8'] } }) });
F.comet.ball.bits = F.comet.ball.bits.map((b) => (b.kind === 'puff' ? { ...b, in: 0.1, out: 0.22, y0: 0, y1: 1.9, s0: 0.36, s1: 0.32 } : b.kind === 'glow' ? b : { ...b, in: 0.36, out: 0.45, y0: 0, y1: 1.6 }));
Object.assign(F.molten, { ball: BALL(F.molten, { cards: cards('molten', () => ({ y: -0.36, w: 0.56, h: 1.7, foot: 0.24, push: -0.15 })), body: { kind: 'molten', r: 0.36, bob: 0.05, scale: 2.4, colours: F.molten.body.colours } }) });
F.molten.ball.bits = F.molten.ball.bits.map((b) => (b.kind === 'puff' ? { ...b, back: true, in: 0.16, out: 0.4, y0: 0.05, y1: 1.5, s0: 0.3, s1: 0.2, ease: 1.2 } : b.kind === 'glow' ? b : { ...b, in: 0.3, out: 0.55, y0: 0, y1: 1.6, fall: 0 }));
Object.assign(F.lantern, { ball: BALL(F.lantern, { cards: cards('lantern', (c, i) => ({ y: [-0.42, -0.32][i], foot: [0.3, 0.36][i], w: [0.6, 0.42][i] })) }) });
for (const k of ['brush', 'embers', 'lantern']) F[k].ball.bits = F[k].ball.bits.map((b) => (b.kind === 'glow' ? b : { ...b, in: 0.3, out: 0.36, y0: 0, y1: 1.8 }));
