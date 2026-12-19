# Detached wave ownership

Both the contact test and the mesh use samples from the same advancing front. Replacing the placeholder geometry on first use used to discard the original without disposing it. The same code also cloned materials that the actor already owned and left some clones unowned. A pooled wave could change a cached material during its fade.

A new wave now starts with a private empty buffer. The scene owner either takes a private material or clones a cached one once. Existing placeholders transfer their owned materials. Existing shared geometry is left alone. Rendering code updates the same attributes per frame, including normals for lit surfaces. Frost and Crumb pools hide their detached waves during deactivation and on death. Star's pool is covered by the Vanguard fight.

- Run `node dev/qa/boss45/pulses.mjs` to reproduce [the four ownership checks](pulses.jsonl). Each case jumps over the wave, hits once, reuses the buffers across 59 further renders and hits once more on a new pulse. Each private buffer and material receives one disposal notification. Shared inputs receive none. These are direct resource and collision tests.
- `node dev/qa/special40-heat.mjs` passed all 118 field controls on the working tree after this change, including the Steam Kettle whose pulse and guide already supply private materials. The suite contains other encounters unrelated to this change.
- These controls do not measure GPU memory or establish any boss victory. See the encounter recordings for movement, attack and completion evidence.
