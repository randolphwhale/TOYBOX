# Scale review queue

The quick run generated 12,114 builds. These are automated candidates for inspection. Some overlap warnings already have a rendering tie-break. Zap Floor is listed in the original results and passed its separate retest after the fix.

| Piece | Category | Findings |
|---|---|---|
| home_villager | characters | min: crossing surfaces 0.76% • 1x: crossing surfaces 0.76% • 16x: crossing surfaces 0.76% • max: crossing surfaces 0.76% |
| champ_minigolf_loop | contraptions | min: collider drifts from visual (19% cells vs 2% at 1x) • 16x: no longer walkable (walk 0.225, jump 0.225) • max: no longer walkable (walk 0.225, jump 0.225) |
| champ_sprint_strip | contraptions | max: collider drifts from visual (13% cells vs 0% at 1x) |
| champ_trampoline | contraptions | 16x: collider drifts from visual (29% cells vs 15% at 1x) • 16x: no longer walkable (walk 0, jump 0) • max: collider drifts from visual (29% cells vs 15% at 1x) • max: no longer walkable (walk 0, jump 0) |
| conveyor | contraptions | 16x: crossing surfaces 0.44% • max: crossing surfaces 3.11% |
| dune_quicksand | contraptions | max: zfight 0.73% (near) |
| dune_sand_river | contraptions | 1x: crossing surfaces 0.32% |
| dune_spike_floor | contraptions | max: zfight 5.14% (near, tie-broken by the engine) |
| elevator | contraptions | 16x: crossing surfaces 1.43% • max: crossing surfaces 1.58% |
| fog_machine | contraptions | 16x: collider drifts from visual (98% cells vs 20% at 1x) • max: collider drifts from visual (98% cells vs 20% at 1x) |
| moving_platform | contraptions | 16x: crossing surfaces 0.92% • max: crossing surfaces 0.94% |
| rotating_platform | contraptions | max: zfight 10.63% (near) • max: crossing surfaces 2.84% |
| signal_platform | contraptions | 16x: crossing surfaces 0.92% • max: crossing surfaces 0.99% |
| snow_machine | contraptions | 16x: collider drifts from visual (83% cells vs 42% at 1x) • max: collider drifts from visual (83% cells vs 42% at 1x) |
| suit_bramble | contraptions | 16x: crossing surfaces 0.29% • 16x: collider drifts from visual (31% cells vs 1% at 1x) • max: crossing surfaces 0.29% • max: collider drifts from visual (31% cells vs 1% at 1x) |
| suit_cling_ceiling | contraptions | max: crossing surfaces 0.46% |
| suit_soil_bed | contraptions | max: zfight 22.96% (near) |
| tide_bubble_column | contraptions | 16x: collider drifts from visual (62% cells vs 27% at 1x) • max: collider drifts from visual (62% cells vs 27% at 1x) |
| volt_elevator_pod | contraptions | 16x: crossing surfaces 0.58% • max: crossing surfaces 0.59% |
| carni_carousel_cavalry | enemies | min: crossing surfaces 0.41% • 1x: crossing surfaces 0.41% • 16x: crossing surfaces 0.41% • max: crossing surfaces 0.41% |
| champ_grand_champion | enemies | min: crossing surfaces 0.23% • 1x: crossing surfaces 0.25% • 16x: crossing surfaces 0.25% • max: crossing surfaces 0.25% |
| cloud_headmaster_nimbostratus | enemies | min: crossing surfaces 0.55% • 1x: crossing surfaces 0.55% • 16x: crossing surfaces 0.55% • max: crossing surfaces 0.55% |
| crumb_fridge_yeti | enemies | min: crossing surfaces 0.81% • 1x: crossing surfaces 0.81% • 16x: crossing surfaces 0.81% • max: crossing surfaces 0.81% |
| dune_pharaoh_solstice | enemies | min: crossing surfaces 4.68% • 1x: crossing surfaces 4.64% • 16x: crossing surfaces 4.67% • max: crossing surfaces 4.65% |
| fold_empress_kirigami | enemies | min: zfight 3.09% (coplanar) • min: crossing surfaces 11.56% • 1x: zfight 3.02% (coplanar) • 1x: crossing surfaces 10.94% • 16x: zfight 3.06% (coplanar) • 16x: crossing surfaces 12.41% • max: zfight 3.12% (coplanar) • max: crossing surfaces 16.96% |
| realm_wyrm_emberjaw | enemies | min: crossing surfaces 0.45% • 1x: crossing surfaces 0.45% • 16x: crossing surfaces 0.45% • max: crossing surfaces 0.45% |
| tide_brine_bess | enemies | min: crossing surfaces 0.21% • 1x: crossing surfaces 0.22% • 16x: crossing surfaces 0.22% • max: crossing surfaces 0.22% |
| tide_maelstrom_kraken | enemies | min: crossing surfaces 0.27% • 1x: crossing surfaces 0.27% • 16x: crossing surfaces 0.27% • max: crossing surfaces 0.28% |
| home_f_autumn_pumpkin | items | max: collider drifts from visual (100% cells vs 78% at 1x) |
| home_f_base_armchair | items | max: collider drifts from visual (100% cells vs 61% at 1x) |
| home_f_base_ball_pit | items | min: crossing surfaces 0.64% • 1x: crossing surfaces 0.64% • max: crossing surfaces 0.64% |
| home_f_base_bathtub | items | max: collider drifts from visual (100% cells vs 18% at 1x) |
| home_f_base_bench | items | min: shadow detaches (0.074 m gap on 0.12 m height, 11.5 px) |
| home_f_base_calendar | items | min: shadow detaches (0.074 m gap on 0.14 m height, 11.5 px) |
| home_f_base_campfire | items | min: shadow detaches (0.074 m gap on 0.12 m height, 11.5 px) |
| home_f_base_card_frame | items | min: shadow detaches (0.074 m gap on 0.11 m height, 11.5 px) |
| home_f_base_counter | items | min: zfight 0.27% (coplanar) • 1x: zfight 0.27% (coplanar) • max: zfight 0.27% (coplanar) |
| home_f_base_dartboard | items | min: shadow detaches (0.074 m gap on 0.13 m height, 11.5 px) |
| home_f_base_desk_lamp | items | min: shadow detaches (0.074 m gap on 0.11 m height, 11.5 px) |
| home_f_base_garden_bench | items | max: collider drifts from visual (80% cells vs 20% at 1x) |
| home_f_base_globe | items | max: collider drifts from visual (100% cells vs 59% at 1x) |
| home_f_base_hedge | items | max: collider drifts from visual (44% cells vs 29% at 1x) |
| home_f_base_island | items | min: zfight 0.22% (coplanar) • 1x: zfight 0.22% (coplanar) • max: zfight 0.22% (coplanar) |
| home_f_base_lantern | items | min: shadow detaches (0.074 m gap on 0.13 m height, 11.5 px) |
| home_f_base_laundry | items | max: collider drifts from visual (61% cells vs 25% at 1x) |
| home_f_base_mailbox | items | max: collider drifts from visual (44% cells vs 30% at 1x) |
| home_f_base_plain_desk | items | min: crossing surfaces 0.31% • 1x: crossing surfaces 0.31% • max: crossing surfaces 0.31% |
| home_f_base_plain_sofa | items | max: collider drifts from visual (94% cells vs 46% at 1x) |
| home_f_base_sandbox | items | max: collider drifts from visual (86% cells vs 14% at 1x) |
| home_f_base_scarecrow | items | min: crossing surfaces 1.29% • 1x: crossing surfaces 1.29% • max: crossing surfaces 1.29% • max: collider drifts from visual (70% cells vs 56% at 1x) |
| home_f_base_sink | items | min: zfight 0.25% (coplanar) • 1x: zfight 0.25% (coplanar) • max: zfight 0.25% (coplanar) |
| home_f_base_stool | items | max: collider drifts from visual (75% cells vs 19% at 1x) |
| home_f_base_wall_clock | items | min: shadow detaches (0.074 m gap on 0.11 m height, 11.5 px) |
| home_f_bigtop_chair | items | max: collider drifts from visual (91% cells vs 21% at 1x) |
| home_f_bigtop_clock | items | min: shadow detaches (0.074 m gap on 0.11 m height, 11.5 px) |
| home_f_bigtop_music | items | min: shadow detaches (0.074 m gap on 0.15 m height, 11.5 px) |
| home_f_bigtop_sofa | items | max: collider drifts from visual (94% cells vs 46% at 1x) |
| home_f_bigtop_tlamp | items | min: shadow detaches (0.074 m gap on 0.12 m height, 11.5 px) • max: collider drifts from visual (59% cells vs 39% at 1x) |
| home_f_brass_chair | items | max: collider drifts from visual (91% cells vs 21% at 1x) |
| home_f_brass_clock | items | min: shadow detaches (0.074 m gap on 0.11 m height, 11.5 px) |
| home_f_brass_music | items | min: shadow detaches (0.074 m gap on 0.12 m height, 11.5 px) • max: collider drifts from visual (69% cells vs 55% at 1x) |
| home_f_brass_sofa | items | max: collider drifts from visual (94% cells vs 47% at 1x) |
| home_f_brass_tlamp | items | min: shadow detaches (0.074 m gap on 0.12 m height, 11.5 px) • max: collider drifts from visual (59% cells vs 39% at 1x) |
| home_f_bunk9_chair | items | max: collider drifts from visual (91% cells vs 21% at 1x) |
| home_f_bunk9_clock | items | min: shadow detaches (0.074 m gap on 0.11 m height, 11.5 px) |
| home_f_bunk9_music | items | 1x: shadow detaches (0.074 m gap on 0.14 m height, 11.5 px) |
| home_f_bunk9_sofa | items | max: collider drifts from visual (94% cells vs 47% at 1x) |
| home_f_bunk9_tlamp | items | min: shadow detaches (0.074 m gap on 0.12 m height, 11.5 px) • max: collider drifts from visual (59% cells vs 39% at 1x) |
| home_f_cabin_chair | items | max: collider drifts from visual (91% cells vs 21% at 1x) |
| home_f_cabin_clock | items | min: shadow detaches (0.074 m gap on 0.11 m height, 11.5 px) |
| home_f_cabin_hammock | items | min: crossing surfaces 0.76% • 1x: crossing surfaces 0.76% • max: crossing surfaces 0.76% |
| home_f_cabin_music | items | max: collider drifts from visual (100% cells vs 29% at 1x) |
| home_f_cabin_plant | items | max: collider drifts from visual (100% cells vs 63% at 1x) |
| home_f_cabin_sofa | items | max: collider drifts from visual (94% cells vs 47% at 1x) |
| home_f_cabin_tlamp | items | min: shadow detaches (0.074 m gap on 0.12 m height, 11.5 px) • max: collider drifts from visual (59% cells vs 39% at 1x) |
| home_f_cadet_chair | items | max: collider drifts from visual (91% cells vs 21% at 1x) |
| home_f_cadet_clock | items | min: shadow detaches (0.074 m gap on 0.11 m height, 11.5 px) |
| home_f_cadet_cloudbed | items | max: collider drifts from visual (100% cells vs 81% at 1x) |
| home_f_cadet_music | items | min: shadow detaches (0.074 m gap on 0.12 m height, 11.5 px) |
| home_f_cadet_plant | items | min: 21756 tris • 1x: 21756 tris |
| home_f_cadet_sofa | items | max: collider drifts from visual (94% cells vs 47% at 1x) |
| home_f_cadet_tlamp | items | min: shadow detaches (0.074 m gap on 0.12 m height, 11.5 px) • max: collider drifts from visual (59% cells vs 39% at 1x) |
| home_f_canopy_art | items | min: shadow detaches (0.074 m gap on 0.13 m height, 11.5 px) |
| home_f_canopy_chair | items | max: collider drifts from visual (91% cells vs 21% at 1x) |
| home_f_canopy_clock | items | min: shadow detaches (0.074 m gap on 0.11 m height, 11.5 px) |
| home_f_canopy_desk | items | min: crossing surfaces 0.31% • 1x: crossing surfaces 0.31% • max: crossing surfaces 0.31% |
| home_f_canopy_plant | items | min: 21756 tris • 1x: 21756 tris |
| home_f_canopy_sofa | items | max: collider drifts from visual (94% cells vs 46% at 1x) |
| home_f_canopy_stove | items | max: collider drifts from visual (100% cells vs 27% at 1x) |
| home_f_canopy_tlamp | items | min: shadow detaches (0.074 m gap on 0.12 m height, 11.5 px) • max: collider drifts from visual (59% cells vs 39% at 1x) |
| home_f_chalet_art | items | min: shadow detaches (0.074 m gap on 0.13 m height, 11.5 px) |
| home_f_chalet_chair | items | max: collider drifts from visual (91% cells vs 21% at 1x) |
| home_f_chalet_clock | items | min: shadow detaches (0.074 m gap on 0.11 m height, 11.5 px) |
| home_f_chalet_music | items | min: shadow detaches (0.074 m gap on 0.11 m height, 11.5 px) |
| home_f_chalet_plant | items | max: collider drifts from visual (98% cells vs 81% at 1x) |
| home_f_chalet_sofa | items | max: collider drifts from visual (94% cells vs 46% at 1x) |
| home_f_chalet_stove | items | max: collider drifts from visual (100% cells vs 27% at 1x) |
| home_f_chalet_tlamp | items | min: shadow detaches (0.074 m gap on 0.12 m height, 11.5 px) • max: collider drifts from visual (59% cells vs 39% at 1x) |
| home_f_clover_beehive | items | max: collider drifts from visual (87% cells vs 43% at 1x) |
| home_f_clover_chair | items | max: collider drifts from visual (91% cells vs 21% at 1x) |
| home_f_clover_clock | items | min: shadow detaches (0.074 m gap on 0.11 m height, 11.5 px) |
| home_f_clover_desk | items | min: crossing surfaces 0.60% • 1x: crossing surfaces 0.60% • max: crossing surfaces 0.60% |
| home_f_clover_music | items | min: shadow detaches (0.074 m gap on 0.11 m height, 11.5 px) |
| home_f_clover_sofa | items | max: collider drifts from visual (94% cells vs 46% at 1x) |
| home_f_clover_tlamp | items | min: shadow detaches (0.074 m gap on 0.12 m height, 11.5 px) • max: collider drifts from visual (59% cells vs 39% at 1x) |
| home_f_club_art | items | min: shadow detaches (0.074 m gap on 0.14 m height, 11.5 px) |
| home_f_club_chair | items | max: collider drifts from visual (91% cells vs 21% at 1x) |
| home_f_club_clock | items | min: shadow detaches (0.074 m gap on 0.11 m height, 11.5 px) |
| home_f_club_music | items | max: collider drifts from visual (83% cells vs 19% at 1x) |
| home_f_club_plant | items | min: shadow detaches (0.074 m gap on 0.14 m height, 11.5 px) |
| home_f_club_sofa | items | max: collider drifts from visual (94% cells vs 46% at 1x) |
| home_f_club_tlamp | items | min: shadow detaches (0.074 m gap on 0.12 m height, 11.5 px) • max: collider drifts from visual (59% cells vs 39% at 1x) |
| home_f_ember_chair | items | max: collider drifts from visual (91% cells vs 21% at 1x) |
| home_f_ember_clock | items | min: shadow detaches (0.074 m gap on 0.11 m height, 11.5 px) |
| home_f_ember_music | items | min: shadow detaches (0.074 m gap on 0.11 m height, 11.5 px) |
| home_f_ember_sofa | items | max: collider drifts from visual (94% cells vs 46% at 1x) |
| home_f_ember_stove | items | max: collider drifts from visual (100% cells vs 27% at 1x) |
| home_f_ember_tlamp | items | min: shadow detaches (0.074 m gap on 0.12 m height, 11.5 px) • max: collider drifts from visual (59% cells vs 39% at 1x) |
| home_f_everyday_cat_pet | items | min: crossing surfaces 0.49% • min: shadow detaches (0.074 m gap on 0.13 m height, 11.5 px) • 1x: crossing surfaces 0.49% • max: crossing surfaces 0.49% |
| home_f_everyday_dog_pet | items | min: crossing surfaces 0.49% • min: shadow detaches (0.074 m gap on 0.13 m height, 11.5 px) • 1x: crossing surfaces 0.49% • max: crossing surfaces 0.49% |
| home_f_gloom_bat_rug | items | min: crossing surfaces 2.24% • 1x: crossing surfaces 2.24% • max: crossing surfaces 2.24% |
| home_f_manor_cauldron | items | max: collider drifts from visual (97% cells vs 74% at 1x) |
| home_f_manor_chair | items | max: collider drifts from visual (91% cells vs 21% at 1x) |
| home_f_manor_clock | items | min: shadow detaches (0.074 m gap on 0.11 m height, 11.5 px) |
| home_f_manor_music | items | min: shadow detaches (0.074 m gap on 0.15 m height, 11.5 px) |
| home_f_manor_portrait | items | min: crossing surfaces 0.30% • 1x: crossing surfaces 0.30% • max: crossing surfaces 0.30% |
| home_f_manor_sofa | items | max: collider drifts from visual (94% cells vs 46% at 1x) |
| home_f_manor_tlamp | items | min: shadow detaches (0.074 m gap on 0.12 m height, 11.5 px) • max: collider drifts from visual (59% cells vs 39% at 1x) |
| home_f_neon_art | items | min: shadow detaches (0.074 m gap on 0.14 m height, 11.5 px) |
| home_f_neon_chair | items | max: collider drifts from visual (91% cells vs 21% at 1x) |
| home_f_neon_music | items | 1x: shadow detaches (0.074 m gap on 0.14 m height, 11.5 px) |
| home_f_neon_sofa | items | max: collider drifts from visual (94% cells vs 46% at 1x) |
| home_f_neon_tlamp | items | min: shadow detaches (0.074 m gap on 0.12 m height, 11.5 px) • max: collider drifts from visual (59% cells vs 39% at 1x) |
| home_f_nook_chair | items | max: collider drifts from visual (91% cells vs 20% at 1x) |
| home_f_nook_chest | items | min: shadow detaches (0.074 m gap on 0.15 m height, 11.5 px) |
| home_f_nook_clock | items | min: shadow detaches (0.074 m gap on 0.11 m height, 11.5 px) |
| home_f_nook_music | items | min: shadow detaches (0.074 m gap on 0.15 m height, 11.5 px) |
| home_f_nook_sofa | items | max: collider drifts from visual (94% cells vs 47% at 1x) |
| home_f_nook_tlamp | items | min: shadow detaches (0.074 m gap on 0.12 m height, 11.5 px) • max: collider drifts from visual (59% cells vs 39% at 1x) |
| home_f_odd_alien | items | min: shadow detaches (0.074 m gap on 0.13 m height, 11.5 px) |
| home_f_odd_eye | items | min: shadow detaches (0.074 m gap on 0.13 m height, 11.5 px) |
| home_f_odd_eye_toy | items | min: shadow detaches (0.074 m gap on 0.13 m height, 11.5 px) |
| home_f_odd_jelly | items | min: shadow detaches (0.074 m gap on 0.13 m height, 11.5 px) |
| home_f_odd_lava | items | min: shadow detaches (0.074 m gap on 0.13 m height, 11.5 px) |
| home_f_odd_moon | items | min: shadow detaches (0.074 m gap on 0.13 m height, 11.5 px) |
| home_f_odd_octo | items | min: shadow detaches (0.074 m gap on 0.13 m height, 11.5 px) |
| home_f_odd_planet | items | min: shadow detaches (0.074 m gap on 0.13 m height, 11.5 px) |
| home_f_odd_saucer | items | min: shadow detaches (0.074 m gap on 0.13 m height, 11.5 px) |
| home_f_spring_bug_tiny | items | min: shadow detaches (0.074 m gap on 0.12 m height, 11.5 px) • max: collider drifts from visual (97% cells vs 83% at 1x) |
| home_f_spring_drop_tiny | items | min: shadow detaches (0.074 m gap on 0.12 m height, 11.5 px) • max: collider drifts from visual (97% cells vs 83% at 1x) |
| home_f_spring_duck_tiny | items | min: shadow detaches (0.074 m gap on 0.12 m height, 11.5 px) |
| home_f_spring_flowers_tiny | items | min: shadow detaches (0.074 m gap on 0.12 m height, 11.5 px) |
| home_f_spring_lily_tiny | items | min: shadow detaches (0.074 m gap on 0.12 m height, 11.5 px) |
| home_f_spring_rabbit_tiny | items | min: shadow detaches (0.074 m gap on 0.12 m height, 11.5 px) |
| home_f_spring_sprout_tiny | items | min: shadow detaches (0.074 m gap on 0.11 m height, 11.5 px) • max: collider drifts from visual (100% cells vs 83% at 1x) |
| home_f_spring_tulip_tiny | items | min: shadow detaches (0.074 m gap on 0.12 m height, 11.5 px) |
| home_f_stomp_kaiju_plush | items | min: crossing surfaces 0.67% • 1x: crossing surfaces 0.67% • max: crossing surfaces 0.67% • max: collider drifts from visual (95% cells vs 63% at 1x) |
| home_f_studio_chair | items | max: collider drifts from visual (91% cells vs 21% at 1x) |
| home_f_studio_clock | items | min: shadow detaches (0.074 m gap on 0.11 m height, 11.5 px) |
| home_f_studio_music | items | min: shadow detaches (0.074 m gap on 0.12 m height, 11.5 px) |
| home_f_studio_sofa | items | max: collider drifts from visual (94% cells vs 46% at 1x) |
| home_f_studio_tlamp | items | min: shadow detaches (0.074 m gap on 0.12 m height, 11.5 px) • max: collider drifts from visual (59% cells vs 39% at 1x) |
| home_f_suite_chair | items | max: collider drifts from visual (91% cells vs 21% at 1x) |
| home_f_suite_clock | items | min: shadow detaches (0.074 m gap on 0.11 m height, 11.5 px) |
| home_f_suite_desk | items | min: crossing surfaces 0.42% • 1x: crossing surfaces 0.42% • max: crossing surfaces 0.42% |
| home_f_suite_music | items | min: shadow detaches (0.074 m gap on 0.12 m height, 11.5 px) • max: collider drifts from visual (92% cells vs 78% at 1x) |
| home_f_suite_plant | items | max: collider drifts from visual (100% cells vs 58% at 1x) |
| home_f_suite_sofa | items | max: collider drifts from visual (94% cells vs 46% at 1x) |
| home_f_suite_tlamp | items | min: shadow detaches (0.074 m gap on 0.12 m height, 11.5 px) • max: collider drifts from visual (59% cells vs 39% at 1x) |
| home_f_summer_melon_toy | items | min: shadow detaches (0.074 m gap on 0.13 m height, 11.5 px) • max: collider drifts from visual (100% cells vs 81% at 1x) |
| home_f_tinytown_chair | items | max: collider drifts from visual (91% cells vs 21% at 1x) |
| home_f_tinytown_clock | items | min: shadow detaches (0.074 m gap on 0.11 m height, 11.5 px) |
| home_f_tinytown_lamp | items | max: collider drifts from visual (90% cells vs 66% at 1x) |
| home_f_tinytown_music | items | max: collider drifts from visual (83% cells vs 18% at 1x) |
| home_f_tinytown_robot | items | max: collider drifts from visual (85% cells vs 66% at 1x) |
| home_f_tinytown_sofa | items | max: collider drifts from visual (94% cells vs 47% at 1x) |
| home_f_tinytown_tlamp | items | min: shadow detaches (0.074 m gap on 0.12 m height, 11.5 px) • max: collider drifts from visual (59% cells vs 39% at 1x) |
| home_f_village_loaf | items | max: collider drifts from visual (100% cells vs 74% at 1x) |
| home_f_village_pie | items | max: collider drifts from visual (100% cells vs 78% at 1x) |
| home_mailbox | items | 16x: collider drifts from visual (94% cells vs 36% at 1x) • max: collider drifts from visual (94% cells vs 36% at 1x) |
| home_noticeboard | items | 16x: collider drifts from visual (100% cells vs 86% at 1x) • max: collider drifts from visual (100% cells vs 86% at 1x) |
| satchel_node_bone | items | min: shadow detaches (0.074 m gap on 0.14 m height, 11.5 px) • 16x: collider drifts from visual (67% cells vs 27% at 1x) • max: collider drifts from visual (67% cells vs 27% at 1x) |
| satchel_node_gem | items | 16x: collider drifts from visual (93% cells vs 60% at 1x) • max: collider drifts from visual (93% cells vs 60% at 1x) |
| satchel_node_goo | items | 16x: collider drifts from visual (80% cells vs 24% at 1x) • max: collider drifts from visual (80% cells vs 24% at 1x) |
| satchel_node_shell | items | 16x: collider drifts from visual (89% cells vs 35% at 1x) • max: collider drifts from visual (89% cells vs 35% at 1x) |
| sticker_book | items | 16x: collider drifts from visual (58% cells vs 41% at 1x) • max: collider drifts from visual (58% cells vs 41% at 1x) |
| banner | land | 16x: crossing surfaces 0.42% |
| carni_boardwalk | land | 16x: collider drifts from visual (14% cells vs 0% at 1x) • max: collider drifts from visual (14% cells vs 0% at 1x) |
| carni_coaster_hill | land | max: no longer walkable (walk 0, jump 1) |
| carni_shape_boulder | land | 16x: collider drifts from visual (50% cells vs 37% at 1x) • max: collider drifts from visual (50% cells vs 37% at 1x) |
| carni_shape_bullnose | land | 16x: no longer walkable (walk 0, jump 0) • max: no longer walkable (walk 0, jump 0) |
| carni_shape_pyramid | land | min: collider drifts from visual (14% cells vs 0% at 1x) |
| carni_shape_stairs_wide | land | max: no longer walkable (walk 0, jump 0.998) |
| carni_shape_step_pyramid | land | 16x: no longer walkable (walk 0, jump 0) • max: no longer walkable (walk 0, jump 0) |
| carni_shape_valley | land | 16x: no longer walkable (walk 0, jump 0) • max: no longer walkable (walk 0, jump 0) |
| carni_tent_roof | land | 16x: collider drifts from visual (100% cells vs 1% at 1x) • max: collider drifts from visual (100% cells vs 1% at 1x) |
| carni_tier_seating | land | 16x: no longer walkable (walk 0, jump 0) • max: no longer walkable (walk 0, jump 0) |
| champ_bleachers | land | min: 35868 tris |
| champ_clay_court | land | 16x: collider drifts from visual (13% cells vs 0% at 1x) • max: collider drifts from visual (13% cells vs 0% at 1x) |
| champ_foam_pit | land | 16x: collider drifts from visual (54% cells vs 13% at 1x) • 16x: no longer walkable (walk 0, jump 0) • max: collider drifts from visual (54% cells vs 13% at 1x) • max: no longer walkable (walk 0, jump 0) |
| champ_half_pipe | land | min: crossing surfaces 0.52% • 1x: crossing surfaces 0.52% • 16x: crossing surfaces 0.52% • max: crossing surfaces 0.52% |
| champ_pool_lane | land | min: 22312 tris • 1x: 22312 tris • 16x: 22312 tris |
| champ_rope_net | land | max: no longer walkable (walk 0, jump 0.997) |
| champ_ski_ramp | land | max: no longer walkable (walk 0, jump 0.999) |
| champ_tyre_run | land | 16x: collider drifts from visual (90% cells vs 55% at 1x) • max: collider drifts from visual (90% cells vs 55% at 1x) |
| cloud_academy_tower | land | min: crossing surfaces 0.23% • 1x: crossing surfaces 0.23% • 16x: crossing surfaces 0.23% • max: crossing surfaces 0.30% |
| cloud_cloud_floor | land | min: crossing surfaces 7.23% • 1x: crossing surfaces 7.23% • 16x: crossing surfaces 7.23% • max: crossing surfaces 7.24% |
| cloud_cloud_puff | land | 16x: collider drifts from visual (62% cells vs 28% at 1x) • max: collider drifts from visual (62% cells vs 28% at 1x) |
| cloud_cloud_shelf | land | min: crossing surfaces 4.02% • 1x: crossing surfaces 4.02% • 16x: crossing surfaces 4.02% • 16x: collider drifts from visual (61% cells vs 29% at 1x) • max: crossing surfaces 4.02% • max: collider drifts from visual (61% cells vs 29% at 1x) |
| cloud_cloud_stairs | land | min: crossing surfaces 0.50% • 1x: crossing surfaces 0.50% |
| cloud_platform | land | 16x: collider drifts from visual (86% cells vs 4% at 1x) • max: collider drifts from visual (30% cells vs 4% at 1x) |
| cloud_shape_boulder | land | 16x: collider drifts from visual (50% cells vs 37% at 1x) • max: collider drifts from visual (50% cells vs 37% at 1x) |
| cloud_shape_bullnose | land | 16x: no longer walkable (walk 0, jump 0) • max: no longer walkable (walk 0, jump 0) |
| cloud_shape_pyramid | land | min: collider drifts from visual (14% cells vs 0% at 1x) |
| cloud_shape_spiral_stair | land | 16x: 21398 tris • max: 65618 tris |
| cloud_shape_stairs_wide | land | max: no longer walkable (walk 0, jump 0.998) |
| cloud_shape_step_pyramid | land | 16x: no longer walkable (walk 0, jump 0) • max: no longer walkable (walk 0, jump 0) |
| cloud_shape_valley | land | 16x: no longer walkable (walk 0, jump 0) • max: no longer walkable (walk 0, jump 0) |
| crumb_bread_loaf | land | max: no longer walkable (walk 0, jump 0.003) |
| crumb_cake_tiers | land | min: 29416 tris • 1x: 29416 tris • 16x: 29416 tris |
| crumb_cereal_ring | land | 16x: collider drifts from visual (70% cells vs 34% at 1x) • max: collider drifts from visual (70% cells vs 34% at 1x) |
| crumb_cookie_spiral | land | 16x: no longer walkable (walk 0, jump 0) • max: no longer walkable (walk 0, jump 0) |
| crumb_jelly_tower | land | min: shadow detaches (0.074 m gap on 0.11 m height, 11.5 px) |
| crumb_licorice_curve | land | 16x: collider drifts from visual (33% cells vs 14% at 1x) • max: collider drifts from visual (33% cells vs 14% at 1x) |
| crumb_mixing_bowl | land | min: crossing surfaces 0.49% • 1x: crossing surfaces 0.49% • 16x: crossing surfaces 0.49% • max: crossing surfaces 0.49% |
| crumb_pie_hill | land | 16x: no longer walkable (walk 0.035, jump 1) • max: no longer walkable (walk 0, jump 0.082) |
| crumb_recipe_book_ramp | land | max: no longer walkable (walk 0, jump 0.995) |
| crumb_shape_boulder | land | 16x: collider drifts from visual (50% cells vs 37% at 1x) • max: collider drifts from visual (50% cells vs 37% at 1x) |
| crumb_shape_bullnose | land | 16x: no longer walkable (walk 0, jump 0) • max: no longer walkable (walk 0, jump 0) |
| crumb_shape_pyramid | land | min: collider drifts from visual (14% cells vs 0% at 1x) |
| crumb_shape_spiral_stair | land | 16x: 21398 tris • max: 65618 tris |
| crumb_shape_stairs_wide | land | max: no longer walkable (walk 0, jump 0.998) |
| crumb_shape_step_pyramid | land | 16x: no longer walkable (walk 0, jump 0) • max: no longer walkable (walk 0, jump 0) |
| crumb_shape_valley | land | 16x: no longer walkable (walk 0, jump 0) • max: no longer walkable (walk 0, jump 0) |
| crumb_tea_towel_slope | land | max: no longer walkable (walk 0, jump 0.999) |
| crumb_toast_slab | land | min: crossing surfaces 0.59% • 1x: crossing surfaces 0.59% • 16x: crossing surfaces 0.59% • max: crossing surfaces 0.59% |
| disc_platform | land | 16x: crossing surfaces 2.58% • max: crossing surfaces 2.58% |
| dune_colossus_head | land | min: crossing surfaces 0.58% • 1x: crossing surfaces 0.58% • 16x: crossing surfaces 0.58% • max: crossing surfaces 0.58% |
| dune_dune_ridge | land | max: no longer walkable (walk 0.321, jump 1) |
| dune_jackal_statue | land | min: crossing surfaces 0.27% • 1x: crossing surfaces 0.27% • 16x: crossing surfaces 0.27% • max: crossing surfaces 0.27% |
| dune_lotus_column | land | 16x: zfight 0.75% (near, tie-broken by the engine) • max: zfight 0.55% (near, tie-broken by the engine) |
| dune_salt_flat | land | max: zfight 0.77% (near, tie-broken by the engine) |
| dune_shape_boulder | land | 16x: collider drifts from visual (50% cells vs 37% at 1x) • max: collider drifts from visual (50% cells vs 37% at 1x) |
| dune_shape_bullnose | land | 16x: no longer walkable (walk 0, jump 0) • max: no longer walkable (walk 0, jump 0) |
| dune_shape_cliff_corner | land | 16x: texture shrinks (density 1.26) • max: texture shrinks (density 1.29) |
| dune_shape_pyramid | land | min: collider drifts from visual (14% cells vs 0% at 1x) |
| dune_shape_stairs_wide | land | max: no longer walkable (walk 0, jump 0.998) |
| dune_shape_step_pyramid | land | 16x: no longer walkable (walk 0, jump 0) • max: no longer walkable (walk 0, jump 0) |
| dune_shape_stepping_stones | land | 16x: texture stretches (density 0.82) • max: texture stretches (density 0.80) |
| dune_shape_valley | land | 16x: no longer walkable (walk 0, jump 0) • max: no longer walkable (walk 0, jump 0) |
| dune_smooth_pyramid | land | max: no longer walkable (walk 0, jump 0.997) |
| dune_sphinx_statue | land | min: crossing surfaces 0.29% • 1x: crossing surfaces 0.29% • 16x: crossing surfaces 0.29% • max: crossing surfaces 0.29% |
| dune_step_pyramid | land | 16x: no longer walkable (walk 0, jump 0) • max: no longer walkable (walk 0, jump 0) |
| dune_urn_cluster | land | min: crossing surfaces 2.97% • 1x: crossing surfaces 2.97% • 16x: crossing surfaces 2.97% • 16x: collider drifts from visual (35% cells vs 20% at 1x) • max: crossing surfaces 2.97% • max: collider drifts from visual (35% cells vs 20% at 1x) |
| dune_ziggurat_tier | land | 16x: no longer walkable (walk 0, jump 0) • max: no longer walkable (walk 0, jump 0) |
| fence | land | max: collider drifts from visual (93% cells vs 76% at 1x) |
| fern_shape_boulder | land | 16x: collider drifts from visual (50% cells vs 37% at 1x) • max: collider drifts from visual (50% cells vs 37% at 1x) |
| fern_shape_bullnose | land | 16x: no longer walkable (walk 0, jump 0) • max: no longer walkable (walk 0, jump 0) |
| fern_shape_pyramid | land | min: collider drifts from visual (14% cells vs 0% at 1x) |
| fern_shape_spiral_stair | land | 16x: 21398 tris • max: 65618 tris |
| fern_shape_stairs_wide | land | max: no longer walkable (walk 0, jump 0.998) |
| fern_shape_step_pyramid | land | 16x: no longer walkable (walk 0, jump 0) • max: no longer walkable (walk 0, jump 0) |
| fern_shape_valley | land | 16x: no longer walkable (walk 0, jump 0) • max: no longer walkable (walk 0, jump 0) |
| flowers | land | min: shadow detaches (0.074 m gap on 0.13 m height, 11.5 px) |
| fold_book_stack | land | 16x: no longer walkable (walk 0, jump 0) • max: no longer walkable (walk 0, jump 0) |
| fold_craft_table | land | 16x: collider drifts from visual (14% cells vs 0% at 1x) • max: collider drifts from visual (14% cells vs 0% at 1x) |
| fold_crayon_fence | land | 16x: collider drifts from visual (41% cells vs 28% at 1x) • max: collider drifts from visual (41% cells vs 28% at 1x) |
| fold_folded_mountain | land | 1x: crossing surfaces 0.26% • 16x: crossing surfaces 0.34% • max: crossing surfaces 0.65% • max: no longer walkable (walk 0, jump 0.997) |
| fold_lily_pad | land | max: crossing surfaces 0.39% |
| fold_pencil_pillar | land | 16x: crossing surfaces 0.29% • max: crossing surfaces 0.43% |
| fold_shape_boulder | land | 16x: collider drifts from visual (50% cells vs 37% at 1x) • max: collider drifts from visual (50% cells vs 37% at 1x) |
| fold_shape_bullnose | land | 16x: no longer walkable (walk 0, jump 0) • max: no longer walkable (walk 0, jump 0) |
| fold_shape_pyramid | land | min: collider drifts from visual (14% cells vs 0% at 1x) |
| fold_shape_stairs_wide | land | max: no longer walkable (walk 0, jump 0.998) |
| fold_shape_step_pyramid | land | 16x: no longer walkable (walk 0, jump 0) • max: no longer walkable (walk 0, jump 0) |
| fold_shape_valley | land | 16x: no longer walkable (walk 0, jump 0) • max: no longer walkable (walk 0, jump 0) |
| fold_w4_concertina_stair | land | max: no longer walkable (walk 0, jump 0) |
| fold_w4_open_book | land | 16x: no longer walkable (walk 0, jump 0) • max: no longer walkable (walk 0, jump 0) |
| fold_w4_palette | land | 16x: collider drifts from visual (14% cells vs 0% at 1x) • max: collider drifts from visual (14% cells vs 0% at 1x) |
| fold_w4_pencil_pot | land | 16x: crossing surfaces 0.23% • max: crossing surfaces 0.31% |
| fold_w4_valley | land | 16x: no longer walkable (walk 0, jump 0) • max: no longer walkable (walk 0, jump 0) |
| fold_w4_zigzag | land | 16x: no longer walkable (walk 0, jump 0) • max: no longer walkable (walk 0, jump 0) |
| frost_ice_sculpture | land | min: shadow detaches (0.074 m gap on 0.13 m height, 11.5 px) • 16x: collider drifts from visual (65% cells vs 53% at 1x) • max: collider drifts from visual (65% cells vs 53% at 1x) |
| frost_shape_boulder | land | 16x: collider drifts from visual (50% cells vs 37% at 1x) • max: collider drifts from visual (50% cells vs 37% at 1x) |
| frost_shape_bullnose | land | 16x: no longer walkable (walk 0, jump 0) • max: no longer walkable (walk 0, jump 0) |
| frost_shape_pyramid | land | min: collider drifts from visual (14% cells vs 0% at 1x) |
| frost_shape_spiral_stair | land | 16x: 21398 tris • max: 65618 tris |
| frost_shape_stairs_wide | land | max: no longer walkable (walk 0, jump 0.998) |
| frost_shape_step_pyramid | land | 16x: no longer walkable (walk 0, jump 0) • max: no longer walkable (walk 0, jump 0) |
| frost_shape_valley | land | 16x: no longer walkable (walk 0, jump 0) • max: no longer walkable (walk 0, jump 0) |
| frost_ski_fence | land | min: collider drifts from visual (81% cells vs 59% at 1x) |
| frost_sled_chute | land | 16x: no longer walkable (walk 0, jump 0) • max: no longer walkable (walk 0, jump 0) |
| fun_crumble_champ_chunk | land | min: crossing surfaces 1.49% • 1x: crossing surfaces 1.49% • 16x: crossing surfaces 1.49% • 16x: collider drifts from visual (41% cells vs 16% at 1x) • max: crossing surfaces 1.49% • max: collider drifts from visual (41% cells vs 16% at 1x) |
| fun_crumble_champ_wall | land | min: crossing surfaces 1.04% • 1x: crossing surfaces 1.04% • 16x: crossing surfaces 1.04% • max: crossing surfaces 1.04% |
| giant_leaf | land | 16x: collider drifts from visual (71% cells vs 15% at 1x) • max: collider drifts from visual (68% cells vs 15% at 1x) |
| gloom_bone_pile | land | 16x: collider drifts from visual (76% cells vs 60% at 1x) • max: collider drifts from visual (76% cells vs 60% at 1x) |
| gloom_cauldron | land | 16x: collider drifts from visual (40% cells vs 14% at 1x) • max: collider drifts from visual (40% cells vs 14% at 1x) |
| gloom_cobble_path | land | 16x: collider drifts from visual (46% cells vs 0% at 1x) • max: collider drifts from visual (46% cells vs 0% at 1x) |
| gloom_grave_mound | land | max: no longer walkable (walk 0, jump 0.007) |
| gloom_gravestone_round | land | 16x: collider drifts from visual (67% cells vs 21% at 1x) • max: collider drifts from visual (67% cells vs 21% at 1x) |
| gloom_pumpkin_patch | land | min: 23052 tris • 1x: 23052 tris • 16x: 23052 tris |
| gloom_shape_boulder | land | 16x: collider drifts from visual (50% cells vs 37% at 1x) • max: collider drifts from visual (50% cells vs 37% at 1x) |
| gloom_shape_bullnose | land | 16x: no longer walkable (walk 0, jump 0) • max: no longer walkable (walk 0, jump 0) |
| gloom_shape_pyramid | land | min: collider drifts from visual (14% cells vs 0% at 1x) |
| gloom_shape_stairs_wide | land | max: no longer walkable (walk 0, jump 0.998) |
| gloom_shape_step_pyramid | land | 16x: no longer walkable (walk 0, jump 0) • max: no longer walkable (walk 0, jump 0) |
| gloom_shape_valley | land | 16x: no longer walkable (walk 0, jump 0) • max: no longer walkable (walk 0, jump 0) |
| gulch_coal_tipple | land | min: zfight 0.21% (coplanar, tie-broken by the engine) • 1x: zfight 0.21% (coplanar, tie-broken by the engine) • 16x: zfight 0.21% (coplanar, tie-broken by the engine) • max: zfight 0.21% (coplanar, tie-broken by the engine) |
| gulch_corral_fence | land | max: collider drifts from visual (23% cells vs 0% at 1x) |
| gulch_crossbuck | land | min: zfight 0.28% (coplanar) • 1x: zfight 0.28% (coplanar) • 16x: zfight 0.28% (coplanar, tie-broken by the engine) • max: zfight 0.28% (coplanar, tie-broken by the engine) |
| gulch_shape_boulder | land | 16x: collider drifts from visual (50% cells vs 37% at 1x) • max: collider drifts from visual (50% cells vs 37% at 1x) |
| gulch_shape_bullnose | land | 16x: no longer walkable (walk 0, jump 0) • max: no longer walkable (walk 0, jump 0) |
| gulch_shape_pyramid | land | min: collider drifts from visual (14% cells vs 0% at 1x) |
| gulch_shape_stairs_wide | land | max: no longer walkable (walk 0, jump 0.998) |
| gulch_shape_step_pyramid | land | 16x: no longer walkable (walk 0, jump 0) • max: no longer walkable (walk 0, jump 0) |
| gulch_shape_valley | land | 16x: no longer walkable (walk 0, jump 0) • max: no longer walkable (walk 0, jump 0) |
| home_build_sill | land | min: shadow detaches (0.074 m gap on 0.14 m height, 11.5 px) |
| home_build_steps | land | 16x: no longer walkable (walk 0, jump 0) • max: no longer walkable (walk 0, jump 0) |
| hub_rug | land | 1x: zfight 26.97% (near) • 16x: zfight 26.97% (near) • max: zfight 47.13% (near) |
| meadow_burrow_wall | land | min: collider drifts from visual (23% cells vs 5% at 1x) |
| meadow_cloud_lawn | land | max: crossing surfaces 3.82% |
| meadow_crystal_seam | land | 16x: collider drifts from visual (64% cells vs 37% at 1x) • max: collider drifts from visual (64% cells vs 37% at 1x) |
| meadow_hay_bale | land | 16x: collider drifts from visual (53% cells vs 38% at 1x) • max: collider drifts from visual (53% cells vs 38% at 1x) |
| meadow_hedge_wall | land | min: collider drifts from visual (79% cells vs 22% at 1x) |
| meadow_lantern_beetle | land | min: crossing surfaces 0.22% • 1x: crossing surfaces 0.22% • 16x: crossing surfaces 0.22% • max: crossing surfaces 0.22% |
| meadow_lily_pad | land | 16x: collider drifts from visual (100% cells vs 9% at 1x) • max: collider drifts from visual (100% cells vs 9% at 1x) |
| meadow_picket_fence | land | max: collider drifts from visual (96% cells vs 62% at 1x) |
| meadow_pumpkin | land | max: collider drifts from visual (46% cells vs 27% at 1x) |
| meadow_stepping_stone | land | min: crossing surfaces 0.36% • min: shadow detaches (0.074 m gap on 0.14 m height, 11.5 px) • 1x: crossing surfaces 0.36% • 16x: crossing surfaces 0.36% • 16x: collider drifts from visual (68% cells vs 15% at 1x) • max: crossing surfaces 0.36% • max: collider drifts from visual (68% cells vs 15% at 1x) |
| meadow_toadstool_stairs | land | 16x: no longer walkable (walk 0, jump 0) • max: no longer walkable (walk 0, jump 0) |
| meadow_water_trough | land | 16x: collider drifts from visual (73% cells vs 0% at 1x) • max: collider drifts from visual (73% cells vs 0% at 1x) |
| oneway_platform | land | 16x: collider drifts from visual (14% cells vs 1% at 1x) • max: collider drifts from visual (14% cells vs 1% at 1x) |
| realm_banner_post | land | min: crossing surfaces 0.43% • 1x: crossing surfaces 0.43% • 16x: crossing surfaces 0.43% • max: crossing surfaces 0.43% |
| realm_cobble_road | land | 16x: collider drifts from visual (41% cells vs 0% at 1x) • max: collider drifts from visual (41% cells vs 0% at 1x) |
| realm_earthwork | land | max: no longer walkable (walk 0, jump 0.999) |
| realm_hay_bale | land | 16x: collider drifts from visual (71% cells vs 38% at 1x) • max: collider drifts from visual (71% cells vs 38% at 1x) |
| realm_mushroom_ring | land | 16x: collider drifts from visual (28% cells vs 6% at 1x) • max: collider drifts from visual (28% cells vs 6% at 1x) |
| realm_rune_stone | land | min: crossing surfaces 0.37% • 1x: crossing surfaces 0.37% • 16x: crossing surfaces 0.37% • max: crossing surfaces 0.37% |
| realm_shape_boulder | land | 16x: collider drifts from visual (50% cells vs 37% at 1x) • max: collider drifts from visual (50% cells vs 37% at 1x) |
| realm_shape_bullnose | land | 16x: no longer walkable (walk 0, jump 0) • max: no longer walkable (walk 0, jump 0) |
| realm_shape_cliff_corner | land | 16x: texture shrinks (density 1.26) • max: texture shrinks (density 1.29) |
| realm_shape_pyramid | land | min: collider drifts from visual (14% cells vs 0% at 1x) |
| realm_shape_stairs_wide | land | max: no longer walkable (walk 0, jump 0.998) |
| realm_shape_step_pyramid | land | 16x: no longer walkable (walk 0, jump 0) • max: no longer walkable (walk 0, jump 0) |
| realm_shape_stepping_stones | land | 16x: texture stretches (density 0.82) • max: texture stretches (density 0.80) |
| realm_shape_valley | land | 16x: no longer walkable (walk 0, jump 0) • max: no longer walkable (walk 0, jump 0) |
| rock | land | 16x: collider drifts from visual (51% cells vs 17% at 1x) • max: collider drifts from visual (51% cells vs 17% at 1x) |
| shape_boulder | land | 16x: collider drifts from visual (50% cells vs 37% at 1x) • max: collider drifts from visual (50% cells vs 37% at 1x) |
| shape_bullnose | land | 16x: no longer walkable (walk 0, jump 0) • max: no longer walkable (walk 0, jump 0) |
| shape_pyramid | land | min: collider drifts from visual (14% cells vs 0% at 1x) |
| shape_spiral_stair | land | 16x: 21346 tris • max: 65566 tris |
| shape_stairs_wide | land | max: no longer walkable (walk 0, jump 0.998) |
| shape_step_pyramid | land | 16x: no longer walkable (walk 0, jump 0) • max: no longer walkable (walk 0, jump 0) |
| shape_valley | land | 16x: no longer walkable (walk 0, jump 0) • max: no longer walkable (walk 0, jump 0) |
| star_cable_bundle | land | min: shadow detaches (0.074 m gap on 0.13 m height, 6.2 px) |
| star_crystal_spire | land | 16x: collider drifts from visual (52% cells vs 32% at 1x) • max: collider drifts from visual (52% cells vs 32% at 1x) |
| star_half_moon | land | 16x: no longer walkable (walk 0, jump 1) • max: no longer walkable (walk 0, jump 0) |
| star_holo_sign | land | min: shadow detaches (0.074 m gap on 0.13 m height, 11.5 px) |
| star_hull_plate | land | 16x: collider drifts from visual (13% cells vs 0% at 1x) • max: collider drifts from visual (13% cells vs 0% at 1x) |
| star_pipe_bundle | land | 16x: collider drifts from visual (46% cells vs 21% at 1x) • max: collider drifts from visual (46% cells vs 21% at 1x) |
| star_shape_boulder | land | 16x: collider drifts from visual (50% cells vs 37% at 1x) • max: collider drifts from visual (50% cells vs 37% at 1x) |
| star_shape_bullnose | land | 16x: no longer walkable (walk 0, jump 0) • max: no longer walkable (walk 0, jump 0) |
| star_shape_pyramid | land | min: collider drifts from visual (14% cells vs 0% at 1x) |
| star_shape_stairs_wide | land | max: no longer walkable (walk 0, jump 0.998) |
| star_shape_step_pyramid | land | 16x: no longer walkable (walk 0, jump 0) • max: no longer walkable (walk 0, jump 0) |
| star_shape_valley | land | 16x: no longer walkable (walk 0, jump 0) • max: no longer walkable (walk 0, jump 0) |
| star_space_console | land | 16x: collider drifts from visual (57% cells vs 40% at 1x) • max: collider drifts from visual (57% cells vs 40% at 1x) |
| star_tube_corridor | land | max: 64824 tris |
| stomp_billboard | land | min: crossing surfaces 0.54% • 1x: crossing surfaces 0.54% • 16x: crossing surfaces 0.54% • max: crossing surfaces 0.54% |
| stomp_giant_toy_car | land | 16x: no longer walkable (walk 0, jump 0) • max: no longer walkable (walk 0, jump 0) |
| stomp_helipad | land | 16x: collider drifts from visual (66% cells vs 0% at 1x) • max: collider drifts from visual (66% cells vs 0% at 1x) |
| stomp_shape_boulder | land | 16x: collider drifts from visual (50% cells vs 37% at 1x) • max: collider drifts from visual (50% cells vs 37% at 1x) |
| stomp_shape_bullnose | land | 16x: no longer walkable (walk 0, jump 0) • max: no longer walkable (walk 0, jump 0) |
| stomp_shape_pyramid | land | min: collider drifts from visual (14% cells vs 0% at 1x) |
| stomp_shape_stairs_wide | land | max: no longer walkable (walk 0, jump 0.998) |
| stomp_shape_step_pyramid | land | 16x: no longer walkable (walk 0, jump 0) • max: no longer walkable (walk 0, jump 0) |
| stomp_shape_valley | land | 16x: no longer walkable (walk 0, jump 0) • max: no longer walkable (walk 0, jump 0) |
| stomp_street | land | 16x: collider drifts from visual (14% cells vs 0% at 1x) • max: collider drifts from visual (14% cells vs 0% at 1x) |
| terrain_ribbon | land | max: crossing surfaces 0.27% |
| tide_amphora_pile | land | 16x: collider drifts from visual (87% cells vs 56% at 1x) • max: collider drifts from visual (87% cells vs 56% at 1x) |
| tide_anchor_chain | land | 16x: no longer walkable (walk 0, jump 0) • max: no longer walkable (walk 0, jump 0) |
| tide_cannon_emplacement | land | 16x: collider drifts from visual (50% cells vs 29% at 1x) • max: collider drifts from visual (50% cells vs 29% at 1x) |
| tide_coral_shelf | land | min: collider drifts from visual (33% cells vs 3% at 1x) |
| tide_glow_anemone | land | 16x: collider drifts from visual (60% cells vs 44% at 1x) • max: collider drifts from visual (60% cells vs 44% at 1x) |
| tide_palm | land | min: crossing surfaces 0.55% • 1x: crossing surfaces 0.55% • 16x: crossing surfaces 0.55% • max: crossing surfaces 0.55% |
| tide_sand_cay | land | min: zfight 0.23% (coplanar) • 1x: zfight 0.23% (coplanar) • 16x: zfight 0.23% (coplanar) • 16x: no longer walkable (walk 0.01, jump 1) • max: zfight 0.23% (coplanar) • max: no longer walkable (walk 0, jump 1) |
| tide_sea_wall | land | min: collider drifts from visual (19% cells vs 4% at 1x) |
| tide_shape_boulder | land | 16x: collider drifts from visual (50% cells vs 37% at 1x) • max: collider drifts from visual (50% cells vs 37% at 1x) |
| tide_shape_bullnose | land | 16x: no longer walkable (walk 0, jump 0) • max: no longer walkable (walk 0, jump 0) |
| tide_shape_pyramid | land | min: collider drifts from visual (14% cells vs 0% at 1x) |
| tide_shape_stairs_wide | land | max: no longer walkable (walk 0, jump 0.998) |
| tide_shape_step_pyramid | land | 16x: no longer walkable (walk 0, jump 0) • max: no longer walkable (walk 0, jump 0) |
| tide_shape_valley | land | 16x: no longer walkable (walk 0, jump 0) • max: no longer walkable (walk 0, jump 0) |
| tide_tide_pool | land | 16x: collider drifts from visual (26% cells vs 11% at 1x) • max: collider drifts from visual (26% cells vs 11% at 1x) |
| tower | land | min: crossing surfaces 0.54% |
| volt_catwalk | land | 16x: collider drifts from visual (93% cells vs 0% at 1x) • max: collider drifts from visual (93% cells vs 0% at 1x) |
| volt_crosswalk_street | land | 1x: zfight 0.66% (coplanar, tie-broken by the engine) • 16x: zfight 2.01% (coplanar, tie-broken by the engine) • max: zfight 2.09% (coplanar, tie-broken by the engine) |
| volt_facade_balcony | land | min: crossing surfaces 1.77% • 1x: zfight 2.00% (coplanar, tie-broken by the engine) • 1x: crossing surfaces 0.94% • 16x: zfight 3.41% (coplanar, tie-broken by the engine) • max: zfight 3.48% (coplanar, tie-broken by the engine) |
| volt_facade_corner | land | min: collider drifts from visual (17% cells vs 1% at 1x) |
| volt_facade_ledge | land | min: crossing surfaces 2.00% • 1x: zfight 2.74% (coplanar, tie-broken by the engine) • 1x: crossing surfaces 0.87% • 16x: zfight 4.70% (coplanar, tie-broken by the engine) • max: zfight 4.84% (coplanar, tie-broken by the engine) |
| volt_facade_window | land | min: crossing surfaces 1.77% • 1x: zfight 2.43% (coplanar, tie-broken by the engine) • 1x: crossing surfaces 0.77% • 16x: zfight 4.16% (coplanar, tie-broken by the engine) • max: zfight 4.25% (coplanar, tie-broken by the engine) |
| volt_lobby_front | land | min: zfight 9.04% (coplanar, tie-broken by the engine) • 1x: zfight 9.05% (coplanar, tie-broken by the engine) • 16x: zfight 9.32% (coplanar, tie-broken by the engine) • max: zfight 9.67% (coplanar, tie-broken by the engine) |
| volt_pipe_run | land | 16x: collider drifts from visual (38% cells vs 8% at 1x) • max: collider drifts from visual (38% cells vs 8% at 1x) |
| volt_rooftop_slab | land | 16x: collider drifts from visual (15% cells vs 1% at 1x) • max: collider drifts from visual (15% cells vs 1% at 1x) |
| volt_shape_boulder | land | 16x: collider drifts from visual (50% cells vs 37% at 1x) • max: collider drifts from visual (50% cells vs 37% at 1x) |
| volt_shape_bullnose | land | 16x: no longer walkable (walk 0, jump 0) • max: no longer walkable (walk 0, jump 0) |
| volt_shape_pyramid | land | min: collider drifts from visual (14% cells vs 0% at 1x) |
| volt_shape_stairs_wide | land | max: no longer walkable (walk 0, jump 0.998) |
| volt_shape_step_pyramid | land | 16x: no longer walkable (walk 0, jump 0) • max: no longer walkable (walk 0, jump 0) |
| volt_shape_valley | land | 16x: no longer walkable (walk 0, jump 0) • max: no longer walkable (walk 0, jump 0) |
| volt_solar_array | land | min: zfight 0.92% (coplanar) • 1x: zfight 0.92% (coplanar) • 16x: zfight 0.92% (coplanar) • 16x: no longer walkable (walk 0, jump 0) • max: zfight 0.92% (coplanar) • max: no longer walkable (walk 0, jump 0) |
| stable_rail_fence | mounts | 16x: collider drifts from visual (100% cells vs 79% at 1x) • max: collider drifts from visual (100% cells vs 79% at 1x) |
| electric_floor | obstacles | max: crossing surfaces 0.94% |
| elem_oil_puddle | obstacles | 16x: zfight 3.78% (near, tie-broken by the engine) • max: zfight 27.97% (near) |
| rising_liquid | obstacles | max: zfight 33.27% (near, tie-broken by the engine) |
| champ_curling_house | sports | 16x: collider drifts from visual (88% cells vs 1% at 1x) • max: collider drifts from visual (88% cells vs 1% at 1x) |
| garage_tyre_wall | vehicles | 16x: collider drifts from visual (82% cells vs 38% at 1x) • max: collider drifts from visual (82% cells vs 38% at 1x) |
| travel_landing_pad | vehicles | 16x: collider drifts from visual (41% cells vs 22% at 1x) • max: collider drifts from visual (41% cells vs 22% at 1x) |
| floating_raft | water | 16x: collider drifts from visual (67% cells vs 20% at 1x) • max: collider drifts from visual (67% cells vs 20% at 1x) |
