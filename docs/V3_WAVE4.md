# v3 Wave 4 brief (shared): franchise expansion to parity

Read, in order: docs/USER_REQUEST_3.md, PLAN3.md sections 4, 5 and 8, CONTRACTS3.md (esp. sections 17 and 18: kits and Wave 3 APIs), the design doc for your franchise (docs/design/franchises_A.md or franchises_B.md), docs/HOOKS3.md (Wave 3 entries tagged "Wave 4", e.g. weapon family/archetype and spell school/type declarations), docs/qa/scale_offenders.md.

## USER DIRECTIVE FOR WAVE 4 (verbatim, 2026-12-17)
"remember, as you add things to the franchises, the variety and depth that I want. On the one hand, things like Mario enemies should be a basis for comparison, although not strictly, and you should be original, of course. Mario enemies have different patterns of movement, and sizes, and structural roles that make them ideal for filling an excellent obstacle course with. There are things like thwomps and so on, On the other hand, I want, as I told you, for the game to be more than a mere Mario clone, and rather to be an ultimate game creator. which accommodates things like racetracks, RPGs, Metroidvanias, and so on. So many of the additions tied to the franchises to that depth and be integrated to these dimensions of the level editor's possibilities."

What this means for you:
1. Obstacle-course enemies with real design range: before writing any, list your franchise's enemy roster as a table of (movement pattern, size class tiny/normal/large/giant, structural role in a course: e.g. floor hazard, gap guard, ceiling crusher, timing gate, escort/patrol, stepping-stone/bounceable, shield/needs-a-trick, chaser, projectile lobber, area denial, swarm, platform-enemy you ride). Cover at least 9 roles and every size class; no two enemies may share both pattern and role. Use the clockwork pattern system (behaviors.js definers, $motion paths, beat clock) so makers can lay them out precisely. Original designs only; well-known platformer enemies are a bar for quality, not templates.
2. Beyond the platformer: every franchise must contribute to the game-maker dimensions, wired to the kits so a maker can build those genres in your franchise's style:
   - Racing: themed kart track pieces + one full track + themed karts/vehicles (kart kit, vehicles).
   - RPG: townsfolk with dialogue trees, a quest chain, loot tables with franchise gear, levelled enemy variants (rpg kit, npc.js).
   - Metroidvania / exploration: ability-gated progression pieces in your style (gates that need a specific move, suit, weapon or key item; ability pickups; breakable/secret walls; save rooms) using the new quest kit (mv_ parts, ctx.kits.quest) once it lands; meanwhile use suits, rules and locks.
   - Pet battles, cards, home: franchise trainers/habitats, legend cards, furniture set, fish/bugs if not already themed.
   - Your 3 showcases become: tight obstacle course, open exploration (ability-gated, backtracking), and one built on a kit genre (race, RPG quest, battle route...).
3. Depth over count: each new thing must have a distinct verb or role. If two ideas play the same, merge them and spend the effort elsewhere.

Rules
- You own ONLY src/franchises/<your id>/** (plus new dev/qa/w4_<id>*.mjs tests). Never edit kits, systems, parts or other franchises; request hooks in docs/HOOKS3.md section "Wave 4 requests".
- Reach the PLAN3 section 5 parity checklist for your franchise, in its style and flavour (section 5 "Flavour" line). Kits already provide shared content; your job is the franchise's OWN layer on top: themed versions and data that plug into the kits through their public registration APIs (read CONTRACTS3 §18 and each kit's index header): themed terrain shape styles, signature land/decor, enemies incl. clockwork types using src/systems/behaviors.js definers, minibosses/bosses (combat Boss Builder modules), mechanisms, items, vehicles via defineVehicle, kart track pieces + 1 full track via the kart kit, battle species/moves are already data in the battle kit (add franchise flavour such as trainers/habitats if the kit API allows), legend cards via the cards kit, furniture set / fish / bugs via the home kit if not already themed, townsfolk with dialogue trees + a quest chain (rpg/npc), 2 power suits if the suits API allows franchise suits, music theme (audio kit already has one: check), 3 showcase levels (tight course, open explore, signature mechanic).
- Re-home your weapons/spells: declare family/archetype/traits and school/type/aspects on your own defs (W3-12 asked for this).
- Every part must look finished at any size (run dev/qa/s3_parts.mjs and dev/qa/scale.sweep.mjs filtered to your franchise and fix what they flag in your files). Everything ORIGINAL.
- Lazy chunk: your franchise is assets/fr-<id>.js; keep it lean (share geometry builders; no giant literal tables when generation works).
- Build only to /tmp/<stream>/dist. Must stay green: dev/A/world.smoke, dev/A/specials.smoke, dev/A/movement.test, dev/qa/format.test, dev/qa/level.compat (refresh the snapshot only for your franchise's showcases when intended, and say so), dev/qa/s2_play, dev/qa/s3_parts. Max 2 heavy test processes at once: the machine is shared by 8 streams.
- Verify in the real build with screenshots you look at (1280x720): your 3 showcases played.
- Report under 250 words: counts vs the parity checklist, hooks requested, tests, known issues.

## Wave 4K + 4B batch 1 additions (2026-12-18)
Read CONTRACTS3.md sections 19 (registries), 20 (bundle split: packs, heads, manifests) and 21 (new kits view/mode/puzzle, hook points) and docs/PLAN4.md.
Lessons from 4A, now rules:
- Use the registries (registerTrackPiece, defineLegendCard, furniture/fish/bug, loot tables, registerSuitLook, quest gate styles); never ship kart track pieces as props beside the track.
- Never import src/parts/kit_*.js or src/kits/** statically from a franchise index; reach kits through ctx.kits / registries (dev/qa/w3_chunks enforces it).
- Clockwork enemies that are structural (not meant to be defeated) set def.clockwork + a structural flag; all others must be defeatable.
- Quest-kit parts take prop defaults from their own def.
- Write the enemy table (pattern x size x role, >= 9 roles, all four sizes) at the top of your enemy file before coding.
- Determinism: rand() and ctx.time, never Math.random or performance.now in sim code.
- Heavy tests: use dev/qa/lib.mjs heavySlot() (two-slot lock) and shard with --only <your id>. Never run full s2_play; run your shard.
- Keep your franchise chunk under 400 KB.
- Signs use src/gfx/signText.js; key hints use {action} tokens; sharing via src/core/share.
- Three showcases: tight obstacle course, ability-gated exploration, and the signature-genre level from PLAN4 section 3 (genre kits view/mode/puzzle are being built in parallel: code against their API headers in src/kits/<name>/index.js as they appear and re-verify at the end).

## USER DIRECTIVE for the last four franchises (verbatim, 2026-12-18)
"As you move on to the last franchises, remember not to make enemies that are repeats of each other mechanically. There should always be a reason why a player might want to choose one over another when building a level—variety and *creativity* are to be prioritized!"
=> For every enemy, write in the roster table the one-line answer to "why would a maker pick this one over every other enemy in the game (not just this franchise)?". If the answer overlaps an existing enemy anywhere (grep the registry: behaviours, patterns, roles), redesign it. Prefer surprising, creative mechanics (enemies that change the terrain, interact with other enemies, react to the hero's state, carry the hero, split, swap, mirror, follow music, etc.), while staying readable and fair.
