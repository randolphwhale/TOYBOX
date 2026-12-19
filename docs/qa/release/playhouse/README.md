# Playhouse verification notes

These logs span development of build 13. The offline checksum one folder up identifies the delivered build. Some runs used earlier snapshots within this pass. The last runtime changes addressed a lost Interact tap and an offscreen sticker during slow rendering. Run the checks again after content changes.

- Read runtime/README.md for CPU measurements and limitations.
- The two full collection route logs (unboxing.last and gauntlet) report failures. The bots reach credits but miss optional objectives. pickup2 checks pickup, persistence and re-entry using direct positioning and some direct channel activation.
- solo checks initialization on a minimal level. Interactive IDs in its output are registered interactions. It does not measure what each item does in combination.
- The hazard tests cover pattern equivalence, kinetic structures and reactive traversal. They do not certify every possible scale, level composition or vehicle.
- Front-end, HUD and panel checks cover selected states. Follow the checklist in docs/PROGRESS.md before release. The optional --software-layout flag in s4_menus changes only WebGL backing resolution for a DOM test. Keep full-resolution rendering for photo quality and frame timing.

## Menu checks

- menus13 was a full-size software WebGL run before the changes to the sticker animation and restart. It reported 39/50. The sticker started outside the screen and restart could request pointer capture twice. Fixed both. Input and resize checks were also sensitive to extremely slow frames.
- software13 lowered the WebGL resolution while retaining CSS dimensions. It ran after the sticker fix and before the restart fix. Its size assertion was still dividing by the display ratio instead of the custom renderer ratio.
- dom13 runs the current s4_menus.mjs --dom-only on the final build. It keeps game updates, input and actual menus, but skips WebGL scene drawing. This checks the layout and actions, including photo preview controls, without checking image quality. restart.last is a separate offline test with full rendering. Recheck the entire sequence on real hardware.
- starter.last exercised a walk up to the pedestal, E, cancel, reopen, selection, follower movement, combat layout and the cold vendor case. The two subsequent changes were limited to the sticker notification and pause restart.
