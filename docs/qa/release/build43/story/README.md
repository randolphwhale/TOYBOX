# Build 43 story branch test record

This checkpoint concerns campaigns, rules, settings, storage, the Journal and related editor tools. It does not sign off the rest of Stage 2. The [audit](audit.md) describes causes, compatibility choices and further work. The [maker guide](Maker-guide.md) walks through a playable question. [Mission tools](Mission-tools.md) records the still-open decision about separate level goals, Exploration and RPG quests.

## Local results on 19 December 2026

- [Focused Node run](logs/story43.log) passed all 25 groups. Both files in the campaign test kept their own answers across 24 level entries, six branch merges and three mid-run reloads each. Each party contained two recruited companions. The earlier-build file preserved the original ending, ordinary flags and level clear after a new journey was created.
- [Production build and dependency check](logs/build.log) passed. The offline builder wrote 52 modules and 19,189,532 bytes. The import check examined 1,026 source files and 52 built chunks. It found no new direct static import into a lazy chunk and no cycles.
- [Offline Chromium](logs/browser.log) completed the editor and three-file exercise. The [Lantern Pier project](lantern-pier.game.toybox) is the share code saved from an earlier run of this exercise. The final Node run imported this exact file and reached both endings. Open it in the builder using [the maker guide](Maker-guide.md).

## Offline walkthrough

| Stage | Evidence |
| --- | --- |
| Author, 1160 × 820 | [Quest](screens/campaign-editor.jpg), [reply trace](screens/branch-preview.jpg) and [RPG defaults](screens/defaults.jpg). The maker saved the project, reopened it, exported it, and imported the code into a fresh browser profile. |
| Preview, 960 × 680 | [Temporary level-6 question](screens/question.jpg). The preview left the player files untouched. |
| File 1, 960 × 680 | Reload the unanswered question. Press Escape to defer. [Open Quests in the Journal](screens/deferred.jpg), check keyboard focus, then [ring the bell](screens/selection.jpg). |
| File 1, continued | [Read the ferry scene](screens/story-reader.jpg), finish [A light across the water](screens/ending.jpg), then [review File 2](screens/confirmation.jpg). Cancel once and create the new file. |
| File 2, 840 × 650 | Reopen the saved journey. Choose the beacon with a mouse. Navigate with a simulated controller to [A familiar crossing](screens/second-journey.jpg) and reach the same ending by this new route. |
| File 3, 840 × 650 | Let Bram sail and wait for calmer water. [A quiet shore](screens/quiet-shore.jpg) records the other ending. No free slot remains and the previous files are intact. |

An [earlier preview](screens/before-reply-pop.jpg) exposed a clipped shortcut number and overlapping reply buttons as each grew to 125% of its normal size. The panel now animates as one piece. The test samples both reply bounds during display. In Story a light blue hover and a dark blue focus ring also distinguish the pointer from keyboard selection when they land on different file buttons.

## Reproduce the focused checks

Use the project root. The recorded environment uses Node 24.22.3 and npm 11.19.1 with the project dependencies installed. Browser QA also needs Puppeteer and its Chromium shell, or a compatible executable selected by `PUPPETEER_EXECUTABLE_PATH`. The two focused harnesses use the project's shared heavy-test slots. Run builds serially in their own output folder.

```sh
node dev/qa/story43.mjs
npm run build -- --outDir dist43 --logLevel error
node dev/build/offline.mjs dist43 ../Toybox-Builder.html
node dev/qa/w3_chunks.mjs --dist dist43
node dev/qa/story43_browser.mjs
```

The offline build command writes the named HTML file. Use a checkout with a separate output parent. The browser harness puts its screenshots and exported test project in `../story43-shots/` or the folder named by `STORY_SHOTS`. Its optional `--replay` reads an existing test export and skips authoring. That mode is for investigation and cannot establish an editor round trip.

The [Node checks](../../../../../dev/qa/story43.mjs) construct levels, drive actual World updates with a stub input source, use a small GameRunner app adapter and mirror browser storage in a private Map. The 24-level scenario uses role-specific travelling companions and direct destination travel with authored objective flags. The harness enters the levels rather than walking a human route through 24 courses. The balance matrix measures effective settings in three worlds, a real carbine shot and spell casts. Its HP probes use constructed foe records, so this gives no evidence about individual boss movement or fight quality.

The [browser harness](../../../../../dev/qa/story43_browser.mjs) opens the built HTML as a local file with networking disabled. Each run creates disposable browser contexts. It controls the maker panels with real clicks and keystrokes, drives project setup, import and play transitions with app methods, and steps World and HUD updates manually. The gamepad is a simulated standard layout provided through Chromium's Gamepad API. Screenshots are single frames. They cannot establish frame pacing, animation quality over time, screen-reader behavior or physical controller compatibility.

### Original-format evidence

The [completed ferry file and Mystery template](../../../../../dev/qa/fixtures/story43/completed39.json) came from the original Build 39 `GameSave`, `Threads` and RPG template code. The [optional generator](../../../../../dev/qa/fixtures/story43/from39.mjs) chooses the first reply in three scenes, records a level clear and serializes the result through the older save writer with a fixed metadata clock. It uses no player account or existing user files. To recreate it, pass the original Build 39 source directory to `node dev/qa/fixtures/story43/from39.mjs /path/to/build39/toybox/src`. Running this command replaces the checked-in fixture. The main tests consume the JSON directly.

Constructed records additionally exercise older numeric quest indexes, display-name progress, malformed storage, unavailable storage, a denied write and all 128 combinations of the seven carry choices. Those are controlled fixtures. Copies of long-lived player files are still needed before release.

## Regression checks on this branch

All 15 existing suites in the 19 December follow-up run exited successfully. This set overlaps the earlier checks below. Only 12 of those suites ran again. List of [follow-up logs](logs/regression/).

| Area | Suites |
| --- | --- |
| World and RPG | [w3_rpg](logs/regression/w3_rpg.log), [w4_quest](logs/regression/w4_quest.log), [quest34](logs/regression/quest34.log), [areas](logs/regression/areas.log) |
| Campaign | [story31](logs/regression/story31.log), [threads29](logs/regression/threads29.log), [campaign29](logs/regression/campaign29.log) |
| Rules and menus | [v2_rules.test](logs/regression/v2_rules.test.log), [v2_story.test](logs/regression/v2_story.test.log), [menu.nav](logs/regression/menu.nav.log) with `--no-browser` |
| Install and travel | [kit_dependencies](logs/regression/kit_dependencies.log), [w3_w3_battle_world](logs/regression/w3_w3_battle_world.log), [kart.events](logs/regression/kart.events.log), [kart.paddock](logs/regression/kart.paddock.log) |
| Weapons and spells | [gear_motion](logs/regression/gear_motion.log) |

The new downloadable-project case in the [first follow-up run](logs/regression/sample-before-select.log) correctly imported the file and then failed its assumption that a level opened immediately. The Game Board conversion creates a world with a level list. The test now selects Lantern Pier from that world, checks the normal unlock and runs the same project on two files.

## Earlier regression sample

On 19 December 2026, before the final refinements in this worktree, 14 of 15 existing suites exited successfully. These results are provisional and separate from the assembled game. Run each from the project root as `node dev/qa/<suite>.mjs`. [menu.nav](logs/legacy/menu.nav.log) used `--no-browser`, so its 15 panel and frame-rate checks are simulated.

| Area | Earlier evidence |
| --- | --- |
| Progress and travel | [areas](logs/legacy/areas.log), [campaign29](logs/legacy/campaign29.log), [threads29](logs/legacy/threads29.log), [story31](logs/legacy/story31.log), [quest34](logs/legacy/quest34.log) |
| Kits | [w3_rpg](logs/legacy/w3_rpg.log), [w4_quest](logs/legacy/w4_quest.log), [kit_dependencies](logs/legacy/kit_dependencies.log) |
| Story and rules | [v2_story.test](logs/legacy/v2_story.test.log), [v2_rules.test](logs/legacy/v2_rules.test.log) |
| Collections | [w3_cards.test](logs/legacy/w3_cards.test.log), [w3_battle_engine.test](logs/legacy/w3_battle_engine.test.log), [w3_w3_battle_world](logs/legacy/w3_w3_battle_world.log) |
| Home | [w3_home.test](logs/legacy/w3_home.test.log) failed 121 property description checks. Seven other sections passed, including the save and day tests. |

The Home failure on this branch concerns eight wrap property descriptions across 15 building parts, plus `home_build_steps.reverseSteps`. The integration owner has the list for the shared property fix. The branch leaves this failure visible for the integrated rerun.
