# Gravity projection and collision lifetime

A moving convoy caused each supply crate, sloop and balloon target to
project every nearby solid each simulation step even while its update
only checked distance or animated the model. Each space still has its
own collision world. Objects without a physical step now defer projection
until their first query. Player movement, ordinary movers, attack candidate
passes, projectiles and scripted behaviours keep eager preparation. The
first projection uses the entry pose of any temporarily rotated collider
owner. A remembered support activates the grid before remapping.

## Replays and timing

Run these commands from the project root. For comparison, copy the
same harness onto the earlier source and use a fresh trace directory
per pair. The comparison asserts byte equality of the entire trace.
The small checksums in the JSONL logs identify those local traces.

```sh
node dev/qa/boss45/projections.mjs --out=/tmp/early-projection
node dev/qa/boss45/projections.mjs --before=/tmp/early-projection
node dev/qa/boss45/projectionAccess.mjs
node dev/qa/boss45/projectionLife.mjs
```

Each run sends movement, camera, jump and firing inputs through a real
world. The harness records 45 warmup and 210 timed frames for each of
six scenes at a fixed 1/60 s interval. It records every body move,
contact kind, normal, original collision owner and slot, overlap change,
landing, water and platform velocity, plus player and actor state,
position, velocity, orientation and damage after each frame. No rounding
is applied to the comparisons. These traces end before the fights conclude.

- On 82cd624 the six before/after pairs matched for all 1,530 frames,
  6,021 body moves and 4,350 contacts. Projection calls fell from
  31,074 to 11,304.
- On a separate archive of integrated 3d8e396 with its water callback
  and moving-grip remaps the six pairs matched for all 1,530 frames,
  6,028 moves and 4,291 contacts. Calls fell from 31,090 to 11,360.
  Matches are within each pair. The branches have other gameplay differences.

The following integrated timings are in process CPU milliseconds per
world update, including instrumentation. Each timing file also reports
mean, maximum, wall-clock and tail measurements. All tests ran on a
shared Linux host pinned to one core with other work in progress.
Rendering was excluded. The small scenes show mixed changes and should
not be used to infer a general frame-rate gain.

| Scene | p50 before / after | p95 before / after | p99 before / after |
| --- | ---: | ---: | ---: |
| Dodge Baller moon | 1.99 / 1.62 | 6.85 / 4.94 | 31.74 / 14.03 |
| Dodge Baller column | 1.33 / 1.40 | 3.13 / 3.33 | 13.33 / 6.22 |
| Sloops moon | 25.13 / 8.04 | 72.24 / 17.96 | 116.33 / 23.46 |
| Sloops column | 22.65 / 7.79 | 51.10 / 16.73 | 106.50 / 20.44 |
| Anvilhead moon | 6.80 / 4.25 | 16.71 / 11.28 | 27.29 / 14.68 |
| Anvilhead column | 6.62 / 4.39 | 14.88 / 11.02 | 32.33 / 21.26 |

## Controlled cases

Both source combinations passed the same 14 access checks. They cover
the bound world methods, direct collision access, a real move, a query
after returning to world coordinates, restored ground references,
point displacement on the turning hull and eviction after 120 idle
steps. The first prototype retained 23 old scratch candidates and
could not spawn a projectile from inside a deferred actor. The final
three lifecycle probes preserve the caller's 23 output entries, clear
the internal candidates and create independent Spark Bolt spaces on
both planets and cylinders.

An integrated regression copy also included the later support pin
changes from 212bb5f over its existing mitten poses. The reproduced
suites passed with no console errors. The regression log contains
the suite totals for grips, rim hands and rides, and the individual
results for gravity queries, held objects, carry motion and wall hits.
