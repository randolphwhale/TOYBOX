// Wave 4 kit 'quest' (ability-gated exploration / Metroidvania). Owner: w4_quest. Chunk assets/kit-quest.js. Contract: CONTRACTS3.md
// section 17. Loaded on demand when a level uses an `mv_` part (or level.ext.quest).
//
// ======================================================================================================================== PUBLIC API
// Two halves, because franchise chunks (assets/fr-<id>.js) and palette parts must never statically import this kit chunk:
//
// A. DATA + PART FACTORIES (always loaded, app chunk): `import { ... } from '<rel>/parts/kit_quest.js'`. Franchise streams use ONLY this.
//   defineAbility({ id, label, color, icon, verb, blurb, moves: [MOVE_NAMES the ability unlocks], tune(t, player), suit: '<suit id>',
//                   cost (energy per use, 0 = free), kind: 'move' | 'tuning' | 'suit' | 'active' | 'passive', franchise, gateWord })
//       -> def. Built-ins (ids): double_jump (Cloudstep Boots), spring (Spring Heels: triple jump, flips, long jump), dash (Comet Dash:
//       air dash + dive + roll; breaks Rush panels), wall_kick (Gripclaw Gloves: wall slide + kick), ground_pound (Anvil Drop: breaks
//       cracked floors), swim (Tidefins: deep water + swim dash), glide (Wisp Cape), grapple (Snaplash: zip to Hook anchors), phase
//       (Veilstep: walk through phase veils), shrink (Pocket Charm: hold crouch still to shrink for mini tunnels), reveal (Truesight
//       Lantern: shows hidden ledges and secret walls). A franchise ability may reuse a W3-10 suit: { suit: 'gecko' } gives that suit
//       on pickup (and the ability stays owned; gates that need `suit:gecko` want it WORN).
//   getAbility(id), abilityIds(), ABILITIES
//   defineKeyItem({ id, label, color, icon, blurb, franchise }) -> def      (key items open `item:<id>` gates; never used up)
//   registerGateStyle(franchise, { label, frame, trim, glow, stone ('stone'|'metal'|'wood'|'crystal'|'paper'|'coral'|...), shape
//                     ('arch'|'portcullis'|'round'|'slab'), build?(kit, spec) -> Object3D (replaces the frame mesh; spec = {w, h,
//                     need, color}), breakFx ('rubble'|'shards'|'paper'|'bubbles'|'sparks'), sound }) -> style
//       Every mv_ gate has a Style prop; franchise styles appear there and in the Gate wizard.
//   gateStyle(franchise) -> style (falls back to 'classic')
//   parseNeed('ability:dash + item:brass_key | boss:Warden') -> [[{kind, id}, ...], ...]   (OR of AND groups; kinds: ability, item,
//       boss, flag, suit, move, shards (n collectibles of an area: 'shards:<area>:<n>' or 'shards:<n>'), upgrades)
//   needLabel(need) -> 'Needs Comet Dash', needColor(need) -> 0xRRGGBB, needIcon(need) -> icon id
//   mvGate({ id, label, franchise, kind: 'door'|'barrier'|'crack_floor'|'rush_panel'|'phase_veil'|'mini_tunnel'|'undertow'|
//            'spin_wall'|'boss_seal', need: 'ability:dash', size: [w, h, d], description, tags }) -> part def (id forced to mv_*)
//   mvPickup({ id, label, franchise, grant: 'ability:<id>' | 'item:<id>' | 'heart' | 'energy' | 'shard', look: 'shrine'|'orb'|'chest'|
//              'relic', color, description }) -> part def (id forced to mv_*)
//   mvBreakable({ id, label, franchise, by: 'pound'|'dash'|'spin'|'any', size, description }) -> secret / breakable wall def
//   Put the returned defs in your franchise `defs` list; they run on this kit (create() -> ctx.kits.quest.create).
//   QUEST_ICONS {id: svg path d (24x24)}, questIconSVG(id, size) for DOM, MV_COLORS.
//
// B. RUNTIME (kit chunk): ctx.kits.quest, installed per World build (install(ctx, world) below):
//   has(abilityId) -> bool                 grant(abilityId, {silent, from}) / revoke(abilityId)      owned() -> [ids]
//   hasItem(id) / giveItem(id, n) / items() hearts / energy upgrades: upgrades {hearts, energy}  energy {cur, max}  spend(n) -> bool
//   bossDown(name) / isBossDown(name)      flag(name) / setFlag(name)       meets(need) -> {ok, missing: [{kind, id}], text}
//   rooms (live room table) / room (the hero's current room) / visit(roomId)   pct() -> 0..100 (rooms + items found)
//   openMap({tab}) / closeMap()  openWarps(from)  saveAt(station)  reset() (wipe progress: map screen ▸ Reset)
//   create(part, ctx) -> entity for every mv_ part (src/kits/quest/parts.js)
//   doctor(level) -> report (src/kits/quest/doctor.js; also exported here as `reachability`)
//   events: ctx.events 'quest' {kind: 'ability'|'item'|'upgrade'|'shard'|'room'|'area'|'gate'|'save'|'warp'|'boss'|'map', ...}
// Save data: ctx.save.data.quest = { abilities: [], items: {}, hearts, energy, shards: {[area]: [pid]}, got: [pid], rooms: {[level]: [ids]},
//   mapped: {[level]: [ids]}, bosses: [], opened: {[level]: [gate keys]}, warps: {[level]: [ids]} }. Without a game: per-level memory
//   (kept across restarts of the same level in this session; map screen ▸ Reset progress clears it).
// Rules (registered by src/parts/kit_quest.js): triggers abilityGained (GROUP = ability id), gateOpened (GROUP = gate name / need),
//   roomEntered (GROUP = room / area name), areaComplete (GROUP = area); actions giveAbility {value}, takeAbility {value}, revealMap
//   {value: area}. Condition "has ability": until Rules.js has a native {ability} condition (HOOKS3 "Wave 4 requests"), use the item
//   condition { item: 'ability:<id>' } (the kit keeps rules inventory 'ability:<id>' = 1) or the flag 'ability:<id>'.
// Level settings: level.ext.quest = { start: 'basic' | 'all' (moves the hero starts with), abilities: [ids owned from the start],
//   energy: base energy (3), deep: true (water deeper than 1.6 m needs swim), map: true (map key), areaNames: {} }.
// ==================================================================================================================================
export { reachability } from './doctor.js';
import { reachability as doctor } from './doctor.js';
import { createQuest } from './runtime.js';
import { renderQuestPanel } from '../../ui/quest/editor.js';
// the floating Quest panel (registered lazily by src/parts/kit_quest.js): Gate wizard, Reachability doctor, Abilities, Settings
export const editorPanel = (el, ed) => renderQuestPanel(el, ed, { reachability: doctor });

export const id = 'quest';
export function install(ctx, world) { return createQuest(ctx, world); }
export default { id, install };
