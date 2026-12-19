# Build 40 · Gravity and moving supports

## Play the course

In Toybox, import [Tumbling Ferry](tumbling-ferry.level.toybox) and choose **Play now**. Hold forward all the way across the two linked decks, down through the notch and along the underside. The Goal Star is beyond the fifteenth coin. The file also opens for editing. Both decks, their rigid motion, the pickups and goal are ordinary editable parts. No special handling depends on the course name or IDs.

## What changed

- A grounded character now follows a turning material point. The gravity query predicts that point and transports its orientation. Collision applies the actual displacement once. Jumps retain inherited platform velocity and leave the moving frame. The follow camera accounts for changes of basis and no longer subtracts a second copy of platform velocity from grounded movement.
- Wrapped terrain samples the underlying collision geometry in the support's own axes, including tilt, and reprojects normals in scene space. Rounded deck corners use the closest tile to break tied interior contact scores. Tilted spheres retain their transformed centres. A rebuilt local collider preserves its backing support, sensor, climb and ledge references. Curved turns on one continuous support do not trigger stair easing.
- Clockwork paths and tangents follow the same surface projection. Optional surface-aware patrol extents inspect projected positions against real obstacles. Existing planar queries retain their original convention.
- Read-only frame, standing-volume and ground queries use an independent clearance space. Placement can keep the checked feet fixed. Fresh starts, respawns and placed native mounts use foot anchoring, with a legacy player-start fallback when only the old pivot clears a solid.
- Held objects enter the carrier's local physics frame, including fuse and blast calculations. Free physics props use local gravity when explicitly enabled. A held item's projection cannot cache the player's live collider space before the moving supports update.

## Reproduce

Run from the project root in a configured Node QA environment. The browser script expects the offline HTML beside the project folder unless passed a different path. Its output images replace the captures here.

```sh
node --test dev/qa/gravity40/trace.test.mjs
for test in carry seams routes extent query entry held propdeck detach transfer course
do
  node "dev/qa/gravity40/$test.mjs" || exit 1
done
node dev/qa/gravity40/browser.mjs ../Toybox-Builder.html
```

`course.mjs` reads the saved file, imports it through the share library and checks a second share-code round trip. Use `--write` only to regenerate the exported level. To inspect individual cases, try `node dev/qa/gravity40/seams.mjs notch:bank:travel_bounder paired:tilt::60:far` or `node dev/qa/gravity40/carry.mjs ring:bank:120`.

## Evidence from the development pass

[Before](before/) contains the original Build 39 regressions plus new probes pointed at the pristine Build 39 engine. [After](after/) holds the reruns against the integrated working tree. These are development checkpoints. Some other features changed during this pass. The first four rows below have comparable original-engine runs. Remainders are reported on the new implementation only.

| Probe | Build 39 passed | Build 40 passed | Exercise and limits |
| --- | ---: | ---: | --- |
| [carry](after/carry.log) | 1/20 | 20/20 | Stationary player on moving supports. Six seconds per case after settling. Slide, yaw, roll, orbit and oblique spin on wrapped and rounded decks, ribbons, planets and multiple moon lobes. |
| [seams](after/seams.log) | 0/21 | 21/21 | Ten seconds held W through real Input, movement and camera. Paired wrapped decks, linked rounded decks and a concave polygon. Four runs use direct mount setup, followed by real steering. Includes 20, 30, 60 and 120 Hz cases and two far from the origin. |
| [routes](after/routes.log) | 1/13 | 13/13 | Matched stationary and moving worlds. Checks material-space patrol, rendered actor origin, heading during travel, and projected tangent where applicable. Reversal while waiting is logged separately. |
| [extent](after/extent.log) | 0/4 | 4/4 | Controlled patrol queries on the side of a cylinder and a sphere, with and without a wall. Unobstructed 20 m front and rear, shortened only on the obstructed side. |
| [query](after/query.log) | — | 6/6 | Six gravity directions, each with a cold start and two direct respawns. 108 position probes including mounted proxies. Checks blocking, ignored geometry, support and air, and unchanged live player state, tick, contacts and signal count. |
| [entry](after/entry.log) | — | 4/4 | Direct lane-destination calls at a chamber edge. Tests both supported and airborne targets. Rejects an apparently clear location that would rotate the body centre outside the field on the next tick. |
| [held](after/held.log) | — | 4/4 | Native E pickup, checked wall transfer, optional checked transfer home, full Fuse Bomb timer. Both free-prop gravity options. Observes blast centre passed to combat and carrier release. |
| [propdeck](after/propdeck.log) | — | 5/5 | A crate settles before motion starts. Still control plus translation, yaw, roll and oblique spin. Checks its feet against a fixed point on the rendered deck. |
| [detach](after/detach.log) | — | 14/14 | Gameplay jump input at 120 Hz. Launch velocity, detachment, recapture and no-carry controls. |
| [transfer](after/transfer.log) | — | 12/12 | Blue Crossing goal runs at 20, 60 and 120 Hz. Forward to launch, coast, resume forward after landing. Stock layout, moving target, late high-priority target and source switched off in flight. Two variants use controlled signal changes. |
| [course](after/course.log) | — | 3/3 | File at 60 Hz and share code at 30 and 120 Hz, with different starts. All collect 15 coins and finish with zero airborne samples. |

### Measurement detail

The stationary runs include 6,740 motion samples and 1,220 independent triangle samples. Maximum anchor drift was 0.000177 m. In the seam runs the support changed 79 times. There were 4,434 triangle samples including 437 near joins. No sampled air, lost support or dropped movement occurred. The largest absolute body-to-triangle distance was 0.09362 m against a 0.14 m edge tolerance. The rendered root followed the physical feet to the logged precision. A rendered surface gap at a real corner remains measurable even with no root error. A separate ordinary stair in [mesh39](after/mesh39.log) retained 0.173 m of visual step easing.

`mesh.mjs` raycasts actual visible mesh triangles and returns transformed vertices. `trace.mjs` evaluates the signed distances independently of the collision floor. On a seam both distances use the body ray's triangle. The moving deck anchor comes from the rendered material transform. Gravity up during traversal comes from the physical frame. These checks do not reconstruct animated shoe soles, every triangle along an edge, or extrema between samples. The 21 [synthetic trace tests](after/trace.log) exercise the measuring code, including bad and incomplete input. They add no gameplay coverage.

### Compatibility checks

Thirteen existing suites completed on both the original and modified engine. These were `gravity23`, `orbit24`, `surface25`, `riders25`, `terrain26`, `spin31`, `flip37`, `mesh39`, `ribbon39`, `actors39`, `f1_camera.test`, `fx_camstep` and `v1_camera.test`. Their logs are in the corresponding before and after directories. The gravity checks include Gravity Lab and a wall ride. Boss placement checks in orbit24 are limited setup and trial checks. They do not establish full combat wins.

### Offline browser run

The [Chromium log](after/browser.log) records a local-file run in offline mode using software WebGL at 960 × 600. The harness opened the import dialog, used the file chooser and Play button, then held a native W key while advancing the world and HUD at a fixed 60 Hz. All 15 coins were collected and the victory modal opened on movement frame 226. It released movement on that tick. No earlier dropped input, air, page errors or HTTP requests were recorded. This checks the integrated development HTML available at the time of the test.

I reviewed ten captures. The [opening](ferry-1.jpg) and [first seam](ferry-58.jpg) show the deck split clearly. The camera keeps the head and torso visible over the lip at [93](ferry-93.jpg), [99](ferry-99.jpg), [105](ferry-105.jpg) and [111](ferry-111.jpg). It briefly loses sight of the feet behind the near edge at 99 and 105. Coins can line up with the character on this straight path. [Inside the notch](ferry-127.jpg), [underneath](ferry-175.jpg), [approaching the star](ferry-216.jpg) and [level clear](ferry-240.jpg) show the rest of the route. The last filename denotes the sampling limit. The world stopped at the win.

An earlier harness assertion mistook the win modal's input release for a dropped key. The rerun records the release separately. An intermediate import attempt timed out waiting for the chooser. The test now waits for the button to be unobstructed before clicking.

### Boundaries

Rigidly linked tiles move together in these fixtures. Independent moving joints, deforming terrain, every polygon edge mode, arbitrary disjoint gravity islands, every player or vehicle action and all possible simultaneous fields remain outside this sample. Visual occlusion, local fluids, projectile trajectories and effects through changes of field, shadow contact, and a complete survey of grouped mechanisms need further coverage. No performance, controller hardware, touch or cross-browser conclusion follows from these runs.
