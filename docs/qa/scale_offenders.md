# Any-size offenders (dev/qa/scale.sweep.mjs, dev/qa/combo.mjs) — work list for Wave 4

Stream V2-11 (PLAN3 section 8). Re-generate the table below with `node dev/qa/scale.sweep.mjs --md` (about 7 min; add `--fr=<franchise>`
or an id filter to narrow it). The text above the `generated` marker is kept.

## What the engine now handles (no per-part work needed)
- Shadows: the shadow box follows the camera distance (28 m up to 200 m half-size, stepped), bias and normalBias are set in shadow-map
  texels, the shadow camera's depth range covers the whole level, and the camera snaps to its texel grid in light space.
  Before, tall parts fell behind the shadow near plane (736 sweep builds); now none do. Shadow detachment (peter-panning) went from 82 builds to 4.
  Headless shimmer test (focus moved 1 cm a frame, camera fixed): before, shadows crawled across the scene; after, only clouds change.
- Depth: camera near/far follow the distance to the focus and the level size, so a 64x part is never clipped.
- Coplanar overlaps between parts (two platforms at the same height): a per-object clip-space depth tie-break in every kit
  material gives them a stable winner (checked in screenshots: before, red and blue overlapping blocks flickered; after, the red top stays on top in every frame).
  combo.mjs: 0 unresolved coplanar placements out of 300.
- Policy for trims and decals that lie on another face: `kit.trim(obj, n)` / `kit.layered(mat, n)` / `mat(c, {layer: n})` (polygon offset
  that always beats the tie-break), `kit.decal()` is layered, `kit.trimOffset(scale, axis, world)` / `kit.inset` / `kit.noCoplanar`
  keep the gaps constant in world metres at any part scale.

## How to read the issues
- **zfight / crossing**: coplanar or nearly coincident faces of different looks inside ONE part. "tie-broken by the engine" means
  the two meshes sit in different 0.5 m cells, so the depth tie-break separates them (7 in 8 such pairs). Still worth fixing, with
  `kit.trim` on the upper piece or a real gap. Without that note, the fight is unresolved: fix the geometry.
- **collider drifts from visual**: at that scale the top-surface height map of the solid colliders differs from the visual's on many
  more cells than at 1x (`tall16` = [1,16,1], `flat16` = [16,1,16], `x4`/`y4`/`z4` = 4x along one axis). Common causes: a cylinder
  collider takes max(sx, sz) under stretch while the visual becomes an ellipse; a flat box collider under a puffy or curved visual
  (a few cm at 1x, metres at 16x); rounded block edges stretched vertically.
- **no longer walkable**: a stair / ramp / climb shape that a player could walk (0.35 m steps) or jump (1.2 m) to the top of at 1x,
  but not at that scale. Steps and lips must stay human-sized in world metres (see `spiralSpec(pr, steps, sc)` in
  src/terrain/shapes.js and the straight stairs' `stairCount`; the cap of 160 steps is reached above about 40 m of stair height).
- **texture stretches / shrinks**: UV density against 1x (use `kit.tiled` / `boxUV` world-metre UVs). **tris**: over 20k up to 16x or 60k at max.

## Fixed in this stream
shape_spiral_stair / shape_spiral_ramp (src/terrain/shapes.js) and spiral_ramp (src/parts/land_curves.js): the steps stay 25 cm in
world metres at any scale (up to 2000 steps), so a 16x or 64x spiral is still walkable (walk reach 0.77 / 0.87 / 0.92 at every scale;
before: 0 above 4x); the first step / ramp lip is 25 cm in world metres; the walkway's inner edge sinks into the pillar, and the ramp
tower stands 4 cm proud, so no curved surfaces coincide. spikes: stretched traps get more spikes of the same size (instanced),
instead of 9 flattened cones. disc_platform and electric_floor: trims are layered.

## Not done (Wave 4)
- Fix the meadow / _base rows below that are collider-drift and walkability problems (per-part collider shapes).
- src/terrain/shapes.js: `shape_cliff` triangle count (400k at max); `shape_dome` texture density; the step pyramid and
  bullnose stay unwalkable when scaled up.
- Thumbnails at size are not checked yet (needs the browser).

<!-- generated -->
Generated 2026-12-17T11:11:11.070Z by `node dev/qa/scale.sweep.mjs --md`. 1012 scalable parts, 7450 builds; 253 parts with issues.

| zfight | coplanar | tris | texture | collider | walk | flicker builds old->new | old shadow clip |
|---|---|---|---|---|---|---|---|
| 165 | 62 | 4 | 2 | 95 | 22 | 905 -> 411 | 736 |

## meadow (58)

| part | category | mode | issues |
|---|---|---|---|
| oneway_platform | land | xyz | 4x: collider drifts from visual (14% cells vs 1% at 1x); 16x: collider drifts from visual (14% cells vs 1% at 1x); max: collider drifts from visual (14% cells vs 1% at 1x) |
| cloud_platform | land | xyz | 4x: collider drifts from visual (83% cells vs 21% at 1x); 16x: collider drifts from visual (84% cells vs 21% at 1x); max: collider drifts from visual (84% cells vs 21% at 1x); y4: collider drifts from visual (83% cells vs 21% at 1x); tall16: collider drifts from visual (85% cells vs 21% at 1x) |
| tower | land | radial | min: crossing surfaces 0.54%; 16x: texture stretches (density 0.80); max: texture stretches (density 0.75) |
| rock | land | xyz | 4x: collider drifts from visual (90% cells vs 73% at 1x); 16x: collider drifts from visual (90% cells vs 73% at 1x); max: collider drifts from visual (90% cells vs 73% at 1x); y4: collider drifts from visual (90% cells vs 73% at 1x); tall16: collider drifts from visual (90% cells vs 73% at 1x) |
| fence | land | xyz | 4x: collider drifts from visual (88% cells vs 76% at 1x); max: collider drifts from visual (93% cells vs 76% at 1x); y4: collider drifts from visual (88% cells vs 76% at 1x); tall16: collider drifts from visual (88% cells vs 76% at 1x) |
| flowers | land | uniform | min: shadow detaches (0.074 m gap on 0.13 m height, 11.5 px) |
| arch_gate | land | xyz | flat16: crossing surfaces 0.85%; tall16: crossing surfaces 0.74% |
| banner | land | uniform | 4x: crossing surfaces 0.66% |
| striped_pillar | land | xyz | x4: collider drifts from visual (22% cells vs 1% at 1x); z4: collider drifts from visual (22% cells vs 1% at 1x) |
| floating_island | land | xyz | x4: collider drifts from visual (24% cells vs 3% at 1x); z4: collider drifts from visual (24% cells vs 3% at 1x); flat16: crossing surfaces 7.01%; tall16: crossing surfaces 0.63% |
| giant_leaf | land | uniform | 4x: collider drifts from visual (66% cells vs 15% at 1x); 16x: collider drifts from visual (68% cells vs 15% at 1x); max: collider drifts from visual (68% cells vs 15% at 1x) |
| moving_platform | contraptions | xz | 4x: crossing surfaces 0.88%; 16x: crossing surfaces 0.92%; max: crossing surfaces 0.94% |
| elevator | contraptions | xz | 4x: crossing surfaces 1.37%; 16x: crossing surfaces 1.43%; max: crossing surfaces 1.58% |
| signal_platform | contraptions | xz | 4x: crossing surfaces 0.87%; 16x: crossing surfaces 0.92%; max: crossing surfaces 0.99% |
| rotating_platform | contraptions | xz | max: zfight 10.63% (near); max: crossing surfaces 2.84% |
| conveyor | contraptions | xz | 16x: crossing surfaces 2.90%; max: crossing surfaces 3.43% |
| rising_liquid | obstacles | xz | min: zfight 25.36% (coplanar, tie-broken by the engine); 1x: zfight 30.89% (coplanar, tie-broken by the engine); max: zfight 33.27% (coplanar, tie-broken by the engine) |
| travel_landing_pad | vehicles | uniform | 4x: collider drifts from visual (36% cells vs 22% at 1x); 16x: collider drifts from visual (41% cells vs 22% at 1x); max: collider drifts from visual (41% cells vs 22% at 1x) |
| snow_machine | contraptions | uniform | 4x: collider drifts from visual (83% cells vs 42% at 1x); 16x: collider drifts from visual (83% cells vs 42% at 1x); max: collider drifts from visual (83% cells vs 42% at 1x) |
| fog_machine | contraptions | uniform | 4x: collider drifts from visual (98% cells vs 20% at 1x); 16x: collider drifts from visual (98% cells vs 20% at 1x); max: collider drifts from visual (98% cells vs 20% at 1x) |
| tide_gauge | water | uniform | min: zfight 0.27% (coplanar); 1x: zfight 0.27% (coplanar); 4x: zfight 0.27% (coplanar, tie-broken by the engine); 16x: zfight 0.27% (coplanar, tie-broken by the engine); max: zfight 0.27% (coplanar, tie-broken by the engine) |
| floating_raft | water | xyz | 4x: collider drifts from visual (67% cells vs 20% at 1x); 16x: collider drifts from visual (67% cells vs 20% at 1x); max: collider drifts from visual (67% cells vs 20% at 1x); y4: collider drifts from visual (67% cells vs 20% at 1x); tall16: collider drifts from visual (67% cells vs 20% at 1x) |
| campfire | land | uniform | min: zfight 1.55% (coplanar); 1x: zfight 1.52% (coplanar); 4x: zfight 1.52% (coplanar, tie-broken by the engine); 16x: zfight 1.58% (coplanar, tie-broken by the engine); max: zfight 1.55% (coplanar, tie-broken by the engine) |
| fun_crumble_meadow_chunk | land | xyz | min: zfight 0.89% (coplanar); min: crossing surfaces 0.26%; 1x: zfight 0.89% (coplanar, tie-broken by the engine); 1x: crossing surfaces 0.26%; 4x: zfight 0.89% (coplanar, tie-broken by the engine); 4x: crossing surfaces 0.26%; 16x: zfight 0.89% (coplanar, tie-broken by the engine); 16x: crossing surfaces 0.26%; max: zfight 0.89% (coplanar, tie-broken by the engine); max: crossing surfaces 0.26%; x4: zfight 1.44% (coplanar, tie-broken by the engine); x4: crossing surfaces 0.38%; y4: zfight 0.28% (coplanar, tie-broken by the engine); y4: crossing surfaces 0.21%; z4: zfight 1.62% (coplanar, tie-broken by the engine); z4: crossing surfaces 0.26%; flat16: zfight 4.71% (coplanar, tie-broken by the engine) |
| fun_crumble_meadow_block | land | xyz | min: zfight 1.29% (coplanar); 1x: zfight 1.29% (coplanar, tie-broken by the engine); 4x: zfight 1.29% (coplanar, tie-broken by the engine); 16x: zfight 1.29% (coplanar, tie-broken by the engine); max: zfight 1.29% (coplanar, tie-broken by the engine); x4: zfight 2.00% (coplanar, tie-broken by the engine); y4: zfight 0.40% (coplanar, tie-broken by the engine); z4: zfight 1.89% (coplanar, tie-broken by the engine); flat16: zfight 5.11% (coplanar, tie-broken by the engine) |
| fun_crumble_meadow_wall | land | xyz | min: zfight 1.13% (coplanar); min: crossing surfaces 0.34%; 1x: zfight 1.13% (coplanar, tie-broken by the engine); 1x: crossing surfaces 0.34%; 4x: zfight 1.13% (coplanar, tie-broken by the engine); 4x: crossing surfaces 0.34%; 16x: zfight 1.13% (coplanar, tie-broken by the engine); 16x: crossing surfaces 0.34%; max: zfight 1.13% (coplanar, tie-broken by the engine); max: crossing surfaces 0.34%; x4: zfight 1.42% (coplanar, tie-broken by the engine); x4: crossing surfaces 0.37%; y4: zfight 0.35% (coplanar, tie-broken by the engine); z4: zfight 2.46% (coplanar, tie-broken by the engine); flat16: zfight 5.47% (coplanar, tie-broken by the engine) |
| elem_oil_puddle | obstacles | xz | 16x: zfight 3.78% (near, tie-broken by the engine); max: zfight 27.97% (near) |
| stable_hay_hurdle | mounts | xyz | min: zfight 0.97% (coplanar); 1x: zfight 0.97% (coplanar, tie-broken by the engine); 4x: zfight 0.97% (coplanar, tie-broken by the engine); 16x: zfight 0.97% (coplanar, tie-broken by the engine); max: zfight 0.97% (coplanar, tie-broken by the engine); x4: zfight 1.39% (coplanar, tie-broken by the engine); y4: zfight 0.32% (coplanar, tie-broken by the engine); z4: zfight 1.23% (coplanar, tie-broken by the engine); flat16: zfight 2.64% (coplanar, tie-broken by the engine) |
| stable_rail_fence | mounts | xyz | 4x: collider drifts from visual (100% cells vs 79% at 1x); 16x: collider drifts from visual (100% cells vs 79% at 1x); max: collider drifts from visual (100% cells vs 79% at 1x); y4: collider drifts from visual (100% cells vs 79% at 1x); tall16: collider drifts from visual (100% cells vs 79% at 1x) |
| sticker_book | items | uniform | 4x: collider drifts from visual (58% cells vs 41% at 1x); 16x: collider drifts from visual (58% cells vs 41% at 1x); max: collider drifts from visual (58% cells vs 41% at 1x) |
| hub_crate_stack | land | uniform | min: zfight 1.11% (coplanar); 1x: zfight 1.11% (coplanar); 4x: zfight 1.11% (coplanar, tie-broken by the engine); 16x: zfight 1.11% (coplanar, tie-broken by the engine); max: zfight 1.11% (coplanar, tie-broken by the engine) |
| garage_tyre_wall | vehicles | xyz | 4x: collider drifts from visual (82% cells vs 38% at 1x); 16x: collider drifts from visual (82% cells vs 38% at 1x); max: collider drifts from visual (82% cells vs 38% at 1x); y4: collider drifts from visual (82% cells vs 38% at 1x); flat16: crossing surfaces 1.03%; tall16: collider drifts from visual (82% cells vs 38% at 1x) |
| satchel_node_goo | items | uniform | 4x: collider drifts from visual (48% cells vs 24% at 1x); 16x: collider drifts from visual (80% cells vs 24% at 1x); max: collider drifts from visual (80% cells vs 24% at 1x) |
| satchel_node_shell | items | uniform | 4x: collider drifts from visual (60% cells vs 35% at 1x); 16x: collider drifts from visual (89% cells vs 35% at 1x); max: collider drifts from visual (89% cells vs 35% at 1x) |
| satchel_node_bone | items | uniform | min: shadow detaches (0.074 m gap on 0.14 m height, 11.5 px); 4x: collider drifts from visual (54% cells vs 27% at 1x); 16x: collider drifts from visual (67% cells vs 27% at 1x); max: collider drifts from visual (67% cells vs 27% at 1x) |
| satchel_node_gem | items | uniform | 4x: collider drifts from visual (93% cells vs 60% at 1x); 16x: collider drifts from visual (93% cells vs 60% at 1x); max: collider drifts from visual (93% cells vs 60% at 1x) |
| shape_cylinder | land | xyz | x4: collider drifts from visual (21% cells vs 1% at 1x); z4: collider drifts from visual (21% cells vs 1% at 1x) |
| shape_disc | land | xyz | x4: collider drifts from visual (21% cells vs 0% at 1x); z4: collider drifts from visual (21% cells vs 0% at 1x) |
| shape_hex | land | xyz | z4: collider drifts from visual (25% cells vs 12% at 1x) |
| shape_octagon | land | xyz | x4: collider drifts from visual (18% cells vs 4% at 1x); z4: collider drifts from visual (18% cells vs 4% at 1x) |
| shape_valley | land | xyz | 4x: no longer walkable (walk 0, jump 0.984); 16x: no longer walkable (walk 0, jump 0); max: no longer walkable (walk 0, jump 0) |
| shape_bullnose | land | xyz | 4x: no longer walkable (walk 0, jump 1); 16x: no longer walkable (walk 0, jump 0); max: no longer walkable (walk 0, jump 0) |
| shape_pyramid | land | xyz | min: collider drifts from visual (14% cells vs 0% at 1x) |
| shape_step_pyramid | land | xyz | 4x: no longer walkable (walk 0, jump 0); 16x: no longer walkable (walk 0, jump 0); max: no longer walkable (walk 0, jump 0) |
| shape_cone | land | xyz | x4: collider drifts from visual (25% cells vs 5% at 1x); z4: collider drifts from visual (25% cells vs 5% at 1x) |
| shape_mesa | land | xyz | x4: collider drifts from visual (26% cells vs 7% at 1x); z4: collider drifts from visual (26% cells vs 7% at 1x) |
| shape_dome | land | xyz | 16x: texture shrinks (density 1.17); max: texture shrinks (density 1.17) |
| shape_bowl | land | xyz | x4: collider drifts from visual (21% cells vs 0% at 1x); z4: collider drifts from visual (21% cells vs 0% at 1x) |
| shape_crater | land | xyz | x4: collider drifts from visual (25% cells vs 1% at 1x); z4: collider drifts from visual (25% cells vs 1% at 1x) |
| shape_torus | land | xyz | x4: collider drifts from visual (65% cells vs 1% at 1x); z4: collider drifts from visual (65% cells vs 1% at 1x) |
| shape_ring_floor | land | xyz | x4: collider drifts from visual (43% cells vs 1% at 1x); z4: collider drifts from visual (43% cells vs 1% at 1x) |
| shape_curved_wall | land | xyz | x4: collider drifts from visual (57% cells vs 8% at 1x); z4: collider drifts from visual (58% cells vs 8% at 1x) |
| shape_ring_wall | land | xyz | x4: collider drifts from visual (57% cells vs 1% at 1x); z4: collider drifts from visual (57% cells vs 1% at 1x) |
| shape_cliff_corner | land | xyz | x4: collider drifts from visual (28% cells vs 10% at 1x); z4: collider drifts from visual (27% cells vs 10% at 1x) |
| shape_stairs_wide | land | xyz | max: no longer walkable (walk 0, jump 0.998) |
| shape_island | land | xyz | x4: collider drifts from visual (22% cells vs 1% at 1x); z4: collider drifts from visual (22% cells vs 1% at 1x); flat16: crossing surfaces 8.00%; tall16: crossing surfaces 0.99% |
| shape_boulder | land | xyz | 4x: collider drifts from visual (50% cells vs 37% at 1x); 16x: collider drifts from visual (50% cells vs 37% at 1x); max: collider drifts from visual (50% cells vs 37% at 1x); y4: collider drifts from visual (51% cells vs 37% at 1x); tall16: collider drifts from visual (52% cells vs 37% at 1x) |
| terrain_ribbon | land | uniform | max: crossing surfaces 0.27% |

## champ (29)

| part | category | mode | issues |
|---|---|---|---|
| fun_crumble_champ_chunk | land | xyz | min: crossing surfaces 1.49%; 1x: crossing surfaces 1.49%; 4x: crossing surfaces 1.49%; 4x: collider drifts from visual (41% cells vs 16% at 1x); 16x: crossing surfaces 1.49%; 16x: collider drifts from visual (41% cells vs 16% at 1x); max: crossing surfaces 1.49%; max: collider drifts from visual (41% cells vs 16% at 1x); x4: crossing surfaces 1.50%; y4: crossing surfaces 0.53%; z4: crossing surfaces 1.50% |
| fun_crumble_champ_wall | land | xyz | min: crossing surfaces 1.04%; 1x: crossing surfaces 1.04%; 4x: crossing surfaces 1.04%; 16x: crossing surfaces 1.04%; max: crossing surfaces 1.04%; x4: crossing surfaces 1.23%; y4: crossing surfaces 0.36% |
| champ_coach_klaxon | enemies | uniform | min: zfight 0.25% (coplanar, tie-broken by the engine); 1x: zfight 0.25% (coplanar, tie-broken by the engine); 4x: zfight 0.25% (coplanar, tie-broken by the engine); 16x: zfight 0.25% (coplanar, tie-broken by the engine); max: zfight 0.25% (coplanar, tie-broken by the engine) |
| champ_grand_champion | enemies | uniform | min: zfight 0.23% (coplanar); min: crossing surfaces 0.25%; 1x: zfight 0.23% (coplanar, tie-broken by the engine); 1x: crossing surfaces 0.25%; 4x: zfight 0.23% (coplanar, tie-broken by the engine); 4x: crossing surfaces 0.25%; 16x: zfight 0.23% (coplanar, tie-broken by the engine); 16x: crossing surfaces 0.25%; max: zfight 0.23% (coplanar, tie-broken by the engine); max: crossing surfaces 0.25% |
| champ_hockey_net | sports | xyz | flat16: crossing surfaces 0.35% |
| champ_golf_hole | sports | xyz | flat16: crossing surfaces 1.57% |
| champ_volleyball_net | sports | xyz | min: zfight 1.30% (coplanar); 1x: zfight 1.30% (coplanar); 4x: zfight 1.30% (coplanar); 16x: zfight 1.30% (coplanar); max: zfight 1.30% (coplanar); x4: zfight 1.49% (coplanar); y4: zfight 0.43% (coplanar); z4: zfight 2.04% (coplanar); flat16: zfight 3.63% (coplanar) |
| champ_curling_house | sports | xyz | 16x: collider drifts from visual (88% cells vs 1% at 1x); max: collider drifts from visual (88% cells vs 1% at 1x); x4: collider drifts from visual (22% cells vs 1% at 1x); z4: collider drifts from visual (22% cells vs 1% at 1x); tall16: collider drifts from visual (88% cells vs 1% at 1x) |
| champ_trick_ring | sports | xyz | flat16: crossing surfaces 5.41%; tall16: crossing surfaces 2.56% |
| champ_pitch | land | xyz | flat16: zfight 14.40% (coplanar, tie-broken by the engine) |
| champ_clay_court | land | xyz | 16x: collider drifts from visual (13% cells vs 0% at 1x); max: collider drifts from visual (13% cells vs 0% at 1x); tall16: collider drifts from visual (13% cells vs 0% at 1x) |
| champ_ice_rink | land | xyz | min: zfight 0.81% (coplanar); min: crossing surfaces 0.71%; 1x: zfight 0.81% (coplanar); 1x: crossing surfaces 0.72%; 4x: zfight 0.81% (coplanar, tie-broken by the engine); 4x: crossing surfaces 0.72%; 16x: zfight 0.81% (coplanar, tie-broken by the engine); 16x: crossing surfaces 0.72%; max: zfight 0.81% (coplanar, tie-broken by the engine); max: crossing surfaces 0.72%; x4: zfight 1.38% (coplanar); x4: crossing surfaces 0.57%; y4: zfight 0.52% (coplanar, tie-broken by the engine); y4: crossing surfaces 0.38%; z4: zfight 1.75% (coplanar); z4: crossing surfaces 0.46%; flat16: zfight 3.11% (coplanar); tall16: zfight 0.31% (coplanar, tie-broken by the engine) |
| champ_hardwood_floor | land | xyz | flat16: zfight 1.27% (near, tie-broken by the engine) |
| champ_bleachers | land | xyz | min: 35868 tris; 1x: 35868 tris; x4: 35868 tris; flat16: 35868 tris; tall16: 35868 tris |
| champ_foam_pit | land | xyz | 4x: collider drifts from visual (82% cells vs 40% at 1x); 4x: no longer walkable (walk 0, jump 0); 16x: collider drifts from visual (82% cells vs 40% at 1x); 16x: no longer walkable (walk 0, jump 0); max: collider drifts from visual (82% cells vs 40% at 1x); max: no longer walkable (walk 0, jump 0); y4: collider drifts from visual (86% cells vs 40% at 1x); tall16: collider drifts from visual (86% cells vs 40% at 1x) |
| champ_climbing_wall | land | xyz | flat16: crossing surfaces 0.24% |
| champ_pool_lane | land | xyz | min: 22312 tris; 1x: 22312 tris; 4x: 22312 tris; 16x: 22312 tris; x4: 22312 tris; y4: 22312 tris; z4: 22312 tris; flat16: 22312 tris; tall16: 22312 tris |
| champ_ski_ramp | land | xyz | min: zfight 0.28% (coplanar, tie-broken by the engine); 1x: zfight 0.28% (coplanar, tie-broken by the engine); 4x: zfight 0.28% (coplanar, tie-broken by the engine); 16x: zfight 0.28% (coplanar, tie-broken by the engine); max: zfight 0.28% (coplanar, tie-broken by the engine); max: no longer walkable (walk 0, jump 0.999); x4: zfight 0.38% (coplanar, tie-broken by the engine); y4: zfight 0.41% (coplanar, tie-broken by the engine); tall16: zfight 0.45% (coplanar, tie-broken by the engine) |
| champ_half_pipe | land | xyz | min: crossing surfaces 0.52%; 1x: crossing surfaces 0.52%; 4x: crossing surfaces 0.52%; 16x: crossing surfaces 0.52%; max: crossing surfaces 0.52%; x4: crossing surfaces 0.54%; y4: crossing surfaces 1.29%; z4: crossing surfaces 0.24%; flat16: crossing surfaces 0.30%; tall16: crossing surfaces 1.72% |
| champ_vert_ramp | land | xyz | tall16: crossing surfaces 0.20% |
| champ_tyre_run | land | xyz | 16x: collider drifts from visual (90% cells vs 55% at 1x); max: collider drifts from visual (90% cells vs 55% at 1x); tall16: collider drifts from visual (90% cells vs 55% at 1x) |
| champ_monkey_bars | land | xyz | flat16: crossing surfaces 3.12% |
| champ_rope_net | land | xyz | 4x: no longer walkable (walk 0, jump 1); 16x: no longer walkable (walk 0, jump 0); max: no longer walkable (walk 0, jump 0) |
| champ_bowling_lane | land | xyz | flat16: zfight 2.51% (coplanar, tie-broken by the engine) |
| champ_diving_board | land | xyz | min: zfight 1.38% (coplanar, tie-broken by the engine); min: crossing surfaces 0.39%; 1x: zfight 1.38% (coplanar, tie-broken by the engine); 1x: crossing surfaces 0.39%; 4x: zfight 1.38% (coplanar, tie-broken by the engine); 4x: crossing surfaces 0.39%; 16x: zfight 1.38% (coplanar, tie-broken by the engine); 16x: crossing surfaces 0.39%; max: zfight 1.38% (coplanar, tie-broken by the engine); max: crossing surfaces 0.39%; x4: zfight 1.91% (coplanar, tie-broken by the engine); y4: zfight 1.04% (coplanar, tie-broken by the engine); z4: zfight 1.79% (coplanar, tie-broken by the engine); z4: crossing surfaces 0.44%; flat16: zfight 3.23% (coplanar, tie-broken by the engine); tall16: zfight 0.88% (coplanar, tie-broken by the engine) |
| champ_trampoline | contraptions | uniform | 4x: collider drifts from visual (29% cells vs 15% at 1x); 4x: no longer walkable (walk 0, jump 0); 16x: collider drifts from visual (29% cells vs 15% at 1x); 16x: no longer walkable (walk 0, jump 0); max: collider drifts from visual (29% cells vs 15% at 1x); max: no longer walkable (walk 0, jump 0) |
| champ_treadmill | contraptions | xyz | x4: zfight 0.23% (coplanar, tie-broken by the engine); y4: zfight 0.37% (coplanar, tie-broken by the engine); tall16: zfight 0.53% (coplanar, tie-broken by the engine) |
| champ_minigolf_loop | contraptions | xyz | min: collider drifts from visual (25% cells vs 7% at 1x); flat16: crossing surfaces 0.21% |
| champ_hurdle | contraptions | xyz | min: zfight 1.01% (coplanar); 1x: zfight 1.01% (coplanar); 4x: zfight 1.01% (coplanar); 16x: zfight 1.01% (coplanar, tie-broken by the engine); max: zfight 1.01% (coplanar, tie-broken by the engine); x4: zfight 0.83% (coplanar, tie-broken by the engine); y4: zfight 1.35% (coplanar); z4: zfight 0.84% (coplanar); tall16: zfight 1.48% (coplanar, tie-broken by the engine) |

## tide (20)

| part | category | mode | issues |
|---|---|---|---|
| fun_crumble_tide_chunk | land | xyz | 4x: collider drifts from visual (51% cells vs 15% at 1x); 16x: collider drifts from visual (51% cells vs 15% at 1x); max: collider drifts from visual (51% cells vs 15% at 1x); y4: collider drifts from visual (51% cells vs 15% at 1x); tall16: collider drifts from visual (51% cells vs 15% at 1x) |
| tide_brine_bess | enemies | uniform | min: crossing surfaces 0.21%; 1x: crossing surfaces 0.22%; 4x: crossing surfaces 0.22%; 16x: crossing surfaces 0.22%; max: crossing surfaces 0.22% |
| tide_maelstrom_kraken | enemies | uniform | min: crossing surfaces 0.27%; 1x: crossing surfaces 0.27%; 4x: crossing surfaces 0.27%; 16x: crossing surfaces 0.27%; max: crossing surfaces 0.28% |
| tide_pier_post | land | xyz | tall16: crossing surfaces 2.10% |
| tide_dock_planks | land | xyz | min: zfight 0.34% (coplanar, tie-broken by the engine); 1x: zfight 0.34% (coplanar, tie-broken by the engine); 4x: zfight 0.34% (coplanar, tie-broken by the engine); 16x: zfight 0.34% (coplanar, tie-broken by the engine); max: zfight 0.34% (coplanar, tie-broken by the engine); y4: zfight 1.31% (coplanar, tie-broken by the engine); z4: zfight 0.52% (coplanar, tie-broken by the engine); tall16: zfight 1.81% (coplanar, tie-broken by the engine) |
| tide_crows_nest | land | xyz | y4: crossing surfaces 0.36%; tall16: crossing surfaces 0.43% |
| tide_sand_cay | land | xyz | min: zfight 0.23% (coplanar); 1x: zfight 0.23% (coplanar); 4x: zfight 0.23% (coplanar); 16x: zfight 0.23% (coplanar); 16x: no longer walkable (walk 0.01, jump 1); max: zfight 0.23% (coplanar); max: no longer walkable (walk 0, jump 1); x4: zfight 0.25% (coplanar); y4: zfight 0.34% (coplanar); flat16: crossing surfaces 0.66%; tall16: zfight 0.38% (coplanar) |
| tide_reef_block | land | xyz | flat16: crossing surfaces 1.80% |
| tide_palm | land | xyz | min: crossing surfaces 0.55%; 1x: crossing surfaces 0.55%; 4x: crossing surfaces 0.55%; 16x: crossing surfaces 0.55%; max: crossing surfaces 0.55%; x4: crossing surfaces 1.04%; y4: crossing surfaces 0.40%; z4: crossing surfaces 1.04%; flat16: crossing surfaces 3.00%; tall16: crossing surfaces 0.55% |
| tide_tide_pool | land | xyz | x4: crossing surfaces 0.84%; z4: crossing surfaces 0.98%; flat16: crossing surfaces 3.95% |
| tide_treasure_pile | land | xyz | min: zfight 0.38% (coplanar); 1x: zfight 0.38% (coplanar, tie-broken by the engine); 4x: zfight 0.38% (coplanar, tie-broken by the engine); 16x: zfight 0.38% (coplanar, tie-broken by the engine); max: zfight 0.38% (coplanar, tie-broken by the engine); x4: zfight 0.48% (coplanar, tie-broken by the engine); z4: zfight 0.50% (coplanar, tie-broken by the engine); flat16: zfight 0.70% (coplanar, tie-broken by the engine); flat16: crossing surfaces 2.25% |
| tide_lighthouse | land | xyz | x4: collider drifts from visual (44% cells vs 29% at 1x); y4: crossing surfaces 0.46%; z4: collider drifts from visual (44% cells vs 29% at 1x); tall16: crossing surfaces 0.53% |
| tide_sea_cave_arch | land | xyz | x4: crossing surfaces 1.43%; flat16: crossing surfaces 8.23%; tall16: crossing surfaces 0.46% |
| tide_rock_islet | land | xyz | flat16: crossing surfaces 0.22% |
| tide_barrel_stack | land | xyz | min: zfight 0.56% (coplanar); 1x: zfight 0.56% (coplanar, tie-broken by the engine); 4x: zfight 0.56% (coplanar, tie-broken by the engine); 16x: zfight 0.56% (coplanar, tie-broken by the engine); max: zfight 0.56% (coplanar, tie-broken by the engine); x4: zfight 0.64% (coplanar, tie-broken by the engine); y4: zfight 0.25% (coplanar, tie-broken by the engine); z4: zfight 0.64% (coplanar, tie-broken by the engine); flat16: zfight 0.91% (coplanar, tie-broken by the engine) |
| tide_anchor_monument | land | xyz | z4: crossing surfaces 0.28%; flat16: crossing surfaces 1.22% |
| tide_cannon_emplacement | land | xyz | 4x: collider drifts from visual (96% cells vs 70% at 1x); 16x: collider drifts from visual (96% cells vs 70% at 1x); max: collider drifts from visual (96% cells vs 70% at 1x); y4: collider drifts from visual (96% cells vs 70% at 1x); flat16: crossing surfaces 0.77%; tall16: crossing surfaces 0.28%; tall16: collider drifts from visual (96% cells vs 70% at 1x) |
| tide_cannonball_pile | land | xyz | 4x: collider drifts from visual (100% cells vs 81% at 1x); 16x: collider drifts from visual (100% cells vs 81% at 1x); max: collider drifts from visual (100% cells vs 81% at 1x); y4: collider drifts from visual (100% cells vs 81% at 1x); tall16: collider drifts from visual (100% cells vs 81% at 1x) |
| tide_shell_hut | land | xyz | y4: crossing surfaces 0.43%; flat16: crossing surfaces 2.88%; tall16: crossing surfaces 1.34% |
| tide_bubble_column | contraptions | xyz | 4x: collider drifts from visual (58% cells vs 27% at 1x); 16x: collider drifts from visual (62% cells vs 27% at 1x); max: collider drifts from visual (62% cells vs 27% at 1x); x4: collider drifts from visual (44% cells vs 27% at 1x); y4: collider drifts from visual (58% cells vs 27% at 1x); z4: collider drifts from visual (40% cells vs 27% at 1x); tall16: crossing surfaces 1.52%; tall16: collider drifts from visual (62% cells vs 27% at 1x) |

## dune (18)

| part | category | mode | issues |
|---|---|---|---|
| dune_pharaoh_solstice | enemies | uniform | min: crossing surfaces 4.72%; 1x: crossing surfaces 4.72%; 4x: crossing surfaces 4.66%; 16x: crossing surfaces 4.64%; max: crossing surfaces 4.65% |
| dune_dune_ridge | land | xyz | max: no longer walkable (walk 0.321, jump 1) |
| dune_tomb_stairs | land | xyz | min: zfight 0.84% (coplanar); 1x: zfight 0.84% (coplanar, tie-broken by the engine); 4x: zfight 0.51% (coplanar, tie-broken by the engine); x4: zfight 0.27% (coplanar, tie-broken by the engine); y4: zfight 0.58% (coplanar, tie-broken by the engine); z4: zfight 1.39% (coplanar, tie-broken by the engine) |
| dune_lotus_column | land | xyz | tall16: zfight 1.00% (near, tie-broken by the engine) |
| dune_broken_column | land | xyz | z4: collider drifts from visual (74% cells vs 50% at 1x) |
| dune_step_pyramid | land | xyz | 4x: no longer walkable (walk 0, jump 0); 16x: no longer walkable (walk 0, jump 0); max: no longer walkable (walk 0, jump 0) |
| dune_smooth_pyramid | land | xyz | max: no longer walkable (walk 0, jump 0.997); x4: crossing surfaces 0.51%; z4: crossing surfaces 0.51%; flat16: crossing surfaces 0.43%; tall16: crossing surfaces 1.78% |
| dune_sphinx_statue | land | xyz | min: crossing surfaces 0.29%; 1x: crossing surfaces 0.29%; 4x: crossing surfaces 0.29%; 16x: crossing surfaces 0.29%; max: crossing surfaces 0.29%; x4: crossing surfaces 0.43%; y4: zfight 0.82% (coplanar, tie-broken by the engine); y4: crossing surfaces 0.36%; z4: crossing surfaces 0.32%; tall16: zfight 1.40% (coplanar, tie-broken by the engine); tall16: crossing surfaces 0.40% |
| dune_jackal_statue | land | xyz | min: crossing surfaces 0.27%; 1x: crossing surfaces 0.27%; 4x: crossing surfaces 0.27%; 16x: crossing surfaces 0.27%; max: crossing surfaces 0.27%; x4: crossing surfaces 0.28%; z4: crossing surfaces 0.44% |
| dune_sand_arch | land | xyz | flat16: crossing surfaces 2.82% |
| dune_market_awning | land | xyz | y4: crossing surfaces 0.27%; tall16: crossing surfaces 0.36% |
| dune_urn_cluster | land | xyz | min: crossing surfaces 2.97%; 1x: crossing surfaces 2.97%; 4x: crossing surfaces 2.97%; 16x: crossing surfaces 2.97%; max: crossing surfaces 2.97%; x4: crossing surfaces 3.36%; y4: crossing surfaces 5.77%; z4: crossing surfaces 3.19%; tall16: crossing surfaces 6.45% |
| dune_mesa_rock | land | xyz | x4: collider drifts from visual (38% cells vs 22% at 1x); z4: collider drifts from visual (38% cells vs 22% at 1x) |
| dune_sundial | land | xyz | x4: collider drifts from visual (28% cells vs 10% at 1x); z4: collider drifts from visual (28% cells vs 10% at 1x) |
| dune_sun_shrine | land | xyz | y4: crossing surfaces 0.22% |
| dune_quicksand | contraptions | xz | max: zfight 0.73% (near) |
| dune_sand_river | contraptions | xz | max: zfight 9.54% (coplanar, tie-broken by the engine) |
| dune_spike_floor | contraptions | xz | max: zfight 5.14% (near, tie-broken by the engine) |

## cloud (16)

| part | category | mode | issues |
|---|---|---|---|
| cloud_quartermaster_squall | enemies | uniform | min: zfight 0.42% (coplanar); 1x: zfight 0.42% (coplanar); 4x: zfight 0.42% (coplanar); 16x: zfight 0.42% (coplanar); max: zfight 0.42% (coplanar) |
| cloud_admiral_cumulo | enemies | uniform | min: zfight 0.42% (coplanar); 1x: zfight 0.42% (coplanar); 4x: zfight 0.42% (coplanar); 16x: zfight 0.42% (coplanar); max: zfight 0.42% (coplanar) |
| cloud_sky_island | land | xyz | min: zfight 2.47% (coplanar); 1x: zfight 2.47% (coplanar, tie-broken by the engine); 4x: zfight 2.47% (coplanar, tie-broken by the engine); 16x: zfight 2.47% (coplanar, tie-broken by the engine); max: zfight 2.47% (coplanar, tie-broken by the engine); x4: zfight 2.73% (coplanar, tie-broken by the engine); x4: collider drifts from visual (24% cells vs 11% at 1x); y4: zfight 1.19% (coplanar, tie-broken by the engine); z4: zfight 2.74% (coplanar, tie-broken by the engine); z4: collider drifts from visual (25% cells vs 11% at 1x); flat16: zfight 3.27% (coplanar, tie-broken by the engine); flat16: crossing surfaces 1.29%; tall16: zfight 0.38% (coplanar, tie-broken by the engine); tall16: crossing surfaces 1.60% |
| cloud_sky_islet | land | xyz | min: zfight 2.32% (coplanar); 1x: zfight 2.32% (coplanar, tie-broken by the engine); 4x: zfight 2.32% (coplanar, tie-broken by the engine); 16x: zfight 2.32% (coplanar, tie-broken by the engine); max: zfight 2.32% (coplanar, tie-broken by the engine); x4: zfight 2.61% (coplanar, tie-broken by the engine); x4: collider drifts from visual (24% cells vs 11% at 1x); y4: zfight 1.06% (coplanar, tie-broken by the engine); z4: zfight 2.62% (coplanar, tie-broken by the engine); z4: collider drifts from visual (25% cells vs 11% at 1x); flat16: zfight 3.27% (coplanar, tie-broken by the engine); flat16: crossing surfaces 0.31%; tall16: zfight 0.33% (coplanar, tie-broken by the engine); tall16: crossing surfaces 1.38% |
| cloud_island_hill | land | xyz | min: zfight 10.87% (coplanar); 1x: zfight 10.87% (coplanar, tie-broken by the engine); 4x: zfight 10.87% (coplanar, tie-broken by the engine); 16x: zfight 10.87% (coplanar, tie-broken by the engine); max: zfight 10.87% (coplanar, tie-broken by the engine); x4: zfight 11.34% (coplanar, tie-broken by the engine); y4: zfight 6.91% (coplanar, tie-broken by the engine); z4: zfight 11.34% (coplanar, tie-broken by the engine); flat16: zfight 12.00% (coplanar, tie-broken by the engine); flat16: crossing surfaces 1.44%; tall16: zfight 2.65% (coplanar, tie-broken by the engine) |
| cloud_cloud_floor | land | xyz | min: crossing surfaces 7.23%; 1x: crossing surfaces 7.23%; 4x: crossing surfaces 7.23%; 4x: collider drifts from visual (66% cells vs 37% at 1x); 16x: crossing surfaces 7.23%; 16x: collider drifts from visual (66% cells vs 37% at 1x); max: crossing surfaces 7.24%; max: collider drifts from visual (66% cells vs 37% at 1x); x4: crossing surfaces 7.21%; y4: collider drifts from visual (66% cells vs 37% at 1x); z4: crossing surfaces 7.40%; flat16: crossing surfaces 9.47%; tall16: collider drifts from visual (66% cells vs 37% at 1x) |
| cloud_cloud_puff | land | xyz | 4x: collider drifts from visual (62% cells vs 28% at 1x); 16x: collider drifts from visual (62% cells vs 28% at 1x); max: collider drifts from visual (62% cells vs 28% at 1x); x4: crossing surfaces 5.80%; y4: collider drifts from visual (62% cells vs 28% at 1x); z4: crossing surfaces 5.89%; flat16: crossing surfaces 7.32%; tall16: collider drifts from visual (60% cells vs 28% at 1x) |
| cloud_cloud_stairs | land | xyz | min: crossing surfaces 0.50%; 1x: crossing surfaces 0.50%; x4: crossing surfaces 1.12%; z4: crossing surfaces 1.81%; flat16: crossing surfaces 3.81% |
| cloud_deck_floor | land | xyz | min: zfight 0.91% (coplanar, tie-broken by the engine); 1x: zfight 0.91% (coplanar, tie-broken by the engine); 4x: zfight 0.91% (coplanar, tie-broken by the engine); 16x: zfight 0.91% (coplanar, tie-broken by the engine); max: zfight 0.91% (coplanar, tie-broken by the engine); x4: zfight 1.27% (coplanar, tie-broken by the engine); y4: zfight 1.58% (coplanar, tie-broken by the engine); z4: zfight 0.24% (coplanar, tie-broken by the engine); tall16: zfight 1.93% (coplanar, tie-broken by the engine) |
| cloud_academy_tower | land | xyz | min: crossing surfaces 0.23%; 1x: crossing surfaces 0.23%; 4x: crossing surfaces 0.23%; 16x: crossing surfaces 0.23%; max: crossing surfaces 0.30%; x4: crossing surfaces 0.68%; x4: collider drifts from visual (28% cells vs 14% at 1x); y4: crossing surfaces 2.12%; z4: crossing surfaces 0.39%; z4: collider drifts from visual (28% cells vs 14% at 1x); tall16: crossing surfaces 4.75% |
| cloud_academy_gate | land | xyz | flat16: crossing surfaces 0.88% |
| cloud_sky_beacon | land | xyz | x4: collider drifts from visual (67% cells vs 44% at 1x); z4: collider drifts from visual (66% cells vs 44% at 1x) |
| cloud_balloon_cluster | land | xyz | flat16: crossing surfaces 2.42%; tall16: crossing surfaces 0.35% |
| cloud_cargo_stack | land | xyz | x4: collider drifts from visual (18% cells vs 1% at 1x) |
| cloud_anchor_decor | land | xyz | flat16: crossing surfaces 0.28% |
| cloud_sky_windmill | land | xyz | x4: crossing surfaces 0.62%; z4: collider drifts from visual (82% cells vs 50% at 1x); flat16: crossing surfaces 0.31% |

## crumb (14)

| part | category | mode | issues |
|---|---|---|---|
| crumb_fridge_yeti | enemies | uniform | min: crossing surfaces 0.81%; 1x: crossing surfaces 0.81%; 4x: crossing surfaces 0.81%; 16x: crossing surfaces 0.81%; max: crossing surfaces 0.81% |
| crumb_cookie_spiral | land | uniform | 4x: no longer walkable (walk 0, jump 0.058); 16x: no longer walkable (walk 0, jump 0); max: no longer walkable (walk 0, jump 0) |
| crumb_cheese_ramp | land | xyz | flat16: crossing surfaces 0.23% |
| crumb_bread_loaf | land | xyz | max: no longer walkable (walk 0, jump 0.003); x4: crossing surfaces 0.39%; flat16: crossing surfaces 0.95% |
| crumb_cake_tiers | land | uniform | min: 29416 tris; 1x: 29416 tris; 4x: 29416 tris; 16x: 29416 tris |
| crumb_jam_jar | land | uniform | min: zfight 2.31% (coplanar); 1x: zfight 2.31% (coplanar, tie-broken by the engine); 4x: zfight 2.31% (coplanar, tie-broken by the engine); 16x: zfight 2.31% (coplanar, tie-broken by the engine); max: zfight 2.31% (coplanar, tie-broken by the engine) |
| crumb_mixing_bowl | land | uniform | min: crossing surfaces 0.49%; 1x: crossing surfaces 0.49%; 4x: crossing surfaces 0.49%; 16x: crossing surfaces 0.49%; max: crossing surfaces 0.49% |
| crumb_pie_hill | land | uniform | 4x: no longer walkable (walk 0.038, jump 1); 16x: no longer walkable (walk 0.035, jump 1); max: no longer walkable (walk 0, jump 0.082) |
| crumb_licorice_curve | land | uniform | min: zfight 3.92% (coplanar); 1x: zfight 3.92% (coplanar, tie-broken by the engine); 4x: zfight 3.92% (coplanar, tie-broken by the engine); 4x: collider drifts from visual (33% cells vs 14% at 1x); 16x: zfight 3.92% (coplanar, tie-broken by the engine); 16x: collider drifts from visual (33% cells vs 14% at 1x); max: zfight 3.92% (coplanar, tie-broken by the engine); max: collider drifts from visual (33% cells vs 14% at 1x) |
| crumb_cereal_ring | land | uniform | 4x: collider drifts from visual (68% cells vs 34% at 1x); 16x: collider drifts from visual (70% cells vs 34% at 1x); max: collider drifts from visual (70% cells vs 34% at 1x) |
| crumb_tea_towel_slope | land | xyz | max: no longer walkable (walk 0, jump 0.999); flat16: crossing surfaces 1.42%; tall16: crossing surfaces 2.79% |
| crumb_cupcake_mound | land | uniform | min: zfight 0.22% (coplanar, tie-broken by the engine); 1x: zfight 0.22% (coplanar, tie-broken by the engine); 4x: zfight 0.22% (coplanar, tie-broken by the engine); 16x: zfight 0.22% (coplanar, tie-broken by the engine); max: zfight 0.22% (coplanar, tie-broken by the engine) |
| crumb_jelly_tower | land | uniform | min: shadow detaches (0.074 m gap on 0.11 m height, 11.5 px) |
| crumb_fork_fence | land | xyz | 4x: collider drifts from visual (100% cells vs 86% at 1x); 16x: collider drifts from visual (100% cells vs 86% at 1x); max: collider drifts from visual (100% cells vs 86% at 1x); y4: collider drifts from visual (100% cells vs 86% at 1x); tall16: collider drifts from visual (100% cells vs 86% at 1x) |

## frost (14)

| part | category | mode | issues |
|---|---|---|---|
| frost_ski_jump | land | xyz | tall16: zfight 0.71% (coplanar, tie-broken by the engine) |
| frost_mogul_field | land | xyz | 4x: no longer walkable (walk 0, jump 0); 16x: no longer walkable (walk 0, jump 0); max: no longer walkable (walk 0, jump 0) |
| frost_sled_chute | land | xyz | 4x: no longer walkable (walk 0, jump 0.987); 16x: no longer walkable (walk 0, jump 0); max: no longer walkable (walk 0, jump 0) |
| frost_frozen_pond | land | xyz | 4x: collider drifts from visual (99% cells vs 14% at 1x); 16x: collider drifts from visual (99% cells vs 14% at 1x); max: collider drifts from visual (99% cells vs 14% at 1x); x4: collider drifts from visual (31% cells vs 14% at 1x); y4: collider drifts from visual (99% cells vs 14% at 1x); z4: collider drifts from visual (32% cells vs 14% at 1x); tall16: collider drifts from visual (99% cells vs 14% at 1x) |
| frost_pine_grove | land | xyz | flat16: crossing surfaces 0.21% |
| frost_crag_rock | land | xyz | tall16: crossing surfaces 0.52% |
| frost_aurora_crystals | land | xyz | tall16: crossing surfaces 0.83% |
| frost_chalet | land | xyz | flat16: crossing surfaces 7.00%; tall16: zfight 0.35% (near, tie-broken by the engine); tall16: crossing surfaces 10.92% |
| frost_bunting_poles | land | xyz | flat16: crossing surfaces 0.29% |
| frost_igloo | land | xyz | y4: crossing surfaces 0.69%; flat16: crossing surfaces 7.68%; tall16: crossing surfaces 1.12% |
| frost_log_fence | land | xyz | 4x: collider drifts from visual (100% cells vs 61% at 1x); 16x: collider drifts from visual (100% cells vs 61% at 1x); max: collider drifts from visual (100% cells vs 61% at 1x); x4: crossing surfaces 1.10%; y4: collider drifts from visual (100% cells vs 61% at 1x); tall16: collider drifts from visual (100% cells vs 61% at 1x) |
| frost_snowman_deco | land | xyz | min: zfight 0.44% (coplanar); 1x: zfight 0.44% (coplanar); 4x: zfight 0.44% (coplanar); 16x: zfight 0.44% (coplanar); max: zfight 0.44% (coplanar); x4: zfight 0.46% (coplanar); x4: crossing surfaces 0.45%; y4: zfight 0.47% (coplanar); y4: crossing surfaces 0.35%; z4: zfight 0.32% (coplanar); z4: crossing surfaces 0.33%; flat16: zfight 0.26% (coplanar); flat16: crossing surfaces 1.17%; tall16: zfight 0.47% (coplanar); tall16: crossing surfaces 0.48% |
| frost_aurora_arch | land | xyz | tall16: zfight 4.22% (near, tie-broken by the engine); tall16: crossing surfaces 9.55% |
| frost_ice_ledge | land | xyz | 4x: collider drifts from visual (100% cells vs 0% at 1x); 16x: collider drifts from visual (100% cells vs 0% at 1x); max: collider drifts from visual (100% cells vs 0% at 1x); y4: collider drifts from visual (100% cells vs 0% at 1x); tall16: collider drifts from visual (100% cells vs 0% at 1x) |

## fern (11)

| part | category | mode | issues |
|---|---|---|---|
| fern_grumblejaw | enemies | uniform | min: crossing surfaces 0.74%; 1x: crossing surfaces 0.74%; 4x: crossing surfaces 0.74%; 16x: crossing surfaces 0.74%; max: crossing surfaces 0.74% |
| fern_mossy_slab | land | xyz | 4x: collider drifts from visual (33% cells vs 0% at 1x); 16x: collider drifts from visual (33% cells vs 0% at 1x); max: collider drifts from visual (33% cells vs 0% at 1x); y4: collider drifts from visual (33% cells vs 0% at 1x); tall16: collider drifts from visual (33% cells vs 0% at 1x) |
| fern_palm_tree | land | uniform | min: crossing surfaces 1.27%; 1x: crossing surfaces 1.27%; 4x: crossing surfaces 1.27%; 16x: crossing surfaces 1.27%; max: crossing surfaces 1.27% |
| fern_flower_bush | land | uniform | 4x: collider drifts from visual (66% cells vs 34% at 1x); 16x: collider drifts from visual (66% cells vs 34% at 1x); max: collider drifts from visual (66% cells vs 34% at 1x) |
| fern_palm_log_bridge | land | xyz | 4x: collider drifts from visual (67% cells vs 27% at 1x); 16x: collider drifts from visual (74% cells vs 27% at 1x); max: collider drifts from visual (74% cells vs 27% at 1x); y4: collider drifts from visual (67% cells vs 27% at 1x); flat16: crossing surfaces 1.92%; tall16: collider drifts from visual (74% cells vs 27% at 1x) |
| fern_treetop_walkway | land | xyz | min: zfight 0.42% (coplanar, tie-broken by the engine); 1x: zfight 0.42% (coplanar, tie-broken by the engine); 4x: zfight 0.42% (coplanar, tie-broken by the engine); 16x: zfight 0.42% (coplanar, tie-broken by the engine); max: zfight 0.42% (coplanar, tie-broken by the engine); x4: zfight 0.48% (coplanar, tie-broken by the engine); z4: zfight 0.53% (coplanar, tie-broken by the engine); flat16: zfight 0.75% (coplanar, tie-broken by the engine) |
| fern_rib_tunnel | land | xyz | flat16: crossing surfaces 1.33% |
| fern_ribcage_frame | land | xyz | x4: collider drifts from visual (40% cells vs 28% at 1x); z4: crossing surfaces 1.86%; flat16: crossing surfaces 5.56% |
| fern_glyph_pillar | land | xyz | tall16: crossing surfaces 0.31% |
| fern_amber_block | land | xyz | x4: crossing surfaces 1.55%; z4: crossing surfaces 1.47%; flat16: crossing surfaces 1.86% |
| fern_rising_floor | contraptions | xz | 4x: crossing surfaces 0.28%; 16x: crossing surfaces 1.10%; max: crossing surfaces 1.18% |

## fold (11)

| part | category | mode | issues |
|---|---|---|---|
| fold_craft_table | land | xyz | 4x: collider drifts from visual (14% cells vs 0% at 1x); 16x: collider drifts from visual (14% cells vs 0% at 1x); max: collider drifts from visual (14% cells vs 0% at 1x); y4: collider drifts from visual (14% cells vs 0% at 1x); tall16: collider drifts from visual (14% cells vs 0% at 1x) |
| fold_card_corner | land | xyz | 4x: collider drifts from visual (67% cells vs 54% at 1x); 16x: collider drifts from visual (67% cells vs 54% at 1x); max: collider drifts from visual (67% cells vs 54% at 1x); y4: collider drifts from visual (67% cells vs 54% at 1x); tall16: collider drifts from visual (67% cells vs 54% at 1x) |
| fold_crumple_hill | land | xyz | min: collider drifts from visual (28% cells vs 4% at 1x) |
| fold_arch_bridge | land | xyz | min: zfight 1.15% (coplanar, tie-broken by the engine); 1x: zfight 1.15% (coplanar, tie-broken by the engine); 4x: zfight 1.15% (coplanar, tie-broken by the engine); 16x: zfight 1.15% (coplanar, tie-broken by the engine); max: zfight 1.15% (coplanar, tie-broken by the engine); x4: zfight 0.32% (coplanar, tie-broken by the engine); y4: zfight 1.89% (coplanar, tie-broken by the engine); z4: zfight 1.32% (coplanar, tie-broken by the engine); flat16: crossing surfaces 0.25%; tall16: zfight 4.07% (coplanar, tie-broken by the engine) |
| fold_folded_mountain | land | xyz | 1x: crossing surfaces 0.26%; 4x: crossing surfaces 0.34%; 16x: crossing surfaces 0.34%; max: crossing surfaces 0.65%; max: no longer walkable (walk 0, jump 0.997); x4: crossing surfaces 0.91%; y4: crossing surfaces 1.21%; z4: crossing surfaces 0.90%; flat16: crossing surfaces 4.53%; tall16: crossing surfaces 2.70% |
| fold_pencil_pillar | land | xyz | 4x: crossing surfaces 0.29%; 16x: crossing surfaces 0.29%; max: crossing surfaces 0.43%; flat16: crossing surfaces 0.36% |
| fold_crayon_fence | land | xyz | flat16: zfight 0.36% (coplanar, tie-broken by the engine) |
| fold_book_stack | land | xyz | 4x: no longer walkable (walk 0, jump 0); 16x: no longer walkable (walk 0, jump 0); max: no longer walkable (walk 0, jump 0) |
| fold_card_tube | land | xyz | z4: crossing surfaces 0.43%; flat16: crossing surfaces 0.49% |
| fold_lily_pad | land | xyz | 16x: collider drifts from visual (100% cells vs 26% at 1x); max: collider drifts from visual (100% cells vs 26% at 1x); x4: crossing surfaces 0.52%; z4: crossing surfaces 0.33%; flat16: crossing surfaces 2.50%; tall16: crossing surfaces 1.27%; tall16: collider drifts from visual (100% cells vs 26% at 1x) |
| fold_lantern_post | land | xyz | tall16: crossing surfaces 0.72% |

## gloom (10)

| part | category | mode | issues |
|---|---|---|---|
| gloom_gravestone | land | xyz | z4: crossing surfaces 0.44%; flat16: crossing surfaces 1.92%; tall16: crossing surfaces 0.26% |
| gloom_cobble_path | land | xyz | 4x: collider drifts from visual (39% cells vs 0% at 1x); 16x: collider drifts from visual (46% cells vs 0% at 1x); max: collider drifts from visual (46% cells vs 0% at 1x); y4: collider drifts from visual (37% cells vs 0% at 1x); tall16: collider drifts from visual (37% cells vs 0% at 1x) |
| gloom_grave_mound | land | xyz | 4x: no longer walkable (walk 0.172, jump 1); 16x: no longer walkable (walk 0, jump 1); max: no longer walkable (walk 0, jump 0.074) |
| gloom_crooked_house | land | xyz | flat16: crossing surfaces 3.00%; tall16: crossing surfaces 0.60% |
| gloom_gravestone_round | land | xyz | 4x: collider drifts from visual (67% cells vs 21% at 1x); 16x: collider drifts from visual (67% cells vs 21% at 1x); max: collider drifts from visual (67% cells vs 21% at 1x); y4: collider drifts from visual (67% cells vs 21% at 1x); tall16: collider drifts from visual (67% cells vs 21% at 1x) |
| gloom_pumpkin_patch | land | xyz | min: 23052 tris; 1x: 23052 tris; 4x: 23052 tris; 4x: collider drifts from visual (96% cells vs 79% at 1x); 16x: 23052 tris; 16x: collider drifts from visual (96% cells vs 79% at 1x); max: collider drifts from visual (96% cells vs 79% at 1x); x4: 23052 tris; y4: 23052 tris; y4: collider drifts from visual (96% cells vs 79% at 1x); z4: 23052 tris; flat16: crossing surfaces 0.66%; flat16: 23052 tris; tall16: crossing surfaces 0.20%; tall16: 23052 tris; tall16: collider drifts from visual (96% cells vs 79% at 1x) |
| gloom_bone_pile | land | xyz | 4x: collider drifts from visual (95% cells vs 79% at 1x); 16x: collider drifts from visual (95% cells vs 79% at 1x); max: collider drifts from visual (95% cells vs 79% at 1x); y4: collider drifts from visual (95% cells vs 79% at 1x); tall16: collider drifts from visual (95% cells vs 79% at 1x) |
| gloom_bookshelf_wall | land | xyz | min: zfight 0.58% (coplanar); 1x: zfight 0.58% (coplanar, tie-broken by the engine); 4x: zfight 0.58% (coplanar, tie-broken by the engine); 16x: zfight 0.58% (coplanar, tie-broken by the engine); max: zfight 0.58% (coplanar, tie-broken by the engine); x4: zfight 0.77% (coplanar, tie-broken by the engine); y4: zfight 0.35% (coplanar, tie-broken by the engine); z4: zfight 0.69% (coplanar, tie-broken by the engine); flat16: zfight 1.84% (coplanar, tie-broken by the engine); flat16: crossing surfaces 0.23%; tall16: zfight 0.28% (coplanar, tie-broken by the engine) |
| gloom_pipe_organ | land | xyz | x4: collider drifts from visual (32% cells vs 4% at 1x); z4: collider drifts from visual (16% cells vs 4% at 1x) |
| gloom_cauldron | land | xyz | 4x: collider drifts from visual (40% cells vs 14% at 1x); 16x: collider drifts from visual (40% cells vs 14% at 1x); max: collider drifts from visual (40% cells vs 14% at 1x); x4: collider drifts from visual (32% cells vs 14% at 1x); y4: collider drifts from visual (40% cells vs 14% at 1x); z4: collider drifts from visual (32% cells vs 14% at 1x); flat16: crossing surfaces 7.46%; tall16: collider drifts from visual (40% cells vs 14% at 1x) |

## volt (10)

| part | category | mode | issues |
|---|---|---|---|
| volt_neon_barrier | land | xyz | min: zfight 0.56% (coplanar); 1x: zfight 0.56% (coplanar, tie-broken by the engine); 4x: zfight 0.56% (coplanar, tie-broken by the engine); 16x: zfight 0.56% (coplanar, tie-broken by the engine); max: zfight 0.56% (coplanar, tie-broken by the engine); x4: zfight 0.61% (coplanar, tie-broken by the engine); x4: crossing surfaces 0.29%; y4: zfight 0.21% (coplanar, tie-broken by the engine); z4: zfight 1.11% (coplanar, tie-broken by the engine); flat16: zfight 1.62% (coplanar, tie-broken by the engine) |
| volt_skyscraper | land | xyz | tall16: zfight 37.04% (near, tie-broken by the engine) |
| volt_rooftop_slab | land | xyz | 4x: collider drifts from visual (15% cells vs 1% at 1x); 16x: collider drifts from visual (15% cells vs 1% at 1x); max: collider drifts from visual (15% cells vs 1% at 1x); y4: collider drifts from visual (15% cells vs 1% at 1x); tall16: collider drifts from visual (15% cells vs 1% at 1x) |
| volt_street_lamp | land | uniform | 4x: zfight 0.41% (coplanar, tie-broken by the engine) |
| volt_pipe_run | land | xyz | min: zfight 0.63% (coplanar); 1x: zfight 0.63% (coplanar, tie-broken by the engine); 4x: zfight 0.63% (coplanar, tie-broken by the engine); 4x: collider drifts from visual (38% cells vs 8% at 1x); 16x: zfight 0.63% (coplanar, tie-broken by the engine); 16x: collider drifts from visual (38% cells vs 8% at 1x); max: zfight 0.63% (coplanar, tie-broken by the engine); max: collider drifts from visual (38% cells vs 8% at 1x); y4: zfight 0.85% (coplanar, tie-broken by the engine); y4: collider drifts from visual (38% cells vs 8% at 1x); z4: zfight 0.85% (coplanar, tie-broken by the engine); flat16: crossing surfaces 1.70%; tall16: zfight 0.88% (coplanar, tie-broken by the engine); tall16: crossing surfaces 0.58%; tall16: collider drifts from visual (37% cells vs 8% at 1x) |
| volt_arcade_cabinet | land | uniform | min: zfight 0.23% (coplanar, tie-broken by the engine); 1x: zfight 0.23% (coplanar, tie-broken by the engine); 4x: zfight 0.23% (coplanar, tie-broken by the engine); 16x: zfight 0.23% (coplanar, tie-broken by the engine); max: zfight 0.23% (coplanar, tie-broken by the engine) |
| volt_rooftop_garden | land | uniform | 4x: collider drifts from visual (53% cells vs 33% at 1x); 16x: collider drifts from visual (53% cells vs 33% at 1x); max: collider drifts from visual (53% cells vs 33% at 1x) |
| volt_helipad | land | xyz | x4: collider drifts from visual (22% cells vs 1% at 1x); z4: collider drifts from visual (22% cells vs 1% at 1x) |
| volt_catwalk | land | xyz | 4x: collider drifts from visual (93% cells vs 0% at 1x); 16x: collider drifts from visual (93% cells vs 0% at 1x); max: collider drifts from visual (93% cells vs 0% at 1x); y4: collider drifts from visual (93% cells vs 0% at 1x); tall16: collider drifts from visual (93% cells vs 0% at 1x) |
| volt_elevator_pod | contraptions | xz | 16x: crossing surfaces 0.58%; max: crossing surfaces 0.59% |

## star (9)

| part | category | mode | issues |
|---|---|---|---|
| star_hull_plate | land | xyz | 4x: collider drifts from visual (13% cells vs 0% at 1x); 16x: collider drifts from visual (13% cells vs 0% at 1x); max: collider drifts from visual (13% cells vs 0% at 1x); y4: collider drifts from visual (13% cells vs 0% at 1x); tall16: collider drifts from visual (13% cells vs 0% at 1x) |
| star_admiral_quasar | enemies | uniform | min: zfight 0.26% (coplanar); 1x: zfight 0.26% (coplanar, tie-broken by the engine); 4x: zfight 0.26% (coplanar, tie-broken by the engine); 16x: zfight 0.26% (coplanar, tie-broken by the engine); max: zfight 0.26% (coplanar, tie-broken by the engine) |
| star_hull_ramp | land | xyz | flat16: crossing surfaces 0.89%; tall16: crossing surfaces 2.27% |
| star_crater_rock | land | uniform | 4x: collider drifts from visual (72% cells vs 58% at 1x); 16x: collider drifts from visual (72% cells vs 58% at 1x); max: collider drifts from visual (72% cells vs 58% at 1x) |
| star_moon_dust_slab | land | xyz | flat16: crossing surfaces 0.27% |
| star_pipe_bundle | land | xyz | 4x: collider drifts from visual (46% cells vs 21% at 1x); 16x: collider drifts from visual (46% cells vs 21% at 1x); max: collider drifts from visual (46% cells vs 21% at 1x); y4: collider drifts from visual (46% cells vs 21% at 1x); flat16: crossing surfaces 0.63%; tall16: collider drifts from visual (46% cells vs 21% at 1x) |
| star_holo_sign | land | uniform | min: shadow detaches (0.074 m gap on 0.13 m height, 11.5 px) |
| star_glass_bridge | land | xyz | 4x: collider drifts from visual (100% cells vs 87% at 1x); 16x: collider drifts from visual (100% cells vs 87% at 1x); max: collider drifts from visual (100% cells vs 87% at 1x); y4: collider drifts from visual (100% cells vs 87% at 1x); tall16: collider drifts from visual (100% cells vs 87% at 1x) |
| star_space_console | land | xyz | 4x: collider drifts from visual (39% cells vs 15% at 1x); 16x: collider drifts from visual (39% cells vs 15% at 1x); max: collider drifts from visual (39% cells vs 15% at 1x); y4: zfight 0.20% (coplanar, tie-broken by the engine); y4: crossing surfaces 1.82%; y4: collider drifts from visual (39% cells vs 15% at 1x); flat16: crossing surfaces 0.21%; tall16: zfight 0.42% (coplanar, tie-broken by the engine); tall16: crossing surfaces 3.18%; tall16: collider drifts from visual (42% cells vs 15% at 1x) |

## realm (9)

| part | category | mode | issues |
|---|---|---|---|
| realm_rune_stone | land | xyz | min: crossing surfaces 0.37%; 1x: crossing surfaces 0.37%; 4x: crossing surfaces 0.37%; 16x: crossing surfaces 0.37%; max: crossing surfaces 0.37%; x4: crossing surfaces 0.31%; z4: crossing surfaces 0.27%; tall16: crossing surfaces 0.51% |
| realm_wyrm_emberjaw | enemies | uniform | min: crossing surfaces 0.45%; 1x: crossing surfaces 0.45%; 4x: crossing surfaces 0.45%; 16x: crossing surfaces 0.45%; max: crossing surfaces 0.45% |
| realm_cobble_road | land | xyz | 4x: collider drifts from visual (30% cells vs 0% at 1x); 16x: collider drifts from visual (41% cells vs 0% at 1x); max: collider drifts from visual (41% cells vs 0% at 1x); y4: collider drifts from visual (25% cells vs 0% at 1x); tall16: collider drifts from visual (25% cells vs 0% at 1x) |
| realm_hay_bale | land | xyz | 4x: collider drifts from visual (71% cells vs 38% at 1x); 16x: collider drifts from visual (71% cells vs 38% at 1x); max: collider drifts from visual (71% cells vs 38% at 1x); y4: collider drifts from visual (71% cells vs 38% at 1x); flat16: crossing surfaces 0.22%; tall16: collider drifts from visual (71% cells vs 38% at 1x) |
| realm_mushroom_ring | land | uniform | 4x: collider drifts from visual (100% cells vs 70% at 1x); 16x: collider drifts from visual (100% cells vs 70% at 1x); max: collider drifts from visual (100% cells vs 70% at 1x) |
| realm_throne | land | uniform | min: zfight 0.46% (coplanar); 1x: zfight 0.46% (coplanar, tie-broken by the engine); 4x: zfight 0.46% (coplanar, tie-broken by the engine); 16x: zfight 0.46% (coplanar, tie-broken by the engine); max: zfight 0.46% (coplanar, tie-broken by the engine) |
| realm_stone_bridge | land | xyz | flat16: crossing surfaces 0.34% |
| realm_forest_block | land | xyz | flat16: crossing surfaces 0.65% |
| realm_banner_post | land | uniform | min: zfight 0.74% (coplanar, tie-broken by the engine); min: crossing surfaces 0.43%; 1x: zfight 0.74% (coplanar, tie-broken by the engine); 1x: crossing surfaces 0.43%; 4x: zfight 0.74% (coplanar, tie-broken by the engine); 4x: crossing surfaces 0.43%; 16x: zfight 0.74% (coplanar, tie-broken by the engine); 16x: crossing surfaces 0.43%; max: zfight 0.74% (coplanar, tie-broken by the engine); max: crossing surfaces 0.43% |

## stomp (9)

| part | category | mode | issues |
|---|---|---|---|
| stomp_gas_station | land | xyz | tall16: zfight 1.00% (coplanar, tie-broken by the engine) |
| stomp_street | land | xyz | 4x: collider drifts from visual (14% cells vs 0% at 1x); 16x: collider drifts from visual (14% cells vs 0% at 1x); max: collider drifts from visual (14% cells vs 0% at 1x); y4: collider drifts from visual (14% cells vs 0% at 1x); tall16: collider drifts from visual (14% cells vs 0% at 1x) |
| stomp_arch_bridge | land | xyz | min: zfight 0.31% (coplanar, tie-broken by the engine); 1x: zfight 0.31% (coplanar, tie-broken by the engine); 4x: zfight 0.31% (coplanar, tie-broken by the engine); 16x: zfight 0.31% (coplanar, tie-broken by the engine); max: zfight 0.31% (coplanar, tie-broken by the engine); y4: zfight 0.50% (coplanar, tie-broken by the engine); z4: zfight 0.35% (coplanar, tie-broken by the engine); tall16: zfight 1.92% (coplanar, tie-broken by the engine) |
| stomp_rubble_slope | land | xyz | flat16: crossing surfaces 1.91% |
| stomp_billboard | land | xyz | min: zfight 1.09% (coplanar); min: crossing surfaces 0.49%; 1x: zfight 1.09% (coplanar, tie-broken by the engine); 1x: crossing surfaces 0.49%; 4x: zfight 1.09% (coplanar, tie-broken by the engine); 4x: crossing surfaces 0.49%; 16x: zfight 1.09% (coplanar, tie-broken by the engine); 16x: crossing surfaces 0.49%; max: zfight 1.09% (coplanar, tie-broken by the engine); max: crossing surfaces 0.49%; x4: zfight 1.19% (coplanar, tie-broken by the engine); x4: crossing surfaces 1.13%; y4: zfight 0.39% (coplanar, tie-broken by the engine); y4: crossing surfaces 0.21%; z4: zfight 4.58% (coplanar); flat16: zfight 12.00% (coplanar, tie-broken by the engine) |
| stomp_hazard_barrier | land | xyz | min: zfight 0.28% (coplanar); 1x: zfight 0.28% (coplanar, tie-broken by the engine); 4x: zfight 0.28% (coplanar, tie-broken by the engine); 16x: zfight 0.28% (coplanar, tie-broken by the engine); max: zfight 0.28% (coplanar, tie-broken by the engine); x4: zfight 0.36% (coplanar, tie-broken by the engine); y4: zfight 0.26% (coplanar, tie-broken by the engine); z4: zfight 0.21% (coplanar, tie-broken by the engine); flat16: zfight 0.37% (coplanar, tie-broken by the engine); tall16: zfight 0.25% (coplanar, tie-broken by the engine) |
| stomp_helipad | land | xyz | 4x: collider drifts from visual (66% cells vs 0% at 1x); 16x: collider drifts from visual (66% cells vs 0% at 1x); max: collider drifts from visual (66% cells vs 0% at 1x); x4: collider drifts from visual (21% cells vs 0% at 1x); y4: collider drifts from visual (66% cells vs 0% at 1x); z4: collider drifts from visual (21% cells vs 0% at 1x); tall16: collider drifts from visual (66% cells vs 0% at 1x) |
| stomp_island_beach | land | xyz | x4: collider drifts from visual (37% cells vs 21% at 1x); z4: collider drifts from visual (37% cells vs 21% at 1x) |
| stomp_fountain_plaza | land | uniform | min: zfight 0.20% (coplanar); 1x: zfight 0.20% (coplanar); 4x: zfight 0.20% (coplanar); 16x: zfight 0.20% (coplanar); max: zfight 0.20% (coplanar) |

## gulch (8)

| part | category | mode | issues |
|---|---|---|---|
| gulch_mesa_block | land | xyz | y4: zfight 0.61% (coplanar, tie-broken by the engine); tall16: zfight 2.01% (coplanar, tie-broken by the engine) |
| gulch_canyon_ramp | land | xyz | flat16: crossing surfaces 9.18% |
| gulch_boardwalk | land | xyz | y4: zfight 0.63% (coplanar, tie-broken by the engine); tall16: zfight 1.17% (coplanar, tie-broken by the engine) |
| gulch_barrel_stack | land | xyz | min: zfight 0.83% (coplanar); 1x: zfight 0.83% (coplanar, tie-broken by the engine); 4x: zfight 0.83% (coplanar, tie-broken by the engine); 16x: zfight 0.83% (coplanar, tie-broken by the engine); max: zfight 0.83% (coplanar, tie-broken by the engine); x4: zfight 0.91% (coplanar, tie-broken by the engine); y4: zfight 0.43% (coplanar, tie-broken by the engine); z4: zfight 0.91% (coplanar, tie-broken by the engine); flat16: zfight 1.13% (coplanar, tie-broken by the engine) |
| gulch_wheel_fence | land | xyz | min: zfight 0.35% (coplanar, tie-broken by the engine); 1x: zfight 0.35% (coplanar, tie-broken by the engine); 4x: zfight 0.35% (coplanar, tie-broken by the engine); 16x: zfight 0.35% (coplanar, tie-broken by the engine); max: zfight 0.35% (coplanar, tie-broken by the engine); y4: zfight 0.43% (coplanar, tie-broken by the engine); z4: zfight 0.56% (coplanar, tie-broken by the engine); flat16: crossing surfaces 1.62%; tall16: zfight 0.45% (coplanar, tie-broken by the engine); tall16: crossing surfaces 0.67% |
| gulch_wanted_board | land | xyz | min: zfight 0.28% (coplanar, tie-broken by the engine); 1x: zfight 0.28% (coplanar, tie-broken by the engine); 4x: zfight 0.28% (coplanar, tie-broken by the engine); 16x: zfight 0.28% (coplanar, tie-broken by the engine); max: zfight 0.28% (coplanar, tie-broken by the engine); x4: zfight 0.30% (coplanar, tie-broken by the engine); z4: zfight 0.58% (coplanar, tie-broken by the engine); flat16: zfight 1.23% (coplanar, tie-broken by the engine) |
| gulch_rock_pile | land | xyz | flat16: crossing surfaces 4.54% |
| gulch_cow_skull | land | xyz | 4x: collider drifts from visual (80% cells vs 63% at 1x); 16x: collider drifts from visual (80% cells vs 63% at 1x); max: collider drifts from visual (80% cells vs 63% at 1x); y4: collider drifts from visual (79% cells vs 63% at 1x); tall16: crossing surfaces 0.60%; tall16: collider drifts from visual (77% cells vs 63% at 1x) |

## carni (7)

| part | category | mode | issues |
|---|---|---|---|
| carni_carousel_cavalry | enemies | uniform | min: zfight 1.01% (coplanar); min: crossing surfaces 0.41%; 1x: zfight 1.01% (coplanar); 1x: crossing surfaces 0.41%; 4x: zfight 1.01% (coplanar); 4x: crossing surfaces 0.41%; 16x: zfight 1.01% (coplanar); 16x: crossing surfaces 0.41%; max: zfight 1.01% (coplanar); max: crossing surfaces 0.41% |
| carni_boardwalk | land | xyz | 4x: collider drifts from visual (14% cells vs 0% at 1x); 16x: collider drifts from visual (14% cells vs 0% at 1x); max: collider drifts from visual (14% cells vs 0% at 1x); y4: zfight 0.28% (coplanar, tie-broken by the engine); y4: collider drifts from visual (14% cells vs 0% at 1x); tall16: zfight 0.50% (coplanar, tie-broken by the engine); tall16: collider drifts from visual (14% cells vs 0% at 1x) |
| carni_wall_of_death | land | xyz | tall16: crossing surfaces 0.43% |
| carni_coaster_hill | land | xyz | max: no longer walkable (walk 0, jump 1); flat16: crossing surfaces 0.20%; tall16: zfight 1.04% (near, tie-broken by the engine) |
| carni_arch_bridge | land | xyz | min: zfight 0.24% (coplanar, tie-broken by the engine); 1x: zfight 0.24% (coplanar, tie-broken by the engine); 4x: zfight 0.24% (coplanar, tie-broken by the engine); 16x: zfight 0.24% (coplanar, tie-broken by the engine); max: zfight 0.24% (coplanar, tie-broken by the engine); y4: zfight 0.39% (coplanar, tie-broken by the engine); z4: zfight 0.27% (coplanar, tie-broken by the engine); tall16: zfight 1.41% (coplanar, tie-broken by the engine); tall16: crossing surfaces 0.25% |
| carni_game_stall | land | uniform | min: zfight 0.97% (coplanar, tie-broken by the engine); 1x: zfight 0.97% (coplanar, tie-broken by the engine); 4x: zfight 0.98% (coplanar, tie-broken by the engine); 16x: zfight 1.11% (coplanar, tie-broken by the engine); max: zfight 1.15% (coplanar, tie-broken by the engine) |
| carni_bunting_line | land | xyz | tall16: crossing surfaces 0.21% |

