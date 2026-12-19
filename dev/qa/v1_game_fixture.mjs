// V1-09 fixture: a small complete game as plain JSON (what the game editor will save): 1 world with a hub and 3 levels,
// an unlock rule chain (level 2 needs level 1 cleared; level 3 needs 4 stars), bonus stars and persistent coins ($pid),
// intro / outro pages, credits and 2 save slots. Used by dev/qa/v1_game.test.mjs (node) and dev/qa/v1_game.browser.mjs (puppeteer).
const part = (id, type, pos, o = {}) => ({ id, type, pos, rot: 0, yaw: o.yaw || 0, scale: o.scale || [1, 1, 1], props: o.props || {} });

function hub() {
  return { version: 1, name: 'Shelf Plaza', settings: { sky: 'sunset', killY: -30, timeLimit: 0 }, parts: [
    part('g', 'ground_slab', [0, 0, 0], { scale: [4, 1, 4] }),
    part('s', 'start', [0, 1, -8], { yaw: 0 }),
    part('d1', 'progress_door', [-8, 1, 6], { yaw: 180, props: { target: 'l1', color: 0x52c76a } }),
    part('d2', 'progress_door', [0, 1, 8], { yaw: 180, props: { target: 'l2', color: 0xff9a2e } }),
    part('d3', 'progress_door', [8, 1, 6], { yaw: 180, props: { target: 'l3', color: 0x4fb4ff } }),
    part('e1', 'entry_point', [-8, 1, 3], { yaw: 180, props: { name: 'from-l1' } }),
    part('b1', 'bonus_star', [12, 1, -10], { props: { $pid: 'hub-star', label: 'Plaza Star' } }),
    part('t1', 'tree', [-12, 1, -10]), part('t2', 'tree', [13, 1, 12]), part('f1', 'flowers', [-3, 1, -4]), part('f2', 'flowers', [4, 1, -3]),
  ] };
}
function course(name, sky, extra = []) {
  return { version: 1, name, settings: { sky, killY: -30, timeLimit: 0 }, parts: [
    part('g', 'ground_slab', [0, 0, 0], { scale: [2, 1, 3] }),
    part('s', 'start', [0, 1, -9], { yaw: 0 }),
    part('c1', 'coin', [0, 1.5, -5], { props: { $pid: 'c1' } }), part('c2', 'coin', [0, 1.5, -3], { props: { $pid: 'c2' } }), part('c3', 'coin', [0, 1.5, -1]),
    part('p1', 'disc_platform', [3, 2, 2]),
    part('goal', 'goal_star', [0, 1, 9]),
    ...extra,
  ] };
}

export function demoGameJSON() {
  return {
    format: 'toybox-game', v: 1, id: 'qa-demo-game', title: 'Shelf Quest', author: 'QA Stream',
    titleScreen: { bg: 'hub', logo: 'Shelf Quest', style: 'chunky', particles: 'stars', color: 0xffc61a, color2: 0xff5a7a },
    worlds: [{ id: 'w1', name: 'Sunny Shelf', hub: 'hub', levels: ['l1', 'l2', 'l3'], color: 0x52c76a }],
    levels: {
      hub: { name: 'Shelf Plaza', level: hub() },
      l1: { name: 'Pond Hop', level: course('Pond Hop', 'day', [part('bs', 'bonus_star', [3, 3, 2], { props: { $pid: 'l1-star', label: 'Disc Star' } })]) },
      l2: { name: 'Gear Climb', level: course('Gear Climb', 'sunset', [part('bs', 'bonus_star', [-3, 1, 4], { props: { label: 'Gear Star' } })]) },
      l3: { name: 'Sky Tower', level: course('Sky Tower', 'night') },
    },
    start: null,
    unlocks: [{ target: 'l2', needs: { cleared: 'l1' } }, { target: 'l3', needs: { stars: 4 } }],
    story: { intro: [{ text: 'Once upon a shelf, three doors stood shut.', who: 'Narrator' }, { text: 'Only a brave toy could open them all.' }], outro: [{ text: 'And the shelf was bright again.' }] },
    credits: { sections: [{ title: 'Level design', names: ['QA Stream'] }, { title: 'Testing', names: ['The Harness'] }] },
    saveSlots: 2,
  };
}
