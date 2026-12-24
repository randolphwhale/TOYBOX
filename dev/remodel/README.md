# Remodelling pieces in the 3DS look

> Third round (since 2026-12-23): `CRAFT.md` in the project's shared folder wins over this page, and `GALLERY.md` says where the files go.

One ES module per piece in `src/successor/models/pieces/<piece id>.js`. It imports `../kit.js` (and `../lad.js` if Lad is in the
picture) and nothing from the game, so it can be reviewed on the gallery page and later used by the game unchanged.

**Read [DETAIL.md](DETAIL.md) first.** It sets how plain a piece must be, and wins over anything here.

## The look
A Nintendo 3DS game made with care: Super Mario 3D Land, Animal Crossing: New Leaf, Super Mario Galaxy and Mario Kart DS, with very little Wind Waker. Take the craft from
them, never their characters: every design is original to Toybox.

- **Lad and the terrain block are the yardstick.** Big readable shapes, saturated clean colours, soft two-tone light, painted faces.
  A piece standing next to Lad must look like it was made by the same artist.
- **One designed silhouette, not a pile of primitives.** The old models are balls, boxes and cylinders stuck through each other.
  The new ones flow: use `sculpt` (parts melt into one skin), `loft`, `tube`, `lathe`, `extrude`, bevels. Vary the widths; give
  shapes a taper, a lean, a curve. A bare sphere, cylinder or box is almost never the right answer.
- **Big, medium, small.** One big mass, two or three medium features, a few small accents placed where the eye should go (the face).
  Leave calm areas. No noise, no greebles, no realistic texture.
- **Character.** Expression, attitude and a clear front. You should know what it does before it moves.
- **Edges and joins are finished.** Limbs meet bodies with a join, cuffs, seams or a melt. Nothing floats, nothing pokes through,
  no gaps, undersides and backs are modelled. Every hard edge has a bevel that catches light.
- **Colour.** Three or four main colours, one accent. Painted shading with `shadeBelow` / `gradY` / `tint` so forms read without light.
- **Triangles and parts.** Limits are in DETAIL.md. Under about 12 draw calls after `bake()`; textures 64 to 128 px.

## The module
```js
import * as K from '../kit.js';
const { V3 } = K;
export default {
  id: 'enemy_walker', label: 'Wobbler', family: 'Enemies',
  old: 'enemy_walker',                       // dev/remodel/old/<name>.json, the Build 42 model (default: the id)
  blurb: 'One or two plain sentences for w: what changed and what was kept.',
  build(opts) { const M = new K.Model('wobbler'); /* ... */ return M.bake(); },    // origin at the bottom centre, front faces +Z, metres
  anims: ['idle', 'walk', 'alert', 'attack', 'stomped'],                            // first one plays by default; add 'bounced' for bouncy things
  animate(group, t, { anim, dt }) { const J = group.userData.model.rest(); /* pose joints from t; deterministic, loops forever */ },
  hitbox: [{ type: 'capsule', size: [0.45, 0.95], bouncy: true, note: 'whole body' }],   // or (opts) => [...]
  sizes: { s: { scale: 0.6, label: 'Tiny Wobbler', note: 'what is different' , opts: {} }, l: {...}, xl: {...} },   // enemies only
  variants: [{ label: 'Blue', opts: { color: '#4d8dff' }, old: 'optional other old model' }],
  views: [{ label: 'On the ground', build, animate, ground: 'grass' | 'water' | 'none' }, { label: 'Worn by Lad', build() {} }],
  bounce: 'What gives and reacts when Lad lands on it.', notes: 'For whoever puts it in the game.',
};
```
`size` ('s','m','l','xl') is always in `opts`, so `build` can give a size its own look. The gallery applies `sizes.x.scale` itself.
**Hitbox**: `box` size [w,h,d]; `cylinder`/`capsule` size [radius, height]; `sphere` size [radius]. `pos` is the bottom centre
(sphere: its centre). `bouncy: true` (pink) is where landing bounces Lad, `sensor: true` (blue) only detects. Two to six shapes that follow the visible model.

## The kit (`src/successor/models/kit.js`, read it, it is short)
- **Lad's shapes**: `loft([[y, rx, rz, cz, squareness, cx], ...], { seg, rings })`, `tube(points, width, thickness, { seg, rings, up, closed })`
  (width and thickness may be functions of 0..1), `ring(y, rx, rz, w, h)`, `lock(points, width, thickness)` (hair, leaves, tufts), `lumpy(geo, fn)`, `headGeo`.
- **`sculpt(parts, { res, color, mirror, k, sharp, joints })`**: clay. Parts `ball`, `limb`, `path`, `box`, `ring`, each with `k` (melt radius),
  optional `color`, `joint`, `cut: true`. `mirror: true` copies parts to the other side. Pass `joints: [...]` and use `M.skin(geo, mat, joints)`
  for a body that bends without seams. `res` 24 to 44: triangles grow with its square, so check the count. For a crisp colour border use a separate mesh, not sculpt colours.
- **Hard surfaces**: `rbox`, `lathe(profile)`, `extrude(outline, depth, { bevel, curve, holes })`, `crease(geo, degrees)`, `ball`.
- **Combine**: `place(geo, { p, r, s })`, `merge([...])`, `mirrorX(geo)`.
- **Materials**: `mat(color, { finish })` with finish `skin` `cloth` `matte` `satin` `gloss` `metal` `rubber` `crisp`; `glow(color)` for unlit light.
- **Painted shading**: `shadeBelow(geo, y0, y1, dark)`, `gradY(geo, y0, y1, c0, c1)` with a white material, `tint(geo, fn)`.
- **Pictures**: `paint(w, h, fn)`, `sticker(size, fn)` (transparent, -1..1, y up) with `decal(geo, { from, dir, w, h })` and `stickerMat(tex)` to lay
  eyes, mouths and badges on a curved surface. `eye(g, { s, mode })` draws Lad-family eyes: 0 open, 1 shut, 2 happy, 3 angry, 4 dizzy, 5 wide.
  Swap `mesh.material.map` in `animate` for blinks (name the mesh so bake keeps it). `projectFront` maps one painted front onto a body.
- **Model**: `M.joint(name, parent, [x,y,z])`, `M.add(geo, mat, joint, { p, r, s, name })`, `M.each((s, k) => ...)` (k 'L' is -X), `M.socket`, `M.rest()`, `M.bake()`.
- **Motion**: `wave(t, hz, phase)`, `hop(phase)`, `jelly(timeSinceHit)`, `squash(obj, k)`, `ease`.
- **Lad**: `makeLad()` in `lad.js`: `lad.root`, `lad.pose(t, 'ride', dt)`, sockets `lad.J.handR` and friends, `lad.reach('R', worldPoint)` to put a hand on something.

## Look at it, many times
```
node dev/remodel/shot.mjs <id>                      six angles, old | new | Lad, the game camera at handheld resolution, hitbox
node dev/remodel/shot.mjs <id> close --y=0.8 --r=0.4   the face
node dev/remodel/shot.mjs <id> anim --anim=walk        poses over time        (also: turn, sizes, variants; --view=1 --variant=2 --size=l)
```
Pictures land in `/tmp/shots/`. Open them and judge them as an art director would.

People share `src/successor/models/folk.js`: `folkRig(M, dims)` makes the joints, `folkPose(M, t, anim)` moves them, `blink(t)`. The shapes are yours.
