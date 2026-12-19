// Wave 4K pack head (app chunk) of src/parts/kit_puzzle.js: rule vocabulary (registerTriggers / registerAction), editor panels /
// commands, Level Settings groups (src/editor/levelSettingsRegistry.js registerLevelSettingsGroup) and game templates
// (src/editor/game/templateRegistry.js registerGameTemplate) of the 'puzzle' kit. Keep it light: it is in the initial download.
// The body (src/parts/kit_puzzle.js) imports this file, so Node order is unchanged. Never import src/kits/** or the body from here.
//
// Also here (tiny, shared by the body, the template and the kit): the room-map compiler pzRoom({map, legend, at, ...}) -> parts.
// A map is rows of characters WITH the rim: '#' rim wall, 'E' the entrance gap, 'X' the exit gap; inside, PZ_LEGEND (below) or a
// per-room legend { char: [[type, props?, dir?], ...] } (dir 'N' | 'E' | 'S' | 'W' turns the piece; N = -Z of the room).
import { registerPanel } from '../../editor/panels/registry.js';
import { registerCommand } from '../../editor/tools/registry.js';
import { registerTriggers } from '../../logic/vocab.js';
import { registerAction } from '../../logic/actions.js';
import { registerLevelSettingsGroup } from '../../editor/levelSettingsRegistry.js';
import { registerLevelTemplate } from '../../editor/game/templateRegistry.js';

export const PZ_COLORS = { red: 0xff4d5a, blue: 0x4d8dff, green: 0x52d06a, yellow: 0xffc61a, purple: 0xa970ff, white: 0xfff6d8 };
export const PZ_COLOR_NAMES = ['red', 'blue', 'green', 'yellow', 'purple'];
export const PZ_DIRS = ['E', 'S', 'W', 'N']; // index = grid direction (0 +x, 1 +z, 2 -x, 3 -z, room local)
const DIR_YAW = { S: 0, E: 90, N: 180, W: 270 }; // piece yaw (deg) relative to the room that points its +Z toward that side

// ================================================================================================================ room maps
export const PZ_LEGEND = {
  '.': [], ' ': [],
  '#': [['pz_wall']], '=': [['pz_ledge']],
  B: [['pz_block']], C: [['pz_crate']], H: [['pz_heavy_block']], I: [['pz_ice_block']], m: [['pz_mirror_block', { angle: 45 }]], n: [['pz_mirror_block', { angle: 135 }]],
  g: [['pz_goal']], '*': [['pz_goal'], ['pz_crate']], '+': [['pz_goal'], ['pz_block']],
  o: [['pz_pit', { depth: 1 }]], O: [['pz_pit', { depth: 2 }]], '~': [['pz_ice_tile']],
  '^': [['pz_oneway_tile', null, 'N']], '>': [['pz_oneway_tile', null, 'E']], v: [['pz_oneway_tile', null, 'S']], '<': [['pz_oneway_tile', null, 'W']],
  P: [['pz_plate', { channel: 'A' }]], Q: [['pz_plate', { channel: 'B' }]], W: [['pz_scale_plate', { weight: 2, channel: 'A' }]],
  D: [['pz_gate', { channel: 'A' }]], d: [['pz_gate', { channel: 'B' }]],
  T: [['pz_teleport', { pair: 'A' }]], t: [['pz_teleport', { pair: 'B' }]],
  r: [['pz_color_switch', { color: 'red' }]], R: [['pz_color_gate', { color: 'red' }]], u: [['pz_color_switch', { color: 'blue' }]], U: [['pz_color_gate', { color: 'blue' }]],
  e: [['pz_emitter', { color: 'white' }, 'E']], '/': [['pz_mirror', { angle: 45 }]], '\\': [['pz_mirror', { angle: 135 }]], p: [['pz_prism']], x: [['pz_receiver', { channel: 'A' }]],
  f: [['pz_filter', { color: 'red' }]], k: [['pz_crank', { channel: 'A' }]], '?': [['pz_hint_stone']], z: [['pz_reset_button']],
  c: [['pz_conveyor', null, 'E']], y: [['pz_turntable', { turn: 'cw' }]],
};
const rotY = (x, z, a) => { const c = Math.cos(a), s = Math.sin(a); return [x * c + z * s, -x * s + z * c]; };
// spec: { map: [rows], legend?, at: [x, y, z] (floor centre), yaw (deg, multiple of 90), cell (2), name, par, id ('r1'), props: {room props} }
// -> { room, parts: [room, ...pieces], cols, rows, size: [w, d] (rim included) }
export function pzRoom(spec) {
  const rows = (spec.map || []).map((r) => String(r));
  const R = rows.length, Cn = Math.max(...rows.map((r) => r.length));
  const cols = Cn - 2, nrows = R - 2, c = +spec.cell || 2, yaw = +spec.yaw || 0, a = (yaw * Math.PI) / 180;
  const at = spec.at || [0, 1, 0], id = spec.id || 'pz';
  const L = { ...PZ_LEGEND, ...(spec.legend || {}) };
  let ent = null, ext = null;
  const side = (i, j) => (j === 0 ? ['N', i - 1] : j === R - 1 ? ['S', i - 1] : i === 0 ? ['W', j - 1] : ['E', j - 1]);
  for (let j = 0; j < R; j++) for (let i = 0; i < Cn; i++) {
    const ch = rows[j][i] || '#'; if (j > 0 && j < R - 1 && i > 0 && i < Cn - 1) continue;
    if (ch === 'E') ent = side(i, j); else if (ch === 'X') ext = side(i, j);
  }
  const room = { id: id, type: 'pz_room', pos: [at[0], at[1], at[2]], rot: 0, yaw, scale: [1, 1, 1],
    props: { name: spec.name || 'Puzzle Room', cols, rows: nrows, cell: c, par: spec.par ?? 0, entrance: ent ? ent[0] : 'none', entranceAt: ent ? ent[1] : -1, exit: ext ? ext[0] : 'none', exitAt: ext ? ext[1] : -1, ...(spec.props || {}) } };
  const parts = [room]; let n = 0;
  for (let j = 1; j < R - 1; j++) for (let i = 1; i < Cn - 1; i++) {
    const ch = rows[j][i] ?? '.'; const list = L[ch]; if (!list) continue;
    const lx = (i - 1 - (cols - 1) / 2) * c, lz = (j - 1 - (nrows - 1) / 2) * c; const [wx, wz] = rotY(lx, lz, a);
    for (const [type, props, dir] of list) {
      parts.push({ id: id + '_' + (n++), type, pos: [+(at[0] + wx).toFixed(3), at[1], +(at[2] + wz).toFixed(3)], rot: 0, yaw: (yaw + (dir ? DIR_YAW[dir] : 0)) % 360, scale: [1, 1, 1], props: { ...(props || {}) } });
    }
  }
  return { room, parts, cols, rows: nrows, size: [(cols + 1) * c, (nrows + 1) * c] };
}

// ================================================================================================================ rule vocabulary
const norm = (s) => String(s ?? '').trim();
(function installVocab() {
  try {
    registerTriggers({
      puzzleSolved: { fam: 'Puzzle', label: 'the puzzle room GROUP is solved', slots: ['group'] },
      puzzleUnderPar: { fam: 'Puzzle', label: 'the puzzle room GROUP is solved within par', slots: ['group'] },
      puzzleMove: { fam: 'Puzzle', label: 'a move is made in the puzzle room GROUP', slots: ['group'] },
      puzzleReset: { fam: 'Puzzle', label: 'the puzzle room GROUP is reset', slots: ['group'] },
    }, ['puzzleMove', 'puzzleReset']);
    const P = (X) => X?.ctx?.kits?.puzzle || null;
    registerAction('resetPuzzle', (X, a) => { P(X)?.reset?.(norm(a.value ?? a.room ?? '')); });
    registerAction('undoPuzzle', (X, a) => { P(X)?.undo?.(norm(a.value ?? a.room ?? '')); });
    registerAction('solvePuzzle', (X, a) => { P(X)?.forceSolve?.(norm(a.value ?? a.room ?? '')); });
  } catch (e) { /* vocab unavailable */ }
})();

// ================================================================================================================ editor (lazy: loads the kit)
const withKit = (fn) => import('../../kits/load.js').then((L) => L.ensureKits(['puzzle']).then(() => { const k = L.getKit('puzzle'); if (k) fn(k); })).catch((e) => console.warn('[puzzle] editor tools failed to load', e));
try {
  registerPanel({
    id: 'puzzle', title: 'Puzzle Rooms', icon: 'grid', dock: 'float', order: 74, keywords: 'puzzle sokoban push block crate mirror beam solver par doctor room grid undo',
    tip: 'Puzzle room tools: the solver / doctor (is the room solvable, and in how many moves: the par), snap pieces to the grid, the 12 sample rooms',
    build(el, ed) { const win = el.parentElement; if (win) { win.style.width = 'min(540px, 94vw)'; win.style.maxHeight = '86vh'; } el.textContent = 'Loading the puzzle tools...'; withKit((k) => { el.textContent = ''; try { k.editorPanel?.(el, ed); } catch (e) { console.error('[puzzle panel]', e); } }); },
    onShow(el) { el.__view?.render?.(); },
  });
  registerCommand({ id: 'puzzle.open', label: 'Open Puzzle Room tools (solver, par, sample rooms)', group: 'Build', icon: 'grid', keywords: 'puzzle sokoban solver par doctor', run: (ed) => ed?.ui?.openPanel?.('puzzle') });
  registerCommand({ id: 'puzzle.solve', label: 'Solve puzzle rooms (check solvable, find par)', group: 'Build', icon: 'grid', keywords: 'puzzle solver par bfs doctor', run: (ed) => { ed?.ui?.openPanel?.('puzzle'); } });
} catch (e) { /* editor registries unavailable (headless) */ }

try {
  registerLevelSettingsGroup({
    id: 'puzzle', title: 'Puzzle rooms', order: 120,
    when: (level) => (level?.parts || []).some((p) => String(p?.type || '').startsWith('pz_')) || !!level?.ext?.puzzle,
    build(c) {
      const e = (c.level.ext?.puzzle && typeof c.level.ext.puzzle === 'object') ? c.level.ext.puzzle : {};
      const set = (k, v, label) => { const nx = { ...e, [k]: v }; for (const x of Object.keys(nx)) if (nx[x] === undefined) delete nx[x]; c.setExt('puzzle', Object.keys(nx).length ? nx : undefined, label); };
      const out = [];
      const chk = (label, key, def, tip) => { const i = document.createElement('input'); i.type = 'checkbox'; i.checked = e[key] ?? def; i.onchange = () => set(key, i.checked === def ? undefined : i.checked, label); const l = document.createElement('label'); l.title = tip; l.append(i, document.createTextNode(' ' + label)); out.push(c.row ? c.row(l) : l); };
      chk('Move counter and par on screen', 'hud', true, 'Shows Moves / Par, stars and the undo / reset keys while the hero is in a puzzle room');
      chk('Undo and reset keys', 'undo', true, 'Swap key: undo the last move; hold it: reset the room. Off = only Reset Buttons reset');
      chk('Hint stones may show the next move', 'hints', true, 'A Hint Stone runs the solver and points at the next best move');
      return out;
    },
  });
} catch (e) { /* editor registries unavailable */ }

// ================================================================================================================ level template
const TEMPLATE_MAP = ['###X###', '#.....#', '#.C.g.#', '#..#..#', '#.g.C.#', '#.....#', '###E###'];
try {
  registerLevelTemplate({
    id: 'puzzle_room', label: 'Puzzle room', icon: 'grid', blurb: 'A sokoban room with a move counter, par, undo and a locked exit',
    build(o = {}) {
      const parts = [
        { id: 'g0', type: 'ground_slab', pos: [0, 0, 0], rot: 0, yaw: 0, scale: [3, 1, 4], props: {} },
        { id: 's0', type: 'start', pos: [0, 1, 13], rot: 0, yaw: 180, scale: [1, 1, 1], props: {} },
      ];
      const R = pzRoom({ map: TEMPLATE_MAP, at: [0, 1.25, 0], id: 'pr', name: 'First Room', par: 4 }); // par proven by the solver (dev/qa/k3_puzzle.mjs)
      parts.push(...R.parts);
      parts.push({ id: 'gs', type: 'goal_star', pos: [0, 1, -12], rot: 0, yaw: 0, scale: [1, 1, 1], props: {} });
      parts.push({ id: 'sg', type: 'signpost', pos: [3.5, 1, 10], rot: 0, yaw: 180, scale: [1, 1, 1], props: { text: 'Push both crates onto the glowing goals. {swap} undoes a move.' } });
      return { version: 1, name: o.name || 'Puzzle Room', settings: { sky: o.sky || 'day', killY: -30, timeLimit: 0 }, parts };
    },
  });
} catch (e) { /* template registry unavailable */ }
