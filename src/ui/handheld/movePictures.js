// The "New move" badge says how with keys and one small picture instead of a sentence.
//   MOVE_KEYS[name]           what to press, in glyph tokens; "+" parts one press from the next
//   movePicture(g, name, x, y) the move drawn in PIC x PIC units: a red arrow for the way Lad goes, dark shapes for the world. false: none
// A move without a line here still gets its name on the badge. dev/qa/successor/handheldUi.test.mjs checks that every move has one.
import { C, fill, rr, disc, poly, star } from './style.js';
export const PIC = 34;
export const MOVE_KEYS = {
  jump: '{jump}', doubleJump: '{jump}+{jump}', tripleJump: '{jump}+{jump}+{jump}', longJump: '{crouch}+{jump}', flips: '{crouch}+{jump}', rollJump: '{jump}', twirl: '{spin}+{jump}', poundJump: '{jump}',
  run: '{up}+{up}', roll: '{crouch}+{action}', airJump: '{jump}', airSpin: '{spin}', dive: '{action}', groundPound: '{crouch}', punch: '{attack}', punchCombo: '{attack}+{attack}+{attack}', airPunch: '{attack}',
  spin: '{spin}', weaponSpin: '{spin}', wallKick: '{jump}', ledgeGrab: '', climb: '', climbLeap: '{climb:jump}', swimDash: '{swim:spin}', waterJump: '{swim:jump}',
};
const line = (g, w, color, fn) => { g.strokeStyle = color; g.lineWidth = w; g.lineCap = g.lineJoin = 'round'; g.beginPath(); fn(g); g.stroke(); };
// a way to go: from a, bending towards b, to c, with a point at its end (head 0: none)
const go = (g, a, b, c, { w = 3.6, head = 6.5, color = C.red } = {}) => {
  const d = Math.atan2(c[1] - b[1], c[0] - b[0]), e = [c[0] - Math.cos(d) * head * 0.7, c[1] - Math.sin(d) * head * 0.7]; line(g, w, color, (q) => { q.moveTo(...a); q.quadraticCurveTo(...b, ...e); });
  if (head) fill(g, color, poly([c[0] + Math.cos(d) * 1.5, c[1] + Math.sin(d) * 1.5], [e[0] + Math.cos(d + 1.9) * head, e[1] + Math.sin(d + 1.9) * head], [e[0] + Math.cos(d - 1.9) * head, e[1] + Math.sin(d - 1.9) * head]));
};
const ground = (g, x = 1, w = 32) => fill(g, C.ink, rr(x, 29, w, 4, 1.5)), wall = (g, x) => fill(g, C.ink, rr(x, 1, 5, 32, 1.5));
const hop = (g, x0, x1, top, o) => go(g, [x0, 26], [(x0 + x1) / 2, top], [x1, 25], o);
const ring = (g, y, rx, ry) => { line(g, 3.6, C.red, (q) => q.ellipse(17, y, rx, ry, 0, -0.5, Math.PI * 1.45)); const x = 17 + rx * Math.cos(Math.PI * 1.45), Y = y + ry * Math.sin(Math.PI * 1.45); fill(g, C.red, poly([x + 8, Y], [x - 1, Y - 6], [x - 1, Y + 6])); };
const waves = (g, y) => line(g, 3, C.blue, (q) => { q.moveTo(1, y); for (let i = 0; i < 4; i++) q.quadraticCurveTo(5 + i * 8, y + (i % 2 ? 5 : -5), 9 + i * 8, y); });
const ladder = (g, x) => { line(g, 3, C.ink, (q) => { for (const d of [0, 11]) { q.moveTo(x + d, 2); q.lineTo(x + d, 32); } for (let i = 0; i < 4; i++) { q.moveTo(x, 6 + i * 7); q.lineTo(x + 11, 6 + i * 7); } }); };
const hit = (g, x, y, r = 9) => { fill(g, C.goldDark, star(x, y + 1.5, r)); fill(g, C.gold, star(x, y, r)); }, puff = (g, x, y) => { fill(g, C.blueDark, rr(x - 7, y - 1.5, 14, 5, 2.5)); fill(g, C.blue, rr(x - 7, y - 2, 14, 4, 2)); };
const glove = (g, x, y) => { fill(g, C.redDark, rr(x - 8, y - 6, 15, 14, 6)); fill(g, C.red, rr(x - 8, y - 7, 15, 13, 6)); fill(g, C.tealDark, rr(x - 12, y - 4.5, 5, 11, 1.5)); fill(g, C.teal, rr(x - 12, y - 5.5, 5, 10, 1.5)); };
const DRAW = {
  jump(g) { ground(g); go(g, [17, 26], [17, 14], [17, 3]); },
  doubleJump(g) { ground(g); hop(g, 3, 13, 10, { head: 0 }); hop(g, 13, 31, -13); },
  tripleJump(g) { ground(g); hop(g, 2, 9, 16, { head: 0, w: 3 }); hop(g, 9, 18, 2, { head: 0, w: 3 }); hop(g, 18, 31, -18, { w: 3 }); },
  longJump(g) { ground(g, 0, 9); ground(g, 25, 9); go(g, [4, 25], [17, -1], [30, 25]); },
  flips(g) { ground(g); line(g, 3.6, C.red, (q) => { q.moveTo(29, 26); q.bezierCurveTo(28, 10, 23, 3, 17, 3); q.bezierCurveTo(8, 3, 9, 16, 17, 15); q.bezierCurveTo(23, 14, 21, 3, 13, 5); }); go(g, [13, 5], [5, 8], [4, 25]); },
  rollJump(g) { ground(g); fill(g, C.tealDark, disc(8, 21.5, 7)); fill(g, C.teal, disc(8, 21, 6.5)); line(g, 2, C.cream, (q) => q.arc(8, 21, 3, 0.5, 5)); go(g, [15, 18], [22, 2], [31, 17]); },
  twirl(g) { ground(g); line(g, 3.2, C.red, (q) => { q.moveTo(17, 26); q.bezierCurveTo(27, 25, 26, 18, 16, 19); q.bezierCurveTo(5, 20, 6, 12, 17, 12); }); go(g, [17, 12], [26, 12], [22, 2]); },
  poundJump(g) { ground(g); go(g, [9, 3], [9, 12], [9, 26], { w: 3 }); go(g, [24, 26], [24, 14], [24, 2]); },
  run(g) { ground(g); go(g, [2, 18], [12, 18], [31, 18]); line(g, 2.6, C.soft, (q) => { q.moveTo(3, 9); q.lineTo(13, 9); q.moveTo(8, 25); q.lineTo(15, 25); }); },
  roll(g) { ground(g); fill(g, C.tealDark, disc(10, 18.5, 9.5)); fill(g, C.teal, disc(10, 18, 9)); line(g, 2.4, C.cream, (q) => q.arc(10, 18, 4.5, 0.5, 5)); go(g, [21, 18], [24, 18], [32, 18], { head: 6 }); },
  airJump(g) { ground(g); hop(g, 2, 14, -2, { head: 0 }); fill(g, C.cream, rr(8, 18, 14, 9, 0)); puff(g, 14, 19); go(g, [15, 14], [18, 8], [26, 2], { head: 6 }); },
  airSpin(g) { ground(g); ring(g, 13, 13, 6.5); }, spin(g) { ground(g); ring(g, 21, 14, 5.5); fill(g, C.tealDark, rr(14, 3, 6, 14, 3)); fill(g, C.teal, rr(14, 3, 6, 12, 3)); },
  dive(g) { ground(g); go(g, [2, 5], [17, 3], [29, 25]); },
  groundPound(g) { ground(g); go(g, [17, 1], [17, 8], [17, 25], { w: 6, head: 9 }); line(g, 2.6, C.soft, (q) => { q.moveTo(5, 24); q.lineTo(2, 18); q.moveTo(29, 24); q.lineTo(32, 18); }); },
  punch(g) { hit(g, 26, 16, 8); glove(g, 14, 16); }, airPunch(g) { ground(g); hit(g, 26, 11, 7.5); glove(g, 14, 11); },
  weaponSpin(g) { ring(g, 22, 14, 6.5); fill(g, C.greyDark, poly([14, 17], [14, 5], [17, 0], [20, 5], [20, 17])); fill(g, '#ffffff', poly([14, 17], [14, 5], [17, 0], [17, 17])); fill(g, C.goldDark, rr(10, 16, 14, 4, 2)); fill(g, C.ink, rr(15, 19, 4, 7, 2)); },
  wallKick(g) { wall(g, 28); line(g, 3.6, C.red, (q) => { q.moveTo(9, 31); q.quadraticCurveTo(15, 20, 26, 18); }); go(g, [26, 18], [12, 16], [8, 2]); },
  ledgeGrab(g) { fill(g, C.ink, rr(19, 12, 15, 21, 1.5)); go(g, [8, 31], [8, 6], [21, 7]); },
  climb(g) { ladder(g, 3); go(g, [26, 31], [26, 14], [26, 2]); }, climbLeap(g) { ladder(g, 2); go(g, [16, 18], [23, 2], [31, 20]); },
  swimDash(g) { waves(g, 6); go(g, [9, 21], [16, 21], [32, 21]); for (const [x, y, r] of [[3, 17, 2.4], [5, 25, 1.8], [3, 30, 1.4]]) fill(g, C.blue, disc(x, y, r)); }, waterJump(g) { go(g, [17, 31], [17, 14], [17, 2]); waves(g, 21); },
};
export const hasPicture = (name) => !!DRAW[name];
export function movePicture(g, name, x, y) { const d = DRAW[name]; if (!d) return false; g.save(); g.translate(x, y); d(g); g.restore(); return true; }
