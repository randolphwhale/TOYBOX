# Gravity combat • Build 33

70 of 98 combinations have a recorded win across builds. 34 of 49 bosses have wins on both surfaces. The first three weapon columns reproduce the Build 31 results. The last column records ten additional wins in purpose-built arenas in Build 33. A dash means no attempt in that column.

Run node dev/qa/arena33.mjs from the project root. Each fight gets a fresh world and up to 5,500 ticks at 60 Hz, followed by up to 400 ticks to reach the reward. The script reads positions and enemy state, supplies movement, aim, jump, action and attack inputs and checks level completion. Five courses come from the serialized template, five use alternate surfaces. The clock, signals, weapons and supply pickups are part of those setups. A win is evidence for this configuration only. The script can read the Sphinx answer and exact beat timing. It cannot establish whether a person can see the clues, understand them or react in time.

| Boss ID | Surface | Carbine | Revolver | Shotgun | Build 33 trial |
|---|---|---|---|---| --- |
| carni_carousel_cavalry | Cylinder | Pip fell (7 HP) | Time (6 HP) | Pip fell (7 HP) | Star collected |
| carni_carousel_cavalry | Sphere | Pip fell (5 HP) | Pip fell (5 HP) | Pip fell (5 HP) | Star collected |
| carni_maestro_metronome | Cylinder | Time (6 HP) | Pip fell (6 HP) | Pip fell (6 HP) | Star collected |
| carni_maestro_metronome | Sphere | Time (6 HP) | Pip fell (6 HP) | Pip fell (6 HP) | Star collected |
| carni_ringmaster_overwind | Cylinder | Pip fell (7.5 HP) | Pip fell (12 HP) | Pip fell (18 HP) | — |
| carni_ringmaster_overwind | Sphere | Pip fell (18 HP) | Pip fell (14 HP) | Pip fell (15 HP) | — |
| champ_unbeaten_mascot | Cylinder | Pip fell (14 HP) | Pip fell (14 HP) | Pip fell (14 HP) | — |
| champ_unbeaten_mascot | Sphere | Pip fell (14 HP) | Pip fell (14 HP) | Pip fell (14 HP) | — |
| cloud_admiral_cumulo | Cylinder | Time (14 HP) | Pip fell (14 HP) | Pip fell (14 HP) | — |
| cloud_headmaster_nimbostratus | Cylinder | Time (9 HP) | Time (9 HP) | Time (9 HP) | — |
| cloud_headmaster_nimbostratus | Sphere | Time (9 HP) | Time (9 HP) | Time (9 HP) | — |
| crumb_head_chef | Cylinder | Time (6 HP) | Pip fell (6 HP) | Pip fell (6 HP) | — |
| crumb_head_chef | Sphere | Time (6 HP) | Pip fell (6 HP) | Pip fell (6 HP) | — |
| dune_dune_leviathan | Cylinder | Pip fell (3 HP) | Pip fell (3 HP) | Pip fell (3 HP) | Star collected |
| dune_dune_leviathan | Sphere | Pip fell (3 HP) | Pip fell (3 HP) | Pip fell (3 HP) | Star collected |
| dune_pharaoh_solstice | Cylinder | Pip fell (6 HP) | Pip fell (6 HP) | Pip fell (12 HP) | — |
| dune_pharaoh_solstice | Sphere | Pip fell (6 HP) | Pip fell (6 HP) | Pip fell (12 HP) | — |
| dune_sphinx_of_riddles | Cylinder | Time (3 HP) | Time (3 HP) | Pip fell (3 HP) | Star collected |
| dune_sphinx_of_riddles | Sphere | Time (3 HP) | Time (3 HP) | Pip fell (3 HP) | Star collected |
| dune_sundial_sentinel | Cylinder | Pip fell (3 HP) | Pip fell (3 HP) | Pip fell (3 HP) | Star collected |
| dune_sundial_sentinel | Sphere | Pip fell (3 HP) | Pip fell (3 HP) | Pip fell (3 HP) | Star collected |
| gulch_iron_baron | Cylinder | Pip fell (12 HP) | Pip fell (12 HP) | Pip fell (12 HP) | — |
| gulch_iron_baron | Sphere | Pip fell (12 HP) | Pip fell (12 HP) | Pip fell (12 HP) | — |
| meadow_boss_strawgantua | Cylinder | Pip fell (22.5 HP) | Pip fell (12 HP) | Pip fell (32 HP) | — |
| meadow_boss_strawgantua | Sphere | Pip fell (22.5 HP) | Pip fell (24 HP) | Pip fell (25 HP) | — |
| star_hollow_moon | Cylinder | Pip fell (9 HP) | Time (8 HP) | Pip fell (26 HP) | — |
| star_hollow_moon | Sphere | Pip fell (18 HP) | Pip fell (8 HP) | Pip fell (19 HP) | — |
| stomp_boss_gridlock | Cylinder | Pip fell (16 HP) | Pip fell (16 HP) | Pip fell (16 HP) | — |
| stomp_boss_gridlock | Sphere | Pip fell (16 HP) | Pip fell (16 HP) | Pip fell (16 HP) | — |
| stomp_boss_mega_mungo | Cylinder | Pip fell (22 HP) | Pip fell (10 HP) | Pip fell (29 HP) | — |
| stomp_boss_mega_mungo | Sphere | Pip fell (22 HP) | Pip fell (22 HP) | Pip fell (16 HP) | — |
| stomp_titan_bot_five | Cylinder | Time (20.5 HP) | Time (20 HP) | Pip fell (40 HP) | — |
| stomp_titan_bot_five | Sphere | Pip fell (28 HP) | Time (20 HP) | Pip fell (40 HP) | — |
| tide_drowned_dreadnought | Cylinder | Pip fell (24 HP) | Pip fell (12 HP) | Pip fell (33 HP) | — |
| volt_midnight_express | Cylinder | Pip fell (34 HP) | Pip fell (34 HP) | Pip fell (34 HP) | — |
| volt_midnight_express | Sphere | Pip fell (34 HP) | Pip fell (34 HP) | Time (34 HP) | — |
| volt_overlord_mainframe | Cylinder | Pip fell (12 HP) | Pip fell (12 HP) | Pip fell (12 HP) | — |
| volt_overlord_mainframe | Sphere | Pip fell (12 HP) | Pip fell (8 HP) | Pip fell (12 HP) | — |
| boss_core | Cylinder | Won | — | — | — |
| boss_core | Sphere | Won | — | — | — |
| carni_madame_auguri | Cylinder | Pip fell (3 HP) | Won | Won | — |
| carni_madame_auguri | Sphere | Pip fell (3 HP) | Won | Won | — |
| champ_maestro_riposte | Cylinder | Won | — | — | — |
| champ_maestro_riposte | Sphere | Won | — | — | — |
| cloud_admiral_cumulo | Sphere | Time (14 HP) | Won | Pip fell (14 HP) | — |
| cloud_captain_petrel | Cylinder | Pip fell (8 HP) | Pip fell (6 HP) | Won | — |
| cloud_captain_petrel | Sphere | Pip fell (8 HP) | Won | Pip fell (8 HP) | — |
| cloud_quartermaster_squall | Cylinder | Pip fell (2.5 HP) | Won | Pip fell (3 HP) | — |
| cloud_quartermaster_squall | Sphere | Pip fell (1 HP) | Won | Pip fell (5 HP) | — |
| crumb_fridge_yeti | Cylinder | Won | — | — | — |
| crumb_fridge_yeti | Sphere | Won | — | — | — |
| enemy_boss | Cylinder | Won | — | — | — |
| enemy_boss | Sphere | Won | — | — | — |
| enemy_golem | Cylinder | Won | — | — | — |
| enemy_golem | Sphere | Won | — | — | — |
| gloom_madame_cobwebb | Cylinder | Won | — | — | — |
| gloom_madame_cobwebb | Sphere | Won | — | — | — |
| gloom_the_grandfather | Cylinder | Won | — | — | — |
| gloom_the_grandfather | Sphere | Won | — | — | — |
| gulch_boiler_twin_b | Cylinder | Won | — | — | — |
| gulch_boiler_twin_b | Sphere | Won | — | — | — |
| gulch_boiler_twins | Cylinder | Won | — | — | — |
| gulch_boiler_twins | Sphere | Won | — | — | — |
| gulch_inspector_gage | Cylinder | Won | — | — | — |
| gulch_inspector_gage | Sphere | Won | — | — | — |
| gulch_overland_juggernaut | Cylinder | Won | — | — | — |
| gulch_overland_juggernaut | Sphere | Won | — | — | — |
| meadow_boss_bumblemum | Cylinder | Won | — | — | — |
| meadow_boss_bumblemum | Sphere | Won | — | — | — |
| meadow_boss_rootsnap | Cylinder | Won | — | — | — |
| meadow_boss_rootsnap | Sphere | Won | — | — | — |
| meadow_boss_wobbleton | Cylinder | Won | — | — | — |
| meadow_boss_wobbleton | Sphere | Won | — | — | — |
| realm_gatewarden_brannoc | Cylinder | Won | — | — | — |
| realm_gatewarden_brannoc | Sphere | Won | — | — | — |
| realm_hollow_king | Cylinder | Won | — | — | — |
| realm_hollow_king | Sphere | Won | — | — | — |
| realm_ser_cinder | Cylinder | Won | — | — | — |
| realm_ser_cinder | Sphere | Won | — | — | — |
| realm_vault_mimic | Cylinder | Won | — | — | — |
| realm_vault_mimic | Sphere | Won | — | — | — |
| realm_wyrm_emberjaw | Cylinder | Won | — | — | — |
| realm_wyrm_emberjaw | Sphere | Won | — | — | — |
| star_warden_halo | Cylinder | Won | — | — | — |
| star_warden_halo | Sphere | Won | — | — | — |
| stomp_boss_minim | Cylinder | Won | — | — | — |
| stomp_boss_minim | Sphere | Won | — | — | — |
| stomp_crank_walker | Cylinder | Won | — | — | — |
| stomp_crank_walker | Sphere | Won | — | — | — |
| tide_bosun_barnaby | Cylinder | Won | — | — | — |
| tide_bosun_barnaby | Sphere | Won | — | — | — |
| tide_drowned_dreadnought | Sphere | Pip fell (22.5 HP) | Pip fell (12 HP) | Won | — |
| volt_dj_overdrive | Cylinder | Won | — | — | — |
| volt_dj_overdrive | Sphere | Won | — | — | — |
| volt_mecha_bouncer | Cylinder | Won | — | — | — |
| volt_mecha_bouncer | Sphere | Won | — | — | — |
| volt_power_node | Cylinder | Won | — | — | — |
| volt_power_node | Sphere | Won | — | — | — |
