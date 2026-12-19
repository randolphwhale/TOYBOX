# Build 37 evidence

Run from the extracted toybox directory with its Node dependencies installed. The offline HTML belongs one directory up. Each Node script below is under dev/qa and uses the .mjs extension. Logs record targeted runs over the course of the build. Routes affected by the final sweep correction were repeated and their rows replaced. The game was rebuilt and the entire duel37 and browser37 suites repeated after the last placement change.

## Ordinary enemies

- foes37 moon and foes37 cylinder produce the two CSV files. The first frame is excluded from step measurements. Up to 120 ticks per placement at 60 Hz. Active ticks stop when the player or target dies or despawns. One entry per public enemy definition outside the initial boss selection. Compare beforeMoon and beforeCylinder with the new results. A displacement threshold is a screening tool. Teleports and invisible resets can legitimately trigger it.
- contact37 records runtime boss candidates and initial contact skips. It tests offsets 0.03 units either side of tangency at nine different relative orientations with two bodies representing Pip on foot and a mounted kart. It replaces the contact callback and isolates each candidate. 436 types including 20 bosses passed 15,696 dispatch checks. 416 ordinary types account for 14,976. Separate cases exercise axial gaps. No steering, contact damage or attack timing is inferred from these checks.
- For longmoon and longcylinder set TICKS=600 and append the skip IDs from contact37.log and enemy_walker, meadow_cw_leafcutters, fern_cw_pterodrift, volt_glitch and frost_geyser_marmot to the corresponding foes37 command. Duplicates collapse. The 120 runs per surface include spawners, which need separate child checks. Compare preRoutelongcylinder to longcylinder for fold_cw_shredder. sweep37 verifies four full cycles and the invisible reset.
- Run python3 dev/qa/report37.py to regenerate ordinary.csv and boss-matrix.md from the included logs. It checks the full original encounter list against Build 36.

## Combat and play

- replay36, arena33, clock35, giants36 and duel37 use simulated controls and knowledge of encounter state. The Petrel rematch shifts the jump by 20 frames. The trial replays include variants on the opposite surface. Rewards are counted once per pair. The younger Boiler Twin and Power Node belong to their parent encounters.
- Run roster37 once with SHAPE=moon and once with SHAPE=column. Save as extramoon.log and extracolumn.log. It reads contact37.log and uses a generic prism arena for up to 2,200 combat ticks. A defeat means the selected target left active combat. This alone cannot prove an entire multi-part encounter or its intended reward. No arbitrary reward was added to these enemies.
- flip37 tests disabled, manual, timed, second-layer, rotated, nearby, origin, dynamically obstructed and zone-driven returns. browser37 checks a Water Blob jump and every opening offline at 1060 × 800 with Chromium software rendering. The minimum measured boss-to-message gap was 31 pixels. See openings.jpg. These are functional checks. They do not establish GPU performance, Firefox compatibility or UI coverage outside these scenes.
