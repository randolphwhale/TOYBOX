# Music Room test record

[Maker guide](README.md) · [Clockwork Garden level](clockwork-garden.level.toybox) · [Score](clockwork-garden.toybox-song.json)

These measurements cover the Music Room branch in isolation, using Node 24.22.3 and the offline builder where specified. Browser numbers come from a shared Linux host. The [compatibility sweep](logs/compatibility.log) records 14 successful process exits on the first warning and layer build. It includes 400 malformed share inputs, 90 showcase theme choices, the existing story and rules suites, and 126 played parts in the Challenge suite. The [follow-up](logs/placement.log) repeated the two wide suites, the course and Polygon Studio brush placement after separating fresh choices from old defaults.

## What the tests exercised

| Harness in `dev/qa` | Result and evidence |
| --- | --- |
| `music48.mjs`, `musicEvents48.mjs`, `musicLayers48.mjs` | [Score, events and sound](logs/director.log). The 480-tick cases cover a chord, triplet, sustain, late snare, clip transforms, cues, undoable quantization, all 29 remixable themes and rejection of invalid scores. Six real zones and 24 edge crossings exercise cancellation, overlap, priority, battle and script overrides, silence, death, victory and restart. An isolated player pool reversed 400 fades. Layer threshold overrides changed gains while points, health and time stayed equal. Cached-voice tests include a simulated offline device. |
| `musicShelf48.mjs` | [Project transfer](logs/shelf.log). Six import paths, conflict remapping, old and missing patches, a damaged score, oversized lanes, unknown references and expansion checks. Two repeated songs in a test project took 97,939 JSON characters as copies and 50,165 with shared storage. |
| `musicMidi48.mjs`, `musicGeometry48.mjs` | [Earlier failures and passing repeats](logs/transfer-and-bands.log). The MIDI reader had been using the number of the pan controller as its value. Tested controller 10 at five positions, movement warnings, percussion, twelve channels and shortened endings in both meters. A stretched round zone showed its 45 cm fade contour at 11.25 cm on one axis. Compared 468 drawn mesh points to actual layer gain, exit and speaker falloff functions after correcting the contour. |
| `musicHazards48.mjs` | [Actual pieces and collision](logs/hazards.log). Tested 4,320 block frames, 11,232 spike or flame frames, 432 local contact boundaries and 12 changes of tempo during a warning. Tested 3/4 and 4/4 at 60, 97, 112, 120, 159 and 200 BPM. A separate series uses 30 fresh heroes so immunity from a previous hit cannot hide a late or early hit. These include half speed, normal and 1.75× actor rates. Palette and eyedropper cases check old grates and trigger timing. |
| `musicCourse48.mjs` | [Clockwork Garden runs](logs/course.log). Six playthroughs using real pieces, movement, jump controls and the melody lock. Each reached the goal with 20 coins, three hearts and no deaths. The first 800 shared 100 Hz ticks matched for the beat clock, both alternating tiles, Carnival drum colliders and spike state. Tested mute, unavailable audio, groups of up to five simulation ticks, 170 ms without a world update, an edited note and removal of the music service. The interruption here is simulated. |
| `musicTapper48.mjs` | [Cabinet and rankings](logs/tapper.log). Drove the mounted game through 68 perfect taps, scored 22,700, received the H signal and dismounted. The normal chart took 2,001 ticks. The same notes in 75% practice took 2,667 ticks. Checked separate scores, dated and named boards, no repeated ticket award and legacy cabinet playback. Calibration used eight simulated 70 ms delays. |
| `musicArcadeRank48.mjs` | [25 Arcade scenes](logs/arcade-rank.log). Decathlon had the most visible mesh nodes before frustum culling at 1,203. Neon Concourse had the most vertices at 287,122. Twelve Doors had the most authored parts at 142. The comparison uses Decathlon because its geometry is close to the vertex maximum while its mesh count is highest. |

The Music Room preserves `level.ext.songs` so earlier songs stay readable. Its optional mix controls live under `level.ext.music.room`, version 1. Unknown room versions remain untouched. Published notes include integer `tick` and `ticks` at 480 PPQ alongside the earlier step fields. The optional local render cache stores dry repeated pitched sounds in memory. Noise, percussion, changing layers and effect sends stay live.

## Offline checks

The [first full editor run](logs/loop-earlier.log) used HeadlessChrome 151.0.7922.34 and offline SHA-256 `34ff68e6fc7a0e716481becf669a082c93fe60548caa8c6511cf65a30d1011b2`. From a start and a floor it placed nine notes with the mouse, undid and redid the single publish command and reloaded. Cancel restored the previous sound state. A Web Audio analyser measured maximum window RMS of 0.0496 in the drawer and 0.0220 in play. The imported course then finished with 20 coins. This run failed at the next cabinet screen because the test called restart directly while the win card still held input. The revised harness uses Play again. This script runs groups of simulation frames synchronously and pauses the normal render loop. Its positive output and dropped-step counters establish output and scheduling pressure. They do not establish gapless playback.

## Reproduction

Run from the project's root with its dependencies installed. The Node checks above use `node dev/qa/<name>.mjs`. Keep the browser slot guard enabled. The browser tests use fresh profiles. Set `OFFLINE` to the absolute path of the builder for that run.

```sh
npm run build -- --outDir dist48
node dev/build/offline.mjs dist48 ../Toybox-Builder.html
node dev/qa/w3_chunks.mjs --dist dist48
export OFFLINE="$(realpath ../Toybox-Builder.html)"
node dev/qa/musicBrowser48.mjs ../music-ui
node dev/qa/musicAudio48.mjs
node dev/qa/musicWorld48.mjs ../music-level
node dev/qa/musicFiles48.mjs ../music-files
node dev/qa/musicArcade48.mjs --prerender
xvfb-run -a node dev/qa/musicFirefox48.mjs ../music-firefox
```

The first two browser scripts load modules from a temporary local server. The others load the standalone HTML. The builder and game make no public requests during the offline tests. The Firefox script requires Playwright with Firefox. On a computer with a display, omit the `xvfb-run -a` wrapper.

## In progress at handoff

[18 Node suite exits](logs/compatibility11.log) passed before the final live-conductor save guard in 19e7116. [Four actual downloads](logs/downloads8.log) passed on candidate8, SHA-256 `8783e87bac54267a06c9833bc9021dba0c1fc4681a05ab951dcc12448b36465f`. The same accented title and emoji round-tripped through the codes and downloaded files. Shared and full copies used 25,609 and 49,488 bytes readable or 4,459 and 4,940 compact. The [lesson repeat](logs/lesson8.log) went off course on the first W hold and missed the opening gate. The camera in the screenshot was low and angled. A keyboard-only control scheme was selected for the next repeat, which has not run.

Rebuild from the branch before repeating the commands above. Chromium audio still needs confirmation that stopping clears the echo return and prerender cleanup works. Repeat browser editing, zone map and concurrent saves, game route, cabinet, 3/4 visuals and Decathlon measurements. The Firefox script has not run. The available host is Linux, so Windows Firefox still needs a separate machine. No release verdict.
