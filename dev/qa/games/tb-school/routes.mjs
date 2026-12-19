// W5a-SCHOOL: bot routes for Hero Camp (tb-school). One per lesson level, in camp order; each save fixture clears the lessons before it
// (the camp world chains them). Movement only (no `look`), so the goldens hold for Keys + Mouse and Two Hands alike.
import { go, jumpTo, longJumpTo, tripleTo, climbTo, swimTo, press, wait, until, checkpoint, defeat } from '../../gamebot/dsl.mjs';

const ORDER = ['a1', 'a2', 'a3', 'a4', 'a5', 'a6', 'a7', 'a8', 'a9', 'a10', 'a11'];
const before = (id) => ({ cleared: Object.fromEntries(ORDER.slice(0, ORDER.indexOf(id)).map((x) => [x, true])) });
const loop = [[-3, 6.4], [-5.6, 9], [-3, 11.6], [0, 9], [3, 6.4], [5.6, 9], [3, 11.6], [0, 13]];

export default {
  a1: { steps: [...loop.map(([x, z]) => go([x, 1, z], { tol: 0.6 })), until('var:Loop>=8'), wait(0.3), go({ type: 'goal_star' })], expect: { cleared: true } },
  a2: { save: before('a2'), steps: [go([0, 1, -4]), tripleTo([0, 1, 22], { from: 21 }), go([0, 1, 23]), tripleTo([0, 1, -3], { from: 21 }), until('var:Triples>=2'), wait(0.4), go([0, 1, 20.5]), go([0, 7, 29.8], { tol: 0.6 }), go({ type: 'goal_star' })], expect: { cleared: true } },
  'a2:star': { save: before('a2'), steps: [go([-6, 1, -1]), jumpTo([-6, 2, 2]), jumpTo({ pid: 'a2-star-step' })], expect: { stars: ['a2-star-step'] } },
  a3: { save: before('a3'), steps: [go([0, 1, -5]), longJumpTo([0, 1, 16], { from: 10.5 }), checkpoint(), go([0, 1, 24]), jumpTo([0, 5, 27.5]), go({ type: 'goal_star' })], expect: { cleared: true } },
  a4: { save: before('a4'), steps: [press('attack'), wait(.07), press('jump',{hold:48}), wait(.35), defeat({ group: 'Bots' }), until('var:Bots>=3'), go([0, 1, 9]), jumpTo([0, 1, 13]), jumpTo([0, 1, 19]), go({ type: 'goal_star' })], expect: { cleared: true } },
  a5: { save: before('a5'), steps: [...[-6,0,6].flatMap(x => [go([x,1.5,4], {tol:0.3}), wait(.2), press('jump',{frames:14}), press('crouch'), wait(.6)]), until('var:Pounds>=3'), wait(0.3), go({ type: 'goal_star' })], expect: { cleared: true } },
  a6: { save: before('a6'), steps: [climbTo([0, 5, 8.5]), go([0, 5, 9.6]), climbTo([0, 9, 12]), climbTo([0, 13, 15]), go({ type: 'goal_star' })], expect: { cleared: true } },
  a7: { save: before('a7'), steps: [swimTo({ pid: 'a7-shell-a' }), swimTo({ pid: 'a7-shell-b' }), swimTo({ pid: 'a7-shell-c' }), until('var:Shells>=3'), swimTo([0, 1, 18]), go({ type: 'goal_star' })], expect: { cleared: true } },
  a8: { save: before('a8'), steps: [go({ pid: 'a8-key-a' }, { tol: 0.3 }), wait(0.3), go([0, 1, 9]), go({ pid: 'a8-key-b' }, { tol: 0.3 }), wait(0.3), go([0, 1, 21]), go({ type: 'goal_star' })], expect: { cleared: true } },
  a9: { save: before('a9'), steps: [go([0, 1, -1]), defeat({ group: 'Targets' }), until('var:Targets>=3'), wait(0.3), go({ type: 'goal_star' })], expect: { cleared: true } },
  a10: { save: before('a10'), steps: [go({ type: 'goal_star' })], expect: { cleared: true } },
  a11: { save: before('a11'), steps: [go([0, 1, -5]), longJumpTo([0, 1, 16], { from: 10.5 }), checkpoint(), go([0, 1, 20]), jumpTo([0, 3.4, 23]), go([0, 3.4, 25]), climbTo([0, 8, 27]), go([0, 8, 31]), wait(0.4), go({ type: 'goal_star' })], expect: { cleared: true } },
};
