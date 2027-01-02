// The one set of pictures for Lad's moves, the same everywhere a move is named: the "New move" badge, the pause menu's Moves page, the editor's
// window for Lad's moves. Two colours and nothing else (w, 2026-12-24): RED is what Lad does and where he goes, DARK is the world and what he
// holds. No shades, no third colour; where shapes meet, leave a gap. They stand on something light.
//   MOVE_KEYS[name]             what to press, in glyph tokens; "+" parts one press from the next
//   movePicture(g, name, x, y)  the move drawn in PIC x PIC units. false: no such picture
//   moveIcon(name, px)          the same as a page element, px CSS pixels wide
//   JUST_KEYS                   moves whose badge shows the row of presses alone
// dev/qa/successor/movePictures.test.mjs checks that every move has keys and a picture, the two colours, and that the screens draw from here.
import { keepCanvas } from '../../gfx/keepPictures.js';
import { C, flat as fill, rr, disc, poly, star } from './style.js';
export const PIC = 34, RED = C.red, DARK = C.mark, JUST_KEYS = new Set(['punchCombo']);
export const MOVE_KEYS = {
  jump: '{jump}', doubleJump: '{jump}+{jump}', tripleJump: '{jump}+{jump}+{jump}', longJump: '{crouch}+{jump}', flips: '{crouch}+{jump}', rollJump: '{jump}', twirl: '{spin}+{jump}', poundJump: '{jump}',
  run: '{up}+{up}', roll: '{crouch}+{dive}', airJump: '{jump}', airSpin: '{spin}', dive: '{dive}', groundPound: '{crouch}', punch: '{attack}', slap: '{tiptoe}+{spin}', bigPunch: '{attack}', tornado: '{spin} {attack}', bigKick: '{crouch}+{attack}', punchCombo: '{attack}+{attack}+{attack}', airPunch: '{attack}',
  standKick: '{attack}+{crouch}+{attack}', burstKick: '{attack}+{attack}+{crouch}+{attack}', downPunch: '{attack}+{crouch}+{attack}+{attack}', flipKick: '{attack}+{crouch}+{attack}+{crouch}+{attack}',
  sweepKick: '{crouch}+{attack}', slideKick: '{crouch}+{attack}', runPunch: '{attack}', spinPunch: '{spin} {attack}', flyKick: '{dive} {attack}', backKick: '{crouch}+{jump}+{attack}', runStop: '', grabFoe: '{action}',
  spin: '{spin}', weaponSpin: '{spin}', wallKick: '{jump}', ledgeGrab: '', climb: '', climbLeap: '{climb:jump}', swimDash: '{swim:spin}', waterJump: '{swim:jump}', swimHold: '',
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
// his boot, sole down and toe to the right; a = -PI / 2 is a kick with the sole first. A foe: a round thing
const boot = (g, x, y, a = 0, k = 1) => { g.save(); g.translate(x, y); g.rotate(a); g.scale(k, k); fill(g, DARK, rr(-7.5, -11.5, 10.5, 4, 1.5)); fill(g, DARK, rr(-6.5, -6, 8.5, 13, 2)); fill(g, DARK, rr(-6.5, -2, 16.5, 9, 4)); fill(g, DARK, rr(-7.5, 5, 18.5, 3.5, 1.5)); g.restore(); };
const KICK = -Math.PI / 2, foe = (g, x, y, r) => fill(g, DARK, disc(x, y, r));
const flatDisc = (g, x, y, rx = 8, ry = 4.5) => fill(g, DARK, (q) => q.ellipse(x, y, rx, ry, 0, 0, 7)), rim = (g, x, y, r = 9) => { line(g, 3.4, DARK, (q) => q.arc(x, y, r - 1.7, 0, 7)); fill(g, DARK, disc(x, y, r * 0.32)); };
const cross = (g) => { line(g, 3, RED, (q) => q.arc(17, 17, 10.5, 0, 7)); line(g, 3, RED, (q) => { for (const [a, b, c, d] of [[17, 1, 17, 7], [17, 27, 17, 33], [1, 17, 7, 17], [27, 17, 33, 17]]) { q.moveTo(a, b); q.lineTo(c, d); } }); };
// a weapon held at its grip in (x, y), tip up, turned by a
const blade = (g, x, y, a = 0, k = 1) => { g.save(); g.translate(x, y); g.rotate(a); g.scale(k, k); fill(g, DARK, poly([-2.8, -4], [-2.8, -17], [0, -21], [2.8, -17], [2.8, -4])); fill(g, DARK, rr(-6, -2.5, 12, 3.2, 1.6)); fill(g, DARK, rr(-1.7, 0, 3.4, 7, 1.6)); g.restore(); };
const club = (g, x, y, a = 0, k = 1) => { g.save(); g.translate(x, y); g.rotate(a); g.scale(k, k); fill(g, DARK, rr(-1.7, -10, 3.4, 17, 1.6)); fill(g, DARK, rr(-7, -20, 14, 9.5, 3)); g.restore(); };
const fist = (g, x, y, a = 0, k = 1) => { g.save(); g.translate(x, y); g.rotate(a - Math.PI / 2); g.translate(8, 0); g.scale(k * 0.85, k * 0.85); glove(g, 0, 0); g.restore(); };
const swings = (of, held) => ({ // one set for whatever is swung: a blade, something blunt, a fist
  ['swing' + of](g) { held(g, 11, 23, 0.75); line(g, 3.6, RED, (q) => q.arc(8, 27, 23, -1.25, -0.35)); fill(g, RED, poly([32, 26], [24.5, 19.5], [34, 16.5])); },
  ['bigSwing' + of](g) { held(g, 9, 25, 0.75); hit(g, 27, 8, 7); line(g, 3.2, RED, (q) => q.arc(10, 24, 20, 0, 0.42)); line(g, 3.2, RED, (q) => q.arc(10, 24, 20, -2, -1.57)); },
  ['airSwing' + of](g) { ground(g); held(g, 14, 13, 1.1, 0.8); go(g, [5, 25], [2, 13], [8, 3], { w: 3, head: 5 }); hit(g, 29, 22, 4.5); },
  ['dashSwing' + of](g) { held(g, 9, 17, Math.PI / 2, 0.75); go(g, [25, 17], [27, 17], [33.5, 17], { head: 6 }); speed(g, [3, 6, 15, 6], [3, 28, 15, 28]); },
});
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
  punch(g) { hit(g, 28, 17, 7.5); glove(g, 13, 17); }, airPunch(g) { ground(g); hit(g, 27.5, 12, 6.5); boot(g, 10, 13, KICK, 0.95); }, // a kick in the air
  bigPunch(g) { g.save(); g.translate(19, 18); g.scale(1.25, 1.25); glove(g, 0, 0); g.restore(); line(g, 3.2, RED, (q) => q.arc(17, 17, 14.5, 2.5, 4.75)); fill(g, RED, poly([24.5, 3.5], [15.5, -2], [16, 8])); }, // a big fist, wound up
  tornado(g) { line(g, 3.6, RED, (q) => { q.ellipse(17, 6, 14, 4, 0, 0.35, Math.PI * 2.2); }); line(g, 3.4, DARK, (q) => { q.ellipse(17, 14.5, 9.5, 3.2, 0, 0.1, Math.PI * 1.25); }); line(g, 3.4, RED, (q) => { q.ellipse(17.5, 21.5, 6, 2.4, 0, 0, Math.PI * 1.2); }); line(g, 3.4, DARK, (q) => { q.moveTo(20, 27); q.quadraticCurveTo(17, 30, 15.5, 31.5); }); },
  bigKick(g) { ground(g); boot(g, 11, 17, -0.9, 0.9); go(g, [27, 26], [27, 15], [27, 2], { w: 5, head: 8 }); },
  slap(g) { g.save(); g.translate(12.5, 21); g.rotate(-0.25); fill(g, DARK, rr(-7, -4, 13, 13, 5)); for (const [x, h] of [[-7, 10], [-3.4, 13], [0.2, 13], [3.8, 10.5]]) fill(g, DARK, rr(x, -4 - h + 4, 2.9, h + 2, 1.4)); fill(g, DARK, rr(4.5, 0, 7.5, 3.6, 1.8)); g.restore(); line(g, 3.2, RED, (q) => { q.arc(15, 17, 13, -0.95, 0.1); }); fill(g, RED, poly([22, 16.5], [33, 15], [28.5, 25])); }, // an open hand from the side
  standKick(g) { hit(g, 27, 17, 7.5); boot(g, 9, 18, KICK, 1.1); },
  burstKick(g) { go(g, [2, 17], [12, 17], [32, 17], { w: 6, head: 9 }); foe(g, 9, 6, 4.5); foe(g, 22, 4.5, 4); foe(g, 9, 28, 4.5); foe(g, 22, 29.5, 4); },
  downPunch(g) { g.save(); g.translate(17, 9.5); g.rotate(-KICK); g.scale(0.75, 0.75); glove(g, 0, 0); g.restore(); hit(g, 17, 21, 5); fill(g, DARK, (q) => { q.arc(17, 34.5, 8, Math.PI, 0); q.closePath(); }); fill(g, DARK, rr(0, 29, 6.5, 4, 1.5)); fill(g, DARK, rr(27.5, 29, 6.5, 4, 1.5)); },
  flipKick(g) { ground(g); boot(g, 16, 21.5, 0, 0.62); foe(g, 29, 24, 4); go(g, [30, 17], [18, -10], [3.5, 25], { w: 3.2, head: 6 }); },
  sweepKick(g) { ground(g); boot(g, 15, 9.5, 0, 0.85); round(g, 19, 14, 7.5); },
  slideKick(g) { ground(g); boot(g, 11, 19, KICK); go(g, [20.5, 19], [25, 19], [33, 19], { head: 6 }); speed(g, [2, 8, 12, 8], [0, 3, 7, 3]); },
  runPunch(g) { glove(g, 16, 17); hit(g, 29, 17, 5.5); speed(g, [1, 6, 14, 6], [4, 28, 14, 28], [18, 6, 21, 6]); },
  spinPunch(g) { g.save(); g.translate(20, 8.5); g.scale(0.85, 0.85); glove(g, 0, 0); g.restore(); round(g, 20, 14, 9.5); },
  flyKick(g) { ground(g); boot(g, 11.5, 11, KICK + 0.6, 0.8); go(g, [20, 16.5], [24, 19], [31.5, 25]); speed(g, [1.5, 17, 5, 20], [17, 2, 21, 5]); },
  backKick(g) { ground(g); boot(g, 16, 14.5, KICK, 0.62); line(g, 3.6, RED, (q) => q.arc(17, 14, 12, 0.9, -2.5, true)); fill(g, RED, poly([4.5, 15.5], [2.5, 5.5], [12, 8])); },
  runStop(g) { ground(g); boot(g, 21, 17, -0.45); go(g, [1, 8], [5, 8], [12, 8], { head: 6, w: 3 }); for (const [x, y, q] of [[11, 24, 3], [5, 21, 2.2], [4, 26, 1.8]]) fill(g, DARK, disc(x, y, q)); },
  grabFoe(g) { foe(g, 17, 14, 8); for (const d of [-1, 1]) line(g, 3.8, RED, (q) => { q.moveTo(17 + 13 * d, 6); q.quadraticCurveTo(17 + 15 * d, 23, 17 + 3.5 * d, 27.5); }); },
  punchCombo(g) { glove(g, 13, 23); hit(g, 27, 26, 5.5); hit(g, 28, 14.5, 6); hit(g, 21, 5.5, 6.5); },
  weaponSpin(g) { fill(g, DARK, poly([14, 11.5], [14, 4], [17, 0], [20, 4], [20, 11.5])); fill(g, DARK, rr(10.5, 13, 13, 3.4, 1.6)); fill(g, DARK, rr(15.2, 15, 3.6, 7, 1.6)); round(g, 20, 14, 9.5); },
  wallKick(g) { wall(g, 28); line(g, 3.6, RED, (q) => { q.moveTo(8, 31); q.quadraticCurveTo(13, 20, 23.5, 18); }); go(g, [23.5, 18], [11, 16], [7, 2]); },
  ledgeGrab(g) { fill(g, DARK, rr(19, 13, 15, 20, 1.5)); go(g, [8, 31], [8, 6], [21, 7]); },
  climb(g) { ladder(g, 3); go(g, [26, 31], [26, 14], [26, 2]); }, climbLeap(g) { ladder(g, 2); go(g, [18, 18], [24, 2], [32, 20]); },
  swimDash(g) { waves(g, 6); go(g, [10, 21], [16, 21], [32, 21]); for (const [x, y, r] of [[4, 17, 2.4], [5, 25, 1.9], [2, 30, 1.4]]) fill(g, DARK, disc(x, y, r)); },
  swimHold(g) { waves(g, 5, 1, 3); waves(g, 30, 1, 3); line(g, 3, DARK, (q) => { q.moveTo(25, 4); q.quadraticCurveTo(29, 11, 25, 17); q.quadraticCurveTo(21, 23, 25, 30); }); go(g, [1, 17], [9, 17], [18, 17]); },
  waterJump(g) { go(g, [17, 31], [17, 14], [17, 2]); waves(g, 23, 1, 1); waves(g, 23, 25, 1); },
  // two that only the follow-up table names
  bounce(g) { ground(g, 5, 24); fill(g, DARK, rr(9, 24, 16, 3, 1.5)); line(g, 3.6, RED, (q) => { q.moveTo(4, 5); q.quadraticCurveTo(12, 9, 16, 20); }); go(g, [16, 20], [21, 8], [31, 3]); },
  rollout(g) { ground(g); line(g, 3.6, RED, (q) => { q.moveTo(3, 25); q.bezierCurveTo(7, 10, 11, 3, 17, 3); q.bezierCurveTo(25, 3, 25, 16, 17, 15); q.bezierCurveTo(10, 14, 13, 3, 21, 5); }); go(g, [21, 5], [29, 8], [30, 25]); },
  // what a weapon does, for the Attacks page (systems/weaponMoves.js). The Discus: lying flat it is a slim oval, on its edge a round thing
  discThrow(g) { flatDisc(g, 9, 17); go(g, [19, 17], [24, 17], [33, 17]); speed(g, [2, 8, 11, 8], [2, 26, 11, 26]); },
  discHold(g) { flatDisc(g, 17, 24, 11); line(g, 3.6, RED, (q) => { q.moveTo(3, 4); q.quadraticCurveTo(12, 6, 15, 17); }); go(g, [17, 17], [22, 6], [31, 2]); speed(g, [9, 32, 25, 32]); },
  discSeek(g) { flatDisc(g, 8, 27); foe(g, 27, 8, 5.5); go(g, [9, 20], [10, 9], [19, 8]); },
  discBig(g) { flatDisc(g, 17, 20, 15, 7); for (const x of [7, 17, 27]) hit(g, x, 6, 4.5); },
  discRoll(g) { ground(g); rim(g, 10, 17.5); go(g, [22, 17.5], [25, 17.5], [33, 17.5], { head: 6 }); },
  discUp(g) { ground(g); rim(g, 17, 19.5, 8); go(g, [17, 9], [17, 6], [17, 1], { head: 6 }); },
  discDown(g) { ground(g); rim(g, 8, 9, 7); go(g, [8, 18], [8, 27], [31, 23], { head: 6 }); },
  discPound(g) { ground(g); go(g, [7, 1], [7, 8], [7, 25], { w: 5, head: 7 }); rim(g, 21, 20, 7); go(g, [18, 7], [24, 7], [32, 7], { head: 5, w: 3 }); },
  discAim(g) { cross(g); flatDisc(g, 17, 17, 6, 3); },
  discAround(g) { round(g, 15, 14, 9); fill(g, DARK, disc(17, 11, 4)); flatDisc(g, 6, 25, 6, 3.4); },
  discRing(g) { ground(g); round(g, 12, 14, 7); rim(g, 17, 20, 7); },
  // any other weapon
  ...swings('', blade), ...swings('Club', club), ...swings('Fist', fist),
  guard(g) { fill(g, DARK, (q) => { q.moveTo(9, 4); q.lineTo(25, 4); q.lineTo(25, 17); q.quadraticCurveTo(25, 26, 17, 31); q.quadraticCurveTo(9, 26, 9, 17); q.closePath(); }); line(g, 3.2, RED, (q) => { q.moveTo(31, 7); q.lineTo(31, 22); }); line(g, 3.2, RED, (q) => { q.moveTo(3, 7); q.lineTo(3, 22); }); },
  shoot(g) { fill(g, DARK, disc(8, 17, 5.5)); go(g, [17, 17], [22, 17], [33, 17]); },
  bigShot(g) { fill(g, DARK, disc(11, 17, 9)); go(g, [23, 17], [26, 17], [33.5, 17], { w: 5, head: 7 }); speed(g, [2, 4, 9, 4], [2, 30, 9, 30]); },
  downShot(g) { ground(g); fill(g, DARK, disc(12, 8, 5)); go(g, [12, 15], [12, 18], [12, 26], { head: 6 }); go(g, [26, 24], [26, 14], [26, 3], { w: 3, head: 5 }); },
  lowShot(g) { ground(g); fill(g, DARK, disc(11, 21, 5.5)); go(g, [19, 21], [24, 21], [33, 21], { head: 6 }); speed(g, [2, 7, 13, 7], [5, 12, 11, 12]); },
  aimShot(g) { cross(g); fill(g, DARK, disc(17, 17, 3)); },
  hook(g) { wall(g, 28); line(g, 3, DARK, (q) => { q.moveTo(3, 28); q.lineTo(22, 12); }); go(g, [6, 15], [10, 11], [19, 4], { w: 3, head: 5 }); },
  useIt(g) { hit(g, 17, 18, 11); speed(g, [17, 1, 17, 4], [3, 6, 5, 8], [31, 6, 29, 8]); },
  trick(g) { hit(g, 17, 17, 6.5); round(g, 17, 14, 11); },
};
export const hasPicture = (name) => !!DRAW[name];
export function movePicture(g, name, x, y) { const d = DRAW[name]; if (!d) return false; g.save(); g.translate(x, y); d(g); g.restore(); return true; }
export function moveIcon(name, px = 48) {
  const c = document.createElement('canvas'), n = Math.ceil(px * Math.min(3, Math.max(2, globalThis.devicePixelRatio || 1))); c.width = c.height = n; c.className = 'move-pic'; c.dataset.pic = name; c.setAttribute('aria-hidden', 'true'); Object.assign(c.style, { width: px + 'px', height: px + 'px' });
  const g = c.getContext('2d'); if (g) { g.scale(n / (PIC + 2), n / (PIC + 2)); movePicture(g, name, 1, 1); } return keepCanvas(c);
}
