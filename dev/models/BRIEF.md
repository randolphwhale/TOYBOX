# Remodelling a world piece for TOYBOX, second round: read all of this first

TOYBOX is a 3D platformer and level maker in a browser. You remake a few pieces that belong together. The owner judged the first round
**far too detailed** ("You're overestimating how detailed a 3ds model should be") and too much like Wind Waker. They then approved the
**Spring Pad** and the **Locked Door** as made now. **Match those two in style and plainness.** Look at them first: `/tmp/approved.jpg`
(top row: rejected first try, too bare; bottom row: approved spring and door), and read `src/successor/models/world/spring.js`, `locked_door.js`, `_plain.js`.

## The look
Super Mario Galaxy, Mario Kart DS and Animal Crossing: New Leaf: plump, clean, shiny toys with a designed silhouette. Original designs only: no
question blocks, no green warp pipes, no Nintendo characters, logos or items. Not bare boxes and cylinders either: a taper, bow, dome or flare makes a shape designed.
1. **One shape, one idea.** Say the piece in five words. Build that and stop. It must say what it does from the high game camera.
2. **Two to four parts.** If the piece is still recognisable without a part, remove the part. No rivets, stitches, straps, buckles, patches, trims, cracks,
   collars, tiny leaves, charms, or things hanging off things. One emblem or painted mark at most, and only if it tells the player something.
3. **Two or three colours**, bright and warm, with contrast between parts. Nothing dark, grey-brown or muddy. Vary the colours between pieces.
4. **Surfaces only from `_plain.js`**: `shine` toy paint, `plain`, `gold`, `steel`, `boardMat`, `woodMat`, `stoneMat`. No other texture, no noise, no pattern.
   Plain brown or flat grey slabs look poor: wood uses the board or timber material, and round or bow the shape. One soft light-to-dark blend with `shade` is good.
5. **Nothing thinner than Pip's thumb** (about 8 cm). Big calm areas.
6. **Versions change one thing** (colour, state, size), not the build. At most about five variants, and all are shown to the owner.
7. **Movement carries the charm**: a clean squash, bounce, swing or spin.
Triangles: small prop up to 300, normal piece 300 to 700, a big machine or building 1,200 at the very most. Fewer is better. 12 to 16 sides round is right
for a big round part, 6 to 8 for small ones; `lathe` and `extrude` with `steps: 1, bseg: 1`; `rbox(..., { seg: 1 })`. Up to 5 draw calls.

## How to build
Overwrite `src/successor/models/world/<id>.js` (the first-round version there shows how the piece works: keep its id, label, family, `opts` names, size and moving node
names, and throw the look away). Import only `../worldkit.js` (documented: read it) and `./_plain.js`. If your pieces share something, put it in one new file
`_p_<family>.js`. Never edit worldkit.js, `_plain.js` or anybody else's file, and do not import first-round helpers (`_doors.js`, `_levelflow.js`...).
```js
export default { id, label, family, size: [w, h, d],
  build(opts = {}) { const m = new Model(); ...; return m.done(); },   // metres; origin at the BOTTOM CENTRE; front faces +Z. Pip is 2.1 m tall, 0.8 m wide.
  animate(group, t, opts) {},        // pose named nodes at time t; loops smoothly
  variants: [{ label, opts }], hitbox: [...] or (opts) => [...], notes: '...' }   // notes: two or three plain sentences for the owner. No em dashes anywhere.
```
- Old model: `/tmp/legacy/<id>.jpg`. Often its basic idea and colours are right and only need to be made plump, clean and designed. Behaviour: grep the id in `src/parts`, `src/kits`, `src/franchises`.
- Keep functional measurements (platform top, doorway width, rung spacing, ring opening, lane width): levels depend on them.
- **Resizable pieces** build at the real size: parts keep their size in metres and repeat or slide apart (`spread`), texture never stretches. Show one small and one big variant.
- **Hitbox**: what looks solid is solid, with 1 to 4 simple shapes following the model: `{ type: 'box', size: [w,h,d], pos: [x,y,z], rot, note }` (pos = bottom centre),
  `{ type: 'cylinder', size: [radius, height], pos }`, `{ type: 'sphere', size: [radius], pos }` (pos = centre). Flags `sensor`, `oneWay`, `bouncy`, `hurts`. Keep openings open.
- Declare every variable; the files are strict modules.

## Work like this
1. Look at the approved picture, the old model and how the piece works. Pick the one idea.
2. Build, then `node dev/models/shot.mjs <id>` (options `--variant=0 --t=1.2 --zoom=1.6 --tag=x`) and **open the printed image with Read**. One shot at a time; scratch files only in `/tmp/work-<id>/`.
3. Judge it hard beside Pip: is it as plain as the approved door? Does it look poor or bare, like the rejected top row? Is the silhouette designed? Any hole, flicker, floating part, or muddy shade?
   Fix the worst thing, at least three rounds per piece. Then remove one more part. Check every variant and two animation times.
4. Finish without errors. Do not commit or push, and touch nothing outside your files. Do not start other agents.
Reply with one line per piece: the idea, triangles / draws, and anything weak you could not solve or that the game code must know (moved origin, changed opening).

## Lessons from batch 1 (all kept: `/tmp/batch1a.jpg`, `/tmp/batch1b.jpg` show the level to match)
- Shared pieces you may import: `_plain.js`, and `_p_market.js` (`coin`), `_p_fire.js` (`addFlame`), `_p_village.js` (plump cut-out board, post tint), `_p_levelgates.js` (padlock, spiral).
- White vertex-coloured materials turn grey with `glow`; leave glow out when colour comes from the vertices.
- If a piece had node names or a pose function the game drives, say in your reply what changed. Keep the footprint; do not grow past it.
- No faces on objects.
- More shared pieces you may import: `_p_zone.js` (editor zone box), `_p_logic.js` (logic body, lamps), `_p_camera.js`, `_p_gateway.js` (arch, swirl), `_p_sports.js`, `_p_race.js`, `_p_gates.js` (numerals, coin sign, arch), `_p_games.js`, `_p_gravity.js`, `_p_water.js`, `_p_platforms.js`.
