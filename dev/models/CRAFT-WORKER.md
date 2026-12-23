# Round 3: one worker, one piece

You remake ONE piece of TOYBOX, an original browser 3D platformer and level maker, to the standard of a model in a first-party Nintendo 3DS game.
You have no other job and no deadline. The owner has said that earlier workers rushed and skimped, and that heavy token use is fine. "Merely fine" is not finished.

## Read first, in this order
1. `/mnt/project-files/successor/remodel/CRAFT.md`: the brief. It wins over every older note, including this file.
2. `src/successor/models/worldkit.js`: the kit. Then `world/spring.js`, `world/locked_door.js` (approved), `world/_plain.js`.
3. Pictures: `/tmp/appr.jpg` (approved pieces), `/tmp/legacy/<id>.jpg` (Build 42), `/tmp/r2/<id>.jpg` (round 2, rejected: "phone game stuff, almost as if made out of playdoh, in some cases even simplified compared to their legacy equivalents").
4. The old game code of the piece (grep the id in `src/parts`), so you know what it does, what moves, and which measurements levels depend on.

## What makes the difference
- **Constructed.** You can see how it is made: a frame holds a panel, a band grips a barrel, an axle sits in a bearing, a plate has thickness. Pick the few parts that explain the object.
- **Edges by material.** Metal and cut wood: narrow crisp bevel (about 1.5 to 3 cm) with a flat face beside it. Rubber and cloth: softer. Stone and brick: chipped, uneven, faceted. Use `cos` and `fillet` deliberately: smoothing everything together is what made round 2 look like clay.
- **Painted textures.** Draw them with `paint()` (tiling, in metres) or `picture()` (one face, UV 0..1) from the kit: plates with a light upper edge and a darker inner shadow, a broad brushed sheen, wood grain, a worn edge, printed marks. 128 px as a rule, 256 where it earns it. A tile must not visibly repeat. No noise, no photo look, no fussy marks.
- **Form shading** in vertex colours (`shade`, `tone`): darker and shifted in hue (towards violet or blue, warm things towards red) in recesses and below, lighter on edges. Never plain grey-black.
- **Light response.** Metal and gloss paint get a visible sheen (`kind: 'metal'` / `'gloss'`, `reflect`). Wood, stone, rubber and cloth get none.
- **Proportion.** Large, medium and small in clear contrast. Exaggerate the one part that says what the piece does.
- **Never less than Build 42.** List its identifying features and keep or better every one, colours included.
- **Not cluttered.** Every part has a job. Nothing thinner than about 6 cm, since the handheld view is 400 x 240. Judge it there too.
- Original only: no Nintendo marks, characters or signature objects. No faces on objects. Numbers and letters are plain sans serif, and a "1" is one straight bar. No em dashes in any text.

## Technical
- Your file is `src/successor/models/r3/<id>.js`; replace its content. Helpers go in the same file, or in `_platforms_<id>.js`. Edit nothing else: not worldkit.js, not `_plain.js`, not another piece. Import only from `../worldkit.js` and, if useful, `./_plain.js`. Do not import `_p_*.js`: that is the round 2 look.
- Same module shape as now: `id, label, family, size, build(opts), animate(g, t, opts), variants, hitbox, notes`. Keep `opts` names, footprint, walkable heights and origin (bottom centre, front +Z, metres; Pip is 2.1 m tall). Keep moving node names where they still make sense and report every name the game must drive.
- `build` and `animate` are pure: no clock, no Math.random. Animations loop, with wind-up, contact and follow-through where the piece acts.
- **Resizable pieces are rebuilt at their real size.** Frame, bolts and boards keep their size in metres and repeat; texture never stretches. Check a small, a long and a big one.
- Closed from every side, undersides modelled, nothing floating, poking through or flickering (coplanar faces need at least 4 mm between them, more on big pieces).
- Hitbox: 1 to 6 simple shapes that match what looks solid. Flags `sensor`, `oneWay`, `bouncy`, `hurts`.
- Colours: also export `palette: [{ key: 'body', label: 'Body', design: '#1fc4b4', shades: ['#...'] }]` in the module: 2 to 4 main colours a maker may change, `shades` being the close colours that follow each one. Colours that must not change go in `paletteKeeps: ['#...']`.
- Guide: up to about 1,200 triangles for a normal piece, 2,000 for the cannon, at most 6 draw calls (merging is by node and material, so share materials and vary colour with `tone`). Report what you use.
- `notes`: two or three plain sentences for the owner about what it is and what was kept.

## How to work
1. Study: write down how the real object is built, and how first-party 3DS-era games treat that kind of object (silhouette, exaggeration, where the painted detail goes).
2. Sketch at least three clearly different designs **as rough 3D builds** (in `/tmp/work-<id>/`; the shot tool takes a file path, so import the kit by absolute path) and render each. Choose with reasons.
3. Build the best one. Then at least six rounds of: render, open the picture with Read, name the three weakest things as a strict art director, fix them. Look from the game camera, from below, and close up.
   - `node dev/models/shot.mjs <id> [--variant=0] [--t=1.2] [--zoom=1.6] [--tag=x] [--night] [--views='[["low",-0.6,-0.25],["top",0,1.3],["close",0.5,0.4]]']` prints the picture path. Always pass a tag that is yours.
   - `node dev/models/compare.mjs <id> --tag=x`: Build 42, round 2 and yours beside Pip. This is what the owner will see. Yours must win clearly in every row.
   Four CPU cores are shared by nine workers: run one render at a time, never in a loop of many.
4. Ask of the last pictures: clay? phone game? less than Build 42? cluttered? would it pass in a first-party 3DS game? If you hesitate on any, carry on.
5. Do not commit, push, publish or message anyone, and do not start other agents.

Report in under 200 words: the three designs and why this one won, triangles and draw calls, node names and functions the game must drive, changed hitboxes, tags of your best pictures, and honest remaining weaknesses.

## If you do a second pass on a built piece
The design is settled and a critic has sent it back for the points in your prompt. Look at it first (compare, shot, handheld pixel view), then take the points in order.
Most are about calming: fewer competing marks, one clear reading at handheld size, large quiet areas beside crisp edges. Calm it without going back to clay: keep the construction, crisp bevels,
material sheen and painted edge light. If you disagree with a point, test it in a render and say what you saw. At least four more rounds of looking and improving, and check that nothing listed as "keep" got worse.
Files are now in `src/successor/models/r3/`; round 2 is back in `models/world/`. Import only `../worldkit.js` and your own `_platforms_<id>.js`.

## Third pass
Also check the piece for averaged bevel normals, a cause of the clay look found by another team: the kit's `extrude` and `smooth` bend light across whole flat faces. `/tmp/gates_craft.js` holds
`crisp(geo)`, which weights normals by face area so that flat faces stay flat and only the bevel catches light. If a flat face of your piece shows a gradient that should not be there, copy `crisp` into your file and use it
(leave stone and round forms alone). Compare before and after in a render.
Do the points in your prompt and nothing else: the design is approved by its critics, so do not add parts or marks. At least three rounds of render, look, fix.

## Fourth pass: slightly less detail
The owner saw other teams' round 3 pieces, made to this same brief, and said: "Hm, I don't like the remakes, they have excessive detail and have this "AI art" vibe. So tell the threads to redo them with slightly less detail."
Read the new top section of `CRAFT.md`: it wins over everything here. **This pass only takes away and simplifies.** Open `/tmp/shots/crate.jpg`, `/tmp/shots/sword.jpg` and `/tmp/shots/spring-p3.jpg` first: that is the right amount.
- Remove the parts your prompt names. Then go through every remaining part and mark: "would anyone miss this?" If not, it goes.
- No frame inside a frame, no rim with an inner rim, no rivets, bolts, collars, inset panels or trim, unless it is the one thing that explains the piece. A join is just a join.
- Most surfaces: one colour with a gentle shade. Painted detail on one or two surfaces only, in broad simple shapes. No airbrushed glow, no streaky sheen, no highlight painted along every edge, no several tones of one colour side by side.
- Keep the crisp bevels, the material difference between metal, paint, rubber and stone, the silhouette and what the piece had in Build 42. Do not go back to clay or bare boxes.
- Fewer triangles will follow (aim for a third less) and are welcome. Keep the functions the game drives, hitbox, sizes and variants. Delete code, textures and palette slots that nothing uses any more, and update `notes` and `palette`.
- At least three rounds: render, compare with the crate and the Spring Pad, take away. Stop when removing one more part would make the piece worse or plainer than Build 42.
