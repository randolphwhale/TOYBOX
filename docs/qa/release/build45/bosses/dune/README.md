# Sun, shadow and sand

All ten profiles and eight main fights run at 60 inputs per second on a radius 16 sphere or cylinder. Each starts from a new World and uses movement, aim, jump and attacks. All 18 collected the reward. Attempts end on death. These are controller runs in test courses with supplies and standard gear. They do not measure human difficulty.

| Run from project root with Node | Result |
| --- | --- |
| `dev/qa/boss45/run.mjs dune_` | 8/8 full victories in encounters.jsonl |
| `dev/qa/boss45/run.mjs --case=timeout,sundown,mirror,noon,drain` | 10/10 alternative victories in variations.jsonl |
| `dev/qa/boss45/sunControls.mjs` | 58/58 deliberate boundary and interruption tests in controls.jsonl |
| `dev/qa/boss45/owned.mjs` | 8/8 interrupted private effects including the Frost wave, crown, gust, trail and shaft |
| `dev/qa/boss45/controls.mjs bounce-released bounce-held` | 6/6 prior giant pillar rebounds with the shared calculation |
| `dev/qa/arena33.mjs dune_` | 6/6 prior routes and reward pickups |
| `dev/qa/w4_dune.mjs` | Passed parity, three showcase loads, determinism, sun and kart checks |

The deliberate files change starting positions and issue direct commands to isolate mechanics. They contribute no wins. The early traces in before.jsonl preserve displaced beams, stale attacks during openings and a misplaced serpent. Their pilots and assertions evolved while testing, so missing stage coverage or a lost run on those traces is not by itself evidence of a defect.

## What changed

* The Sphinx shows twelve ticks as the player stands on the chosen glyph. The first attempt deliberately chose a wrong plate, then matched three glyphs. A separate five-second timeout generated six sand bombs. A grounded roar knocked the hero outward at 11.893 m/s with 8.198 m/s lift. Jumping or standing on the far side of the planet avoided it. Surface distance uses the spherical or cylindrical arc on these fixtures. Changing curvature remains approximate.
* Solstice beams could be rendered 34.883 m away from the traced sweep. The pooled beam now uses the caster's frame, target centres use their own upright axes, and a nearer active enemy intercepts a ray before the player. The primary runs used the Carbine against a shield, waited for rest, and saw both sweep heights, seven sparks, seven eclipse orbs and three dancers. Recorded beam error rounded to zero. A Prism broke the shield early. The Mirror Shield returned two beams on the sphere and one on the cylinder before victory with shield bashes.
* The Sundial's moving shadow points to the next opening. Crossing arms and glare follow the surface. Successive late stomps leave 1.08 seconds to land. Opening the eye cancels lingering damage and attack poses. The longer clock setting starts at 2 and advances at speed 8 to see all three attacks at each stage. The original clock still wins quickly and skips much of this cycle.
* A Pump shot above the 6 m head could throw the hero out of the trial. Only the two built-in Sundial layouts gain 12 m reach. No authored field or global default changes. A released head stomp at 6.12 m produced 13.374 m/s and kept the player inside. Holding Jump kept the 16.1 m/s boost and the choice to leave the field.
* The Leviathan keeps its route, linked body and spout marks on the moving support. Previous cylinder depth error reached 2.694 m. The old attack continued for 198 sampled frames while stranded. Both full fights saw a bite, waves and two, three and four spouts before the three drains. The first missed opening returned 600 frames later. Three distinct relay hits led to three wounds. A rotating support moved a mark 2.789 m with drift rounding to zero. Duplicate channels could not skip drains. The rapid route still works and skips the attacks.

The records cover these fixtures and the named deliberate controls. They leave arbitrary compound supports, conflicting clocks and full human playtests open.
