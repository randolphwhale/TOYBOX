# Boss Builder attack controls

## Before the shared attack changes

[46 initial runs](core-baseline.jsonl) exercised each of the 23 authored variants on both an orbit and a wrapped cylinder. These runs included the earlier wall fix. They reached 45 pickups. The cylinder Dreadnought attempt ended in player defeat. Only 27 rows satisfied that pilot's attack and timing checks.

All twelve conductor runs committed attacks between 0.183 and 0.208 seconds off the nearest half-second beat at worst. The windup began on a beat, so the strike time drifted by the length of that particular warning. Combat pace was also applied twice. Nine fights skipped at least one attack under observation. Several misses came from stray shots while dispatching adds. Those mean incomplete test coverage, not missing attacks in the game. Later scripts make space and wait for a clear angle.

## Shared mechanics

- The Conductor now plans for the strike to land on the beat. The strike cannot shorten the selected warning. Each warning supplies a module ID to the combat timeline. An interruption does not grant a stale opening. Temporary shields and the Duelist's normal guard recover separately.
- Charge tracks, initial beam directions, ring origins, falling objects, burrows and arcing shots have visible warning geometry. A charge faces down its marked track. Each beam uses the same continuous surface path for its mesh and collision checks. Rings spread from their actual impact point. Hidden burrowers lose contact until they resurface.
- Delayed attacks retain their sites in the support frame. The throw, tilt, wind and suction separate push and lift along the receiver's plane and normal. Projectile speeds use the firing API's multiplier. The lob aims the trajectory of the projectile feet so its center reaches the marked point even as the local normal turns.
- Summoning counts available slots once, spreads arrivals around the owner and caps live adds. Committed actions and detached effects are cleared on a phase change or defeat. Disabling a boss cancels uncommitted attacks and hides its effects. Destroying the last generator during the two-second phase entrance preserves the opening until damage can land.

## Isolated interventions

Run `node dev/qa/boss45/controls.mjs` from the source folder. [78 cases](core-controls.jsonl) passed on the working tree. These deliberately issue attacks, jump, disable and reactivate entities, take out generators and advance phases. They provide no victory credit.

| Cases | Evidence |
|---:|---|
| 21 | Arcs aimed 7.2 m across a flat block, spheres and wrapped cylinders of radius 8, 16 and 24 at update rates 30, 60 and 120 Hz. The worst recorded landing error was 0.221 m with a 1.8 m blast radius. These fixed targets had no intervening obstacle. |
| 27 | The first fan committed on the half-second beat at all three update rates, on each surface, at Gentle, Normal and Sharp pace. These use the combat timeline. The multi-phase pilot separately observes later attacks. |
| 9 | A short beam through the player hit once on each surface. Turning away or jumping missed. |
| 6 | An expanding pulse hit once on the ground and missed during a jump. The visible pulse cleared in either case. |
| 3 | Disabling the boss during windup prevented a charge. Three active visual effects hid and resumed across a separate disable. A phase transition removed their remnants and a delayed opening. |
| 3 | Summons produced three, four and five actual minions. Repeating a split six times capped the live copies at six. |
| 3 | The first three support devices were destroyed before entering phase two. Destroying all four replacements during the entrance granted the next opening only after invulnerability ended. |
| 6 | Temporary shields restored an unguarded state and Duelists restored their front guard after a missed attack. |

The controls report simulation measurements. They do not establish moving-target accuracy, visual readability, cross-device input timing or every custom module order. The fight campaign records natural outcomes separately.
