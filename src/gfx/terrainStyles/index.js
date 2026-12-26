// Every style of terrain, one file each. A style is a plain object; whatever it leaves out comes from the meadow.
//
//   id, label          'ice', 'Ice'
//   words              { cover: 'Snow', earth: 'Ice' }: what the two colours and the face picker are called. The palette keys stay grass and earth.
//   design             { cover, earth: { v1, v2 } }: the colours the maker's palette is measured from
//   row                true: a run of sections (Sections in Properties) is drawn as one piece of land instead of block after block
//   shape              any of the sizes in terrainBlock.js SHAPE (metres): overhang, capT, capR, capBevel, bodyR, bodyBevel
//   lipShade, sideTop, sideBottom   painted-in shade: under the lip, at the top and at the foot of the sides
//   cover              { paint() -> canvas (one tile of SHAPE.texM metres), patch (metres), tint: { warm, cool, soft }, glow (self-light), material, level (more material options for cover that lies on top only), outline, join, lines }
//                      bodyR less the deepest inset, and bodyBevel, stay at 0.09 or more: a tighter edge is finer than the mesh, and its shine spreads over the wall
//   sides              { tint: { warm, cool, freq }, glow (self-light), grain() -> canvas, material, crisp (material options for round land, and for a block that is bent into a planet), outline, join, lines,
//                        v1: { paint(), plain(), material }, v2: { paint(), layers: [[thickness, inset, colour, material of its own (may be left out)], ...], material } }
//   sides              { tint: { warm, cool, freq }, glow (self-light), grain() -> canvas, material, inset (metres the Strata wall stands back from the edge, for a style whose dress() covers it; Stepped has it in its layers), crisp (material options for round land, and for a block that is bent into a planet), outline, join, lines,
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
//   sides.curved       the same for the sides alone
//   hang(t, lobes)     how low the cover's lip hangs on a Cone Hill, 0..1, t = 0..1 round it (left out: soft scallops)
//   blades             true (the meadow's), false, or options for bladesFor: { density, max, margin (metres from an edge), least (no smaller ground than this), keep(p, n), round (false: not on round land), draw(B, spot), material(materials) }
//   dress(q)           -> Object3D, a list of them, or null: the style's own small models, in metres (hanging moss, icicles). q: { stretches, runs, blocks, body, base,
//                      mode ('v1' | 'v2'), K, patches, materials: { cover, wrapped(), side(colour) }, shift, seed, scale, max }
//       runs           every edge of the cover: { face, kind ('free' hangs over, 'low', 'wall', 'flush', 'joint'), from, to (points on the outline, lip included), out (unit),
//                      top, lip (the height of the cover's face and of its underside), round: [r, r] (corner radius at each end, 0 = none), drop (metres of open wall below the lip) }
//   roundDress(q)      the same for round land and planets: { sample(rand) -> { p, n }, area, materials, shift, seed, scale }
//   vary               { label, v2: { label, ...options }, v1: { label, ...options } }: what the maker's one-of-two choice is called and what each choice changes. A choice may set any
//                      option above (cover, shape, blades, dress, slick, sides...), so the two can differ in anything, not only their sides. Left out: 'Sides', Stepped or Strata.
//   slick              true: bare ground (a top without cover) is slippery, for Lad and for karts. 'all': the cover is slippery too
//   offered            true once w has approved it: only then does the editor offer it
import meadow from './meadow.js';
import ice from './ice.js';
import desert from './desert.js';
import desertLake from './desertLake.js';
import desertTown from './desertTown.js';
import desertFossil from './desertFossil.js';
import desertBloom from './desertBloom.js';
import canyon from './canyon.js';
import canyonSlot from './canyonSlot.js';
import canyonBasalt from './canyonBasalt.js';
import canyonCopper from './canyonCopper.js';
import iceCrystal from './iceCrystal.js';
import iceLake from './iceLake.js';
import iceRock from './iceRock.js';
import iceIgloo from './iceIgloo.js';
import bogPeat from './bogPeat.js';
import bogReed from './bogReed.js';
import bogMire from './bogMire.js';
import bogLily from './bogLily.js';
import beachrocks from './beachRocks.js';
import beachwood from './beachWood.js';
import beachcastle from './beachCastle.js';
import beachcoral from './beachCoral.js';
import forest from './forest.js';
import forestTrees from './forestTrees.js';
import forestAutumn from './forestAutumn.js';
import forestCanopy from './forestCanopy.js';
import cloudBillow from './cloudBillow.js';
import cloudSunset from './cloudSunset.js';
import cloudScroll from './cloudScroll.js';
import cloudStorm from './cloudStorm.js';

const over = (a, b) => { const o = { ...a }; for (const [k, v] of Object.entries(b)) o[k] = v && a[k] && typeof v === 'object' && !Array.isArray(v) && typeof a[k] === 'object' && !Array.isArray(a[k]) ? over(a[k], v) : v; return o; };
const bare = { ...meadow, cover: { ...meadow.cover, material: {} } }; // the grass's sunlight on strands is not passed on
export const STYLES = { meadow: { shape: {}, blades: true, offered: true, ...meadow } };
export function addStyle(s) { STYLES[s.id] = { ...over({ shape: {}, blades: false, ...bare }, s), offered: !!s.offered }; }
for (const s of [ice, desert, desertLake, desertTown, desertFossil, desertBloom, canyon, canyonSlot, canyonBasalt, canyonCopper, iceCrystal, iceLake, iceRock, iceIgloo, bogPeat, bogReed, bogMire, bogLily, beachrocks, beachwood, beachcastle, beachcoral, forest, forestTrees, forestAutumn, forestCanopy, cloudBillow, cloudSunset, cloudScroll, cloudStorm]) addStyle(s); // one line per style: import it above and name it here
const VARIED = {}; // 'ice~v1' -> the style with that choice's own options
export const modeOf = (sides) => (sides === 'v1' || sides === 'strata' ? 'v1' : 'v2');
// the style as it is under one of its two choices (sides: the part's own setting)
export function lookOf(name, sides) { const st = styleOf(name), m = modeOf(sides), own = st.vary?.[m]; if (!own) return st; const id = st.id + '~' + m; return (VARIED[id] ||= { ...over(st, own), id, label: st.label }); }
export const styleOf = (name) => STYLES[name] || STYLES.meadow;
export const styleId = (name) => (STYLES[name] ? name : 'meadow');
