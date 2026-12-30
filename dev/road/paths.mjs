// Paths for looking at and testing roads: from plain to as convoluted as a maker could draw
const ring = (n, f, turns = 1) => Array.from({ length: n }, (_, i) => f(i / n * Math.PI * 2 * turns, i / (n - 1)));
let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const scribble = (k, n, size, high = 0) => { seed = 1000 + k * 77; return Array.from({ length: n }, () => [(rnd() - 0.5) * size, rnd() * high, (rnd() - 0.5) * size]); };
export const PATHS = {
  straight: { pts: [[0, 0, -20], [0, 0, 20]] },
  bend: { pts: [[-20, 0, -15], [0, 0, -12], [12, 0, 0], [15, 0, 20]] },
  hairpin: { pts: [[-4, 0, -25], [-4, 0, 10], [0, 0, 14], [4, 0, 10], [4, 0, -25]] },
  spike: { pts: [[-14, 0, -20], [0, 0, 16], [14, 0, -20]] },
  zigzag: { pts: [[-24, 0, 0], [-16, 0, 12], [-8, 0, 0], [0, 0, 12], [8, 0, 0], [16, 0, 12], [24, 0, 0]] },
  eight: { closed: true, pts: ring(12, (a) => [Math.sin(a) * 28, 0, Math.sin(a) * Math.cos(a) * 34]) },
  bridge: { closed: true, pts: ring(16, (a) => [Math.sin(a) * 34, 3.5 * (1 - Math.cos(a)), Math.sin(a) * Math.cos(a) * 40]) },
  star: { closed: true, pts: Array.from({ length: 5 }, (_, i) => { const a = i * 4 * Math.PI / 5; return [Math.sin(a) * 34, 0, Math.cos(a) * 34]; }) },
  pretzel: { closed: true, pts: ring(24, (a) => [(Math.sin(a) + 2 * Math.sin(2 * a)) * 11, 0, (Math.cos(a) - 2 * Math.cos(2 * a)) * 11]) },
  scribble1: { pts: scribble(1, 9, 70) }, scribble2: { pts: scribble(2, 14, 80) }, scribble3: { closed: true, pts: scribble(3, 12, 60) }, scribble4: { pts: scribble(4, 12, 80, 12) },
  helix: { pts: Array.from({ length: 25 }, (_, i) => { const a = i / 24 * Math.PI * 6; return [Math.cos(a) * 16, i / 24 * 18, Math.sin(a) * 16]; }) },
  loop: { pts: [[-9, 0, -40], [-9, 0, -14], ...Array.from({ length: 11 }, (_, i) => { const a = (i + 1) / 12 * Math.PI * 2; return [-9 + 18 * (i + 1) / 12, 11 - 11 * Math.cos(a), 11 * Math.sin(a)]; }), [9, 0, 14], [9, 0, 40]] },
  widths: { width: 8, pts: [[0, 0, -60], [0, 0, -30], [4, 0, 0], [0, 0, 30], [0, 0, 60]], nodes: [{}, { w: 16 }, { w: 6, change: 'abrupt' }, { w: 12, change: 'abrupt' }, {}] },
  widebend: { width: 6, pts: [[-30, 0, 0], [0, 0, 0], [10, 0, 10], [10, 0, 40]], nodes: [{}, { w: 14 }, { w: 5, change: 'abrupt' }, {}] },
  fat: { pts: [[-14, 0, 16], [-4, 0, 14], [4, 0, 6], [16, 0, 6]], nodes: [{}, {}, { w: 20.5 }, {}] },
  fatstep: { pts: [[-14, 0, 16], [-4, 0, 14], [4, 0, 6], [16, 0, 6]], nodes: [{}, {}, { w: 20.5, change: 'abrupt' }, {}] },
  corkscrew: { pts: [[0, 0, -45], [0, 0, -25], [0, 0, 25], [0, 0, 45]], nodes: [{}, { spin: 1 }, {}, {}] },
  knot: { pts: [[0, 0, 0], [3, 0, 3], [0, 0, 6], [-3, 0, 3], [0, 0, 0], [6, 0, -6], [12, 0, 0], [6, 0, 6], [0, 0, 0]] },
};
export const roadOf = (name, more = {}) => ({ look: 'tarmac', width: 10, ...PATHS[name], ...more });
