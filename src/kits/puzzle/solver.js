// k3_puzzle solver + doctor. Breadth-first search over the grid model (./model.js, the same rules the runtime plays by), so the
// par it reports is the fewest moves (pushes, pulls, mirror turns, crank turns, switch steps) that solve the room. The hero's free
// walking is folded into one canonical cell per reachable region (the classic sokoban reduction), so states stay small.
//   solveRoom(R, {maxStates = 250000, from: {S, heroIdx}}) -> { ok, moves, path: [{kind, d, hero (cell the hero acts from), cell, block, text}], states, capped, ms }
//   doctor(level, getDef, o) -> { ok, rooms: [{id, name, solvable, par, setPar, moves, states, capped, issues: [...]}], issues, loose }
//   heroRegion(R, S, D, idx) -> { cells: Set, canon }
import { levelRooms, columns, topOf, evaluate, tryPush, tryPull, tryRotate, stepSwitch, applyMove, stateKey, canHeroEnter, DX, DZ, inGrid, dirName, cloneState } from './model.js';

const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
const partnerOf = (R, idx) => { const t = R.cells[idx].tile; if (t?.kind !== 'teleport') return -1; const l = R.pads[t.pair] || []; if (l.length < 2) return -1; return l[(l.indexOf(idx) + 1) % l.length]; };
// walkable region (switch cells are entered only as moves; stepping on a teleport pad lands on its partner when that is free)
export function heroRegion(R, S, D, start) {
  const col = columns(R, S); const seen = new Set([start]); const q = [start]; const switches = [];
  while (q.length) {
    const h = q.shift(); const lv = topOf(R, col, h); const i = h % R.cols, j = (h / R.cols) | 0;
    for (let d = 0; d < 4; d++) {
      const ni = i + DX[d], nj = j + DZ[d]; if (!inGrid(R, ni, nj)) continue; let n = nj * R.cols + ni;
      if (!canHeroEnter(R, S, D, col, h, n, d, lv)) {
        // a one-cell gap jump over a hole (rooms with jumping on)
        if (R.jump && topOf(R, col, n) < 0) { const mi = ni + DX[d], mj = nj + DZ[d]; if (inGrid(R, mi, mj)) { const m = mj * R.cols + mi; const c = R.cells[m]; if (!c.wall && !c.fixed && D.open[m] !== false && topOf(R, col, m) >= 0 && topOf(R, col, m) <= lv && c.tile?.kind !== 'switch' && !seen.has(m)) { seen.add(m); q.push(m); } } }
        continue;
      }
      if (R.cells[n].tile?.kind === 'switch') { switches.push([h, n]); continue; }
      if (R.cells[n].tile?.kind === 'teleport' && topOf(R, col, n) === R.cells[n].floor) { const p = partnerOf(R, n); if (p >= 0 && topOf(R, col, p) === R.cells[p].floor) n = p; }
      if (!seen.has(n)) { seen.add(n); q.push(n); }
    }
  }
  let canon = Infinity; for (const k of seen) if (k < canon) canon = k;
  return { cells: seen, canon, switches };
}
function describe(R, mv) {
  const at = (k) => `${(k % R.cols) + 1},${((k / R.cols) | 0) + 1}`;
  switch (mv.kind) {
    case 'push': return `Push ${mv.blockKind || 'the block'} ${dirWord(mv.d)}`;
    case 'pull': return `Pull ${mv.blockKind || 'the block'} ${dirWord((mv.d + 2) % 4)}`;
    case 'rotate': return `Turn the mirror at ${at(mv.cell ?? mv.heroTo)}`;
    case 'crank': return `Turn the crank at ${at(mv.cell)}`;
    case 'switch': return `Step on the switch at ${at(mv.cell)}`;
    default: return mv.kind;
  }
}
const WORD = ['east', 'south', 'west', 'north'];
const dirWord = (d) => WORD[d] || dirName(d);
// expand every move from a state (hero region): yields {mv, from: heroCell}
function* moves(R, S, D, region) {
  const col = columns(R, S);
  for (const h of region.cells) {
    const level = topOf(R, col, h); const hero = { idx: h, level };
    for (let d = 0; d < 4; d++) {
      const p = tryPush(R, S, D, hero, d); if (p) yield { mv: p, from: h };
      const l = tryPull(R, S, D, hero, d); if (l) yield { mv: l, from: h };
      const r = tryRotate(R, S, D, hero, d); if (r) yield { mv: r, from: h };
    }
  }
  for (const [h, n] of region.switches) { const s = stepSwitch(R, S, n); if (s) yield { mv: s, from: h }; }
}
export function solveRoom(R, o = {}) {
  const t0 = now(); const maxStates = o.maxStates ?? 250000; const maxMs = o.maxMs ?? 6000;
  const S0 = o.from?.S ? cloneState(o.from.S) : cloneState(R.init); const D0 = evaluate(R, S0);
  if (R.solveKind === 'none') return { ok: false, none: true, moves: 0, path: [], states: 0, ms: 0, reason: 'The room has nothing to solve (no goals, receivers or plates)' };
  if (D0.solved) return { ok: true, moves: 0, path: [], states: 1, ms: now() - t0, already: true };
  const start = o.from?.heroIdx ?? R.start;
  const reg0 = heroRegion(R, S0, D0, start);
  const key0 = stateKey(S0) + '#' + reg0.canon;
  const parent = new Map([[key0, null]]);
  let frontier = [{ S: S0, D: D0, reg: reg0, key: key0 }];
  let depth = 0, states = 1; const tried = new Set();
  while (frontier.length) {
    depth++; const next = [];
    for (const node of frontier) {
      for (const { mv, from } of moves(R, node.S, node.D, node.reg)) {
        const pre = stateKey(mv.S) + '@' + mv.heroTo; if (tried.has(pre)) continue; tried.add(pre); // the turn's outcome is a function of (S, hero)
        const { S, D } = applyMove(R, mv, null, node.D);
        const reg = heroRegion(R, S, D, mv.heroTo);
        const key = stateKey(S) + '#' + reg.canon; if (parent.has(key)) continue;
        const b = mv.block ? node.S.blocks.find((x) => x.pid === mv.block) : null;
        parent.set(key, { prev: node.key, mv: { kind: mv.kind, d: mv.d, hero: from, cell: mv.cell, block: mv.block, blockKind: b ? KIND_WORD[b.kind] : '', heroTo: mv.heroTo, from: b ? b.j * R.cols + b.i : null } });
        states++;
        if (D.solved) {
          const path = []; let k = key; while (parent.get(k)) { const e = parent.get(k); path.unshift({ ...e.mv, text: describe(R, e.mv) }); k = e.prev; }
          return { ok: true, moves: depth, path, states, ms: now() - t0 };
        }
        next.push({ S, D, reg, key });
        if (states >= maxStates || now() - t0 > maxMs) return { ok: false, capped: true, moves: depth, path: [], states, ms: now() - t0 };
      }
    }
    frontier = next;
  }
  return { ok: false, capped: false, moves: 0, path: [], states, ms: now() - t0 };
}
const KIND_WORD = { block: 'the block', crate: 'the crate', heavy: 'the heavy block', ice: 'the ice block', mirror: 'the mirror block' };

// the editor doctor: every room of a level
export function doctor(level, getDef, o = {}) {
  const { rooms, loose } = levelRooms(level, getDef); const issues = [];
  if (loose.length) issues.push({ sev: 'warn', code: 'loose', ids: loose.map((p) => p.id), text: `${loose.length} puzzle piece${loose.length > 1 ? 's are' : ' is'} outside every Puzzle Room: put them inside a room so they snap to its grid and count` });
  const out = [];
  for (const R of rooms) {
    const r = { id: R.id, name: R.name, cols: R.cols, rows: R.rows, par: R.par, issues: [...R.issues], solveKind: R.solveKind };
    const res = solveRoom(R, o);
    r.solvable = res.ok; r.moves = res.moves; r.states = res.states; r.capped = !!res.capped; r.path = res.path; r.ms = Math.round(res.ms);
    if (res.none) r.issues.push({ sev: 'tip', code: 'nothing', ids: [R.id], text: res.reason });
    else if (res.ok && res.already) r.issues.push({ sev: 'warn', code: 'presolved', ids: [R.id], text: 'The room starts solved: move a block off its goal or plate' });
    else if (res.ok) {
      r.setPar = res.moves;
      if (!R.par) r.issues.push({ sev: 'tip', code: 'par', ids: [R.id], text: `Solvable in ${res.moves} moves. Set the par to ${res.moves} (button below) so players can chase it` });
      else if (R.par < res.moves) r.issues.push({ sev: 'error', code: 'par_low', ids: [R.id], text: `Par ${R.par} is impossible: the best solution takes ${res.moves} moves` });
      else if (R.par > res.moves) r.issues.push({ sev: 'tip', code: 'par_high', ids: [R.id], text: `Par ${R.par} is generous: it can be done in ${res.moves}` });
    } else if (res.capped) r.issues.push({ sev: 'warn', code: 'capped', ids: [R.id], text: `Too big to search fully (${res.states} states checked, no solution within ${res.moves} moves). Smaller rooms can be proven` });
    else r.issues.push({ sev: 'error', code: 'unsolvable', ids: [R.id], text: 'No sequence of moves solves this room from its entrance' });
    // foreign solid parts inside the grid are not part of the rules
    const pieces = new Set(R.pieceIds);
    for (const p of level.parts || []) {
      if (p === R.part || pieces.has(String(p.id)) || String(p.type).startsWith('pz_')) continue;
      const d = getDef?.(p.type); if (!d || d.category === 'decor' || d.category === 'logic' || d.category === 'items' || /^(start|goal|checkpoint)/.test(p.type)) continue;
      const q = p.pos || [0, 0, 0]; const [lx, lz] = [q[0] - R.x, q[2] - R.z]; const s = Math.hypot(lx, lz);
      if (s < Math.min(R.cols, R.rows) * R.cell * 0.45 && q[1] > R.y - 0.3 && q[1] < R.y + 2 * R.H) /* ground under the floor is fine */ { r.issues.push({ sev: 'warn', code: 'foreign', ids: [p.id], text: `${d.label || p.type} stands inside the room but the puzzle rules ignore it: use Puzzle Walls / Ledges instead` }); break; }
    }
    out.push(r);
  }
  return { ok: out.every((r) => r.solvable || r.capped) && !out.some((r) => r.issues.some((i) => i.sev === 'error')), rooms: out, issues, loose: loose.length };
}
