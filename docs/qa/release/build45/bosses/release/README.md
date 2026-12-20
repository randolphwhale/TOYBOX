# Releasing actors and effects

Run `node dev/qa/boss45/release.mjs` in the project. These are deliberate ownership checks. They do not count as encounters or demonstrate GPU frame times.

The stock script against 2546084 stopped at six disposal events for one sphere. To see subsequent failures I printed counts instead of asserting the mismatches for one detached group and the first cached moon restart. The failing counts in `before.jsonl` use `object type:event count` as keys and number of matching objects as values. Both template checks in that capture refer to the same shape. The first ghost was removed separately. Restart removed the second ghost twice through the owner's cleanup and the world's snapshot. The extra sweep material on the caster had no release at all.

Each world removal now has a set of released objects shared by the entity hook and the world's fallback. Teardown of a child already removed by its parent is skipped. Detached FX use the same resource identity checks. Only cloned actor paint and explicit private materials are released by enemy teardown. The scene template cache claims only the shapes it owns. Per-mesh and per-geometry opt-outs remain borrowed.

All 15 rows of `after.jsonl` use the unmodified assertions. Three repeat a detached group with a sixfold shape and material plus a pulse using borrowed kit paint. Twelve exercise actual ghost summoning, isolated despawn, two restarts and a final double dispose per world, on both kinds of orbit with the repeat cache enabled and disabled. A small fixture enters Entity's actual template cache, keeping external geometry alive across all rounds. The retained count tracks the same three external resources throughout. Counts can grow with model changes.

Additional passes include `dev/qa/transient_world.mjs` (160 spawns and removals, terrain invalidation, ordering and restart) and the default `dev/qa/large_world.mjs` (10,001 parts, batched). Neither exercises every bespoke disposal hook or the independent Home construction cache.
