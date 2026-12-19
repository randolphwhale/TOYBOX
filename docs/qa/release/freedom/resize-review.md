# Build 15 resize review

The 418 previously flagged definitions produced 1,516 builds. None failed construction. 204 had no flags in this pass. Another 214 require visual or mechanical review. Checks overlap and cannot certify game feel.

The smallest pyramids had a false discrepancy because the scan discarded the bottom centimetre of visible slopes at all scales. The comparison now uses relative height with a numerical tolerance. The walk test samples more densely on very long staircases to catch the first tread. This means a cleared flag may reflect improved measurement, a model fix or both. The scan includes the new spinner geometry before its last material layer adjustment.

| Piece | Scaling | Result | Editor review |
|---|---|---|---|
| Villager (`home_villager`) | uniform | min: crossing surfaces 0.76% · 1x: crossing surfaces 0.76% · 16x: crossing surfaces 0.76% · max: crossing surfaces 0.76% | Check feel, visual clarity and rider contact |
| Mini-Golf Loop Ramp (`champ_minigolf_loop`) | xyz | 16x: no longer walkable (walk 0.225, jump 0.225) · max: no longer walkable (walk 0.225, jump 0.225) | Which behaviour or appearance choices could be exposed? |
| Gym Trampoline (`champ_trampoline`) | uniform | 16x: collider drifts from visual (29% cells vs 15% at 1x) · 16x: no longer walkable (walk 0, jump 0) · max: collider drifts from visual (29% cells vs 15% at 1x) · max: no longer walkable (walk 0, jump 0) | Which behaviour or appearance choices could be exposed? |
| Conveyor Belt (`conveyor`) | xz | 16x: crossing surfaces 0.44% · max: crossing surfaces 3.11% | Can builders change count, spacing and arrangement? |
| Quicksand (`dune_quicksand`) | xz | max: zfight 0.73% (near) | Check feel, visual clarity and rider contact |
| Sand River (`dune_sand_river`) | xz | 1x: crossing surfaces 0.32% | Check feel, visual clarity and rider contact |
| Obsidian Spike Floor (`dune_spike_floor`) | xz | max: zfight 5.14% (near, tie-broken by the engine) | Can the penalty, warning and recovery be tuned? |
| Elevator (`elevator`) | xz | 16x: crossing surfaces 1.43% · max: crossing surfaces 1.58% | Check feel, visual clarity and rider contact |
| Fog Machine (`fog_machine`) | uniform | 16x: collider drifts from visual (98% cells vs 20% at 1x) · max: collider drifts from visual (98% cells vs 20% at 1x) | Check feel, visual clarity and rider contact |
| Moving Platform (`moving_platform`) | xz | 16x: crossing surfaces 0.92% · max: crossing surfaces 0.94% | Check feel, visual clarity and rider contact |
| Spinner Platform (`rotating_platform`) | xz | max: zfight 0.65% (near) · max: crossing surfaces 1.42% | Check feel, visual clarity and rider contact |
| Signal Platform (`signal_platform`) | xz | 16x: crossing surfaces 0.92% · max: crossing surfaces 0.99% | Check feel, visual clarity and rider contact |
| Snow Machine (`snow_machine`) | uniform | 16x: collider drifts from visual (83% cells vs 42% at 1x) · max: collider drifts from visual (83% cells vs 42% at 1x) | Check feel, visual clarity and rider contact |
| Bramble Patch (`suit_bramble`) | xyz | 16x: crossing surfaces 0.29% · 16x: collider drifts from visual (31% cells vs 1% at 1x) · max: crossing surfaces 0.29% · max: collider drifts from visual (31% cells vs 1% at 1x) | Which behaviour or appearance choices could be exposed? / Can the penalty, warning and recovery be tuned? |
| Cling Ceiling (`suit_cling_ceiling`) | xz | max: crossing surfaces 0.46% | Which behaviour or appearance choices could be exposed? |
| Soil Bed (`suit_soil_bed`) | xz | max: zfight 22.96% (near) | Which behaviour or appearance choices could be exposed? / Can builders change count, spacing and arrangement? |
| Bubble Column (`tide_bubble_column`) | xyz | 16x: collider drifts from visual (62% cells vs 27% at 1x) · max: collider drifts from visual (62% cells vs 27% at 1x) | Check feel, visual clarity and rider contact |
| Elevator Pod (`volt_elevator_pod`) | xz | 16x: crossing surfaces 0.58% · max: crossing surfaces 0.59% | Check feel, visual clarity and rider contact |
| The Carousel Cavalry (`carni_carousel_cavalry`) | uniform | min: crossing surfaces 0.41% · 1x: crossing surfaces 0.41% · 16x: crossing surfaces 0.41% · max: crossing surfaces 0.41% | Check feel, visual clarity and rider contact |
| The Grand Champion (`champ_grand_champion`) | uniform | min: crossing surfaces 0.25% · 1x: crossing surfaces 0.25% · 16x: crossing surfaces 0.25% · max: crossing surfaces 0.25% | Which behaviour or appearance choices could be exposed? / What actions break it and can it reset? |
| Headmaster Nimbostratus (`cloud_headmaster_nimbostratus`) | uniform | min: crossing surfaces 0.55% · 1x: crossing surfaces 0.55% · 16x: crossing surfaces 0.55% · max: crossing surfaces 0.55% | Can the penalty, warning and recovery be tuned? |
| Fridge Yeti (`crumb_fridge_yeti`) | uniform | min: crossing surfaces 0.81% · 1x: crossing surfaces 0.81% · 16x: crossing surfaces 0.81% · max: crossing surfaces 0.81% | Can the penalty, warning and recovery be tuned? |
| Pharaoh Solstice (`dune_pharaoh_solstice`) | uniform | min: crossing surfaces 4.67% · 1x: crossing surfaces 4.67% · 16x: crossing surfaces 4.69% · max: crossing surfaces 4.65% | Can builders change count, spacing and arrangement? |
| Empress Kirigami (boss) (`fold_empress_kirigami`) | uniform | min: zfight 3.09% (coplanar) · min: crossing surfaces 18.11% · 1x: zfight 3.07% (coplanar) · 1x: crossing surfaces 11.01% · 16x: zfight 3.03% (coplanar) · 16x: crossing surfaces 11.65% · max: zfight 3.12% (coplanar) · max: crossing surfaces 24.57% | Can builders change count, spacing and arrangement? |
| Wyrm Emberjaw (Boss) (`realm_wyrm_emberjaw`) | uniform | min: crossing surfaces 0.45% · 1x: crossing surfaces 0.45% · 16x: crossing surfaces 0.45% · max: crossing surfaces 0.45% | Can the penalty, warning and recovery be tuned? |
| Brine Bess (mini-boss) (`tide_brine_bess`) | uniform | min: crossing surfaces 0.21% · 1x: crossing surfaces 0.22% · 16x: crossing surfaces 0.22% · max: crossing surfaces 0.22% | Check feel, visual clarity and rider contact |
| Maelstrom Kraken (boss) (`tide_maelstrom_kraken`) | uniform | min: crossing surfaces 0.27% · 1x: crossing surfaces 0.27% · 16x: crossing surfaces 0.27% · max: crossing surfaces 0.28% | Can the penalty, warning and recovery be tuned? / Can identity and interaction be selected? |
| Pumpkin Counter (`home_f_autumn_pumpkin`) | uniform | max: collider drifts from visual (100% cells vs 78% at 1x) | Check feel, visual clarity and rider contact |
| Ball Pit (`home_f_base_ball_pit`) | uniform | min: crossing surfaces 0.64% · 1x: crossing surfaces 0.64% · max: crossing surfaces 0.64% | Check feel, visual clarity and rider contact |
| Bathtub (`home_f_base_bathtub`) | uniform | max: collider drifts from visual (100% cells vs 18% at 1x) | Check feel, visual clarity and rider contact |
| Garden Bench (`home_f_base_garden_bench`) | uniform | max: collider drifts from visual (80% cells vs 20% at 1x) | Check feel, visual clarity and rider contact |
| Globe (`home_f_base_globe`) | uniform | max: collider drifts from visual (100% cells vs 59% at 1x) | Check feel, visual clarity and rider contact |
| Hedge (`home_f_base_hedge`) | uniform | max: collider drifts from visual (44% cells vs 29% at 1x) | Check feel, visual clarity and rider contact |
| Laundry Basket (`home_f_base_laundry`) | uniform | max: collider drifts from visual (61% cells vs 25% at 1x) | Check feel, visual clarity and rider contact |
| Mailbox (`home_f_base_mailbox`) | uniform | max: collider drifts from visual (44% cells vs 30% at 1x) | Check feel, visual clarity and rider contact |
| Writing Desk (`home_f_base_plain_desk`) | uniform | min: crossing surfaces 0.31% · 1x: crossing surfaces 0.31% · max: crossing surfaces 0.31% | Check feel, visual clarity and rider contact |
| Sandbox (`home_f_base_sandbox`) | uniform | max: collider drifts from visual (86% cells vs 14% at 1x) | Check feel, visual clarity and rider contact |
| Scarecrow (`home_f_base_scarecrow`) | uniform | min: crossing surfaces 1.29% · 1x: crossing surfaces 1.29% · max: crossing surfaces 1.29% · max: collider drifts from visual (70% cells vs 56% at 1x) | Can builders change count, spacing and arrangement? |
| Stool (`home_f_base_stool`) | uniform | max: collider drifts from visual (75% cells vs 19% at 1x) | Check feel, visual clarity and rider contact |
| Brass Gramophone (`home_f_brass_music`) | uniform | max: collider drifts from visual (69% cells vs 55% at 1x) | Check feel, visual clarity and rider contact |
| Hammock (`home_f_cabin_hammock`) | uniform | min: crossing surfaces 0.76% · 1x: crossing surfaces 0.76% · max: crossing surfaces 0.76% | Check feel, visual clarity and rider contact |
| Driftwood Squeezebox (`home_f_cabin_music`) | uniform | max: collider drifts from visual (100% cells vs 29% at 1x) | Check feel, visual clarity and rider contact |
| Driftwood Kelp Jar (`home_f_cabin_plant`) | uniform | max: collider drifts from visual (100% cells vs 63% at 1x) | Check feel, visual clarity and rider contact |
| Cloud Bed (`home_f_cadet_cloudbed`) | uniform | max: collider drifts from visual (100% cells vs 81% at 1x) | Can builders change count, spacing and arrangement? |
| Cadet Air Fern (`home_f_cadet_plant`) | uniform | min: 21756 tris · 1x: 21756 tris | Check feel, visual clarity and rider contact |
| Canopy Desk (`home_f_canopy_desk`) | uniform | min: crossing surfaces 0.31% · 1x: crossing surfaces 0.31% · max: crossing surfaces 0.31% | Check feel, visual clarity and rider contact |
| Canopy Giant Fern (`home_f_canopy_plant`) | uniform | min: 21756 tris · 1x: 21756 tris | Check feel, visual clarity and rider contact |
| Canopy Stone Hearth (`home_f_canopy_stove`) | uniform | max: collider drifts from visual (100% cells vs 27% at 1x) | Check feel, visual clarity and rider contact |
| Pine Frosted Fir (`home_f_chalet_plant`) | uniform | max: collider drifts from visual (98% cells vs 81% at 1x) | Check feel, visual clarity and rider contact |
| Pine Woodburner (`home_f_chalet_stove`) | uniform | max: collider drifts from visual (100% cells vs 27% at 1x) | Can the penalty, warning and recovery be tuned? |
| Beehive Box (`home_f_clover_beehive`) | uniform | max: collider drifts from visual (87% cells vs 43% at 1x) | Can builders change count, spacing and arrangement? |
| Clover Desk (`home_f_clover_desk`) | uniform | min: crossing surfaces 0.60% · 1x: crossing surfaces 0.60% · max: crossing surfaces 0.60% | Check feel, visual clarity and rider contact |
| Pennant Stadium Radio (`home_f_club_music`) | uniform | max: collider drifts from visual (83% cells vs 19% at 1x) | Check feel, visual clarity and rider contact |
| Ember Great Hearth (`home_f_ember_stove`) | uniform | max: collider drifts from visual (100% cells vs 27% at 1x) | Check feel, visual clarity and rider contact |
| Cat Nest (`home_f_everyday_cat_pet`) | uniform | min: crossing surfaces 0.49% · 1x: crossing surfaces 0.49% · max: crossing surfaces 0.49% | Can identity and interaction be selected? |
| Puppy Basket (`home_f_everyday_dog_pet`) | uniform | min: crossing surfaces 0.49% · 1x: crossing surfaces 0.49% · max: crossing surfaces 0.49% | Can identity and interaction be selected? |
| Bat-Wing Rug (`home_f_gloom_bat_rug`) | uniform | min: crossing surfaces 2.24% · 1x: crossing surfaces 2.24% · max: crossing surfaces 2.24% | Check feel, visual clarity and rider contact |
| Bubbling Cauldron (`home_f_manor_cauldron`) | uniform | max: collider drifts from visual (97% cells vs 74% at 1x) | Check feel, visual clarity and rider contact |
| Watching Portrait (`home_f_manor_portrait`) | uniform | min: crossing surfaces 0.30% · 1x: crossing surfaces 0.30% · max: crossing surfaces 0.30% | Can identity and interaction be selected? |
| Ladybird Keepsake (`home_f_spring_bug_tiny`) | uniform | max: collider drifts from visual (97% cells vs 83% at 1x) | Check feel, visual clarity and rider contact |
| Dewdrop Keepsake (`home_f_spring_drop_tiny`) | uniform | max: collider drifts from visual (97% cells vs 83% at 1x) | Check feel, visual clarity and rider contact |
| Seedling Keepsake (`home_f_spring_sprout_tiny`) | uniform | max: collider drifts from visual (100% cells vs 83% at 1x) | Check feel, visual clarity and rider contact |
| Kaiju Plush (`home_f_stomp_kaiju_plush`) | uniform | min: crossing surfaces 0.67% · 1x: crossing surfaces 0.67% · max: crossing surfaces 0.67% · max: collider drifts from visual (95% cells vs 63% at 1x) | Can the penalty, warning and recovery be tuned? |
| Sunscript Desk (`home_f_suite_desk`) | uniform | min: crossing surfaces 0.42% · 1x: crossing surfaces 0.42% · max: crossing surfaces 0.42% | Check feel, visual clarity and rider contact |
| Sunscript Sand Harp (`home_f_suite_music`) | uniform | max: collider drifts from visual (92% cells vs 78% at 1x) | Check feel, visual clarity and rider contact |
| Sunscript Date Palm Pot (`home_f_suite_plant`) | uniform | max: collider drifts from visual (100% cells vs 58% at 1x) | Check feel, visual clarity and rider contact |
| Melon Music Box (`home_f_summer_melon_toy`) | uniform | max: collider drifts from visual (100% cells vs 81% at 1x) | Check feel, visual clarity and rider contact |
| Toytown Street Lamp (`home_f_tinytown_lamp`) | uniform | max: collider drifts from visual (90% cells vs 66% at 1x) | Which activation methods can the maker choose? |
| Toytown Boombox (`home_f_tinytown_music`) | uniform | max: collider drifts from visual (83% cells vs 18% at 1x) | Check feel, visual clarity and rider contact |
| Robot Butler (`home_f_tinytown_robot`) | uniform | max: collider drifts from visual (85% cells vs 66% at 1x) | Check feel, visual clarity and rider contact |
| Bread Display (`home_f_village_loaf`) | uniform | max: collider drifts from visual (100% cells vs 74% at 1x) | Check feel, visual clarity and rider contact |
| Pie Counter (`home_f_village_pie`) | uniform | max: collider drifts from visual (100% cells vs 78% at 1x) | Check feel, visual clarity and rider contact |
| Mailbox (`home_mailbox`) | uniform | 16x: collider drifts from visual (94% cells vs 36% at 1x) · max: collider drifts from visual (94% cells vs 36% at 1x) | Which behaviour or appearance choices could be exposed? / Can identity and interaction be selected? |
| Noticeboard (`home_noticeboard`) | uniform | 16x: collider drifts from visual (100% cells vs 86% at 1x) · max: collider drifts from visual (100% cells vs 86% at 1x) | Can builders change count, spacing and arrangement? / Can identity and interaction be selected? |
| Old Bone Pile (`satchel_node_bone`) | uniform | 16x: collider drifts from visual (67% cells vs 27% at 1x) · max: collider drifts from visual (67% cells vs 27% at 1x) | Can builders change count, spacing and arrangement? / Can timing, direction and pauses be set? |
| Geode (`satchel_node_gem`) | uniform | 16x: collider drifts from visual (93% cells vs 60% at 1x) · max: collider drifts from visual (93% cells vs 60% at 1x) | Can builders change count, spacing and arrangement? / Can the maker adjust the clue or disguise? / Can timing, direction and pauses be set? |
| Goo Puddle (`satchel_node_goo`) | uniform | 16x: collider drifts from visual (80% cells vs 24% at 1x) · max: collider drifts from visual (80% cells vs 24% at 1x) | Can builders change count, spacing and arrangement? / Can timing, direction and pauses be set? |
| Clam Bed (`satchel_node_shell`) | uniform | 16x: collider drifts from visual (89% cells vs 35% at 1x) · max: collider drifts from visual (89% cells vs 35% at 1x) | Can builders change count, spacing and arrangement? / Can timing, direction and pauses be set? |
| Sticker Book (`sticker_book`) | uniform | 16x: collider drifts from visual (58% cells vs 42% at 1x) · max: collider drifts from visual (58% cells vs 42% at 1x) | Can builders change count, spacing and arrangement? |
| Banner (`banner`) | uniform | 16x: crossing surfaces 0.96% · max: crossing surfaces 0.21% | Check feel, visual clarity and rider contact |
| Fairground Boardwalk (`carni_boardwalk`) | xyz | 16x: collider drifts from visual (14% cells vs 0% at 1x) · max: collider drifts from visual (14% cells vs 0% at 1x) | Which behaviour or appearance choices could be exposed? |
| Coaster Hump (`carni_coaster_hill`) | xyz | max: no longer walkable (walk 0, jump 1) | Which behaviour or appearance choices could be exposed? |
| Bouncy Tent Roof (`carni_tent_roof`) | uniform | 16x: collider drifts from visual (100% cells vs 1% at 1x) · max: collider drifts from visual (100% cells vs 1% at 1x) | Which behaviour or appearance choices could be exposed? |
| Big Top Tier Seating (`carni_tier_seating`) | uniform | 16x: no longer walkable (walk 0, jump 0) · max: no longer walkable (walk 0, jump 0) | Which behaviour or appearance choices could be exposed? / Can builders change count, spacing and arrangement? |
| Bleachers (`champ_bleachers`) | xyz | min: 35868 tris · 1x: 35868 tris | Which behaviour or appearance choices could be exposed? / Can builders change count, spacing and arrangement? |
| Clay Court (`champ_clay_court`) | xyz | 16x: collider drifts from visual (13% cells vs 0% at 1x) · max: collider drifts from visual (13% cells vs 0% at 1x) | Which behaviour or appearance choices could be exposed? |
| Foam Pit (`champ_foam_pit`) | xyz | 16x: collider drifts from visual (54% cells vs 13% at 1x) · 16x: no longer walkable (walk 0, jump 0) · max: collider drifts from visual (54% cells vs 13% at 1x) · max: no longer walkable (walk 0, jump 0) | Which behaviour or appearance choices could be exposed? |
| Half-Pipe (`champ_half_pipe`) | xyz | min: crossing surfaces 0.52% · 1x: crossing surfaces 0.52% · 16x: crossing surfaces 0.52% · max: crossing surfaces 0.52% | Which behaviour or appearance choices could be exposed? |
| Pool Lane (`champ_pool_lane`) | xyz | min: 22312 tris · 1x: 22312 tris · 16x: 22312 tris | Which behaviour or appearance choices could be exposed? |
| Cargo Net Climb (`champ_rope_net`) | xyz | max: no longer walkable (walk 0, jump 0.997) | Which behaviour or appearance choices could be exposed? |
| Ski Ramp (`champ_ski_ramp`) | xyz | max: no longer walkable (walk 0, jump 0.999) | Which behaviour or appearance choices could be exposed? |
| Tyre Run (`champ_tyre_run`) | xyz | 16x: collider drifts from visual (90% cells vs 55% at 1x) · max: collider drifts from visual (90% cells vs 55% at 1x) | Which behaviour or appearance choices could be exposed? / Can builders change count, spacing and arrangement? |
| Academy Tower (`cloud_academy_tower`) | xyz | min: crossing surfaces 0.23% · 1x: crossing surfaces 0.23% · 16x: crossing surfaces 0.23% · max: crossing surfaces 0.30% | Which behaviour or appearance choices could be exposed? |
| Cloud Floor (`cloud_cloud_floor`) | xyz | min: crossing surfaces 7.23% · 1x: crossing surfaces 7.23% · 16x: crossing surfaces 7.23% · max: crossing surfaces 7.24% | Which behaviour or appearance choices could be exposed? |
| Cloud Puff (`cloud_cloud_puff`) | xyz | 16x: collider drifts from visual (62% cells vs 28% at 1x) · max: collider drifts from visual (62% cells vs 28% at 1x) | Which behaviour or appearance choices could be exposed? |
| Cloud Shelf (`cloud_cloud_shelf`) | xyz | min: crossing surfaces 4.02% · 1x: crossing surfaces 4.02% · 16x: crossing surfaces 4.02% · 16x: collider drifts from visual (61% cells vs 29% at 1x) · max: crossing surfaces 4.02% · max: collider drifts from visual (61% cells vs 29% at 1x) | Which behaviour or appearance choices could be exposed? |
| Cloud Steps (`cloud_cloud_stairs`) | xyz | min: crossing surfaces 0.50% · 1x: crossing surfaces 0.50% | Which behaviour or appearance choices could be exposed? / Can builders change count, spacing and arrangement? |
| Cloud (`cloud_platform`) | xyz | 16x: collider drifts from visual (85% cells vs 4% at 1x) · max: collider drifts from visual (35% cells vs 4% at 1x) | Which behaviour or appearance choices could be exposed? |
| Spiral Stair (`cloud_shape_spiral_stair`) | uniform | 16x: 21398 tris · max: 65618 tris | Can builders change count, spacing and arrangement? |
| Bread Loaf Hill (`crumb_bread_loaf`) | xyz | max: no longer walkable (walk 0, jump 0.003) | Which behaviour or appearance choices could be exposed? |
| Three-Tier Cake (`crumb_cake_tiers`) | uniform | min: 29416 tris · 1x: 29416 tris · 16x: 29416 tris | Which behaviour or appearance choices could be exposed? |
| Cereal Ring (`crumb_cereal_ring`) | uniform | 16x: collider drifts from visual (70% cells vs 34% at 1x) · max: collider drifts from visual (70% cells vs 34% at 1x) | Which behaviour or appearance choices could be exposed? |
| Cookie Spiral Stair (`crumb_cookie_spiral`) | uniform | 16x: no longer walkable (walk 0, jump 0) · max: no longer walkable (walk 0, jump 0) | Which behaviour or appearance choices could be exposed? |
| Licorice Curve (`crumb_licorice_curve`) | uniform | 16x: collider drifts from visual (33% cells vs 14% at 1x) · max: collider drifts from visual (33% cells vs 14% at 1x) | Which behaviour or appearance choices could be exposed? |
| Mixing Bowl (`crumb_mixing_bowl`) | uniform | min: crossing surfaces 0.49% · 1x: crossing surfaces 0.49% · 16x: crossing surfaces 0.49% · max: crossing surfaces 0.49% | Which behaviour or appearance choices could be exposed? |
| Cherry Pie Hill (`crumb_pie_hill`) | uniform | 16x: no longer walkable (walk 0.035, jump 1) · max: no longer walkable (walk 0, jump 0.082) | Which behaviour or appearance choices could be exposed? |
| Recipe Book Ramp (`crumb_recipe_book_ramp`) | xyz | max: no longer walkable (walk 0, jump 0.995) | Which behaviour or appearance choices could be exposed? |
| Spiral Stair (`crumb_shape_spiral_stair`) | uniform | 16x: 21398 tris · max: 65618 tris | Can builders change count, spacing and arrangement? |
| Tea Towel Slope (`crumb_tea_towel_slope`) | xyz | max: no longer walkable (walk 0, jump 0.999) | Which behaviour or appearance choices could be exposed? |
| Toast Slab (`crumb_toast_slab`) | xyz | min: crossing surfaces 0.59% · 1x: crossing surfaces 0.59% · 16x: crossing surfaces 0.59% · max: crossing surfaces 0.59% | Which behaviour or appearance choices could be exposed? |
| Disc Platform (`disc_platform`) | radial | 16x: crossing surfaces 2.58% · max: crossing surfaces 2.58% | Check feel, visual clarity and rider contact |
| Colossus Head (`dune_colossus_head`) | xyz | min: crossing surfaces 0.58% · 1x: crossing surfaces 0.58% · 16x: crossing surfaces 0.58% · max: crossing surfaces 0.58% | Which behaviour or appearance choices could be exposed? / Can builders change count, spacing and arrangement? |
| Dune Ridge (`dune_dune_ridge`) | xyz | max: no longer walkable (walk 0.321, jump 1) | Which behaviour or appearance choices could be exposed? |
| Jackal Guardian Statue (`dune_jackal_statue`) | xyz | min: crossing surfaces 0.27% · 1x: crossing surfaces 0.27% · 16x: crossing surfaces 0.27% · max: crossing surfaces 0.27% | Which behaviour or appearance choices could be exposed? |
| Salt Flat (`dune_salt_flat`) | xz | max: zfight 0.77% (near, tie-broken by the engine) | Which behaviour or appearance choices could be exposed? / Can the maker adjust the clue or disguise? |
| Cliff Corner (`dune_shape_cliff_corner`) | xyz | 16x: texture shrinks (density 1.26) · max: texture shrinks (density 1.29) | Check feel, visual clarity and rider contact |
| Stepping Pillars (`dune_shape_stepping_stones`) | xyz | 16x: texture stretches (density 0.82) · max: texture stretches (density 0.80) | Can builders change count, spacing and arrangement? |
| Great Pyramid (`dune_smooth_pyramid`) | xyz | max: no longer walkable (walk 0, jump 0.997) | Which behaviour or appearance choices could be exposed? |
| Sphinx Statue (`dune_sphinx_statue`) | xyz | min: crossing surfaces 0.29% · 1x: crossing surfaces 0.29% · 16x: crossing surfaces 0.29% · max: crossing surfaces 0.29% | Which behaviour or appearance choices could be exposed? |
| Step Pyramid (`dune_step_pyramid`) | xyz | 16x: no longer walkable (walk 0, jump 0) · max: no longer walkable (walk 0, jump 0) | Which behaviour or appearance choices could be exposed? |
| Urn Cluster (`dune_urn_cluster`) | xyz | min: crossing surfaces 2.97% · 1x: crossing surfaces 2.97% · 16x: crossing surfaces 2.97% · 16x: collider drifts from visual (35% cells vs 20% at 1x) · max: crossing surfaces 2.97% · max: collider drifts from visual (35% cells vs 20% at 1x) | Which behaviour or appearance choices could be exposed? |
| Ziggurat Tier (`dune_ziggurat_tier`) | xyz | 16x: no longer walkable (walk 0, jump 0) · max: no longer walkable (walk 0, jump 0) | Which behaviour or appearance choices could be exposed? |
| Fence (`fence`) | xyz | max: collider drifts from visual (93% cells vs 76% at 1x) | Which behaviour or appearance choices could be exposed? / Can builders change count, spacing and arrangement? |
| Spiral Stair (`fern_shape_spiral_stair`) | uniform | 16x: 21398 tris · max: 65618 tris | Can builders change count, spacing and arrangement? |
| Book Stack (`fold_book_stack`) | xyz | 16x: no longer walkable (walk 0, jump 0) · max: no longer walkable (walk 0, jump 0) | Which behaviour or appearance choices could be exposed? / Can builders change count, spacing and arrangement? |
| Craft Table (`fold_craft_table`) | xyz | 16x: collider drifts from visual (14% cells vs 0% at 1x) · max: collider drifts from visual (14% cells vs 0% at 1x) | Which behaviour or appearance choices could be exposed? |
| Crayon Fence (`fold_crayon_fence`) | xyz | 16x: collider drifts from visual (41% cells vs 28% at 1x) · max: collider drifts from visual (41% cells vs 28% at 1x) | Which behaviour or appearance choices could be exposed? / Can builders change count, spacing and arrangement? |
| Folded Mountain (`fold_folded_mountain`) | xyz | 1x: crossing surfaces 0.26% · 16x: crossing surfaces 0.34% · max: crossing surfaces 0.65% · max: no longer walkable (walk 0, jump 0.997) | Which behaviour or appearance choices could be exposed? |
| Pencil Pillar (`fold_pencil_pillar`) | xyz | 16x: crossing surfaces 0.29% · max: crossing surfaces 0.43% | Which behaviour or appearance choices could be exposed? |
| Concertina Stair (`fold_w4_concertina_stair`) | xyz | max: no longer walkable (walk 0, jump 0) | Which behaviour or appearance choices could be exposed? / Can builders change count, spacing and arrangement? |
| Open Book Plateau (`fold_w4_open_book`) | xyz | 16x: no longer walkable (walk 0, jump 0) · max: no longer walkable (walk 0, jump 0) | Which behaviour or appearance choices could be exposed? |
| Paint Palette Island (`fold_w4_palette`) | xyz | 16x: collider drifts from visual (14% cells vs 0% at 1x) · max: collider drifts from visual (14% cells vs 0% at 1x) | Which behaviour or appearance choices could be exposed? |
| Pencil Pot Tower (`fold_w4_pencil_pot`) | uniform | 16x: crossing surfaces 0.23% · max: crossing surfaces 0.31% | Which behaviour or appearance choices could be exposed? |
| Folded Valley (`fold_w4_valley`) | xyz | 16x: no longer walkable (walk 0, jump 0) · max: no longer walkable (walk 0, jump 0) | Which behaviour or appearance choices could be exposed? |
| Zig-Zag Screen Path (`fold_w4_zigzag`) | xyz | 16x: no longer walkable (walk 0, jump 0) · max: no longer walkable (walk 0, jump 0) | Which behaviour or appearance choices could be exposed? / Can builders change count, spacing and arrangement? |
| Ice Sculpture (`frost_ice_sculpture`) | uniform | 16x: collider drifts from visual (65% cells vs 53% at 1x) · max: collider drifts from visual (65% cells vs 53% at 1x) | Check feel, visual clarity and rider contact |
| Spiral Stair (`frost_shape_spiral_stair`) | uniform | 16x: 21398 tris · max: 65618 tris | Can builders change count, spacing and arrangement? |
| Ski Fence (`frost_ski_fence`) | xyz | min: collider drifts from visual (81% cells vs 59% at 1x) | Which behaviour or appearance choices could be exposed? / Can builders change count, spacing and arrangement? |
| Sled Chute (`frost_sled_chute`) | xyz | 16x: no longer walkable (walk 0, jump 0) · max: no longer walkable (walk 0, jump 0) | Which behaviour or appearance choices could be exposed? |
| Foam Block Chunk (`fun_crumble_champ_chunk`) | xyz | min: crossing surfaces 1.49% · 1x: crossing surfaces 1.49% · 16x: crossing surfaces 1.49% · 16x: collider drifts from visual (41% cells vs 16% at 1x) · max: crossing surfaces 1.49% · max: collider drifts from visual (41% cells vs 16% at 1x) | Check feel, visual clarity and rider contact |
| Foam Block Wall (`fun_crumble_champ_wall`) | xyz | min: crossing surfaces 1.04% · 1x: crossing surfaces 1.04% · 16x: crossing surfaces 1.04% · max: crossing surfaces 1.04% | Check feel, visual clarity and rider contact |
| Giant Leaf (`giant_leaf`) | uniform | 16x: collider drifts from visual (68% cells vs 15% at 1x) · max: collider drifts from visual (68% cells vs 15% at 1x) | Which behaviour or appearance choices could be exposed? |
| Bone Pile (`gloom_bone_pile`) | xyz | 16x: collider drifts from visual (76% cells vs 60% at 1x) · max: collider drifts from visual (76% cells vs 60% at 1x) | Check feel, visual clarity and rider contact |
| Bubbling Cauldron (`gloom_cauldron`) | xyz | 16x: collider drifts from visual (40% cells vs 14% at 1x) · max: collider drifts from visual (40% cells vs 14% at 1x) | Check feel, visual clarity and rider contact |
| Crooked Cobble Path (`gloom_cobble_path`) | xyz | 16x: collider drifts from visual (46% cells vs 0% at 1x) · max: collider drifts from visual (46% cells vs 0% at 1x) | Can builders change count, spacing and arrangement? |
| Grave Hill (`gloom_grave_mound`) | xyz | max: no longer walkable (walk 0, jump 0.007) | Check feel, visual clarity and rider contact |
| Round Gravestone (`gloom_gravestone_round`) | xyz | 16x: collider drifts from visual (67% cells vs 21% at 1x) · max: collider drifts from visual (67% cells vs 21% at 1x) | Check feel, visual clarity and rider contact |
| Pumpkin Patch (`gloom_pumpkin_patch`) | xyz | min: 23052 tris · 1x: 23052 tris · 16x: 23052 tris | Check feel, visual clarity and rider contact |
| Coal Tipple (`gulch_coal_tipple`) | uniform | min: zfight 0.21% (coplanar, tie-broken by the engine) · 1x: zfight 0.21% (coplanar, tie-broken by the engine) · 16x: zfight 0.21% (coplanar, tie-broken by the engine) · max: zfight 0.21% (coplanar, tie-broken by the engine) | Which behaviour or appearance choices could be exposed? |
| Corral Fence (`gulch_corral_fence`) | xyz | max: collider drifts from visual (23% cells vs 0% at 1x) | Which behaviour or appearance choices could be exposed? / Can builders change count, spacing and arrangement? |
| Crossing Sign (`gulch_crossbuck`) | uniform | min: zfight 0.28% (coplanar) · 1x: zfight 0.28% (coplanar) · 16x: zfight 0.28% (coplanar, tie-broken by the engine) · max: zfight 0.28% (coplanar, tie-broken by the engine) | Which behaviour or appearance choices could be exposed? |
| Porch Steps (`home_build_steps`) | xyz | 16x: no longer walkable (walk 0, jump 0) · max: no longer walkable (walk 0, jump 0) | Can builders change count, spacing and arrangement? |
| Braided Rug (`hub_rug`) | uniform | 1x: zfight 26.97% (near) · 16x: zfight 26.97% (near) · max: zfight 47.13% (near) | Check feel, visual clarity and rider contact |
| Burrow Wall (`meadow_burrow_wall`) | free | min: collider drifts from visual (23% cells vs 5% at 1x) | Which behaviour or appearance choices could be exposed? / Can builders change count, spacing and arrangement? |
| Cloud Lawn (`meadow_cloud_lawn`) | xz | max: crossing surfaces 3.82% | Which behaviour or appearance choices could be exposed? / Can builders change count, spacing and arrangement? |
| Crystal Seam (`meadow_crystal_seam`) | uniform | 16x: collider drifts from visual (64% cells vs 37% at 1x) · max: collider drifts from visual (64% cells vs 37% at 1x) | Which behaviour or appearance choices could be exposed? |
| Hay Bale (`meadow_hay_bale`) | uniform | 16x: collider drifts from visual (53% cells vs 38% at 1x) · max: collider drifts from visual (53% cells vs 38% at 1x) | Which behaviour or appearance choices could be exposed? |
| Hedge Wall (`meadow_hedge_wall`) | free | min: collider drifts from visual (79% cells vs 22% at 1x) | Which behaviour or appearance choices could be exposed? |
| Lantern Beetle Light (`meadow_lantern_beetle`) | uniform | min: crossing surfaces 0.22% · 1x: crossing surfaces 0.22% · 16x: crossing surfaces 0.22% · max: crossing surfaces 0.22% | Which behaviour or appearance choices could be exposed? / Can builders change count, spacing and arrangement? |
| Lily Pad (`meadow_lily_pad`) | uniform | 16x: collider drifts from visual (100% cells vs 9% at 1x) · max: collider drifts from visual (100% cells vs 9% at 1x) | Which behaviour or appearance choices could be exposed? |
| Picket Fence (`meadow_picket_fence`) | free | max: collider drifts from visual (96% cells vs 62% at 1x) | Which behaviour or appearance choices could be exposed? / Can builders change count, spacing and arrangement? |
| Prize Pumpkin (`meadow_pumpkin`) | uniform | max: collider drifts from visual (46% cells vs 27% at 1x) | Which behaviour or appearance choices could be exposed? |
| Stepping Stone (`meadow_stepping_stone`) | uniform | min: crossing surfaces 0.36% · 1x: crossing surfaces 0.36% · 16x: crossing surfaces 0.36% · 16x: collider drifts from visual (68% cells vs 15% at 1x) · max: crossing surfaces 0.36% · max: collider drifts from visual (68% cells vs 15% at 1x) | Which behaviour or appearance choices could be exposed? |
| Toadstool Stairs (`meadow_toadstool_stairs`) | uniform | 16x: no longer walkable (walk 0, jump 0) · max: no longer walkable (walk 0, jump 0) | Which behaviour or appearance choices could be exposed? / Can builders change count, spacing and arrangement? |
| Water Trough (`meadow_water_trough`) | uniform | 16x: collider drifts from visual (73% cells vs 0% at 1x) · max: collider drifts from visual (73% cells vs 0% at 1x) | Which behaviour or appearance choices could be exposed? |
| Jump-Through (`oneway_platform`) | xyz | 16x: collider drifts from visual (14% cells vs 1% at 1x) · max: collider drifts from visual (14% cells vs 1% at 1x) | Which behaviour or appearance choices could be exposed? |
| Banner Post (`realm_banner_post`) | uniform | min: crossing surfaces 0.43% · 1x: crossing surfaces 0.43% · 16x: crossing surfaces 0.43% · max: crossing surfaces 0.43% | Which behaviour or appearance choices could be exposed? |
| Cobble Road (`realm_cobble_road`) | xyz | 16x: collider drifts from visual (41% cells vs 0% at 1x) · max: collider drifts from visual (41% cells vs 0% at 1x) | Which behaviour or appearance choices could be exposed? |
| Earthwork Rampart (`realm_earthwork`) | uniform | max: no longer walkable (walk 0, jump 0.999) | Which behaviour or appearance choices could be exposed? |
| Round Straw Bale (`realm_hay_bale`) | xyz | 16x: collider drifts from visual (71% cells vs 38% at 1x) · max: collider drifts from visual (71% cells vs 38% at 1x) | Which behaviour or appearance choices could be exposed? |
| Mushroom Ring (`realm_mushroom_ring`) | uniform | 16x: collider drifts from visual (28% cells vs 6% at 1x) · max: collider drifts from visual (28% cells vs 6% at 1x) | Which behaviour or appearance choices could be exposed? |
| Rune Stone (`realm_rune_stone`) | xyz | min: crossing surfaces 0.37% · 1x: crossing surfaces 0.37% · 16x: crossing surfaces 0.37% · max: crossing surfaces 0.37% | Which behaviour or appearance choices could be exposed? |
| Cliff Corner (`realm_shape_cliff_corner`) | xyz | 16x: texture shrinks (density 1.26) · max: texture shrinks (density 1.29) | Check feel, visual clarity and rider contact |
| Stepping Pillars (`realm_shape_stepping_stones`) | xyz | 16x: texture stretches (density 0.82) · max: texture stretches (density 0.80) | Can builders change count, spacing and arrangement? |
| Boulder (`rock`) | xyz | 16x: collider drifts from visual (51% cells vs 17% at 1x) · max: collider drifts from visual (51% cells vs 17% at 1x) | Which behaviour or appearance choices could be exposed? |
| Spiral Stair (`shape_spiral_stair`) | uniform | 16x: 21346 tris · max: 65566 tris | Can builders change count, spacing and arrangement? |
| Crystal Spire (`star_crystal_spire`) | uniform | 16x: collider drifts from visual (52% cells vs 32% at 1x) · max: collider drifts from visual (52% cells vs 32% at 1x) | Which behaviour or appearance choices could be exposed? |
| Half Moon (`star_half_moon`) | uniform | 16x: no longer walkable (walk 0, jump 1) · max: no longer walkable (walk 0, jump 0) | Check feel, visual clarity and rider contact |
| Hull Plate (`star_hull_plate`) | xyz | 16x: collider drifts from visual (13% cells vs 0% at 1x) · max: collider drifts from visual (13% cells vs 0% at 1x) | Which behaviour or appearance choices could be exposed? |
| Pipe Bundle (`star_pipe_bundle`) | xyz | 16x: collider drifts from visual (46% cells vs 21% at 1x) · max: collider drifts from visual (46% cells vs 21% at 1x) | Which behaviour or appearance choices could be exposed? |
| Bridge Console (`star_space_console`) | xyz | 16x: collider drifts from visual (57% cells vs 40% at 1x) · max: collider drifts from visual (57% cells vs 40% at 1x) | Which behaviour or appearance choices could be exposed? / Can builders change count, spacing and arrangement? |
| Glass Tube Corridor (`star_tube_corridor`) | xyz | max: 64824 tris | Which behaviour or appearance choices could be exposed? |
| Roadside Billboard (`stomp_billboard`) | xyz | min: crossing surfaces 0.54% · 1x: crossing surfaces 0.54% · 16x: crossing surfaces 0.54% · max: crossing surfaces 0.54% | Which behaviour or appearance choices could be exposed? |
| Giant Toy Car (`stomp_giant_toy_car`) | uniform | 16x: no longer walkable (walk 0, jump 0) · max: no longer walkable (walk 0, jump 0) | Which behaviour or appearance choices could be exposed? |
| Corps Helipad (`stomp_helipad`) | xyz | 16x: collider drifts from visual (66% cells vs 0% at 1x) · max: collider drifts from visual (66% cells vs 0% at 1x) | Which behaviour or appearance choices could be exposed? / Can builders change count, spacing and arrangement? |
| Boulevard Street (`stomp_street`) | xyz | 16x: collider drifts from visual (14% cells vs 0% at 1x) · max: collider drifts from visual (14% cells vs 0% at 1x) | Which behaviour or appearance choices could be exposed? |
| Ribbon (`terrain_ribbon`) | uniform | max: crossing surfaces 0.27% | Check feel, visual clarity and rider contact |
| Amphora Pile (`tide_amphora_pile`) | uniform | 16x: collider drifts from visual (87% cells vs 56% at 1x) · max: collider drifts from visual (87% cells vs 56% at 1x) | Which behaviour or appearance choices could be exposed? |
| Anchor Chain (`tide_anchor_chain`) | xyz | 16x: no longer walkable (walk 0, jump 0) · max: no longer walkable (walk 0, jump 0) | Which behaviour or appearance choices could be exposed? / Can builders change count, spacing and arrangement? |
| Cannon (decor) (`tide_cannon_emplacement`) | xyz | 16x: collider drifts from visual (50% cells vs 29% at 1x) · max: collider drifts from visual (50% cells vs 29% at 1x) | Which behaviour or appearance choices could be exposed? |
| Coral Shelf (`tide_coral_shelf`) | xyz | min: collider drifts from visual (33% cells vs 3% at 1x) | Which behaviour or appearance choices could be exposed? / Can builders change count, spacing and arrangement? |
| Glow Anemone (`tide_glow_anemone`) | uniform | 16x: collider drifts from visual (60% cells vs 45% at 1x) · max: collider drifts from visual (60% cells vs 45% at 1x) | Which behaviour or appearance choices could be exposed? / Can builders change count, spacing and arrangement? |
| Bendy Palm (`tide_palm`) | xyz | min: crossing surfaces 0.56% · 1x: crossing surfaces 0.55% · 16x: crossing surfaces 0.55% · max: crossing surfaces 0.55% | Which behaviour or appearance choices could be exposed? |
| Sand Cay (`tide_sand_cay`) | xyz | min: zfight 0.23% (coplanar) · 1x: zfight 0.23% (coplanar) · 16x: zfight 0.23% (coplanar) · 16x: no longer walkable (walk 0.01, jump 1) · max: zfight 0.23% (coplanar) · max: no longer walkable (walk 0, jump 1) | Which behaviour or appearance choices could be exposed? |
| Sea Wall (`tide_sea_wall`) | xyz | min: collider drifts from visual (19% cells vs 4% at 1x) | Which behaviour or appearance choices could be exposed? |
| Tide Pool (`tide_tide_pool`) | xyz | 16x: collider drifts from visual (26% cells vs 11% at 1x) · max: collider drifts from visual (26% cells vs 11% at 1x) | Which behaviour or appearance choices could be exposed? |
| Round Tower (`tower`) | radial | min: crossing surfaces 0.54% | Which behaviour or appearance choices could be exposed? |
| Neon Catwalk (`volt_catwalk`) | xyz | 16x: collider drifts from visual (93% cells vs 0% at 1x) · max: collider drifts from visual (93% cells vs 0% at 1x) | Which behaviour or appearance choices could be exposed? |
| Crosswalk Street (`volt_crosswalk_street`) | xyz | 1x: zfight 0.98% (coplanar, tie-broken by the engine) · 16x: zfight 2.01% (coplanar, tie-broken by the engine) · max: zfight 2.09% (coplanar, tie-broken by the engine) | Which behaviour or appearance choices could be exposed? |
| Facade: Balcony Wall (`volt_facade_balcony`) | uniform | min: crossing surfaces 1.77% · 1x: zfight 2.00% (coplanar, tie-broken by the engine) · 1x: crossing surfaces 0.94% · 16x: zfight 3.41% (coplanar, tie-broken by the engine) · max: zfight 3.48% (coplanar, tie-broken by the engine) | Which behaviour or appearance choices could be exposed? |
| Facade: Outer Corner (`volt_facade_corner`) | uniform | min: collider drifts from visual (17% cells vs 1% at 1x) | Which behaviour or appearance choices could be exposed? |
| Facade: Ledge Course (`volt_facade_ledge`) | xyz | min: crossing surfaces 2.00% · 1x: zfight 2.74% (coplanar, tie-broken by the engine) · 1x: crossing surfaces 0.87% · 16x: zfight 4.70% (coplanar, tie-broken by the engine) · max: zfight 4.84% (coplanar, tie-broken by the engine) | Which behaviour or appearance choices could be exposed? / Can builders change count, spacing and arrangement? |
| Facade: Window Wall (`volt_facade_window`) | xyz | min: crossing surfaces 1.77% · 1x: zfight 2.43% (coplanar, tie-broken by the engine) · 1x: crossing surfaces 0.77% · 16x: zfight 4.16% (coplanar, tie-broken by the engine) · max: zfight 4.25% (coplanar, tie-broken by the engine) | Which behaviour or appearance choices could be exposed? |
| Lobby Front (`volt_lobby_front`) | uniform | min: zfight 9.05% (coplanar, tie-broken by the engine) · 1x: zfight 9.05% (coplanar, tie-broken by the engine) · 16x: zfight 9.66% (coplanar, tie-broken by the engine) · max: zfight 9.67% (coplanar, tie-broken by the engine) | Which behaviour or appearance choices could be exposed? |
| Pipe Run (`volt_pipe_run`) | xyz | 16x: collider drifts from visual (38% cells vs 8% at 1x) · max: collider drifts from visual (38% cells vs 8% at 1x) | Which behaviour or appearance choices could be exposed? |
| Rooftop Slab (`volt_rooftop_slab`) | xyz | 16x: collider drifts from visual (15% cells vs 1% at 1x) · max: collider drifts from visual (15% cells vs 1% at 1x) | Which behaviour or appearance choices could be exposed? |
| Solar Array (`volt_solar_array`) | uniform | min: zfight 0.92% (coplanar) · 1x: zfight 0.92% (coplanar) · 16x: zfight 0.92% (coplanar) · 16x: no longer walkable (walk 0, jump 0) · max: zfight 0.92% (coplanar) · max: no longer walkable (walk 0, jump 0) | Which behaviour or appearance choices could be exposed? |
| Paddock Rail Fence (`stable_rail_fence`) | xyz | 16x: collider drifts from visual (100% cells vs 79% at 1x) · max: collider drifts from visual (100% cells vs 79% at 1x) | Which behaviour or appearance choices could be exposed? / Can builders change count, spacing and arrangement? |
| Oil Puddle (`elem_oil_puddle`) | xz | 16x: zfight 3.78% (near, tie-broken by the engine) · max: zfight 27.97% (near) | Can the penalty, warning and recovery be tuned? |
| Rising Lava (`rising_liquid`) | xz | max: zfight 33.27% (near, tie-broken by the engine) | Check feel, visual clarity and rider contact |
| Curling House (`champ_curling_house`) | xyz | 16x: collider drifts from visual (88% cells vs 1% at 1x) · max: collider drifts from visual (88% cells vs 1% at 1x) | Check feel, visual clarity and rider contact |
| Tyre Wall (`garage_tyre_wall`) | xyz | 16x: collider drifts from visual (82% cells vs 38% at 1x) · max: collider drifts from visual (82% cells vs 38% at 1x) | Which behaviour or appearance choices could be exposed? |
| Landing Pad (`travel_landing_pad`) | uniform | 16x: collider drifts from visual (41% cells vs 22% at 1x) · max: collider drifts from visual (41% cells vs 22% at 1x) | Which behaviour or appearance choices could be exposed? |
| Floating Raft (`floating_raft`) | xyz | 16x: collider drifts from visual (67% cells vs 20% at 1x) · max: collider drifts from visual (67% cells vs 20% at 1x) | Which behaviour or appearance choices could be exposed? |
| Sprint Strip (`champ_sprint_strip`) | xyz | Clear in sweep | Which behaviour or appearance choices could be exposed? |
| Armchair (`home_f_base_armchair`) | uniform | Clear in sweep | Check feel, visual clarity and rider contact |
| Bench (`home_f_base_bench`) | uniform | Clear in sweep | Check feel, visual clarity and rider contact |
| Calendar (`home_f_base_calendar`) | uniform | Clear in sweep | Check feel, visual clarity and rider contact |
| Campfire (`home_f_base_campfire`) | uniform | Clear in sweep | Check feel, visual clarity and rider contact |
| Card Frame (`home_f_base_card_frame`) | uniform | Clear in sweep | Check feel, visual clarity and rider contact |
| Counter (`home_f_base_counter`) | uniform | Clear in sweep | Check feel, visual clarity and rider contact |
| Dartboard (`home_f_base_dartboard`) | uniform | Clear in sweep | Check feel, visual clarity and rider contact |
| Desk Lamp (`home_f_base_desk_lamp`) | uniform | Clear in sweep | Which activation methods can the maker choose? |
| Kitchen Island (`home_f_base_island`) | uniform | Clear in sweep | Check feel, visual clarity and rider contact |
| Lantern (`home_f_base_lantern`) | uniform | Clear in sweep | Which activation methods can the maker choose? |
| Plain Sofa (`home_f_base_plain_sofa`) | uniform | Clear in sweep | Check feel, visual clarity and rider contact |
| Kitchen Sink (`home_f_base_sink`) | uniform | Clear in sweep | Check feel, visual clarity and rider contact |
| Wall Clock (`home_f_base_wall_clock`) | uniform | Clear in sweep | Check feel, visual clarity and rider contact |
| Big Top Chair (`home_f_bigtop_chair`) | uniform | Clear in sweep | Check feel, visual clarity and rider contact |
| Big Top Clock (`home_f_bigtop_clock`) | uniform | Clear in sweep | Check feel, visual clarity and rider contact |
| Big Top Calliope (`home_f_bigtop_music`) | uniform | Clear in sweep | Check feel, visual clarity and rider contact |
| Big Top Sofa (`home_f_bigtop_sofa`) | uniform | Clear in sweep | Check feel, visual clarity and rider contact |
| Big Top Table Lamp (`home_f_bigtop_tlamp`) | uniform | Clear in sweep | Which activation methods can the maker choose? |
| Brass Chair (`home_f_brass_chair`) | uniform | Clear in sweep | Check feel, visual clarity and rider contact |
| Brass Pressure Clock (`home_f_brass_clock`) | uniform | Clear in sweep | Which activation methods can the maker choose? |
| Brass Sofa (`home_f_brass_sofa`) | uniform | Clear in sweep | Check feel, visual clarity and rider contact |
| Brass Table Lamp (`home_f_brass_tlamp`) | uniform | Clear in sweep | Which activation methods can the maker choose? |
| Orbit Chair (`home_f_bunk9_chair`) | uniform | Clear in sweep | Check feel, visual clarity and rider contact |
| Orbit Clock (`home_f_bunk9_clock`) | uniform | Clear in sweep | Check feel, visual clarity and rider contact |
| Orbit Synth Pod (`home_f_bunk9_music`) | uniform | Clear in sweep | Check feel, visual clarity and rider contact |
| Orbit Sofa (`home_f_bunk9_sofa`) | uniform | Clear in sweep | Check feel, visual clarity and rider contact |
| Orbit Table Lamp (`home_f_bunk9_tlamp`) | uniform | Clear in sweep | Which activation methods can the maker choose? |
| Driftwood Chair (`home_f_cabin_chair`) | uniform | Clear in sweep | Check feel, visual clarity and rider contact |
| Driftwood Clock (`home_f_cabin_clock`) | uniform | Clear in sweep | Check feel, visual clarity and rider contact |
| Driftwood Sofa (`home_f_cabin_sofa`) | uniform | Clear in sweep | Check feel, visual clarity and rider contact |
| Driftwood Table Lamp (`home_f_cabin_tlamp`) | uniform | Clear in sweep | Which activation methods can the maker choose? |
| Cadet Chair (`home_f_cadet_chair`) | uniform | Clear in sweep | Check feel, visual clarity and rider contact |
| Cadet Clock (`home_f_cadet_clock`) | uniform | Clear in sweep | Check feel, visual clarity and rider contact |
| Cadet Wind Chimes (`home_f_cadet_music`) | uniform | Clear in sweep | Check feel, visual clarity and rider contact |
| Cadet Sofa (`home_f_cadet_sofa`) | uniform | Clear in sweep | Check feel, visual clarity and rider contact |
| Cadet Table Lamp (`home_f_cadet_tlamp`) | uniform | Clear in sweep | Which activation methods can the maker choose? |
| Canopy Leaf Mask (`home_f_canopy_art`) | uniform | Clear in sweep | Check feel, visual clarity and rider contact |
| Canopy Chair (`home_f_canopy_chair`) | uniform | Clear in sweep | Check feel, visual clarity and rider contact |
| Canopy Clock (`home_f_canopy_clock`) | uniform | Clear in sweep | Check feel, visual clarity and rider contact |
| Canopy Sofa (`home_f_canopy_sofa`) | uniform | Clear in sweep | Check feel, visual clarity and rider contact |
| Canopy Table Lamp (`home_f_canopy_tlamp`) | uniform | Clear in sweep | Which activation methods can the maker choose? |
| Pine Ice Antlers (`home_f_chalet_art`) | uniform | Clear in sweep | Check feel, visual clarity and rider contact |
| Pine Chair (`home_f_chalet_chair`) | uniform | Clear in sweep | Check feel, visual clarity and rider contact |
| Pine Clock (`home_f_chalet_clock`) | uniform | Clear in sweep | Check feel, visual clarity and rider contact |
| Pine Fiddle Stand (`home_f_chalet_music`) | uniform | Clear in sweep | Check feel, visual clarity and rider contact |
| Pine Sofa (`home_f_chalet_sofa`) | uniform | Clear in sweep | Check feel, visual clarity and rider contact |
| Pine Table Lamp (`home_f_chalet_tlamp`) | uniform | Clear in sweep | Which activation methods can the maker choose? |
| Clover Chair (`home_f_clover_chair`) | uniform | Clear in sweep | Check feel, visual clarity and rider contact |
| Clover Clock (`home_f_clover_clock`) | uniform | Clear in sweep | Check feel, visual clarity and rider contact |
| Clover Music Box (`home_f_clover_music`) | uniform | Clear in sweep | Check feel, visual clarity and rider contact |
| Clover Sofa (`home_f_clover_sofa`) | uniform | Clear in sweep | Check feel, visual clarity and rider contact |
| Clover Table Lamp (`home_f_clover_tlamp`) | uniform | Clear in sweep | Which activation methods can the maker choose? |
| Pennant Team Pennant (`home_f_club_art`) | uniform | Clear in sweep | Check feel, visual clarity and rider contact |
| Pennant Chair (`home_f_club_chair`) | uniform | Clear in sweep | Check feel, visual clarity and rider contact |
| Pennant Clock (`home_f_club_clock`) | uniform | Clear in sweep | Check feel, visual clarity and rider contact |
| Pennant Turf Tub (`home_f_club_plant`) | uniform | Clear in sweep | Check feel, visual clarity and rider contact |
| Pennant Sofa (`home_f_club_sofa`) | uniform | Clear in sweep | Check feel, visual clarity and rider contact |
| Pennant Table Lamp (`home_f_club_tlamp`) | uniform | Clear in sweep | Which activation methods can the maker choose? |
| Ember Chair (`home_f_ember_chair`) | uniform | Clear in sweep | Check feel, visual clarity and rider contact |
| Ember Clock (`home_f_ember_clock`) | uniform | Clear in sweep | Check feel, visual clarity and rider contact |
| Ember Lute Stand (`home_f_ember_music`) | uniform | Clear in sweep | Check feel, visual clarity and rider contact |
| Ember Sofa (`home_f_ember_sofa`) | uniform | Clear in sweep | Check feel, visual clarity and rider contact |
| Ember Table Lamp (`home_f_ember_tlamp`) | uniform | Clear in sweep | Which activation methods can the maker choose? |
| Crooked Chair (`home_f_manor_chair`) | uniform | Clear in sweep | Check feel, visual clarity and rider contact |
| Crooked Clock (`home_f_manor_clock`) | uniform | Clear in sweep | Check feel, visual clarity and rider contact |
| Crooked Haunted Organ (`home_f_manor_music`) | uniform | Clear in sweep | Check feel, visual clarity and rider contact |
| Crooked Sofa (`home_f_manor_sofa`) | uniform | Clear in sweep | Check feel, visual clarity and rider contact |
| Crooked Table Lamp (`home_f_manor_tlamp`) | uniform | Clear in sweep | Which activation methods can the maker choose? |
| Neon Sign (`home_f_neon_art`) | uniform | Clear in sweep | Check feel, visual clarity and rider contact |
| Neon Chair (`home_f_neon_chair`) | uniform | Clear in sweep | Check feel, visual clarity and rider contact |
| Neon Synth Deck (`home_f_neon_music`) | uniform | Clear in sweep | Check feel, visual clarity and rider contact |
| Neon Sofa (`home_f_neon_sofa`) | uniform | Clear in sweep | Check feel, visual clarity and rider contact |
| Neon Table Lamp (`home_f_neon_tlamp`) | uniform | Clear in sweep | Which activation methods can the maker choose? |
| Biscuit Chair (`home_f_nook_chair`) | uniform | Clear in sweep | Check feel, visual clarity and rider contact |
| Biscuit Cookie Tin (`home_f_nook_chest`) | uniform | Clear in sweep | Check feel, visual clarity and rider contact |
| Biscuit Clock (`home_f_nook_clock`) | uniform | Clear in sweep | Check feel, visual clarity and rider contact |
| Biscuit Jelly Organ (`home_f_nook_music`) | uniform | Clear in sweep | Check feel, visual clarity and rider contact |
| Biscuit Sofa (`home_f_nook_sofa`) | uniform | Clear in sweep | Check feel, visual clarity and rider contact |
| Biscuit Table Lamp (`home_f_nook_tlamp`) | uniform | Clear in sweep | Which activation methods can the maker choose? |
| Alien Jump Pad (`home_f_odd_alien`) | uniform | Clear in sweep | Check feel, visual clarity and rider contact |
| Cyclops Jump Pad (`home_f_odd_eye`) | uniform | Clear in sweep | Check feel, visual clarity and rider contact |
| Cyclops Music Box (`home_f_odd_eye_toy`) | uniform | Clear in sweep | Check feel, visual clarity and rider contact |
| Jellyfish Jump Pad (`home_f_odd_jelly`) | uniform | Clear in sweep | Check feel, visual clarity and rider contact |
| Volcano Jump Pad (`home_f_odd_lava`) | uniform | Clear in sweep | Check feel, visual clarity and rider contact |
| Lunar Jump Pad (`home_f_odd_moon`) | uniform | Clear in sweep | Check feel, visual clarity and rider contact |
| Tentacle Jump Pad (`home_f_odd_octo`) | uniform | Clear in sweep | Check feel, visual clarity and rider contact |
| Saturn Jump Pad (`home_f_odd_planet`) | uniform | Clear in sweep | Check feel, visual clarity and rider contact |
| UFO Jump Pad (`home_f_odd_saucer`) | uniform | Clear in sweep | Check feel, visual clarity and rider contact |
| Duckling Keepsake (`home_f_spring_duck_tiny`) | uniform | Clear in sweep | Check feel, visual clarity and rider contact |
| Blossom Keepsake (`home_f_spring_flowers_tiny`) | uniform | Clear in sweep | Check feel, visual clarity and rider contact |
| Lilypond Keepsake (`home_f_spring_lily_tiny`) | uniform | Clear in sweep | Check feel, visual clarity and rider contact |
| Rabbit Keepsake (`home_f_spring_rabbit_tiny`) | uniform | Clear in sweep | Check feel, visual clarity and rider contact |
| Tulip Keepsake (`home_f_spring_tulip_tiny`) | uniform | Clear in sweep | Check feel, visual clarity and rider contact |
| Paper Chair (`home_f_studio_chair`) | uniform | Clear in sweep | Check feel, visual clarity and rider contact |
| Paper Clock (`home_f_studio_clock`) | uniform | Clear in sweep | Check feel, visual clarity and rider contact |
| Paper Chimes (`home_f_studio_music`) | uniform | Clear in sweep | Check feel, visual clarity and rider contact |
| Paper Sofa (`home_f_studio_sofa`) | uniform | Clear in sweep | Check feel, visual clarity and rider contact |
| Paper Table Lamp (`home_f_studio_tlamp`) | uniform | Clear in sweep | Which activation methods can the maker choose? |
| Sunscript Chair (`home_f_suite_chair`) | uniform | Clear in sweep | Check feel, visual clarity and rider contact |
| Sunscript Clock (`home_f_suite_clock`) | uniform | Clear in sweep | Check feel, visual clarity and rider contact |
| Sunscript Sofa (`home_f_suite_sofa`) | uniform | Clear in sweep | Check feel, visual clarity and rider contact |
| Sunscript Table Lamp (`home_f_suite_tlamp`) | uniform | Clear in sweep | Which activation methods can the maker choose? |
| Toytown Chair (`home_f_tinytown_chair`) | uniform | Clear in sweep | Check feel, visual clarity and rider contact |
| Toytown Clock (`home_f_tinytown_clock`) | uniform | Clear in sweep | Check feel, visual clarity and rider contact |
| Toytown Sofa (`home_f_tinytown_sofa`) | uniform | Clear in sweep | Check feel, visual clarity and rider contact |
| Toytown Table Lamp (`home_f_tinytown_tlamp`) | uniform | Clear in sweep | Which activation methods can the maker choose? |
| Boulder (`carni_shape_boulder`) | xyz | Clear in sweep | Check feel, visual clarity and rider contact |
| Rounded Ramp (`carni_shape_bullnose`) | xyz | Clear in sweep | Check feel, visual clarity and rider contact |
| Pyramid (`carni_shape_pyramid`) | xyz | Clear in sweep | Check feel, visual clarity and rider contact |
| Grand Stairs (`carni_shape_stairs_wide`) | xyz | Clear in sweep | Check feel, visual clarity and rider contact |
| Step Pyramid (`carni_shape_step_pyramid`) | xyz | Clear in sweep | Check feel, visual clarity and rider contact |
| V Trough (`carni_shape_valley`) | xyz | Clear in sweep | Check feel, visual clarity and rider contact |
| Boulder (`cloud_shape_boulder`) | xyz | Clear in sweep | Check feel, visual clarity and rider contact |
| Rounded Ramp (`cloud_shape_bullnose`) | xyz | Clear in sweep | Check feel, visual clarity and rider contact |
| Pyramid (`cloud_shape_pyramid`) | xyz | Clear in sweep | Check feel, visual clarity and rider contact |
| Grand Stairs (`cloud_shape_stairs_wide`) | xyz | Clear in sweep | Check feel, visual clarity and rider contact |
| Step Pyramid (`cloud_shape_step_pyramid`) | xyz | Clear in sweep | Check feel, visual clarity and rider contact |
| V Trough (`cloud_shape_valley`) | xyz | Clear in sweep | Check feel, visual clarity and rider contact |
| Wobble Jelly Tower (`crumb_jelly_tower`) | uniform | Clear in sweep | Which behaviour or appearance choices could be exposed? |
| Boulder (`crumb_shape_boulder`) | xyz | Clear in sweep | Check feel, visual clarity and rider contact |
| Rounded Ramp (`crumb_shape_bullnose`) | xyz | Clear in sweep | Check feel, visual clarity and rider contact |
| Pyramid (`crumb_shape_pyramid`) | xyz | Clear in sweep | Check feel, visual clarity and rider contact |
| Grand Stairs (`crumb_shape_stairs_wide`) | xyz | Clear in sweep | Check feel, visual clarity and rider contact |
| Step Pyramid (`crumb_shape_step_pyramid`) | xyz | Clear in sweep | Check feel, visual clarity and rider contact |
| V Trough (`crumb_shape_valley`) | xyz | Clear in sweep | Check feel, visual clarity and rider contact |
| Lotus Column (`dune_lotus_column`) | xyz | Clear in sweep | Which behaviour or appearance choices could be exposed? |
| Boulder (`dune_shape_boulder`) | xyz | Clear in sweep | Check feel, visual clarity and rider contact |
| Rounded Ramp (`dune_shape_bullnose`) | xyz | Clear in sweep | Check feel, visual clarity and rider contact |
| Pyramid (`dune_shape_pyramid`) | xyz | Clear in sweep | Check feel, visual clarity and rider contact |
| Grand Stairs (`dune_shape_stairs_wide`) | xyz | Clear in sweep | Check feel, visual clarity and rider contact |
| Step Pyramid (`dune_shape_step_pyramid`) | xyz | Clear in sweep | Check feel, visual clarity and rider contact |
| V Trough (`dune_shape_valley`) | xyz | Clear in sweep | Check feel, visual clarity and rider contact |
| Boulder (`fern_shape_boulder`) | xyz | Clear in sweep | Check feel, visual clarity and rider contact |
| Rounded Ramp (`fern_shape_bullnose`) | xyz | Clear in sweep | Check feel, visual clarity and rider contact |
| Pyramid (`fern_shape_pyramid`) | xyz | Clear in sweep | Check feel, visual clarity and rider contact |
| Grand Stairs (`fern_shape_stairs_wide`) | xyz | Clear in sweep | Check feel, visual clarity and rider contact |
| Step Pyramid (`fern_shape_step_pyramid`) | xyz | Clear in sweep | Check feel, visual clarity and rider contact |
| V Trough (`fern_shape_valley`) | xyz | Clear in sweep | Check feel, visual clarity and rider contact |
| Flowers (`flowers`) | uniform | Clear in sweep | Check feel, visual clarity and rider contact |
| Origami Lily Pad (`fold_lily_pad`) | xyz | Clear in sweep | Which behaviour or appearance choices could be exposed? |
| Boulder (`fold_shape_boulder`) | xyz | Clear in sweep | Check feel, visual clarity and rider contact |
| Rounded Ramp (`fold_shape_bullnose`) | xyz | Clear in sweep | Check feel, visual clarity and rider contact |
| Pyramid (`fold_shape_pyramid`) | xyz | Clear in sweep | Check feel, visual clarity and rider contact |
| Grand Stairs (`fold_shape_stairs_wide`) | xyz | Clear in sweep | Check feel, visual clarity and rider contact |
| Step Pyramid (`fold_shape_step_pyramid`) | xyz | Clear in sweep | Check feel, visual clarity and rider contact |
| V Trough (`fold_shape_valley`) | xyz | Clear in sweep | Check feel, visual clarity and rider contact |
| Boulder (`frost_shape_boulder`) | xyz | Clear in sweep | Check feel, visual clarity and rider contact |
| Rounded Ramp (`frost_shape_bullnose`) | xyz | Clear in sweep | Check feel, visual clarity and rider contact |
| Pyramid (`frost_shape_pyramid`) | xyz | Clear in sweep | Check feel, visual clarity and rider contact |
| Grand Stairs (`frost_shape_stairs_wide`) | xyz | Clear in sweep | Check feel, visual clarity and rider contact |
| Step Pyramid (`frost_shape_step_pyramid`) | xyz | Clear in sweep | Check feel, visual clarity and rider contact |
| V Trough (`frost_shape_valley`) | xyz | Clear in sweep | Check feel, visual clarity and rider contact |
| Boulder (`gloom_shape_boulder`) | xyz | Clear in sweep | Check feel, visual clarity and rider contact |
| Rounded Ramp (`gloom_shape_bullnose`) | xyz | Clear in sweep | Check feel, visual clarity and rider contact |
| Pyramid (`gloom_shape_pyramid`) | xyz | Clear in sweep | Check feel, visual clarity and rider contact |
| Grand Stairs (`gloom_shape_stairs_wide`) | xyz | Clear in sweep | Check feel, visual clarity and rider contact |
| Step Pyramid (`gloom_shape_step_pyramid`) | xyz | Clear in sweep | Check feel, visual clarity and rider contact |
| V Trough (`gloom_shape_valley`) | xyz | Clear in sweep | Check feel, visual clarity and rider contact |
| Boulder (`gulch_shape_boulder`) | xyz | Clear in sweep | Check feel, visual clarity and rider contact |
| Rounded Ramp (`gulch_shape_bullnose`) | xyz | Clear in sweep | Check feel, visual clarity and rider contact |
| Pyramid (`gulch_shape_pyramid`) | xyz | Clear in sweep | Check feel, visual clarity and rider contact |
| Grand Stairs (`gulch_shape_stairs_wide`) | xyz | Clear in sweep | Check feel, visual clarity and rider contact |
| Step Pyramid (`gulch_shape_step_pyramid`) | xyz | Clear in sweep | Check feel, visual clarity and rider contact |
| V Trough (`gulch_shape_valley`) | xyz | Clear in sweep | Check feel, visual clarity and rider contact |
| Flower Box (`home_build_sill`) | xyz | Clear in sweep | Check feel, visual clarity and rider contact |
| Boulder (`realm_shape_boulder`) | xyz | Clear in sweep | Check feel, visual clarity and rider contact |
| Rounded Ramp (`realm_shape_bullnose`) | xyz | Clear in sweep | Check feel, visual clarity and rider contact |
| Pyramid (`realm_shape_pyramid`) | xyz | Clear in sweep | Check feel, visual clarity and rider contact |
| Grand Stairs (`realm_shape_stairs_wide`) | xyz | Clear in sweep | Check feel, visual clarity and rider contact |
| Step Pyramid (`realm_shape_step_pyramid`) | xyz | Clear in sweep | Check feel, visual clarity and rider contact |
| V Trough (`realm_shape_valley`) | xyz | Clear in sweep | Check feel, visual clarity and rider contact |
| Boulder (`shape_boulder`) | xyz | Clear in sweep | Check feel, visual clarity and rider contact |
| Rounded Ramp (`shape_bullnose`) | xyz | Clear in sweep | Check feel, visual clarity and rider contact |
| Pyramid (`shape_pyramid`) | xyz | Clear in sweep | Check feel, visual clarity and rider contact |
| Grand Stairs (`shape_stairs_wide`) | xyz | Clear in sweep | Check feel, visual clarity and rider contact |
| Step Pyramid (`shape_step_pyramid`) | xyz | Clear in sweep | Check feel, visual clarity and rider contact |
| V Trough (`shape_valley`) | xyz | Clear in sweep | Check feel, visual clarity and rider contact |
| Cable Bundle (`star_cable_bundle`) | xyz | Clear in sweep | Which behaviour or appearance choices could be exposed? |
| Hologram Sign (`star_holo_sign`) | uniform | Clear in sweep | Check feel, visual clarity and rider contact |
| Boulder (`star_shape_boulder`) | xyz | Clear in sweep | Check feel, visual clarity and rider contact |
| Rounded Ramp (`star_shape_bullnose`) | xyz | Clear in sweep | Check feel, visual clarity and rider contact |
| Pyramid (`star_shape_pyramid`) | xyz | Clear in sweep | Check feel, visual clarity and rider contact |
| Grand Stairs (`star_shape_stairs_wide`) | xyz | Clear in sweep | Check feel, visual clarity and rider contact |
| Step Pyramid (`star_shape_step_pyramid`) | xyz | Clear in sweep | Check feel, visual clarity and rider contact |
| V Trough (`star_shape_valley`) | xyz | Clear in sweep | Check feel, visual clarity and rider contact |
| Boulder (`stomp_shape_boulder`) | xyz | Clear in sweep | Check feel, visual clarity and rider contact |
| Rounded Ramp (`stomp_shape_bullnose`) | xyz | Clear in sweep | Check feel, visual clarity and rider contact |
| Pyramid (`stomp_shape_pyramid`) | xyz | Clear in sweep | Check feel, visual clarity and rider contact |
| Grand Stairs (`stomp_shape_stairs_wide`) | xyz | Clear in sweep | Check feel, visual clarity and rider contact |
| Step Pyramid (`stomp_shape_step_pyramid`) | xyz | Clear in sweep | Check feel, visual clarity and rider contact |
| V Trough (`stomp_shape_valley`) | xyz | Clear in sweep | Check feel, visual clarity and rider contact |
| Boulder (`tide_shape_boulder`) | xyz | Clear in sweep | Check feel, visual clarity and rider contact |
| Rounded Ramp (`tide_shape_bullnose`) | xyz | Clear in sweep | Check feel, visual clarity and rider contact |
| Pyramid (`tide_shape_pyramid`) | xyz | Clear in sweep | Check feel, visual clarity and rider contact |
| Grand Stairs (`tide_shape_stairs_wide`) | xyz | Clear in sweep | Check feel, visual clarity and rider contact |
| Step Pyramid (`tide_shape_step_pyramid`) | xyz | Clear in sweep | Check feel, visual clarity and rider contact |
| V Trough (`tide_shape_valley`) | xyz | Clear in sweep | Check feel, visual clarity and rider contact |
| Boulder (`volt_shape_boulder`) | xyz | Clear in sweep | Check feel, visual clarity and rider contact |
| Rounded Ramp (`volt_shape_bullnose`) | xyz | Clear in sweep | Check feel, visual clarity and rider contact |
| Pyramid (`volt_shape_pyramid`) | xyz | Clear in sweep | Check feel, visual clarity and rider contact |
| Grand Stairs (`volt_shape_stairs_wide`) | xyz | Clear in sweep | Check feel, visual clarity and rider contact |
| Step Pyramid (`volt_shape_step_pyramid`) | xyz | Clear in sweep | Check feel, visual clarity and rider contact |
| V Trough (`volt_shape_valley`) | xyz | Clear in sweep | Check feel, visual clarity and rider contact |
