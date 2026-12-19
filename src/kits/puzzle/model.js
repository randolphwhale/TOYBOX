// k3_puzzle grid model: ONE rule book for the runtime (src/kits/puzzle/runtime.js) and the solver / doctor (./solver.js), so the
// par the editor reports is exactly what the player can do. Pure data (no three.js, no DOM): deterministic, cheap to clone.
//
// Room R (static, from the level parts): cols x rows cells of `cell` metres, levels of H = 0.8 * cell metres. Cell index
// idx = j * cols + i; grid direction d: 0 +x (E), 1 +z (S), 2 -x (W), 3 -z (N), all in the room's local frame.
//   cell = { floor (int level: 0, ledge +n, pit -depth), wall, fixed: null | {kind: 'emitter'|'mirror'|'prism'|'filter'|'receiver'|
//            'crank'|'hint', ...}, tile: null | {kind: 'ice'|'oneway'|'conveyor'|'turn'|'goal'|'plate'|'scale'|'switch'|'cgate'|'gate'|
//            'teleport'|'reset', ...} }
// State S (dynamic, what undo restores): { blocks: [{pid, kind, i, j, z, ang}], colors: {red: bool, ...}, mirrors: {idx: 0|1} }
//   kind: block (push + pull), crate (push only), heavy (push only, weight 2), ice (slides until it hits something), mirror (push +
//   rotate, reflects beams). ang (mirror blocks): 0 = '/', 1 = '\'. Blocks always rest: a column is floor + a contiguous stack.
// Rules (also the player-facing help in kit_puzzle.js):
//   push   the hero pushes the block in front of him at his own level; everything stacked on it rides along. It moves one cell,
//          drops onto whatever is lower (a stack, the floor, into a pit: a block in a pit fills it), then keeps going while it is
//          an ice block or sits on an ice tile; a turntable turns it 90 degrees and sends it one cell on; a teleport pad sends it to
//          its partner pad (if that pad is free). Walls, fixed pieces, closed gates, taller columns and the grid edge stop it.
//   pull   (plain and mirror-less blocks only) the hero backs off one cell and the block follows onto his cell.
//   one-way tiles are crossed in their arrow direction only (blocks and the hero alike).
//   after every move (a turn): each conveyor moves the stack on it one cell (once per turn), then gates, beams, plates settle.
//   colour switch: toggled each time the hero steps on it or a block comes to rest on it; colour gates of that colour flip.
//   gates (pz_gate): open while their channel is on: a channel is on when every plate / scale / receiver on it is satisfied.
//   a gate (or colour gate) with something in it cannot close on it (jammed open).
//   beams: from each emitter, straight along the grid at the emitter's floor level; mirrors reflect, prisms split left + right,
//   filters recolour, receivers absorb (lit when the colour matches); blocks, walls, ledges and closed gates stop them.
export const DX = [1, 0, -1, 0], DZ = [0, 1, 0, -1];
export const DIR_NAMES = ['E', 'S', 'W', 'N'];
export const WEIGHT = { block: 1, crate: 1, heavy: 2, ice: 1, mirror: 1 };
export const PULLABLE = { block: true };
export const BLOCK_TYPES = { pz_block: 'block', pz_crate: 'crate', pz_heavy_block: 'heavy', pz_ice_block: 'ice', pz_mirror_block: 'mirror' };
export const BLOCK_KINDS = Object.values(BLOCK_TYPES);
const TAU = Math.PI * 2;
const rotY = (x, z, a) => { const c = Math.cos(a), s = Math.sin(a); return [x * c + z * s, -x * s + z * c]; };
const partYaw = (p) => ((+p.rot || 0) * Math.PI) / 2 + ((+p.yaw || 0) * Math.PI) / 180;
const num = (v, d) => (v === '' || v == null || !Number.isFinite(+v) ? d : +v);
const quarter = (a) => ((Math.round(a / (Math.PI / 2)) % 4) + 4) % 4; // radians -> 0..3 quarter turns
// a piece facing its local +Z with relative yaw q quarter turns points along grid dir: q0 -> S(1), q1 -> E(0), q2 -> N(3), q3 -> W(2)
const DIR_OF_Q = [1, 0, 3, 2];
export const roomDefaults = { cols: 6, rows: 6, cell: 2 };

// ------------------------------------------------------------------------------------------------ static room from the level
export function roomGeom(part) {
  const pr = part?.props || {};
  const cols = Math.max(1, Math.min(24, Math.round(num(pr.cols, roomDefaults.cols)))), rows = Math.max(1, Math.min(24, Math.round(num(pr.rows, roomDefaults.rows))));
  const cell = Math.max(1.5, Math.min(4, num(pr.cell, roomDefaults.cell)));
  const p = Array.isArray(part.pos) ? part.pos : [0, 0, 0];
  return { cols, rows, cell, H: cell * 0.8, x: +p[0] || 0, y: +p[1] || 0, z: +p[2] || 0, yaw: partYaw(part) };
}
// world <-> room local (metres) and cells
export function toLocalXZ(G, x, z) { return rotY(x - G.x, z - G.z, -G.yaw); }
export function cellCentre(G, i, j) { return [(i - (G.cols - 1) / 2) * G.cell, (j - (G.rows - 1) / 2) * G.cell]; }
export function cellWorld(G, i, j) { const [lx, lz] = cellCentre(G, i, j); const [wx, wz] = rotY(lx, lz, G.yaw); return [G.x + wx, G.z + wz]; }
export function cellOf(G, x, z) { const [lx, lz] = toLocalXZ(G, x, z); return [Math.round(lx / G.cell + (G.cols - 1) / 2), Math.round(lz / G.cell + (G.rows - 1) / 2), lx, lz]; }
export const inGrid = (R, i, j) => i >= 0 && j >= 0 && i < R.cols && j < R.rows;
// does a world point belong to this room (grid + a margin, height band)
export function contains(G, x, y, z, pad = 0.45) {
  const [lx, lz] = toLocalXZ(G, x, z); const hx = (G.cols * G.cell) / 2 + pad * G.cell, hz = (G.rows * G.cell) / 2 + pad * G.cell;
  return Math.abs(lx) <= hx && Math.abs(lz) <= hz && y >= G.y - 4 * G.H - 0.5 && y <= G.y + 5 * G.H;
}
export const isPuzzlePiece = (t) => typeof t === 'string' && t.startsWith('pz_') && t !== 'pz_room' && t !== 'pz_scoreboard' && t !== 'pz_reward';
// rooms of a level, each with its pieces (a piece goes to the smallest room that contains it; loose pieces are reported)
export function levelRooms(level, getDef) {
  const parts = Array.isArray(level?.parts) ? level.parts : [];
  const base = (t) => getDef?.(t)?.puzzleBase || t;
  const rooms = parts.filter((p) => base(p?.type) === 'pz_room').map((p) => ({ part: p, G: roomGeom(p), pieces: [] }));
  const loose = [];
  for (const p of parts) {
    if (!isPuzzlePiece(base(p?.type))) continue;
    const q = Array.isArray(p.pos) ? p.pos : [0, 0, 0]; let best = null, bv = Infinity;
    for (const r of rooms) if (contains(r.G, +q[0] || 0, +q[1] || 0, +q[2] || 0)) { const v = r.G.cols * r.G.rows; if (v < bv) { bv = v; best = r; } }
    if (best) best.pieces.push(p); else loose.push(p);
  }
  return { rooms: rooms.map((r) => buildRoom(r.part, r.pieces, getDef)), loose };
}
const SIDE_DIR = { E: 0, S: 1, W: 2, N: 3 };
// door cell (inside the grid, next to the gap) for a side + index
export function doorCell(R, side, at) {
  const d = SIDE_DIR[side]; if (d == null) return null;
  const along = d === 0 || d === 2 ? R.rows : R.cols; const k = at == null || at < 0 || at >= along ? Math.floor((along - 1) / 2) : Math.round(at);
  if (d === 0) return { i: R.cols - 1, j: k, d }; if (d === 2) return { i: 0, j: k, d }; if (d === 1) return { i: k, j: R.rows - 1, d }; return { i: k, j: 0, d };
}
export function buildRoom(roomPart, pieces, getDef) {
  const G = roomGeom(roomPart); const pr = roomPart.props || {};
  const R = { id: String(roomPart.id ?? 'room'), name: String(pr.name || 'Puzzle Room'), ...G, part: roomPart,
    par: Math.max(0, Math.round(num(pr.par, 0))), jump: !!pr.jump, solve: String(pr.solve || 'auto'), solveChannel: String(pr.solveChannel || 'A'),
    entrance: String(pr.entrance || 'S'), entranceAt: num(pr.entranceAt, -1), exit: String(pr.exit || 'N'), exitAt: num(pr.exitAt, -1),
    cells: [], pads: {}, issues: [], pieceIds: [] };
  const N = R.cols * R.rows; for (let k = 0; k < N; k++) R.cells.push({ floor: 0, wall: false, fixed: null, tile: null });
  const base = (t) => getDef?.(t)?.puzzleBase || t;
  const S = { blocks: [], colors: {}, mirrors: {} };
  const placed = [];
  for (const p of pieces) {
    const t = base(p.type); const q = Array.isArray(p.pos) ? p.pos : [0, 0, 0]; const pp = p.props || {};
    const [i, j] = cellOf(G, +q[0] || 0, +q[2] || 0);
    if (!inGrid(R, i, j)) { R.issues.push({ sev: 'warn', code: 'outside', ids: [p.id], text: `${t} sits on the room's rim, outside the grid` }); continue; }
    const idx = j * R.cols + i, c = R.cells[idx]; const pid = String(p.id ?? (t + idx));
    const rel = quarter(partYaw(p) - G.yaw), dir = DIR_OF_Q[rel];
    R.pieceIds.push(pid);
    if (BLOCK_TYPES[t]) { const kind = BLOCK_TYPES[t]; placed.push({ pid, kind, i, j, y: +q[1] || 0, ang: kind === 'mirror' ? (((+pp.angle === 135 ? 1 : 0) + rel) % 2) : 0 }); continue; }
    const fixed = (kind, extra) => { if (c.fixed || c.wall) R.issues.push({ sev: 'warn', code: 'stacked', ids: [p.id], text: `Two fixed pieces share cell ${i + 1},${j + 1}` }); c.fixed = { kind, pid, ...extra }; };
    const tile = (kind, extra) => { if (c.tile) R.issues.push({ sev: 'warn', code: 'stacked', ids: [p.id], text: `Two floor tiles share cell ${i + 1},${j + 1} (${c.tile.kind} + ${kind}): only the last one counts` }); c.tile = { kind, pid, ...extra }; };
    switch (t) {
      case 'pz_wall': c.wall = true; c.wallPid = pid; break;
      case 'pz_ledge': c.floor = Math.max(1, Math.min(3, Math.round(num(pp.height, 1)))); c.ledgePid = pid; break;
      case 'pz_pit': c.floor = -Math.max(1, Math.min(3, Math.round(num(pp.depth, 1)))); c.pitPid = pid; break;
      case 'pz_ice_tile': tile('ice'); break;
      case 'pz_oneway_tile': tile('oneway', { dir }); break;
      case 'pz_conveyor': tile('conveyor', { dir }); break;
      case 'pz_turntable': tile('turn', { cw: pp.turn !== 'ccw' }); break;
      case 'pz_goal': tile('goal', { accepts: String(pp.accepts || 'any') }); break;
      case 'pz_plate': tile('plate', { channel: String(pp.channel || 'A'), weight: Math.max(1, Math.round(num(pp.weight, 1))), hero: pp.hero !== false }); break;
      case 'pz_scale_plate': tile('scale', { channel: String(pp.channel || 'A'), weight: Math.max(1, Math.round(num(pp.weight, 2))) }); break;
      case 'pz_color_switch': tile('switch', { color: String(pp.color || 'red') }); S.colors[String(pp.color || 'red')] = !!S.colors[String(pp.color || 'red')]; break;
      case 'pz_color_gate': tile('cgate', { color: String(pp.color || 'red'), inverted: !!pp.inverted }); S.colors[String(pp.color || 'red')] = !!S.colors[String(pp.color || 'red')]; break;
      case 'pz_gate': tile('gate', { channel: String(pp.channel || 'A'), inverted: !!pp.inverted }); break;
      case 'pz_teleport': { const pair = String(pp.pair || 'A'); tile('teleport', { pair }); (R.pads[pair] ||= []).push(idx); break; }
      case 'pz_reset_button': tile('reset'); break;
      case 'pz_emitter': fixed('emitter', { dir, color: String(pp.color || 'white') }); break;
      case 'pz_mirror': fixed('mirror', { channel: String(pp.channel || '') }); S.mirrors[idx] = ((+pp.angle === 135 ? 1 : 0) + rel) % 2; break;
      case 'pz_prism': fixed('prism'); break;
      case 'pz_filter': fixed('filter', { color: String(pp.color || 'red') }); break;
      case 'pz_receiver': fixed('receiver', { channel: String(pp.channel || 'A'), color: String(pp.color || 'any') }); break;
      case 'pz_crank': fixed('crank', { channel: String(pp.channel || 'A') }); break;
      case 'pz_hint_stone': fixed('hint'); break;
      default: break; // scoreboard / reward: decoration that reads the room
    }
  }
  // blocks settle: per cell, bottom-up by their placed height
  placed.sort((a, b) => a.y - b.y || (a.pid < b.pid ? -1 : 1));
  const cnt = new Map();
  for (const b of placed) {
    const idx = b.j * R.cols + b.i, c = R.cells[idx];
    if (c.wall || c.fixed) { R.issues.push({ sev: 'error', code: 'blocked', ids: [b.pid], text: `A block sits inside a wall or fixed piece (cell ${b.i + 1},${b.j + 1})` }); continue; }
    const k = cnt.get(idx) || 0; cnt.set(idx, k + 1);
    S.blocks.push({ pid: b.pid, kind: b.kind, i: b.i, j: b.j, z: c.floor + k, ang: b.ang });
  }
  for (const [pair, list] of Object.entries(R.pads)) if (list.length < 2) R.issues.push({ sev: 'warn', code: 'pad', text: `Teleport pair ${pair} has only one pad` });
  R.init = S;
  const ent = doorCell(R, R.entrance, R.entranceAt); R.start = ent ? ent.j * R.cols + ent.i : Math.floor(R.rows - 1) * R.cols + Math.floor((R.cols - 1) / 2);
  R.solveKind = solveKindOf(R);
  return R;
}
function solveKindOf(R) {
  const has = (k) => R.cells.some((c) => c.tile?.kind === k || c.fixed?.kind === k);
  if (R.solve !== 'auto') return R.solve;
  if (has('goal')) return 'goals'; if (has('receiver')) return 'beams'; if (has('plate') || has('scale')) return 'plates'; return 'none';
}

// ------------------------------------------------------------------------------------------------ state helpers
export const cloneState = (S) => ({ blocks: S.blocks.map((b) => ({ ...b })), colors: { ...S.colors }, mirrors: { ...S.mirrors } });
export function stateKey(S) {
  const b = S.blocks.map((x) => x.kind[0] + x.i + ',' + x.j + ',' + x.z + (x.kind === 'mirror' ? '/' + x.ang : '')).sort().join(';');
  const c = Object.keys(S.colors).sort().map((k) => (S.colors[k] ? 1 : 0)).join('');
  const m = Object.keys(S.mirrors).sort().map((k) => S.mirrors[k]).join('');
  return b + '|' + c + '|' + m;
}
// exact identity (undo checks): per-piece, not interchangeable
export const exactKey = (S) => S.blocks.map((x) => x.pid + ':' + x.i + ',' + x.j + ',' + x.z + ',' + x.ang).sort().join(';') + '|' + JSON.stringify(S.colors) + '|' + JSON.stringify(S.mirrors);
export function columns(R, S) {
  const col = new Array(R.cols * R.rows); for (const b of S.blocks) { const k = b.j * R.cols + b.i; (col[k] ||= []).push(b); }
  for (const a of col) if (a) a.sort((x, y) => x.z - y.z);
  return col;
}
export const topOf = (R, col, idx) => R.cells[idx].floor + (col[idx]?.length || 0);
export const blockAt = (col, idx, z) => (col[idx] || []).find((b) => b.z === z) || null;
const rot = (d, cw) => (d + (cw ? 1 : 3)) % 4;
export const weightOf = (col, idx) => (col[idx] || []).reduce((s, b) => s + (WEIGHT[b.kind] || 1), 0);

// gates: open per cell (closed = blocks anything). D (derived) carries channels from the last evaluation
function gateOpen(R, S, D, idx, col, heroIdx) {
  const t = R.cells[idx].tile; if (!t) return true;
  if (t.kind === 'gate') { const want = !!D?.channels?.[t.channel] !== t.inverted; return want || !!col?.[idx]?.length || idx === heroIdx; }
  if (t.kind === 'cgate') { const up = !S.colors[t.color] !== t.inverted; return !up || !!col?.[idx]?.length || idx === heroIdx; }
  return true;
}
export function gateIsOpen(R, S, D, idx) { return D?.open ? D.open[idx] !== false : gateOpen(R, S, D, idx, null, -1); }
const solidCell = (c) => c.wall || !!c.fixed;
// can something moving along d leave `from` and enter `to` (static + gates; heights are the caller's)
function crossOk(R, S, D, from, to, d) {
  const a = R.cells[from], b = R.cells[to];
  if (solidCell(b)) return false;
  if (a.tile?.kind === 'oneway' && a.tile.dir !== d) return false;
  if (b.tile?.kind === 'oneway' && b.tile.dir !== d) return false;
  if (D?.open && D.open[to] === false) return false;
  return true;
}
const partnerPad = (R, idx) => { const t = R.cells[idx].tile; if (t?.kind !== 'teleport') return -1; const list = R.pads[t.pair] || []; if (list.length < 2) return -1; const k = list.indexOf(idx); return list[(k + 1) % list.length]; };

// move the stack whose bottom is at level z in cell (i, j) along d. Mutates S. o: {heroIdx, noSlide, maxSteps}
// returns null when it cannot move at all, else { pids, path: [{i, j, z, k: 'slide'|'fall'|'tele'|'turn'}], toggled: [colors] }
export function shiftStack(R, S, D, i, j, z, d, o = {}) {
  let col = columns(R, S); let idx = j * R.cols + i;
  const stack = (col[idx] || []).filter((b) => b.z >= z); if (!stack.length) return null;
  const bottom = stack[0]; const pids = stack.map((b) => b.pid);
  const path = []; const toggled = [];
  let cur = { i, j, z }, dir = d, steps = 0, teled = false;
  const maxSteps = o.maxSteps ?? 64;
  while (steps < maxSteps) {
    const ni = cur.i + DX[dir], nj = cur.j + DZ[dir]; if (!inGrid(R, ni, nj)) break;
    const from = cur.j * R.cols + cur.i, to = nj * R.cols + ni;
    if (!crossOk(R, S, D, from, to, dir)) break;
    if (to === o.heroIdx) break;
    const t = topOf(R, col, to); if (t > cur.z) break;
    for (const b of stack) { b.z = t + (b.z - cur.z); b.i = ni; b.j = nj; }
    steps++; teled = false;
    path.push({ i: ni, j: nj, z: t, k: t < cur.z ? 'fall' : 'slide' });
    cur = { i: ni, j: nj, z: t }; col = columns(R, S);
    const cell = R.cells[to], tile = cell.tile, onFloor = t === cell.floor;
    if (o.noSlide) { teled = landTeleport(); break; }
    if (onFloor && tile?.kind === 'teleport') { if (landTeleport()) { if (bottom.kind !== 'ice') break; continue; } }
    if (onFloor && tile?.kind === 'turn') { dir = rot(dir, tile.cw); path[path.length - 1].k = 'turn'; continue; } // one more cell, turned
    if (bottom.kind === 'ice' || (onFloor && tile?.kind === 'ice')) continue;
    break;
  }
  if (!steps) return null;
  // a block coming to rest on a colour switch toggles it
  const rest = R.cells[cur.j * R.cols + cur.i];
  if (rest.tile?.kind === 'switch' && cur.z === rest.floor) { S.colors[rest.tile.color] = !S.colors[rest.tile.color]; toggled.push(rest.tile.color); }
  return { pids, path, toggled };
  function landTeleport() {
    const here = cur.j * R.cols + cur.i, cell = R.cells[here]; if (cell.tile?.kind !== 'teleport' || cur.z !== cell.floor || teled) return false;
    const p = partnerPad(R, here); if (p < 0 || p === o.heroIdx) return false;
    if (topOf(R, col, p) !== R.cells[p].floor) return false;
    const pi = p % R.cols, pj = (p / R.cols) | 0, pz = R.cells[p].floor;
    for (const b of stack) { b.z = pz + (b.z - cur.z); b.i = pi; b.j = pj; }
    path.push({ i: pi, j: pj, z: pz, k: 'tele' }); cur = { i: pi, j: pj, z: pz }; col = columns(R, S); teled = true; return true;
  }
}

// ------------------------------------------------------------------------------------------------ moves
// hero: { idx, level } (runtime: the hero's cell + level; solver: a region cell, level = its top)
// push: the block in front at the hero's level. Returns a move record or null.
export function tryPush(R, S, D, hero, d) {
  const i = hero.idx % R.cols, j = (hero.idx / R.cols) | 0, ni = i + DX[d], nj = j + DZ[d]; if (!inGrid(R, ni, nj)) return null;
  const n = nj * R.cols + ni; const col = columns(R, S); const b = blockAt(col, n, hero.level); if (!b) return null;
  const a = R.cells[hero.idx]; if (a.tile?.kind === 'oneway' && a.tile.dir !== d) return null;
  const S2 = cloneState(S); const r = shiftStack(R, S2, D, ni, nj, hero.level, d, { heroIdx: hero.idx });
  if (!r) return null;
  return { kind: 'push', d, block: b.pid, heavy: (col[n] || []).some((x) => x.z >= hero.level && x.kind === 'heavy'), S: S2, anim: [r], heroTo: n, toggled: r.toggled };
}
export function canHeroEnter(R, S, D, col, from, to, d, level) {
  if (!crossOk(R, S, D, from, to, d)) return false;
  const t = topOf(R, col, to); if (t < 0) return false;
  return t <= level + (R.jump ? 1 : 0);
}
export function tryPull(R, S, D, hero, d) {
  const i = hero.idx % R.cols, j = (hero.idx / R.cols) | 0, ni = i + DX[d], nj = j + DZ[d], bi = i - DX[d], bj = j - DZ[d];
  if (!inGrid(R, ni, nj) || !inGrid(R, bi, bj)) return null;
  const n = nj * R.cols + ni, back = bj * R.cols + bi; const col = columns(R, S); const b = blockAt(col, n, hero.level);
  if (!b || !PULLABLE[b.kind]) return null;
  const od = (d + 2) % 4;
  if (!crossOk(R, S, D, hero.idx, back, od) || topOf(R, col, back) !== hero.level) return null;
  const S2 = cloneState(S); const r = shiftStack(R, S2, D, ni, nj, hero.level, od, { noSlide: true, heroIdx: back });
  if (!r) return null;
  return { kind: 'pull', d, block: b.pid, S: S2, anim: [r], heroTo: back, toggled: r.toggled };
}
// rotate the mirror (fixed mirror or mirror block at the hero's level) in the adjacent cell
export function tryRotate(R, S, D, hero, d) {
  const i = hero.idx % R.cols, j = (hero.idx / R.cols) | 0, ni = i + DX[d], nj = j + DZ[d]; if (!inGrid(R, ni, nj)) return null;
  const n = nj * R.cols + ni; const c = R.cells[n];
  if (c.fixed?.kind === 'mirror') { const S2 = cloneState(S); S2.mirrors[n] = S2.mirrors[n] ? 0 : 1; return { kind: 'rotate', d, cell: n, S: S2, anim: [], heroTo: hero.idx, toggled: [] }; }
  if (c.fixed?.kind === 'crank') {
    const S2 = cloneState(S); let any = false;
    R.cells.forEach((x, k) => { if (x.fixed?.kind === 'mirror' && x.fixed.channel === c.fixed.channel) { S2.mirrors[k] = S2.mirrors[k] ? 0 : 1; any = true; } });
    return any ? { kind: 'crank', d, cell: n, S: S2, anim: [], heroTo: hero.idx, toggled: [] } : null;
  }
  const col = columns(R, S); const b = blockAt(col, n, hero.level);
  if (b?.kind === 'mirror') { const S2 = cloneState(S); const bb = S2.blocks.find((x) => x.pid === b.pid); bb.ang = bb.ang ? 0 : 1; return { kind: 'rotate', d, block: b.pid, S: S2, anim: [], heroTo: hero.idx, toggled: [] }; }
  return null;
}
// the hero steps onto a colour switch: a move
export function stepSwitch(R, S, idx) {
  const t = R.cells[idx].tile; if (t?.kind !== 'switch') return null;
  const S2 = cloneState(S); S2.colors[t.color] = !S2.colors[t.color];
  return { kind: 'switch', cell: idx, S: S2, anim: [], heroTo: idx, toggled: [t.color] };
}
// after every move: conveyors (each moves its stack one cell, once per turn), in cell order. Mutates S; returns anim records
export function endTurn(R, S, D, heroIdx = -1) {
  const anim = []; const moved = new Set();
  for (let k = 0; k < R.cells.length; k++) {
    const t = R.cells[k].tile; if (t?.kind !== 'conveyor') continue;
    const col = columns(R, S); const stack = col[k]; if (!stack?.length) continue;
    const bot = stack[0]; if (moved.has(bot.pid) || bot.z !== R.cells[k].floor) continue;
    const r = shiftStack(R, S, D, k % R.cols, (k / R.cols) | 0, bot.z, t.dir, { heroIdx });
    if (r) { r.conveyor = true; anim.push(r); for (const p of r.pids) moved.add(p); }
  }
  return anim;
}

// ------------------------------------------------------------------------------------------------ evaluation
// D = { open: [bool per cell], channels: {ch: bool}, beams: [{a: [x, z], b: [x, z], color}], lit: Set(idx), goals, covered,
//       plates: {idx: bool}, solved, reasons }   (x / z in cell units: cell (i, j) centre is (i, j))
// hero (runtime only): { idx, level } stands on plates (weight 1) and keeps gates from closing on him
export function evaluate(R, S, hero = null, prev = null) {
  const col = columns(R, S); const N = R.cells.length; const heroIdx = hero?.idx ?? -1;
  let D = { open: new Array(N).fill(true), channels: { ...(prev?.channels || {}) }, beams: [], lit: new Set(), plates: {} };
  for (let it = 0; it < 4; it++) {
    const open = new Array(N); for (let k = 0; k < N; k++) open[k] = gateOpen(R, S, D, k, col, heroIdx);
    D.open = open;
    const { beams, lit } = traceBeams(R, S, D, col); D.beams = beams; D.lit = lit;
    const src = {}; const plates = {};
    const need = (ch, ok) => { (src[ch] ||= []).push(ok); };
    R.cells.forEach((c, k) => {
      const t = c.tile;
      if (t?.kind === 'plate') { const w = weightOf(col, k) + (t.hero && heroIdx === k && hero.level === c.floor ? 1 : 0); plates[k] = w >= t.weight; need(t.channel, plates[k]); }
      else if (t?.kind === 'scale') { const w = weightOf(col, k); plates[k] = w === t.weight; need(t.channel, plates[k]); }
      if (c.fixed?.kind === 'receiver') need(c.fixed.channel, lit.has(k));
    });
    const ch = {}; for (const [k, v] of Object.entries(src)) ch[k] = v.length > 0 && v.every(Boolean);
    D.plates = plates;
    const same = JSON.stringify(ch) === JSON.stringify(D.channels); D.channels = ch;
    if ((same && it > 0) || !(R._chGates ??= R.cells.some((c) => c.tile?.kind === 'gate'))) break; // channels only feed back through gates
  }
  // goals
  let goals = 0, covered = 0;
  R.cells.forEach((c, k) => { if (c.tile?.kind !== 'goal') return; goals++; const b = (col[k] || [])[0]; if (b && b.z === c.floor && (c.tile.accepts === 'any' || c.tile.accepts === b.kind)) covered++; });
  D.goals = goals; D.covered = covered;
  const receivers = R.cells.filter((c) => c.fixed?.kind === 'receiver').length; const litN = R.cells.reduce((s, c, k) => s + (c.fixed?.kind === 'receiver' && D.lit.has(k) ? 1 : 0), 0);
  const plateN = Object.keys(D.plates).length, pressed = Object.values(D.plates).filter(Boolean).length;
  D.receivers = receivers; D.litN = litN; D.plateN = plateN; D.pressed = pressed;
  const ok = { goals: goals > 0 && covered === goals, beams: receivers > 0 && litN === receivers, plates: plateN > 0 && pressed === plateN };
  switch (R.solveKind) {
    case 'goals': D.solved = ok.goals; break;
    case 'beams': D.solved = ok.beams; break;
    case 'plates': D.solved = ok.plates; break;
    case 'all': D.solved = (goals ? ok.goals : true) && (receivers ? ok.beams : true) && (plateN ? ok.plates : true) && goals + receivers + plateN > 0; break;
    case 'channel': D.solved = !!D.channels[R.solveChannel]; break;
    default: D.solved = false;
  }
  return D;
}
export function traceBeams(R, S, D, col = columns(R, S)) {
  const beams = [], lit = new Set(), seen = new Set();
  const mirrorBlockAt = (k, z) => { const b = blockAt(col, k, z); return b && b.kind === 'mirror' ? b : null; };
  const go = (start, d, color, level, from) => {
    const push0 = beams.push.bind(beams); const beamsL = { push: (b) => push0({ ...b, level }) };
    let ci = start % R.cols, cj = (start / R.cols) | 0; let a = from || [ci, cj];
    for (let guard = 0; guard < 400; guard++) {
      const key = (cj * R.cols + ci) * 4 + d + ':' + color; if (seen.has(key)) { beamsL.push({ a, b: [ci, cj], color }); return; } seen.add(key);
      const ni = ci + DX[d], nj = cj + DZ[d];
      const face = [ci + DX[d] * 0.5, cj + DZ[d] * 0.5];
      if (!inGrid(R, ni, nj)) { beamsL.push({ a, b: face, color }); return; }
      const n = nj * R.cols + ni, c = R.cells[n];
      if (c.wall || c.floor > level || (D.open && D.open[n] === false)) { beamsL.push({ a, b: face, color }); return; }
      const occ = (col[n] || []).find((b) => b.z === level);
      if (occ) {
        if (occ.kind === 'mirror') { beamsL.push({ a, b: [ni, nj], color }); a = [ni, nj]; d = occ.ang ? d ^ 1 : 3 - d; ci = ni; cj = nj; continue; }
        beamsL.push({ a, b: face, color }); return;
      }
      if (c.fixed) {
        const f = c.fixed;
        if (f.kind === 'mirror') { beamsL.push({ a, b: [ni, nj], color }); a = [ni, nj]; d = S.mirrors[n] ? d ^ 1 : 3 - d; ci = ni; cj = nj; continue; }
        if (f.kind === 'prism') { beamsL.push({ a, b: [ni, nj], color }); go(n, rot(d, true), color, level, [ni, nj]); go(n, rot(d, false), color, level, [ni, nj]); return; }
        if (f.kind === 'filter') { beamsL.push({ a, b: [ni, nj], color }); a = [ni, nj]; color = f.color; ci = ni; cj = nj; continue; }
        if (f.kind === 'receiver') { beamsL.push({ a, b: [ni, nj], color }); if (f.color === 'any' || f.color === color) lit.add(n); return; }
        beamsL.push({ a, b: face, color }); return;
      }
      ci = ni; cj = nj;
    }
  };
  R.cells.forEach((c, k) => { if (c.fixed?.kind === 'emitter') go(k, c.fixed.dir, c.fixed.color, c.floor, null); });
  return { beams, lit };
}

// apply a move record: its state, then the turn (conveyors), then evaluate. Returns {S, D, anim}
export function applyMove(R, mv, hero = null, prevD = null) {
  const S = mv.S; const D0 = evaluate(R, S, hero, prevD);
  const turn = endTurn(R, S, D0, hero?.idx ?? -1); const anim = turn.length ? [...(mv.anim || []), ...turn] : (mv.anim || []);
  const D = turn.length ? evaluate(R, S, hero, D0) : D0; // nothing moved at the end of the turn: D0 already holds
  return { S, D, anim };
}
export const dirName = (d) => DIR_NAMES[d] || '?';
export { TAU };
