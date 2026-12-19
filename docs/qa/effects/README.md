# Conditional effect checks

Run `node dev/qa/p1_function.mjs --list-conditional` to regenerate inventory.txt. The original walk-over test still checks unconditional interactions. Its pattern matching also finds 55 conditional clauses and the two ordered kart boosts. Run `node dev/qa/p5_effects.mjs` for the focused scenarios. An optional string argument limits the run to matching part IDs.

The 57 clauses cover 56 parts. The picnic catapult's slam and launch are two matches in a single sentence. The test checks that a ground pound launches the player and that a normal jump does not. The fire escape's descending ladder should open safely. The outlaw steam turret shoots the player with a bolt. These are not literal promises to crush or launch Pip.

## Results

All 81 focused checks passed. Every part ID in inventory.txt appears in conditional.log. The 109 movement checks and 17 movement polish checks also passed.

- All 16 quarter pipes had the same launch bug. The fixed distance the controller looked ahead did not reach their vertical rims. Quarter pipes now identify their curved surfaces so an uphill run can launch Pip. This preserves the normal slope rules for other shapes. The plain pipe gets extra checks at 30, 60 and 144 Hz, with slow and fast approaches at three sizes.
- Dropping a heavy crushing prop straight onto a walker now registers an impact even at zero horizontal speed. The porter, roller and descending hazards use crushing hits. The barbell previously hit Pip even with the bar far overhead. The chandelier now has a safe resting phase.
- A wall pin is tested with and without the opposing wall for the dozer and side crusher. The spring comparison checks that holding jump gives more lift. Fire, shock, gusts, overwinding, switching, selected liquid recipes and other triggers have dedicated setups.

## Limits

These are headless World tests. Some place the hero directly under a hazard or on an incoming ball. Element hits, wind-up, pressure signals and ladder activation can be supplied directly. The air gate check reads the gate's decision after changing air reserves. The two kart chains and dune crest use a kart test double and actual piece logic. The tests cover the advertised effect in the selected situation. They do not exhaustively test animation, all settings or every combination of actors and mechanisms.
