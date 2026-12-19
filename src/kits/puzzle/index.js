// Wave 4K kit 'puzzle': push / pull / slide blocks, colour switches, mirrors / beams, teleport pairs, puzzle rooms with move counter, reset and undo. Owner: w4k_puzzle (stream k3_puzzle). Chunk assets/kit-puzzle.js.
// Contract: CONTRACTS3.md sections 17, 20 and 21. Loaded on demand when a level uses a `pz_` part, level.ext.puzzle is a non-empty
// object, settings.kits / a game's systems name it, or the palette shows a pz_ stub.
//
// ======================================================================================================================== PUBLIC API
// A. DATA + PART FACTORIES (app chunk, always loaded): src/packs/heads/puzzle.js: pzRoom({map, legend, at, yaw, cell, id, name, par,
//    props}) -> {room, parts, cols, rows, size} (compile an ASCII room map: rim '#', entrance 'E', exit 'X', PZ_LEGEND inside),
//    PZ_LEGEND, PZ_COLORS, rule vocabulary (triggers puzzleSolved / puzzleUnderPar / puzzleMove / puzzleReset, GROUP = room name;
//    actions resetPuzzle / undoPuzzle / solvePuzzle {value: room name}), the floating 'puzzle' editor panel (lazy), the Level Settings
//    group 'Puzzle rooms' (level.ext.puzzle = {hud, undo, hints}) and the level template 'puzzle_room' (registerLevelTemplate).
//    src/parts/kit_puzzle.js (body, rides in this chunk): 31 pz_ defs, PZ_SAMPLES (12 room maps), puzzleShowcase, mesh helpers.
//    Franchise / other kits: a def may set `puzzleBase: 'pz_block'` (etc.) to play by that piece's rules with its own look.
// B. RUNTIME (this chunk): ctx.kits.puzzle = install(ctx, world), once per World build, before entities are constructed:
//    id, ctx, world, create(part, ctx) -> Entity | undefined (every pz_ part's create() hands over here), dispose()
//    rooms [{R (static grid, model.js), S (state), D (derived: gates, beams, lit, plates, solved), moves, undo [], solved, best}]
//    room (the puzzle room the hero is in, or null)   moves(name?)   undo(name?)   reset(name?)   forceSolve(name?)
//    snapshot(name?) -> {S, moves, hero} / restore(snap, name?) (the undo stack is made of these: every block's cell, level and mirror
//    angle, colour switch states, mirror angles and the hero's position)   state(name?) / stateKey(name?) (exact, per piece)
//    beams (per room: [{a, b, color, level}] in cell units)   pairs(name?) (teleport pads by pair letter)   hint(name?) -> {text, step}
//    heroCell() -> {idx, level, i, j}   tryMove('push'|'pull'|'rotate'|'crank', dir 0 E | 1 S | 2 W | 3 N) / tryMove('switch', cellIdx)   busy()
//    events: ctx.events 'puzzle' {kind: 'enter'|'move'|'undo'|'reset'|'solved', room, ...}
//    Rules: model.js (one rule book for play and for the solver). Solver / doctor: solver.js (also exported here).
// Save: ctx.save.data.puzzle = { best: {'<level>:<room id>': moves} } in a game; per World memory otherwise.
// Kit UI: src/ui/puzzle/** (same chunk; imported only from this kit's modules). Never import src/kits/** from src/parts/** or app code.
import { createPuzzle } from './runtime.js';
import { doctor, solveRoom } from './solver.js';
import { renderPuzzlePanel } from '../../ui/puzzle/editor.js';
export { doctor, solveRoom };
export * as model from './model.js';
export const id = 'puzzle';
export const editorPanel = (el, ed) => renderPuzzlePanel(el, ed, { doctor });
export function install(ctx, world) { return createPuzzle(ctx, world); }
export default { id, install };
