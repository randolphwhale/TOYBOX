# Convoy envelopes

Petrel's three sloops build their solids from the model. Each of the eight
striped panels of the same balloon used to generate its own height field.
The upper surface dipped as much as 18 mm below its intended ellipse at the
sampled points. No sampled ray went all the way through. The change uses
one ellipsoid for the panels and preserves separate solids for the cap, ring,
mast, rails and deck. It applies only to explicitly tagged groups.

## Contact measurements

Run `node dev/qa/boss45/envelope.mjs`. The before file was taken on
300d3e2 with this harness and retains the failed shape and precision checks.
The second run passes all 19 cases. The transforms include a mirrored axis,
unequal scales, a permutation, arbitrary rotation of a sphere, an oblique
ellipsoid that must fall back to the ordinary fit, a malformed tag and
three opt-outs. In 432 vertical rays on normal, stretched and yawed ships
the maximum absolute difference from the analytic surface was below
0.002 m. The three outer rays stayed clear. Four unrelated decorations
kept the same collider counts. An actual falling player and Dodge Baller
both landed at 5.24 m relative to the ship. A falling Spark Bolt struck
the balloon at 5.036 m, previously 5.027 m in the same scene.

## Work per simulation tick

`node dev/qa/boss45/ships.mjs` warms the two convoy scenes for 45 ticks
and measures 160 more. There are 34 solids per sloop, down from 41.
Both runs moved 9.051 m with no measured drift between masts and targets.
In this shared CPU environment the mean process time per frame changed
from 49.607 to 60.607 ms on the planet and 41.227 to 32.285 ms on
the cylinder. These small samples do not establish a speedup. The logs
include wall-clock percentiles for comparison. No rendering is timed.
