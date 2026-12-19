# Palbound battle tuning

The trainer now evaluates the order of attacks after a switch, including speed reversal, stat changes, priority, charging, delayed damage, field effects and hazards. Champion weighs likely responses and also considers the worst case. It uses a shared random scenario for competing actions. Rookie is a little less likely to select the strongest attack. No policy reads the human player's queued action.

Last Laugh used to remain armed after the pet's next move. It now expires when that move starts. Only lethal direct or delayed attacks receive knockout credit. Earlier incidental hits cannot trigger retaliation on a later poison knockout. Primeval Howl could grant a critical stage without paying its HP cost. The payment check now blocks the whole effect. The AI also skips party heals on a healthy team, baton passes with no reserves and other unavailable support actions when it has an alternative.

## Matched tests

The initial experiment tested 51 rarely chosen moves with 400 paired lineups each. Each pair used a lead who could learn both the candidate and a random legal alternative in the same category (damage or utility). The rest of the pets, the other three moves, items, opponent, side and random seed stayed fixed. Random teams were level 50, 3v3, with Clever AI. A fresh series screened six candidates with 2,500 pairs each after AI and rules fixes. The three low-performing candidates below then received targeted changes. Rerunning those same seeds isolates the difference in relative performance under the new rules. A separate confirmation sample uses 3,000 fresh pairs per move.

The numbers are the change in the team's win rate in percentage points versus the alternate move. A value near zero indicates comparable performance in this test. Small differences and exploratory comparisons across many moves do not establish an advantage.

| Move | Tuning | Screening | Matched rerun | Fresh sample |
| --- | --- | ---: | ---: | ---: |
| Primeval Howl | Cost reduced from 33% to 15% of maximum HP | -2.68 | -0.72 | -0.63 |
| Heat Haze | Grants one Flair stage on successfully setting heat. Cannot stack by recasting in heat. | -1.92 | -1.40 | 0.83 |
| Crease | Lowers Guard two stages. Still adds one Creased tag. | -1.76 | 0.16 | 0.73 |
| Last Laugh | Expiry fixed before the screen. No change between paired runs. | 4.28 | 4.04 | 4.60 |

The paired counts and discordant outcomes are in the CSV files. The two 400-pair files compare the first and final versions. The six-move screen and matched rerun compare the intermediate and final versions. The final seed tests the updated version alone. Even when the candidate is unchanged, the opponent or another teammate can also have a tuned move. The paired z score measures the difference between gained and lost games divided by the square root of the number of changed results. It is descriptive, without adjustment for multiple comparisons.

On the fresh sample, the three adjusted moves all fell within one percentage point of their controls. Last Laugh remains unusually strong on a lead, gaining 4.60 points. Its carriers stayed below the significant dominance threshold in the random-team test. Counterplay is to avoid knocking out the pet until after its next move. The 400-pair screen also flagged Eclipse. Its larger 2,500-pair result was much closer to even at −0.56 points.

A separate 400-pair screen covers the other 27 moves flagged for low win rates in the mixed or level-50 runs. None had an absolute paired z score above 3. Paper Cut and Sand Flick had the largest signals and deserve a larger sample before changing their power. This comparison covers moves only. Mirrormime, Scout and Butterfingers Field still have low win rates in both runs. Their association with particular species and team compositions needs a different comparison.

## AI ladder

The original extended sample gave Rookie 69.5%, Clever 65.5% and Champion 58.2% against the next lower tier. The design target is 60–70% for each pairing. The extended check plays 2,000 mirrored games for each of the first two comparisons and 1,000 for the last. The second run changes both team and battle seeds. Each run also repeats 1,000 seeded battles and compares the winner and complete event sequence.

- Main sample — rookie vs wild 69.5%, clever vs rookie 67.0%, champion vs clever 64.6%.
- Independent sample — rookie vs wild 69.5%, clever vs rookie 69.1%, champion vs clever 64.6%.

## Full simulation

The original balance report counts a move's wins when its owner enters combat. Losing teams usually send out every pet. Winning teams can leave one or two on the bench. That shifts win rates of move carriers down. The simulator keeps those flags and also reports a comparison across all starting rosters using the same thresholds. Neither measure alone tells us how replacing a specific move changes an outcome.

| Seeded series | Prior mixed run | Current mixed run | Level 50 finals |
| --- | ---: | ---: | ---: |
| 3v3 battles | 100,000 | 100,000 | 100,000 |
| Median turns | 9 | 9 | 9 |
| Reached turn 60 | 0.13% | 0.12% | 0.09% |
| Illegal actions | 0 | 0 | 0 |
| Significant high-win flags | 0 | 0 | 0 |
| Original low-win flags | 41 | 38 | 39 |
| Rare move flags | 51 | 48 | 48 |
| Significant low-win move flags counting all pets | 0 | 0 | 0 |

The mixed run includes 50,000 fully evolved matchups, 25,000 starter matchups and 25,000 base matchups. It evaluates moves on the fully evolved subset. Both run types share a default seed, so overlapping level-50 fights do not count as independent samples. Story progression and early-level difficulty need independent playtesting.

The final tests found zero broken moves, loops or errors. Cinder Wall, Crease and Expose are now above the low-use threshold. All 48 remaining rare actions are represented in the original 51-move comparison. The Palbound checks cover all 26 map loads, trainer teams and exit conditions, including badge and save continuity. They do not measure story grinding.

## Review of low-use actions

These categories group the tactics flagged in the initial mixed-pool run. Each entry was used. A low selection share still calls for playtesting. The highest-priority cases are attacks that need long setup and cleanup actions competing with ordinary attacks in short battles.

| Moves | Why usage depends on the encounter | Follow-up |
| --- | --- | --- |
| Wild Growth, Heat Haze, Downpour Call, Lay Live Wire, Snow In, Fog Bank, Zero-G | A teammate or move needs to exploit the resulting field. Reversed speed can hurt the user. | Test paired moves on themed teams. |
| Northern Lights, Cinder Wall, Eye of the Storm, Dig Deep, Ice Sculpt, Unstoppable, Misdirect | Northern Lights requires Whiteout. Other defenses need a specific incoming threat or a safe setup turn. | Check telegraphed attacks against matching guards. |
| Compost, Phoenix Vow, Last Laugh | These trade the user or a turn for a benefit on defeat or on entry. Phoenix Vow requires a fallen ally. | Assess in longer team battles with wounded reserves. |
| Blow Away, Bellow, Tractor Beam, Trapdoor, Tag Out, Pass the Plate | Switching needs a legal reserve. Passing stat changes needs prior setup. | Check hazards and boosts before choosing a switch. |
| Ashfall, Clear Skies, Sands of Time, Eclipse, Gravity Flip, Flip the Page, Blueprint | These clear, copy or reverse a prior condition. | Check fights where several buffs or hazards stack. |
| Overclock, Hotwire, Molt, Primeval Howl, Hat Trick, Expose, Crease | Changes to stats matter when they change turn order or enable an attack. Primeval Howl costs health. | Check speed breakpoints and physical teams. |
| Second Wind, Soothing Song, Spoonful, Thousand Cranes, Second Helping | Healing and item retrieval need missing HP, a status ailment or a used item. | Keep the item-use prerequisite. Test delayed recovery with a switch. |
| Recolour, Origami Shift, Tracing Paper, Rewrite | Value depends on the opposing type, ability or coverage. | Test the follow-up attack under the changed matchup. |
| Magnetise, Grudge Whisper, Fine Print, Talisman Line | Traps, seals and entry hazards need the opponent to switch or reuse a known move. | Test teams relying on just one main attack. |
| Grand Finale | Needs every other move in the set to have been used during the stay. | Check viable short setup sequences on a durable pet. |

Run from the source root with Node.

~~~sh
node dev/qa/g_palbound.mjs
node dev/qa/w3_battle_engine.test.mjs --extended
node dev/qa/w3_battle_engine.test.mjs --extended --ladder-seed independent
node dev/qa/battle_pairs.mjs --n 400
node dev/qa/battle_pairs.mjs --n 400 --moves "Bake Off,Bolt Cutter,Bramble Coat,Burrow,Cake Wall,Coil Up,Conduct,Final Fold,Follow Spot,Glue Trap,Iron Will,Limber Up,Mirage,One More Time!,Paper Cut,Photosynth Beam,Rattle Chains,Safety Valve,Sand Flick,Sirocco,Spanner Throw,Sticky Glaze,Sugar Rush,Sweet Talk,Syrup Trap,Tomb Seal,Trash Talk"
node dev/qa/battle_pairs.mjs --n 2500 --seed holdout --moves "Eclipse,Primeval Howl,Heat Haze,Tag Out,Crease,Last Laugh"
node dev/qa/battle_pairs.mjs --n 3000 --seed confirmation --moves "Primeval Howl,Heat Haze,Crease,Last Laugh"
node dev/qa/w3_battle_engine.sim.mjs --n 100000 --all
node dev/qa/w3_battle_engine.sim.mjs --pool finals --n 100000 --all
~~~
