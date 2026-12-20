# Mirage Step afterimage

`node dev/qa/spell46/decoy.mjs` starts the spell in a live hand and presses Cast. For each of the six gravity directions, a real Tinker Target Dummy queries its target outside and inside its own update frame. After three direct hits the test checks that each impact and the final puff appeared at the expected scene point. The original target resolver must return after the lure expires. Two more casts cover a translating and a spinning moon, checking the visible up axis, the contact point relative to the material and restart cleanup.

[Before](before/decoy.log) on `637a86e`, only ordinary gravity passed. A wall observer could reject a nearby lure or misjudge its distance by up to 5.717 m. Both moon lures stayed fixed in space. [After](after/decoy.log), all eight cases passed. Both moon lures travelled with the material over 180 frames. The damage probes exercise the hit method directly. They do not test a specific enemy attack or a complete chase.

The [integrated lifetime checks](merged/lifetimes.log) also passed 21/21 on `637a86e`, including the newer casting input and deferred projection code.
