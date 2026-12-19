// Wave 4K kit 'mode': game-mode card (how to win / lose), HUD widgets bound to rule vars, goal / score zones, spawners, producer / seller / upgrade stations. Owner: w4k_mode. Chunk assets/kit-mode.js.
// Contract: CONTRACTS3.md sections 17, 20 and 21. Loaded on demand when a level uses a `md_` part, level.ext.mode is a non-empty
// object, settings.kits / a game's systems name it, or the palette shows a md_ stub.
//
// ======================================================================================================================== PUBLIC API
// A. DATA + PART FACTORIES (app chunk, always loaded): src/packs/heads/mode.js: the card schema (WIN_KINDS, MODE_PRESETS, normMode,
//    packMode, describeMode), rule vocabulary (triggers onScore / onRoundEnd / onSpotted / onBeatPress; actions addScore / setRound /
//    endGame), the Level Settings group "How to win / lose", the HUD layout panel + command, game template md_arcade and level
//    templates md_arena / md_sports / md_score / md_tycoon. src/parts/kit_mode.js (pack body, rides in this chunk): 15 md_ parts
//    (md_goal_zone, md_score_zone, md_capture_point, md_bumper_scorer, md_guard_target, md_spawner, md_producer, md_seller,
//    md_upgrade_station, md_hud_counter / timer / bar / message / icon_row) and modeShowcase().
// B. RUNTIME (this chunk): ctx.kits.mode = install(ctx, world), once per World build (a restart builds a fresh one):
//    cfg / card()            normalised level.ext.mode            describe() -> one-sentence rules
//    state                   boot | intro | play | free | roundEnd | over        running, over, clock, timeLeft, round, wins, lives
//    create(part, ctx)       every md_ part's create() hands over here -> Entity
//    score(team) / setScore(n, team)   addScore(n, {team, src, pos, noCombo, quiet})   (combo multiplier, fires onScore)
//    setRound(n)  endRound(won, reason)  endGame(win, text)  finish(won, reason)  proceed()  retry()  quit()
//    reachGoal(src)  guardDown(guard)  loseLife(reason)  judgeBeat() -> {grade, offset}
//    spawnerList()  stations() (upgrade stations + adopted franchise stations)  result (after the game: won, reason, score, rival, time,
//    medal, best, newBest, stats)
//    adopt(entity, role?) / unadopt(entity): a franchise producer / seller / upgrade station joins the kit (W4K hook). Automatic for an
//    entity whose def has `modeRole: 'producer' | 'seller' | 'upgrade'` (scanned at start, then 'entitySpawned'). Optional entity API:
//    modeProduct() -> {name, value} (producer: the rule var it fills, its worth per unit; md_seller / md_upgrade_station use it),
//    upgrade(stat) (md_upgrade_station), modeStat() -> [label, text] | null (a row on the results card).
//    Score re-check: any change of the score / rival var (rule action, franchise code) re-checks the target ('ruleVar' events).
//    V: rule vars through ctx.rules.vars (never a second store). Counters: Score / Rival / Lives / Round / Combo / Time / Defeated / Wave,
//    the currency (Gold) and producer products; Guard Cores add <Name>HP.
//    Win gate: ctx.game.setWinGate (W4K hook) so the goal star / forced wins go through the mode; Classic cards pass through.
// C. EDITOR UI (this chunk, reached lazily from the head): buildCard(el, c) (Level Settings card), hudLayoutPanel(el, ed) (panel).
// Kit UI: src/ui/mode/** (same chunk; imported only from this kit's modules). Never import src/kits/** from src/parts/** or app code.
import { createMode } from './runtime.js';
export { buildCard } from '../../ui/mode/card.js';
export { hudLayoutPanel } from '../../ui/mode/layout.js';
export { openModeResults } from '../../ui/mode/results.js';
export const id = 'mode';

export function install(ctx, world) { return createMode(ctx, world); }
