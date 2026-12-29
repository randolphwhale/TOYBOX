# Platforming feel and moveset — Toybox Builder v3

Owner stream: Wave 1 / 3 Feel + moves (`src/play/PlayerController.js`, `src/play/PlayerModel.js`, `src/play/player/*`, `dev/A/movement.*`). This is the one stream per wave allowed to change movement feel (PLAN3 ground rules): `dev/A/movement.test.mjs` stays green and **every tuning change is justified by a replay metric from §12**.
Companion docs: `camera.md`, `controls.md` (action names used here: `jump`, `crouch`, `action`, `attack`, `tiptoe`, move keys).
Units: metres, seconds; "f" = one frame at 60 Hz (16.7 ms). Heights are feet-above-takeoff; distances assume flat ground at run speed.
Priority tags: **P1** must, **P2** should, **P3** nice.

The bar, in the user's words: *"it must feel mainline Mario-level fun to control and move around as a platformer."* Real games are references for quality only; every name and number here is our own.

---

## 1. Audit of `src/play/PlayerController.js` (1,280 lines, 35 states, about 70 tuning values in `T0`)

### 1.1 What exists and what it measures to

Derived from the constants (`TUNING` in `src/core/constants.js` + `T0` overrides): run 8.5 m/s, gravity 38 up / 62 down, terminal 32.

| Move (state) | Input today | Key numbers | Apex | Air time | Reach |
|---|---|---|---|---|---|
| Run | move keys | accel 60, decel 50, reverse 95, turn 14 rad/s | — | — | 0 → 8.5 m/s in 8.5 f; stops in 0.72 m |
| Jump (`jump`) | `jump` | vy 14, cut to 7 on release, apex hang ×0.7 gravity under 2.5 m/s | 2.6 m (tap 0.9 m) | 40 f | 5.6 m |
| Double (`jump2`) | `jump` within 0.2 s of landing, speed > 3 | vy 16.5 | 3.6 m | 47 f | 6.6 m |
| Triple (`jump3`) | third in the chain | vy 19.5 | 5.0 m | 55 f | 7.8 m |
| Long jump (`longjump`) | `crouch` held + `jump`, speed > 5 | vy 10.5, forward 15, gravity 30 both ways, control 0.3 | 1.8 m | 42 f | 10.5 m |
| Backflip | `crouch` + `jump`, speed ≤ 5 | vy 18, back 3.5, control 0.6 | 4.3 m | 51 f | 3.0 m backward |
| Side flip | `jump` during `skid` | vy 17, 3.5 m/s in the new direction | 3.8 m | 48 f | ≈ 2.8 m |
| Dive → slide | `action` (also unarmed LMB) in air once, or on ground above 4 m/s, or `crouch` + `action` | forward 14 (up to 17.5), vy 5, gravity ×0.75; slide friction 12 | 0.3 m | 13 f from ground | 3 m in the air, then up to 8.2 m / 70 f of slide |
| Rollout | `jump` or `action` during slide; `jump` during dive | vy 10, keeps ≤ 9.5 m/s | 1.3 m | 28 f | 4.4 m |
| Ground pound | `crouch` in air | hang 0.18 s (11 f), fall 34 m/s, shockwave r 2.2, land lock 0.25 s | — | — | — |
| Pound jump | `jump` within 0.22 s of pound landing | vy 18 | 4.3 m | 51 f | — |
| Wall slide | airborne, falling, pushing into a wall | fall capped 4.5 m/s | — | — | — |
| Wall jump | `jump` within 0.12 s of touching a wall in the air | vy 14.5, away 9.5, control lock 0.18 s | 2.8 m | — | — |
| Ledge grab / shimmy / climb | fall past a lip 1.3–1.8 m above the feet while pushing toward it | climb 0.3 s, shimmy 2.2 m/s, regrab cooldown 0.35 s | — | — | jump + grab reaches a 4.4 m ledge |
| Stomp bounce | land on an enemy | vy 11, or 16 with `jump` held | 1.6 / 3.4 m | — | — |
| Swim | in water deeper than 0.95 m | 5 m/s, stroke +6.5 on `jump`, sink on `crouch`, surface hop vy 12.5, ledge boost | 2.1 m hop | — | — |
| Slope slide | ground steeper than 50° | steerable, capped 14 m/s, jump off at 80 % | — | — | — |
| Power-ups | pickups | wings (air jumps), glide cape, grow, boots, blaster, starshine (`src/play/powerups.js`, 6) | — | — | — |

Forgiveness already present (keep all of it): jump buffer 0.15 s (9 f), coyote 0.12 s (7 f), frame-rate independent tap height (`tapMin`), apex hang, head corner-correction (0.3 m), flank corner-slide, ledge-assist landing footprint + edge pull, platform momentum inheritance (`airBase`), late stomp-jump upgrade (0.12 s), wall-steer on diagonal contact.

### 1.2 Honest weaknesses

| # | Finding | Evidence | Effect on play |
|---|---|---|---|
| F1 | **Side flip window is about 5 frames.** | Side flip only triggers from state `skid`; skid brakes at 95 m/s² and ends below 0.6 m/s, so from 8.5 m/s it lasts (8.5 − 0.6)/95 = 0.083 s. A buffered jump pressed before the reversal is spent as a plain jump. No skid on ice at all. | The move exists but most players will never find it; fails the "immediate, reliable" bar. |
| F2 | **Long jump vs backflip flips on a knife edge.** | Same input (`crouch` + `jump`); `speed > 5` → 10.5 m forward, `speed ≤ 5` → 3 m backward. | A 0.1 m/s difference sends the hero in opposite directions. |
| F3 | **Crouch is cosmetic.** | `body.height` is only ever set in `setScale`; crouch, slide and dive keep the 1.6 m capsule. | No ducking under anything, no crawl tunnels, slides stop at low gaps. |
| F4 | **No spin, no roll.** | Unarmed `attack` is rerouted to `action` (dive) in `_filterInput`. | No close-range unarmed attack; no skill-based ground speed tech; `attack` has no identity without a weapon. |
| F5 | **Dive leaves you helpless for too long.** | Slide friction 12 from 14 m/s = 8.2 m / 1.17 s unless you rollout. | A missed dive is a long belly-slide off the next ledge. |
| F6 | **Speed economy is unmeasured.** | Chained long jumps hold about 14.5 m/s (1.7 × run) with no skill gate beyond holding `crouch`; dive + rollout loop averages about 10.9 m/s (1.28 ×). | Running is the slow way to travel; maker timing puzzles break. |
| F7 | **Climbing = ledges only.** | States `ledge`, `climb` only. | No ladders, nets, poles, bars or ropes: vertical level design is jump-only. |
| F8 | **Swimming is a flat-surface model.** | `_swimStep` needs `surfaceY`; vertical motion is stroke taps and a sink button; no dash, no breach, no air, no free 3D swim. | Water levels are slow corridors; floating water bodies are impossible. |
| F9 | **Wall kick is strict in two places.** | Slide needs input dot < −0.3 into the wall and ends 0.08 s after contact stops; kick grace after contact is 7 f; no way for a maker to mark a wall slick or grippy. | Shafts work but feel twitchy; makers cannot forbid wall-kick skips. |
| F10 | **Keyboard is 8-way digital with no slow walk.** | `_wish` normalises; magnitude is 0 or 1. | No careful walking on narrow beams; 45° steps in heading. |
| F11 | **`action` does five jobs.** | mount → drop → pick up → power-up → dive, and LMB also presses it. | Fixed by the action/attack split in controls.md; the precedence stays but interact consumes the press. |
| F12 | **Jump also dismounts**, `R` respawns on a tap. | `_mountedStep`, `fixedUpdate`. | Accidents. See controls.md §4.1 and §4.3. |
| F13 | **No landing-spot aid guaranteed.** | `PlayerModel` has a shadow mesh; nothing guarantees it is drawn straight down on any surface at any height. | Depth judgement in 3D is the top cause of missed jumps. |
| F14 | **Not replay-deterministic.** | `Math.random` in scrape SFX pitch (cosmetic) and camera shake; the substep length comes from World. | The replay harness needs a fixed step and seeded cosmetics. |
| F15 | **One 1,280-line file.** | All states inline. | Hard to extend safely; split per §11. |

---

## 2. Feel pillars (each maps to metrics in §12)

| # | Pillar | Rule |
|---|---|---|
| P-A | **Zero-latency verbs** | Every move changes velocity in the same substep the input is read. Animation anticipation is drawn *after* the fact (squash on takeoff), never waited for. Only the ground pound has a deliberate wind-up. |
| P-B | **Generous windows, strict outcomes** | Timing windows are ≥ 8 f wherever a human must hit them; but one input in one situation always gives the same move (no knife edges, §4). |
| P-C | **Momentum is earned** | Faster-than-running travel always needs rhythm or risk; sustained tech speed stays within 1.25–1.5 × run. |
| P-D | **Everything cancels forward** | Every move has an exit into another move (table §5): no dead ends longer than 15 f except hurt and pound landing. |
| P-E | **The reach contract** | Jump heights and gaps are frozen numbers that makers and existing levels rely on (§3). New moves add options beside them, never silently change them. |
| P-F | **Readable body** | Always-on drop shadow, distinct silhouette and sound per move, so the player knows which move they got without looking at the HUD. |

---

## 3. The reach contract and the maker's ruler

### 3.1 Frozen reach (P1; `movement.test.mjs` asserts these to ± 3 %)

| Move | Height | Gap at run speed | Safe design value (≈ 85 %) |
|---|---|---|---|
| Tap jump | 0.9 m | ≈ 3 m | — |
| Jump | 2.6 m | 5.6 m | 2.0 m up / 4.5 m across |
| Jump + ledge grab | 4.4 m | — | 3.5 m |
| Double jump | 3.6 m | 6.6 m | 3.0 m / 5.5 m |
| Triple jump | 5.0 m | 7.8 m | 4.0 m / 6.5 m |
| Long jump | 1.8 m | 10.5 m | 8.5 m |
| Backflip | 4.3 m | 3.0 m back | 3.5 m |
| Side flip | 3.8 m | — | 3.0 m |
| Wall kick | +2.8 m per kick | shaft 2.5–4 m ideal, 6 m maximum | 3 m shaft |
| Pound jump | 4.3 m | — | 3.5 m |
| Stomp bounce (held) | 3.4 m | — | 2.5 m |

New options (not frozen until Wave 6): air spin +0.15 m / ≈ +1.7 m; twirl jump 3.2 m; pole-top jump 3.8 m; breach jump 3.0 m above the surface; blob exit leap 6 m (8.4 m with a dash).

### 3.2 Jump Ruler (editor overlay, P2; owner: editor stream, data from `src/play/player/tuning.js`)

With a part selected, **Ruler** draws from its top edge: arcs for jump, double, triple, long jump and wall-kick rise, shaded "safe" and "expert" bands, and a marker for ledge-grab height. It respects the level's player settings (§10) and gravity. This is what lets a maker build tight courses without trial and error.

---

## 4. Disambiguation rules (P1)

One input, one situation, one result. A sweep test (§12 M6) checks the table at every speed in 0.25 m/s steps.

| Input | Situation | Result |
|---|---|---|
| `jump` | grounded, no modifiers | jump / double / triple by chain rules (window 0.14 s ≈ 8 f after landing + the 0.15 s input buffer, speed > 4.5 m/s, no turn-back > 120° unless `ext.player.tripleTurn`; P2) |
| `jump` | within the **pivot window** (skidding, or ≤ 8 f after a ≥ 120° reversal at speed ≥ 5.5) | side flip |
| `crouch` + `jump` | speed ≥ 4 and move keys held within 60° of facing | long jump |
| `crouch` + `jump` | speed ≤ 1.5, or no move keys held | backflip |
| `crouch` + `jump` | 1.5 < speed < 4 with move keys held | long jump (forward scaled 11–15 m/s by speed) |
| `jump` | rolling | roll jump (a long jump carrying roll speed) |
| `jump` | ground spin active (f2–12) | twirl jump |
| `jump` | within 13 f of a pound landing | pound jump |
| `jump` | airborne, touched a wall ≤ 10 f ago, not diving | wall kick |
| `jump` | airborne with air jumps left (wings) | air jump |
| `jump` | diving (after f7) or sliding | rollout |
| `crouch` | airborne | ground pound |
| `crouch` | grounded: speed > 3 → crouch-slide; else crouch / crawl | |
| `action` | interact target showing a prompt | interact (press consumed) |
| `action` | airborne (once per air time, not in launched flight) | dive |
| `action` | during pound hang (f1–11) | pound-cancel dive |
| `action` | grounded, `crouch` held, speed > 3 | roll |
| `action` | grounded, speed > 4, no crouch | dive |
| `action` | rolling, f18–30 | roll boost |
| `attack` | weapon equipped / carrying / mount attack | weapon (unchanged) |
| `attack` | unarmed, grounded | ground spin |
| `attack` | unarmed, airborne (once per air time: a wall kick does not refill it, P2) | air spin |
| `attack` | unarmed, underwater | swim dash |

---

## 5. Moveset: frame-level tuning tables

Conventions: **Startup** = frames before the first velocity change or hitbox (0 = same substep). **Active** = hitbox / special physics window. **Lock** = frames with reduced or no steering. **Cancels** = what may interrupt it and from which frame. "Control" multiplies air acceleration (28 m/s²). All values are starting points to be tuned by the Feel stream against §12; new keys go in `src/play/player/tuning.js` with these names.

### 5.1 Ground basics

| Move | Pri | Parameters | Frames | Notes |
|---|---|---|---|---|
| Run | keep | `runSpeed 8.5`, `groundAccel 60`, `groundDecel 50`, `skidAccel 95`, `turnRate 14` | top speed in 9 f; stop in 10 f | unchanged |
| Tiptoe | P2 | `tiptoeSpeed 3.2`, accel 30; **edge guard**: will not step off a drop > 0.6 m (stops at the lip, teeter animation) | 0 startup | hold `tiptoe`; jumping still allowed |
| Skid / pivot | P1 | skid entry: speed > 5.5 and input > 120° from velocity; `skidMin 6 f`; **`pivotWindow 8 f`** continues after the skid ends | skid 6–24 f | side flip allowed during skid **and** pivot window (fixes F1: total window ≥ 14 f). On ice: no skid, but the pivot window still opens on reversal |
| Crouch | P1 | capsule height 1.6 → **0.9** (`lowHeight`), `crouchSpeed 2.6` (crawl) | 0 startup; stand-up blocked under ceilings (stays crouched) | fixes F3; same low capsule in crouch-slide, roll, dive, slide |
| Crouch-slide | keep | decel 14 (ice 4.2) from run speed | until speed < 3 | fits under 1 m gaps |
| Land | keep | `land` 5 f cosmetic, no lock; chain window 8 f (P2: was 12) | — | landing never costs speed |
| Slope slide | keep | > 50°; steer 16 m/s², cap 14 m/s, jump at 80 % | — | add: `crouch` on a 25–50° slope starts a voluntary slide (P2) |
| Input shaping | P1 | last-pressed-wins axes (controls.md); heading change between adjacent 8-way directions is slewed by `turnRate` only (already true for facing); first press from rest has **0 f** delay | — | no smoothing filter on input magnitude |

### 5.2 Jumps

| Move | Pri | Takeoff | Gravity / control | Startup | Lock | Cancels into | Apex / air / reach |
|---|---|---|---|---|---|---|---|
| Jump | keep | vy 14; cut to 7 on release (`tapMin 1 f`) | 38 up, 62 down, apex hang ×0.7 below 2.5 m/s while held; control 1 | 0 | 0 | air spin, dive, pound, wall kick, ledge grab, glide | 2.6 m / 40 f / 5.6 m |
| Double | keep | vy 16.5 | same | 0 | 0 | same | 3.6 m / 47 f / 6.6 m |
| Triple | keep | vy 19.5; ring burst; front flip | same; not cuttable | 0 | 0 | same | 5.0 m / 55 f / 7.8 m |
| Long jump | P1 retune | vy 10.5, forward 15 (scaled 11–15 when entered below 4 m/s) | gravity 30; control 0.3 | 0 | steering 0.3 for the whole jump | wall kick, ledge grab, pound; **no** dive, **no** air spin | 1.8 m / 42 f / 10.5 m |
| Long jump chain cap | P1 | a long jump started within 12 f of landing from a long jump or roll jump uses forward `min(current, 13.5)` | — | — | — | — | sustained ≈ 12.5 m/s (1.47 × run); fixes F6 |
| Backflip | P1 rule fix | vy 18, back 3.5 | control 0.6 | 0 | facing fixed | air spin, pound, wall kick, ledge grab | 4.3 m / 51 f / 3.0 m back |
| Side flip | P1 fix | vy 17; horizontal **5.0** in the new input direction (was 3.5) | control 0.8 | 0 | 6 f | air spin, dive, pound, wall kick, ledge grab | 3.8 m / 48 f / ≈ 4.0 m |
| Twirl jump (new) | P1 | vy 15.5 from a ground spin | while `jump` held and falling: gravity ×0.6, fall capped 12 m/s; horizontal cap 6.5; control 1.2 | 0 | 0 | pound, ledge grab; no wall slide, no dive | 3.2 m / ≈ 50 f / ≈ 5.3 m; the precision jump |
| Pound jump | keep | vy 18 within 13 f of a pound landing; double spin | control 1 | 0 | 0 | as jump | 4.3 m / 51 f |
| Roll jump (new) | P1 | vy 10.5, forward `clamp(rollSpeed, 13, 15)` | as long jump | 0 | 0.3 | as long jump | 9–10.5 m |
| Rollout | keep | vy 10, keeps ≤ 9.5 | control 1 | 0 | 0 | air spin; no second dive | 1.3 m / 28 f / 4.4 m |
| Stomp bounce | keep + P2 | vy 11; 16 if `jump` held or pressed within 7 f | — | 0 | 0 | everything (resets air spin and dive) | 1.6 / 3.4 m; P2: stomp combo counter (2nd, 3rd… consecutive stomps without landing raise pitch and award coins 1-2-4-8) |

### 5.3 Spin (new, P1)

| | Ground spin | Air spin |
|---|---|---|
| Input | `attack` unarmed, grounded | `attack` unarmed, airborne; once per air time (reset by landing, wall kick, bounce, pole, water) |
| Startup | 1 f (hitbox from f2) | 0 f |
| Active | f2–12: ring hitbox radius **1.3 m**, height band 0.2–1.4 m, hit kind `'spin'` | f1–10 same hitbox |
| Recovery | f13–20; can run throughout at 85 % speed | none |
| Physics | none (keeps momentum) | `vy = max(vy, 2.5)`; gravity ×0.5 for 10 f; heading snaps to the held direction, speed kept |
| Net effect | — | ≈ +0.15 m, ≈ +12 f of air, ≈ +1.7 m of reach: the gap-correction move |
| Cancels | `jump` from f2 → twirl jump; `crouch` + `action` → roll from f5 | pound from f4; dive **not** allowed after an air spin (one air option per jump: spin *or* dive) |
| Cooldown | 6 f after recovery (26 f cycle; no mash-lock) | — |
| Hits | knocks back small enemies (stun 1 s), breaks crates and `breakable` props, flips switches, bats soft projectiles back (P2), collects coins inside the ring | same |
| Disabled when | armed, carrying, aiming, after a dive, during long jump | same |
| Hitstop | 3 f on any hit (hero only) | 3 f |

### 5.4 Roll (new, P1)

| Parameter | Value |
|---|---|
| Input | grounded, `crouch` held, `action`, speed > 3 (replaces today's forced ground dive) |
| Entry speed | `max(speed, 13)` along facing, compared with 11.9 for running. The three speeds scale with the run (`rollPace`) |
| During | decays 3 m/s² to a floor of 12.4; steering 2.4 rad/s; low capsule (0.9 m); downhill adds 0.6 × g × sin(slope) up to **18 m/s**; uphill subtracts the same |
| Duration | one roll = 30 f, but it does not run out while he rolls down a slope of 15° or steeper with `crouch` held; at the bottom he rolls out that speed (6 m/s²), then one roll more; ends into crouch (if held) or run, speed clamped to run speed over 6 f |
| Boost | `action` again during f18–30 → new roll, speed + 2.5 up to `rollCap 13` (flat ground); perfect timing (f24–30) adds a spark and a rising note |
| Sustained speed | ≈ 12.9 m/s (1.09 × run), needs a press every half second |
| Hits | hit kind `'roll'` on contact (as dive), breaks crates, 3 f hitstop |
| Wall | head-on above 7 m/s → `bonk` (24 f, stars) |
| Ledge | rolls off into a tucked fall, lands rolling if `crouch` still held |
| Cancels | `jump` any frame → roll jump; releasing `crouch` after f12 → run |
| Under a ceiling | cannot stand: continues as crawl |

### 5.5 Dive, slide, pound

| Move | Pri | Parameters | Frames | Notes |
|---|---|---|---|---|
| Dive | P1 retune | forward `diveFwd 13` (max 16 when already faster), vy 5 from ground, `0.3 × vy + 4.25` in the air; gravity ×0.75; control 0.15; low capsule | startup 0; rollout allowed from f7 | once per air time; not after an air spin |
| Belly slide | P1 retune | `slideFriction 18` (was 12): 13 m/s → 4.7 m in 43 f; steer 1.6 rad/s; slopes accelerate | `getup` 13 f when stopped | `jump` or `action` → rollout at any time (fixes F5) |
| Pound-cancel dive (new) | P1 | `action` during the pound hang → dive with vy 6, forward 13 | window = hang f1–11 | converts height into distance; a signature expert link |
| Ground pound | keep | hang 11 f, fall 34 m/s, radius 2.2 m, lock 15 f | pound jump window 13 f | new interactions: onto water → deep plunge (§7); onto a spring → bounce × 1.25; onto a 25–50° slope → belly slide downhill (P2); crate stacks break through (P2) |

### 5.6 Walls and ledges

| Move | Pri | Parameters | Notes |
|---|---|---|---|
| Wall slide | P1 tune | entry: airborne, falling, input dot < −0.3 into the wall; `wallSlideCap 4.5`; **stick 6 f** after input leaves the wall (was drop at once) | dust + scrape; `crouch` lets go |
| Wall kick | P1 tune | vy 14.5, away 9.5, lock 11 f; **grace 10 f** after last wall contact (was 7); buffered `jump` (9 f) before contact also kicks | resets the dive (not its rollout) but **not** the air spin (P2: the spin and the rollout lift are once per air time, refilled by landing, a bounce, a launch, a climbable or water; `ext.player.wallRefresh` restores the old refill, which climbed a single wall forever); camera does not swing (camera.md §7) |
| Wall flags (new) | P1 | collider flag `slick` (no slide, no kick: ice, glass, polished metal) and `grip` (slide speed 0 for 60 f, then normal) | editor: a "Wall surface" dropdown on terrain parts (Normal / Slick / Grippy), plus a paint brush (P2) |
| Wall scramble (new) | P2 | grounded, speed ≥ 6, `jump` within 6 f of running into a wall face → vertical kick-up vy 16, no horizontal | reaches a ledge grab at 5.1 m; then wall kick or grab; once until landing; off by default in existing levels (§10) |
| Ledge grab | keep | lip 1.3–1.8 m above the feet, standing room required, regrab cooldown 21 f | grabbable from every air state except pound, dive, hurt |
| Ledge vault (new) | P1 | `jump` or toward-input held at the moment of grab (or within 6 f) → climb in **11 f** (0.18 s) and exit running at 4 m/s | flow: no stop at the top; the 18 f climb stays for a later press |
| Shimmy | P1 tune | 2.6 m/s (was 2.2); rounds outer corners up to 90° (P2) | |
| Ledge drop / kick-off | keep | `crouch` or away = drop; away + `jump` = wall kick | |
| Low mantle (new) | P2 | airborne, moving into a lip 0.35–0.7 m above the feet → pop up in 4 f keeping horizontal speed | removes "caught by the toe" stops on steps taller than `stepHeight 0.35` |

---

## 6. Climbing states (new, P1; `src/play/player/climb.js`, PLAN3 3.6)

Collider flag `climb: 'ladder' | 'net' | 'pole' | 'bars' | 'rope'`. No stamina meter. While climbing: gravity off, velocity owned by the state, platform motion inherited (the climbable may ride a `$motion` path), weapons lowered.

**Attach rules (all kinds):** overlap the climb volume and either hold toward it (within 60°) on the ground, or be airborne with speed < 14 m/s (auto-catch). Reattach cooldown 18 f after leaving. Never attach during pound, dive, hurt, or while carrying.

| Kind | Movement | Speeds | `jump` | `crouch` | Top / end | Extras |
|---|---|---|---|---|---|---|
| Ladder | up / down; hero snaps to the ladder centre line in 4 f | up 3.2, down 4.0 | back leap: vy 13, away 6 (wall-kick rules); with a side key: side leap vy 12, sideways 6 | hold = slide 9 m/s (sparks, stops in 6 f on release) | at the top, up or `jump` → 11 f vault onto the ledge; at the bottom, down → step off | ladders on movers; ladder of any length (scale tiles the rungs) |
| Net / climb wall | free 2D on the surface, diagonals normalised | 2.8 any direction | back leap as ladder; at an edge, sideways + `jump` = side leap | let go | top edge → vault | P3: `attack` at a "flip panel" swaps sides |
| Pole | up / down; left / right orbit the pole | up 3.0, slide 8.0, orbit 3.5 rad/s | leap away from facing: forward 8.5, vy 13 | hold = slide | reach the top → perch (balanced crouch); `jump` from the perch = **pole-top jump** vy 17 (3.8 m) | swing poles (horizontal) are `bars` |
| Bars / ceiling grip | hand-over-hand under the surface | 3.0 | swing-off: forward 7, vy 10 | let go | auto-catch when rising into them with `jump` held, or falling past with up held | monkey bars, ceiling vines, undersides of grates |
| Rope | up / down; left / right pump the swing | climb 2.6; pump adds 2.2 rad/s² up to **55°** | release leap: tangential speed × 1.1 + vy 9 | hold = slide 7 | top → vault if a ledge is there | pendulum length = grab height; ropes may hang from movers; chain of ropes = classic swing course |

Camera: `climb` mode (camera.md §8). Prompts: context strip on first attach (controls.md §7).

---

## 7. Swim suite (new, P1; `src/play/player/swim.js`, PLAN3 3.4)

Two water modes from the Water stream: `pool` (has a surface and gravity direction) and `blob` (floating body, free 3D).

### 7.1 Pool

| State | Movement | Numbers | Transitions |
|---|---|---|---|
| Surface swim | horizontal, camera-relative; bob ± 0.06 m | `swimSpeed 5.5` (was 5), accel 18 | `jump` = hop out vy 12.5 (2.1 m) with the existing ledge boost; `crouch` = dive under; `attack` = surface spin (splash ring, hits) |
| Dive under | hold `crouch` at the surface | descend 4.5 m/s | releases into underwater swim |
| Deep plunge | ground pound into water | enters at 12 m/s, decays over 3 m | reaches sunken items fast |
| Underwater swim | horizontal by move keys; `jump` tap = stroke (+6.5 m/s burst, 17 f cooldown), `jump` hold = rise 4.5; `crouch` hold = descend 4.5; neutral buoyancy +1.6 m/s after 42 f idle | speed 5.5; turn 7 rad/s | touching the floor = walk on the bottom at 4 m/s when `crouch` is held (P2) |
| Swim dash | `attack` (unarmed) | **12 m/s** along the hero's 3D heading for 21 f, then eases to swim speed over 12 f; cooldown 48 f; hit kind `'dash'`; 3 f hitstop | steers 1.5 rad/s; breaks kelp crates; bonks on walls above 9 m/s |
| Breach jump | cross the surface moving upward at ≥ 6 m/s (dash or strokes) | leaves the water with vy **15** (3.0 m above the surface) + horizontal carry; air spin and dive available | re-entering head-first within 60 f keeps 80 % speed: dolphin chain ≈ 9 m/s |
| Currents | `body.water.current` added as external velocity; dash fights a current up to 8 m/s | — | |
| Air (optional) | level setting: Off (default) / 30 s / 60 s | warning at 8 s (pulse + beeps), then 1 heart per 3 s; refilled at the surface, by bubble streams (0.5 s) and air pockets | meter appears only when underwater and below 100 % |

### 7.2 Blob (floating water)

| Item | Value |
|---|---|
| Movement | free 3D: move keys follow the camera including pitch; `jump` = camera-up, `crouch` = camera-down; speed 6, accel 20; no gravity, no buoyancy |
| Carry | velocity is relative to the blob's own velocity (moving bodies carry the swimmer) |
| Entry | keeps 60 % of entry velocity; ring splash on the surface normal; resets air spin and dive |
| Exit leap | crossing the boundary outward faster than 3 m/s, or `jump` within 1.2 m of the boundary → launched along `exitNormal` at **16 m/s** (19 m/s if dashing) + blob velocity; gravity resumes |
| Leap reach | launched at 45°: ≈ 6.0 m (8.4 m from a dash), apex 1.7 m (2.4 m); plus an air spin ≈ +1.7 m. Recommended blob-to-blob gap: **4–6 m**, expert 8 m |
| Dash | as pool (12 m/s, 21 f) |
| Air | blobs count as "has air at the boundary": the meter refills within 1 m of the surface |

---

## 8. Shadow, readability and juice

### 8.1 Drop shadow (P1; fixes F13)

| Rule | Value |
|---|---|
| Always on | drawn in every state, at any height, straight down (ray up to 60 m), on moving platforms and slopes (aligned to the surface normal) |
| Look | soft dark disc, radius 0.45 m × scale, opacity 0.55; shrinks to 70 % radius at 10 m height, never fades out |
| Landing ring (P2) | while airborne > 20 f, a thin bright ring around the shadow; turns to a warning tint when the ray hits a hazard or nothing |
| Draw order | rendered after terrain with depth offset so it is never z-fought or hidden by decals; visible through thin-faded occluders |
| Over water | drawn on the surface; underwater it is replaced by a faint light shaft above the hero |

### 8.2 Per-move feedback (P1 unless noted)

| Move | Body | Particles | Sound | Camera |
|---|---|---|---|---|
| Jump chain | squash 1.25 on takeoff; front flip on triple | dust 3 / 6 / ring | rising pitch 1.0 / 1.08 / 1.22 | none (ground line holds) |
| Side flip | sideways cartwheel 360° | dust arc | whoosh + chirp | none |
| Backflip | backward tuck | dust | low whoosh | none |
| Long / roll jump | stretched pose, speed trail | dust burst | whoosh | FOV +7 |
| Ground spin | arms out, 2 turns, cloth trail ribbon | ring of sparkles at 1.3 m | "vwip" | none |
| Air spin | same, 1.5 turns | small sparkle ring | higher "vwip" | none |
| Twirl jump | slow spin while falling | falling sparkle helix | soft whirr loop | none |
| Roll | ball tuck | dust trail; spark on perfect boost | rolling loop, pitch by speed; chime on perfect | FOV +4 |
| Dive / slide | stretched; belly | dust trail | whoosh; scrape | FOV +7 |
| Pound | tuck, pause, drop | ring + 14 dust | whoosh, thud | shake 0.45, FOV −3 for 6 f |
| Wall slide / kick | hand on wall | wall dust | scrape; kick | no yaw swing |
| Ledge vault | one-arm vault | 3 dust | grunt-free "hup" tick | ledge line (camera.md §5.2) |
| Climb | hand-over-hand cycle at 2 steps per metre | none; sparks when sliding | rung taps; rope creak | climb mode |
| Swim dash / breach | torpedo pose | bubble trail; splash crown on breach | whoosh; splash | FOV +5 (dash) |
| Hit confirm | 3 f hitstop (hero only), squash on target | star burst | hit + pitch-up per combo | shake 0.1 |

No randomness in gameplay; cosmetic randomness uses a seeded cosmetic PRNG (F14).

---

## 9. Special movement contexts

| Context | Pri | Rule |
|---|---|---|
| Side-on lane (`cam_volume` mode `side2d`, `lane: line|path`) | P1 | the hero is constrained to the lane (a line or a `path_track`): input left/right moves along it, up/down do not move (up enters doors / grabs ladders, down crouches); velocity is projected onto the lane tangent each substep; leaving the volume restores free movement over 12 f |
| Camera cut / fast blend | P1 | `_wish` uses `camera.inputYaw` (held reference frame, camera.md §9.1) |
| Moving ground | keep | inherit platform velocity on takeoff and walk-off (`airBase`); roll and slide add platform velocity |
| Ice | keep + P2 | accel 16, decel 5, grip 5; roll on ice keeps speed (decay 0.5 m/s²) |
| Low gravity / gravity scale | keep | all gravity-dependent values scale together; Jump Ruler reads the same numbers |
| Conveyors, wind, updrafts | keep | `addExternalVelocity` |
| Hurt | keep | knockback 8 / 9, 27 f lock, 1.5 s invulnerability; add: `jump` buffered during the last 6 f of lock fires on recovery (P2) |

---

## 10. Maker controls (level and game settings)

Proposed `level.ext.player` (hook request for CONTRACTS3: add `player` to the `ext` pass-through list), edited in Level Settings → **Hero moves**:

| Setting | Values | Default |
|---|---|---|
| `moves` | per-move on/off: triple jump, long jump, flips, spin, roll, dive, ground pound, wall kick, wall scramble, ledge grab, climb, swim dash | all on except wall scramble; **existing levels load with spin and roll on, wall scramble off** |
| `feel` preset | Standard / Floaty (gravity × 0.75, air control × 1.2) / Weighty (gravity × 1.15, run 7.5) / Tiny (scale 0.6) / Custom | Standard |
| `custom` | run speed 5–12, jump height 1.5–4 m (solved back to velocities), gravity scale 0.4–1.6, air control 0.3–1.5 | — |
| `air` | Off / 30 s / 60 s | Off |
| `fallReset` | height below which the hero respawns | level bounds |
| `coaching` | on / off / first level only (controls.md §7) | on |

**Knacks (P2):** any move can be withheld and granted later. Rule action `{ do:'knack', value:'wallKick', on:true }` and a collectible part **Knack Badge** (prop: which move; shows a one-screen card with the glyph prompt and a 3-second looping demo of the hero doing the move). In a Game project the grant is stored in the save (`flags['knack.<move>']`), so a maker can build a hub adventure where world 2 teaches the wall kick and world 3 the roll. Dependencies: Rules (action), Game layer (save flag), HUD (card).

Volumes (P2): `move_zone` (box / cylinder; props: disable list, gravity scale, wind) for "no wall kick in this shaft" or low-gravity rooms.

---

## 11. Structure and contracts for implementers

| File | Content |
|---|---|
| `src/play/player/tuning.js` | the whole tuning table with comments and units; `derive()` returns apex / air time / reach per move (used by tests and the Jump Ruler) |
| `src/play/player/ground.js` | run, tiptoe, skid/pivot, crouch/crawl, slope |
| `src/play/player/air.js` | gravity, jump cut, chain, air control, long jump, flips, twirl |
| `src/play/player/moves.js` | spin, roll, dive, slide, pound, rollout |
| `src/play/player/wall.js` | wall slide, kick, scramble, ledge grab, vault, shimmy, mantle |
| `src/play/player/climb.js` | ladder, net, pole, bars, rope |
| `src/play/player/swim.js` | pool and blob swimming, dash, breach, air meter |
| `src/play/PlayerController.js` | facade: public API unchanged (`hurt`, `kill`, `bounce`, `launch`, `teleport`, `mount`, `respawn`, `addExternalVelocity`, power-ups, `tuningMods`), state dispatch, `_move` |

New public surface (for camera, HUD, rules, parts):

| Member | Meaning |
|---|---|
| `player.stateClass` | `'ground' | 'air' | 'wall' | 'ledge' | 'climb' | 'swim' | 'vehicle' | 'held' | 'dead'` |
| `player.climb` | `{ kind, collider, normal }` or `null` |
| `player.water` | `{ mode:'pool'|'blob', depth, surfaceY?, exitNormal?, air }` or `null` |
| `player.moveEnabled(name)` / `setMove(name, on)` | maker toggles and knacks |
| hit kinds added | `'spin'`, `'roll'`, `'dash'` (entities default: treat as `'dive'` unless they define otherwise, so all existing enemies react) |
| events added | `playerMove {name}` (for tutorials, rules trigger `moveUsed`, stats), `playerClimb {kind, on}`, `playerAir {seconds}` |

Collision needs (Collision stream): variable capsule height with a "can stand here" query; collider flags `climb`, `slick`, `grip`; `sweep` for roll/dash bonk tests. Water needs (Water stream): `body.water` with `mode`, `inside`, `exitNormal`, `vel`, `current`.

Determinism (F14): the Feel stream removes `Math.random` from `PlayerController` (cosmetic PRNG), and the replay harness steps the world at a fixed **1/120 s**; `movement.test.mjs` §7 keeps asserting 30 / 60 / 144 fps parity.

---

## 12. Replay metrics (`dev/A/movement.test.mjs` extended + `dev/qa/replay.mjs`)

Every row is a headless scripted run. A tuning change lands only with a before/after table of the rows it touches.

| ID | Metric | Method | Pass |
|---|---|---|---|
| M1 | Reach contract | measure apex and gap for every row of §3.1 | ± 3 % of the table; ± 2 % across 30 / 60 / 144 fps |
| M2 | Run response | time 0 → 95 % top speed; stop distance; time for a 180° reversal to reach 95 % speed the other way | ≤ 10 f; ≤ 0.75 m; ≤ 18 f |
| M3 | Input latency | frames from press to first velocity change, per move | 0 substeps for all; pound 11 f hang by design |
| M4 | Window success under jitter | a bot performs each timed move with uniform timing error ± 4 f (1,000 trials each) | triple jump ≥ 95 %; side flip ≥ 90 % (record today's rate first as the baseline); wall-kick chain of 6 ≥ 95 %; pound jump ≥ 95 %; roll boost chain of 5 ≥ 85 %; ledge vault ≥ 95 % |
| M5 | Speed economy | sustained average speed over 60 m of flat ground per technique | run 8.5; roll chain 10.5–11.5; long-jump chain 12–13; dive + rollout loop ≤ 10.6; nothing above 1.55 × run |
| M6 | No knife edges | sweep speed 0–8.5 in 0.25 steps × {no input, forward, back} × each modifier combo; compare the chosen move with §4 | 100 % match; no result changes within ± 0.25 m/s except at the documented thresholds |
| M7 | Forgiveness | coyote 7 f, buffer 9 f, chain 12 f, pivot ≥ 14 f, wall grace 10 f, stomp-jump 7 f measured by sweeping press time | each within ± 1 f of spec at 30 / 60 / 144 fps |
| M8 | Ground quality | existing seam, slope, corner and platform scenarios | unchanged (0 flicker frames, 0 speed loss on seams) |
| M9 | Crouch clearance | crawl, roll and slide through a 1.0 m gap; stand-up attempt under it | pass through; 0 embed frames; never stands inside |
| M10 | Spin | ground spin hits a target at 1.2 m, misses at 1.5 m; air spin gain | hit / miss; +0.15 m ± 0.03, +1.7 m ± 0.2; exactly one per air time |
| M11 | Climb | attach from approach angles −60°..60° in 10° steps on each kind; 8 m ladder up/down/slide; top-out; side leaps; rope release distance table | attach 100 %; 0 frames of `fall` while holding up; top-out 100 %; release distances ± 5 % |
| M12 | Swim | surface bob amplitude; state changes per surface crossing; breach height; blob exit leap reach at 45° with and without dash; dolphin chain speed | ≤ 0.07 m; exactly 1; 3.0 m ± 5 %; 6.0 / 8.4 m ± 5 %; 8.5–9.5 m/s |
| M13 | Dead time | longest stretch with no accepted input after any move (excluding hurt, death, pound landing) | ≤ 15 f |
| M14 | Shadow | frames where an airborne hero has no visible drop shadow although ground exists within 60 m | 0 |
| M15 | Golden replays | every showcase level's recorded run still finishes; completion time vs baseline | finishes; within ± 3 % unless the change note says why |
| M16 | Determinism | same replay twice, hash of hero state every 60 f | identical |
| M17 | Lane | in a `side2d` lane, max distance from the lane over a 60 s run with jumps, rolls and wall kicks | ≤ 0.02 m |
| M18 | Legacy compat | existing levels (no `ext.player`) played by the old golden inputs | same final position ± 0.05 m when the replay uses no new move inputs |

Human checklist `docs/qa/feel.md` (Wave 6): ten minutes of free running in an empty test yard per scheme; write down every moment of "I did not mean that" and "I pressed it and nothing happened"; each maps to a row above or becomes a new row.

---

## 13. Priorities and dependencies

| Pri | Item |
|---|---|
| P1 | Disambiguation rules; pivot window (side flip fix); real crouch capsule + crawl; spin (ground, air) and twirl jump; roll + roll jump; dive / slide retune + pound-cancel dive; long-jump chain cap; wall stick / grace / flags; ledge vault; climbing (ladder, net, pole, bars, rope); swim suite (pool + blob, dash, breach, optional air); always-on drop shadow; side-on lane; module split; `tuning.derive()`; metrics M1–M18; determinism |
| P2 | Tiptoe + edge guard; wall scramble; low mantle; shimmy corners; stomp combo; voluntary slope slide; landing ring; Knacks + Knack Badge + `move_zone`; Jump Ruler overlay; hurt-recovery buffer; bottom walking |
| P3 | Net flip panels; sprint build-up (+10 % after 1.5 s straight, lean and dust); extra idle and victory animations per franchise hero |

| Depends on | For |
|---|---|
| Controls stream | `attack` no longer mapped to `action`; `tiptoe`; consumed interact presses; glyph prompts for coaching |
| Camera stream | state classifier use; ground line during climbs and shafts; `inputYaw`; `side2d` lane volumes |
| Collision stream | capsule height changes, stand-up query, flags `climb` / `slick` / `grip`, sweeps |
| Water stream | `body.water` modes, `exitNormal`, currents, moving bodies |
| Motion stream | climbables and blobs on paths (platform velocity on non-solid volumes) |
| Rules / Game layer | `knack` action, `moveUsed` trigger, save flags, `ext.player` pass-through |
| Parts (challenge + vertical kit) | ladder, net, pole, bars, rope, wall-kick shaft parts declare the collider flags; enemies define reactions to `'spin'`, `'roll'`, `'dash'` |
| Editor | Hero moves settings panel, wall surface dropdown, Jump Ruler |
| QA | `replay.mjs`, fixed-step world, golden replays recorded before the Feel stream starts |
