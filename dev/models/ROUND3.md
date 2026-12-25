# Your brief: remake ONE piece of TOYBOX to real first-party 3DS quality

TOYBOX is a 3D platformer and level maker in the browser. You own one piece and nothing else. Take as long as it needs: heavy use of time and tokens is
expected and wanted. The owner, on the last version: "many of the remodels don't look 3DS quality to me, they're like phone game stuff, almost as if made out
of playdoh, in some cases even simplified compared to their legacy equivalents. ... it *rushes* and *skimps on effort*." A piece that is merely fine is not finished.

Read first, in this order:
1. `/mnt/project-files/successor/remodel/CRAFT.md`. It is the brief and wins over every older note (BRIEF.md, DETAIL.md, ROUND2-NOTES.md here are older).
2. `src/successor/models/worldkit.js` (the tools) and `src/successor/models/r3/_scenery_craft.js` (this round's wood, metal, coin).
3. The pictures: `/mnt/project-files/successor/remodel-items/approved-round3.jpg` (the crate top right is the approved standard for constructed, painted wood),
   `/tmp/shots/locked_door.jpg` and `/tmp/shots/spring.jpg` (approved), `/tmp/legacy/<id>.jpg` (the legacy piece: three angles beside Lad) and `/tmp/shots/<id>-r2.jpg` (round 2, the "playdoh" one).
4. The legacy source of your piece, for what it does in the game and which settings change its look.

## What makes it first-party 3DS and not a phone game
- **Built, not moulded.** Someone in this world made it. Show how: posts carry beams, planks sit in frames, a roof has rafters or a ridge, cloth has a hem and hangs from a rail, metal has a collar where it meets. Choose the FEW joints that explain it and model those properly.
- **Edges by material.** Sawn wood and metal: narrow crisp bevels (1 to 3 cm). Cloth: thin, folded, soft. Stone: facets and chips. Never one fat rounding on everything.
- **Painted textures carry the detail**, normally 128 px (256 where it earns it): grain, weave, brushed reflection, with painted edge light, inner shadow where parts meet, and shading that shifts in HUE (wood shadows go red-brown, white goes lilac, yellow goes orange). No noise, no photo realism, no flat plastic colour areas on large parts.
- **Big, medium, small** in clear contrast, with calm areas. A designed silhouette you recognise at 40 pixels. A little lean, taper or asymmetry, as if drawn by hand. Not a stack of primitives.
- **Rich colour**: two or three main colours that belong together and one considered accent.
- **Light response by material**: sheen on metal, glass and gloss paint; none on wood and cloth.
- **Never less than legacy.** Write down every feature the legacy piece has. Each one that gives it identity is kept or bettered.
- **Not cluttered.** The first round failed for too many ideas on each piece. Every part has a job. No rivets, stitches or trinkets for their own sake.
- Original designs only. No Nintendo characters, logos or items. No faces on objects. No stars or arrows as filler.
- Numbers and letters are plain sans serif. A "1" is a single straight bar: no flag, no foot (`onePts`, or the ready `coin()` in `_scenery_craft.js`). The money in this game is coins and Sparks (a yellow four-sided gem).

## Tools
- `_scenery_craft.js`: `plank(len, wide, thick, {axis, bevel, seed, col, ends, cut, bow, rows})` is a sawn board whose painted edge light and grain fit its width; `wood(colour)` its material, with `OAK`, `PINE`, `WALNUT`
  (any colour works, painted wood too); `goldMetal()`, `iron(c)`, `enamel(c)`, `coin(m, R, {p, r, in}, {seg, both})`. All pieces of this set share them so the set looks like one game. Do not edit `_scenery_craft.js`, `worldkit.js`, `_plain.js`
  or anyone else's file. Paint your own textures inside your module with `paint(key, w, h, metres, fn)` or `picture(key, ...)`; keys must start with your piece id. Do not import round 2's `_plain.js` / `_p_*.js` looks.
- Colours come from a few named main colours at the top of the file; every close shade is worked out from them (`tint`), so a maker can recolour the piece later. Export `palette: [{ key, label, design: '#hex' }]` (at most 6, normally 2 to 4) on the default export.
- `node dev/models/shot.mjs <id> [--variant=N] [--t=1.2] [--zoom=1.6] [--tag=x] [--night] [--views='[["name",azimuth,elevation,"px|hit"]]']` prints triangles, draws and size, and writes `/tmp/shots/<id>[-vN][-x].jpg`. Open it with Read.
- `node dev/models/compare.mjs <id> [--variant=N]` writes `/tmp/shots/<id>-cmp.jpg`: legacy, round 2 and yours beside Lad, from three sides. Yours must clearly win.
- The machine has 4 cores and nine people on it: one render at a time, no loops of renders. Scratch files only in `/tmp/work-<id>/`.

## The module: overwrite `src/successor/models/r3/<id>.js`
Same shape as now: `id, label, family, size, build(opts), animate(g, t, opts), variants, hitbox, notes, palette`. Plain strict ES module; imports only `../worldkit.js` and `./_scenery_craft.js`.
Metres; origin at the bottom centre; front faces +Z; feet at y = 0. Lad is 2.1 m tall, 0.8 m wide. Keep the footprint and the functional measurements of the legacy piece, the node names the present module exposes to the game, and the `opts` names.
Pure: no Math.random or clock in build or animate. Animation loops, and moving nodes have their pivot where the thing really turns.
Triangles: usually 500 to 1,300 for a prop, up to about 2,200 for a stall. At most 8 draw calls, fewer is better (merge by sharing materials; use `tone` for variation). Textures 128 px, at most two of your own at 256.
Hitbox: 2 to 6 simple shapes that follow the visible model: what looks solid is solid, no invisible solid sticks out; parts left walk-through on purpose are named in the notes. Cloth awnings Lad can land on are `bouncy: true`.
Resizable pieces build at the real size: parts keep their size in metres and repeat, textures never stretch.
Nothing floats, pokes through, flickers (keep coplanar faces at least 1.5 cm apart) or shows a hole, from any side, underneath included. The back is designed too.
`notes`: two or three plain sentences for the owner. No em dashes anywhere.

## How to work
1. Study: the real object, and how first-party 3DS-era games treat that kind of object. Look at all the pictures. Write the legacy feature list into `/tmp/work-<id>/notes.md`.
2. Sketch at least three clearly different designs. Really build them as rough models (`/tmp/work-<id>/a.js`, `b.js`, `c.js` with absolute imports; shot.mjs takes a file path) and render each. Compare them, pick the strongest, write why.
3. Build it properly. Then at least SIX rounds of: render, open the picture, list the three weakest things as a strict art director at the end of a console project would, fix them. Use close-ups (`--zoom=2.5`) as well as the pixel game camera, every variant, the back, the underside where it can be seen, night, and several animation times. Log each round in one or two lines in notes.md.
4. Then get a verdict from a fresh critic: start one new agent (Agent tool, general-purpose) that did not build it. Give it only: this brief's path, the paths of `<id>-cmp.jpg`, your sheets and the approved pictures, and these questions, each answered yes or no with the exact place: does any part look like clay or plastic? like a phone game? less than legacy in any feature? cluttered? is anything floating, intersecting, flickering or unfinished? would it pass in a first-party 3DS game beside Lad and the approved crate? Do not tell it your opinion. Fix every fault and ask a NEW critic again, until a critic has no serious complaint (at most four critics). If you have no Agent tool, say so in your report.
5. Do not commit, push, publish or message anyone. Do not start other agents besides the critics.

Report in under 150 words: the design in one sentence, what each legacy feature became, triangles and draws per variant, last critic's verdict in its own words, honest remaining flaws, node names and anything the game code must know.

## The rework (everything above still applies)
The first version of your piece exists in `src/successor/models/r3/<id>.js`; read it, its log `/tmp/work-<id>/notes.md` and `src/successor/models/r3/_scenery_craft.js`. A fresh critic has judged it. Fix every fault, also the minor ones, unless a fix would make
the piece worse (then say why). Leave what the critic praised alone. Then do at least three more rounds of your own: the first version is good, so look for what separates it from finished work, not for more parts.
Older notes may say `models/world/`; the pieces now live in `models/r3/`. In `build` and `animate` never use `this` (the gallery calls them loose): name the functions. Add a `blurb`: one or two plain sentences for the owner on what it is and what changed.
Do not call for a critic yourself; the lead sends one. Report in under 120 words: each fault and its fix, triangles and draws, what is still weak, node names and exports for the game.
