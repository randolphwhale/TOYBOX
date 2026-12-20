# Toybox Builder · Wednesday handoff to Claude

**Prepared 20 December 2026 for Wednesday 23 December.** The maker stopped here to conserve usage. Continue from the released **Build 42** with the preserved in-progress branches. Avoid reimplementing work that is already on one of those branches. The last code change in the playable build is `ead0072`. Its [test record](qa/release/build42/README.md) gives the exact offline hash and limitations.

## Start here

1. Read `AGENTS.md`, [CODEX-HANDOFF](CODEX-HANDOFF.md), [status](ROADMAP-STATUS.md), [roadmap](Toybox-Roadmap.md), especially **System completion contract • agreed after Build 30**, and the [latest changes](Toybox-Update.md). The roadmap preserves older plans. The newest evidence takes precedence over historical totals.
2. Follow the transfer archive’s START-HERE instructions. The numbered work after 42 is **unreleased**. Keep a clean 42 checkout and one working copy. A clean build is useful before touching engine code.
3. The maker wants an original offline 3D browser game builder. Preserve authored projects, saves, event hooks, independent overrides, lazy loading and the visual style. Keep keyboard-only and keyboard/mouse play. Exercise the actual game. Evaluate mechanics, animation, art, options and feel. Prefer a shared cause and a targeted regression. Use separate reviewers when helpful. Ship playable checkpoints with evidence, unresolved issues and new samples.
4. **Do not merge Level Goals, Exploration and RPG Quests without the maker’s decision.** They are still considering it and may tell you on Wednesday. [The explanation they received](Mission-Tools.md) separates what makers can express, the editor layout, and how progress is stored. A fourth option with both changes was discussed. None was approved. Internal architecture alone is an engineering choice when features and behaviour are identical.
5. Resume story integration first. Build the story candidate on 42, check saved games and exported Lantern Pier in an actual browser, and decide whether it merits the next release. Continue pipes and gravity work in parallel where practical. Keep scope and evidence per candidate.

## Rebuild and verify

Use Node 24, npm and Python 3. Work from the folder containing package.json. Use an empty profile for tests. Restore developer dependencies with `npm ci`. Browser QA scripts use Puppeteer and an installed Chromium. Help on a particular test lives in its source and `dev/qa/lib.mjs`. Do not add test browsers to the runtime. No accounts, cookies, cache or node_modules are in this transfer.

```sh
npm run build -- --outDir dist42
node dev/build/offline.mjs dist42 ../Toybox-Builder.html
node dev/qa/w3_chunks.mjs --dist dist42
node dev/qa/ice42.mjs
node dev/qa/capture42.mjs
node dev/qa/replay40.mjs
node dev/qa/wings42.mjs
node dev/qa/signFrames40.mjs
```

Use a new output directory per candidate. Some browser scripts default to the HTML one directory above the source. Check their command-line options and log the **file hash**. Use `python dev/qa/record.py --help` to preserve commands, inputs and exit status. The release packer is `dev/build/checkpoint.py`. Keep generated folders and developer dependencies out of source archives. The old absolute paths printed in logs describe the previous Linux machine. No process or queue lock needs transferring. Browser jobs are expensive in software rendering. Run one at a time on a small machine.

## Issues the maker personally reported

| Player experience | What changed and where to look | Keep checking |
| --- | --- | --- |
| Ladder and net controls, ladder, pole and net tops, getting up from a ledge, a jump streak detached from Pip | [Climbing record](qa/release/build40/climbing/README.md). Actions, grips, transitions and trail transforms changed. The 39 and 40 speed replay still measured 8.5 m/s and a 2.66688 m apex at 60 Hz. | Avoid a broad speed reversal. Compare animation and position, rotated and moving approaches, very low frame rates, blocked exits and reversed gravity. |
| NPCs intermittently walking jerkily, a brown terrain seam, walking after leaving the water without input | [World 1](qa/release/build40/world1/README.md) contains browser observations and the shared rim and input changes. The maker used a keyboard and mouse, **no gamepad**, and pause or switching windows stopped the walk. | The exact intermittent walk was not captured. A release event lost entirely can be indistinguishable from a held key. Trace physical code, key, focus, input owner, buffered axes, external velocity and support on water exit. Avoid timeouts that break legitimate holds. |
| Stuck near the Sunny Side Sprint topiary unless pressing E | [Grip work](qa/release/build40/topiary/README.md), [offline run](qa/release/build42/portal/run.log). Check the portal lip and grip release as well as the plant. | Walk in normally, jump at the rim from either side, pull up, drop, use no interaction and test moving clearance. |
| Signs picked odd angles and the camera shook in the Unbeaten Mascot encounter | [Sign report](qa/release/build40/signs/README.md). Reading now owns the camera and respects text orientation. The last adjustment samples the writing and projected hat clearance. | Rerun `signBrowser40.mjs` on the release, including close first-person and reverse approaches. The last visual change has Node coverage only. |
| A win followed by Play Again disabled walking even though Pause worked | [Replay check](qa/release/build42/replay/recapture/run.log). Cleared stale locks and late callbacks, restored input and filtered recapture spikes. | Repeat with a physical mouse, alternate keyboard layouts, Esc, lost focus and no pointer lock. The offline pass used the candidate just before the last sign change. |
| Ice vanished against water | [Proof and controls](qa/release/build42/ice/README.md). Check Unboxing, W3, Melt and Set. Front-facing solid ice writes depth. The water can still cover submerged objects. | Check wave intersections with the Rime disc, steep light and stacked ice. Keep bubbles and glints separate. |

## Candidate map

These are **source snapshots**, not independent patches that can safely be applied in any order. Some features landed on their authors’ branches and were cherry-picked under different hashes. Do not blindly merge every branch. The delivery index records how each candidate was derived. The historical working tips below remain available in the full history.

| Working number | Tip | What is present | Next acceptance work |
| --- | --- | --- | --- |
| 43 | `601f204` | Story, companion pair relationships, choices, conditions, journal, saved files, New Game Plus and tuning. See `docs/qa/release/build43/story/`, maker guide and Lantern Pier. | The isolated branch passed 25 groups and an offline three-file exercise. A later combined story43 run was cancelled in the browser queue. Rerun it, open the exported game through the picker and test an old save, independent files, alternate outcomes, editor copy and reset. Inspect the pet inheritance defect below. |
| 44 | `f71f820` | Bell Harbour and transparent moving pipe networks. See `docs/qa/release/build44/pipes/`. | An earlier 12-script integration round exited cleanly. Recheck the combined build with cargo, wrong turns, moving forks, hazards, enemies, layer changes, gravity, reduced motion, disable and checkpoint return. |
| 45 | `117f3bc` | Boss phases, attack geometry, projectile frames, moving worlds, Corkscrew Reef and The Echo Lock. See `dev/qa/boss45`, `dev/qa/flight45` and the matching reports. | The isolated boss review reached 44 of 67 campaigns. Inspect the per-boss record before claiming victories. Four Cloud cases are in progress and 19 others remain. Retest Champ HP inspector timeout, native file chooser and sustained click. Drag and drop completed two routes. Check the 21-script third round against the earlier failures. |
| 46 | `cb24df6` | First-person workshop, weapon grips, gear loans and grants, spell travel, draw and return, tuning, afterimages, effect cleanup. Three Bell Run and `dev/qa/spell46`. | The FPS branch ran Chromium 8/8 and Firefox 9/9 on software graphics. Rank regression fixed in `3e7b214`, 11 targeted checks passed. The final spell timing work passed 23 focused cases only. Retest the combined candidate. Finish the maker UI, HUD, book paging, timing precedence and spatial effects. |
| 47 | `7d9fa2e` | Pet movement, equipment, AI, move restrictions, battle focus and Windward Club. | Five isolated browser cases passed before the later weather and revival changes. Replay capture, storage, trade, battle loss, old-save names, remaps and small viewports. Review the separate pet branch. |
| 48 | `031e288` | Music Room timing, cue editing, partial measures, playback and Clockwork Garden. | Resolve earlier integrated failures from their logs. Earlier route won, a repeat missed the first gate. Retest an edited and exported track, legacy collision with built-in IDs, sound files and offline play in both browsers. |
| 49 | `2734f28` | Homes, furnishings, surfaces, dynamic seats, doors, bakery, museum and trophies. | Earlier 32-script round and an earlier bakery route are useful evidence. Repeat after the late work. Validate a small viewport, doors, artwork, costumes and the street performance test. |
| Later | separate branches | Commerce baseline, village and calendar work, sports prototypes. | No packaged Builds 50–52. Follow the roadmap for remaining design, broad editing audit, balance, profiling and fresh release pass. |

## Work outside the numbered tips

- **Important save issue**. New Game Plus with Keep pets can copy defeated trainers, one-off Legends, badges and last Rest Spring along with the pets. Inspect `Threads.js` and related save code. Keep chosen pets, storage, names, gear and collection while resetting run-specific progress on the destination. Verify inventory and starter semantics and that the original file stays unchanged. This fix has not been implemented.
- **Pets and village**. `development/pets` after `fcb83ff` includes weather ownership `391ec9f`, encounters and Signal Orchard `fccfcaa`, scoped revival `7f67007` and test notes `58716a2`. Read the latter. Full World, integration and browser validation are pending.
- **Bosses and flight**. `development/bosses` ends at experimental `115aa94` after `777922b`. Read its WIP.md. `development/shots` ends at `7c55d6c` with file-input findings. Do not ship these unreviewed.
- **Spells**. `development/spell-frame` contains `3fce129` after the integrated decoy fix. Pause Frame is unfinished, one of 21 checks missed by 5 cm. Inspect overlapping freezes, cancellation and variable steps. Review Brine Mirror, Star Mirror, Gust and fusion effect positions in moving gravity. `fusion0.log` and `fusion1.log` are exploratory failures. In the last run the test isolated the pre-existing mudslide discovery and all 23 cases passed. Verify that the Tome shows every recipe, including grand fusions, and remapped keys and real costs.
- **Gear**. `development/gear-boxes` after `96d47eb` has experimental dialogue pause `f9a2534` and failing Circuit boost probes `434139f`. No definitive boost fix. Investigate stale boost effects, braking, support motion, rider exit, preserving genuine pickups, explicit pause exemptions and null versus 1 in the kart fixture. Pause Frame also touches World.
- **Music**. `development/music` after `3af640a` includes `19e7116` and `92ceb91`. See verification.md. Rerun musicAudio48, musicBrowser48, musicWorld48, musicArcade48 with the documented options, and musicFirefox48. Isolated Unicode downloads passed.
- **Home**. `development/home` after `0dd3160` has `848d050`, `ba38b04`, `0c137fb`. Check the wardrobe workshop persists the appearance and releases the modal, HUD stacking, furniture surface heights and walkability. Two sample levels and the earlier logs are preserved separately.
- **Sports**. `development/handhelds` after `6948e2a` has `19f679f`, `77517a9`, `4317d1d`, `c3c31c3`, `fe8802e` and unfinished keyboard legends `4b91704`. Verify parries, bunts and ownership. Browser legend check, perks, modelling and a practical batting course remain.
- **Polygon**. Studio 31 checks are included. `development/polygon` ends in `576b9e5`, an unrun comparison for shader and backdrop drain. Measure stalls before changing quality.

## Acceptance and release discipline

Maintain per-game, level, area and part overrides. Preserve hidden versus invisible versus false terrain, optional maker notes and control remapping. Rebuild and test each candidate against the previous playable build. Use normal controls as well as forced setups. Do not count forced health changes as boss wins. Distinguish desktop simulation, automated browser input, actual hands-on play, visual judgement and a full playthrough. Publish the HTML, source, sample files, exact evidence and outstanding work together. The later catalogue, freeze and final validation stages still lie ahead.
