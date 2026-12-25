# Putting your remade pieces in the gallery (third round)

`CRAFT.md` says how the models must be made, and wins over every other note here. This page is only about files and the gallery.

Gallery: https://claude.ai/artifact/DgAfaVpVV3fw2KDS9gFfhv (slug `66a5a096-964f-421a-9f50-40293483e37d`). Every piece you add shows the new model large, with **Legacy** and **Last round** small in the corner; "Side by side" shows them together. All of them move and turn in step. Nothing goes into the game until w approves it.

## Start

Merge `origin/claude/project-thread-gfbf1x` into your own branch. It has every last-round model, the shared kits and these tools. Run `npm ci` once.

## Your files, and only yours

| What | Where |
|---|---|
| Models | `src/successor/models/r3/<piece id>.js`, one per piece, same id as the piece |
| Your own shared helpers | `src/successor/models/r3/_<section>_<name>.js` |
| Section | `dev/remodel/sections/r3-<section>.json` |

Don't change `kit.js`, `worldkit.js`, `lad.js`, `people.js`, `wardrobe/`, `models/pieces/`, `models/world/`, the gallery page or another section. If the kit lacks something, write it in your own helper file. Don't import from `../pieces/` or `../world/` either: copy what you need into your helper, because those files are not all in the gallery. If you find a real fault in a shared file, tell the thread "Remodel creatures, characters and vehicles".

Section names that the page already knows, so nobody has to edit it: `r3-pickups` (coins and collectibles), `r3-weapons`, `r3-spells`, `r3-powerups` (and item boxes), `r3-enemies` (and the boss), `r3-gates` (and portals), `r3-hazards`, `r3-platforms`, `r3-scenery` (signs and shops too), `r3-furniture`. For later: `r3-people`, `r3-pets`, `r3-vehicles`, `r3-logic`, `r3-more`.

```json
{ "title": "Hazards", "dir": "r3", "batches": [ { "label": "Spikes and saws", "pieces": ["spikes", "saw"] } ] }
```

`dir` must be `r3`. The other keys (`labels`, `pics`, `packs`) are filled in by the tools. A piece in your section leaves its old section by itself.

## The model file

```js
import * as K from '../kit.js';                     // or { Model, THREE, … } from '../worldkit.js'; also '../lad.js', '../people.js'
export default {
  id: 'spikes', label: 'Spikes', blurb: 'One or two plain sentences for w: what it is and what changed.',
  build: (opts) => group,                           // a THREE.Group standing on y = 0, front to +z, 1 unit = 1 metre
  animate: (group, t, { anim, dt }) => {}, anims: ['idle', 'hit'],
  variants: [{ label: 'Up', opts: {} }],            // add old: '<name>' when a variant has its own legacy model
  sizes: { s: {…}, l: {…}, xl: {…} },                // only if the piece has fixed sizes
  views: [{ label: 'On the ground' }, { label: 'Held by Lad', build, animate }],
  hitbox: [ … ],                                    // same shapes as in models/pieces
};
```

Use the last round's names for `views` and `variants` where they mean the same thing, because the page matches them by label. A view the last round didn't have shows only Legacy and New.

## Look at it

- `node dev/remodel/shot.mjs <id>` makes the sheet in `/tmp/shots`. `<id> sizes`, `<id> variants` and `<id> anim` make the others. It uses your r3 model if there is one; `--round=2` shows the last round's.
- `node dev/remodel/compare.mjs r3-<section>` makes one picture of the whole section: legacy, last round, new and Lad in a line at real size.
- `node dev/remodel/serve.mjs` serves the gallery itself on your machine.

Legacy models: most are in `dev/remodel/old/`. The world pieces' are in `/mnt/project-files/successor/remodel/old/`, and the tools find them there by themselves. To export another one, run `export.mjs` in a checkout of the `legacy` branch: on any other branch you get the remade model for pieces that are already in the game. A piece that is new in the successor, such as the lectern, has no legacy model.

## Put it in the live gallery

1. `node dev/remodel/thumbs.mjs r3-<section>` (the shelf pictures), then `node dev/remodel/pack.mjs r3-<section>`. It writes `dev/remodel/packed/r3-<section>.publish.json` with the files to send. It should list only `models/r3/…`, `sections/r3-<section>.json` and perhaps `packed/r3-<section>-old-….json`. If it prints `SHARED FILE, not sent`, a model imports something it shouldn't: copy that into your own helper file.
2. `get_artifact` for the live version, then `publish_files` with that slug, `base_version`, `shared_live` if the artifact is shared, and the `files` list. Leave out `mode`, `title` and `icon`. **Never use mode `replace`**: it deletes everyone else's pieces. Send `remove` only for paths that your own section put there.
3. If it answers with a version conflict, another thread published first. Nothing is lost: call `get_artifact` again and resend the same files with the new version.
4. Open the gallery, or read the file list, and check that your section is there. Commit and push your branch.

The gallery holds at most 512 files, and about 450 are used. One file per piece plus a few helpers is fine; don't add loose pictures.

## Keep the shelf clean: say where your piece stands

w sees only what still needs an answer. Everything else sits in the closed box "Done and set aside". Most of that happens by itself: an approved piece moves out, a piece with a note moves out as "Being changed", and it comes back marked "Updated" once its model file, or a `_helper.js` that it imports, is different.

For the rest, write one small document with `db_write` in the collection `states`, with the piece id as its name. The page does not have to be updated for it.

```json
{ "op": "set", "path": "states/<piece id>", "data": { "state": "live", "why": "One plain sentence for w.", "at": "<now, ISO time>" } }
```

| `state` | When to write it |
|---|---|
| `live` | **The piece is in the game. Whoever puts it in writes this in the same piece of work.** It stays out until someone writes another state |
| `none` | w said N/A, chose another candidate, or the piece is dropped. It stays out until someone writes another state |
| `coming` | w approved it somewhere else than in the gallery, for example in the chat |
| `look` | It needs a new answer: you remade it after w's note, or changed one that was already approved or live. Say in `why` what changed. This always brings it back |

Several candidates for one piece: when w has chosen, write `none` for the others straight away. If the document already exists, read it first and send its `ifVersion`. Never change or delete anything in `reviews`: those are w's own answers.

Before a new version, read w's answers: `db_list` on the collection `reviews`. `status` is `approved`, `changes`, or `note`. `note` means that w typed something and has not pressed a button: read it as feedback, but it is not an approval. Notes are saved while w types, so one may be half finished. `round` says which round the answer was about.

The page itself changes only in this repo's `dev/remodel/index.html` and the live copy together: read the live one first, because others may have edited it.
