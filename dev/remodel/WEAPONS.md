# Remaking one weapon: the working brief

You have ONE weapon and nothing else to do. The maker (w) turned down the last versions: "many of the remodels don't look 3DS quality to me, they're like phone game stuff, almost as if made out of
playdoh, in some cases even simplified compared to their legacy equivalents ... it *rushes* and *skimps on effort*." There is no hurry and no token limit. Merely fine is not finished.

## Read and look first
1. `/mnt/project-files/successor/remodel/CRAFT.md`. It is the brief and beats every older note.
2. `/tmp/shots/legacy.jpg` (all six legacy weapons), `/tmp/shots/base-all.jpg` (the rejected versions), `/mnt/project-files/successor/remodel-items/approved-round3.jpg` (approved coin, crate, sword),
   `/tmp/shots/base-sword-1.jpg` (the approved sword in Lad's hand), `/mnt/project-files/successor/style/pip/lad-windwaker-and-3ds-v5.jpg` (Lad).
3. Code: `src/successor/models/pieces/gear_base_wooden_sword.js` (approved: how its texture is painted and laid on), `src/successor/models/r3/_weapons_gear.js` (materials and painters, see below), `src/successor/models/kit.js`,
   `dev/remodel/README.md` ("The module" and "The kit" only; its art advice is out of date), and your own piece's module, which holds the pose, the grip, the hitbox, exports and names the game needs.

## The tools
- `_weapons_gear.js`: `atlas()` gives you one picture and one shine map, `gearMat()` turns them into ONE material where steel, brass, gloss paint, wood, cloth and rubber each answer light differently. `wood`, `grain`, `fade`, `seam` paint;
  `block` and `crisp` make narrow hard bevels; `colours` moves shades with the maker's main colours. `/tmp/shots/sw.jpg` shows the materials. The file is shared and read-only for you. If it lacks something, write it in your own file and tell me.
- The kit's `rbox`, `sculpt` and fat bevels are what made the playdough look. Use them only for things that really are soft.
- `node dev/remodel/shot.mjs <id> [sheet|close|turn|anim] [--view=N] [--x --y --z --r for close] [--times=0.1,0.5] [--anim=...] [--out=/tmp/shots/<id>-something.jpg]`. Zoom in with `close --r=0.3`.
- `node dev/remodel/versions.mjs <id> [--held=1] [--t=0.6]`: legacy | last version | new | approved sword from three sides, then held, then at game distance. Run it every round.
- Open every picture with Read. A script that ran is not a check. Name everything `/tmp/shots/<id>-...`; other workers share the folder and the machine (4 cores, no GPU), so one shot at a time.
- Edit ONLY your own module, `src/successor/models/r3/<id>.js`. No git commands, no npm install, no build, no edits to the game or to shared files. The last version is `src/successor/models/pieces/<id>.js`: do not touch it.

## What it must be
- A model that would pass in a first-party Nintendo 3DS game, beside Lad and the approved sword. Original design.
- **Constructed**: someone looking at it understands how it is put together: which part is wood, which is metal, what holds what. Big, medium and small shapes in clear contrast.
- **Painted**: the texture carries the fine detail (grain, worn edges, inner shadow, panel lines, a hue shift in the shade). The normal size is 128 px; 256 if it earns it. Low noise, no speckle, no realism.
- Edges by material: narrow and crisp on metal and cut wood, soft only on rubber, cloth and leather. Shine by material.
- Rich colour, two or three mains and one accent. Never muddy in the shade. It must stand out against green grass and against Lad's orange shirt and yellow mittens.
- **Never less than legacy.** List what the legacy model has; keep or better each thing that gives it identity: colours, outline, parts.
- Still not cluttered. Each part has a job. No stars, arrows, logos, stitches or charms put on to fill space. Nothing thinner than Lad can plausibly hold or see; the string of a bow may be thin.
- Reads as itself at 40 pixels high and in the game-distance row.
- Budget: up to about 1,000 triangles for the bare weapon (1,400 if it truly shows), at most 3 draw calls for it (moving parts may need one each). Large round outlines need 16 or more sides; hidden faces need none.
- Any letter or number: plain sans serif. A "1" is a single straight bar.
- Keep: id, label, family, `old`, exports, node and socket names, origin at the grip, size within about 15 percent, hitbox (adjusted to the shape), all views and their actions, `notes`. Improve poses where the hands do not truly hold it.
- Colours: `weapon(opts)` and `build(opts)` accept `opts.palette` ({ key: hex }) and the module exports `palette: [{ key, label, design }]` with 2 to 4 main colours, each shade got through `colours()`. Without a pick it looks exactly as designed.
  Cache the texture and material per palette, never one per copy.

## How to work
1. **Study.** Write down how the real object is built, what makes its outline, and how first-party handheld games of that time simplify such an object. List the legacy features.
2. **Three designs**, clearly different, each as a rough model you actually render (untextured is fine). Compare them in a picture at large and at game size. Pick with reasons.
3. **Build the best.** Outline and proportions first, then construction, then the painted picture, then shine.
4. **At least six rounds** of looking and improving. Each round: the sheet, a close-up of the busiest part, the held view, the compare picture. Write the three weakest things as a strict art director and fix them.
   Ask each time: does it look like clay? like a phone game? is it less than legacy? is it cluttered? would it sit beside the sword as the same artist's work?
5. **Held by Lad** is its own job, as careful as the piece on the ground: the mitten closes round the grip, nothing cuts through hand, body, face or hat in any frame of every action, and it reads from behind (the game camera) and from the front.
6. Check all sides, the underside and inside any opening: no holes, flicker, floating parts, stretched texture, cell colour bleeding at the edges, page errors.
7. Leave `/tmp/shots/<id>-compare.jpg`, `<id>-sheet.jpg`, `<id>-held.jpg`, `<id>-close.jpg` up to date with the final model.
Report in under 250 words: the three designs and why this one, triangles and draw calls, legacy features kept, palette, what changed in the held pose, and every flaw you still see. Say it plainly; do not call it perfect.

## Second round
The model exists and a critic who did not build it has judged it. Read the module fully, then look at it yourself before changing anything. Keep what the critic says to keep. Fix the listed points in order, check each by a picture before and after, and
do at least four rounds. Do not add parts: every one of these is at the limit. Stay at or under 1,400 triangles for the bare weapon; save on faces nobody sees. Tools: `node dev/remodel/versions.mjs <id>` for the side-by-side, `shot.mjs` for the rest.
- **The game camera is behind Lad**, a little above, following him at 0 to 40 degrees to either side. That is where players see a held weapon nearly all the time. `versions.mjs --rows='[[{"id":"<id>","dir":"r3","view":1,"t":1.2,"az":3.14,"el":0.35},...]]'` gives any
  angle (`az` 3.14 is straight behind when he faces +Z; if your view turns him, add that turn), with `"lines":200` for the handheld picture. Judge az 2.6, 3.14 and 3.7 at rest and at the peak of the action. His arms are short and his head is wide, so the weapon has to come out to the side of
  his body, forward and high enough to clear his shoulder, with the body turning to help. The approved sword does this well. The pose must still look natural from the front.
- Put temporary scripts in `/tmp/<id>/`, never in a shared path: another worker overwrote one last time. Edit the module directly.
- Your own list of flaws from pictures counts as much as the critic's.

## Fourth round: slightly less detail (wins over everything above)
w, on the first finished remakes of other threads: "Hm, I don't like the remakes, they have excessive detail and have this "AI art" vibe. So tell the threads to redo them with slightly less detail". Read the new first section of CRAFT.md.
`/tmp/shots/r3-all.jpg` shows our six beside the approved sword and crate. All six are visibly busier than those two: trim, lashings, windows, screws and stripes on every part, several tones and lights on every face. The sword is four plain parts in three calm
colours, with broad soft grain on one of them. That is the amount.
- **Take away, do not redesign.** Keep the outline, the proportions, the crisp construction, the held poses, actions, names and exports. The result must not turn into soft clay and must not be plainer than legacy.
- One idea and at most one accent. Most surfaces are ONE colour with one gentle light-to-shade blend. Painted detail on one or two surfaces only, broad and simple. No painted highlight on every face, no edge lines round every part, no airbrushed glow.
- Repeated ribs, wraps and stripes count as detail. Plain joins in place of collars and trim.
- After the listed cuts, ask of every part left "would anyone miss it?".
- Three to six main parts, about 400 to 900 triangles. Do not spend the rest.
- Compare every round with the sword AND the crate in one picture (`versions.mjs --rows=...` with ids gear_base_wooden_sword and base_crate; `dir` "r3" is only for ours). At a glance yours must look as calm as they do.
