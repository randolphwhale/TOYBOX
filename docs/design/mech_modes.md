# Sports and play modes: audit and v3 design

Scope: carry/sports props, Match Day, volley sports, bowling/golf scorecards, decathlon, bat-and-base, Party Cup, arcade, music, Daily Box, waves/boss rush, mutators, racing on foot, plus challenge modes (medals, ghosts) and new modes.

Priorities: **P1** must, **P2** should, **P3** nice. All names are original. Real sports are named only as the kind of rules being modelled.

---

## 0. The diagnosis in one page

Every mode today is a self-contained island built on the same pattern: one controller part, 3 to 8 props, a single "skill 1-5" number, and a win channel. They work, and several are surprisingly complete as rules (tennis scoring, ten-frame bowling, force-outs). But a maker cannot build a *game* around any of them, because:

| Gap | Evidence in code |
|---|---|
| Rules are fixed, only length and skill are exposed | `match_controller` has 5 props, `bnb_controller` 5, `decathlon_controller` 3, `circuit_start_gate` 6 |
| AI is one scalar | every AI multiplies run speed and aim error by `skill`/`difficulty` (`match.js` l.132-175, `volley.js` l.536-575, `athletics.js` l.700-708, `racing.js` l.376) |
| The player's role is fixed | always RED in Match Day, always the batter in bat-and-base (rival half-innings are dice rolls, `athletics.js` l.970-975), always the near side in volley |
| No meta-structure | no tournament, league, cup, bracket, season, unlocks. Party Cup is the only multi-round structure and it is hard-wired to 3 competitors |
| Records are scattered | `toybox.scorecards.v1`, `toybox.athletics.v1`, racing keeps nothing; no ghosts anywhere (the only "ghosts" in the codebase are toy base-runners) |
| Nothing is deterministic | `Math.random()` throughout, `setTimeout` in `Referee.whistle` (ignores pause) |
| Content lists are hard-coded | `waves.js` boss lists cover 9 of 16 franchises; `racing.js` `VEHICLES` is a fixed 8; party `games` prop is a free-text id list |
| Modes do not talk to rules | each has its own `winChannel`; no rule-card triggers or actions |

The fix is not sixteen separate rewrites. It is **one shared Mode Core** (section 2) that every mode plugs into, then per-mode content depth (sections 3 to 15).

### The five biggest ideas

1. **Mode Core**: one ruleset schema, one roster/AI-personality system, one scoreboard, one records/medals/ghost service, shared by every mode.
2. **Cup Maker**: a playlist/bracket/league builder that chains *any* mode events (a match, a hole, a micro-game, a wave arena, a time trial) into a tournament with a points table. This is what turns a mode into a game.
3. **Record-a-Rival**: the maker runs their own course in test play and the recording becomes an AI rival, a medal ghost, and the medal thresholds. Zero-config opponents for foot races, time trials and athletics.
4. **Party Board + maker micro-games**: micro-games 8 to 24, plus a `party_stage` part that lets makers build their own micro-game from rule cards, plus a dice board that strings them together.
5. **Box Recipes**: the Daily Box generator grows from 35 linear chunks to a tagged 240-chunk grammar with shapes (line, tower, hub, loop), maker-authored chunks, and a recipe part so a maker can put "endless mystery level" nodes in their own game.

---

## 1. Audit: what exists and how deep it is

Depth score: 1 = token, 2 = working toy, 3 = complete single activity, 4 = configurable mode, 5 = game-worthy.

| Mechanic | Files | Content today | Maker props | Depth | Honest verdict |
|---|---|---|---|---|---|
| Carry | `systems/carry.js` (162 l.), `systems/props.js` | pick up, overhead/hand carry, charge throw with arc assist and 30 deg soft aim, drop, kick check | per prop: mass, bounce, throwSpeed, carry | 3 | Solid verb. No catch, no pass-to-teammate, no lob/fast choice, no two-hand heavy carry, no stacking |
| Sports props | `franchises/champ/props.js`, `goals.js`, `gear.js`, `mechs.js` | 16 balls + puck, frisbee, shuttlecock, curling stone, cone, shot put; 15 goal parts; ~19 sports gear; 18 mechs | goal: team, points, tag, accepts, resetBall | 3 | Widest content in the game, but mostly *unruled*: frisbee, curling stone, cricket wickets, end zone, lacrosse stick, discus, ski jump and foosball rod have no game that uses them. Balls differ by 5 numbers only |
| Goal framework | `systems/sports.js` (281 l.) | box, ring, target sensors; pins with chain topple; ball reset | above | 3 | Clean and reusable. Goal `team` is `player/rival` while Match Day uses `red/blue` |
| Match Day | `systems/match.js` (472 l.), `_base/games.js` | 4 sports (soccer, kickball, hockey, hoops); roles keeper/defender/striker/mid; referee; kickoff, golden goal, out-of-play | sport, teamSize 1-6, time, difficulty, winChannel | 3 | Soccer/kickball/hockey are the same code with a 6-number `TUNE` row. No fouls, halves, set pieces, substitutions, stats, stamina, special moves. One chaser per team, the rest hold formation |
| Volley | `systems/volley.js` (674 l.), `_base/w6_volley.js` | 5 sports (tennis, volleyball, badminton, table tennis, dodgeball); real tennis scoring; bounce rules; shot prediction marker; partner AI | sport, target, skill, autoSwing, giveRacket, balls, winLevel | 3.5 | Best rules fidelity. One shot type (aim = facing, jump = smash). No spin, lob, drop shot, serve minigame, doubles rotation, sets |
| Bowling | `systems/scorecards.js` (359 l.), `_base/w6_scorecards.js` | correct ten-frame scoring, lanes, card overlay, best score | lane only | 3 | Solo only. No opponent, no spin/hook, no variants, no oil/lane types |
| Golf | same | tee, flag, par, stroke counting, OOB, max strokes, putter charge + aim arrow; 3 mini-golf obstacles + bumper | hole, par, next | 3 | Putting only. One club, no wind, no lies, no opponent, no course object (holes are linked by number props) |
| Decathlon | `systems/athletics.js` (1197 l.) | 10 events (sprint, hurdles, relay, swim, long jump, high jump, trampoline vault, javelin, shot put, archery); medals by threshold; 0-1200 points; bests persisted | per lane: length; controller: radius, winLevel | 3.5 | Events are genuinely different verbs. But solo against thresholds: no rival athletes in lanes, no crowd, fixed event set |
| Bat-and-base | same | pitches (fast, lob, curve), swing timing = direction/power, 8 fielders, force and tag outs, fly catches, home runs, innings | innings, skill, fence | 3 | You only ever bat. Runners are automatic. Rival batting is simulated. No lineups |
| Party Cup | `systems/party.js` (930 l.), `_base/w6_party.js` | 8 micro-games (Coin Scramble, Hot Bomb, Pin Panic, Tumble Tiles, Target Rush, Treat Feast, Ring Dash, Ball Hoard); 2 fixed rivals; stars; podium cutscene | rounds, roundTime, difficulty, radius, games (text), autoStart, winLevel | 3.5 | Games are well differentiated. But always free-for-all of 3 on a flat disc, all 45 s score-chases except two, rivals have no personality, list is not maker-extensible |
| Arcade | `ui/arcade/*` (769 l.) | 6 games at 160x144 (Brick Bopper, Hop Lane, Star Shoo, Wiggle, Beat Tapper, Sky Stacker); Multicade; attract mode on the cabinet screen | target score, channel, glow | 3 | Charming, each game about 70 lines. No high-score table, no tickets, no progression, no maker content |
| Music | `systems/music.js` (51 l.), `_base/fun.js` | note block, note pad, floor piano, 8-step sequencer, 4-note melody lock; 6 instruments; 10 voices; pentatonic two octaves; jukebox with 5 background styles | note, voice, pattern, bpm, melody | 2 | Toys, not a mode. No shared beat clock, no songs, no rhythm game, instruments all play the same way (stick = note) |
| Daily Box | `systems/boxgen.js` (281 l.), `_base/w6_boxgen.js` (252 l.) | about 35 chunks (23 neutral, about 12 franchise-specific, one each); 8-12 chunks in a wandering line; 3 difficulties; 2 mutators; 3 tokens; bot-verified routes; seed strings; daily rotation | panel: seed, difficulty, world | 3 | Strong bones (deterministic, verified, opens in editor). But linear only, all on-foot hop-and-walk, repeats within a week, no records, not usable inside a maker's game |
| Waves | `systems/waves.js` (194 l.), `_base/logic.js` | 5 presets; text spec `a*3, b | c`; intermissions; boss intros; per-wave channels; reward heart/coin; loop | preset, waves, startOn, radius, channels, reward | 3 | Spawns in a ring and waits for clear. No score, no modifiers, no between-wave choices, no endless scaling. Boss rush list is hard-coded and stale |
| Mutators | `systems/mutators.js` (139 l.) | 11 (lowGrav, bigHeads, bouncy, oneHit, mirror, coinsplosion, giantEnemies, tinyPlayer, tinyEnemies, turbo, speedy) | dice: mode, count, maxRolls, ticks | 2.5 | Half are cosmetic or number tweaks. Only 6 are safe for the generator. No categories, no score multipliers, no zones |
| Racing on foot | `systems/objectives.js` race, `magic.js` `race_ring`/`finish_line`, `athletics.js` lanes, `racing.js` | numbered rings + finish, optional time limit; Grand Circuit starts on foot after 6 s but all rivals drive | ring index, time | 2 | There is no foot-race *opponent* anywhere. No medals, no ghost, no splits |

Cross-cutting bugs and rough edges to hand to owners (not design, but found while auditing):

- `Referee.whistle` uses `setTimeout`: whistles fire while paused.
- `MINI_BOSSES` / `BOSSES` in `waves.js` are literal id lists: new franchise bosses never join the rush. Should be a registry query on a `boss` / `miniboss` tag.
- Party `games` is a comma text field listing ids; needs a multi-check picker (Wave 2 props stream).
- `match.js` spawns missing goals/ball/players silently; makers get no editor warning that their field is incomplete. Needs a controller "checklist" gizmo.
- Bat-and-base toy runners are named `ghosts` in code; rename before a real ghost system lands.

---

## 2. Mode Core (P1, new `src/modes/`)

One small set of services. Each existing system keeps its own play logic and adopts these in place of its private equivalents.

### 2.1 Services

| Service | API sketch | Replaces |
|---|---|---|
| `Ruleset` | `defineMode({id, label, options:[{key, type, default, min, max, choices, group, help}], presets:{name: {...}}})`; `ctx.modes.rules(host)` returns merged values: preset, then controller props, then level settings, then Cup overrides | ad hoc `S.sport ?? P.sport` merging in each system |
| `Roster` | `{sides:[{id, name, color, crest, members:[{name, look, persona, stats}]}], playerSide, playerSlot}`; picked in the editor from a roster picker or generated | fixed RED/BLUE, `COMPETITORS`, `RIVAL_NAMES` |
| `Persona` | AI personality record (2.2) | single `skill` number |
| `Scoreboard` | `board.set(side, n)`, `board.clock`, `board.period`, `board.banner(text)`, `board.card(rows)`; one HUD widget with skins (digital, chalk, flip-board, arcade) | `VolleyHud`, `AthleticsHud`, `partyHud`, scorecard overlay keep their bespoke cards but mount inside the shared frame |
| `Records` | `records.submit(key, {value, better, meta})` returns `{medal, pb, rank}`; `records.best(key)`; stored in `GameSave.stats.records` when in a game, else one key `toybox.records.v1` | `toybox.scorecards.v1`, `toybox.athletics.v1` (migrated on first load) |
| `Medals` | thresholds `{bronze, silver, gold, crown}` per record key; `crown` = beat the maker | `EVENT_SPEC`, `DECA_MEDAL`, nothing elsewhere |
| `Ghosts` | `ghosts.record(player)` then `stop()` gives a blob; `ghosts.play(blob, {look, solid:false})` gives a ghost actor; section 16 | nothing |
| `Flow` | standard phase machine `idle, intro, countdown, live, break, result, done` with skippable intro, pause-safe timers (`ctx.time`, never `setTimeout`), instant-retry hook | six hand-rolled state machines |
| `Crowd` | optional stands part + cheer/gasp/chant audio layers driven by mode events (near miss, lead change, last 10 s) | per-mode `cheer` sfx |
| `Caster` | optional two-line commentary ticker fed by event templates (`{side} takes the lead!`), maker-editable phrase bank | toasts |

### 2.2 Personas (AI depth for every mode)

A persona is a small record. Modes read only the fields they understand. This replaces "skill 1-5" while keeping a 1-5 **Level** slider as the simple default (it scales all fields together).

| Field | Range | Effect across modes |
|---|---|---|
| `pace` | 0-1 | top speed, sprint use |
| `accuracy` | 0-1 | aim error, timing error |
| `reaction` | 0-1 | delay before responding to a ball, pitch, GO signal, obstacle |
| `aggression` | 0-1 | shoots early vs builds up; rams and steals vs avoids; rushes the net |
| `teamwork` | 0-1 | passes, covers, sets up a spike vs goes alone |
| `nerve` | 0-1 | performance when behind or in the last seconds (chokers and clutch players) |
| `trick` | 0-1 | uses special shots, feints, shortcuts, items |
| `mistakes` | list | scripted flaws: `falseStarts`, `overhits`, `ballHog`, `sleepyKeeper`, `fearsWater`, `showboat` |

16 stock personas ship (P1), each usable in every mode, so a maker's league has recurring characters:

| Persona | Signature | Persona | Signature |
|---|---|---|---|
| Steady Eddie | all 0.5, no flaws: the baseline | Captain Clutch | nerve 1.0, gets better when behind |
| Rocket Rae | pace 1.0, accuracy 0.3 | Wobbly Wim | nerve 0.1, falls apart at match point |
| The Wall | defence only, never crosses half | Showboat Sal | trick 1.0, celebrates early and loses the ball |
| Poacher Pim | hangs by the goal, aggression 1.0 | Professor Plot | teamwork 1.0, always makes the extra pass |
| Sleepy Sue | reaction 0.1 at the start of each period, then fine | Bulldozer Bo | rams, steals, fouls |
| Copycat Kit | mirrors the player's last successful tactic | Lucky Lu | low stats, 10% miracle shots |
| Rookie Rue | Level 1 across the board, improves each round of a cup | Old Master Om | slow, near-perfect placement |
| Hothead Hex | faster and wilder after conceding | Fair-Play Fen | never steals or bumps; hands the ball back |

Implementation notes: AI randomness moves to the seeded `ctx.rng` (Wave 1 Behaviours) so cups are fair and replays stable. A persona's `Level` also drives the rubber band: **rubber band is a ruleset option** (`off / gentle / party`), not baked into AI.

### 2.3 Rules-engine hooks (depends on Wave 1 Rules)

Triggers to add: `modeStart`, `modeEnd {won, place, medal}`, `modeScore {side, n, why}`, `modePeriod {n}`, `roundStart {game}`, `recordSet {key, medal}`, `leadChange`, `lastSeconds`.

Actions to add: `startMode {target}`, `endMode`, `addScore {side, n}`, `setRule {key, value}`, `setClock`, `mutator {id, on}`, `spawnRival`, `awardMedal`.

This is what makes modes combinable: "when blue scores, raise the water level", "when wave 3 starts, enable Low Gravity", "when the hole is sunk in par or better, the bridge appears".

### 2.4 Cup Maker (P1): the meta-mode

A `cup` object in the game project (`GameProject.systems.cups[]`) and a `cup_desk` part for single-level use.

| Field | Options |
|---|---|
| `events[]` | each `{level, target part or mode id, rules override, label}`; any mode in this doc, or a plain level played as time trial / score attack |
| `format` | `series` (points table), `knockout` (4/8/16 bracket), `league` (round robin, home and away), `ladder` (beat the rung above), `gauntlet` (lose once and out), `decathlon` (convert results to 0-1200 points) |
| `entrants` | 2-16 personas or rosters; player seeded anywhere |
| `points` | per place table (default 10/7/5/3/2/1), bonus for records, fastest lap, clean sheet |
| `between` | cutscene, shop visit, hub walk, or straight on |
| `rewards` | medal thresholds on final rank, unlock flags, trophies placed in a `trophy_shelf` part |
| `sim` | results of matches the player is not in are simulated from persona stats (seeded) and shown on a bracket screen |

UI: bracket/table screen (MenuNav), "next up" card, final podium (reuse Party podium cutscene, generalised to N). Trophies persist in `GameSave`. A world-map node can be a cup.

---

## 3. Carry and sports props

### 3.1 Carry verbs to add (owner: Feel/moves stream + `carry.js`)

| Verb | Input | Behaviour | Pri |
|---|---|---|---|
| Catch | Action while a thrown/kicked prop is within 1.6 m and approaching | snaps into carry; perfect window 0.15 s gives a "clean catch" (faster next throw, spark) | P1 |
| Pass | tap throw with a teammate in a 40 deg cone | auto-arc to their hands (uses existing `solveArc`); teammate AI catches | P1 |
| Lob / drive | tap = lob (high arc), hold = drive (flat, faster) | two readable shot shapes for every ball | P1 |
| Spin | move stick sideways during release | curve via lateral accel for 0.6 s; ball trail shows curl | P2 |
| Bounce pass / dribble | Action while carrying a bouncy ball and moving | ball bounces beside you; can be stolen; required in Hoops when `travelRule` on | P2 |
| Set down / stack | crouch + drop | places the prop upright exactly; boxes stack (Stack Attack micro-game, puzzles) | P2 |
| Two-hand heavy carry | props with mass over 4 | slower, no jump, but throw = shot-put heave | P2 |
| Hand-off | run into a teammate while carrying | instant swap; relay baton uses it | P3 |
| Kick styles | dive = power kick (exists); jump + touch = header; crouch-slide = low drive | three foot shots | P2 |

Editor props on every carryable: `catchable`, `passable`, `spin`, `owner side` (who may pick it up), `respawn` (where/when), `trailColor`.

### 3.2 Prop behaviours: make balls different to *play*, not just by numbers

| Prop | New functional behaviour | Pri |
|---|---|---|
| Frisbee (Glide Disc) | flies flat with lift, curves with spin, hovers at end; catchable only | P1 |
| Shuttlecock | drag flips it nose-first; cannot be carried by AI | exists, keep |
| Curling stone (Slide Stone) | near-zero friction on ice surface, sweeping (broom gear) reduces friction ahead | P2 |
| Football / rugby oval | random bounce direction on first ground hit | P2 |
| Mega Foam Ball | pushable by several actors; mass scales with pushers | P2 |
| Sticky Ball (new) | sticks to the first wall/actor for 3 s (tag games) | P2 |
| Bubble Ball (new) | floats up slowly; pops after 3 touches (keepy-up) | P2 |
| Magnet Ball (new) | curves toward the nearest goal of the kicker's side within 4 m | P3 |
| Bomb Ball (new) | fuse starts on first touch; scoring with it counts triple, holding it at zero stuns | P2 |
| Water Balloon (new) | bursts on impact, wets a 2 m patch (slippery; ties to elements) | P3 |
| Boomerang Bat (new) | thrown, returns; catch to chain | P3 |

Target: 20 balls/props to 30, every one with a behaviour line no other has.

### 3.3 Unruled props get a game (see sections 4 to 6)

Frisbee: Disc Dash and Disc Links. End zone + oval balls: Rush Ball. Cricket wickets + bat: Wicket Whack. Curling house + stone + broom: Slide Stones. Lacrosse stick: Scoop Ball (carry-in-net variant of Rush Ball). Foosball rod: Table Kick (rods on `$motion`, micro-game). Ski jump: athletics event. Dunk tank, trick ring: party stage props.

---

## 4. Match Day: from 4 reskins to a team-sport construction set

### 4.1 Rules options (`match_controller`, P1 unless marked)

| Group | Option | Values (default first) |
|---|---|---|
| Structure | periods | 1, 2 halves, 3, 4 quarters; switch ends on period |
| | win condition | most at time, first to N, lead by N, sudden death, best of N periods |
| | tie break | golden goal, shootout, draw allowed, replay |
| | overtime length | 60 s, 0-300 |
| Field | boundaries | whistle + restart, walls (ball rebounds), none |
| | restarts | drop ball, throw-in, corner/goal kick (P2), face-off |
| | goals per side | 1, 2, 3 (multi-goal chaos) |
| | field shape | from `match_field` size; `match_zone` volumes mark crease, key, penalty box (P2) |
| Ball | balls in play | 1, 2, 3; ball type any carryable; "golden ball" every N s |
| | scoring | per goal part `points`; long-range bonus line; own goals count |
| Players | team size | 1-6 per side, may be uneven (2 v 4) |
| | player slot | striker, mid, defender, keeper, **spectate/coach** (P2) |
| | player side | red or blue; swap at half |
| | switch player | off, manual (key), auto to nearest (P2) |
| Contact | tackles | off, shoulder, slide; fouls off/on |
| | fouls give | free kick, penalty shot, sin bin 10 s (P2) |
| | stamina | off, on (sprint drains; personas with high pace tire) (P2) |
| Extras | power shots | off, charge meter fills on passes; full = flaming shot |
| | items on field | off, boxes spawn (reuse circuit item box table) (P2) |
| | mutator per period | none, roll one |
| | rubber band | off, gentle, party |
| | crowd, caster | off/on |

Presets: "Kickabout" (walls, no fouls, 3 v 3), "League" (halves, restarts, fouls), "Chaos" (3 balls, items, mutators).

### 4.2 AI depth (P1)

- **Team brain** per side with a state: `build, attack, press, park, counter`. Chosen from score, clock and captain persona. Changes formation offsets and who presses (today: one chaser, everyone else fixed).
- **Two-chaser press** and **support runs**: the nearest free mate moves to an open passing lane (lane test = no opponent within 1.5 m of the segment).
- **Pass selection** by `teamwork`; **through balls** ahead of runners.
- **Keeper**: positions on the ball-goal line by angle, dives left/right/stays by `reaction`, distributes to an open mate, comes off the line by `aggression`.
- **Set pieces** (P2): corners, free kicks with a 3-player routine picker.
- **Formations**: 12 named shapes per team size (e.g. 3: Triangle, Line, Diamond-minus-one), maker picks per side.
- **Stats** recorded per player: goals, assists, saves, steals, distance. Shown at full time and fed to Cup Maker (golden boot trophy).

### 4.3 More sports (each a `defineMode` sport record with its own possession model, not a tuning row)

| Sport (original name) | Models | What plays differently | Uses | Pri |
|---|---|---|---|---|
| Soccer, Kickball, Hockey, Hoops | exist | split: hockey gets stick-carry possession + body checks + walls on by default; kickball becomes base-kick (moves to bat-and-base family) | | P1 |
| **Rush Ball** | gridiron/rugby-lite | carry the oval into the end zone; tackles drop it; forward pass once per play optional; 4 "downs" option | `champ_end_zone`, football, rugby ball | P1 |
| **Toss Court** | handball/netball | carry max 3 s or 3 steps, pass or shoot; no-go crease around the goal | new `match_zone` | P1 |
| **Disc Dash** | ultimate | cannot move while holding the disc; score by a catch inside the end zone; turnover on drop | frisbee, catch verb | P1 |
| **Splash Ball** | water polo | played in a pool: swim speed, lobbed shots, keeper treads | Water core | P2 |
| **Scoop Ball** | lacrosse | carry in stick net, cradle; checks knock it loose; small goals | lacrosse stick | P2 |
| **Flag Raid** | capture the flag | each side has a flag; tag = sent home; score by returning theirs | `teams.js`, new flag prop | P1 |
| **King Pad** | zone control | hold 1-3 pads; points per second while your side outnumbers on it | new `match_zone` | P2 |
| **Bumper Brawl** | sumo/ring-out teams | knock rivals off a platform; lives per side | stage hazards | P2 |
| **Sky Hoops** | 3D goals | hoops at height on moving `$motion` paths; jump pads; scoring by height tier | Motion core | P2 |
| **Table Kick** | foosball | you control rods (lanes of linked players), not one hero; top-down camera | camera `topdown` | P3 |
| **Trolley Polo** | vehicle ball | everyone rides karts/mounts and rams a mega ball | vehicles, mega ball | P2 |

Target: 4 to 12 team sports, each with at least one rule that exists nowhere else.

### 4.4 Parts to add

`match_zone` (crease/key/penalty/control volumes, P1), `match_bench` (substitutes + coach persona, P2), `match_scoreboard` (world-space board, skins, P1), `match_stand` (crowd section, capacity, team colour, P2), `match_tunnel` (team entrance cutscene, P3), `match_kit_rack` (player picks side/slot/number in play, P2). Roster editor panel: names, numbers, colours, crest (sticker), persona per player.

---

## 5. Volley sports

### 5.1 Shot vocabulary (P1): the real depth

| Shot | Input (both control schemes) | Flight | Counter |
|---|---|---|---|
| Flat drive | Attack | fast, low net clearance | be in position |
| Topspin | Attack + move forward | dips, kicks forward on bounce | stand back |
| Slice | Attack + move back | slow, low skid, curves | move in early |
| Lob | Jump-button variant (hold Action then Attack) | high, deep | smash if short |
| Drop shot | crouch + Attack | dies just over the net | sprint in |
| Smash | Attack at jump apex on a high ball | steep, fast (exists) | read the marker |
| Dive save | Dive toward a far ball | weak pop-up, you are down 0.6 s | |
| Charged shot | hold Attack before the ball arrives | +power, tighter timing | |

Timing quality (early / perfect / late) sets angle and error, shown by a 3-colour flash on the racket. AI personas choose shots (`trick`), have a weak side, and tire in long rallies (`nerve`).

Serve minigame: toss + timing bar; options `auto`, `timing`, `aimed`. Faults and lets as rule options.

### 5.2 Rules options

| Option | Values |
|---|---|
| format | singles, doubles (partner AI or rival pair), 1 v 2 handicap, rotating King of the Court (3-4 personas) |
| scoring | points to N, win by 2 on/off, tennis games, **sets** (best of 1/3/5), tiebreak, timed |
| bounces allowed | 0-3 |
| touches per side | 1-3 (volleyball: bump, set, spike with partner AI set-ups) |
| serve | alternate every N, winner serves, underhand only |
| court | size, net height, lines in/out strictness, walls in play, surface (grass fast-low, clay slow-high, ice skid, sand slow-run) |
| ball | any; multiball; speed-up per rally hit ("fever rally") |
| player side | near/far, switch ends |
| hazards | wind lanes, moving net, target tiles worth bonus points |
| assists | auto-swing, landing marker on/off, slow-ball |

### 5.3 More net/wall sports

| Sport | Rule that is new | Pri |
|---|---|---|
| **Wallop** | squash-like: both players share one side and alternate hitting a front wall above a line | P1 |
| **Bounce Ring** | round trampoline net on the ground, 360 deg play, 2 v 2, three touches | P2 |
| **Keepy-Up** | co-op with AI partners: longest rally is the score; bubble ball | P1 |
| **Foot Volley** | volleyball rules, feet and headers only (kick styles) | P2 |
| **Four Corners** | four squares, four players, one bounce in your square; miss = move down a rank | P2 |
| **Paddle Pop** | table-tennis doubles on giant tables with obstacles on the table | P3 |
| **Dodge Arena** | dodgeball upgrade: catch revives a mate, shield ball, 5 v 5, last side standing or timed | P1 |
| **Target Tennis** | solo/score: ball machine feeds, hit target tiles, medal thresholds | P1 |
| **Fort Fling** | lob over a tall wall onto a hidden side; hits on rival fort blocks score (breakables) | P3 |

Target: 5 to 12.

---

## 6. Scorecards: lanes, links and a generic card

### 6.1 Generalise the card (P1)

`defineScorecard({id, units:'frame'|'hole'|'end'|'round', count, attempts, scoreFn, par?, marks})`. Bowling and golf become two instances. New instances below reuse the overlay, bests, Records and Cup points. **Every scorecard supports 1-4 competitors** taking turns (personas play their turn in fast-forward with a skip key), with formats `stroke/total`, `match play` (win units), `skins` (carry-over pot).

### 6.2 Bowling depth

| Feature | Detail | Pri |
|---|---|---|
| Throw model | aim line + power + **hook** (spin verb): ball curves late; heavier balls hook less, carry more pin action | P1 |
| Pin physics | keep the chain model, add pin-to-pin deflection angle so splits and conversions are real | P1 |
| Ball rack | 6 balls: Feather (fast, weak carry), Classic, Heavy, Hook King, Bouncer (hops gutters), Splitter (splits in two once) | P2 |
| Lane types | wood, ice (no hook), sticky, uphill, banked curve, lane with moving gate (`$motion`), gap lane (ramp jump) | P1 |
| Variants | Ten-Frame, **Mini-Pins** (3 balls per frame, small pins), **Nine-Tap** (9 counts as strike), **Low Ball** (fewest pins, gutters = 10), **Split Clinic** (preset leaves, convert for medals), **Pin Golf** (clear the rack in fewest balls, par per rack), **Giant Pins** (you are the ball: shape-shift ball form) | P1: first three; P2 rest |
| Opponents | 1-3 persona bowlers, alternate frames | P1 |
| Editor | `bowl_lane` props: length, width, surface, bumpers, variant, rack shape (10 triangle, 6, 15 diamond, custom layout painter), ball return on/off | P1 |

### 6.3 Golf depth

| Feature | Detail | Pri |
|---|---|---|
| Clubs | Driver (long, low accuracy), Iron, Wedge (high, short, backspin), Putter; auto-suggested by distance, switch with a key | P1 |
| Swing | 3-click or hold-release meter; power + accuracy window; persona error uses the same meter | P1 |
| Lies | fairway, rough (-20% power, more error), sand (wedge only works well), ice (roll forever), mud (no roll), cart path (big bounce), water (penalty + drop); painted with the Terrain surface tool | P1 |
| Wind | off, steady, gusting; flag and grass show it | P2 |
| Green reading | slope arrows on greens within 6 m when putting | P2 |
| Course object | `golf_course` part owns ordered holes, total par, tee sets (short/long), cart paths between holes; replaces `next` props | P1 |
| Auto-par | editor button: bot plays the hole 20 times, suggests par | P2 |
| Formats | stroke, match, skins, **Speed Links** (strokes + seconds), **One Club**, **Closest to the Pin**, **Long Drive** | P1: stroke/match; P2 rest |
| Mini-golf obstacles | 4 to 24: windmill, loop, volcano, bumper (exist) + drawbridge, teleport cups, conveyor, magnet, fan, see-saw, pinball flippers, ramp jump, rotating maze, water wheel, trapdoor, pop-up moles, ice patch, sticky rug, cannon tube, split funnel, crumbling tee, moving hole, mirror portal, gravity dish | P1: 12; P2: all |
| Opponents | 1-3 persona golfers | P1 |

### 6.4 New scorecard games

| Game | Units | Verb | Pri |
|---|---|---|---|
| **Disc Links** | holes | throw the glide disc into chain baskets; par per hole; trees matter | P1 |
| **Boot Links** | holes | kick a soccer ball into wide cups: foot-golf, uses kick styles | P2 |
| **Slide Stones** | ends | slide stones to the house, sweep to extend, knock rivals out; closest scores | P2 |
| **Roll-Up** | rounds | roll balls up a ramp into ringed holes (10 to 100) | P1 |
| **Dart Wheel** | rounds | throw darts; count down from 301, finish exactly | P2 |
| **Ring Toss Row** | rounds | lob rings onto pegs at three distances | P2 |
| **Push Puck** | ends | shuffleboard on a long table; hanging pucks score more | P3 |
| **Hoop Mallet** | hoops | croquet-like: hit your ball through hoops in order, roquet for a bonus stroke | P3 |

Target: 2 scorecard games to 10.

---

## 7. Decathlon to "Field Day"

### 7.1 Structural upgrades (P1)

- **Rival athletes in lanes**: 1-7 personas run/jump/throw alongside or in turn. Lane races use Record-a-Rival ghosts scaled by persona `pace`, or pathing AI for flat lanes.
- **Heats and finals**: optional qualifying round; photo-finish slow-mo on margins under 0.1 s.
- **Maker-chosen event list**: `decathlon_controller` becomes `field_day_controller` with an ordered event picker (3 to 20 events), points table choice (0-1200 curve, or place points), and names ("Triathlon", "Mud Cup").
- **Attempts rule**: best of N for field events (1-6), fouls counted.
- **Thresholds**: default formula stays; maker can override or use "set from my run".
- **Stamina model** (option): tap-rhythm events drain; holding sprint all the way through a 400 costs the last 50 m.

### 7.2 Events 10 to 24 (each a new verb)

| Event | Verb / skill tested | Pri |
|---|---|---|
| Discus Spin | rotate the stick through 2 full circles to build spin, release on the sector line | P1 |
| Hammer Whirl | hold and whirl a tethered weight: release angle read from a sweeping arrow | P2 |
| Triple Bound | three timed presses: hop, step, jump; rhythm quality multiplies distance | P1 |
| Pole Soar | sprint, plant (crouch) in the box, hold to bend, release at vertical | P1 |
| Steeple Run | long lane with barriers and a water pit (Water core) | P2 |
| Lap Dash | 1 lap oval, stamina management, lane break after the bend | P1 |
| Wall Scramble | speed climb on a hold wall (vertical kit) with route choice | P1 |
| Hill Leap | ski jump: crouch for speed, time the take-off, hold a steady glide, land clean; distance + style | P1 |
| Sled Run | timed descent in the bobsled on a banked chute | P2 |
| Row Sprint | alternate left/right strokes in rhythm in a boat lane | P2 |
| Power Lift | stop a swinging meter three times (clean, hold, press); weight rises | P2 |
| Tumble Floor | 30 s trick routine: chains of flips/dives/wall-kicks scored by variety (style.js) | P2 |
| High Dive | jump from a tower, input flip combo, enter the water straight | P2 |
| Clay Pop | discs launch on arcs; hit them with the launcher; doubles | P1 |
| Rope Tug | mash-rhythm tug against a persona over a mud pit | P3 |
| Mud Run | obstacle lane assembled from Challenge-kit parts with a time medal | P1 |
| Medley Swim | four lengths, each with a different stroke input pattern | P3 |
| Team Relay | true relay: you run leg 1 and hand off to AI mates, or run the anchor leg | P2 |

Juice for all: stadium announcer card, slow-mo at release/take-off, measuring tape that unrolls to the mark, flag raised for foul, record line ("PB", "Gold line") drawn on the sand/field, replay button.

---

## 8. Bat-and-base

| Upgrade | Detail | Pri |
|---|---|---|
| Play both halves | fielding half: you pitch (pick type + aim + timing) or play a chosen fielder (switch to nearest), catch and throw to bases using catch/pass verbs | P1 |
| Rules option "bat only" | keeps today's quick-sim for short games | P1 |
| Runner control | hold on base, go, slide (dive), steal on the pitch; lead-off risk | P1 |
| Batting vocabulary | swing, bunt (crouch + Attack), power swing (hold), check swing; aim high/low | P1 |
| Pitch set | fast, lob, curve (exist) + sinker, wobble (random late break), change-up, bouncer; pitcher persona picks by count | P1 |
| Lineups | 3-9 batters per side with stats (contact, power, speed, arm, glove); maker-edited rosters | P2 |
| Field options | base path length, fence distance/height per sector, bases 2-5 (triangle to pentagon), ground rules (wall = double), field hazards | P1 |
| Rules options | innings 1-9, outs per half 1-5, strikes/balls counts, mercy rule, extra innings, ghost runner in extras, tie allowed | P1 |
| Variants | **Boot-and-Base** (kickball rules: roll the pitch, kick, peg runners with the ball), **Wicket Whack** (two wickets, run between them, bowled/caught/run-out; overs), **Slugfest** (home-run derby: 10 pitches, distance and target scoring, medals), **Tee Time** (hit off a tee into target zones, for small players), **Round Dash** (rounders: one swing, run as far as you dare) | P1: Slugfest, Boot-and-Base; P2 rest |
| Presentation | broadcast camera angles (fixed cam volumes), scorebook line score (exists), base-runner minimap | P2 |

---

## 9. Party Cup: 8 to 24 micro-games, formats, board, maker games

### 9.1 Framework changes (P1)

- **Competitors 2-8**, personas from the roster picker (no more two fixed names).
- **Formats per game**: `FFA`, `1 v rest`, `2 v 2` teams, `duel`, `co-op vs clock`. The cup alternates so no two rounds in a row share a format or a verb tag.
- **Verb tags** on each game (`grab, survive, aim, race, carry, rhythm, territory, tag, build, memory`) so the picker guarantees variety.
- **Arena variants**: each game declares 2-3 layouts (flat disc, tiered, islands, pool) and may request its own camera mode (`topdown`, `fixed`).
- **Round length** per game (20-90 s) and **sudden-death tiebreak**.
- **Practice mode** and a rule card with a 5 s looping demo of the bots playing.
- Rival AI per game reads persona (`aggression` = stomps and steals more; `nerve` = last-10-seconds behaviour).
- Editor: `party_host` gets a check-list game picker, competitor picker, format filter, "final round is worth double", handicap stars.

### 9.2 The 16 new micro-games

Existing 8 kept (Coin Scramble, Hot Bomb, Pin Panic, Tumble Tiles, Target Rush, Treat Feast, Ring Dash, Ball Hoard).

| # | Name | Verb tag | Format | Rule | Score | AI plan | Pri |
|---|---|---|---|---|---|---|---|
| 9 | **Paint Patch** | territory | FFA / 2v2 | 9x9 floor tiles take your colour when stepped on; ground-pound paints a 3x3; paint bombs spawn | tiles owned at buzzer | greedy nearest unowned, raids the leader's biggest block | P1 |
| 10 | **Spotlight Shuffle** | survive | FFA | one moving spotlight (two late on); points tick only inside; bodies bump each other out | seconds in light | chases centre; aggressive personas shove | P1 |
| 11 | **Bumper Bash** | tag | FFA | shrinking raised disc; dive = shove; 3 lives; fall = respawn minus a life | last standing, then lives | circle-strafe, shove whoever is nearest the edge | P1 |
| 12 | **Statue Stop** | race | FFA | creep toward a gong while the Watcher's back is turned; moving when it turns = back to start; fake-out turns late | first to gong, else distance | stop-reaction delay from persona `reaction` | P1 |
| 13 | **Thunder Rope** | rhythm | co-op/FFA | a rotating beam sweeps the disc; jump it; speeds up, reverses, adds a high beam to duck | jumps survived | jump timing error grows with speed | P1 |
| 14 | **Stack Attack** | build | FFA / 2v2 | carry crates from the centre to your pad and stack them; throw balls to topple rivals' towers | tower height at buzzer | build vs sabotage chosen by `aggression` | P1 |
| 15 | **Crown Keeper** | tag | FFA / 1 v rest | one crown: wearing it scores per second; bump the wearer to take it; wearer runs 10% slower | seconds crowned | pursuit with intercept prediction; wearer flees to open space | P1 |
| 16 | **Echo Steps** | memory | FFA | a tune lights 3 then 4 then 5... note pads; each player repeats on their own pad set; first error locks you out of that round | rounds passed | memory failure chance per extra note by persona | P1 |
| 17 | **Cannon Dodge** | survive | FFA | rim cannons telegraph (ground shadow) then fire rolling and lobbed shots; patterns escalate; hearts 3 | hits taken (fewest) | flee threat map; poor `reaction` reads late | P1 |
| 18 | **Chick Round-Up** | carry (herd) | FFA / 2v2 | chicks flee from the nearest runner; herd them into your pen by positioning; golden chick = 3; they can be scared back out | chicks in pen | flanking positions behind the chick relative to pen | P2 |
| 19 | **Balloon Brawl** | tag | FFA / 2v2 | everyone trails 3 balloons; stomp or hit to pop; popped-out players become ghosts who can trip | balloons left, then pops | targets the weakest nearby; guards own back | P1 |
| 20 | **Rising Tide** | race (vertical) | FFA | water rises; platforms pop in up a tower; highest at the buzzer wins; wet = out | height | route by next reachable platform; risk by `nerve` | P2 |
| 21 | **Splat Fight** | aim | FFA / 2v2 | snowball piles + low walls; throw to splat (catch = steal the point); 3 splats = 3 s freeze | splats landed | cover seeking, lead aim by `accuracy` | P1 |
| 22 | **Beat Stomp** | rhythm | FFA | four coloured pads each; a lane display calls pads on the beat (Beat Clock); perfect/good/miss; tempo rises | rhythm score | timing jitter from `accuracy` | P2 |
| 23 | **Parcel Panic** | carry (sort) | FFA / co-op | parcels of 4 colours drop from a chute; deliver to the matching mailbox; wrong box = -1; mailboxes swap places mid-round | deliveries | nearest parcel to nearest correct box; steals by `aggression` | P1 |
| 24 | **Star Shower** | grab | FFA | stars fall from the sky with ground shadows; catch before they land (jump catches are +1); duds stun | stars caught | shadow chasing with contest avoidance | P1 |

Reserve bench (P3, to reach 30): **Dig Site** (ground-pound mounds for gems, duds hidden), **Bumper Karts** (ram to steal stars, vehicles), **Lantern Hunt** (dark arena, find the glowing key with a light cone), **Hook a Whopper** (timing fishing duel, Home kit), **Wobble Beam** (balance on a tilting beam while balls roll in), **Mega Push** (2 v 2 push the mega ball over the line).

### 9.3 Maker micro-games (P1, the multiplier)

`party_stage` part = a volume + rule set that any maker fills with their own parts.

| Prop | Values |
|---|---|
| name, rule text, colour | shown on the rule card |
| format | FFA, teams, co-op, duel |
| length | 15-120 s |
| score source | var per competitor (`score.<slot>`), coins collected, time alive, distance along a path, goals by side |
| end when | time, first to N, last standing, all objectives |
| spawn points | `party_spawn` markers (1 per slot) |
| rival behaviour | `collect tag`, `reach target`, `chase tag`, `flee tag`, `follow path`, `use prop tag` (a small behaviour menu on top of `$ai`) |
| reset | stage contents respawn each round |

Scoring is driven by rule cards ("when competitor touches gold bar, add 3 to their score"), so a micro-game is a tiny level. Stages can live in other levels (the cup travels) or the same hub.

### 9.4 Party Board (P2)

`party_board`: a path track of spaces. Turn = roll the giant die (`fun_giant_dice` exists), walk N spaces, resolve the space, then everyone plays a micro-game.

Spaces (12): Coin +3, Coin -3, Star Stall (buy a star for 20), Swap (trade places), Warp, Duel (wager coins on a duel micro-game), Mutator (applies to the next micro-game), Chance (maker-written card deck), Shop (items: double dice, trap, shield), Trap (set by players), Event (fires a rule channel: bridge moves, board changes), Boss (co-op wave fight for a shared pot). Maker sets turns (5-30), star price, card deck text. AI moves use personas (Lucky Lu loves Chance).

---

## 10. Arcade

| Upgrade | Detail | Pri |
|---|---|---|
| High-score tables | top 5 per cabinet with 3-letter initials entry (MenuNav), seeded with persona scores; stored in Records | P1 |
| Tickets | score converts to tickets (`arcade_ticket` currency); `prize_counter` part = shop preset selling toys, stickers, costumes | P1 |
| Per-game goals | 3 medal thresholds + 3 feats per game ("clear level 3 without a miss") | P1 |
| Difficulty dial | cabinet prop: speed, lives, start level; "kid mode" | P1 |
| Cabinet forms | upright (exists), cocktail table (2-player alternate), giant wall screen (crowd watches), handheld pickup (play anywhere, pauses world) | P2 |
| World link | `channel` per threshold (bronze/silver/gold), `onGameOver` trigger, and **live outputs**: a game can pulse channels during play (bricks broken open real doors) | P2 |
| Challenge sheet | "Arcade Marathon": one credit across all cabinets, total score medal | P2 |
| **Cart Maker** | maker-built cartridges from 6 templates (paddle, hopper, shooter, maze, runner, stacker) with a 20x18 tile painter, 4 sprite slots (8x8 pixel editor), speed/lives/goal knobs; saved in `level.ext.carts` | P2 |
| Side-scroll link | Wave 1 `side2d` camera lets a real level be the "game inside the cabinet": cabinet prop `enterLevel` | P3 |

Games 6 to 16 (each a distinct input feel; 160x144, same engine contract):

| New game | Feel |
|---|---|
| **Pogo Pit** | one-button hop timing over an endless pit row |
| **Pipe Twist** | rotate tiles to connect a flow before it arrives |
| **Moon Mole** | dig down, falling rocks, air meter |
| **Dash Kart** | top-down 3-lap micro racer with drift |
| **Bubble Burst** | aim-and-match shooter from the bottom |
| **Tower Tumble** | climb as platforms scroll; springs and breakables |
| **Fork Lift** | push crates onto marks, undo button, 20 puzzles |
| **Chomp Maze** | maze collector with four chaser personalities |
| **Sling Stars** | drag-back slingshot at wobbling stacks |
| **Volley Pong Deluxe** | 1 v CPU paddle game with power-ups and curve |

---

## 11. Music and instruments: toys to a mode

### 11.1 Beat Clock (P1, core for several kits)

`ctx.beat = { bpm, bar, beat, phase, on(div, fn), quantize(t, div) }` driven by the level's music (procedural tracks expose tempo). Shared by sequencers, Challenge-kit beat blocks, Beat Stomp, Jam Stage, rhythm enemies. Rule trigger `onBeat {every}`. Level setting: BPM 60-200, time signature 3/4 or 4/4, swing.

### 11.2 Songs (P1)

`level.ext.songs[id] = { bpm, scale, bars, tracks:[{voice, steps:[...]}] }`: up to 6 tracks x 64 steps. **Song editor** = piano-roll grid in the editor (click to place, drag for length, per-track voice, copy bar). Scales: pentatonic (default, cannot sound wrong), major, minor, blues, chromatic (advanced toggle). Uses: level BGM (replaces the 5 fixed styles as an option), jukebox tracks, Jam Stage charts (auto-generated from a chosen track), melody locks, NPC bands.

### 11.3 Jam Stage: the rhythm mode (P1)

`jam_stage` part. Notes approach along 3-5 lanes on the stage floor toward the player's pads; hit with the held instrument on the beat.

| Prop | Values |
|---|---|
| song, lead track | from `ext.songs` |
| lanes | 3, 4, 5 |
| difficulty | Easy (quarter notes), Normal, Hard (as written), Maker (hand-edited chart) |
| band | 0-4 persona bandmates play other tracks; they drop out if you miss a lot, crowd reacts |
| scoring | perfect/good/miss, combo, "encore" meter; medals; fail off/on |
| modes | Play-Along, **Call and Echo** (NPC plays a phrase, you repeat), **Free Solo** (bars where anything in scale scores by variety), **Duel** (trade phrases with a rival) |

### 11.4 Instruments 6 to 16, each with a different *play verb*

| Instrument | How it plays (the point of difference) | Pri |
|---|---|---|
| Ocarina, Xylophone, Bonk Drum, Zap Keytar, Brass Honker, Plunkulele | exist: stick = note | keep |
| **Drum Throne** | sit-in kit: four directions = kick, snare, hat, crash; hold = roll | P1 |
| **Wobble-Wand** | theremin: pitch = hero height (jump, platforms, lifts), volume = move speed | P2 |
| **Slide Whistle** | pitch follows camera pitch continuously; glissando puzzles | P2 |
| **Loop Pedal** | record 2 bars of whatever you play; it loops while you layer up to 4 loops | P1 |
| **Stomp Boots** | notes from landing: jump height picks the note; turns platforming into melody | P1 |
| **Echo Horn** | plays back the last phrase heard nearby (copies NPC tunes to open melody locks elsewhere) | P2 |
| **Chime Staff** | melee swings ring a rising scale; a full 5-hit combo plays a chord that stuns | P2 |
| **Squeeze Box** | hold = sustained chord; chord by stick; powers wind parts while held | P3 |
| **Bottle Rack** | world instrument: fill bottles with water level to tune them (Water core) | P3 |
| **Bell Tower Ropes** | giant world instrument: pull ropes in sequence, heard level-wide | P2 |

### 11.5 Music-driven level parts

Melody lock: 4 to 16 notes, optional rhythm check, hint levels. `tape_deck` (records a performance in test play; plays it back as level music or as a rule trigger sequence). `conductor_stand` (step up to set the level BPM live: beat blocks speed up). `dance_floor` tiles (light in song patterns; Beat Stomp surface). `singing_npc` (carries one track; gather the band of 4 across the level to complete the song: a collectathon objective `band`). Rhythm enemies (Challenge kit) hop on `ctx.beat`.

---

## 12. Daily Box generator

### 12.1 Chunk library growth: 35 to 240

Chunk schema additions: `tags` (verbs), `role`, `socket in/out` `{w, yBand, kind:'floor'|'water'|'rail'|'air'}`, `needs` (moves or parts that must exist: wallKick, swim, ladder), `length class` (S/M/L), `safe mutators`, `secrets[]` (optional side sockets), `variants` (param ranges the seed rolls: gap width, enemy count, timing phase).

| Role | Purpose | Now | Target | Examples of new chunks |
|---|---|---|---|---|
| Opener | gentle teach of the box's theme verb | 2 | 12 | Welcome Mat, Signpost Split |
| Traverse | flat-ish movement | 8 | 30 | Rolling Logs, Conveyor Causeway, Wind Lane Leap |
| Climb | vertical gain | 4 | 30 | Ladder Lattice, Wall-Kick Chimney, Pole Swing Stack, Net Scramble, Beanstalk Spiral |
| Descent | controlled falling | 2 | 16 | Slide Chute, Bounce Cascade, Umbrella Drop |
| Hazard timing | clockwork obstacles | 5 | 36 | Crusher Corridor, Laser Skip-Rope, Flip-Panel Bridge, Beat-Block Stairs, Path-Saw Plaza |
| Clockwork foes | `$ai` pattern enemies as obstacles | 2 | 24 | Pacer Pickets, Orbit Guards, Hop Line |
| Combat pocket | small arena, gate opens on clear | 1 | 12 | Ambush Yard, Turret Court |
| Puzzle | rule-card micro-puzzle | 0 | 20 | Six-Coin Bridge, Switch Relay, Crate and Plate, Melody Gate |
| Water | swim, currents, blobs | 0 | 16 | Current Tunnel, Floating Blob Hop, Tide Stair |
| Ride | short vehicle/mount/rail segment | 1 | 12 | Minecart Dip, Grind Rail Gap, Raptor Dash |
| Carry | bring a prop through | 0 | 8 | Key Run, Bomb Courier |
| Set piece | big memorable moment | 0 | 10 | Collapsing Bridge Chase, Giant Roller, Rising Lava Shaft |
| Rest / shop | checkpoint, heart, vendor | 0 | 6 | Campfire Nook |
| Secret side | off-path token rooms | 0 | 16 | Behind the Waterfall |
| Finale | goal approach, mini-boss gate | 0 | 12 | Victory Stair, Boss Door |
| Franchise signature | 16 franchises x 8 | ~12 | 128 (counted inside the roles above where they fit; at least 4 per franchise are unique mechanics) | star: gravity planetoid hop; dune: sand-flow ramp; fold: unfold bridge |

Total distinct chunks: 240 (P1: 120 by end of Wave 3, P2: 240 by Wave 4). Variants make the effective count roughly 3x.

### 12.2 Generator upgrades

| Feature | Detail | Pri |
|---|---|---|
| Box shapes | **Line** (today), **Tower** (climb roles, exit at top), **Plunge** (descent), **Hub** (centre + 3 spokes each ending in a key, then finale), **Loop** (ends at start: becomes a foot-race track), **Maze-lite** (grid of rooms with locked edges), **Arena Ladder** (combat pockets + shops) | P1: Line, Tower, Hub; P2 rest |
| Pacing grammar | tension curve: opener, teach, test, twist, rest, combine, finale; never two chunks sharing a primary tag back to back; the box "theme verb" appears 3 times, escalating | P1 |
| Branching | fork/rejoin pairs (risky short vs safe long), secret sockets, one-way drops | P1 |
| Theme verb | each box picks 1-2 verbs (e.g. wall-kick + crushers) and biases selection, so boxes feel authored | P1 |
| Collectible plan | 3 tokens (exist) + 5 "box letters" on optional routes + coin trails that teach the line | P2 |
| Verification bot | extend to ladders, wall-kick, swim, moving platforms on paths, timed hazards (needs deterministic clockwork: Wave 1 Motion + Behaviours); every chunk x variant x safe-mutator verified in CI | P1 |
| Difficulty | 3 to 5 tiers + a numeric rating shown; per-chunk measured bot success with input noise gives a real difficulty number | P2 |
| Mutator integration | pool widens as mutators carry `reachSafe` metadata (section 14) | P1 |

### 12.3 Modes around the generator

| Mode | Rule | Pri |
|---|---|---|
| Daily Box | one seed per day; Records: time, tokens, deaths; medal thresholds from the bot's time x factor; your own ghost from the first clear; streak counter and calendar stamp sheet | P1 |
| Weekly Big Box | 25 chunks, Hub or Tower shape, 3 mutators, one sitting | P2 |
| **Box Tower** | roguelite run: 7 short boxes rising in difficulty; between floors pick 1 of 3 cards (a boon and a bane mutator pair, a heart, a suit); 3 lives; score = floors + time; seed shareable | P1 |
| Endless Stroll | chunks stream ahead and despawn behind; distance score; speed-up every 10 chunks | P2 |
| Seed Duel | same seed vs a persona ghost (bot run + persona noise) | P2 |

### 12.4 Maker access (P1)

- **Save as chunk**: select parts in the editor, place `chunk_in` / `chunk_out` markers, the bot verifies, it joins "My Chunks".
- **`box_recipe` part / project object**: allowed chunk sets (stock, franchise, mine), shape, length, difficulty range, mutator pool, fixed or rolling seed (`daily`, `per visit`, `per save`), reward.
- World-map node type "Mystery Box" and a rule action `generateBox {recipe}`: a maker's game can have an endless tower, a daily dungeon, or procedural bonus stages.
- "Open in editor" stays: a generated box is a starting point for a hand-finished level.

---

## 13. Waves and boss rush: an arena mode

### 13.1 Composer (P1)

Replace the text spec with a **wave timeline panel** (text spec remains as import). Per wave:

| Field | Values |
|---|---|
| spawns | enemy picker rows: id, count, spawn pattern, delay offset, elite affix |
| pattern | ring, at tagged points, line march, portal trickle (1 per N s), sky drop, burrow up, from doors (channel-opened), boat/airship arrival on a `$motion` path |
| objective | clear all (today), survive T, **protect** (keep a `guard_target` alive), **hold the pad**, kill in marked order, defeat the captain (others flee), collect drops |
| arena change | channels (exist) + `setVar`, mutator on/off, water level, hazards enable |
| reward | hearts, coins, item, **pick-a-card** (below) |
| music | intensity tier |

**Budget auto-fill**: each enemy def gets `threat` points; "Auto wave" fills a threat budget from an allowed pool with a seeded picker, used for endless mode and quick setup.

### 13.2 Depth features

| Feature | Detail | Pri |
|---|---|---|
| Elite affixes (12) | Armoured (front shield), Swift, Splitting (2 minis on death), Explosive, Healer aura, Magnetic (pulls coins/you), Frosty trail, Fiery trail, Shielded until allies die, Giant, Teleporting, Vengeful (enrages when last) | P1: 6 |
| Pick-a-card intermission | 3 random cards from a pool of 40: boons (double jump+, magnet, thorns, +1 heart, pal joins, turret token) and cursed boons (+score multiplier with a bane mutator) | P1 |
| Score attack | points per kill x combo (resets on hit), time bonus, no-hit wave bonus, style bonus (style.js); medals | P1 |
| Endless | budget grows 12% per wave, boss every 5th, new affix unlocked every 3rd; Records by wave reached | P1 |
| Boss Rush | list from the registry by tag (fix stale lists); options: order (story, random, hardest first), heal between (full, 1 heart, none), loadout lock, per-boss split times, total medal, **Mini Rush / Grand Rush / Twin Rush** (two bosses at once) | P1 |
| Allies | pals, AI persona partners, `teams.js` third-party factions that fight each other | P2 |
| **Toy Chest Defence** | lanes of marchers head for your chest; between waves spend coins to place turrets, walls, traps from a 12-item build menu (`making.js` placement); chest HP; 3 lane layouts by path tracks | P2 |
| Spectator bets | watch two AI teams fight, bet coins (arena booth exists in teams) | P3 |

Editor props on `wave_director`: mode (campaign / endless / rush / defence), lives, respawn rule, arena bounds (ring-out), intermission length, card pool, score thresholds, leaderboard key.

---

## 14. Mutators: 11 to 40, with structure

### 14.1 Metadata (P1)

Each mutator gains: `category`, `kind: boon | bane | twist | cosmetic`, `scoreMult` (e.g. One Hit x1.5, Low Gravity x0.9), `clashes[]`, `reachSafe` (does it change jump reach; drives generator and verification), `modes[]` (which modes may roll it).

### 14.2 New mutators (29)

| Category | Mutator | Effect on play | Kind |
|---|---|---|---|
| Movement | Ice Shoes | all ground low friction | bane |
| | Moon Boots | higher, slower jumps; no ground-pound | twist |
| | Lead Boots | no double jump, heavy landing shockwave stuns | twist |
| | Dash Only | cannot walk: move by chained dashes | twist |
| | Always Running | auto-forward; you steer and jump | twist |
| | Sticky Walls | cling to any wall for 2 s | boon |
| | Tethered | elastic leash to a floating buddy that lags behind | bane |
| World | Rising Tide | water/lava climbs on a timer | bane |
| | Floor is Fragile | every block you stand on crumbles after 1.5 s and returns after 5 | twist |
| | Night Shift | dark, hero carries a light cone; coins glow | twist |
| | Windy Day | gusts with telegraph lines push sideways | bane |
| | Double Time | all clockwork motion x1.5 (Beat Clock too) | bane |
| | Slow-Mo World | world x0.6, hero x1 | boon |
| | Tilt | gravity leans 10 deg, direction rotates slowly | twist |
| Enemies | Mirror Foes | each enemy has a shadow twin | bane |
| | Revengers | enemies drop a bomb on death | bane |
| | Pacifist | you cannot hurt enemies; stomps bounce only | twist |
| | Friendly Fire | enemies hurt each other; hostility `ffa` | boon |
| | Shy Foes | enemies move only when you look away | twist |
| | Swarm | enemies doubled at half HP | twist |
| Economy | Coin Magnet | coins fly to you | boon |
| | Coin Tax | getting hit spills 10 coins | bane |
| | Golden Touch | first coin of every line is worth 5; chain bonus | boon |
| | Timer Coins | a 30 s clock; coins add seconds | twist |
| Rules | Hot Potato | a bomb follows the score leader in versus modes | twist |
| | Sudden Death | next point wins from the start | twist |
| | Swap Sides | controls/ends swap every 30 s in sports | twist |
| | Big Ball / Tiny Ball | ball props x2 or x0.5 | twist |
| | Random Loadout | a new gear item every 20 s | twist |

Cosmetic set kept separate (Big Heads, plus Paper Mode, Confetti Hits, Squeaky Voices) so "twist" slots are never spent on visuals.

### 14.3 Delivery

- **Mutator zones**: `mutator_zone` volume applies a set only inside it (a low-gravity room).
- **Timed events**: dice mode `cycle` (new roll every N s with a 3 s warning), rule action `mutator`.
- **Maker mutators**: a named bundle of tuning mods and rule cards saved to the project ("Marshmallow Mode"); appears in dice and Cup options.
- **Score link**: active mutators multiply Records scores and are stored with each record (a time set with Speedy lands on a separate board unless the level author fixes the set).
- Pause-menu "Toybox Twists" page lets players opt into mutators on cleared levels (author may forbid).

---

## 15. Racing on foot

Today there is no foot-race opponent. This becomes a first-class kit, sharing `RacePath`, positions, and results board with Grand Circuit.

### 15.1 Runner AI: two sources

| Source | How | Use |
|---|---|---|
| **Record-a-Rival** (P1) | in editor test play press "Record rival run"; the Ghosts service stores the run; a `foot_rival` part replays it as a solid or ghost actor at `pace` x (0.8-1.1) with persona noise (hesitations at jumps, slight lane offsets); up to 4 recordings per course blend so rivals take different lines | any course, including wall-kicks, ladders, swims: the AI can do anything the maker can |
| Path runner (P1) | steers along the race path with jump/gap sensing using the Daily Box verifier bot's locomotion | flat courses, generator Loop boxes, athletics lanes |

Rival behaviours: start reaction, shove on contact (option), stumble and recover on hazards, rubber band option, taunt when leading, persona `nerve` on the last stretch.

### 15.2 Race types

| Type | Rule | Pri |
|---|---|---|
| Sprint Course | point to point, first to the arch | P1 |
| Lap Run | N laps through rings | P1 |
| Checkpoint Rally | reach flagged checkpoints in any order (route planning) | P1 |
| Knockout Laps | last place poofs each lap | P1 |
| Time Trial | solo vs medal times and ghosts (section 16) | P1 |
| Coin Rush Race | most coins before the clock; the clock stops at the arch | P2 |
| Catch the Rascal | chase a fleeing persona through the course; tag to win | P1 |
| Escape Run | you are chased by a relentless "It" (collapsing floor, giant roller, or a tagger) | P1 |
| Hide and Dash | hiders (incl. shape-shifted as props) vs a seeker, then a race to base | P2 |
| Relay | hand-off legs with AI mates | P2 |
| Handicap Derby | staggered starts by persona pace | P2 |
| Triathlon Trek | run, swim, ride segments with change pads | P2 |

### 15.3 Parts and props

`foot_start` (grid slots 2-12, countdown style, false starts on/off), `foot_arch` (finish), `race_ring` (exists; add `optional`, `bonus time`, `order free`), `foot_rival` (persona, source recording, look), `pace_arrow` (ghost line of the gold pace), on-foot items (dash shoe, banana-like slip toy "Squish Peel", bubble shield, spring heel, decoy), shortcut gates (open only for 3rd place or lower: comeback routes), split boards, crowd stands, photo-finish cam volume.

Controller options: type, laps, rivals, contact, items table by position, rubber band, respawn rule (at last ring, time penalty), medal times, win place, Cup hooks.

---

## 16. Challenge modes: medals and ghosts

### 16.1 Ghost format (P1, `src/modes/ghosts.js`)

- Sample at 15 Hz: position (quantised to 2 cm, delta-encoded), yaw (8 bit), anim state id, flags (grounded, carrying, mounted id). Events (jump, hit, collect) as sparse markers.
- About 5-7 KB per minute before deflate, 2-3 KB after (same CompressionStream path as LevelStore, memory fallback).
- Playback interpolates; renders a translucent tinted hero copy with name tag and optional trail; never collides unless used as a solid rival.
- Does not need deterministic simulation (it replays transforms), so it is safe to ship before full determinism.
- Stored: maker ghosts inside `level.ext.ghosts`, player bests in `GameSave` (cap 3 per level, oldest evicted), export as text code inside the level share string.

### 16.2 Medal sources

| Medal | Default threshold | Set by |
|---|---|---|
| Bronze | maker run x 1.8 | auto, editable |
| Silver | maker run x 1.35 | auto, editable |
| Gold | maker run x 1.1 | auto, editable |
| Crown | beat the maker's ghost | automatic |
| (no maker run) | bot/verifier time x factors, or par time from path length / run speed | fallback |

"Set medals from my run" is one button on the level's Challenge tab. Score-type challenges use the same ladder inverted.

### 16.3 Challenge types (any level can enable several; each is a Records key)

| Type | Value | Rule | Pri |
|---|---|---|---|
| Time Trial | time | checkpoint splits with green/red deltas vs PB or chosen ghost | P1 |
| Score Attack | points | coins, combos, style, no-hit multiplier | P1 |
| Coin Rush | time | collect all N marked coins | P1 |
| No-Hit | pass/fail + time | one touch ends it | P1 |
| Thrift | count | fewest jumps (or fewest dashes, fewest throws) | P2 |
| Pacifist | pass/fail | no defeats | P2 |
| Low Road | pass/fail | never touch a marked surface colour | P3 |
| Gem Ring set | count | timed ring/gem mini-challenges (Challenge kit) all cleared in one life | P1 |
| Marathon | time | playlist of N levels, shared lives, total time (Cup `gauntlet`) | P2 |
| Mirror / Twist | time | fixed mutator set, separate board | P2 |
| Ghost Chase | place | race 1-3 ghosts at once (PB, maker, persona) | P1 |

UX requirements: instant retry (one key, under 0.5 s, from Challenge kit), ghost selector (PB / maker / next medal pace / off), medal pips on the level card and world map, unlock rules `needs: {medals: N}` in GameProject, results screen with split table and "so close" delta.

Every mode in this doc reports to Records, so medals exist uniformly: match (win margin), volley (sets), bowling (score), golf (vs par), field events (value), party (cup rank), arcade (score), Jam Stage (accuracy), boxes (time), waves (wave/score), foot races (time/place).

---

## 17. New mode ideas that fit the toybox

| Mode | One-line pitch | Built from | Pri |
|---|---|---|---|
| **Cup Maker** | tournaments/leagues over any events (section 2.4) | Mode Core | P1 |
| **Party Board** | dice board + micro-games (9.4) | party, dice | P2 |
| **Tumble Show** | 12 personas, 4 elimination rounds: race, survival, team, final; rounds are foot courses and party stages | foot rivals, party stages, Cup knockout | P1 |
| **Sneaky Shapes** | prop-hunt hide and seek: hiders shape-shift into props, seeker has limited pokes | `shapeshift.js`, `stealth.js` | P2 |
| **Flag Raid / King Pad** | team objective modes outside the sports field, across a whole level | `teams.js`, match zones | P1 |
| **Toy Chest Defence** | lane defence with buildable turrets (13.2) | waves, making | P2 |
| **Quiz Podium** | maker-written quiz show: questions in the dialogue editor, buzz pads, personas answer by `accuracy`; category wheel | dialogue, Scoreboard | P1 |
| **Parcel Run** | open-level delivery: pick-ups and drop-offs appear, chain for time bonus, on foot or any vehicle | carry, vehicles, objectives | P2 |
| **Trick Line** | skate/pogo/roller score attack on rails and ramps: trick combos, multiplier, 60 s runs | style.js, champ skateboard/skates/pogo, grind rails | P2 |
| **Snap Safari** | scored photo hunt: subjects, pose, framing; album medals | photo objective, `photo.js` | P2 |
| **Marble Rally** | you are the ball: timed tilting courses and ball-vs-ball races | shape ball form, terrain curves | P1 |
| **Stunt Cannon** | launch from a cannon, steer the flight, hit rings, stick the landing on a bullseye; distance/accuracy card | ball cannon, scorecard | P2 |
| **Tag Yard** | tag variants: freeze tag, chain tag, infection; 4-10 personas | foot AI | P2 |
| **Treasure Scramble** | whole-level versus: personas roam the level competing for the same collectibles; most at the bell | foot AI, objectives | P2 |
| **Build-Off** | timed in-play building to a prompt with a parts budget; judged by simple rules (height, span holds a rolling ball, target count) | making.js | P3 |
| **Rhythm Run** | auto-runner level where hazards land on the song's beats, generated from an `ext.songs` track | Beat Clock, generator | P3 |
| **Carnival Row** | stall games with tickets: Roll-Up, Ring Toss, Clay Pop, Dunk Tank, strength bell; prize counter | scorecards, arcade tickets | P1 |
| **Boss Parade** | co-op-with-pals boss rush with draftable loadouts between fights | waves, pals | P2 |

---

## 18. Juice and feedback standards (all modes)

| Moment | Standard |
|---|---|
| Start | 3-2-1 with rising pitch; names/crests card; skippable |
| Score | hitstop 60 ms, ring burst in scorer colour, scoreboard digit flip, crowd swell, caster line |
| Near miss | post/rim/net-cord ping, crowd gasp, 0.3 s slow-mo option |
| Lead change / match point | banner, music layer up, lights tint |
| Last 10 s | clock pulses, tick sound, tempo up |
| Record | "NEW BEST" stamp, medal drops and spins, ghost updates |
| End | winner cam, podium for 3+, stats table, Retry / Next / Leave on one MenuNav row |
| Persona flavour | idle animations and one-line barks per persona (text only, maker-editable) |

Accessibility options per mode: assist level (auto-swing, aim help, slower ball), colour-blind team palettes (shape badges, not just red/blue), hold-instead-of-mash for every mash input.

---

## 19. Dependencies on Wave 0/1 cores

| Core | What modes need from it |
|---|---|
| Rules (`src/logic`) | triggers/actions in 2.3; per-competitor vars (`score.<slot>`); party stages and puzzles in chunks depend on it entirely |
| Game layer (`src/game`) | Records/medals/trophies in GameSave; cups in GameProject; world-map node types `cup`, `minigame`, `mysteryBox`; unlock `needs.medals` |
| Behaviours / `$ai` | seeded `ctx.rng`; deterministic clockwork for chunk verification; path-runner locomotion |
| Motion | moving goals, nets, tees, lanes, board spaces, arrival paths for waves; ghost actors as movers |
| Camera | modes `fixed`, `topdown`, `side2d`, `rail` for broadcast views, table games, party stages; photo-finish and replay cams |
| Input / Controls | both schemes must reach every shot: no input may require the mouse; MenuNav for all panels; rebindable "switch player", "retry" |
| Water | Splash Ball, swim events, Rising Tide, water chunks, wet lies in golf |
| Terrain | surface types as data (ice/sand/rough/mud) readable by ball physics and runners; greens with slopes |
| Collision | swept tests for fast small balls; catch volumes; ring-out detection |
| Engine services | pause-safe timers (remove `setTimeout`), actor batching for crowds (instanced), particle budgets |
| Bundle | mode code in `assets/games.js`; arcade and party content lazy |
| Challenge kit (Wave 3) | instant retry, gem rings, beat blocks share Beat Clock and Records |
| Kart kit (Wave 3) | shares RacePath, positions, item tables, ghosts with foot racing |

---

## 20. Target counts and build order

| Area | Now | Target | P1 slice |
|---|---|---|---|
| Stock personas | 0 | 16 | 16 |
| Team sports | 4 | 12 | 8 |
| Net/wall sports | 5 | 12 | 9 |
| Scorecard games | 2 | 10 | 5 |
| Bowling variants / lane types | 1 / 1 | 7 / 7 | 3 / 5 |
| Mini-golf obstacles | 4 | 24 | 12 |
| Field events | 10 | 24+ | 18 |
| Bat-and-base variants | 1 | 6 | 3 |
| Party micro-games | 8 | 24 (+6 reserve) | 20 |
| Arcade games | 6 | 16 (+ Cart Maker) | 10 |
| Instruments | 6 | 16 | 9 |
| Generator chunks | ~35 | 240 | 120 |
| Box shapes | 1 | 7 | 3 |
| Wave elite affixes / cards | 0 / 0 | 12 / 40 | 6 / 20 |
| Mutators | 11 | 40 + cosmetics | 28 |
| Foot race types | 1 | 12 | 6 |
| Challenge types | 0 | 11 | 6 |
| New standalone modes | 0 | 18 | 6 |

Suggested stream order (Wave 3 mechanic-depth streams):

1. **Mode Core** (Ruleset, Roster, Personas, Scoreboard, Records, Flow) and migration of existing six systems onto it. Everything else depends on this.
2. **Ghosts + Challenge types + Record-a-Rival + foot racing kit.**
3. **Cup Maker** + Tumble Show + Carnival Row (proves the meta-layer on existing content).
4. **Party**: framework changes, 16 games, `party_stage`.
5. **Sports depth**: carry verbs, Match Day rules/AI/new sports; Volley shots/sports.
6. **Scorecards + Field Day + bat-and-base.**
7. **Generator**: schema, verifier, shapes, chunks, Box Tower, recipes.
8. **Waves + mutators.**
9. **Music**: Beat Clock (early, shared), songs, Jam Stage, instruments.
10. **Arcade**: tables, tickets, new games, Cart Maker.

### Tests to add (dev/)

- `modes.sim.mjs`: 1,000 headless matches per sport and persona pair: no persona above 65% win rate at equal Level; no 0-0 soccer rate above 15%; every match terminates.
- `party.sim.mjs`: each micro-game 500 bot-only rounds: score spread, no stuck rivals, no game where one persona wins over 55%.
- `boxgen.verify.mjs` (extend): every chunk x variant x reach-safe mutator cleared by the bot; 10,000 seeds per shape generate without overlap and verify end to end.
- `ghost.roundtrip.mjs`: record, compress, replay: position error under 5 cm; size under 4 KB/min.
- `records.migrate.mjs`: old `toybox.scorecards.v1` / `toybox.athletics.v1` data survives migration.
- `scorecard.rules.mjs`: bowling variants and golf formats against hand-computed cards.
