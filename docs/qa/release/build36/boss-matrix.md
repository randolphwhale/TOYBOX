# Gravity combat • Build 36

Pip collected 70 Goal Stars, six tokens and two Golden Spoons in simulated play. The matrix keeps the original 98 rows for comparison. Four rows represent two internal pieces tested separately on both surfaces. Neither the younger Boiler Twin nor a Power Node constitutes a full encounter. The remaining 16 rows still lack a win. A dash in a test column means no run.

## How to reproduce

Run the Node scripts in dev/qa from the source root. Redirect each script's standard output to docs/qa/release/build36 using its base name and .log extension. Run python3 dev/qa/report36.py to enforce the pickup checks. The controls read positions, camera angles and combat state. Human readability and balance need separate playtests.

- arena33, clock35 and giants36 use editable Orbit Trials setups and alternate surface variants. The five new courses use a revolver, healing supplies and loose hearts. The scripts verify victory through collection. The new set checks every numbered phase. Mega Mungo uses a two-second strafe cycle. Other new fights use 190 frames at 60 Hz. Several other timings lost.
- replay36 repeats the first winning Build 31 weapon per row. Frostmaul uses the Goal Star drop option. The Emberjaw sphere test shifts jumps ten frames after a run in which Pip died immediately after victory. The Boiler Twins test defeats both brothers before checking their token. Only a pickup's collected flag or completion with the spawned star counts.
- SKIP_FIRST=1 node dev/qa/giants36.mjs stomp_boss_gridlock deliberately waits out the first opening. platform36 checks six landings and then directly changes the support translation and yaw. drops36 checks 18 launched tokens at three update rates. These are targeted fixtures.
- browser36 loads the standalone file offline in headless Chromium and visits all eleven openings. It checks the boss, first-person mode, initial health, HUD clearance and page errors. It does not play through the fights.

| Boss ID | Surface | Carbine | Revolver | Shotgun | Build 33 trial | Build 35 trial | Build 36 reward |
|---|---|---|---|---| --- | --- | --- |
| carni_carousel_cavalry | Cylinder | Pip fell (7 HP) | Time (6 HP) | Pip fell (7 HP) | Star collected | — | Star collected |
| carni_carousel_cavalry | Sphere | Pip fell (5 HP) | Pip fell (5 HP) | Pip fell (5 HP) | Star collected | — | Star collected |
| carni_maestro_metronome | Cylinder | Time (6 HP) | Pip fell (6 HP) | Pip fell (6 HP) | Star collected | — | Star collected |
| carni_maestro_metronome | Sphere | Time (6 HP) | Pip fell (6 HP) | Pip fell (6 HP) | Star collected | — | Star collected |
| carni_ringmaster_overwind | Cylinder | Pip fell (7.5 HP) | Pip fell (12 HP) | Pip fell (18 HP) | — | Star collected | Star collected |
| carni_ringmaster_overwind | Sphere | Pip fell (18 HP) | Pip fell (14 HP) | Pip fell (15 HP) | — | Star collected | Star collected |
| champ_unbeaten_mascot | Cylinder | Pip fell (14 HP) | Pip fell (14 HP) | Pip fell (14 HP) | — | — | — |
| champ_unbeaten_mascot | Sphere | Pip fell (14 HP) | Pip fell (14 HP) | Pip fell (14 HP) | — | — | — |
| cloud_admiral_cumulo | Cylinder | Time (14 HP) | Pip fell (14 HP) | Pip fell (14 HP) | — | — | — |
| cloud_headmaster_nimbostratus | Cylinder | Time (9 HP) | Time (9 HP) | Time (9 HP) | — | — | — |
| cloud_headmaster_nimbostratus | Sphere | Time (9 HP) | Time (9 HP) | Time (9 HP) | — | — | — |
| crumb_head_chef | Cylinder | Time (6 HP) | Pip fell (6 HP) | Pip fell (6 HP) | — | — | — |
| crumb_head_chef | Sphere | Time (6 HP) | Pip fell (6 HP) | Pip fell (6 HP) | — | — | — |
| dune_dune_leviathan | Cylinder | Pip fell (3 HP) | Pip fell (3 HP) | Pip fell (3 HP) | Star collected | — | Star collected |
| dune_dune_leviathan | Sphere | Pip fell (3 HP) | Pip fell (3 HP) | Pip fell (3 HP) | Star collected | — | Star collected |
| dune_pharaoh_solstice | Cylinder | Pip fell (6 HP) | Pip fell (6 HP) | Pip fell (12 HP) | — | — | — |
| dune_pharaoh_solstice | Sphere | Pip fell (6 HP) | Pip fell (6 HP) | Pip fell (12 HP) | — | — | — |
| dune_sphinx_of_riddles | Cylinder | Time (3 HP) | Time (3 HP) | Pip fell (3 HP) | Star collected | — | Star collected |
| dune_sphinx_of_riddles | Sphere | Time (3 HP) | Time (3 HP) | Pip fell (3 HP) | Star collected | — | Star collected |
| dune_sundial_sentinel | Cylinder | Pip fell (3 HP) | Pip fell (3 HP) | Pip fell (3 HP) | Star collected | — | Star collected |
| dune_sundial_sentinel | Sphere | Pip fell (3 HP) | Pip fell (3 HP) | Pip fell (3 HP) | Star collected | — | Star collected |
| gulch_iron_baron | Cylinder | Pip fell (12 HP) | Pip fell (12 HP) | Pip fell (12 HP) | — | — | — |
| gulch_iron_baron | Sphere | Pip fell (12 HP) | Pip fell (12 HP) | Pip fell (12 HP) | — | — | — |
| meadow_boss_strawgantua | Cylinder | Pip fell (22.5 HP) | Pip fell (12 HP) | Pip fell (32 HP) | — | — | Star collected |
| meadow_boss_strawgantua | Sphere | Pip fell (22.5 HP) | Pip fell (24 HP) | Pip fell (25 HP) | — | — | Star collected |
| star_hollow_moon | Cylinder | Pip fell (9 HP) | Time (8 HP) | Pip fell (26 HP) | — | — | Star collected |
| star_hollow_moon | Sphere | Pip fell (18 HP) | Pip fell (8 HP) | Pip fell (19 HP) | — | — | Star collected |
| stomp_boss_gridlock | Cylinder | Pip fell (16 HP) | Pip fell (16 HP) | Pip fell (16 HP) | — | — | Star collected |
| stomp_boss_gridlock | Sphere | Pip fell (16 HP) | Pip fell (16 HP) | Pip fell (16 HP) | — | — | Star collected |
| stomp_boss_mega_mungo | Cylinder | Pip fell (22 HP) | Pip fell (10 HP) | Pip fell (29 HP) | — | — | Star collected |
| stomp_boss_mega_mungo | Sphere | Pip fell (22 HP) | Pip fell (22 HP) | Pip fell (16 HP) | — | — | Star collected |
| stomp_titan_bot_five | Cylinder | Time (20.5 HP) | Time (20 HP) | Pip fell (40 HP) | — | — | — |
| stomp_titan_bot_five | Sphere | Pip fell (28 HP) | Time (20 HP) | Pip fell (40 HP) | — | — | — |
| tide_drowned_dreadnought | Cylinder | Pip fell (24 HP) | Pip fell (12 HP) | Pip fell (33 HP) | — | — | — |
| volt_midnight_express | Cylinder | Pip fell (34 HP) | Pip fell (34 HP) | Pip fell (34 HP) | — | — | Star collected |
| volt_midnight_express | Sphere | Pip fell (34 HP) | Pip fell (34 HP) | Time (34 HP) | — | — | Star collected |
| volt_overlord_mainframe | Cylinder | Pip fell (12 HP) | Pip fell (12 HP) | Pip fell (12 HP) | — | — | — |
| volt_overlord_mainframe | Sphere | Pip fell (12 HP) | Pip fell (8 HP) | Pip fell (12 HP) | — | — | — |
| boss_core | Cylinder | Won | — | — | — | — | Star collected |
| boss_core | Sphere | Won | — | — | — | — | Star collected |
| carni_madame_auguri | Cylinder | Pip fell (3 HP) | Won | Won | — | — | Star collected |
| carni_madame_auguri | Sphere | Pip fell (3 HP) | Won | Won | — | — | Star collected |
| champ_maestro_riposte | Cylinder | Won | — | — | — | — | Star collected |
| champ_maestro_riposte | Sphere | Won | — | — | — | — | Star collected |
| cloud_admiral_cumulo | Sphere | Time (14 HP) | Won | Pip fell (14 HP) | — | — | Star collected |
| cloud_captain_petrel | Cylinder | Pip fell (8 HP) | Pip fell (6 HP) | Won | — | — | Star collected |
| cloud_captain_petrel | Sphere | Pip fell (8 HP) | Won | Pip fell (8 HP) | — | — | Star collected |
| cloud_quartermaster_squall | Cylinder | Pip fell (2.5 HP) | Won | Pip fell (3 HP) | — | — | Star collected |
| cloud_quartermaster_squall | Sphere | Pip fell (1 HP) | Won | Pip fell (5 HP) | — | — | Star collected |
| crumb_fridge_yeti | Cylinder | Won | — | — | — | — | Golden Spoon collected |
| crumb_fridge_yeti | Sphere | Won | — | — | — | — | Golden Spoon collected |
| enemy_boss | Cylinder | Won | — | — | — | — | Star collected |
| enemy_boss | Sphere | Won | — | — | — | — | Star collected |
| enemy_golem | Cylinder | Won | — | — | — | — | Star collected |
| enemy_golem | Sphere | Won | — | — | — | — | Star collected |
| gloom_madame_cobwebb | Cylinder | Won | — | — | — | — | Star collected |
| gloom_madame_cobwebb | Sphere | Won | — | — | — | — | Star collected |
| gloom_the_grandfather | Cylinder | Won | — | — | — | — | Star collected |
| gloom_the_grandfather | Sphere | Won | — | — | — | — | Star collected |
| gulch_boiler_twin_b | Cylinder | Won | — | — | — | — | Hidden component |
| gulch_boiler_twin_b | Sphere | Won | — | — | — | — | Hidden component |
| gulch_boiler_twins | Cylinder | Won | — | — | — | — | Token collected |
| gulch_boiler_twins | Sphere | Won | — | — | — | — | Token collected |
| gulch_inspector_gage | Cylinder | Won | — | — | — | — | Star collected |
| gulch_inspector_gage | Sphere | Won | — | — | — | — | Star collected |
| gulch_overland_juggernaut | Cylinder | Won | — | — | — | — | Star collected |
| gulch_overland_juggernaut | Sphere | Won | — | — | — | — | Star collected |
| meadow_boss_bumblemum | Cylinder | Won | — | — | — | — | Star collected |
| meadow_boss_bumblemum | Sphere | Won | — | — | — | — | Star collected |
| meadow_boss_rootsnap | Cylinder | Won | — | — | — | — | Star collected |
| meadow_boss_rootsnap | Sphere | Won | — | — | — | — | Star collected |
| meadow_boss_wobbleton | Cylinder | Won | — | — | — | — | Star collected |
| meadow_boss_wobbleton | Sphere | Won | — | — | — | — | Star collected |
| realm_gatewarden_brannoc | Cylinder | Won | — | — | — | — | Star collected |
| realm_gatewarden_brannoc | Sphere | Won | — | — | — | — | Star collected |
| realm_hollow_king | Cylinder | Won | — | — | — | — | Star collected |
| realm_hollow_king | Sphere | Won | — | — | — | — | Star collected |
| realm_ser_cinder | Cylinder | Won | — | — | — | — | Token collected |
| realm_ser_cinder | Sphere | Won | — | — | — | — | Token collected |
| realm_vault_mimic | Cylinder | Won | — | — | — | — | Star collected |
| realm_vault_mimic | Sphere | Won | — | — | — | — | Star collected |
| realm_wyrm_emberjaw | Cylinder | Won | — | — | — | — | Star collected |
| realm_wyrm_emberjaw | Sphere | Won | — | — | — | — | Star collected |
| star_warden_halo | Cylinder | Won | — | — | — | — | Star collected |
| star_warden_halo | Sphere | Won | — | — | — | — | Star collected |
| stomp_boss_minim | Cylinder | Won | — | — | — | — | Star collected |
| stomp_boss_minim | Sphere | Won | — | — | — | — | Star collected |
| stomp_crank_walker | Cylinder | Won | — | — | — | — | Star collected |
| stomp_crank_walker | Sphere | Won | — | — | — | — | Star collected |
| tide_bosun_barnaby | Cylinder | Won | — | — | — | — | Star collected |
| tide_bosun_barnaby | Sphere | Won | — | — | — | — | Star collected |
| tide_drowned_dreadnought | Sphere | Pip fell (22.5 HP) | Pip fell (12 HP) | Won | — | — | Star collected |
| volt_dj_overdrive | Cylinder | Won | — | — | — | — | Star collected |
| volt_dj_overdrive | Sphere | Won | — | — | — | — | Star collected |
| volt_mecha_bouncer | Cylinder | Won | — | — | — | — | Token collected |
| volt_mecha_bouncer | Sphere | Won | — | — | — | — | Token collected |
| volt_power_node | Cylinder | Won | — | — | — | — | Hidden component |
| volt_power_node | Sphere | Won | — | — | — | — | Hidden component |
