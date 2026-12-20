# Spell cancellation and delayed strikes

Run `node dev/qa/spell46/lifetimes.mjs`. The [control](before/lifetimes.log) on `655e5a4` passed 6/21. The [same source-world probes](after/lifetimes.log) passed 21/21 after the fixes.

* In ordinary and rightward gravity, clear all effects, restart the same world or dispose it. The test stacks Shade Door, Rewind Mark, duplicate Gloomcloaks, Shield Bubble, Levitate, Slow Time and three delayed riders. The mark material must dispose once. The shield has to release its damage hook, the cloak has to stop masking the target provider and time must return to normal. A new run gets a fresh team resolver. Clearing previously fired six explosions and spawned one rock immediately. Restarting left a rock in the rebuilt level.
* A decoy can outlast a cloak or expire first. All four stacking and removal orders must restore the original target resolver, including for friendly observers.
* In three rooms the signal changes gravity after casting. The four walking meteors, two cookie bounces and standable boulder now arrive at the same scene points as before the turn. The worst observed miss was 24.255 m before the fix. The post-fix threshold is 0.001 m. Each unchanged room is also a control. Three further cases check the near and far targets of Slow Bubble after turning gravity.
* Wick still goes off at the end of a normal fuse. It no longer explodes when cancelled.

These checks call the spell or rider functions directly and step real worlds. They isolate lifetime, cleanup and coordinate handling. They do not exercise deck permissions, mouse input, audio playback or rendering.
