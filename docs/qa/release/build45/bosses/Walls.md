# Charge lanes and ledges

Run `node dev/qa/boss45/walls.mjs` from the project root. The script loads real game worlds, chooses a seeded random sequence and moves the hero sideways after the actor's own charge begins. It records physical wall contacts and wraps the actor's wall query only to observe its return value. These are collision checks, with no boss victories claimed.

The earlier fallback compared a freshly copied position to itself during AI decisions. This made every new order to walk look blocked. The fixed fallback measures displacement against the velocity actually requested during the last completed physics move. Queries in the next decision and the current post-physics callback now inspect the same completed move. A real wall normal still takes precedence.

The cylinder had an additional failure. The short-range sphere used for collision near the actor has a radius of 3.15 m. Grumblejaw looked 3 m ahead and mistook the edge of this approximation for empty space. Failed ledge probes now consult the underlying wrapped ground only when the actor is standing directly on that field. A separate raised bridge keeps its real edge.

| Actor | Pre-fix clear lane | Corrected clear lane | Corrected with wall |
| --- | --- | --- | --- |
| Headless Coachman | Dazed after 3.25 m | Over 12 m | Dazed against the wall |
| Boss Core chase | Charge lost on the first frame | 9.86 m | Reached the wall after 3.02–3.04 m |
| Grumblejaw | Stalled or turned after 0.22–3.77 m | Over 12 m | Hit the wall after 5.84–6.12 m |
| Ser Cinder | False stagger or early recovery | Over 12 m | Staggered against the wall |
| Wobbler | Passed | Over 8 m | Turned at the wall |

`walls-before.jsonl` preserves 30 observations from the previous implementation. The script's wall check now requires the actual wall identity and travel beyond the body's own radius, since Boss Core pursues the player before starting the charge. `walls.jsonl` records all 33 passing checks on flat terrain, a radius-16 sphere and a wrapped cylinder, including the three new bridge checks. The bridge is 10 m long and Wobbler turned 4.20–4.34 m from its centre. Clear lanes stop recording after the charge ends, travel passes 13 m, or 166 frames elapse. This sample covers decisions before physics and patrol reactions after physics. It excludes moving platforms, custom scripts, narrow corridors and unusual shape scales.
