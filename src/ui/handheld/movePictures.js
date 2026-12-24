// The one set of pictures for Lad's moves, the same everywhere a move is named: the "New move" badge, the pause menu's Moves page, the editor's
// window for Lad's moves. Two colours and nothing else (w, 2026-12-24): RED is what Lad does and where he goes, DARK is the world and what he
// holds. No shades, no third colour; where shapes meet, leave a gap. They stand on something light.
//   MOVE_KEYS[name]             what to press, in glyph tokens; "+" parts one press from the next
//   movePicture(g, name, x, y)  the move drawn in PIC x PIC units. false: no such picture
//   moveIcon(name, px)          the same as a page element, px CSS pixels wide
//   JUST_KEYS                   moves whose badge shows the row of presses alone
// dev/qa/successor/movePictures.test.mjs checks that every move has keys and a picture, the two colours, and that the screens draw from here.
import { C, flat as fill, rr, disc, poly, star } from './style.js';
export const PIC = 34, RED = C.red, DARK = C.mark, JUST_KEYS = new Set(['punchCombo']);
export const MOVE_KEYS = {
  jump: '{jump}', doubleJump: '{jump}+{jump}', tripleJump: '{jump}+{jump}+{jump}', longJump: '{crouch}+{jump}', flips: '{crouch}+{jump}', rollJump: '{jump}', twirl: '{spin}+{jump}', poundJump: '{jump}',
  run: '{up}+{up}', roll: '{crouch}+{action}', airJump: '{jump}', airSpin: '{spin}', dive: '{action}', groundPound: '{crouch}', punch: '{attack}', punchCombo: '{attack}+{attack}+{attack}', airPunch: '{attack}',
  spin: '{spin}', weaponSpin: '{spin}', wallKick: '{jump}', ledgeGrab: '', climb: '', climbLeap: '{climb:jump}', swimDash: '{swim:spin}', waterJump: '{swim:jump}',
};
const line = (g, w, color, fn) => { g.strokeStyle = color; g.lineWidth = w; g.lineCap = g.lineJoin = 'round'; g.beginPath(); fn(g); g.stroke(); };
// a way to go: from a, bending towards b, to c, with a point at its end (head 0: none)
const go = (g, a, b, c, { w = 3.6, head = 6.5, color = RED } = {}) => {
  const d = Math.atan2(c[1] - b[1], c[0] - b[0]), e = [c[0] - Math.cos(d) * head * 0.7, c[1] - Math.sin(d) * head * 0.7]; line(g, w, color, (q) => { q.moveTo(...a); q.quadraticCurveTo(...b, ...e); });
  if (head) fill(g, color, poly([c[0] + Math.cos(d) * 1.5, c[1] + Math.sin(d) * 1.5], [e[0] + Math.cos(d + 1.9) * head, e[1] + Math.sin(d + 1.9) * head], [e[0] + Math.cos(d - 1.9) * head, e[1] + Math.sin(d - 1.9) * head]));
};
const ground = (g, x = 1, w = 32) => fill(g, DARK, rr(x, 29, w, 4, 1.5)), wall = (g, x) => fill(g, DARK, rr(x, 1, 5, 32, 1.5));
const hop = (g, x0, x1, top, o) => go(g, [x0, 26], [(x0 + x1) / 2, top], [x1, 25], o);
// once round: open at the back, where the thing that turns stands
const ring = (g, y, rx, ry, from = -0.5) => { const to = Math.PI * 1.45, x = 17 + rx * Math.cos(to), Y = y + ry * Math.sin(to); line(g, 3.6, RED, (q) => q.ellipse(17, y, rx, ry, 0, from, to)); fill(g, RED, poly([x + 8, Y], [x - 1, Y - 6], [x - 1, Y + 6])); };
const round = (g, y, rx, ry) => { line(g, 3.6, RED, (q) => q.ellipse(17, y, rx, ry, 0, -0.25, Math.PI * 1.12)); const x = 17 + rx * Math.cos(-0.25), Y = y + ry * Math.sin(-0.25); fill(g, RED, poly([x + 1, Y - 7.5], [x - 5.5, Y + 1.5], [x + 5.5, Y + 2.5])); };
const waves = (g, y, x0 = 1, n = 4) => line(g, 3, DARK, (q) => { q.moveTo(x0, y); for (let i = 0; i < n; i++) q.quadraticCurveTo(x0 + 4 + i * 8, y + (i % 2 ? 5 : -5), x0 + 8 + i * 8, y); });
const ladder = (g, x) => line(g, 3, DARK, (q) => { for (const d of [0, 11]) { q.moveTo(x + d, 2); q.lineTo(x + d, 32); } for (let i = 0; i < 4; i++) { q.moveTo(x, 6 + i * 7); q.lineTo(x + 11, 6 + i * 7); } });
const ball = (g, x, y, r) => { line(g, 3, RED, (q) => q.arc(x, y, r - 1.5, -0.6, 4.6)); fill(g, RED, disc(x, y, r * 0.24)); }; // Lad rolled up, turning
const hit = (g, x, y, r = 9) => fill(g, RED, star(x, y, r)), speed = (g, ...at) => line(g, 2.6, DARK, (q) => { for (const [a, b, c, d] of at) { q.moveTo(a, b); q.lineTo(c, d); } });
const glove = (g, x, y) => { fill(g, DARK, rr(x - 7, y - 7.5, 15, 15, 6)); fill(g, DARK, rr(x - 5, y - 10, 8, 6, 3)); fill(g, DARK, rr(x - 13, y - 5.5, 4.5, 11, 1.5)); };
const DRAW = {
  jump(g) { ground(g); go(g, [17, 26], [17, 14], [17, 3]); },
  doubleJump(g) { ground(g); hop(g, 3, 13, 10, { head: 0 }); hop(g, 13, 31, -13); },
  tripleJump(g) { ground(g); hop(g, 2, 9, 16, { head: 0, w: 3 }); hop(g, 9, 18, 2, { head: 0, w: 3 }); hop(g, 18, 31, -18, { w: 3 }); },
  longJump(g) { ground(g, 0, 9); ground(g, 25, 9); go(g, [4, 25], [17, -1], [30, 25]); },
  flips(g) { ground(g); line(g, 3.6, RED, (q) => { q.moveTo(29, 26); q.bezierCurveTo(28, 10, 23, 3, 17, 3); q.bezierCurveTo(8, 3, 9, 16, 17, 15); q.bezierCurveTo(23, 14, 21, 3, 13, 5); }); go(g, [13, 5], [5, 8], [4, 25]); },
  rollJump(g) { ground(g); ball(g, 8, 20, 7.5); go(g, [17, 17], [23, 1], [31, 17]); },
  twirl(g) { ground(g); line(g, 3.2, RED, (q) => { q.moveTo(17, 26); q.bezierCurveTo(27, 25, 26, 18, 16, 19); q.bezierCurveTo(5, 20, 6, 12, 17, 12); }); go(g, [17, 12], [26, 12], [22, 2]); },
  poundJump(g) { ground(g); go(g, [9, 3], [9, 12], [9, 26], { w: 3 }); go(g, [24, 26], [24, 14], [24, 2]); },
  run(g) { ground(g); go(g, [8, 17], [14, 17], [32, 17]); speed(g, [3, 9, 13, 9], [1, 17, 2.5, 17], [6, 24, 14, 24]); },
  roll(g) { ground(g); ball(g, 10, 17.5, 9.5); go(g, [22, 17.5], [25, 17.5], [33, 17.5], { head: 6 }); },
  airJump(g) { ground(g); hop(g, 2, 14, -4, { head: 0 }); go(g, [18, 13], [20, 7], [28, 1.5], { head: 6 }); fill(g, DARK, rr(11, 18.5, 14, 4, 2)); },
  airSpin(g) { ground(g); ring(g, 13, 13, 6.5); }, spin(g) { ground(g); fill(g, DARK, disc(17, 4.5, 4)); fill(g, DARK, rr(13.5, 9.5, 7, 9, 3)); round(g, 17, 14, 9); },
  dive(g) { ground(g); go(g, [2, 5], [17, 3], [29, 25]); },
  groundPound(g) { ground(g); go(g, [17, 1], [17, 8], [17, 25], { w: 6, head: 9 }); speed(g, [5, 24, 2, 18], [29, 24, 32, 18]); },
  punch(g) { hit(g, 28, 17, 7.5); glove(g, 13, 17); }, airPunch(g) { ground(g); hit(g, 28, 12, 7); glove(g, 13, 13); },
  punchCombo(g) { glove(g, 13, 23); hit(g, 27, 26, 5.5); hit(g, 28, 14.5, 6); hit(g, 21, 5.5, 6.5); },
  weaponSpin(g) { fill(g, DARK, poly([14, 11.5], [14, 4], [17, 0], [20, 4], [20, 11.5])); fill(g, DARK, rr(10.5, 13, 13, 3.4, 1.6)); fill(g, DARK, rr(15.2, 15, 3.6, 7, 1.6)); round(g, 20, 14, 9.5); },
  wallKick(g) { wall(g, 28); line(g, 3.6, RED, (q) => { q.moveTo(8, 31); q.quadraticCurveTo(13, 20, 23.5, 18); }); go(g, [23.5, 18], [11, 16], [7, 2]); },
  ledgeGrab(g) { fill(g, DARK, rr(19, 13, 15, 20, 1.5)); go(g, [8, 31], [8, 6], [21, 7]); },
  climb(g) { ladder(g, 3); go(g, [26, 31], [26, 14], [26, 2]); }, climbLeap(g) { ladder(g, 2); go(g, [18, 18], [24, 2], [32, 20]); },
  swimDash(g) { waves(g, 6); go(g, [10, 21], [16, 21], [32, 21]); for (const [x, y, r] of [[4, 17, 2.4], [5, 25, 1.9], [2, 30, 1.4]]) fill(g, DARK, disc(x, y, r)); },
  waterJump(g) { go(g, [17, 31], [17, 14], [17, 2]); waves(g, 23, 1, 1); waves(g, 23, 25, 1); },
  // two that only the follow-up table names
  bounce(g) { ground(g, 5, 24); fill(g, DARK, rr(9, 24, 16, 3, 1.5)); line(g, 3.6, RED, (q) => { q.moveTo(4, 5); q.quadraticCurveTo(12, 9, 16, 20); }); go(g, [16, 20], [21, 8], [31, 3]); },
  rollout(g) { ground(g); line(g, 3.6, RED, (q) => { q.moveTo(3, 25); q.bezierCurveTo(7, 10, 11, 3, 17, 3); q.bezierCurveTo(25, 3, 25, 16, 17, 15); q.bezierCurveTo(10, 14, 13, 3, 21, 5); }); go(g, [21, 5], [29, 8], [30, 25]); },
};
export const hasPicture = (name) => !!DRAW[name];
export function movePicture(g, name, x, y) { const d = DRAW[name]; if (!d) return false; g.save(); g.translate(x, y); d(g); g.restore(); return true; }
export function moveIcon(name, px = 48) {
  const c = document.createElement('canvas'), n = Math.ceil(px * Math.min(3, Math.max(2, globalThis.devicePixelRatio || 1))); c.width = c.height = n; c.className = 'move-pic'; c.dataset.pic = name; c.setAttribute('aria-hidden', 'true'); Object.assign(c.style, { width: px + 'px', height: px + 'px' });
  const g = c.getContext('2d'); if (g) { g.scale(n / (PIC + 2), n / (PIC + 2)); movePicture(g, name, 1, 1); } return c;
}
