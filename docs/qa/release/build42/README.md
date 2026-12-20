# Build 42 · Borrowed Wings and Melt and Set

## What to run

The offline HTML contains 52 modules. Its SHA-256 is `a3f652aa3a93a1ac3e2ade86c17c68dfa0b160023925357e6be43047619ac2c0`. The last runtime change is `ead0072`. See [Vite](vite4.log), [chunk boundaries](chunks4.log), [final twelve-script rerun](regression/r6/run.json) and [roadmap status](../../../ROADMAP-STATUS.md).

Open [Borrowed Wings](borrowed-wings.level.toybox) in the maker. The [flight run](regression/r6/wings42.log) tested 21 successful launch and release timings plus an early miss. Refer to the [host report](hosts/README.md), [maker guide](hosts/Maker-guide.md), [protected actors](hosts/Exceptions.md), [spawn CSV](hosts/spawn.csv) and [post-update CSV](hosts/warm.csv). Both passes used 647 worlds. The 521 playable bodies use 21 movement profiles and 151 primary attacks. Each pass had 510 normal exits, 11 intended bursts and 126 protected entries. A roster test cannot judge the feel of each move.

## What changed since the last shared build

| Area | Evidence | Limits |
| --- | --- | --- |
| Ice | [Campaign ray and gameplay check](regression/r6/ice42.log) and [browser report](ice/README.md). The scene contains five cubes, five thin sheets and the climbable frozen waterfall. The original 282 risky sightlines fell to zero. Eight other ice variants were inspected. The active sheet cracked, gave way, allowed swimming, refroze and supported Pip. | The ray count measures a draw hazard. It is separate from the sampled rendered pixels. Water nearer the camera should remain visible. |
| Replay | The [initial offline run](replay/repl2.log) showed a 40p freeze, then a 40u recovery with unwanted yaw. The [corrected offline run](replay/recapture/run.log) won Sunny Side Sprint, clicked Play Again and held W for 30 frames, from (0,1,−3) to (0,1,0.6833). Keyboard replay then strafed in Kickabout Canal. The [capture suite](regression/r6/capture42.log) covered eight handoffs. | Chromium with simulated desktop input. Real hardware and completely absent key releases remain separate risks. |
| Portals and ledges | [Offline pull-up, let go and entry](portal/run.log), [diagonal grip](portal/diagonal.jpg), [252 drawn views](regression/r6/portal42.log), [arm placement and collision cases](../build40/topiary/README.md) and [moving release probes](regression/r5/rimExit40.log). | Extreme crushes and other moving arrangements still require individual review. |
| Signs and Mascot | [Browser history](../build40/signs/README.md), [final framing cases](regression/r6/signFrames40.log), [boss recovery](regression/r6/mascot40.log) and [conversation test](regression/r6/signMascot40.log). | The last lettering and hat adjustment has automated projection tests. Repeat first-person and oblique browser views on the packaged build. |

The offline replay and portal runs used the integrated pre-sign candidate `9bd269487c94ba8e9bf540115ef46209c314e86aa1ef561bd6cf1f35b40e9bd8`. Only sign framing, the camera rig and dialogue UI changed in runtime source between it and the release. [World 1](../build40/world1/README.md) preserves the earlier keyboard, bank, NPC and terrain evidence, including unresolved input uncertainty.

## Reproduction

Use Node 24 and a disposable browser profile. Run `npm ci`, `npm run build -- --outDir dist42`, `node dev/build/offline.mjs dist42 ../Toybox-Builder.html` and `node dev/qa/w3_chunks.mjs --dist dist42`. From the source directory run each .mjs file below with Node. Browser tests use a separately installed Puppeteer and Chromium.

```sh
node dev/qa/ice42.mjs
node dev/qa/ice42Browser.mjs --file ../Toybox-Builder.html --out ../ice-check
node dev/qa/wings42.mjs
node dev/qa/replay40.mjs
node dev/qa/replay40Browser.mjs --file ../Toybox-Builder.html --out ../replay-check
node dev/qa/topiaryBrowser40.mjs --file ../Toybox-Builder.html --out ../portal-check
node dev/qa/signFrames40.mjs
node dev/qa/signMascot40.mjs
```

The [first](regression/r1/run.json), [third](regression/r3/run.json), [fourth](regression/r4/run.json), [ice](regression/iceR1/run.json), [fifth](regression/r5/run.json) and [sixth](regression/r6/run.json) rounds each contain the commands, input fingerprints and results for their own snapshots. Some tests repeat. The abandoned second round referenced an incorrect script name. The final 12 scripts exited successfully. Older negative controls, exploratory attempts and pre-fix failures remain labelled. This is a development checkpoint.
