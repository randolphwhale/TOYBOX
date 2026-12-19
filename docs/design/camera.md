# Camera design — Toybox Builder v3

Owner stream: Wave 1 / 1 Camera (`src/play/ThirdPersonCamera.js`, `src/play/camera/*`, `src/gfx/occluderFade.js`).
Contract: PLAN3.md 3.8. Companion docs: `controls.md` (bindings, sensitivities), `feel.md` (moveset states the camera reads).
Units: metres, seconds, radians unless a degree sign is shown. "f" = one frame at 60 Hz (16.7 ms).
Priority tags: **P1** must ship in Wave 1, **P2** should, **P3** nice.

---

## 1. Audit of what exists (`src/play/ThirdPersonCamera.js`, 358 lines)

| Area | Today (constant / line of thought) | Why it is weak |
|---|---|---|
| Auto-yaw | `idleT > autoYawDelay (0.9 s)` and speed > 2 → turn toward travel at `autoYawRate 0.8 rad/s × speed × min(1, 1.5·Δ)`; skipped when Δ > 2.3 rad | Purely time-gated: 0.9 s after you place the view it starts dragging it away again. No strength option. Not suspended in wall-jump shafts (travel direction flips every kick; only `wallslide` is excluded). Mounted multiplies by 1.8 with no cap. |
| Vertical | `lockY` = hero when grounded; in the air a dead zone of +2.0 m / −1.0 m (`vDeadZone`) | A full jump apex is 2.6 m, so **every** held jump drags the camera up ~0.6 m and back: visible bob on jump chains and on flat ground. Landing eases with `vSmooth 0.25×0.6` (exponential, no settle time guarantee). Wall-slide/glide/ledge/climb hard-follow. |
| Fall lead | focus dips `0.09 × (‖vy‖ − 6)`, max 2.2 m; pitch untouched | Landing spot is often still below the frame on long drops. |
| Collision | 5 parallel rays (centre + 4 at `castR 0.3`), `minClip 0.35`, pull-in τ 0.05 s, ease-out τ 0.35 s; props < 2.3 m near the camera skipped; `_standoff` 6 probe rays keep 0.24 m off faces; `squeeze` tilts pitch ±24° when squeezed | No side whiskers: obstacles are discovered only when they already block the view, so the camera pops in then pumps back out when passing pillars. Thin occluders (fences, poles, signposts > 2.3 m tall) pull the camera in. Ease-out starts immediately (pumping). 11–20 raycasts per frame, all on the centre line. |
| Manual look | mouse `sens 0.0025 rad/px`; arrow keys are faked as mouse pixels in `Input.js` (`LOOK_KEY_RATE 900 px/s` = 2.25 rad/s, constant, instant on/off) | Key orbit has no ramp, no fine control, no own sensitivity; no invert; no recentre key; pitch range −10°..70° only. |
| Zoom | wheel, continuous 4–16 m, `Q`/`Z` keys | No presets; distance, pitch and FOV move independently (hero changes apparent size when the view tilts). |
| Modes | follow / aim / flight / mount blended by `aimK`, `flyK`, `mountK`; boss framing (`_bossFrame`); cutscenes take the camera over | No kart, swim, climb, battle, fixed, rail, 2D or top-down. No way for a maker to author anything. |
| Juice | FOV +7 on fast states, +5 by speed; `shake()` uses `Math.random` and writes into the same position the rig eases from | Shake is non-deterministic (breaks replay metrics) and has no user scale. |
| Options | none | No invert, sensitivity, align strength, shake scale, FOV. |
| Tests | `dev/A/movement.test.mjs` §6: two "camera never inside a solid" runs; `dev/A/bosscam.test.mjs` | No metric for bobbing, occlusion, jerk, auto-rotation fighting, or frame-rate independence. |

Things that work and must survive the rewrite: look-ahead clipped against walls; focus never inside a solid; rigid ride on moving platforms (`platformVel`); boss framing; aim shoulder offset kept out of walls; `aimRay()`; hero fade when the camera is close; `ctx.cutscene` hand-off; `snapBehind()` on teleport/respawn.

---

## 2. What acclaimed 3D platformer cameras do (research → principles)

Sources are listed in §13. Real games are quality references only; nothing here copies a name, level or asset.

1. **The camera is an orbit, not a free object.** State is seven numbers: yaw, pitch, (roll), distance, lateral offset, vertical offset, FOV, all around a pivot near the hero. Never ease world-space positions or quaternions. Never "pivot in place".
2. **One owner per degree of freedom.** Independent forces fighting over yaw is the classic bug. Each axis has an ordered list of contributors; the first one that claims the axis this frame wins.
3. **Player intent always wins** over avoidance and assists. If the player is turning the camera toward a wall, shorten the line of sight; do not push back.
4. **Soft follow, not a rigid arm.** The focus point lags the hero slightly on the horizontal plane and leads a little into the direction of travel ("projected focus").
5. **Align behind only while travelling, proportional to how sideways you are running**, and never when the hero runs toward the lens (the player chose that view; the hero simply runs "into" the screen).
6. **Platform snapping on the vertical axis.** The camera's height reference is the last ground the hero stood on. A jump does not move the camera; landing somewhere new eases it. It follows mid-air only when the hero would leave a screen safe band, and it leads downward on real falls so the landing is visible.
7. **Whiskers.** Extra rays fanned to the sides detect obstacles *before* they occlude; the camera swings away early and gently. Results may be reused across frames.
8. **Hills are not walls.** A whisker that hits walkable ground makes the camera rise, not swing. Narrow columns and fences are tagged/detected and ignored (fade instead).
9. **Rear occluders pull the camera in fast, release slowly.** Never clip the near plane; fade the hero when close.
10. **Pitch, distance and FOV are geared together** so the hero keeps a stable apparent size (close and wide when looking up from below, slightly farther when looking down).
11. **Authored hints beat any heuristic.** Regions set anchors: fixed shots, rails, side-on 2D sections, tower orbits, preferred yaw for a corridor. Design levels and camera together.
12. **Cuts and fast blends must not scramble controls.** While the stick/keys stay held through a camera change, movement keeps the old reference frame.

---

## 3. Pillars

| # | Pillar | Measured by (see §11) |
|---|---|---|
| C1 | You always see the hero, where they stand and where they will land | occluded < 0.5 %, safe-rect ≥ 98 %, landing preview 100 % |
| C2 | The camera never surprises: no pops, no bob, no fighting | focus-Y drift 0 on flat jump chains, yaw accel p95 ≤ 8 rad/s², auto-rotation during manual input 0 |
| C3 | Zero camera-in-wall frames, ever | camInSolid 0, nearPlaneCut 0 |
| C4 | Playable without touching the camera (Two Hands scheme) and fully steerable for those who want to (Keys + Mouse) | same 5 levels cleared by bots with look input disabled |
| C5 | Makers can direct it without code | every `cam_volume` mode demonstrated in a showcase |

---

## 4. Rig model

```
pivot  = focus point (smoothed)            // §5
orbit  = yaw, pitch, dist                  // yaw 0 looks toward +Z (same as player yaw); pitch > 0 = above, looking down
offset = side, up                          // shoulder / framing offsets in camera space
lens   = fov
```

Frame order in `CameraRig.update(dt, input)` (render frame, after physics substeps):

1. `modes.resolve()` → active mode + blend weights (§8), active `cam_volume` (§9).
2. Manual input → yaw/pitch/zoom targets; stamps `manualT = 0` (§6).
3. `follow.update()` → focus point (horizontal spring, vertical ground line) (§5).
4. `autoAlign.update()` → yaw (and assist pitch) contributions, gated by `manualT` (§7).
5. `collision.update()` → whisker yaw pre-rotation, distance clamp, thin-occluder list (§10).
6. Gearing (pitch → dist/FOV), FOV kicks, compose transform, standoff, then cosmetic shake on the THREE camera only.

All smoothing uses frame-rate-independent critically damped springs (`smoothDamp(value, target, velRef, smoothTime, dt)`), not `damp()` lerps, wherever a settle time is quoted below. Rig state never contains shake. No `Math.random` in rig state (shake uses a private seeded PRNG).

### Per-axis priority (first claimant wins the axis this frame)

| Axis | 1 | 2 | 3 | 4 | 5 |
|---|---|---|---|---|---|
| Yaw | cutscene / `fixed`,`rail`,`side2d` volume | manual look | recentre tween | whisker pre-rotation | boss framing → hint yaw → auto-align |
| Pitch | cutscene / volume | manual look | recentre tween | squeeze (geometry) | fall lead → slope assist → ledge peek → preset rest pitch |
| Distance | collision clamp | volume zoom | mode distance | zoom preset / wheel | pitch gearing |
| Focus Y | volume | safe-band clamp | fall follow | ground line (landing ease) | — |

---

## 5. Follow: the focus point

### 5.1 Horizontal (P1)

| Parameter | Value | Note |
|---|---|---|
| Focus height | hero feet + 1.2 × scale | unchanged |
| Horizontal smooth time | 0.08 s (follow), 0.02 s (aim, flight, kart) | spring, not lerp |
| Look-ahead | `0.24 s × velocity`, scaled 0→1 between 2 and 8.5 m/s, max 2.8 m, smooth 0.5 s | measured relative to a moving platform |
| Look-ahead wall clip | ray from hero chest, stop 0.35 m short | keep W7 fix |
| Look-ahead while manual look is active | × 0.5 | keeps the reticle stable |
| Platform ride | focus translated rigidly by `body.platformVel × dt` | keep |
| Teleport / respawn / distance jump > 12 m in one frame | hard snap (`snapBehind`) | no swoosh across the level |
| Focus inside solid | snap to hero, keep max Y | keep W7 fix |

### 5.2 Vertical: ground line + safe band (P1)

The camera keeps a **ground line** `lineY` (height the focus rests on). Rules, first match wins:

| Hero situation | Ground line behaviour | Timing |
|---|---|---|
| Grounded (incl. slopes, movers) | `lineY → feet` | critically damped, 95 % settled in **0.35 s**; if the change is < 0.25 m (steps, stairs, slope) use 0.15 s so stairs feel continuous |
| Jump / double / triple / flips / spin jump, hero inside the safe band | **hold** `lineY` | no motion at all |
| Hero's head above screen NDC y = +0.62 or feet below −0.55 (safe band) | move `lineY` just enough to keep the hero at the band edge | smooth 0.08 s (firm) |
| Falling: airborne, `vy < −6`, and (fallen > 1.6 m below `lineY` **or** falling for > 0.45 s) | `lineY` follows the feet, plus fall lead (below) | smooth 0.12 s |
| Launched upward (`launched`, spring, cannon, `vy > 20`) | follow | smooth 0.15 s |
| Wall slide / wall-jump chain (≥ 2 wall jumps within 1.2 s) | follow | smooth 0.25 s; yaw auto-align suspended (§7) |
| Ledge hang / ledge climb | `lineY → ledge top − 0.3` | 0.25 s |
| Ladder, net, pole, rope, bars | follow | smooth 0.20 s |
| Surface swimming | `lineY → water surface − 0.2` (ignores bobbing) | 0.3 s |
| Underwater / blob swimming | follow all three axes | smooth 0.20 s |
| Mounted / vehicle | follow vehicle | smooth 0.12 s |
| Dead by falling | freeze `lineY` | hero drops out of frame |

At the default view (dist 9, pitch 22°, FOV 60°) the safe band corresponds to about **+3.1 m / −1.9 m** of hero travel, so a full jump (2.6 m) never moves the camera, a double jump (3.6 m) lifts it 0.5 m, and a triple (5.0 m) lifts it 1.9 m. The band is computed in screen space so it adapts to zoom, pitch and FOV.

Landing on the same height (± 0.25 m): `lineY` does not change → **zero bob** on jump chains across flat ground and equal-height platforms.

**Fall lead** (P1): while the falling rule is active, focus offset `−min(2.5, 0.09 × (‖vy‖ − 6))` (existing numbers) **and** pitch assist `+min(12°, 1.2° × (‖vy‖ − 6))` (looks further down). A down-ray from the hero (max 40 m) finds the landing point; if it projects below NDC y = −0.8 the lead increases until it is inside. Released over 0.5 s after landing.

**Ceiling guard**: `lineY` + 1.2 may never put the focus inside a solid above the hero (low tunnels after a drop).

---

## 6. Manual control

| Parameter | Keys + Mouse | Two Hands on Keys | Notes |
|---|---|---|---|
| Yaw/pitch input | mouse, raw, no smoothing, no acceleration | look keys (arrows or IJKL) | both may be live at once |
| Base sensitivity | 0.0025 rad/px × slider (0.2–3.0, default 1.0) | see ramp below × slider (0.5–2.0, default 1.0) | separate sliders (P1) |
| Key orbit ramp (yaw) | — | starts **0.9 rad/s**, ramps (ease-in quad) to **2.6 rad/s** after **0.35 s** held | release: stops within 0.08 s |
| Key orbit (pitch) | — | 60 % of yaw rates | |
| Key tap (< 90 ms) | — | fixed nudge of **6°** (eased over 0.1 s) | precise framing by tapping |
| Stepped key orbit (option, P2) | — | each press rotates **45°** eased over 0.18 s; hold repeats every 0.28 s | the "classic" option |
| Invert X / invert Y | option each | option each | default off |
| Pitch range | **−25° .. +75°** | same | below ~0° the camera rides the ground (see gearing §10.5) |
| Recentre (`recentre` action) | `C` | `Right Shift` (`N` on the IJKL preset) | yaw → hero facing, pitch → preset rest pitch, 0.25 s ease-out; double-tap within 0.3 s also resets zoom to Normal |
| Zoom | wheel = continuous (4–16 m); `zoomIn`/`zoomOut` keys step presets | keys step presets | |
| Zoom presets | Close **6 m / 16°**, Normal **9 m / 22°**, Far **13 m / 30°** | same | stepping eases over 0.3 s; pitch moves to the preset's rest pitch only if the player has not set pitch manually in the last 2.5 s |
| Manual timer | any look input sets `manualT = 0` | same | `manualT` gates every assist |

Rules:

- **M1 (P1)** Manual look is applied before anything else and is never reduced, delayed or smoothed, except by `allowManual` limits of an authored volume.
- **M2 (P1)** While `manualT < 2.5 s`, auto-align, hint yaw, slope assist and ledge peek contribute **zero**. They blend back in over 1.0 s afterwards.
- **M3 (P1)** Sticky intent: if the player sets a yaw manually and then runs with travel direction > 100° from the camera yaw (running toward the lens on purpose), auto-align stays off until that angle falls below 60°, however long it takes.
- **M4 (P1)** Whisker pre-rotation is disabled while look input is non-zero and for 0.4 s after; collision then only shortens the distance.
- **M5 (P2)** Recentre into a wall: if the behind-the-hero spot is blocked within 2 m, recentre picks the nearer of ±60° alternatives that has ≥ 4 m free.

---

## 7. Auto-align (align behind while moving)

Runs only in `follow`, `mount`, `swim` (surface) modes, and only when no volume owns yaw.

```
Δ      = wrap(travelYaw − camYaw)          // travel = horizontal velocity relative to platform
speedK = clamp(speed / runSpeed, 0, 1.3)   // 0 below 1.5 m/s
shape  = |Δ| < 8°            → 0                         (dead zone: no micro-hunting)
         8° ≤ |Δ| ≤ 90°      → sin|Δ|                    (strongest when strafing)
         90° < |Δ| < 150°    → sin(90°) × (150° − |Δ|)/60°  (fades out)
         |Δ| ≥ 150°          → 0                         (running toward camera: never swing)
rate   = K × speedK × shape × gate         // rad/s, signed toward Δ
```

| Setting "Camera follow" | K (rad/s) | Default for |
|---|---|---|
| Off | 0 | — |
| Low | 0.6 | — |
| Normal | 1.1 | Keys + Mouse |
| High | 1.8 | Two Hands on Keys |

| Gate | Rule |
|---|---|
| Move ramp | `gate` rises 0→1 over 0.4 s of continuous movement, falls to 0 in 0.2 s when stopped (standing still never rotates the camera) |
| Manual | 0 while `manualT < 2.5 s`, then 0→1 over 1.0 s (M2); sticky intent (M3) |
| States with no align | wall slide, wall jump (and 0.6 s after), ledge, ladder/net/pole/bars/rope (they have their own framing, §8), hurt, bonk, dead, pound, spin, aiming, stunned |
| Airborne | × 0.5 (jumps do not swing the world) |
| Yaw acceleration limit | resulting auto yaw rate may change by at most **6 rad/s²** (eased starts and stops) |
| Mounted | K × 1.5, capped at 2.2 rad/s |

Never opposes manual input: by M2 it is zero during and after manual look; when it resumes it starts from zero velocity.

### Pitch assists (only when `manualT ≥ 2.5 s`)

| Assist | Rule | Limit |
|---|---|---|
| Rest pitch | pitch eases to the zoom preset's rest pitch at 0.35 rad/s once the player has not touched pitch for 6 s **and** is moving | never while standing |
| Slope assist (P2) | running along a slope for > 0.3 s: pitch offset = −0.5 × slope angle uphill (look up the hill), +0.5 × downhill | ± 12°, smooth 0.6 s |
| Ledge peek (P2) | grounded, moving toward a drop > 2.5 m within 1.5 m ahead (down-ray at 1.5 m along travel): pitch +10°, focus forward +0.6 m | released 0.4 s after leaving the edge |
| Fall lead | §5.2 | +12° |
| Squeeze | existing behaviour (tilt up/down toward the freer side when distance < 2.4 m), ± 24°, hysteresis 0.6 m | geometry-driven, allowed even after manual look, but never during look input |

---

## 8. Modes (`modes.js`)

`ThirdPersonCamera.setMode()` / `mode` / `activeMode` keep working. Effective mode: authored volume mode > state mode (vehicle, swim, climb, aim, battle) > `follow`. All transitions blend the seven rig numbers over the listed time; yaw blends take the short way round.

| Mode | When | Distance | Rest pitch | FOV | Yaw rule | Blend | Pri |
|---|---|---|---|---|---|---|---|
| follow | default | preset (6/9/13) | preset | 60 (+7 fast states, +0..5 by speed) | manual + auto-align | — | P1 |
| aim | loadout raises aim | 3.5 | free | 50 | manual only; hero faces camera; shoulder 0.9 m right (swap side when the right is blocked for > 0.3 s) | 0.15 s | P1 |
| mount | riding a creature | preset + 2.5 | +3° | 60 | auto-align × 1.5 | 0.3 s | P1 |
| flight | craft (`isCraft`) | max(9.5, preset) + 1.5 × radius | 12° + 0.55 × craft pitch | 64 + up to 14 by speed | chase: yaw → craft yaw at 4 rad/s; look input offsets for 1.2 s then recentres | 0.3 s | P1 |
| kart | kart-class vehicle / race active | 6.5 | 14° | 66 + up to 10 by speed; +6 during boost (0.15 s in, 0.5 s out) | hard chase: yaw → velocity heading (not body yaw, so drifts show the kart's side) at 6 rad/s; `lookBack` held flips 180° in 0.12 s | 0.25 s | P1 (Wave 3 consumer) |
| swim | underwater / blob | 7 | free | 62 | auto-align Low; pitch also aligns to vertical travel (× 0.5); collision uses water boundary as non-solid | 0.4 s | P1 |
| climb | ladder / net / pole / rope / bars | 8 | 12° (ladder, net), 18° (pole, rope), −5° (bars: look up slightly) | 60 | yaw eases to face the climbed surface from behind the hero (pole: no yaw rule, free orbit) at 1.2 rad/s unless manual | 0.35 s | P1 |
| battle | turn-based battle (Wave 3) | authored by battle kit | — | 45 | fixed staged shots; manual disabled | cut or 0.5 s | P2 |
| fixed | `cam_volume` | — | — | volume | camera at a fixed point, looks at hero (or fixed look target) | volume blend | P1 |
| rail | `cam_volume` | — | — | volume | camera position slides along a path; parameter = nearest path point to hero + lead | volume blend | P1 |
| side2d | `cam_volume` | volume (default 11) | 6° | 50 | yaw locked perpendicular to the volume's axis; hero movement constrained by the volume's `lane` option (see feel.md) | volume blend | P1 |
| topdown | `cam_volume` | volume (default 14) | 72° | 50 | yaw locked to volume yaw | volume blend | P2 |
| boss | boss engaged (existing `_bossFrame`) | preset | pitch offset to keep boss mid on screen | 60 | yaw toward boss when it leaves the middle 55 % and `manualT > 0.5 s` | — | keep |

---

## 9. Authored camera: `cam_volume` and friends

### 9.1 `cam_volume` part (P1)

A named, invisible box or cylinder (scalable without limit, accepts `$motion` and `$group`). In the editor it draws as a tinted wire volume with a camera glyph; selecting it shows a frustum preview and a **Look through** button (the editor viewport takes the resulting shot with a dummy hero you can drag).

| Prop | Type / range | Default | Meaning |
|---|---|---|---|
| `shape` | box \| cyl | box | trigger shape |
| `mode` | hintYaw \| zoom \| lookAt \| fixed \| rail \| side2d \| topdown \| tower \| tilt | hintYaw | see table below |
| `priority` | int 0–9 | 1 | higher wins when volumes overlap; ties → smaller volume wins |
| `blend` | 0–3 s | 0.6 | blend in (and out) time; 0 = cut |
| `allowManual` | full \| limited \| none | per mode | limited = ± 35° yaw / ± 15° pitch around the authored view, springs back after 1.5 s |
| `yaw` | degrees | part yaw | hintYaw / side2d / topdown direction (gizmo arrow) |
| `pitch` | −25..75° | mode default | |
| `dist` | 3–40 m | mode default | |
| `fov` | 35–80° | mode default | |
| `strength` | 0–1 | 0.7 | hintYaw / lookAt / tilt: how strongly the hint pulls |
| `target` | name of a part or group | — | lookAt / fixed look target |
| `track` | name of a `path_track` | — | rail |
| `lead` | −5..5 m | 1.5 | rail: how far ahead of the hero along the path |
| `lane` | off \| line \| path | line | side2d: constrain hero to a plane/line (feel.md §9) |
| `once` | bool | false | active only the first time (reveals) |
| `channel` | channel name | — | only active while the channel is on (rules can switch shots) |

| Mode | Behaviour | Typical use | Default `allowManual` |
|---|---|---|---|
| hintYaw | adds a yaw target; rate = 1.4 rad/s × strength × sin(Δ); suspended 4 s after manual look | corridors, bridges, "look at the tower you are heading for" | full |
| tilt | pitch target with strength | look down over a cliff; look up a shaft | full |
| zoom | sets dist / fov / pitch presets | big vista (far), cramped cave (close) | full |
| lookAt | keeps `target` and the hero both in frame: yaw toward target, distance grows until both are inside the middle 70 % (max +8 m) | boss door, far-away goal, a moving hazard | limited |
| fixed | camera sits at the volume's camera marker, turns to follow the hero; optional dolly ≤ 2 m | diorama rooms, hub doors | none |
| rail | camera rides `track`; looks at hero | chase sequences, spiral towers, long bridges | limited |
| side2d | side-on shot perpendicular to `yaw`; vertical uses the same ground line rules | 2.5D sections | none |
| topdown | high pitch, locked yaw | mazes, sliding puzzles | none |
| tower (P2) | camera orbits the volume's vertical axis so it always looks through the hero toward the axis (or outward, option) | climbing around a cylinder/spiral ramp | limited (pitch only) |

Entering/leaving: active when the hero's centre is inside; exit needs 0.5 m outside (hysteresis, no flicker on the boundary). Blend-out returns to the follow rig at the yaw the authored shot had (no snap back). **Control frame hold** (P1): while a blend > 30° of yaw or a cut happens with a move key held, the hero's camera-relative movement keeps the old reference yaw until all move keys are released or 0.6 s pass (`ctx.camera.inputYaw` exposed for `PlayerController._wish`).

### 9.2 Level-wide camera settings (`level.ext.camera`, edited in Level Settings) (P1)

| Key | Values | Default |
|---|---|---|
| `preset` | Close / Normal / Far | Normal |
| `follow` | Player setting / Off / Low / Normal / High | Player setting |
| `style` | free / side2d / topdown / fixed-rooms | free |
| `pitchMin`, `pitchMax` | degrees | −25, 75 |
| `distMin`, `distMax` | metres | 4, 16 |
| `startYaw`, `startPitch` | degrees | spawn yaw, preset |
| `intro` | none / orbit reveal (2.5 s) / path flyby (`path_track` name) | none |

### 9.3 Rule action `cameraHint` (P1, consumed by `src/logic/Rules.js`)

`{ do:'cameraHint', target:'<part|group|cam_volume name>', seconds:1.6, blend:0.4, freeze:false }` — the **Glance**: the camera turns/zooms to show the target, holds, and returns. This is how "collect six coins → a platform poofs into existence" reads to the player.

| Rule | Value |
|---|---|
| Skipped when the target is already inside the middle 70 % of the screen and unoccluded | then only a sparkle ping at the target |
| Any look input or `jump` cancels the glance | return blend 0.25 s |
| Hero control during glance | kept (control frame hold applies) unless `freeze:true` (then entities and hero pause, max 3 s) |
| Rate limit | one glance per 5 s; later ones queue (max 2) |
| Letterbox | thin bars slide in 0.2 s only when `freeze:true` |

### 9.4 Maker presets (palette entries that are pre-configured `cam_volume`s) (P2)

| Palette name | Config | Editor tip text |
|---|---|---|
| Corridor Guide | hintYaw, strength 0.7 | "Gently turns the view along this arrow." |
| Vista Point | zoom far, pitch 28°, FOV 66 | "Pulls back to show off the view." |
| Stage Shot | fixed | "A fixed camera, like a stage play." |
| Side Scroller Strip | side2d, lane line | "Turns this stretch into a side-on run." |
| Maze Lid | topdown | "Looks straight down for puzzles." |
| Tower Wrap | tower | "Circles the tower as you climb." |
| Chase Rail | rail | "The camera rides a path you draw." |
| Spotlight | lookAt | "Keeps something important in view." |

---

## 10. Collision and occlusion (`collision.js`, `src/gfx/occluderFade.js`)

### 10.1 Line of sight (P1)

| Item | Spec |
|---|---|
| Probe | swept sphere, radius **0.3 m**, from focus toward the desired camera spot (needs `world.sweepSphere(from, dir, max, r, mask, opts)` from the Collision stream; fallback: 7-ray bundle = centre + hexagon at 0.3 m) |
| Min distance | 0.35 m; hero fades from 1.5 m down to 15 % opacity at 0.6 m (existing) |
| Pull-in | τ 0.05 s; **instant** when the eased spot would be inside a solid |
| Ease-out | waits **0.25 s** of clear line, then at most **4 m/s** (no pumping past pillars) |
| Ignored | one-way platforms; the hero's mount; colliders flagged `camIgnore`; water volumes; thin occluders (10.3) |
| Standoff | final camera position ≥ 0.24 m from any solid face (6 probes), near plane 0.1 m; if still inside, slide toward focus (existing `_standoff`) |
| Ceiling / pinned | when clamped distance < 1.3 m, rise up to 1.1 m over the hero (existing), never into a ceiling |

### 10.2 Whiskers (P1)

Four extra rays from the focus, at yaw **± 15°** and **± 30°** from the camera direction (same pitch), length = current desired distance.

```
pressure(side) = Σ w_i × (1 − hitDist_i / dist)      w(15°) = 1.0, w(30°) = 0.5
yawRate        = 1.6 rad/s × (pressure(left) − pressure(right))   // rotate away from the blocked side
```

| Rule | Value |
|---|---|
| Active only when | hero speed > 1 m/s or the camera is being moved by auto-align; never during look input or 0.4 s after (M4) |
| Hills are not walls | hits whose normal `y > 0.5` do not add yaw pressure; they add pitch (+ up to 10°) instead |
| Corridor | both sides pressured (difference < 0.15) → no swing, let distance shorten |
| Ignored | thin occluders, small props (all extents < 2.3 m), `camIgnore`, one-way |
| Rear occluder | centre probe blocked but both whiskers clear → no swing, pull in (principle 12) |
| Yaw cap | whisker yaw rate ≤ 1.6 rad/s, accel ≤ 6 rad/s² |
| Budget | 2 whiskers per frame, alternating (results reused one frame); total camera ray budget ≤ **12 rays/frame**, ≤ 0.15 ms |

### 10.3 Thin occluders dither-fade (P1)

An occluder is **thin** when `def.camThin` is set, or its depth along the view ray is < 1.2 m (entry point from the forward cast, exit point from a back-cast from the camera), or all its extents are < 2.3 m. Thin occluders never pull the camera in. Instead `occluderFade.fade(entity)` screen-door dithers the mesh:

| Item | Value |
|---|---|
| Fade to | 25 % coverage in 0.15 s; restore in 0.3 s after 0.2 s of no occlusion |
| Test | 3 rays camera → hero (feet + 0.3, chest, head) every frame; an entity fades when ≥ 2 hit it |
| Max simultaneously faded | 6 (oldest released first) |
| Material | ordered-dither discard in the shared material (`onBeforeCompile` uniform `uFade`), depth write kept, no sorting; instanced/batched parts fade per instance via an instance attribute, or are exempt and handled by pull-in |
| Never faded | ground the hero stands on, hazards within 2 m of the hero (keep threats readable), water |
| Defaults for `camThin: true` | fences, railings, poles, signposts, lamp posts, tree trunks and canopies, lattice/net/ladder parts, banners, hanging decor, grass tufts |

### 10.4 Hero occlusion fallback (P2)

If the hero's chest is hidden by a non-thin solid for > 0.2 s while the distance is already at minimum (deep inside geometry, glass tunnel), draw the hero's silhouette through walls (flat tint, 35 % opacity) until clear.

### 10.5 Pitch → distance / FOV gearing (P1)

Multipliers on the preset distance, linearly interpolated; FOV offset added to the mode FOV.

| Pitch | −25° | −10° | 0° | 22° | 45° | 75° |
|---|---|---|---|---|---|---|
| Distance × | 0.45 | 0.62 | 0.80 | 1.00 | 1.10 | 1.18 |
| FOV + | +8° | +6° | +3° | 0 | 0 | 0 |

Below about 0° the camera would go under the floor: the down-probe keeps it ≥ 0.3 m above ground by shortening distance along the gearing curve rather than popping.

---

## 11. Juice (P2 unless noted)

| Effect | Spec |
|---|---|
| Shake (P1 rework) | trauma model: `shake(amount, ms)` adds trauma (0–1); offset = trauma² × (0.35 m position, 1.5° roll) × smooth noise at 22 Hz; private seeded PRNG; applied after the rig; scaled by option "Screen shake" 0–100 % |
| Landing dip | impact speed > 14 m/s: focus −0.12 m then spring back in 0.25 s (skipped for normal jumps) |
| FOV kicks | long jump / dive / roll / launched: +7° in 0.12 s, out 0.35 s (existing); pound landing: −3° for 0.1 s |
| Speed FOV | existing + up to 5° above 9 m/s |
| Bounce follow | spring pads: launched rule (§5.2) + pitch −4° to show height |
| Goal / star grab | 1.2 s orbit of 35° around the hero at dist × 0.7, then return (cutscene-lite; skipped in Challenge kit "instant retry" levels) |
| Death | hurt: none; fall: freeze line (§5.2); other: 0.4 s push-in of 1 m |
| Idle look-around (P3) | none (camera never moves while the player is idle) |

---

## 12. Options (Controls panel → "Camera" tab; storage in `toybox.controls.v1`, see controls.md)

| Option | Values | Default |
|---|---|---|
| Camera follow | Off / Low / Normal / High | by scheme (§7) |
| Mouse sensitivity | 0.2–3.0 | 1.0 |
| Key look speed | 0.5–2.0 | 1.0 |
| Key look style | Smooth / Stepped 45° | Smooth |
| Invert horizontal / vertical | on/off each | off |
| Default zoom | Close / Normal / Far | Normal |
| Field of view | 50–75° | 60 |
| Screen shake | 0–100 % | 100 % |
| Fall look-down | on/off | on |
| Aim: hold / toggle | per scheme | hold (K+M), toggle (Two Hands) |

---

## 13. Modules and API

| File | Responsibility |
|---|---|
| `src/play/ThirdPersonCamera.js` | thin facade: same constructor, `update(dt, input)`, `yaw`, `pitch`, `shake`, `snapBehind`, `setMode`, `mode`, `activeMode`, `aimRay`, `dispose`; adds `inputYaw`, `recentre()`, `setPreset(name)`, `glance(target, opts)`, `options` |
| `src/play/camera/CameraRig.js` | state (7 numbers + focus), update order (§4), compose transform, shake |
| `src/play/camera/follow.js` | focus spring, ground line, safe band, fall lead (pure functions of hero snapshot) |
| `src/play/camera/autoAlign.js` | yaw align, pitch assists, gates |
| `src/play/camera/collision.js` | sweep, whiskers, standoff, thin-occluder detection |
| `src/play/camera/volumes.js` | `cam_volume` registry, priority, blending, glance queue |
| `src/play/camera/modes.js` | mode table (§8), blends, boss framing |
| `src/gfx/occluderFade.js` | dither fade material hook + entity bookkeeping |

Hero snapshot read by the camera (from `PlayerController`, see feel.md §11): `pos, vel, yaw, scale, grounded, state, body.platformVel, mounted, isSwimming, water.mode, climb.kind, dead, deathReason`. The camera reads states through a small classifier (`air | ground | wall | ledge | climb | swim | vehicle`) so new moves need no camera edits.

---

## 14. Test metrics (`dev/qa/camera.metrics.mjs`, headless, fixed 60 Hz, also run at 30 and 144 Hz)

Scenarios (each a tiny level + scripted input; bots never touch look input unless stated):

| # | Scenario | What it stresses |
|---|---|---|
| S1 | 12 full jumps while running on flat ground | vertical bob |
| S2 | Staircase of 0.5 m steps up and down; 3 platforms at +2, +2, −4 m | landing ease |
| S3 | Triple jump; spring launch 12 m; fall 20 m onto a 3 × 3 platform | safe band, fall lead |
| S4 | Run along a tall wall, turn the back to it; low tunnel (existing §6 tests) | pull-in, standoff |
| S5 | Slalom through a "pillar forest" (1 m pillars every 4 m) and along a fence line | whiskers, thin fade, pumping |
| S6 | Figure-of-eight run, 6 m radius; straight run toward the camera for 4 s | auto-align, no swing toward lens |
| S7 | Manual look sweep (mouse 600 px left over 0.5 s) then run sideways 5 s | manual wins, 2.5 s suspension, sticky intent |
| S8 | Wall-jump shaft 3 m wide, 8 kicks | no yaw swing, vertical follow |
| S9 | Ride a moving platform (path, 4 m/s) while jumping on it; rotating platform | rigid ride |
| S10 | Spiral ramp, 3 turns, radius 6, inside a cylinder wall | sustained align + collision |
| S11 | Enter/leave each `cam_volume` mode, incl. overlapping priorities and a cut | blends, control frame hold |
| S12 | Ladder 8 m, pole, bars, ledge shimmy | climb mode |
| S13 | Pool: surface, dive, breach; floating blob to blob | swim mode, water boundary |
| S14 | Key orbit: 60 ms tap, 1 s hold, alternating taps; stepped mode | ramp, nudge |
| S15 | Every showcase level golden replay | everything |

| Metric | Definition | Pass |
|---|---|---|
| camInSolid | frames with the camera position inside a SOLID collider | **0** |
| nearPlaneCut | frames with a solid face within 0.12 m of the camera along any of 6 axes | **0** |
| heroOccluded | % of frames where ≥ 2 of 3 rays camera→hero hit a non-faded solid | **< 0.5 %** overall, < 2 % in S5 |
| heroInSafeRect | % of frames with hero chest inside NDC x ∈ [−0.6, 0.6], y ∈ [−0.6, 0.7] | **≥ 98 %** |
| focusBob (S1) | max − min of focus Y over the chain | **≤ 0.02 m** |
| landingEase (S2) | time from landing to within 5 % of the new line; overshoot | 0.30–0.40 s; overshoot ≤ 2 % |
| landingPreview (S3) | landing point inside the screen for ≥ 0.3 s before touchdown on falls > 6 m | **100 %** |
| autoYawDuringManual (S7) | frames with non-zero auto/whisker yaw while look input ≠ 0 or `manualT < 2.5 s` | **0** |
| swingTowardLens (S6) | total auto yaw while travel is ≥ 150° from camera yaw | **0 rad** |
| alignSettle (S6) | time to bring Δ from 90° to < 15° at run speed, Normal | 1.2–2.0 s |
| yawAccel | p95 / p99 of ‖yaw acceleration‖ on frames without look input | **≤ 8 / ≤ 14 rad/s²** |
| pitchRateAuto | p95 of ‖pitch rate‖ without look input | ≤ 0.35 rad/s |
| distPump (S5) | distance direction reversals per 10 s | **≤ 2** |
| shaftYaw (S8) | total ‖auto yaw‖ during the climb | ≤ 5° |
| platformRel (S9) | hero screen-position jitter (px at 1080p, frame to frame, standing on mover) | ≤ 1.5 px |
| keyTap (S14) | yaw change from a 60 ms tap | 6° ± 0.5° at 30 / 60 / 144 Hz |
| keyHold (S14) | yaw change over a 1 s hold | 2.20 rad ± 3 % at 30 / 60 / 144 Hz |
| fpsIndependence | camera pose difference at t = 5 s between 30/60/144 Hz runs (S1, S6) | ≤ 0.15 m, ≤ 1.5° |
| blendContinuity (S11) | max yaw rate during blends (excluding declared cuts) | ≤ 3 rad/s |
| controlHold (S11) | hero heading change caused by a camera cut while a move key is held | ≤ 5° |
| rayBudget | rays / frame, ms / frame | ≤ 12 avg (≤ 20 peak), ≤ 0.15 ms |
| determinism | pose hash of the same replay twice | identical |

Human checklist (`docs/qa/camera.md`, Wave 6): play the same 5 levels once per scheme without ever touching the look keys/mouse and note every moment you wanted to; then once steering constantly and note every moment the camera argued.

---

## 15. Priorities and dependencies

| Pri | Item |
|---|---|
| P1 | Rig rewrite with per-axis priority; ground line + safe band; auto-align formula + gates; whiskers; swept-sphere pull-in with delayed ease-out; thin-occluder fade; key orbit ramp + recentre + presets; options; modes follow/aim/mount/flight/kart/swim/climb/fixed/rail/side2d; `cam_volume`; `cameraHint` glance; control frame hold; metrics harness |
| P2 | Slope assist, ledge peek, stepped key orbit, tower/topdown/battle modes, maker presets, hero silhouette, trauma shake, landing dip, recentre alternatives |
| P3 | Idle behaviours, photo-mode reuse of the rig, per-game default camera style in GameProject |

| Depends on | For |
|---|---|
| Collision stream (`src/collision/*`) | `sweepSphere`, back-cast (exit point), collider flags `camIgnore`, normals on hits |
| Controls stream (`src/input/*`) | `look` split into `lookMouse {dx,dy}` (pixels) and `lookKeys {x,y}` (−1..1 + held time), actions `recentre`, `zoomIn`, `zoomOut`, `lookBack`; options storage |
| Feel stream | state classifier, `climb.kind`, `water.mode`, `_wish` reading `camera.inputYaw` |
| Motion (`path_track`) | rail mode, volumes on movers |
| Rules | `cameraHint` action, `channel` gating of volumes |
| Water | water boundary flagged non-solid for the camera; underwater tint handled by `src/water/underwater.js` |
| Terrain / parts | `def.camThin` on decor defs (text.lint-style check: every fence/pole/tree def declares it) |
| Game layer | `level.ext.camera` pass-through |

---

## 16. Sources consulted

- "50 Game Camera Mistakes" (GDC talk by the camera designer of a well-known desert adventure) — summary notes: https://matellion.blogspot.com/2016/08/50-common-game-camera-mistakes-and-how.html ; talk page: https://gdcvault.com/play/1020460/50-Camera
- "Scroll Back: The Theory and Practice of Cameras in Side-Scrollers" (taxonomy: platform-snapping, camera-window, projected-focus, region-based anchors, cue-focus): https://www.gamedeveloper.com/design/scroll-back-the-theory-and-practice-of-cameras-in-side-scrollers
- Community documentation of a classic 3D platformer's camera mode list (open, close, behind, fixed, parallel tracking, tower, boss): https://www.ukikipedia.net/wiki/Camera
- Article on the evolution of movement and momentum in 3D platformers: https://goombastomp.com/mario-movement-evolution-3d-platformer/
