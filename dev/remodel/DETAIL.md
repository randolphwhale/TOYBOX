# How detailed a piece should be

> Third round (since 2026-12-23): `CRAFT.md` in the project's shared folder wins over this page, and `GALLERY.md` says where the files go.

w, on the first round (2026-12-23): "too detailed. You're overestimating how detailed a 3ds model should be." This page overrides anything in
README.md that asks for more. It is about **design first, triangles second**: a cheap model with nine ideas on it is still wrong.

## What real 3DS models contain
Triangle counts read from models ripped from the games and uploaded to Sketchfab (uploads can differ a little from the game's own files):

| Super Mario 3D Land | | Animal Crossing: New Leaf | | Mario Kart 7 | |
|---|---|---|---|---|---|
| Mario | 1,943 | A villager (Ankha, Blanca, Jacob, K.K.) | 616 to 740 | Mario (driver) | 471 |
| Toad | 810 | Apple | 133 | Goomba | 208 |
| Blooper | 558 | Beehive, fossil | about 140 | A kart body (Blue Seven, Bumble V) | about 430 |
| Draglet | 790 | Bench | 179 | | |
| Bowser | 4,340 | CD player, tent | about 270 | | |

Our first round was 5 to 25 times over: Wobbler 4,240, baker 10,225, kart 11,758.

## Limits
| Piece | Triangles, at most | Aim for |
|---|---|---|
| Pickup, small object | 250 | 60 to 200 |
| Prop, furniture, held weapon | 500 | 150 to 400 |
| Small enemy or pet | 900 | 400 to 700 |
| Person (on the shared body, `models/people.js`) | 2,300, about Mario's | 1,800 to 2,200 |
| Mount, big machine | 1,500 | 700 to 1,200 |
| Kart | 2,000 | 1,400 to 1,900 |
| Boss | 3,500 | 2,000 to 3,000 |

Smooth shading hides the low count. A slightly polygonal outline is fine. Only a large round shape that fills the screen earns more sides.

## Design rules
1. **One shape, one idea.** Say the piece in five words ("a grumpy plum with feet"). Build that and stop.
2. **Count the parts.** Pickup 1 or 2; prop 2 to 4; creature up to 6 (body, feet, face, one feature); person up to 8 (head, hair or hat, body, arms, legs, one prop).
   A left and right pair counts once.
3. **Take parts away.** If the piece is still recognisable without a part, remove it. No stitches, rivets, buckles, patches, trims, freckles, wrinkles, chips,
   feather tips, spare straps, or things hanging off things.
4. **Two or three flat colours**, plus black and white for eyes. No speckle or pattern. **Wood and other natural stuff** may have one soft painted texture (128 px at most): a few broad, low-contrast strokes, darker inner corners, well-rounded edges (w chose this for the wooden crate and sword). At most one painted mark, and only if it identifies the piece.
   One soft light-to-dark blend per body is enough shading.
5. **The face is a picture on a smooth head**: two eyes, a small mouth, perhaps cheeks or brows. No modelled lids, lips or teeth unless they are the one idea.
6. **Nothing thinner or smaller than Lad's thumb.** If it vanishes in the handheld game view, it should not exist.
7. **Big calm areas.** Most of the surface is plain. Hands are mittens, feet are simple lumps, as on Lad.
8. **Sizes and versions change one thing** (a colour, one feature, the brows), not the whole build.
9. Movement carries the charm. A plain shape that squashes well beats a fussy one that stands still.

What stays from round one: a designed silhouette with a taper and a lean, no bare primitives, clean joins, hitboxes, original designs, and Lad beside it in every picture.

## What w said about the samples (2026-12-23)
- **Wobbler**: this is the right amount of detail. Faces keep the original's expression: friendly by default, not angry.
- **Style**: the first round took too much from Wind Waker. The closer models are **Mario Kart DS, Super Mario Galaxy and Animal Crossing: New Leaf**.
- **Karts**: a little more detail than ordinary pieces, because there will be many karts with different stats. Do not go far past the simple sample.
- **Coin**: the shine is good; it should carry a "1", not a diamond. **Crate and sword**: both bad; look to Mario Galaxy and New Leaf.
- **People**: the Baker on Lad's own body, with a shared wardrobe, is good. Every human character uses `models/people.js`.
- **Ladmobile** is the basic kart's name (id `kart_racer`). No number on it.
- **Colours a maker can change** (w, a rule for every piece): offer a few main colours only. Close shades, such as a slightly darker black, are worked out from a
  main colour by an offset, as on the terrain piece. When the piece goes into the game, its def gets
  `palette: [{ key: 'body', label: 'Body', design: '#b05cff', shades: ['#e2c2ff'] }]` (at most 6; `design` is the model's own main colour, `shades` follow it), and
  `paletteKeeps: [...]` for a colour that must not follow a close slot. Painted textures and vertex colours leave out `shades`, read `part.props.$look.palette[key]` and use
  `shadeOf(hex, design, picked)` from `src/gfx/paletteShades.js`. Karts with a Paint option can leave `palette` out. Check: `dev/qa/successor/paletteShort.test.mjs`.

## Before showing it
Look at the handheld game view beside Lad. The new piece should look **as plain as Lad or plainer**. Then remove one more thing.
