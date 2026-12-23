# Remodelling a world piece for TOYBOX: read all of this before you model

TOYBOX is a 3D platformer and level maker that runs in a browser. The owner is replacing every old, primitive model with
one that belongs in **a Nintendo game on the 3DS**. You are the artist for one piece or a tiny family. You have a lot of
time and budget; the owner explicitly asked that no piece gets a lazy pass. Make something they will be delighted by.

## The look
Influences: **Super Mario 3D Land** (chunky, bevelled, instantly readable toys), **Animal Crossing New Leaf** (cosy, rounded,
hand-painted, charming proportions), **Wind Waker** (bold simple shapes, confident silhouettes, warm colour). Take the feeling,
never copy: no question blocks, no warp-pipe shapes in green, no Nintendo faces, logos or items. Original designs only.
- See the hero and the ground it must sit beside: `/tmp/ref_pip.jpg` (approved Pip) and `/tmp/ref_terrain.png` (approved terrain).
- See the old model: `/tmp/legacy/<id>.jpg`; its label, size and colliders are in `/tmp/legacy/<id>.json` (the `data` field is
  huge: print only the other keys). How it behaves and which parts move: grep its id in `src/parts`, `src/kits`, `src/franchises`.
- If the old basic design is good, keep the idea and make it beautiful. If it is dull or unclear, redesign it. A player must
  know what it does from its shape alone, at 360 lines, from 10 metres away.

What separates a 3DS-tier model from the old ones:
1. **Shape design.** Exaggerated, slightly squat proportions; one big idea; big / medium / small forms. Tapers, flares, curves, gentle
   bulges and leans. Never a stack of raw boxes, cylinders and cones.
2. **Every edge is bevelled**, and wide enough to catch light (3 to 10 cm on a metre-size piece).
3. **Construction detail that makes sense**: rims, feet, hinges, straps, pegs, collars, trim, caps, inset panels. Things rest on, wrap
   around or slot into each other; nothing floats, nothing interpenetrates by accident, and nothing is z-fighting.
4. **Controlled colour**: 2 or 3 main colours plus one accent, saturated and warm, with value contrast between parts. Use the palette
   `C`. Colours come out a bit darker under the game's light, so pick them bright. Black is never pure: use `C.ink` or `C.navy`.
5. **Quiet painted texture** (wood, stone, cloth, leaves...) at a fixed size in metres. Big areas are never flat plastic, never noisy.
6. **Charm**: one small touch nobody expected (a wobble in the plank, a patch, a tiny leaf, a heart-shaped keyhole).
Not wanted: photo-realism, fussy tiny detail (anything under about 3 cm vanishes), high polygon counts, dark or grey-brown murk, black
tech boxes with words on them, glowing neon outlines. Prefer sculpted symbols to words.

## Budget
Small prop up to about 2,500 triangles, normal piece 1,500 to 5,000, a big showpiece 8,000. Few materials (each is a draw call per moving node):
aim for 7 or fewer draw calls. Spend triangles on silhouettes and curves, not on hidden or flat parts. Build time under about 150 ms.

## How to build it
Write `src/successor/models/world/<id>.js`, importing only `../worldkit.js` (or a small shared family file `_<family>.js` in the same folder).
**Read `src/successor/models/worldkit.js` fully** (it is documented) and `src/successor/models/world/_example.js`. Shape:
```js
export default {
  id, label, family,                 // family = the group shown in the gallery (you are told which)
  size: [w, h, d],                   // metres, the old def's size unless told otherwise. Pip is 2.1 m tall with his bobble and 0.8 m wide.
  build(opts = {}) { const m = new Model(); ...; return m.done(); },   // origin at the BOTTOM CENTRE, front faces +Z
  animate(group, t, opts) {},        // optional: pose named nodes for time t in seconds (group.getObjectByName). Loops smoothly.
  variants: [{ label, opts }],       // optional: states (on/off, open/shut) and, for resizable pieces, other sizes
  hitbox: [...] or (opts) => [...],  // see below
  notes: '...',                      // two or three plain sentences for the owner: the idea, what moves, what is solid
}
```
- Keep the old footprint and any functional measurement (platform top height, doorway width, rung spacing, ring opening, lane width),
  because levels depend on them. Trim may stick out by up to about 10 cm.
- Moving parts must be separate `m.node(...)`s with the pivot in the right place, so the game can animate them. Animate as the real piece does.
- **Resizable pieces** (old scaleMode `xyz`, `xz`; see the json): `build({ size: [w, h, d] })` builds at that real size. Details keep their
  size in metres and *repeat* or slide apart (`spread`, `rbox`); texture never stretches or squeezes. Include variants for a small, a long and
  a big one. `uniform`, `radial` and `none` pieces need no size option.
- Textures: `mats.wood()`, `M(color, {tex, kind})`, or your own with `paint()` (repeating, metres) or `picture()` (one face, with a UV 0..1 `panel`).
  Pictures: at most 256 px, large shapes, no small text.
- Do not edit worldkit.js or anyone else's files. If you need another helper, write it in your own file.
- Use no em dashes in text the owner reads (label, notes).

## Hitbox
Many old pieces could be walked straight through. The new rule: what looks solid is solid, with a simple shape that follows the model.
List a few primitives: `{ type: 'box', size: [w,h,d], pos: [x,y,z], rot }` (pos = bottom centre), `{ type: 'cylinder', size: [radius, height], pos }`,
`{ type: 'sphere', size: [radius], pos }` (pos = centre). Flags: `sensor: true` (touch only: pickups, zones), `oneWay: true` (jump up through),
`bouncy: true`, `hurts: true`; plus `note`. Keep walkable openings open. Usually 1 to 6 shapes. Do not leave visible solid parts uncovered.

## Work like this
1. Look at the references and old model. Read how the piece works. Decide the one big idea.
2. Build. Then `node dev/models/shot.mjs <id>` and **open the printed image with the Read tool**. Six views: beside Pip, back, side,
   the real pixel look, and the hitbox. Options: `--variant=0`, `--t=1.2`, `--zoom=1.6`, `--night`, `--tag=x`, `--views='[["top",0,1.2]]'`.
   The machine is shared with other artists: run one shot at a time, and keep scratch files in your own folder `/tmp/work-<id>/`, never loose in /tmp.
3. Criticise it as an art director would: silhouette, proportions, colour, edges, contact with the ground, back and underside, readability in the pixel
   view. Is it clearly better than the old one, and is it worthy of a Nintendo game? Fix the worst thing. **At least four rounds.** Do not stop at
   "good enough"; also check every variant and two animation times.
4. Finish with no errors from the shot tool. Do not commit, and touch nothing outside your files.
Reply in at most 5 lines per piece: what it looks like, triangles / draws, anything weak you could not solve.

## The bar, and who has been here before you
Finished pieces to match in quality and spirit: open `/tmp/r1.jpg`, `/tmp/r8.jpg` and `/tmp/r9.jpg`, and read one or two of their files (`star_gate.js`, `link_door.js`,
`checkpoint.js`, `cannon.js`, `spikes.js`). Shared materials you may import: `_fire.js` (flames), `_ice.js` (ice and snow), `_doors.js` (beams, boards, hinges).
Lessons from them: Pip already owns teal, orange and yellow, so contrast with him; do not make everything red, gold and blue: give the piece its own two colours;
large dark or shaded sides look muddy, so lighten them; keep under 5,000 triangles by using fewer segments on small round parts (8 to 12) and `lump` detail 2;
the most important part of the piece must be visible from the high game camera (the pixel view); every variant you list will be shown to the owner.
Your files must run as strict JavaScript modules: declare every variable (`const`, `let`), since the shot tool forgives an undeclared one and the gallery does not.
