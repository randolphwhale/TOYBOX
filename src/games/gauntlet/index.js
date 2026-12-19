import { LevelBuilder } from '../_shared/build.js';
import traces from './traces.js';
import { shelves } from './shelves.js';

export const meta = { id: 'tb-gauntlet', title: 'The Gauntlet Shelf' };

// Each digit shifts the next landing by one lane. Short bridges alternate with
// gaps marked by coin arcs. Two split gates divide the run into thirds.
export const routes = [
  '00110011221100110', '001221001221001210', '012321001232101210',
  '0012321012101232100', '0121012321010123210', '01233210123210123210',
  '012321012321012332100', '0123321012101232101210',
];
// Reconstruct editor-compatible absolute points at roughly 20 Hz. Each
// signed byte is an axis displacement from the previous point in 2 cm units.
function staffRun(id, course, start) {
  const [frames, encoded] = traces[id], bytes = atob(encoded);
  const cursor = [0, 50, start * 50], pts = [[0, 1, start]];
  for (let i = 0; i < bytes.length; i += 3) {
    for (let j = 0; j < 3; j++) {
      const d = bytes.charCodeAt(i + j);
      cursor[j] += d < 128 ? d : d - 256;
    }
    pts.push(cursor.map(v => v / 50));
  }
  return { course, dt: frames / 60 / (pts.length - 1), pts };
}
const materials = ['grass', 'wood', 'stone', 'ice', 'checker', 'neon'];
const trims = ['checker', 'metal', 'cloud', 'snow', 'paper', 'neon'];
const pathId = (s, n) => 's' + (s + 1) + 'c' + (n + 1);
const sideId = (s, n) => pathId(s, n) + 'b';
const flag = (s, n) => 'Gold_on_' + (s + 1) + '-' + (n + 1);

function course(s, n, remix, levels, cards) {
  const [, sky, , rows] = shelves[s];
  const [title, foe, trap, tip] = rows[n];
  const id = remix ? sideId(s, n) : pathId(s, n);
  const name = (remix ? 'B-side · ' : n === 7 ? 'Exam · ' : '') + title;
  const oneHit = remix && n === 3;
  const mirror = remix && n === 6;
  const route = routes[n], count = route.length;
  const bpm = 88 + s * 8 + n * 4, stride = 22;
  const Z = i => (i - Math.floor(count / 2)) * stride;
  const X = i => (mirror ? -1 : 1) * (+route[i] * (2.5 + s * 0.35));
  const Y = i => 1 + (s === 2 ? Math.min(i, count - 1 - i) * 0.85 : (s === 5 ? +route[i] * 0.65 : 0));
  const gold = Math.ceil((count - 1) * stride / 7.4 + n * 0.5 + s);
  const maker = Math.round(traces[id][0] * 1.08 * 100 / 60) / 100;
  const medals = { maker, gold, silver: Math.ceil(gold * 1.25), bronze: Math.ceil(gold * 1.7) };
  const L = new LevelBuilder(name, { sky: s === 5 && n % 2 ? 'nebula' : sky, killY: -9, bpm });
  const blurb = (oneHit ? 'No hits allowed. ' : mirror ? 'Left and right are reversed. ' : '') + tip;
  const start = Z(0), end = Z(count - 1);
  const gate = { course: name, width: 8 };
  L.start([0, 1, start]);
  L.setExt('ghosts', { staff: staffRun(id, name, start) });
  L.add('ch_start_gate', [0, 1, start + 4], { props: { ...gate, ...medals, clear: oneHit ? 'nohit' : 'reach', startOn: 'levelStart', countdown: false, ghost: 'best', retry: 'instant' } });
  L.add('ch_record_board', [-4.8, 1, start + 1], { yaw: 160, props: { course: name } });
  L.add('ch_ghost_lamp', [4.8, 1, start + 1], { props: { course: name } });
  L.sign(blurb + " Touch the lantern to switch ghosts. Mint is the staff run.", [3, 1, start + 1], { yaw: 180 });
  L.note('The start clock and the map use the same medal times. Move both targets together when lengthening this course.', [0, 2, start], { title: 'Timing' });
  L.note(tip + ' Leave room to land on both sides of each obstacle.', [X(1), Y(1) + 2, Z(1)], { title: 'Reading the route' });
  const pattern = ['x...', '.x..', '..x.', '...x'];
  for (let i = 0; i < count; i++) {
    const x = X(i), z = Z(i), y = Y(i), outer = i === 0 || i === count - 1;
    const split = i === Math.floor(count / 3) || i === Math.floor(2 * count / 3);
    // Sweeping arms and orbiting actors need a landing outside their full sweep.
    const broad = ['spin_bar', 'double_bar', 'laser_cross', 'spark_chain', 'giant_saw', 'gust_gate'].includes(trap) || foe === 'star_pulse_pylon';
    const half = outer ? 6.6 : split ? 5 : (broad ? 8.6 : 5.9) - (n + s) * 0.155;
    const gap = 1.35 + 0.13 * n + 0.1 * s;
    const side = (((i + n) % 2) ? 1 : -1) * (mirror ? -1 : 1);
    const style = s === 3 && (i % 3 || outer) ? 'snow' : materials[s];
    const block = (cx, cz, top, w, d, h, soil) => L.block('shape_block', cx, cz, top, w / 2, d / 2, h, { props: { style: soil } });
    block(x, z, y, half * 2, stride - gap, 1.3, style);
    if (i > 0) {
      const mid = (x + X(i - 1)) / 2, seam = z - stride / 2;
      const bridged = ![2, 5].includes(s) && (i % 4 > Math.floor(n / 3) || split);
      if (bridged) block(mid, seam, y, Math.max(3, half), gap, 0.5, trims[s]);
      else L.coinArc(X(i - 1), seam - 3, Y(i - 1), x, seam + 3, y, 3, 'arch-' + i + '-');
    }
    if (outer) continue;
    if (split) {
      L.add('ch_split_gate', [x, y, z], { props: gate });
      L.add('ch_beat_conductor', [x + side * 4.65, y, z - 4], { props: { bpm } });
      continue;
    }
    const [, actor, machine] = n === 7 ? rows[(i - 1) % rows.length] : [title, foe, trap];
    const enemy = (i + s) % 3 === 0;
    const position = x + side * (half - 2.45);
    if (enemy) L.add(actor, [position, y, z], { yaw: 180 });
    else {
      const props = ['beat_spikes', 'beat_gate', 'beat_flame'].includes(machine) ? { pattern: pattern[i % 4] } : {};
      if (machine === 'groove_saw' || machine === 'giant_saw') Object.assign(props, { length: 5, speed: 3 + n * 0.4 });
      L.add('ch_' + machine, [position, y, z], { props });
    }
    L.add('ch_gem', [position, y + 1.3, z + 4.8]);
    if (i % 3 === 1) {
      const h = 2 + i % 5;
      block(x + side * (half + 3.5), z, y + h, 2, 3, h + 6, trims[s]);
    }
  }
  const bonus = !remix && (n === 3 || n === 6);
  L.add('ch_goal_gate', [X(count - 1), Y(count - 1), end], { props: { ...gate, winLevel: true, ...(bonus ? { medalChannel: 'gold' } : {}) } });
  if (bonus) L.rule({ on: 'channelOn', channel: 'gold' }, { do: 'setGameFlag', flag: flag(s, n) }, { name: 'Gold opens the B-side' });
  levels[id] = L.level();
  cards[id] = { blurb, medals };
  return id;
}

export function buildGame({ makeGame }) {
  const levels = {}, cards = {}, unlocks = [];
  const worlds = shelves.map(([name, , color, rows], s) => {
    const ids = rows.map((_, n) => course(s, n, false, levels, cards));
    const nodes = {};
    ids.forEach((id, n) => { nodes[id] = [0.09 + (n < 4 ? n : 7 - n) * 0.2, n < 4 ? 0.23 : 0.76]; });
    for (const n of [3, 6]) {
      const id = course(s, n, true, levels, cards);
      unlocks.push({ target: id, needs: { flag: flag(s, n) } });
      ids.splice(ids.length - 1, 0, id);
      nodes[id] = [n === 3 ? 0.9 : 0.3, 0.5];
    }
    unlocks.push({ target: ids.at(-1), needs: { cleared: ids[6] } });
    return { id: 'shelf' + (s + 1), name, color, levels: ids, select: 'map', map: { style: 'flag', nodes }, chain: true };
  });
  const g = makeGame({ ...meta, author: 'Toybox', rev: 2, levels, worlds, unlocks, saveSlots: 3 });
  for (const [id, card] of Object.entries(cards)) Object.assign(g.levels[id], card);
  return g;
}
