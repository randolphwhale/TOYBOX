# Your brief: remake one piece at the approved level of detail

You own one piece. Its module in `src/successor/models/pieces/<id>.js` holds the first round, which w rejected: far too detailed, and too much like
Wind Waker. **Design it again from nothing and replace the file** (keep only movement ideas worth keeping). Do not touch anyone else's file, and do not
commit, publish or message anyone.

Read, in this order: `dev/remodel/DETAIL.md` (it wins every argument), `dev/remodel/README.md` (tools and module format), `src/successor/models/kit.js`,
then the three approved samples: `pieces/enemy_walker.js`, `pieces/kart_racer.js`, `pieces/npc_meadow_baker.js` with `people.js`. Render the samples and look.
Compare every render of yours with them: it must look like the same artist made it on the same afternoon.

## What w wants
- The plainness of the Wobbler. One idea, big smooth shapes, few parts, two or three clear colours, face as one painted picture.
- The feel of Mario Kart DS, Super Mario Galaxy and Animal Crossing: New Leaf. Original designs only; never copy a character.
- **Start from the Build 42 model** (the "old" one in the sheet): same creature, same colours, same **expression**. Old faces are friendly and goofy, not
  angry. Make it better shaped, not a different animal.
- Not wanted: swirls, zigzags, patches, stitching, straps, trims, jewels, frills, tattered edges, sharp angry eyebrows, chrome, realistic parts.

## Must have
- Same `id`, `label`, `family`, and any `old:` names the present file uses. Same `sizes` names for enemies (each size changes one small thing). A `hitbox`
  of 2 to 6 simple shapes that follow the new model, `bouncy` where Pip can land. `bounce`, `notes`, and a one or two sentence plain `blurb` for w.
- Origin at the bottom centre, front to +Z, about the same overall size as the old model. Joints for everything that moves; keep the present anim names that
  matter (4 to 7), always with `idle`, and `bounced` for bouncy things. Movement has wind-up, contact and follow-through; that is where the charm goes.
- No "First round" view. Views only where they show use (worn, ridden, driven by Pip), with hands and feet really touching.
- Triangle limit from DETAIL.md, under 12 draw calls (people and karts 18). Nothing floating, poking through, flickering or open from any side. Feet at y = 0.
- `build`, `animate` pure: no Math.random or clock.

## Work
At least three rounds: `node dev/remodel/shot.mjs <id>`, look, name the weakest thing, fix it. Then check `anim` sheets, `close` on the face, `sizes`, and the
small game-camera cell beside Pip: does it read, and is it as plain as Pip? Finish by taking one more thing away. The machine is shared: run one
shot at a time, and give pictures names that start with your id.

Report in under 90 words: the idea, triangles, draws, picture paths, honest flaws.

## If your piece is a person
Use `makePerson` from `people.js`: Pip's body, his movements, the shared wardrobe. Write your character's own clothes, hair and head in
`src/successor/models/wardrobe/<id>.js` (yours alone; a stub is there; see wardrobe/kart_rival.js for a finished one). people.js and `wardrobe/parts.js` are read only: tell me if they need a change.
Garments: `garments: { hat: { pointy: garment('Pointy hat', ['#6b3fc0', '#ffd23f'], (P, [c, band], build) => { ... }, { hides: ['top'] }) } }`, slots hat, neck,
top, bottom, hands, shoes, face (glasses), back (cape, pack). Read the notes above `garment` in parts.js. **Keys describe the garment (`pointy`), never the wearer**, and
every separate colour is in its list. Attach only through put, sleeves, legs, hatAt. Hair styles take (P, c, H, hide) and leave out what the hat hides. Every garment must fit anyone, Pip and any build
from 0.9 to 1.2, so check yours on Pip too. Hats sit in `hatAt(P)` and must leave the eyes clear. Give every head the plain black dot eyes of the
approved Baker, its own skin, nose, hair and build. At most 2,300 triangles. Reuse garments that exist rather than making near copies. One hand
prop at most, held properly. Views: the character, and "Pip in these clothes" (`old: false`).
