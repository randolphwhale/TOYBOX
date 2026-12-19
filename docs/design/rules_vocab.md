# Rules vocabulary — "When X, then Y" (Wave B design)

Scope: the rule-card language of PLAN3 §3.2 (`src/logic/Rules.js`, `Groups.js`), the Rules panel, the Wire tool defaults and 30 recipes.
Companion: `editor_ux.md` (shell, groups, volumes, motion, cutscenes).
Priorities: **P1** must, **P2** should, **P3** nice.

Contents: 1 Audit · 2 Card anatomy · 3 Triggers · 4 Actions · 5 Conditions · 6 Wire tool defaults · 7 Rules panel UX · 8 30 recipes · 9 Part contract (`emits` / `accepts`) · 10 Legacy signals · 11 Limits and errors · 12 Priorities and open decisions

---

## 1. Audit: logic today

| Finding | Evidence |
|---|---|
| All logic is **8 lettered channels** (`CHANNELS = A..H`). 44 props of `type:'channel'` across parts. A switch on "C" drives every door on "C". | `src/core/constants.js:22`, `PropsPanel.js` channel control |
| A full gate kit exists and works: 25 "Sparkwire" gadgets (AND/OR/XOR gates, NOT, latch, toggle, delay, pulse, timer, counter, randomiser, sequencer, relay, comparator, player zone, enemy sensor, pressure plate, item plate, tripwire, bulb, buzzer, display, lever, spawner, camera mark, cutscene trigger, wave director). | `src/franchises/_base/logic.js` |
| It is **electronics, not sentences.** "Collect all 6 coins → platform appears" needs a comparator on the level coin total (not *these six* coins), a channel, and a receiver that happens to accept channels. Arbitrary parts cannot appear or vanish at all. | `logic_compare` reads game numbers only |
| Nothing is visible. No wires, no list of links, no way to ask "what does this switch do?" except reading letters part by part. | `EditorUI.js` `CAT_TIPS.logic` |
| Eight channels run out in any real level; reusing a letter by accident links unrelated things. | — |
| Gadgets are physical parts that must be placed in the world and hidden somewhere. | category `logic` |

Verdict: keep the gadgets (they are good toys and existing levels use them), but make **rule cards** the primary way to connect things. Cards cover 90% of cases in one sentence; gadgets remain for makers who enjoy circuitry, and both interoperate through signals (§10).

---

## 2. Card anatomy

```
+--------------------------------------------------------------+
| (=) Bridge appears                                [test] [..]|
| WHEN  the hero collects  [all 6]  of  [Bridge coins]         |
|  and  [counter Keys] [is at least] [1]                 (x)   |
| THEN  make [Bridge] appear                  [show it] (x)    |
|  and  play sound [chime]  after [0.5] s               (x)    |
|  [+ and then]   [+ otherwise]                 Once / Every   |
+--------------------------------------------------------------+
```

| Element | Behaviour |
|---|---|
| Title | Auto-written from the sentence ("Bridge appears"); editable |
| Colour bar | Each rule has a colour; its wires in the view and its group badges use it |
| Blanks `[ … ]` | Every blank is a chip. Click = dropdown or picker. Nothing is typed unless it is a number or text. |
| Group / part blanks | Eyedropper: click the blank, then click a part or drag a box in the view. A new group is created and named automatically. |
| `and` (condition) | Optional extra "only if" lines (§5) |
| `and then` | More actions, run in order; each can have `after N s` |
| `otherwise` | Actions when the conditions are false (`else`) |
| Once / Every time | `once:true` by default for reward-style triggers, Every time for switch-style (per trigger, §3) |
| Show it | Per action: plays the automatic look-at cutscene (editor_ux §14.2) |
| Test | Fires the rule now in the Preview clock without playing |
| `..` menu | Duplicate · Turn off · Move to game rules · Delete |

Sentence grammar: **When** *trigger* (**and** *condition*)* **then** *action* (**after** *n* s) (**and then** *action*)* (**otherwise** *action*)*.

Slot types used below: `GROUP` (a named group or a single part), `ZONE` (a trigger volume), `N` (whole number), `SEC` (seconds), `SIGNAL` (a named signal; A–H exist by default), `COUNTER` (a named number), `FLAG` (a named yes/no saved with the game), `ITEM`, `TEXT`, `WHO` (hero / an enemy group / an item group / anything), `LEVEL`, `PLACE` (an entrance, checkpoint or part to stand at).

---

## 3. Triggers (22, all P1; ids are PLAN3 §3.2)

| id | Sentence template | Blanks and defaults | Repeats by default | Fired by |
|---|---|---|---|---|
| `levelStart` | When the level starts | — | Once | World |
| `timer` | When `[SEC]` seconds have passed | 10 | Once | Clock |
| `every` | Every `[SEC]` seconds | 5; optional "starting after `[SEC]`" | Every | Clock |
| `collectedAll` | When the hero collects all of `[GROUP]` | Shows the live count: "all 6 of Bridge coins" | Once | Groups |
| `collectedN` | When the hero collects `[N]` of `[GROUP]` | N = half, rounded up | Once | Groups |
| `collectedAny` | When the hero collects any of `[GROUP]` | — | Every | Groups |
| `defeatedAll` | When all of `[GROUP]` are defeated | "all 4 of Camp guards" | Once | Groups |
| `defeatedN` | When `[N]` of `[GROUP]` are defeated | N = 1 | Once | Groups |
| `enter` | When `[WHO]` enters `[ZONE]` | WHO = the hero | Every | Volumes |
| `leave` | When `[WHO]` leaves `[ZONE]` | WHO = the hero | Every | Volumes |
| `stoodOn` | When the hero stands on `[GROUP]` | Optional "for `[SEC]` s" (0) | Every | Parts |
| `hit` | When `[GROUP]` is hit | Optional "by `[attack / ground pound / thrown item / anything]`" (anything) | Every | Parts |
| `broken` | When `[GROUP]` is broken | Optional "all of" for groups | Once | Breakables |
| `channelOn` | When `[SIGNAL]` turns on | — | Every | Switches, plates, gadgets |
| `channelOff` | When `[SIGNAL]` turns off | — | Every | Same |
| `varCompare` | When `[COUNTER]` `[reaches / drops to / is exactly / passes]` `[N]` | reaches, 10 | Once | Counters |
| `itemHeld` | When the hero is holding `[ITEM]` | Optional "inside `[ZONE]`" | Every | Carry system |
| `talkedTo` | When the hero talks to `[GROUP]` | Optional "and the talk ends on `[branch]`" | Every | NPCs |
| `moverArrived` | When `[GROUP]` arrives at `[the end / the start / stop named …]` | the end | Every | Motion |
| `objectiveDone` | When the goal `[goal name]` is completed | Lists the level's goals | Once | Objectives |
| `checkpoint` | When the hero reaches `[checkpoint / any checkpoint]` | any | Every | Checkpoints |
| `gameFlag` | When the game remembers `[FLAG]` | Checked at level start and whenever set | Once | Game save |

### 3.1 Proposed additions (P2, need Rules-stream sign-off)

| id | Sentence | Why |
|---|---|---|
| `heroHurt` / `heroDown` | When the hero is hurt / is knocked out | No-damage challenges, mercy platforms, taunting NPCs |
| `delivered` | When `[ITEM GROUP]` is brought into `[ZONE]` | Carry-and-place puzzles without an item plate gadget |
| `enemyEnters` | When any of `[GROUP]` enters `[ZONE]` | Luring puzzles (shown as `enter` with WHO = an enemy group; listed separately only if the engine needs it) |
| `inOrder` | When `[GROUP]` are `[hit / stood on / collected]` in order | Sequence puzzles in one card instead of a sequencer circuit |
| `allAtOnce` | When all of `[GROUP]` are `[stood on / lit]` at the same time | Multi-plate and co-op style locks |
| `powerChanged` | When the hero gets / loses `[power]` | Suit-gated events |
| `timeOfDay` | When the clock reaches `[hour]` | Villages, day/night puzzles |
| `seen` | When `[GROUP]` first comes into view | Reveal stingers, music cues |

---

## 4. Actions (31, all P1; ids are PLAN3 §3.2)

### 4.1 Table

| id | Sentence template | Blanks and defaults | Feedback in play |
|---|---|---|---|
| `appear` | make `[GROUP]` appear | Style: Poof (default) · Fade · Drop in · Build up · Instant | Poof particles + chime; sets the part "Starts hidden" when the rule is made |
| `vanish` | make `[GROUP]` vanish | Same styles reversed; optional "for `[SEC]` s then return" | Puff |
| `toggle` | switch `[GROUP]` between there and gone | — | Poof either way |
| `motionStart` | start `[GROUP]` moving | — | Lurch + whirr |
| `motionStop` | stop `[GROUP]` | Optional "at its next stop" | Brake squeak |
| `motionReverse` | send `[GROUP]` the other way | — | Clunk |
| `open` | open `[GROUP]` | Doors, gates, chests, cages | The part's own open animation |
| `close` | close `[GROUP]` | — | Its close animation |
| `setChannel` | turn `[SIGNAL]` `[on / off]` | on | — |
| `pulse` | flash `[SIGNAL]` for `[SEC]` s | 0.5 | — |
| `setVar` | set `[COUNTER]` to `[N]` | 0 | HUD counter flips if shown |
| `addVar` | add `[N]` to `[COUNTER]` | 1 (negative subtracts) | HUD counter pops |
| `spawn` | spawn `[N]` × `[part]` at `[PLACE]` | 1; PLACE = the rule's first target or a spawn marker | Poof |
| `give` | give the hero `[N]` × `[ITEM / coins / hearts / power / key]` | 1 | Pickup fanfare |
| `take` | take `[N]` × `[ITEM]` from the hero | 1; the rule's `otherwise` runs if the hero has too few | Whoosh |
| `say` | `[speaker]` says `[TEXT]` | Speaker = nearest NPC in the rule, else a caption; or pick a dialogue by name | Speech bubble or caption |
| `playCutscene` | play the cutscene `[name]` | New… opens the cutscene editor | — |
| `cameraHint` | point the camera at `[GROUP]` for `[SEC]` s | 2 | Smooth glance; manual look cancels |
| `music` | change the music to `[theme]` | Optional intensity up/down, or silence | Cross-fade |
| `sky` | change the sky to `[sky]` | Over `[SEC]` s (2) | Fade |
| `weather` | make it `[weather]` | Clear, rain, snow, wind, fog, storm | Fade in |
| `waterLevel` | set `[water]` to `[level mark]` | Over `[SEC]` s (3); or "drain" | Rushing sound, ripples |
| `teleport` | send `[WHO]` to `[PLACE]` | WHO = the hero | Sparkle out and in |
| `checkpoint` | save progress here | PLACE = hero's position or a chosen checkpoint | Flag jingle |
| `hurt` | hurt `[WHO]` by `[N]` | hero, 1; or "knock out" | Hit flash |
| `win` | win the level | Optional exit name for games | Level-clear card |
| `lose` | end the attempt | Optional message | Retry card |
| `setGameFlag` | remember `[FLAG]` (for the whole game) | New names are created by typing | — |
| `startBattle` | start a battle with `[trainer / wild species]` | Battle kit | Battle transition |
| `startRace` | start the race `[race]` | Kart kit or foot race | Countdown |

Every action row has two optional tails: `after [SEC] s` and `[show it]`.

### 4.2 Proposed additions (P2)

| id | Sentence | Why |
|---|---|---|
| `setBehaviour` | make `[GROUP]` `[pace / chase / sleep / guard / flee]` | Alarms, waking statues, stealth |
| `setSpeed` | make `[GROUP]` move `[× speed]` | Speed-up phases (maps to `ctx.motion.setSpeed`) |
| `setProp` | set `[GROUP]`'s `[setting]` to `[value]` | Generic escape hatch: change colour, light on/off, bounce strength |
| `shake` | shake the screen `[a little / a lot]` | Juice |
| `sound` | play the sound `[sound]` | Juice (today only via a buzzer part) |
| `timerShow` | start a `[SEC]` s countdown on screen; when it ends `[run rule]` | Timed challenges in one card |
| `objective` | show the goal text `[TEXT]` / tick the goal `[name]` | Custom objectives |
| `lock` / `unlock` | lock / unlock `[GROUP]` (doors, level doors) | Key-style gating by rule |
| `gravity` | set gravity to `[low / normal / high / flipped]` | Space sections |
| `stopRule` / `runRule` | turn the rule `[name]` off / run it now | Chaining and cancelling |

### 4.3 "Show it" (the automatic look-at)

When ticked, the action is wrapped in a micro-cutscene: letterbox in, the camera glides to frame the action's targets, the action plays, 1 s hold, glide back. The Wire tool ticks it automatically when the target is more than 25 m from the source or not in line of sight at creation time, so far-away consequences are never missed. One checkbox, no authoring.

---

## 5. Conditions ("and only if …")

| Sentence | Stored `if` entry |
|---|---|
| `[COUNTER]` `[is at least / is at most / is exactly / is not]` `[N]` | `{var, op, value}` |
| the game remembers `[FLAG]` / does not remember `[FLAG]` | `{flag, is}` |
| the hero is holding `[ITEM]` / has `[N]` × `[ITEM]` | `{item, n}` |
| the hero is inside `[ZONE]` / is not inside | `{zone, inside}` |
| `[SIGNAL]` is on / is off | `{channel, on}` |
| `[N]` or more of `[GROUP]` are still there / are gone | `{group, alive / gone, n}` |
| `[GROUP]` is open / closed / moving / stopped | `{group, state}` |
| the hero has the power `[power]` | `{power}` |
| it is `[day / night]` | `{time}` |
| a `[N]` % chance | `{chance}` (seeded, same in replays) |

Several conditions are joined by **and** by default; a toggle on the card switches the set to **any of these**.

---

## 6. Wire tool defaults

### 6.1 Gesture

1. Press `C` (or the Wire button on the selection's floating bar).
2. **Drag from the cause to the effect.** The cause can be one part, a multi-selection, an existing group or a zone.
3. On release a finished rule card pops up at the drop point with the default sentence and, under it, **two or three alternative sentences as chips**. Click a chip to swap; click away to accept.

That is two actions for the default. No dialog, no naming step: groups are named from their contents ("Coins 1"), rules from their sentence.

Modifiers: dragging from several parts means **all of**; holding `Shift` on release means **any of**. Dropping on empty ground offers the "world" actions (say, music, weather, win, spawn here). Dragging from the top bar's clock icon starts a time trigger. Dragging onto an existing card's THEN area adds an action to that rule.

### 6.2 Choosing the trigger (from the cause)

| Cause | Default trigger | Alternatives offered |
|---|---|---|
| One collectible | `collectedAny` "collects [it]" | — |
| Several collectibles / a collectible group | `collectedAll` | collects N of · collects any of |
| One enemy | `defeatedAll` "[it] is defeated" | is hit |
| Several enemies | `defeatedAll` | N of are defeated |
| Button, pressure plate, lever, tripwire (has a signal) | `channelOn` on its own signal (a private one is assigned if it still uses a shared letter) | turns off · stands on |
| Plain terrain or platform | `stoodOn` | is hit (ground pound) |
| Breakable (crate, vase, cracked wall) | `broken` | is hit |
| Hittable block or target | `hit` | — |
| Trigger zone | `enter` (hero) | leaves · an enemy enters · an item is brought in |
| NPC | `talkedTo` | talk ends on branch… |
| Checkpoint | `checkpoint` | — |
| Something that moves | `moverArrived` (the end) | arrives at stop… · is stood on |
| Door or chest | `channelOn` "is opened" | — |
| Goal star / objective | `objectiveDone` | collects it |
| Water | `enter` "the hero enters the water" | leaves |
| Vehicle or mount | `enter` "the hero gets on" | gets off |

### 6.3 Choosing the action (from the effect)

Evaluated top to bottom; first match wins.

| # | Effect is… | Default action | Alternatives offered |
|---|---|---|---|
| 1 | Already marked "Starts hidden" | `appear` | — |
| 2 | Has motion set to start "When a rule says" or currently stopped | `motionStart` | reverse · stop |
| 3 | Has motion that is running | `motionStop` (switch-type cause: toggles start/stop) | reverse · vanish |
| 4 | Door, gate, cage, chest, bridge-that-extends (`accepts: open`) | `open` | close · vanish |
| 5 | Water with level marks | `waterLevel` → next mark up | drain · vanish |
| 6 | Water without marks | `waterLevel` drain (creates Low and High marks) | vanish |
| 7 | Enemy or enemy group, visible | `vanish` when the cause is a switch; `appear` when the cause is a zone ("ambush": they are set Starts hidden) | make them chase · hurt |
| 8 | Spawner | `spawn` | — |
| 9 | NPC | `say` (opens the text for typing) | appear · start battle |
| 10 | Light, bulb, display, buzzer, any `accepts: power` | `setChannel` on (power it) | pulse |
| 11 | Hazard (spikes, laser, flame, saw) | `vanish` (turn it off) | toggle · stop moving |
| 12 | Camera volume or camera mark | `cameraHint` / `playCutscene` | — |
| 13 | Checkpoint | `checkpoint` | teleport hero here |
| 14 | Entrance, teleporter pad | `teleport` hero there | — |
| 15 | Goal star, key, or any collectible | `appear` (sets Starts hidden) | spawn a copy |
| 16 | Level door / portal | `open` (unlock) | — |
| 17 | Trigger zone or volume | `appear` (enable it; sets Starts hidden) | vanish |
| 18 | Plain solid terrain or platform, **reward-type cause** (collect, defeat, broken, objective, talkedTo) | `appear` (sets Starts hidden) | vanish · start moving |
| 19 | Plain solid terrain or platform, **switch-type cause** (button, plate, lever, stoodOn, hit, enter) | `toggle` (stays visible at start) | appear · vanish |
| 20 | Anything else | `toggle` | appear · vanish |

When a default sets "Starts hidden" on the target, the card says so in a one-line note with **Undo that** ("Bridge now starts hidden").

### 6.4 The pair matrix (most common pairs, final sentence)

| Cause ↓ / Effect → | Plain platform | Door / gate | Moving thing | Enemies | Water | NPC |
|---|---|---|---|---|---|---|
| Coins (several) | all collected → appear | all collected → open | all collected → start moving | all collected → vanish | all collected → raise | all collected → says … |
| Enemies (several) | all defeated → appear | all defeated → open | all defeated → start | all defeated → (second group) appear | all defeated → drain | all defeated → says … |
| Button / plate | pressed → toggle | pressed → open | pressed → start/stop | pressed → vanish | pressed → next level mark | pressed → says … |
| Trigger zone | enters → appear | enters → close (trap!) | enters → start | enters → appear (ambush) | enters → raise | enters → says … |
| Breakable | broken → appear | broken → open | broken → start | broken → appear | broken → drain | — |
| NPC | talked to → appear | talked to → open | talked to → start | talked to → start battle | talked to → drain | — |
| Mover | arrives → appear | arrives → open | arrives → start (chain) | arrives → vanish | arrives → raise | — |

Two defaults worth calling out because they encode good level design: **zone → door closes** (the arena lock-in) and **zone → enemies appear** (the ambush). The alternatives chip always offers the opposite.

### 6.5 Once or every time

Reward-type triggers default to **Once**; switch-type to **Every time**. For switch-type causes with `toggle`/`open`, the Wire tool also adds the matching "turns off → close" pair when the switch is a hold-type (pressure plate), as an `otherwise`-style second line on the same card: "…and when it turns off, close [Gate]".

---

## 7. Rules panel UX

| Feature | Design | P |
|---|---|---|
| Where | Inspector tab **Rules**. With a selection: only rules that mention it (as cause or effect). With nothing selected: every rule in the level, searchable, grouped by trigger kind or by area. | P1 |
| Wires in the view | Selecting a part draws curved arrows cause → effect in each rule's colour, with a small sentence tag at the midpoint. Wires for everything show while the Wire tool is active or the "Paths and wires" layer eye is on. Arrows animate (dots travel) in the direction of cause. | P1 |
| Hover both ways | Hover a card: its parts glow in the view. Hover a wire: its card highlights. Click a wire: the card opens for editing. | P1 |
| New rule without wiring | **+ Rule** at the top of the tab: a blank card, trigger picker first (grouped: Collecting · Fighting · Places · Switches · Time · Story · Game). | P1 |
| Recipes | **+ From a recipe** lists the 30 recipes of §8: pick one and click blanks to fill, or place it as a ready-made stamp. | P1 |
| Test-fire | Card button; runs the THEN actions in the Preview clock and resets on Reset. | P1 |
| Rule log (play) | `F9`: rolling list "0:42 Bridge appears — fired", "0:51 Gate — conditions not met (Keys is 0)". Returning to the editor, clicking a line opens the card. | P1 |
| Counters | A **Counters** section lists named numbers with start value, Show on HUD (icon, label), Saved with the game yes/no. Created on first use by typing a name in any `[COUNTER]` blank. | P1 |
| Signals | A **Signals** section lists named signals and who sends and listens; A–H shown as "Signal A…H". Private signals created by the Wire tool are hidden here unless "Show all" is on. | P1 |
| Broken references | A rule whose group or zone no longer exists turns red, is skipped at runtime, and offers "Pick a replacement" or "Delete". Never deleted silently. | P1 |
| Turn off | Toggle a rule off for testing without deleting. | P1 |
| Game rules | A rule moved to "game rules" lives in the GameProject and runs in every level (for flags, global counters, kit events). | P2 |
| Explain | "What happens when…": click any part ▸ **Explain** lists, in order, everything that can affect it and everything it causes. | P2 |
| Comments | Sticky notes on cards. | P3 |

---

## 8. Thirty recipes

Each recipe is a rule (or two), a ready-made stamp in the **Recipes** shelf, and a line in the "+ From a recipe" list. "Wire" means the two-action gesture of §6; counts exclude placing the parts.

### Platforming and secrets

| # | Name | Sentence(s) | Parts | How it is built |
|---|---|---|---|---|
| 1 | **Coin bridge** | When the hero collects all 6 of *Bridge coins*, make *Bridge* appear. | 6 coins, a platform | Box-select coins, wire to platform (default) |
| 2 | Red-coin star | When the hero collects all 8 of *Red coins*, make *Star* appear (show it). | 8 coins, goal star | Wire coins → star |
| 3 | Clear the camp | When all 4 of *Camp guards* are defeated, open *Cage*. | Enemies, cage | Wire enemies → cage |
| 4 | Ambush | When the hero enters *Clearing*, make *Bandits* appear and close *Gate*. When all of *Bandits* are defeated, open *Gate*. | Zone, enemies, gate | Zone → enemies (default ambush); zone → gate (default close); enemies → gate |
| 5 | Crumbling path | When the hero stands on *Tiles*, make that tile vanish after 0.6 s for 4 s then return. | Tiles group | Wire a tile to itself; choose "vanish for…" |
| 6 | Ground-pound secret | When *Cracked slab* is hit by a ground pound, make *Slab* vanish and make *Hidden stairs* appear. | Slab, stairs | Wire slab → stairs, add action |
| 7 | Step-on elevator | When the hero stands on *Lift*, start *Lift* moving. When *Lift* arrives at the end, send *Lift* the other way after 2 s. | Platform with a path | Motion tab "Starts: when stepped on" writes rule 1; wire lift → itself for the return |
| 8 | Timed dash | When *Blue button* turns on, make *Blue blocks* appear, then make *Blue blocks* vanish after 8 s. | Button, blocks | Wire button → blocks, pick "appear", add "vanish after 8" |
| 9 | Key and lock | When the hero stands on *Lock plate*, and the hero has 1 × Key, take 1 × Key and open *Vault door*. Otherwise say "It needs a key." | Plate, door | Wire plate → door, add condition and otherwise |
| 10 | Five-switch gate | When *Counter Switches* reaches 5, open *Great gate*. Plus: when any of *Switches* is hit, add 1 to *Switches* (once each). | 5 switches, gate | Wire switches → gate with Shift (any), change action to "add 1"; wire counter → gate. Or use `allAtOnce` (P2) in one card |

### Motion and timing

| # | Name | Sentence(s) | Parts | How it is built |
|---|---|---|---|---|
| 11 | Chain reaction | When *Platform A* arrives at the end, start *Platform B* moving. | 2 movers | Wire A → B |
| 12 | Drawbridge lever | When *Lever* turns on, start *Drawbridge* moving. When it turns off, send *Drawbridge* the other way. | Lever, swing-motion bridge | Wire lever → bridge |
| 13 | Train on demand | When the hero enters *Station*, start *Train* moving. When *Train* arrives at stop *Station*, stop *Train*. | Zone, group with shared track | Wire zone → train; node bubble "Send signal" on the station node |
| 14 | Saw corridor off-switch | When *Red button* turns on, stop *Saws* and make *Lasers* vanish for 6 s then return. | Button, hazards | Wire button → saws; add action |
| 15 | Speed-up finale (P2 action) | When the hero collects 3 of *Tower stars*, make *Lava* move ×2 and change the music to *Chase*. | Stars, rising lava with motion | Card |
| 16 | Beat blocks | Every 2 seconds, switch *Blocks A* between there and gone, and switch *Blocks B* between there and gone. (B starts hidden.) | 2 block groups | "+ Rule" ▸ Time ▸ every; click both groups |

### Water

| # | Name | Sentence(s) | Parts | How it is built |
|---|---|---|---|---|
| 17 | Flood the chamber | When *Valve* is hit, set *Chamber water* to *High* over 5 s (show it). | Valve, water with marks | Wire valve → water (default: next mark up) |
| 18 | Drain to reveal | When all of *Plug guards* are defeated, drain *Moat*; then make *Sunken chest* appear after 3 s. | Enemies, water, chest | Wire enemies → moat; add action |
| 19 | Tide clock | Every 20 seconds, set *Sea* to *High* over 6 s; then set *Sea* to *Low* over 6 s after 10 s. | Sea with marks | Time rule |
| 20 | Blob ferry | When the hero enters *Blob 1* (water), start *Blob 1* moving. When *Blob 1* arrives at the end, send it the other way after 3 s. | Water blob with a path | Wire blob → itself |

### Enemies, bosses, arenas

| # | Name | Sentence(s) | Parts | How it is built |
|---|---|---|---|---|
| 21 | Three-wave arena | Enter *Arena* → close *Doors*, make *Wave 1* appear. All of *Wave 1* defeated → make *Wave 2* appear. All of *Wave 2* defeated → make *Boss* appear (show it). *Boss* defeated → open *Doors*, give 1 × star. | Zone, doors, 3 enemy groups | Five wires |
| 22 | Alarm (P2 action) | When the hero enters *Spotlight*, turn *Signal Alarm* on, make *Guards* chase, change the music to *Alert*. | Moving zone (camera-volume style with motion), guards | Card |
| 23 | Boss phases | When *Counter Boss hits* reaches 3, make *Shield pylons* appear and start *Arena floor* moving. Plus: when *Boss* is hit, add 1 to *Boss hits*. | Boss, extras | Two cards |
| 24 | Mercy platforms (P2 trigger) | When the hero is knocked out, and *Counter Tries* is at least 3, make *Helper blocks* appear. Plus: when the hero is knocked out, add 1 to *Tries*. | Hidden blocks | Two cards; counter not reset on retry |

### Story, quests, game layer

| # | Name | Sentence(s) | Parts | How it is built |
|---|---|---|---|---|
| 25 | Fetch quest | When the hero talks to *Mossby*, and the hero has 6 × Acorn, take 6 × Acorn, give 1 × star, remember *helped Mossby*. Otherwise Mossby says "Six acorns, please!" | NPC, 6 items | Wire NPC → ground (say), add condition; or write it in the dialogue editor with `/give` |
| 26 | Remembered shortcut | When the game remembers *bridge fixed*, make *Bridge* appear. Plus, elsewhere: when *Lever* turns on, remember *bridge fixed*. | Lever, bridge (possibly different levels) | Two cards; flag name typed once, picked the second time |
| 27 | Level intro | When the level starts, play the cutscene *Fly-by*; then say "Find the three bells!" | — | Level settings ▸ Intro writes it |
| 28 | Secret exit | When the hero collects *Moon key*, make *Moon door* appear. *Moon door* leads to the level *2-S*; the Game Board draws a dashed unlock arrow automatically. | Key, level door | Wire key → door; door's Leads to |
| 29 | Rival encounter (Battle kit) | When the hero enters *Bridge zone*, and the game does not remember *beat Rook*, Rook says "Not so fast!", then start a battle with *Rook*. | Zone, trainer NPC | Wire zone → NPC, pick "start battle" |
| 30 | Race the clock | When the hero stands on *Start pad*, start a 45 s countdown, make *Ring trail* appear. When the hero collects all 12 of *Ring trail*, give 1 × star. When the countdown ends, make *Ring trail* vanish. | Pad, 12 rings | Wire pad → rings; rings → ground (give); `timerShow` (P2) or a `timer` rule guarded by a signal |

### 8.1 Stored form of recipe 1 (for implementers)

```json
{ "id": "r1", "name": "Bridge appears", "once": true,
  "when": { "on": "collectedAll", "group": "Bridge coins" },
  "then": [ { "do": "appear", "group": "Bridge", "fx": "poof", "show": false } ] }
```
Parts: six coins with `props.$group = "Bridge coins"`; the platform with `props.$group = "Bridge"`, `props.$hidden = true`.

Recipe 9:
```json
{ "id": "r9", "name": "Vault door", "once": true,
  "when": { "on": "stoodOn", "group": "Lock plate" },
  "if":   [ { "item": "key", "n": 1 } ],
  "then": [ { "do": "take", "value": "key", "n": 1 }, { "do": "open", "group": "Vault door" } ],
  "else": [ { "do": "say", "text": "It needs a key." } ] }
```
Note: with an `else`, `once` latches only after the THEN branch runs.

---

## 9. Part contract: `def.emits` and `def.accepts`

The Wire tool reads these to choose defaults; the sentence pickers read them to filter choices (a rock never offers "open").

| Part family | `emits` | `accepts` |
|---|---|---|
| Any part (World default) | `stoodOn` if solid | `appear`, `vanish`, `toggle`; `motionStart/Stop/Reverse` if it has `$motion`; `teleport` |
| Collectibles | `collected` | defaults + (spawnable) |
| Enemies | `defeated`, `hit` | defaults + `hurt`, `setBehaviour` |
| Breakables | `broken`, `hit` | defaults + `hurt` (break it) |
| Buttons, plates, levers, tripwires | `channelOn`, `channelOff`, `stoodOn`/`hit` | defaults + `setChannel` (force state) |
| Doors, gates, cages, chests | `channelOn` (opened) | defaults + `open`, `close`, `lock`, `unlock` |
| Movers (anything with `$motion`) | `moverArrived` | motion verbs, `setSpeed` |
| Water | `enter`, `leave` | defaults + `waterLevel` |
| Volumes | `enter`, `leave` | defaults |
| NPCs | `talkedTo` | defaults + `say`, `startBattle` |
| Checkpoints | `checkpoint` | `checkpoint` |
| Spawners | — | `spawn` |
| Lights, displays, buzzers | — | `setChannel`, `pulse` |
| Entrances, pads | `enter` | `teleport` (as destination) |
| Goal star | `collected`, `objectiveDone` | defaults |

`entity.onRuleAction(verb, args, ctx)` handles family verbs; the World-level `setActive` handles appear/vanish for everything, so **no part needs custom code to be wired**.

---

## 10. Legacy signals and the Sparkwire gadgets

| Topic | Rule |
|---|---|
| Channel letters | Kept. Shown as "Signal A"…"Signal H". Old levels play unchanged. |
| Named signals | New; any text. The channel control in the Part tab becomes a dropdown with A–H, existing names and "New…". |
| Gadgets ↔ cards | A gadget output is a signal, so `When [Signal] turns on` reads it; a card action `turn [Signal] on` feeds a gadget input. Either side can drive the other. |
| Wires for signals | The view also draws wires between parts that share a signal (thin, grey) so old-style links become visible for the first time. |
| Suggest a card | Selecting a simple gadget chain (e.g. comparator → channel → door) offers "Turn this into a rule" when an exact card equivalent exists. P3 |
| Which to teach | Onboarding teaches cards only. Gadgets live in the palette under Machines ▸ Sparkwire for tinkerers. |

---

## 11. Limits and errors, in plain words

| Engine limit (3.2) | What the maker sees |
|---|---|
| 64 actions per frame | Budget meter amber at 32. In the rule log: "Too much happened at once; 5 actions waited one frame." Nothing is dropped; overflow is deferred to the next frame. |
| Cascade depth 8 | "These rules keep setting each other off" with the loop listed and highlighted as a ring of wires; the last link is paused. The editor detects obvious loops at authoring time and warns on the card. |
| Group is empty at start | Card note: "*Bridge coins* has no parts, so this can never happen." |
| `collectedN` with N larger than the group | N is shown in red with "only 6 in this group"; one click sets it to "all". |
| Target already in the requested state | Silent (appear on something visible does nothing). |
| Rule on a part that a previous rule vanished | Still runs; "vanished" parts keep their group membership. |

Determinism: rules run in list order within a frame; `chance` uses the seeded `ctx.rng`; the rule log and replays therefore match exactly.

---

## 12. Priorities, dependencies, open decisions

| Item | P | Needs |
|---|---|---|
| 22 triggers, 31 actions, conditions, once/every, else | P1 | Rules 3.2, Groups |
| Wire tool with the default tables of §6 | P1 | `def.emits/accepts`, `setActive` |
| Rules tab, coloured wires, test-fire, F9 log, counters, signals, broken-reference handling | P1 | Editor shell (editor_ux §3) |
| 30 recipes as cards and stamps (22 need P1 vocabulary only; 15, 22, 24 and the one-card forms of 10 and 30 need P2 items) | P1 | Stamps carrying rules (editor_ux §15.2) |
| "Show it" look-at | P1 | director.js, camera 3.8 |
| Proposed triggers §3.1 and actions §4.2 | P2 | Rules-stream sign-off |
| Game rules, Explain, gadget-to-card conversion, comments | P2/P3 | Game layer 3.7 |

Open decisions:

1. Should `vanish … for N s then return` be one action with a `for` field (as written) or two actions? One is friendlier and is assumed here; needs a `for` key on `then` entries.
2. `appear` styles (`fx`) and `show` are extra keys on `then` entries; add to CONTRACTS3.
3. Private signals for wired switches: auto-assigned names such as `~btn3` hidden from the Signals list; confirm the `~` prefix convention.
4. `once` with `else`: latch only after THEN (assumed).
5. Overflow past 64 actions per frame: defer rather than drop (assumed; PLAN3 only states the cap).
