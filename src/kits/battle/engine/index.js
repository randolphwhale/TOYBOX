// Pet battle rules engine (stream W3-04, docs/design/battle.md). Pure and deterministic: no DOM, no THREE, no Math.random.
// Everything W3-05 (world, UI, parts) and Wave 5 need is re-exported here; import ONLY from this file. This API is stable.
//
// ── Content (src/kits/battle/data/**) ───────────────────────────────────────────────────────────────────────────────
//   TYPES {id:{id,name,color,icon,blurb}}, TYPE_IDS [16], effectiveness(atkType, defTypes[], {inverse}) -> 0|.25|.5|1|2|4
//   MOVES {id:move}, MOVE_LIST [320]; move = {id,name,type,cat:'S'|'F'|'U',power,acc(null = never misses),pp,pri(-3..3),lv,
//         fx:[{p:primitive,...params}], contact, flags{}, target:'foe'|'self'|'field', desc}. getMove(id)
//   PRIMITIVES [47 names], STATUSES {id:{id,name,kind:'major'|'volatile',desc}} (10), FIELDS (8: sky/ground slot),
//   HAZARDS (4), SCREENS (5), TAGS (8)
//   ABILITIES {id:{id,name,group,desc}} (60), getAbility(id)
//   ITEMS {id:{id,name,group,desc,family?,type?}} (40 kinds; badge_<type> and wafer_<type> are 16-variant families),
//         ITEM_KINDS [40 kind ids], BAG_ITEMS {id:{id,name,kind,desc,...}} (potions, tonic, revive bell, PP tea, smoke pellet)
//   BEFRIEND_TOOLS {id:{id,name,hearts,...}} (treat, franchise treats via 'treat_<fr>', spicy/sweet treat, net, feast, golden)
//   SPECIES {id:sp}, SPECIES_LIST [180]; sp = {id,num,name,fr,model,line,stage,types[],archetype,base{hp,mgt,grd,flr,wil,zip},
//         bst,abilities[2],evolves:[{to,lv,branch?}],from,ease,yield,favouriteFood,temperament,fieldSkill,height,weight,entry}
//   getSpecies(id), ARCHETYPES, TRAINER_CLASSES (16 x 3 ranks), CAPTAINS (16), KEEPERS (4), FRANCHISE_TYPE {fr:type}
//
// ── Pets (records as saved in save.battle.party / boxes) ────────────────────────────────────────────────────────────
//   rec = {uid, species, nickname, lvl, xp, moves:[{id,pp}], ability, item, hp, status, upbringing:{fight,spicy,roam,sweet,
//          treats,guard}, branch:'fiery'|'gentle'|null, shimmer, met:{level,zone}}
//   makePet({species, level, moves?, ability?, item?, nickname?, upbringing?, shimmer?, uid?}, seed?) -> rec (full HP, PP)
//   calcStats(rec) -> {hp,mgt,grd,flr,wil,zip}       maxHp(rec)
//   learnset(speciesId) -> [{id, lv}] sorted          movesAt(speciesId, lvl) -> [moveId] learnable at or below lvl
//   canLearn(speciesId, moveId) (learnset, scroll-compatible: own types or archetype picks)
//   suggestMoves(speciesId, lvl, seed?) -> [4 moveIds] (sensible set: STAB, coverage, utility)
//   healRec(rec) (full HP, PP, no status)            randomTeam(seed, {size, level, pool?}) -> [rec]
//
// ── Progression ─────────────────────────────────────────────────────────────────────────────────────────────────────
//   LEVEL_CAP 50, xpNeed(L) XP from L to L+1, xpYield(foeRec, {trainer, weights}) XP for defeating it
//   gainXp(rec, amount, {cap}) -> {levels:[n..], learned:[{lv,id}], evolveTo: speciesId|null}  (mutates rec; learned moves
//         are offered, not auto-added: rec.moves only changes if it has < 4 moves)
//   evolveTarget(rec) -> speciesId|null (branch from rec.branch or upbringing leaning), evolve(rec, toId) (mutates)
//   befriendGain({tool, species, hp, maxHp, status, favourite, seenLine, zone:'normal'|'easy'|'off'}) -> hearts added
//
// ── Battle ──────────────────────────────────────────────────────────────────────────────────────────────────────────
//   createBattle({seed, format:'wild'|'trainer', sides:[{name, party:[rec], ai?:0..3, bag?:{itemId:count}}, ...],
//                 rules?:{inverse, noItems, levelCap, maxTurns(200), stallTurn(80)}, field?:{sky,ground,turns}, wild?:{tool...}})
//                 -> state (plain JSON; never mutated by step unless opts.mutate). state.startEvents holds the opening
//                 switchIn / entry-ability events; read them before the first step (states returned by step
//                 do not carry it).
//   legalActions(state, side) -> [action]. Actions:
//        {type:'move', index}           index into the active pet's moves (forced moves come back as the only option)
//        {type:'switch', to}            party index (also the answer to a 'pivot' / 'replace' need)
//        {type:'bag', id, target?}      bag item (target = party index for potions / revive)
//        {type:'befriend', tool}        wild only           {type:'flee'} wild only           {type:'wait'} recharge turn
//   step(state, choices, opts?) -> {state, events}. choices = [a0, a1] or {0:a0, 1:a1}; in phase 'pivot' / 'replace' only the
//        sides in state.need answer. Illegal or missing choices fall back to the first legal action (event {t:'illegal'}).
//   state.phase 'choose' | 'pivot' | 'replace' | 'over'; state.need [{side, kind:'pivot'|'replace'}]; state.result
//        {winner:0|1|null, reason:'ko'|'flee'|'befriend'|'wildFled'|'draw'|'turnLimit'}; state.turn
//   needs(state), isOver(state), activePet(state, side), exportParty(state, side) -> [rec] (HP, PP, status, items after battle)
//   predictOrder(state, choices) -> [side...] (for the turn ribbon), effectivenessHint(state, side, moveIndex) -> mult|null
//
// ── AI ──────────────────────────────────────────────────────────────────────────────────────────────────────────────
//   AI_TIERS {WILD:0, ROOKIE:1, CLEVER:2, CHAMPION:3}
//   chooseAction(state, side, tier?) -> action (uses state.sides[side].ai when tier omitted; answers needs too)
//   runBattle(cfg, {maxSteps}) -> {state, events, winner, turns} (AI vs AI, headless; used by the balance sim)
//
// ── Text ────────────────────────────────────────────────────────────────────────────────────────────────────────────
//   describeMove(id), describeAbility(id), describeItem(id), formatEvent(ev, state?) -> one log line (or '' to skip)
//
// Events (step().events, in order; scene playback and the log both render from them):
//   turn{n} · switchIn{side,uid,name,species,hp,maxHp,reason} · switchOut{side,uid,reason} · move{side,uid,move,name,type,cat,called?}
//   charge{side,uid,move,vanish} · cant{side,uid,why} · miss{side,uid,move,why} · fail{side,uid,move,why}
//   damage{side,uid,amount,hp,maxHp,eff?,crit?,hit?,src,move?} · heal{side,uid,amount,hp,maxHp,src} · faint{side,uid}
//   status{side,uid,id,on,src?} · stat{side,uid,stat,by,now} · tag{side,uid,id,on,stacks?,turns?} · field{slot,id,on,turns?}
//   hazard{side,id,layers,on} · screen{side,id,on,turns?} · guard{side,uid,kind} · blocked{side,uid,by} · decoy{side,uid,hp,on}
//   flinch{side,uid} · dizzyHit{side,uid,amount} · ability{side,uid,id,text} · item{side,uid,id,text,consumed?}
//   typeChange{side,uid,types} · bag{side,id,target} · befriend{tool,gain,hearts,done} · flee{side,ok} · coins{side,amount}
//   need{side,kind} · msg{text} · illegal{side} · end{winner,reason}
//   side = the side the event happens to (damage/heal/status: the pet's side). uid = the pet's uid.

export * from '../data/index.js';
export { makePet, calcStats, maxHp, addPractice, practiceFromTreat, upbringingBonus, learnset, movesAt, canLearn, suggestMoves, healRec, randomTeam } from './pets.js';
export { LEVEL_CAP, leaning, branchTotals, xpNeed, xpYield, gainXp, evolutionPaths, evolveTarget, evolve, exchangeMove, befriendGain } from './progress.js';
export { GROWTH, STYLES, growthFor, petCall, petItem, validCall } from './growth.js';
export { desperateRecoil } from './fx.js';
export { createBattle, legalActions, moveRestriction, step, needs, isOver, activePet, exportParty, predictOrder, effectivenessHint, befriendPreview } from './core.js';
export { AI_TIERS, chooseAction, runBattle } from './ai.js';
export { describeMove, describeAbility, describeItem, formatEvent } from './text.js';
