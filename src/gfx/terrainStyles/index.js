// Every style of terrain, one file each. A style is a plain object; whatever it leaves out comes from the meadow.
//
//   id, label          'ice', 'Ice'
//   words              { cover: 'Snow', earth: 'Ice' }: what the two colours and the face picker are called. The palette keys stay grass and earth.
//   design             { cover, earth: { v1, v2 } }: the colours the maker's palette is measured from
//   shape              any of the sizes in terrainBlock.js SHAPE (metres): overhang, capT, capR, capBevel, bodyR, bodyBevel
//   lipShade, sideTop, sideBottom   painted-in shade: under the lip, at the top and at the foot of the sides
//   cover              { paint() -> canvas (one tile of SHAPE.texM metres), patch (metres), tint: { warm, cool, soft }, material, outline, join, lines }
//   sides              { tint: { warm, cool, freq }, glow (self-light), grain() -> canvas, material, outline, join, lines,
//                        v1: { paint(), plain(), material }, v2: { paint(), layers: [[thickness, inset, colour], ...], material } }
//     material         more options for terrainMaterial: sheen, ink, paint, finish, flat
//     outline(p, q, layer)      metres (0 or more) to cut into the outline there. cover: p, q = the two in-plane axes of the face; sides: z, x and the Stepped layer (-1 for Strata)
//     join(f, h, bevel, y, layer)  replaces the round edge: f = distance outside the inner outline, h = the same past the flat top or bottom, y = 0..1 up the
//                               layer (sides only) -> signed distance. Round is sqrt(f * f + h * h) - bevel.
//     corner(x, z, r, bevel)    replaces the round corner of the outline, radius r: distance from the corner's inner centre, both 0 or more. Round is Math.hypot.
//     sharp: true               put points exactly on cut edges and corners (skin.js), for corner and join hooks that cut instead of round
//     trim: true                take out the points inside flat facets afterwards (trim.js), for shapes made of large facets
//     steps(r, bevel)           grid lines a corner of the outline needs: metres in from its edges
//     carve(net, prims)         moves the finished surface's points (net.pos) before it becomes triangles, for chipped rock (chip.js). prims[net.prim[v]].edge(p, q) = metres
//                               outside the outline there. A point on a flat top or bottom must stay in its plane.
//     lines(axis, lo, hi) -> [coordinates]   extra grid lines, wherever outline, join or carve needs points to bend at
//   curved             options for terrainMaterial that replace a surface's own on round land and planets, such as { flat: false }
//   hang(t, lobes)     how low the cover's lip hangs on a Cone Hill, 0..1, t = 0..1 round it (left out: soft scallops)
//   blades             true (the meadow's), false, or options for bladesFor: { density, max, draw(B, spot), material(materials) }
//   dress(q)           -> Object3D, a list of them, or null: the style's own small models, in metres (hanging moss, icicles). q: { stretches, runs, blocks, body, base,
//                      mode ('v1' | 'v2'), K, patches, materials: { cover, wrapped(), side(colour) }, shift, seed, scale, max }
//       runs           every edge of the cover: { face, kind ('free' hangs over, 'low', 'wall', 'flush', 'joint'), from, to (points on the outline, lip included), out (unit),
//                      top, lip (the height of the cover's face and of its underside), round: [r, r] (corner radius at each end, 0 = none), drop (metres of open wall below the lip) }
//   roundDress(q)      the same for round land and planets: { sample(rand) -> { p, n }, area, materials, shift, seed, scale }
//   offered            true once w has approved it: only then does the editor offer it
import meadow from './meadow.js';
import ice from './ice.js';
import canyon from './canyon.js';
import canyonSlot from './canyonSlot.js';
import canyonBasalt from './canyonBasalt.js';
import canyonCopper from './canyonCopper.js';

const over = (a, b) => { const o = { ...a }; for (const [k, v] of Object.entries(b)) o[k] = v && a[k] && typeof v === 'object' && !Array.isArray(v) && typeof a[k] === 'object' && !Array.isArray(a[k]) ? over(a[k], v) : v; return o; };
const bare = { ...meadow, cover: { ...meadow.cover, material: {} } }; // the grass's sunlight on strands is not passed on
export const STYLES = { meadow: { shape: {}, blades: true, offered: true, ...meadow } };
export function addStyle(s) { STYLES[s.id] = { ...over({ shape: {}, blades: false, ...bare }, s), offered: !!s.offered }; }
for (const s of [ice, canyon, canyonSlot, canyonBasalt, canyonCopper]) addStyle(s); // one line per style: import it above and name it here
export const styleOf = (name) => STYLES[name] || STYLES.meadow;
export const styleId = (name) => (STYLES[name] ? name : 'meadow');
