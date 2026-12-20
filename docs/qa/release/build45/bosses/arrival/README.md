# Placed actors and summons

World.spawn reserves the public `spawned` flag to identify runtime
actors. Seven behaviours were also using it to record setup or to count
summons. The flag was overwritten after construction, skipping the
initialisation of runtime instances and marking placed actors as spawned
once their setup finished. The latter can change placement and respawn
logic. No level properties or save keys changed.

`node dev/qa/boss45/arrival.mjs` runs 14 controlled probes. The before
file was taken on 95bef83 and retains the failures, including independent
ownership and timing checks. All 14 pass after separating local state.
Each probe builds a fresh world and counts actual children, their origin
flags and removal events.

- An Origami Crane with a flock of three starts the other birds with
  their authored 0.9 and 1.8 second offsets. A Storm Petrel calling for
  two flockmates waits 0.15 seconds, then gets exactly two. A Mirage
  Twin waits 0.2 seconds before creating its linked copy. These delays
  now use elapsed time instead of a random idle animation offset.
- The Summoning Circle waits for proximity and its ritual, respects the
  one-live-foe cap and sends the completion signal only after both waves.
- The Mainframe waits outside its activation range. After entry, it
  installs eight catwalks and three powered sockets once. Removing a live
  tower retires all 11 parts. The separate defeat path still leaves
  the steps available to reach the prize.
- The Championship rack supplies ten pins. The Bowling Lane supplies
  ten pins and its ball. Removing their owners releases those props.
  Direct removal also clears a dependent mirage. In each case an
  unrelated actor of the same type survives.

Proximity setup uses an explicit respawn and removal tests issue
despawns. These controls do not count as natural encounter wins.
The campaign checks the impact of restored reinforcements separately.
