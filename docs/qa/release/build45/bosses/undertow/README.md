# Reading the Kraken’s final volley

The first Kraken pass covered the arm sweep, planted roots and exposed eye across all three rounds. A separate volley check found that the head aimed in one gravity frame for the entire flight. [Seven of 18 stationary launches](before.jsonl) missed. The old final volley added a fixed X offset, which could arrange three shots one behind another.

The shot now uses the caster’s local gravity, changing radial pull and the actual target surface. The centre shot changes from ink to a cannonball in round two. The last round adds two purple ink lanes perpendicular to the line of fire. Red marks show the cannon’s 1.6 m splash. The smaller purple marks indicate direct contact. Both clear on the first actor update after impact, including after a brief pause when a hit lands.

## Playthroughs

[Two early playthroughs](early.jsonl) with the new shots ended in player deaths in the third round. A pilot that moves faster, returns to supplies, and turns back before the cylinder edge [completed both fights](full.jsonl). The arena, weapon, starting health and boss timing were unchanged between those attempts.

| Surface | Arms by round | Strikes on open eye | Last hit | Star collected |
|---|---|---|---:|---:|
| Sphere | 3, 4, 5 | 4, 2, 2 | 2140 | 2180 |
| Cylinder | 3, 4, 5 | 4, 2, 2 | 2141 | 2175 |

Each step uses the normal world update at 60 Hz. The controller waits for a slam and a head volley each round, then shoots the arms and waits to hit the exposed eye. The old [rocket route](roster38.log) still wins twice, bypassing later rounds through the cannon weakness. Those short wins are excluded from the three-round count.

## Controls

[32 direct tests](controls.jsonl) set the round, command an attack or interrupt the actor. The 18 stationary launches all damaged the player. Six runs moving immediately after launch escaped. Two interrupted descents restored their warnings. Six lifecycle checks paused, removed or defeated a Kraken. They distinguish separately disabled limbs and unrelated tentacles from that Kraken’s own active arms. The [shared landing controls](marked.jsonl) measured 16 hits on real terrain with the hero clear and two same-step interruptions across three encounters.

```sh
node dev/qa/boss45/run.mjs kraken
node dev/qa/boss45/undertow.mjs
node dev/qa/boss45/marked.mjs
SHAPE=moon node dev/qa/roster38.mjs tide_maelstrom_kraken
SHAPE=column node dev/qa/roster38.mjs tide_maelstrom_kraken
```

The two full victories replace the earlier Kraken results for current coverage. Neither pair establishes performance on moving decks, player-built water courses or every radius and gravity strength.
