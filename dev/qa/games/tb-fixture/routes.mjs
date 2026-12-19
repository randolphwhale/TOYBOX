// W5a-INFRA: routes of the dev-only fixture game (src/games/_fixture). The example every game stream copies: one entry per level, a
// save fixture when the level needs earlier progress, closed-loop verbs, and what must hold at the end.
import { go, jumpTo, wait, checkpoint } from '../../gamebot/dsl.mjs';

export default {
  l1: { steps: [jumpTo({ pid: 'l1-star-step' }, { tol: 0.6 }), checkpoint(), go([0, 1, 8])], expect: { cleared: true, stars: ['l1-star-step'] } },
  'l1:coins': { save: { cleared: { l1: true }, stars: { l1: 1 } }, steps: [go([0, 1, -5.5], { tol: 0.4 }), jumpTo([0, 1, -1], { from: 4.2, tol: 0.8 })], expect: { pids: ['l1-coin-0', 'l1-coin-1', 'l1-coin-2'] } },
  l2: { save: { cleared: { l1: true }, stars: { l1: 2 } }, steps: [go([0, 1, -2], { tol: 0.5 }), wait(0.3), go([0, 1, 10])], expect: { cleared: true } },
  l3: { save: { cleared: { l1: true, l2: true }, stars: { l1: 2, l2: 1 } }, steps: [go({ pid: 'l3-star-left' }), go({ pid: 'l3-star-right' }), go([0, 1, 6])], expect: { cleared: true, stars: ['l3-star-left', 'l3-star-right'] } },
};
