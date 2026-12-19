# P2 coherence review: do parts look and play as their names say?

Stream p2_coherence (docs/V3_POLISH.md round 2). Method:

- **Visual.** `dev/qa/p2_sheets.browser.mjs` renders a labelled thumbnail of every registered def (5694 defs, 81 contact
  sheets, framed by visible bounds). I looked through every sheet, franchise by franchise, and checked each part against its
  label and description. Close-ups (`--ids a,b,c --mixed`) re-check each fix.
- **Mechanical and text.** `dev/qa/p2_coherence.mjs` (automated), plus a code check of the conditional promise
  clauses that `p1_function` skips (things like "if", "while", "after a ground-pound"; see below).

Fail causes used below: **S** wrong silhouette or a generic stand-in, **F** key feature missing, **P** wrong proportion or
placement, **O** mesh orientation does not match its colliders, **D** detached or floating geometry, **T** text does not
match behaviour or controls.

## Changed: visuals

### Quest-kit pickups and shrines (S, 58 defs)
Every franchise pickup used the same stock mesh: a heart in a bubble, a key, a gem or an ability orb on a stone plinth. So
the Cocoa Heart Mug was a plain heart, the Metro Card was a key, and the Skater Rig Locker was a plinth. `mvPickup` now
takes `look` (it replaces the floating object) and `base` (it replaces the shrine pedestal; the orb floats above it).
Builders are `PICKUP_LOOKS` and `SHRINE_BASES` in `src/parts/kit_quest.js`. Colliders match each base (`BASE_SOLID`).
`def.pickupLook` records the choice. The pickup runtime is unchanged: the float and spin refs and visibility still work.

| look / base | defs |
|---|---|
| mug, cup, heart_balloon, hotdog, clam, amber, locket, battery | mv_frost_cocoa_vessel, mv_champ_heart_cup, mv_cloud_heart_balloon, mv_stomp_hotdog_heart, mv_tide_clam_heart, mv_fern_amber_heart, mv_gloom_heart_locket, mv_volt_battery_heart |
| card, ticket, wristband, scroll, compass, wind_key, medal, cassette | mv_star_ion_key, mv_volt_metro_card, mv_champ_season_pass, mv_stomp_corps_keycard, mv_tide_ticket, mv_gulch_rail_pass, mv_carni_ticket_stub, mv_carni_wristband_key, mv_realm_royal_writ, mv_cloud_commission_scroll_key, mv_tide_compass, mv_frost_compass, mv_cloud_star_compass_key, mv_carni_master_key_pickup, mv_champ_village_medal, mv_volt_master_mixtape |
| whisk, mitt, cartouche, lens, sunstone, bone_folder, wax_seal, chest, black_box, canteen, crane, pearl, loop_cross | mv_crumb_golden_whisk, mv_crumb_oven_mitt, mv_dune_sun_cartouche, mv_dune_tomb_lens, mv_fern_sun_stone, mv_fold_bone_folder, mv_fold_royal_seal, mv_realm_boss_key_chest, mv_star_black_box, mv_gulch_canteen_vessel, mv_fold_crane_wings, mv_cloud_sky_pearl_shard, mv_dune_golden_ankh |
| shrine bases: trunk, locker, pod, rack, stand, desk, perch, terminal, lectern, linen_chest, cake_stand, doily | mv_carni_acrobat_trunk, mv_carni_mainspring_trunk, mv_volt_skater_shrine, mv_champ_vault_shrine, mv_champ_keeper_shrine, mv_cloud_galecape_shrine, mv_cloud_stormcaller_shrine, mv_star_comet_pod, mv_star_moonwalk_pod, mv_volt_circuit_shrine, mv_gulch_marshal_shrine, mv_realm_knight_shrine, mv_gulch_steamjack_shrine, mv_gloom_lamplighter_shrine, mv_gulch_blasting_shrine, mv_gloom_raven_shrine, mv_volt_hack_shrine, mv_realm_mage_shrine, mv_gloom_ghost_sheet_shrine, mv_crumb_jelly_shrine, mv_crumb_sauce_shrine |

### Breakable secret walls (S/F, 14 defs)
`mvBreakable` takes `face` (vines, kelp, banner, crates, biscuit, paper, rubble, planks, hull, portrait, poster) and the
right soil look, so a Vine Curtain shows vines and a Banner Wall shows a banner. The crack decals stay in front of the face.
Defs: mv_fern_vine_curtain, mv_tide_kelp_curtain, mv_champ_banner_wall, mv_carni_crate_wall, mv_crumb_biscuit_wall,
mv_fold_torn_wall, mv_dune_glyph_rubble, mv_gulch_saloon_panel, mv_cloud_cracked_hull, mv_star_loose_plate,
mv_gloom_portrait_wall, mv_stomp_billboard_wall, mv_volt_billboard_panel, plus the soil-only fix on mv_realm_hollow_wall.

### Home set pieces named after an object (S, 43 defs)
Set pieces that rename a slot ("Brass Gramophone", "Canopy Log Drum", "Driftwood Kelp Jar") used the generic slot model.
`NOUN_LOOK` and `lookFor()` in `src/kits/home/models/furniture.js` pick a model from the noun in the description, and only
when it fits the piece's slot. Each model keeps the footprint, the top height and the named anim/glow nodes. Defs
(home_f_*): clover_music, bunk9_music, bunk9_window, ember_art, ember_stove, ember_music, ember_window, cabin_plant,
cabin_music, cabin_window, brass_art, brass_music, manor_lamp, manor_music, canopy_art, canopy_plant, canopy_stove,
canopy_music, canopy_window, neon_art, neon_clock, neon_music, club_art, club_plant, club_chest, nook_chest, nook_music,
chalet_art, chalet_plant, chalet_stove, chalet_music, studio_lamp, studio_plant, studio_music, studio_window, suite_art,
suite_plant, suite_music, tinytown_lamp, bigtop_plant, bigtop_music, cadet_plant, cadet_music.
Also changed: **home_f_base_tank_s "Fish Bowl"** was a box tank and is now a round bowl (new BASE builder `fishbowl`).

### Arches turned 90 degrees against their colliders (O, 10 defs)
`kit.arch` spans Z (a bridge). Doorways and tunnels whose colliders leave a walk-through along Z drew a hump across the
path. The new `kit.archX` (`src/gfx/meshkit.js`) spans X. Defs: tide_coral_arch, fern_root_arch, fern_lava_tube (its
glowing cracks now sit on the arch skin), realm_vaulted_arch, realm_dungeon_descent, frost_igloo_tunnel,
realm_castle_gate, star_moon_arch, tide_kt_sea_cave and realm_kt_moat_tunnel (the kart arches were walls across the road).

### Single items (S/F/P/D, 14 defs)
| def | cause | change |
|---|---|---|
| stomp_battery_heart | S | heart, steel band, cap and a white plus |
| crumb_chili_charm | S | was a stretched blob: now a tapered pepper with a green cap and stem |
| crumb_mint_leaf | S | was a flat disc: now an upright pointed leaf with a vein and stalk |
| frost_pinecone | S | was an egg (default prop oval): now rings of scales on a core |
| carni_bowling_pin (Juggling Pin), gear_carni_juggling_clubs | S | was a teardrop: now a club profile (body, handle, band) |
| gear_gloom_shadow_cloak | S | was a purple door-shaped board: now a flared hooded cape |
| home_f_stomp_kaiju_plush | D/P | body floated 0.3 m up and the head was hidden inside it: now seated, head on top |
| stomp_city_seal | D | ring floated 0.33 m above the seal disc: now centred on it |
| tide_clam_heart | F | was a heart over a blob: now an open clam (bowl and hinged lid) holding the heart |
| vh_supply_crate | S | was a plain cube: now a plank crate with braces, a packed chute and straps |
| tide_treasure_pile | F | the dome read as a flat gold disc and the chest was buried: now coins, gems and a goblet sit on the heap, and the chest sits at the edge |

## Changed: text and controls (T)
Keys differ by control mode (keys+mouse: action E; two hands: action Enter; pad) and by rebinding. Run-time strings
(toasts, hints, NPC lines, HUD ability labels) now use `{token}`s, which glyphText expands for the active family.
Descriptions and signs name the control instead of a key ("press Action").

- Wrong in **both** modes: the Monster Suit beam is `cast` and the throw is `swap`, but the text said G and T (rides.js
  description, NPC lines, rampage unlock toasts, HUD ability label). The Nitro Tank said "press G (cast)", but nitro is the
  vehicle `trick`. The Hitching Post said "press B" to whistle, but whistle is Z. The Wand of Making and Trap Kit said
  "V picks, X places, Shift+X", but they use aim, attack, and crouch + attack. The fun instruments said "hold aim (RMB)"
  and "(WASD)".
- Wrong in two-hands mode ("press E", "(E)", "(LMB)"): kit_cards rival, w6_stickers, w6_boxgen, w6_mods (toasts),
  w7_heroes ×2, w7_satchel sign, shop counter, logic lever/dice hints, fold crease ×5 and paper, fold matchbook,
  dune sun mirror, cloud deck cannon, wind vane and weathercock, carni tempo lever, carni townsfolk and ringmaster lines,
  the carni tin drummer, the carni balloon, stomp suit toasts ×2, stomp tank/megabot/chopper, the tide dock sign, and the
  frost snow-pile hint ("crouch (Shift)" is now `{crouch}`).
- Descriptions with key tokens (such as Ping & Pong's `{attack}`) showed the raw `{attack}` in the editor. The part info
  panel (`EditorUI.js`) and tooltips (`editor/dom.js`) now expand them.

Conditional promises checked by reading the code (both hold): Grave Grabbers ("Grabbed! Back to the start of the row": it
teleports to the row start) and Ping & Pong (landing on the ball bounces, at 13; hitting it with attack sends it back and
knocks out the server; side contact hurts). The other conditional clauses that p1_function skips (82 in total: 31 launch,
17 crush, 9 push, 9 slow, 8 carry, 6 harm, 2 reset) are listed for review. They are not simulated one by one yet.

## Judged intentional (stylization or shared language), not changed
- Mechanisms drawn at rest: ch_piston_column, ch_sprout_stalk, dune_boulder_run, ch_beat_flame and other timed hazards.
- Rush and crack panels share one gameplay look on purpose (players learn one "breakable" language).
- Invisible zones, triggers, spawners, HUD markers and instanced coin lines (60 defs render nothing in a thumbnail).
- rising_liquid marker; the barometer float sits below its deck; kart tracks drop below their origin.
- Franchise quarter pipes face -Z while core ones face +Z. This is consistent within each set, so I left it.
- champ_pin_rack shows only the frame because its pins are live props spawned in play. realm_pz_mirror_shield uses the
  shared puzzle-mirror board. star_ring_walkway is a flat ring sector. ch_giant_saw's blade is a correct size (R 2.2 m),
  but it looks small at the far end of its 16 m trench. The carni_cannon_clown clown is inside the cannon until fired.

## Left for later
- dune_pendulum_censer pivots at its origin, so it hangs about 4.4 m below where it is placed. The text should say
  "hangs from where you place it", or the mesh should be raised.
- fern_vh_trilo_wheel (blocky, should read as a curled wheel), kt_flame_jet (a plain block), and the ring walkway, which
  has no rails.
- Simulate the 80 remaining conditional promise clauses (set up the condition, then reuse p1_function's sweep).
- p2_coherence review warnings (detached / below / bbox: about 75 candidates, mostly intended: kart set pieces with
  overhead gantries, zones in category items) need a pass to whitelist or fix.
