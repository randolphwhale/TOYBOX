// W5a-INFRA: the 3-level fixture game (dev only: never listed in BUILTIN_GAMES, never reached by the build). Used by the g_* checkers
// (dev/qa/g_*.mjs) and dev/qa/games/tb-fixture/routes.mjs to prove the authoring rules, the route DSL and golden replays end to end.
// It follows every built-in game rule: plain level JSON from the builder library, authored $pids, named groups / rules / paths, 2+ notes.
import { LevelBuilder } from '../_shared/build.js';

export const meta = { id: 'tb-fixture', title: 'Fixture Shelf', dev: true };

// level 1: a straight run with a coin arc and a bonus star on a step
function l1() {
  const L = new LevelBuilder('First Steps', { sky: 'day' });
  L.add('ground_slab', [0, 0, 0], { scale: [1.25, 1, 2.5] });
  L.start([0, 1, -8]);
  L.sign('Walk to the star. Press {jump} to hop.', [3, 1, -7], { yaw: 180 });
  L.coinArc(0, -4, 1, 0, 0, 1, 3, 'l1-coin-');
  L.block('grass_block', 4, 2, 2, 2, 2);
  L.star('l1-star-step', 'Step Star', [4, 2, 2]);
  L.goal([0, 1, 8]);
  L.note('The coins carry authored $pids (l1-coin-0..2), so a game remembers them.', [0, 2.5, -2], { title: 'Persistent coins' });
  L.note('The bonus star sits on a 1 m step: one hop from the path.', [4, 3, 2], { title: 'Star on a step' });
  return L.level();
}
// level 2: a gap closed by a hidden bridge that a rule shows when the hero enters a zone
function l2() {
  const L = new LevelBuilder('Gap Bridge', { sky: 'sunset' });
  L.block('grass_block', 0, -4, 1, 6, 8);
  L.start([0, 1, -7]);
  L.block('grass_block', 0, 9, 1, 6, 6);
  L.goal([0, 1, 10]);
  L.block('block', 0, 3, 1, 4, 6, 1, { hidden: true, group: 'bridge' });
  L.zone('near-gap', [0, 1, -2], [6, 3, 2]);
  L.rule({ on: 'enter', zone: 'near-gap' }, { do: 'appear', group: 'bridge' }, { name: 'Show the bridge' });
  L.note('The bridge block starts hidden ($hidden) and is in the group "bridge".', [0, 2, 3], { title: 'Hidden bridge' });
  L.note('Rule "Show the bridge": entering the zone near-gap makes the group appear.', [0, 2, -2], { title: 'Zone rule' });
  return L.level();
}
// level 3: a small finale with two stars
function l3() {
  const L = new LevelBuilder('Star Steps', { sky: 'night' });
  L.add('ground_slab', [0, 0, 0], { scale: [1.5, 1, 2] });
  L.start([0, 1, -6]);
  L.star('l3-star-left', 'Left Star', [-4, 1, 0]);
  L.star('l3-star-right', 'Right Star', [4, 1, 0]);
  L.goal([0, 1, 6]);
  L.note('Two stars left and right of the path: an easy 100 % for the full-run check.', [0, 2, 0], { title: 'Two stars' });
  L.note('The goal is straight ahead of the Start: the route is a single go().', [0, 2, 5], { title: 'Goal' });
  return L.level();
}

export function buildGame({ makeGame }) {
  return makeGame({
    id: 'tb-fixture', title: 'Fixture Shelf', author: 'Toybox QA', rev: 1,
    levels: { l1: l1(), l2: l2(), l3: l3() },
    worlds: [{ id: 'w1', name: 'Fixture World', levels: ['l1', 'l2', 'l3'], select: 'order', chain: true }],
    unlocks: [{ target: 'l3', needs: { stars: 3 } }],
    credits: { sections: [{ title: 'Built by', names: ['W5a-INFRA'] }] },
    saveSlots: 3,
  });
}
