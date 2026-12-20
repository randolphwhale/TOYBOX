# Gravity, flight and water

## Play Corkscrew Reef

Open [Corkscrew Reef](corkscrew-reef.level.toybox) through Import and Play. Swim forward through four tide pools. The first pool is still. The next three turn gravity by a quarter turn and add 2.5, 3.5 and 4 m/s to the current. Follow the line of small coins to the star.

For the harder route, swim back left at the start to find the first large coin. Return to the middle of the tunnel between turns. Look near the bubbles for the next three large coins. Each vent supplies air. The course has 67 ordinary editable pieces. The share file and its compact code round trip with hash `19mv9j`.

## Play The Echo Lock

Open [The Echo Lock](the-echo-lock.level.toybox). Wait two seconds on the first plate in the Tick-Tock suit. Run to the second plate and stop. Hold Action for about half a second to leave an echo. One lamp tracks the echo on the first plate and the other tracks Pip. Lighting both opens the gate permanently. Follow the remaining coins to the star.

The puzzle uses 51 editable pieces. The share and compact code have hash `o3owmm`. At 20, 30, 60 and 120 Hz the [keyboard route](integrated/4eea8ca/flight45_echoLock.log) earned nine coins and finished in 5.75 to 5.8 seconds. Without the echo the gate held at all four rates. A separate probe placed the hero beyond the closed gate and verified the star remained inactive until the puzzle fired.

## Findings

* A projectile with a physics body stores its lower pole. Changing up without preserving its centre moved the apparent hit. Centre, visual origin and field sample now agree. Bodyless shots retain their native point. Returning throws bank toward a moving hand, including when the thrower rides a rolling deck.
* Lodged arrows, sticky charges, paint and arena marks retain a point and orientation on the struck material. A holder's yaw alone loses the support's pitch and roll. Blade histories, hand effects and held shadows also need scene coordinates while an actor simulates in its local frame.
* Surfaces distinguish a placed source and a caster. Same-owner attacks can merge, while a caster's cleanup leaves overlapping puzzle and player surfaces alive. Transformed surfaces, draining puddles and wind-spread flames retain their caster. The existing global cap of 24 live patches still applies.
* Pool flow, surface direction, volume membership, bubble emitters and the camera waterline now use the full live rigid transform. A phase offset on the first tick is setup displacement. Counting it as velocity could eject a swimmer. A field change while still submerged now preserves the stroke and transports a dash.
* The camera sampled water before its final gravity and view adjustments. Water now reads the final pose. Underwater side probes could steer the view into an arch during a held forward stroke. Explicit look and recenter controls remain available.
* Stationary hearts, stands, coins, keys and suits use their authored bases and local up. The model, sensor, proximity centre, acquisition effect and refill departure plane agree. This covers newly spawned stationary gear. Launched rewards and opening animations keep their separate physics. Explicit rotations and grouped placements keep the maker's orientation.
* Adjacent pools can meet without drawing an opaque wall inside the tunnel. The overlap check preserves exposed sides, partial joins, gaps and liquid boundaries. Sea rings track the camera when it turns.
* Time effects save positions, facing and motion in scene coordinates. Rewinding checks destination space before committing. Replays and mirrored twins use their own live pose for pressure plates. Each plate retains its configured weight filter.
* A grapple checks its full reach against intervening solids, including the last stretch to the target. Cables and suit supports use live attachment points when their platform rotates. Skye's updraft now acts along the local up axis.
* A tilting surface could carry an actor through its own steepening face. Successive samples along one foot-disc radius were each allowed another step. The moving support now gets a single step plus the walkable rise along that ray. Ordinary fixed slopes retain the prior slide rule.

## Reproduction

Run these from the source root with project dependencies and the browser prerequisites used by the existing QA scripts. Each source probe creates fresh play worlds. The browser script accepts an offline build path and an optional output directory for its captures.

```sh
for test in shots returners trails groups marks patches owners movingEffects lodged water volumes waterRoute waterLens waterView sea joins pickups stands fieldItems pillar pose casts delayed traps rewind echo twin suitProps updraft reach swing lash wire course echoLock
do
  node "dev/qa/flight45/$test.mjs" || exit 1
done
node dev/qa/flight45/patches.mjs --native
node dev/qa/flight45/course.mjs --legacy
node dev/qa/flight45/browser.mjs ../Toybox-Builder.html
node dev/qa/p2_moving.mjs --json
```

The optional `--write` argument to either course script regenerates that share fixture. By default each test reads the saved file. `course.mjs --quick` runs only at 60 Hz.

## Focused checks

The [integrated run](integrated/4eea8ca/runs.log) exercised source revision `4eea8ca` from the Build 45 integration. Its 37 focused runs reported **787 passing scenarios**. Another 14 control runs exited successfully, including the suit course, gravity, terrain, flip, rides, mechanisms, prop support and 91 goal cases. Each [script log](integrated/4eea8ca/) records the measurements for that revision. The earlier [development results](after/) record changes at individual checkpoints. A scenario can include multiple measurements.

| Script | Cases | What is exercised |
| --- | ---: | --- |
| shots | 31 | Signal changes, six field axes, scaled bodies, direct and radial flight, stuck arrow |
| returners | 13 | Native returner, strafe, fast catch, bank and rolling deck |
| trails | 9 | Sword and launch histories, held shadow and lane blend |
| groups | 14 | Rigid battery and sling on a scaled support, yaw and diagonal spin, six anchored directions |
| marks | 4 | Material point and orientation through full rigid rotations |
| patches | 36 | Paint surface, shocks, bounce, updraft and placed effects across six directions |
| patches --native | 6 | Real paintball equipment action across six field directions |
| owners | 6 | Placed source, anonymous spell, two casters, same-owner repeat, transformation, drain and spread |
| movingEffects | 20 | Moving and authored patches, support lifetime, charge and mud landings |
| lodged | 12 | Lodgement, stick, detonation and growth on rotating material |
| water | 46 | Currents, air and waterline across rotated and translated rooms |
| volumes | 13 | Tilted pool types, vents, moving volume velocity and solid control |
| waterRoute | 16 | Forward, reversed, dash and dry controls at 20, 30, 60 and 120 Hz |
| waterLens | 5 | Rotated waterline plane and mask inputs, including oblique spin |
| waterView | 24 | Final camera pose at deep, line and dry points, manual steering, recenter and shot overrides |
| sea | 9 | Rotated ring placement, tide phase and commands affecting sea level |
| joins | 8 | Wet seams, partial cover, exposed edges, moving joins and a different liquid |
| pickups | 26 | All 12 orbit trial positions on moon and column, native walks, drops, decoys, refill, gated field and full grouped spins |
| stands | 24 | Scaled gear and spell stands at 0.25× and 3×, leaving and rearming |
| fieldItems | 67 | Coin, big coin, key and suit axes and triggers, flips, moon, cylinder, launched items, signals and a 1,600-coin static batch |
| pillar | 29 | 24 hero or walker rotation cases plus five unchanged controls on fixed shapes, steep grades and a turning deck |
| pose | 28 | Moving and grouped mechanisms, orientation, weights and item effects |
| casts | 35 | Charge, release, chain, healing, movement and protection in different fields |
| delayed | 12 | Star Shower, summons and treasure magnet |
| traps | 24 | Temporary ice, moving platforms, attachment and a single bubble pop |
| rewind | 28 | Tick-Tock suit, Hourglass spell and boss marks across field changes, blocked returns and a moon walk |
| echo | 14 | Replay path, rides, plate activation and weight filters |
| twin | 23 | Twinling mirroring, redraw, swapping, moving plates and blocked destinations |
| suitProps | 35 | Spell-like suit platforms, cloud, leaves and planting while turning |
| updraft | 21 | Skye under 0.2 to 1.5 times gravity and catching a column late |
| reach | 36 | Near, far and partially blocked targets, small and large bodies, one-way and solid barriers |
| swing | 24 | Eighteen real swing landings and six matched runs without the swing |
| lash | 36 | Remote rewards, gate effects, target acquisition, rotating anchors and hook release |
| wire | 28 | Touch, curved and moving cables, cut and long paths |
| course | 8 | Direct and four-vent routes through the imported share file at 20, 30, 60 and 120 Hz |
| course --legacy | 8 | Same objectives on the earlier reef layout |
| echoLock | 9 | Four timed solutions and five gate and goal controls |

The [native marker checks](integrated/4eea8ca/flight45_patches_native.log) use the real equipment action in six fields. Most other shot cases place a shooter, force a field signal or directly issue a known shot to isolate its response. Water route and course checks drive game input. Camera plane checks inspect values passed to rendering. Such checks alone cannot establish image quality or frame rate.

The [course traces](integrated/4eea8ca/flight45_course.log) reach the goal with 13 small coins and no dry frames in about 6.1 game seconds. The optional slalom steers with simulated WASD presses in response to local position and speed. It reaches all four air jets, takes four large coins and finishes with 50 coin units in 7.0 to 7.1 game seconds. No teleport, velocity assignment or scripted steering is embedded in the level.

The [earlier reef](during/corkscrew-reef-1ef1y7d.level.toybox), hash `1ef1y7d`, predated the correction for local pickup orientation. Its fourth large coin now sits close enough for a straight swim to earn 23 instead of 13 coin units. Its second coin needs a wider turn. The [compatibility route](integrated/4eea8ca/flight45_course_legacy.log) still collects all four large coins and four air refills. The current layout restores the intended separation between the two routes without changing old files.

### Collision evidence

The [original full moving suite](before/p2_moving.log) identified a 2.5× pillar spinning about X with the walker placed on top. The focused probe measures distance to the visible rounded cap triangles. It uses the upper-body centre from the existing moving test, omits the feet and allows 0.10 m, half the broad test tolerance. It checks the first 34% of a turn, including release, at four frame rates. The walker thinks independently for the spawn tick and has its steering disabled during measurement. The hero uses the normal controller without held movement.

The walker reached 0.253 m inside the X-spinning cap at both 60 and 120 Hz [before](during/pillar.log). The corresponding [new readings](after/pillar.log) are 0 and 0.009 m. The largest remaining reading was 0.062 m near an edge on Z spin, unchanged in the control run. The old steep ramp still slides 9.836 m over 180 steps. The fixed pillar, block, level turntable and gentler ramp keep support after settling.

The [full rerun](after/p2_moving.log) logged 3,546 movement runs without a clip or a floor failure, 364 crush events, 540 of 540 clean pins, 115 moving mechanisms over 138,000 frames and 4,440,744 hurt-volume probes on 83 hazards. It ran after the collision change. The later integrated check repeated the 29 focused pillar cases.

## Scope and history

* [Before](before/) contains starting checks from the development branch based on `c0a617a`. Early probes sometimes have fewer scenarios than the final versions. The static moving-effect probe was later extended to include live landings and cleanup.
* [During](during/) preserves exploratory failures. The first course geometry blocked swimming. The second passed only eight small coins as the view turned. Early lodged traces compared the flower to a stale angle after a further three steps. Their arrow and charge offsets were genuine. The exploratory paintball script used an earlier bounce expectation. The fade probe also caught a 0.0011 residual during the transition.
* [Integrated](integrated/) includes a temporary build with the aiming, combat, actor frame and loadout modules from `3c8dfdc`. The offline module import check covered 52 chunks. [Ferry 26](integrated/ferry26.log) took the native sling from main to moon and back in this offline file. The test positioned the player at each sling and advanced its flight explicitly. This temporary build predates the final pickup and pillar changes.
* [Post-collision](post-collision/) records the additional movement, spin, rider, surface, pickup and direct-course reruns. `p2_movement` passed 17 checks, `v1_motion` passed 41 and `v2_motion` passed 19. Earlier camera checks passed 46 and 55, and the water suite passed 89. The aim check used `--quick`.
* [Merged](integrated/merged.log) used `9953d29` plus the pickup, pillar and surface-owner changes. The [tilt checks](integrated/tilt/) used an overlay of the moving-pose work on `a6043a2`. These snapshots preceded the final integrated rerun.
* Early browser checks timed out on the chooser or missed the canvas with the first click. The [offline rerun](integrated/offline/browser.log) on an overlay of `96f069b` used a trusted click on the visible chooser and completed the earlier reef in 344 wet frames. It imported an earlier Echo Lock via a simulated file drop and reached its goal with nine coins. The marker probe granted equipment directly, set the pointer-lock test flag and then fired through the canvas. There were no reported script errors, shader warnings or external requests. Compare the early [pool join](captures/reef-130.jpg) with the [open passage](integrated/offline/captures/reef-130.jpg).

These runs do not cover every projectile family, all water and moving-part combinations, every display size or arbitrary custom levels. The rotation and collision traces are sampled. They can miss a contact between observations. No hardware frame-rate claim follows from these tests.
