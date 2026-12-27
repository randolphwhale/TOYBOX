# Piece checklist

Work through this for **every piece that comes into the successor**: a new piece, a legacy piece being moved over, or a remodel of one that is already here. It collects the rules w has given that apply beyond the piece they were first said about. A piece is not finished while a line that applies to it is unmet. If a line does not apply, say so in your hand-over ("cannot be a planet: bouncy").

How to read it:

- Unmarked lines are w's rules. Do not trade them away. If one seems wrong for a piece, ask w.
- Lines marked *(planned)* are w's rules whose shared machinery is not built yet. Do not build a one-off version for your piece. Leave the piece ready for it, and say so in the hand-over.
- Lines marked *(ours)* are working practice added by Claude. They can change without asking w.
- Every line ends with how it is checked. **[check: name]** means the gate tries it on every piece by itself: a rule in `dev/qa/successor/pieceRules.test.mjs`, or the test file of that name. **[by eye]** means nobody but you will notice, so look. The gate refuses a line without a marker.
- Pieces that broke a rule before it had a check are named in `dev/qa/successor/pieceRules.known.json`. That list only gets shorter: when you remodel or move a piece, fix what it is listed for and take it off. A new piece never goes on it. If a rule is truly not for a piece, give the reason under `allowed`.

When w gives a rule that holds for more than one piece, it goes in here in the same piece of work, with a check in the gate wherever a machine can tell. w never has to say it twice.

The reasons and dates are in `DECISIONS.md`, and future work is in `ROADMAP.md` (both in the project's shared folder, `successor/` and `successor/plan/`). Only the "Merge and publish the successor" thread edits this file. Send it new rules.

## 1. Before you start

- [ ] It has one clear reason to exist. A variation of an existing piece is an option on that piece, not a second piece. [by eye]
- [ ] It lives in a **toyset** (`src/toypacks/`; the code folder keeps its older name). Nothing in the engine refers to it by id where a role or trait would do. [by eye]
- [ ] Legacy and successor stay strictly apart. Legacy pieces, styles and options appear only with "Show legacy library" on. Old ids stay registered so old levels load. [check: v2_palette, by eye]
- [ ] **A remake never overwrites the legacy piece.** The remake gets a new id. The old id keeps its Build 42 model and size, in the legacy library and in legacy levels. Put only the new id in a toyset, and add one row to `SPLITS` in `src/systems/pieceEra.js` with the next `v` (raise `PIECES_VERSION`), which moves successor levels to the new id. `approved.json`, `combosLooked.json` and `SHOWN` in `combos.test.mjs` use the new id too. *(w: "the legacy version of the bush stays in the game as separate thing")* [check: legacyModels, pieceEra]
- [ ] A remake's new id belongs to the same system as the legacy piece (home, stealth and so on). Code that finds pieces by the first word of their id does not know the new one. Use the piece in play, not only look at it. *(ours)* [check: systems, by eye]
- [ ] An option only legacy looks need gets `legacy: true` on its prop, and shows only with the legacy library on. *(ours)* [by eye]
- [ ] If it replaces a legacy piece, list everything the old one could do, and keep all of it unless w said to drop it. [by eye]
- [ ] When a new piece replaces an old one entirely, hide the old one (`hidden: true`, and out of the slice list), keep its code so that old levels play, and add it to `retired.test.mjs`. A remake that sits beside its legacy piece hides nothing. *(ours)* [check: retired]
- [ ] Lad and Lass are abstract cartoon people, not children: a garment is judged as on an adult cartoon figure. Approved looks are never removed, replaced, toned down or left out without w's permission; ask w once and leave them in meanwhile. Full rule: `docs/successor/HEROES.md`. *(w, 24 Dec)* [check: approvedLooks]

## 2. Look

- [ ] It looks like a **3DS game published by Nintendo**: Mario Kart DS, Mario Galaxy, Mario 3D Land and Animal Crossing: New Leaf. Much less Wind Waker than before. [by eye]
- [ ] **The right amount.** A few things, each designed and finished well. w turned down round 1 as "too detailed", and round 2 as "phone game stuff, almost as if made out of playdoh, in some cases even simplified compared to their legacy equivalents". Follow `successor/remodel/CRAFT.md` in the shared folder. The approved pieces show the right amount: Wobbler, wooden crate and sword, Spring Pad, Locked Door, Ladmobile, the Baker, the trees. [by eye]
- [ ] **Never less than legacy.** List what the old model had, and keep or better every feature that gives it its identity. A legacy model is still not good enough to carry over as it is. [by eye]
- [ ] **No busier than the approved crate or Locked Door**, and no ornament that does not explain the piece. No "AI art" look: trim everywhere, extra props, glowing painted scenes, every surface equally busy. Most surfaces are calm. w: "they have excessive detail and have this 'AI art' vibe. So tell the threads to redo them with slightly less detail". Slightly less, not back to clay. [by eye]
- [ ] **Built, not moulded**: you can see how it is made (frames, panels, rims, thickness). Edges fit the material: crisp on metal and cut wood, soft on cloth, faceted on stone. *(ours)* [by eye]
- [ ] **Painted textures carry the detail**, not extra shapes, and shine differs by material: metal, glass and gloss paint shine, wood and cloth do not. *(ours)* [by eye]
- [ ] It is cheap to draw: at most twice the triangles in `remodel/DETAIL.md` and about 12 draw calls. This is a limit for speed, not a goal and not a reason to make it plainer. *(ours)* [check: cost]
- [ ] It belongs beside what is already approved: the terrain block and Lad. Put all three in one picture and look. [by eye]
- [ ] It is original. The influences set the quality and the mood, never a copied character or design. [check: originality.lint, by eye]
- [ ] New and remade models are **shown to w and approved before they go into the game**. w's words go in `docs/successor/approved.json`. [check: approved]
- [ ] When a remodelled piece goes live, whoever publishes it marks it live in the Remodel gallery (`states/<piece id>`), so that the gallery shows only pieces that need an answer. *(ours)* [by eye]
- [ ] Every model has **its own worker with no other piece to do**, spread over several threads. One worker with a long list rushes and skimps, and w sees it. Heavy token use is fine with w. A second worker who did not build it judges it before w sees it. [by eye]
- [ ] If Lad can wear, hold or ride it, that state has its own model work: a powerup on the ground and the same powerup on Lad are two jobs. [by eye]
- [ ] It looks right from every side, undersides included, and in both Handheld and Console looks. [check: works, by eye]
- [ ] Look at it in the running game from a slant, not only in the gallery: thin sheets close to a surface can sink into it there. *(ours)* [by eye]
- [ ] Look at the look-around pictures yourself: a check that passes does not prove there was something in them. *(ours)* [by eye]
- [ ] Before w sees a model, someone looks at **every version of it from all around, low and high, and through its whole movement**: nothing torn by its own parts cutting through each other, no slivers, no dark gaps, holes or faces turned the wrong way. `node dev/remodel/spin.mjs <id> --every` makes the pictures and finds holes, turned faces and flickering overlaps by itself; only an eye finds the rest. *(w on the bushes: "Can't you see how every one looks glitchy?")* [check: modelSpin, by eye]
- [ ] **Small overlaps between models are fine**, such as Lad's hat going a little through a bed. Do not change a design, a pose or Lad to avoid them. Fix only what looks broken: holes, flicker, torn slivers, or an overlap that spoils the shape. *(w: "we're not going for 'models never cut through each other' which is not true of any game, ever")* [by eye]
- [ ] Large plain areas behind the level, such as the sky's ground, are one solid colour with no pattern. *(w: "I don't like the pattern.")* [by eye]
- [ ] It looks good under the game's lighting at day, dusk and night, and still runs well. [by eye]
- [ ] A remodel is one file, `src/successor/models/pieces/<id>.js`, built with the shared kit (`dev/remodel/README.md`): origin at the bottom centre, front facing +Z, standing at y = 0, in metres beside Lad. It keeps the node, joint and socket names game code looks up. *(ours; the kit arrives with the remodels)* [by eye]
- [ ] People and creatures of one family can be told apart as black shapes at handheld size. *(ours)* [by eye]
- [ ] w sees it in the gallery beside its old model and Lad, with every movement, size and version. *(ours)* [by eye]
- [ ] One main idea, and every part has a job. Nothing thinner than about 8 cm. *(ours)* [by eye]
- [ ] A **spell** is picked up as a **parchment scroll**, legacy ones still to come included. Use `defineSpellScroll(id)`, never a model of its own. Its rune is flat brushwork in one colour of ink, drawn in `DRAWN` in `_spells_ink.js`; its school picks the ink and the light in `TONE`. The scroll itself stays the same for every spell. The rune is made of shapes lying on the paper, never paint in its texture, and no stroke is under 11 of the rune's 100 units, so it stays crisp in Handheld. *(w: "the rune is just a flat drawing on the scroll", "lightly worn is good", "part of the model, not a texture on the paper")* [check: scrolls, by eye]
  The paper is one thin surface with no thickness, drawn from both sides. *(w: "Spell scroll's paper shouldn't have width")* [check: scrolls]
- [ ] A **spell** answers aim and attack straight after it is picked up, with no number key first: it casts, or it shows why not. [check: run_punch]
- [ ] Letters and numbers are plain sans serif. A 1 is a single straight bar. [by eye]
- [ ] **Signs show no legible text.** A sign, board or name plate shows a squiggle whatever the maker wrote, and Lad reads the words with the interact key (`readInfo` with `read: 'always'`). *(w, of the Signpost: "it will not have legible text on it from now on; it will be more like just a squiggle and will have to be interacted with")* [check: signs]
- [ ] Pieces with a similar job differ in outline, not only in colour. *(ours)* [by eye]
- [ ] Wood, gold, steel, stone and toy paint come from the shared files, so all pieces match. *(ours, planned: they arrive with the first approved world pieces)* [by eye]
- [ ] When it is resized, choose for this piece what looks right: parts that repeat (the posts of a fence) or parts that grow with it. There is no general rule. *(ours)* [by eye]
- [ ] A closed shape is one skin, or its parts share their edge points exactly. The pixel view shows the smallest gap as a dot. *(ours)* [by eye]
- [ ] **Terrain in every look, before w sees it.** Any change to terrain, or a new land shape, look, size or colour: add it to `dev/terrain/cases.mjs`, run `node dev/terrain/sheet.mjs` and look at every picture, bare ground included. A painting made for sides never lies on a face that points up or down: that face is a plain cut (`cut` in `terrainMaterial`). *(w: "You need to catch these things")* [check: terrainLooks, by eye]
- [ ] **Nothing slides over the ground.** On land that moves or turns, the painting, tint and blades stay put on the piece. No light on grass comes and goes with the camera: no patches and no glints. Watch it on a turning planet. [by eye]
- [ ] A meadow land shape with earth sides offers the terrain block's looks: Covered, Stepped and Strata. *(w said this of the cone)* [by eye]
- [ ] **The terrain block only**, and land shapes that wear its texture: the texture never squeezes or stretches when resized. Its pattern has a fixed size in the world. On any other piece the painted pattern may grow with it: same marks, same places, crisp edges, as on the trees, Acorn, Log and Donut. *(w corrected us for making this a rule for every piece: "I never made any such rule.")* [check: texture, terrainScale, planets]
- [ ] Large surfaces show no repeating pattern. [by eye]
- [ ] Grass on any piece is the shared terrain grass: material from `terrainGrass()`, blades from `bladesFor()`. *(ours)* [by eye]
- [ ] Textures meet cleanly at edges, corners and all the way round curved shapes. No seam, crease, abrupt cut or abrupt change. *(w, of a tree's leaves: "there shouldn't be an abrupt seam/change")* [by eye]
- [ ] A painted pattern of separate shapes (leaves, petals, spots) shows every shape whole, with no visible seam where it joins or repeats, at any size and from every side. *(ours, from w's note on the trees)* [check: trees, by eye]
- [ ] Several good looks within one style can all stay, as a choice on the piece, so players can vary their levels (the six meadow trees). [check: trees, by eye]
- [ ] A legacy look that belongs to another style is kept for it, not thrown away (pine for winter, palm for desert). [by eye]
- [ ] A different **style** (meadow, desert, ice...) is a genuinely different material, not a recolour. Styles apply to all kinds of pieces, not only terrain, and a style does not need a gimmick mechanic. *(planned beyond meadow)* [by eye]
- [ ] Fire has two approved baselines in the Remodel gallery: **Comet** (3: flat nested colours with round billows) and **Molten lantern, light** (7: soft surging sheets with a white-hot heart). Every fire, new or remade, may vary freely in look and effects, as long as it stays between those two. *(w: "Our design language for fires will be 3 and 7"; "they simply must stay within the convex hull of the baselines")* [by eye]
- [ ] A fire's style lives in the flame itself, not in a thing attached to it. The flame is modelled and stays on a handheld budget, at most about 3,000 triangles a fire, and about 900 for a small or repeated one. *(ours, from w's notes on the options: "really modeled instead of drawn", "you've attached like a *thing* to each")* [by eye]
- [ ] A model with a material of its own (its own shader) is looked at in the game: one that clashes with the game's shader is not drawn there, though the gallery shows it. The combos sheets show it. *(ours)* [by eye]
- [ ] Whatever ends a level or a race wears black and white checks. *(w; approved on the Finish Line, Goal Pole and Finish Zone)* [by eye]

## 3. Colours and the Appearance menu

- [ ] The maker gets **a few** colours to change, 6 at most. Name them in `def.palette` with their close shades (format: top of `src/gfx/paletteShades.js`); the shades follow by themselves. A piece that needs more says why in `def.manyColours`. [check: paletteShort]
- [ ] Close shades (three nearly equal blacks, a light and a dark side of one colour) are **one** colour in the menu, and the others follow by their difference from it, as on the terrain block. This holds for every piece, those coming from legacy included. [check: paletteShort, by eye]
- [ ] With the default palette the piece looks exactly as it did before the palette existed. [by eye]
- [ ] Colours are circles on the flat painter's palette in Appearance, for every piece. Only named colours show their name beside the circle. [check: paintPalette, by eye]
- [ ] Options about looks live in Appearance, including ones only this piece has. A choice between two is a toggle with one word for each (`def.appearanceOptions`), not a dropdown. [check: looks]
- [ ] Every option has been looked at together with every other, at extreme sizes and in black, white and clashing colours: run `node dev/remodel/combos.mjs <id>`, open every sheet, fix what looks wrong, record it with `combos.test.mjs --looked`, and attach the sheets when asking w for approval. *(w: "You need to catch these things")* [check: combos, by eye]

## 4. Solidity and bounce

- [ ] It is **solid**, with a hitbox that resembles what you see. Being able to walk through something is a deliberate choice, not a leftover. This includes karts and mounts before Lad gets on. [check: solid]
- [ ] No visible part that looks solid lets Lad through, and no invisible solid sticks out. [check: solid]
- [ ] A road or track laid on the ground stays above it, at banked corners too. *(ours)* [check: tracks]
- [ ] Where the hero waits at a race track is on the road, not beside or under it. *(ours)* [check: tracks]
- [ ] Anything that puts Lad or a ride back somewhere uses `src/play/safeSpots.js`, or converts from world coordinates, and never sets him over nothing. *(w: "another bug that needs to be fixed game-wide")* [check: putBack]
- [ ] Nothing is put back onto a platform that moves. *(ours)* [check: putBack]
- [ ] A kart held against any side of the piece stays still. The check tries the tunnel, planetoid and loop, so test new curved pieces by hand. *(ours)* [check: putBack, by eye]
- [ ] Lad never comes to rest where a piece is too steep to stand on: he slides, on every piece and at every size. A curved piece is one smooth solid, not slices, and the solid follows what you see. *(w: "general fix not bandaid")* [check: footing, bentSolid]
- [ ] If it bounces Lad (enemies, townsfolk, karts, mounts, springs, soft things), a **ground pound gives a higher bounce**. [check: bounce, ride_bounce]
- [ ] Bouncing off a kart, mount, vehicle or anything else Lad can ride looks like bouncing off an NPC: no dust, landing thud, pound ring or shake. The piece's own reaction is the feedback. [check: ride_bounce]
- [ ] A loose object with a flat top that looks solid can be stood on and does not bounce Lad (`stand: true`). *(ours)* [check: crate_stand, by eye]
- [ ] A loose box-shaped piece stays exactly as placed when stacked, and rides a moving platform with its stack. *(ours)* [check: crate_stand, by eye]
- [ ] The hitbox is a few simple shapes that follow the model, marked bouncy where landing bounces Lad. Parts left walk-through on purpose are named in the notes. *(ours)* [check: solid, by eye]
- [ ] Bushes are walk-through, and basketball hoops have a solid rim. A race ring's hitbox follows its design: solid if it looks like an object, not if it looks like an abstract marker. w decides that with the new design. [check: solid, hoops]
- [ ] A hoop or ring you can fall through uses `rim()` from `src/collision/shapes.js`: the rim is solid, the middle is open. *(ours)* [check: hoops, by eye]
- [ ] Anything bouncy goes through `src/play/bouncy.js`, which gives the higher ground-pound bounce. *(ours)* [check: bounce]
- [ ] Things you bounce on react: the parts of a car move, a creature squashes. [check: reacts, by eye]
- [ ] **Foliage is never solid**: a tree's only hitbox is its climbable trunk, and a bush has none. *(w: "The only hitbox the tree should have is the climbable pole part")* [check: leaves, trees]
- [ ] Leaves drop **one** burst when Lad goes in from outside, where he crosses in, with no sound. The piece declares `def.foliage` and flags its leaf sensors `foliage: true`; the rest happens by itself. [check: trees, by eye]
- [ ] Something Lad climbs scales with its size: going round a thicker trunk takes longer, and his hands stay on it. Its pole collider gets a `girth`. [check: trees, by eye]
- [ ] If its hitbox does not simply scale up (an acorn, a cone, a ring), it has a **made-for-it hitbox past a stated size**. Walk on it at 1x, 4x and planet size. [check: planet, by eye]
- [ ] A net Lad can climb is solid from both sides: list `netWeave()` after its climb volume. He passes it only while holding it, to switch sides. Vines are foliage and stay open. *(w: "they should be truly impermeable (although still let you switch sides while climbing")* [check: nets]
- [ ] Its ground behaves the same for Lad on foot and for karts: ice that is slippery on foot is slippery in a kart. No piece gets a kart surface of its own. *(w: "those two are inextricable"; planned: the old "Kart surface" option goes in step 2 of the kart plan)* [by eye]

## 5. Planets and gravity

- [ ] Decide whether it can be a planet. Only plain solid land can. Anything bouncy, one-way, climbable or otherwise special cannot. [check: planet, planets]
- [ ] In detail: it can only if it is land, solid on all sides, one connected part and still, with no opening or interior (the Arch, Tunnel, Half-pipe and Loop are the exceptions, each with its own fields; buildings never), and has no bouncy, one-way, climbable, hazard, water or conveyor surface. It then gets a simple inner shape (point, line, box, cone, ring, disc or path) that pulls toward its nearest point, sized from the piece. [check: planet, planets]
- [ ] Compare the visible model with the solid shape at 1x and 8x. Where the gap passes 0.25 m, a made-for-it hitbox takes over from that size. A planet's hitbox is rounded by the same amount as its pull. [check: planet]
- [ ] A piece that can float has a visible, solid underside. [check: solid, by eye]
- [ ] If it can, it has its **own arrangement of gravity fields** made for its shape, which scales and moves with it. [check: planets]
- [ ] A maker can uncouple its gravity field, and the planet then plays as before. *(ours)* [check: gravityShape]
- [ ] A piece that turns gravity keeps the camera calm: the view stays behind Lad in a flip, he stays in sight, and the held key goes on leading the same way. Add a case to `gravityCamera.test.mjs` for a new kind of turn. *(ours)* [check: gravityCamera]
- [ ] Its surface material wraps the whole planet with no seam. [by eye]
- [ ] Ground up to 50° is footing, 50° to 80° is a slide, steeper is a wall. Lad never hangs in the air on any of it, and a wall never refills his air moves. *(ours)* [check: slopes]
- [ ] A new sloped or round piece passes `dev/qa/successor/slopes.test.mjs` at normal size and stretched tall. *(ours)* [check: slopes]
- [ ] Lad's ordinary rules hold there. Anything a move limits (one spin per jump, for example) is limited the same way on, off and between planets. [check: planets, by eye]
- [ ] Arriving on and leaving its gravity does not snap the camera. [check: gravityRules, by eye]
- [ ] A piece that can be a planet also works as a moving, turning and resized planet. Add it to the cases in `planets.test.mjs` and `movingPlanets.test.mjs`. *(ours)* [check: planets, movingPlanets]
- [ ] A round piece that can be stretched names the sides that stay equal in `scaleTies`, and `scaleFit` if some proportions break it. *(ours)* [check: planets, by eye]
- [ ] While a piece is a planet (its gravity fields have not been uncoupled), placing other pieces on it works the same as on a planetoid. *(planned)* [by eye]
- [ ] If Lad can ride it, drive it round a planet: he boards on every side, tilts with it, and the camera stays outside. *(ours)* [by eye]
- [ ] Anything that changes gravity is checked in first person too. The view turns at the Gravity turns speed and never flips. *(ours)* [check: gravityRules, by eye]
- [ ] Anything the hero can ride: getting off it on a planet's side leaves him standing on the planet, still or moving. *(ours, from w getting stuck inside one)* [check: hopOff]
- [ ] A solid piece is quick to stand beside in a gravity field: `turnedSpeed.test.mjs` times every piece, so a new shape with a slow height function fails. *(ours, from w's game slowing to a crawl)* [check: turnedSpeed]
- [ ] A curved piece is ridden on its true curve: no clicks in the lean, no bobbing. Add it to `smoothRide.test.mjs`. *(w: "choppy, like it's changing its angle by degrees")* [check: smoothRide]
- [ ] A piece he can go over the lip of, from outside to inside, holds him both ways, on foot and in a kart. *(w)* Try it by hand with `lipCross.mjs` too. [check: curvedDrive, tunnelDrive, by eye]
- [ ] Villagers stand on it when it is a planet. *(ours)* [check: villagersOnPlanets]

## 6. Size and names

- [ ] Enemies, characters and creature rides come in **fixed sizes: S, normal, L and XL**, not on a slider. The name changes with the size: Tiny Wobbler, Wobbler, Big Wobbler, Huge Wobbler. A new creature gets this by itself; `fixedSizes: true` or `false` in its definition overrides it. [check: sizes]
- [ ] Check it at all four sizes: body, attacks, how it is beaten, and whether Lad can still reach what he needs to. *(ours)* [check: works, by eye]
- [ ] Decide whether small or large needs its own behaviour or look. If so, it goes in `def.sizes`. [by eye]
- [ ] Where height matters by itself, as on a tree, it can be set apart from the size. *(w said this of trees)* [check: trees]
- [ ] Land, terrain, decoration and the like keep a free size slider. [check: sizes]
- [ ] The hero is called **Lad** in text, code and file names. Late branches: merge successor, then run `node dev/qa/successor/heroName.mjs --fix`. [check: heroName]
- [ ] Words in the editor about the hero go through `heroWords(level)`, so they say Lass and she when Lass is chosen. *(ours)* [check: hero_words]
- [ ] A piece made of repeated parts can offer both ways of resizing: `def.repeats` makes wider and deeper add parts, and Size enlarges everything. *(w asked for this on the Spike Trap)* [check: spikeTrap]

## 7. Settings

- [ ] The three words mean one thing each, everywhere: [check: words]
  - **Invisible**: it is there and works, but cannot be seen.
  - **Hidden**: it does not exist until something makes it appear.
  - **False**: it looks solid but can be walked through.
- [ ] How the camera treats the piece is set in one place, the Camera section, with every option kept. [check: camera]
- [ ] Wherever Lad stands still, the picture rests too. Beside every solid piece the camera may glide to its place, but it never jumps to and fro. *(w: "can you generalize so this doesn't happen again")* [check: stillCamera]
- [ ] Lad behind the piece: partly covered shows nothing, mostly covered shows only his dark shape, and a hole opens only when the piece fills most of the screen right at the camera. No piece brings its own see-through effect for this. *(w)* [check: coveredLad, by eye]
- [ ] If it can hold, give or spawn other pieces, it uses the shared Inside setting: `inside: { when: [...] }` on the definition, and `ctx.inside.fire(e, when, at)` at that moment. If it should or should not be held by others against the default, it says `fitsInside` (`src/parts/insideRules.js`). [check: inside]
- [ ] Every new, moved or remade piece says what sets Inside off (`inside: { when: [...] }`), or that nothing goes in it (`inside: false`, or the NOTHING lists in `src/parts/insideRules.js`). *(ours)* [check: inside]
- [ ] What a piece gives lands where Lad sees it, and he picks it up himself. *(w: it must visibly plop out and wait, never be collected at once)* Only a box bumped from below gives its coins straight to him. [check: inside, trees]
- [ ] A piece that can hold others is full again after a rewind, and gives the same again. *(ours)* [check: rewind.inside]
- [ ] Every setting follows **one order: game, level, area, zone, then rule or event. The later one wins.** It offers only the steps that make sense for it, and always a way back ("Back to the level's setting"). An area's setting starts as "Same as level". [check: settings_order]
- [ ] Play code reads the settled level (`ctx.level.settings`) and never asks the game or the main area itself. A value that can hold for the whole game goes in `GAME_SETTINGS` and `giveGame` in `src/game/forPlay.js`. *(ours)* [check: settings_order, by eye]
- [ ] A setting that can be overridden says what is in charge right now. *(ours)* [check: settingsBrowser, by eye]
- [ ] Do not add a second setting that overlaps an existing one. [by eye]
- [ ] Settings can be changed by rules and events where that makes sense. [by eye]
- [ ] It can be part of a group, and movement or appearance set on the group applies to it as part of the group. [by eye]
- [ ] Defaults suit most people. An automatic nicety is on, with a short, plain opt-out. [by eye]
- [ ] Every choice in a settings list has a value and a name to read, and the list starts on one of them. *(ours)* [check: choices]

## 8. Systems it belongs to

- [ ] **Placing a piece never switches on a system by surprise.** A bed placed from the palette is a bed: it does not add the day and night display or any home features. [check: systems, furniture]
- [ ] If a piece does need a system, placing it turns that system's row on in **Systems & displays**, in front of the maker, and names the piece. The maker can turn the row off and keep the piece as scenery. A system that is off shows nothing and takes no keys. [check: systems, settingsBrowser]
- [ ] A piece never turns a level into something bigger without asking. An enemy with a level asks "Turn on RPG for this level?"; if not, it just has more health. [check: settingsBrowser, by eye]
- [ ] Anything Lad can get on or drive is either a **kart** (made for racing; all karts share one way of driving) or a **ride** (any mount, or any vehicle with its own controls, for particular situations). Its definition says `rideGroup: 'kart'` or `rideGroup: 'ride'`. *(w: "'rides' are distinct from 'karts'")* [check: rideGroups]
- [ ] Each display can appear from the start, when first needed (the default) or when a rule shows it. [check: settingsBrowser]
- [ ] A display Lad needs is never hidden completely; it stays on screen or shows only when it matters. A new system with a display says in `src/game/systemsList.js` what needs it (`need`) or why nothing can (`free`), and when it matters (`matters`, `watch`). Add a level to `NEEDS` in `displays.test.mjs`. [check: displays]
- [ ] The interact prompt shows the key and one word that says what Lad does, such as Talk, Inspect or Ride. Never the piece's name or price, and never the key in a toast or a speech bubble. *(w: "always be just a single word, like 'talk' 'inspect' 'ride' etc")* How: give the piece `prompt` (or `interact.label()` in the home system). If it reads the key itself, call `pressHere(ctx, this, 'Ride', height)` from `src/input/pressPrompt.js` every step while Lad is in reach. [check: promptWords]
- [ ] Any screen, meter or panel it brings uses one of the two interface styles w chose: Lad's clothes for what is about Lad (hearts, pause), cut paper for the rest, above all the small and incidental things. Pictures: `successor/interface/A-scarf.jpg` and `C-paper.jpg` in the shared folder. *(w: "Going forward (note), the UI design language should be these two")* [by eye]
- [ ] Interface parts are drawn on the picture's own pixels, at the same resolution as the game, with the game's lettering: use `src/ui/handheld/` (`clothes.js`, `paper.js`, `letters.js`, `pane.js`), not browser text on a panel. Lay them out for Handheld at 640 x 360. *(w: "it's at the same resolution as everything else")* [check: handheldUi]
- [ ] It is drawn at the game's own resolution, with its layout and text sizes made for Handheld, and it still looks fine in Console. *(w: "the UI including the size of text will be designed around the handheld mode")* [by eye]
- [ ] Every move of Lad's has its keys and one picture in `src/ui/handheld/movePictures.js`, only in the red and the dark, and every screen that names moves draws it from there, the editor included. *(w: "strictly to two colors, the red and the dark", "a consistent language for moves")* [check: movePictures]
- [ ] Shift with a mouse button is one picture: write `{crouch}+{attack}` without spaces. [check: movePictures]
- [ ] On the play screen it does not write what a picture already shows, shows nothing twice, and takes as little room as possible. [by eye]
- [ ] Every window that opens over play can be used and closed with a controller, and the play screen is looked at with HUD size at 80% and 130%. The check covers the Noticeboard, the photo page, the Controls window and one message. *(ours)* [check: handheldUi, by eye]
- [ ] A window over play opens with `openModal()` and never takes or gives back the mouse itself: the game's own cursor does the pointing. *(w)* [check: cursor]
- [ ] Anything new on the play screen is a member of `src/ui/hud/layout.js`, so that messages, goals and a maker's own counters keep clear of it. It stands clear at HUD sizes from 80% to 130%, and it is hidden in photo mode. The check covers a maker's counters and messages. *(ours)* [check: handheldUi, by eye]
- [ ] Nothing it shows in play is left in the editor or the menus, by any way out: Backspace, the pause menu, the end of a level, a death, the middle of a death, a restart. A display is drawn with `mirror(root, { hud: true })` or `small()`, or has the class `play-only`. [check: leavingPlay]
- [ ] After a death its display matches the level again, and there is only one of it. An object that holds a display keeps the drawing in a field called `drawn`. A new kind of display is added to `PIECES` or `SHOW`, and to `EXPECT`, in `leavingPlay.test.mjs`. [check: leavingPlay]
- [ ] Money is always **coins**, never a second currency. Pay with `game.earnCoins`, charge with `game.spendCoins`; `game.addCoins` is only for coins picked up, or taken away with a negative number. [check: coins]
- [ ] A piece or system that knocks Lad out calls `player.kill(reason)` and takes no lives or coins itself. What a death costs, and game over, is `ctx.lives` (`src/play/lives.js`), so that every exception a maker sets holds. A piece that gives or takes lives uses `ctx.lives.gain` or `lose`. [check: lives]
- [ ] A message drawn on a sheet wraps; it is not cut off with dots. *(ours)* [by eye]
- [ ] A new part of the interface does not reuse a class name that the play screen looks for (such as `m2` or `r2`), or displays step aside for something that is not there. *(ours)* [by eye]
- [ ] Every screen is laid out for 640 x 360 units, fits in that, and keeps one size from its first frame. What loads late has its place kept. [check: screenRoom]
- [ ] Anything drawn on the play screen or in a menu uses the shared finish: no shadow, rounded box, gradient or typeface of its own. [check: finish]
- [ ] A play display follows Settings > HUD size, inside the main play screen or beside it. *(ours)* [check: handheldUi]
- [ ] The system a piece needs, and every new display, has a row in `src/game/systemsList.js`. Switched off, the piece stays as scenery. *(ours)* [check: systems, works, by eye]
- [ ] Something to find always comes with a way to use it: if a setting would hide that way, it gives way and the editor says so. *(ours)* [check: wardrobe]
- [ ] Furniture is one set shared by the editor and the home system, with nothing missing from either. As a plain piece it still does plain things: Lad can press E to sit, and whether a bed can be slept in is a setting. [check: furniture]
- [ ] If Lad could sit, lie or read on it, it says so with `seat`, `bed` or `books`, not special code. Look at him using it from the side. *(ours)* [check: furniture, by eye]
- [ ] If Lad can carry it, check it small and large: both mittens touch it, it stays out of his face and never goes into a wall. Long round things lie across his chest. *(ours)* [check: carry, by eye]
- [ ] If Lad wears it on his head or face, it is fitted through `headFit` (`src/play/player/ladkit.js`). Look at it on Lad from the front, side and back. *(ours)* [by eye]
- [ ] Anything Lad wears rests on his head or back and stays off the ground. *(ours)* [check: costume_fit, by eye]
- [ ] A garment is only itself: a skirt is just a skirt, armour just the armour, and nothing of another garment is built into it. What it leaves bare goes in `leaves` ('legs', 'arms', 'body'), and the body with its one fixed base (`BASE` in `wardrobe/parts.js`) shows there. *(w: "the skirt being just a skirt and not also the pants and socks")* [check: lass]
- [ ] A garment is looked at together with every other garment it can be worn with. A loose top sets `over`, so trousers and straps stay under it. *(ours)* [check: lad_wear, by eye]
- [ ] A top that hangs is looked at over a skirt, standing and running. *(ours)* [check: lass, by eye]
- [ ] Clothes that hang below the hips open for the legs on both heroes. Look at them running, frame by frame, on the `motion` sheet of `dev/wardrobe`. *(ours)* [check: lad_wear, by eye]
- [ ] Cloth over a folded leg never wraps it like a trouser leg. A boot or knee showing through for a moment is ordinary game clothing, not a fault; clear graphical wrongness is. Film every new skirt, dress or coat in the scenes of `dev/lad/scenes.mjs`, from the front and from behind. *(ours)* [check: lad_wear, lass, by eye]
- [ ] A long top is looked at crawling, crouching, pounding and on a swing, from behind too: nothing worn under it shows. *(ours)* [check: lad_wear, by eye]
- [ ] A hat, old or new, leaves both of Lad's eyes free, unless it is a helmet that covers the whole face. *(ours)* [check: lad_wear]
- [ ] No hair, ear or forehead comes through a hat, on any head, from any side. Look at Lass's longer hair from all four sides. *(ours, from w's note on the Baker)* [check: hat_fit]
- [ ] Every new or remade garment, hat or suit is looked at on both Lad and Lass, standing and running. *(ours)* [check: lass, by eye]
- [ ] Code that asks what the hero's own clothes are uses `ownOf(who)`, never `OWN`. *(ours)* [check: lass]
- [ ] A shell that covers the body (hair, a hood) has no open edges where it should be closed: count its edges, because thin holes are easy to miss by eye. The check covers Lass's hair. *(ours)* [check: lass]
- [ ] Anything worn on the back hangs outside Lass's hair. *(ours)* [by eye]
- [ ] What Lad wears from a powerup is checked on both heroes in every move: soles on the floor, hem off it, nothing through the cape. *(ours)* [check: powersWorn, by eye]
- [ ] A piece that reacts to being hit by Lad reads `strikeBtn(input)` from `src/input/strike.js`, not `input.attack`. *(ours)* [check: strike]
- [ ] Ordinary interactions are not tied to a kit. If a chair can be sat on, so can a park bench. [by eye]
- [ ] Systems stand alone where they can and act on each other through settings (day and night, for example, does not depend on homes). [by eye]
- [ ] If it depends on days, time or weather, it uses `ctx.sky` and the shared schedule words, never its own counter (`docs/successor/SKY.md`). *(ours)* [check: sky, by eye]
- [ ] If it can be read, its text, look and whether it is readable are the maker's choice. [check: furniture, by eye]
- [ ] Papers, notes and open books on a piece are blank unless the maker writes on them. *(ours, from w's notes on the Lectern and the Noticeboard)* [by eye]
- [ ] Anything that changes what Lad can do (hearts, movement, moves, stats) goes through `ctx.effects` (`src/play/effects.js`) with its own source name, or `game.addHeart()` for a heart container he keeps. Taking it away gives back exactly what it gave. *(ours)* [check: effects, by eye]
- [ ] Anything timed in play counts game time, never `setTimeout` or the wall clock, so pausing or sleep does not use it up. *(ours)* [check: timers, by eye]
- [ ] Anything that moves by itself uses the `dt` it is given or `ctx.time`, never a clock of its own, so that it slows down with the world in the Zoom Boots. The hero's own timing uses `ctx.heroTime`. *(ours)* [check: zoomBoots, by eye]
- [ ] Whatever the piece makes, it frees: playing a level ten times leaves no extra shapes or textures. *(ours)* [check: longrun, by eye]
- [ ] Shaders never multiply the running time by a value that can change. Add the movement up frame by frame. *(ours)* [by eye]
- [ ] Code the title screen uses does not import from the meadow, editor or play chunks; `dev/qa/w3_chunks.mjs` checks it. *(ours)* [check: w3_chunks]
- [ ] Sound goes through `sfx` or the music engine, never its own AudioContext. Code that keeps audio nodes listens to `onRenew`. *(ours)* [check: audio]
- [ ] A sign over a piece shows only where its key works: the sign and the key ask the same function. For rides that is `rideInReach()`. *(ours)* [check: rideSign]
- [ ] Every setting of the player is in Settings, once. Other menus open it (`app.openSettings`) and hold no switch or level of their own. *(w: Options and Settings held the same things twice)* [check: oneSettings]

## 9. Moves, attacks and animation

- [ ] Anything that adds or changes a move of Lad's works with the moves menu: it can be switched on or off, and adjusted, at every level the menu supports. [check: moves_menu, moveset]
- [ ] An air move asks `player.canFollow(next, standardAnswer)` and is listed in `FOLLOW_NEXT` / `FOLLOW_FROM`. A new move has a label, group and how-to in `src/play/player/moveset.js` and a show in `src/editor/moves/stage.js`. A move taught by a rule uses `setMove(name, on, { rule: true })`. *(ours)* [check: moveset, by eye]
- [ ] Picking something up is never a downgrade. Holding a weapon does not take away the spin. [check: spin31, by eye]
- [ ] What Lad carries is hugged in front of his chest, with both mittens touching it. Never overhead. At a wall the load touches first and he stops behind it; over steps, up slopes and on a mount he lifts it higher, still in front. [check: carry]
- [ ] A ride Lad hangs from has a line in `src/play/player/ridegrips.js` saying where his hands go, and they reach it at every size. With his arms full, one hand holds on and the other hugs the load. [check: carry]
- [ ] A ride whose shape the usual collision columns can't follow brings its own `rideBoxes`. One with no place for a horn or wheels sets `noGarage`. One with its own controls names them in `rideHint()`. *(ours)* [by eye]
- [ ] Anything meant to be climbed on foot, such as stairs and ramps, also works with something in Lad's arms. *(ours)* [check: carry]
- [ ] A piece that hides the hero inside it hides what he carries as well (`hidePlayer`, or a hold with `hide`). The check covers the cannon and the hiding barrel. *(ours)* [check: carry, by eye]
- [ ] A weapon's picture in the gear strip shows its shape at a glance, not end on. Turn it with `picture` in its record. *(ours)* [by eye]
- [ ] An attack looks like an attack, and **its effect shows its reach**: the swoosh covers what it hits. [check: run_punch, by eye]
- [ ] An effect happens where the thing it belongs to happens, and suits the piece at every size: leaves fly where the coin comes out, on a large tree too. [check: trees, by eye]
- [ ] An effect that turns or repeats moves in small steps, under about 40 degrees a frame at 60 frames a second. Faster than that, the eye sees several copies. *(ours, from w's note that the spin's slashes looked multiplied; the check covers the spin)* [check: run_punch, by eye]
- [ ] Every action has its own animation in the new style. Hands and feet touch what they hold or stand on, and nothing slides along without moving. This covers enemies, townsfolk and rides as well as Lad. [check: lad_anim, by eye]
- [ ] A hand or foot that holds something stays on its hold until it moves to the next one, on moving supports too. *(ours)* [check: lad_anim, by eye]
- [ ] Lad's arms and legs keep close to their natural length, 1.4 times at most. Out of reach, his body moves closer or the hold slips. Only a punch stretches, and on the monkey bars his arms may reach 1.5 times, thinning evenly (w approved that pose). *(w: "his arms freakishly distort")* [check: limb_length]
- [ ] When Lad goes round or along something, each hand and boot keeps to its own side of his body. *(ours)* [check: climb_around]
- [ ] Anything Lad can hold: try it enlarged too, and move on it in every direction the controls allow. Hands and feet stay on its surface. *(ours)* [check: climb_around, by eye]
- [ ] A move reads from behind, where the game camera is. Lad's body and big head hide whatever happens on the middle line. *(ours)* [by eye]
- [ ] Look at a move in both directions, and at its start and stop: climbing down, not only up. *(w: "climbing down looks buggy")* [check: climb_down, by eye]
- [ ] Film a new animation of Lad's from at least three angles with `dev/lad` and look at the frames. A mesh whose vertices change every frame sets `userData.noBatch`. *(ours)* [by eye]
- [ ] A weapon is looked at in both heroes' hands: aiming, swimming, riding, climbing and in first person. Its moving parts and picked colours show in each. *(ours)* [check: weaponsHeld, by eye]
- [ ] An idle does not start at once: the hero stands still first, with long pauses between idles. Lad and Lass have the same number. *(w)* [check: idles]
- [ ] A hand travels from one place to the next on a path; it never jumps or passes through the body. *(ours; the check covers the idles only)* [check: idles, by eye]
- [ ] Anything that hangs from the hips (skirt, dress, gown, kilt, coat, robe) uses the cloth rig in `drape.js` and gets no fixes of its own. No pose may test for a garment; fix the rig for all of them. Judge it on jank and on the cloth staying one piece, never on how far it rides up. *(w: "future clothing items can simply be modeled and added without bespoke checks and fixes for each of them")* [check: drape, by eye]
- [ ] A foe can be hit, knocked over, picked up and thrown like the others, or its hand-over says why not (too big, a boss). *(ours)* [check: fight, by eye]
- [ ] A new attack draws its reach in "Show hitboxes" (`seeHit`), and the reach drawn is the reach used. *(ours)* [by eye]

## 10. Dying and coming back

- [ ] By default, dying puts **everything back to how it was when the checkpoint was reached**. If the piece can be collected, beaten, broken, opened, moved or switched, test it: change it after a checkpoint, die, and look; then change it before the checkpoint, die, and look. [check: rewind.sweep, rewind]
- [ ] Run `node dev/qa/rewind.sweep.mjs --only=<id>`. State kept in closures or module tables needs `ctx.rewind.add` or `rewindTable`; lasting records use `rewindKeep` (see `src/play/rewind.js`). *(ours)* [check: rewind.sweep]
- [ ] Anything that can fall or leave the level asks `world.killY` or `world.deathZones`, never `settings.killY`. A new move or ride that carries Lad down on purpose is not a long fall: add it to `CARRIED`, or report it as grounded or wet. *(ours)* [check: falling, deathZones]
- [ ] Maker-only zone pieces do not count toward the level's bounds (`countsAsPiece`). A piece that reaches beyond its size says so through `sizeFor`/`baseFor`, or an `offset` prop. *(ours)* [check: deathZones, by eye]

## 11. In the editor

- [ ] It can be placed, moved, turned, resized, copied, undone and saved without surprises, on the ground, on the side of another piece and in empty air. [check: pieceEditor, placing.browser]
- [ ] If it belongs on a wall, its definition says `goesOn: ['wall']` or `['floor', 'wall']`, and its back is local -Z, so it turns to face out from a wall by itself. *(ours)* [check: placing.browser, by eye]
- [ ] Its palette picture shows the current model. [by eye]
- [ ] If it is terrain, touching or overlapping identical pieces **join** into one shape (with a "don't join" option). Pieces with their own motion or their own hidden or appearing setting do not join, unless the whole group shares it. [check: terrainJoins]
- [ ] Where joined pieces of land touch or overlap, the side wall reads as one face: no line, rounded edge or layer border at the join. *(w: "The problem is the seam between them on the side")* [check: terrainJoins, by eye]
- [ ] A terrain shape that joins sets `joins: true`, and its `buildMesh` takes the joined boxes as its third argument. Editor code that picks meshes accepts `userData.inJoin` as well as visible ones. *(ours)* [check: terrainJoins, by eye]
- [ ] Panels and pop-ups keep their size while in use. Pressing, selecting or playing never changes the size or moves the controls. An option that only sometimes applies stays visible, greyed out. [by eye]
- [ ] New interface parts follow the 3DS look and do not look like a phone game. [by eye]

## 12. Proposed, waiting for w

Not rules yet. The first comes from the settings report, which w has not ruled on in detail. The others are w's ideas whose designs are not approved yet. Follow them where it costs nothing, and do not present them to w as decided.

- [ ] One idea has one display. [by eye]
- [ ] Checkpoints wear red and white checks, in the same family as the endings (section 2). *(w asked for this, with a "maybe" about the red. The designs wait for w.)* [by eye]

## 13. Finishing

- [ ] A problem is fixed where it starts, so it cannot come back in another piece. No patches over one case. [by eye]
- [ ] Nothing else changed. If you were asked for one thing about a look, everything else stays as it was. [by eye]
- [ ] It was looked at in the real game and editor, at normal play distance. *(ours)* [by eye]
- [ ] It was tried resized, stretched, turned, grouped and moving; with Lad on foot and riding; and with enemies, where those apply. *(ours)* [check: works, pieceEditor, by eye]
- [ ] `node dev/qa/successor/gate.mjs` shows no new failure. *(ours)* [by eye]
- [ ] The hand-over names the branch, what changed, what was tested, what was **not** tested, and any new general rule for this list. *(ours)* [by eye]
