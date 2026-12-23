# Second round: w's answers to carry into the remakes
- Detail limits: /mnt/project-files/successor/remodel/DETAIL.md overrides the budgets in BRIEF.md. Wait for w's verdict on the samples first.
- Bushes: walk-through (w, 23 Dec 2026).
- Hoops such as basketball hoops: solid rim (w, 23 Dec 2026).
- Race rings: depends on the new design. When showing the ring, say whether it reads as a solid object or an abstract game marker, and make the hitbox match.

# Wiring the second round into the game (from the artists' reports; nothing here is done yet)
General: most old moving node names changed. Read each module's `animate` and exported `pose`/`set…` functions instead of the old refs. Hitboxes changed for nearly every piece.
- checkpoint: swap to `state:'on'`, then drive `opts.rise`; flag y runs 0.72 to 1.8; do not recolour the cloth. start, entry_point: sensor only; entry label at 2.9 m.
- progress_door doors now swing; switch the shut hitbox off. star_gate: `pose(group,k)`. hub_portal: label higher (lid reaches 6.1 m). teleporter: `pose(group,t,k)`.
- thwomper: `setWarning`. spikes: `poseSpikes`. flame_jet: `pose(group,{on,warn,grow,t})`. falling_icicle: `drop` pivots at y 1.55. swing_hammer head is 0.87 m (old hit radius 0.75).
- moving_platform: turn node `heading` to the travel direction. conveyor: call `animate`, rebuild if the speed changes sign. path_track: beads are instanced along `userData.route`.
- md_producer: one crop (`poseCrop`), radish only; other looks (berry, hive, gem, crate) need a decision. md_upgrade_station: rebuild on level change. md_score_zone faces +Z (old faced -Z).
- Water: `tickWater`; liquid types and tints are not wired. whirl needs a hole or see-through pool. waterfall/current clocks in `_p_flow.js`.
- gravity_sling and gravity_battery origins are offset (`CY` 1.2 and 1). gravity_compass: `setLit`. gravity_ribbon paints a texture per path (50 to 200 ms), so rebuild after the slider is released.
- Logic: lamps through `_p_logic.js` `setLit`. logic_tripwire is centred on its origin (old started there). logic_buzzer swings on x. Pass `demo:false` to item plate and spawner. logic_timer `duty` default differs (0.35, old 0.5).
- Zones: emblem floats at half height. cam_curtain needs its own geometry per placed curtain. cam_volume lens only points +Z.
- Race gates: lamps are groups, use `setLamps`. race_ring is sensor only; dogfight_slalom_gate rim is solid and bouncy. ch_split_gate no longer shows the time difference (HUD must).
- sport_hoop and goals: `score(group, seconds)`. fun_arcade_hop_lane: reset panel colour to 0x9a63e0. satchel_bench hammer rests at +0.26. sneak_alarm_bell post is off centre.
- bt_starter pets stand at `seat0..2`, y 0.98. rpg_loot_chest: build `opening` for a chest that will open. rpg_stat_shrine: do not spin `ring`. mv_save_station: middle is solid, do not move `lamp`.
- sticker_wall shows 6 places for 18 stickers. home_room finishes come from `_p_home.js`. home_bug_spot and home_fishing_spot lack the other kinds and water types.
- Still open: polygon_decor "none" hitbox; pieces that had no collision in the old game and are solid now (compass, battery, checkpoint pole, star gate hoop).

# Palette rule (w, 2026-12-23, prompted by Garage Bay)
Keep every piece's palette short: a few main colours, with close shades (such as slightly different blacks) derived from them by the offset logic made for the terrain piece. This applies to all pieces.
The thread "Redesign the piece colour palette" is making that logic reusable and will send the format. Apply it to these models before they go into the game; the looks under review stay the same.

# Trees (w, 2026-12-23)
Meadow Tree: six looks (tiers, cloud, bell; leaf clumps or smooth), no fruit. Trunks climb like poles, and going round takes longer on a bigger tree. Height is its own setting, separate from size; 4 m is the shortest. Leaves rustle and drop in trees and bushes.
Legacy "pine" and "palm" are kept for other styles: pine will be winter, palm desert.
