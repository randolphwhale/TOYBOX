# Hang Time and Long Walk

The integrated 4eea8ca Chromium swim through Corkscrew Reef stayed in water for every measured frame, yet awarded Hang Time on the way to the second arch. The tracker read player flags that didn't exist. Its travel calculation also discarded movement along scene Y, including horizontal travel on the front face of a gravity chamber.

Run `node dev/qa/spell46/stickers.mjs`. On c05b7db six of nine cases failed. The matching post-change run passed nine, recorded in `before/stickers.log` and `after/stickers.log`. Both logs include an unmodified high fall earning the sticker once. The post-change run also passed the separate focused `node dev/qa/host42_mechanics.mjs 'Hang Time'` case.

Three held forward swims across a gravity seam stayed wet for all 75, 150 and 300 samples at 30, 60 and 120 Hz. Each incorrectly credited at least 2.4 seconds of airtime before the change. They now credit zero. Three straight walks of 4.8875 m on different faces earn that distance, including motion parallel to scene Y. A stationary room reversal no longer adds 0.8043 m from changing the foot pivot. The distance counter ignores a substep with an abrupt change of up, and unconditionally ignores displacement of three metres or more to exclude warps.

The restraint check directly sets controller states and invokes the real tracker. This covers its classification of water, ledges, walls, handholds, tethers, vehicle and held states. It does not play each move. The tracker uses the ordinary air class for free jumps, falls and flight. The checks run against an isolated in-memory sticker store and preserve existing saved achievements. These are source-world checks. Browser confirmation of the change is pending an integrated build.
