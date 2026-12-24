// Three one-turn puzzles that teach the rules. They are ordinary battles with a set board, so a level maker could build them too.
import { newBattle, activate, CFG } from './rules.js';
import { MONS, RED, GREEN } from './data.js';
export const PUZZLES = [
  { name: 'Water on embers', tip: 'Blue bursts red ground. Everyone standing on that joined-up patch gets hurt.', goal: 'Knock out both rivals with Deckcrab.', answer: 'Walk beside Ramrod and Snip it: 3 for the snip, and the embers burst under both of them.',
    ground: [[3, 3, RED], [4, 3, RED], [5, 3, RED], [5, 2, RED]], mine: [['deckcrab', 4, 6, 6]], foes: [['ramrod', 4, 3, 5], ['heximp', 5, 2, 2]] },
  { name: 'One, two', tip: 'A Coloured move leaves its Colour behind. The next friend can burst that too.', goal: 'Knock out Flipshell with Heximp, then Bounder Toad.', answer: 'Heximp lobs Cinder Toss at Flipshell, which bursts the clover and leaves embers. Then the Toad hits it with Puddle Spit, which bursts the embers.',
    ground: [[4, 2, GREEN], [4, 1, GREEN], [3, 2, GREEN]], mine: [['heximp', 2, 5, 5], ['toad', 6, 5, 5]], foes: [['flipshell', 4, 2, 8]] },
  { name: 'Nowhere to go', tip: 'Shove somebody into something and both take 2.', goal: 'Knock out both rivals with Zoomstrut.', answer: 'Get below King Grumble and use Big Kick upwards. He slides into Flit.',
    ground: [], mine: [['zoomstrut', 7, 6, 8]], foes: [['king', 4, 4, 3], ['flit', 4, 1, 2]], rocks: [[3, 5], [5, 3]] },
];
export function startPuzzle(p) {
  const m = ([sp, x, y]) => ({ sp, x, y }), s = newBattle({ map: 'none', parties: [p.mine.map(m), p.foes.map(m)] });
  s.units = s.units.filter((u) => u.kind === 'mon'); s.items = [];
  for (const [x, y] of p.rocks || []) s.units.push({ id: s.nextId++, kind: 'thing', sp: 'rock', team: -1, x, y, hp: 9, max: 9 });
  for (const [x, y, c] of p.ground) s.ground[y * CFG.size + x] = c;
  p.mine.forEach((q, i) => { s.units[i].vim = q[3]; }); p.foes.forEach((q, i) => { const u = s.units[p.mine.length + i]; u.hp = q[3]; u.vim = MONS[u.sp].vim; });
  s.puzzle = p; s.round = 1; s.order = p.mine.map((_, i) => s.units[i].id); s.turn = 0; activate(s, s.order[0], null); return s;
}
