# Build 41 · Mothlight Lane and Polygon Studio

20 December 2026 UTC. Start with [the illustrated guide](polygon/README.md) or [the exported course](polygon/mothlight-lane.level.toybox). [The opening view](polygon/in-play.png) shows a shared lamp, the two moths and the walk-through arch.

## Polygon Studio

The [verification record](polygon/verification.md) lists authoring, storage, compatibility, picking and gameplay checks. Browser import of the exported 38-part course preceded the final trap and pointer patches. It completed with ten coins, one star and no deaths. The [integrated route](regression/r3/polygonRoute41.log) covers two intentional misses and 25 pairs of jump timings. The [geometry run](regression/r2/polygon41.log) includes repeated complex drawings, altered pivots, moving supports and stretched cylinders.

The editor stops refreshing an unchanged background behind the workshop while keeping the drawing preview, animations and live scene changes current. The [controlled refresh test](regression/r3/polygonBackdrop41.log) distinguishes those states. The separate file-storage observations in the guide still apply. Keep an export of any work you want to retain.

## Terrain and performance

- The inherited [Build 39 test](../build40/regression/before/b39/terrain39.log) and [Build 40 test](../build40/regression/r7/v1_terrain.test.log) exposed 17 excess costs. With 16 repeated sections, [69 scalable definitions at nine sizes](sections/sects39.log) produced 60 failures across 621 combinations. The worst submitted 650,688 triangles. The [first pass](sections/sects1.log) left five failures. The [integrated sweep](regression/r2/section41.log) finished with zero and a peak of 60,000.
- Mesh detail accounts for the full authored run. The ice scatter is part of the material. Pillar fields share indexed surfaces. Detail depends on projected size and proximity. Draw selection does not change the collisions. [Five dense layouts](regression/r3/pillars41.log) include a field of 8,192 pillars. A separate 768-support run was grounded for 142 of 144 ticks. The [early overview](sections/field01.log) exposed dropped cells.
- The [terrain suite](regression/r3/v1_terrain.test.log) covers 130 scalable definitions, 107 textured types and 1,600 top samples on 64 placements. This samples authored parameters. Arbitrary combinations, every texture and moving joins have yet to be reviewed. [Region streaming](regression/r3/stream19.log) also passed camera motion, unbatching, removal, restart and disposal on a scene with 2,570 entities.
- In [the first picker probe](sections/land01.log) the start marker in front of a stone was selected correctly. [The repeat](sections/land02.log) tested an unobstructed ray as well, then ran the 768-pillar field in offline Chromium. Inspect [play](sections/run.png), [trim](sections/lip.png), [underside](sections/under.png), [overview](sections/overview.png), [ice](sections/ice.png), [walls](sections/walls.png) and [cake](sections/cake.png). The screenshots predate the pointer and trap changes. They use a software renderer and provide no hardware frame-rate guarantee.

## Repeatability and regression

A [failed restart comparison](regression/local0.log) showed initial wind streaks varied. The [repeat](regression/r3/localFx41.log) checks six traps across 240 ticks per run with a restart, an extra neighbour and a new seed. Region streaming uses wall time only for optional visual uploads and retirement. The [previous lint](regression/lint1.log) now [passes](regression/r3/determinism.lint.log) with its original baseline. 598 legacy hits still need review.

The manifests include input hashes, arguments and times. [r1](regression/r1/run.json) and [r2](regression/r2/run.json) ran 15 scripts each at dc207b6 and 053f89b. [r3](regression/r3/run.json) ran 13 scripts after the new lock and visual randomness work at 7e5fd05. The terrain and browser results above describe individual probes. The manifests record process results only. Native pointer verification from the [Build 40 replay follow-up](../build40/world1/README.md) continues.

[Build log](vite5.log) · [Module check](chunks5.log). The offline HTML has 52 modules and no static cycles. Size 19,274,398 bytes, SHA-256 `cbe9ab7f1980dfa7aeeb71da51638377ab0ededbc79c2a99e14bcb6638080e1b`.

The [clean install](reinstallBuild41.log) of the 41 source archive reproduced the packaged offline HTML byte for byte.

## Repeat locally

From the source folder, run `node dev/qa/polygonRoute41.mjs`, `node dev/qa/section41.mjs` and `node dev/qa/localFx41.mjs`. The browser checks need Puppeteer and Chromium. Put the offline HTML one directory above the source and use `node dev/qa/sectionBrowser41.mjs --file ../Toybox-Builder.html --out ../land`.
