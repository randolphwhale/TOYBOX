// Every style of terrain, one file each. A style is a plain object; whatever it leaves out comes from the meadow.
//
//   id, label          'ice', 'Ice'
//   words              { cover: 'Snow', earth: 'Ice' }: what the two colours and the face picker are called. The palette keys stay grass and earth.
//   design             { cover, earth: { v1, v2 } }: the colours the maker's palette is measured from
//   shape              any of the sizes in terrainBlock.js SHAPE (metres): overhang, capT, capR, capBevel, bodyR, bodyBevel
//   lipShade, sideTop, sideBottom   painted-in shade: under the lip, at the top and at the foot of the sides
//   cover              { paint() -> canvas (one tile of SHAPE.texM metres), patch (metres), tint: { warm, cool, soft }, glow (self-light), material, outline, join, lines }
//                      bodyR less the deepest inset, and bodyBevel, stay at 0.09 or more: a tighter edge is finer than the mesh, and its shine spreads over the wall
//   sides              { tint: { warm, cool, freq }, glow (self-light), grain() -> canvas, material, inset (metres the Strata wall stands back from the edge, for a style whose dress() covers it; Stepped has it in its layers), crisp (material options for round land, and for a block that is bent into a planet), outline, join, lines,
//                        v1: { paint(), plain(), material }, v2: { paint(), layers: [[thickness, inset, colour], ...], material } }
//     material         more options for terrainMaterial: sheen, ink, paint, finish, flat
//     outline(p, q, layer)      metres (0 or more) to cut into the outline there. cover: p, q = the two in-plane axes of the face; sides: z, x and the Stepped layer (-1 for Strata)
//     join(f, h, bevel, y, layer)  replaces the round edge: f = distance outside the inner outline, h = the same past the flat top or bottom, y = 0..1 up the
//                               layer (sides only) -> signed distance. Round is sqrt(f * f + h * h) - bevel.
//     lines(axis, lo, hi) -> [coordinates]   extra grid lines, wherever outline or join needs points to bend at
//   blades             true (the meadow's), false, or options for bladesFor: { density, max, margin (metres from an edge), least (no smaller ground than this), keep(p, n), round (false: not on round land), draw(B, spot), material(materials) }
//   dress(q)           -> Object3D, a list of them, or null: the style's own small models, in metres (hanging moss, icicles). q: { stretches, runs, blocks, body, base,
//                      mode ('v1' | 'v2'), K, patches, materials: { cover, wrapped(), side(colour) }, shift, seed, scale, max }
//       runs           every edge of the cover: { face, kind ('free' hangs over, 'low', 'wall', 'flush', 'joint'), from, to (points on the outline, lip included), out (unit),
//                      top, lip (the height of the cover's face and of its underside), round: [r, r] (corner radius at each end, 0 = none), drop (metres of open wall below the lip) }
//   roundDress(q)      the same for round land and planets: { sample(rand) -> { p, n }, area, materials, shift, seed, scale }
//   vary               { label, v2: { label, ...options }, v1: { label, ...options } }: what the maker's one-of-two choice is called and what each choice changes. A choice may set any
//                      option above (cover, shape, blades, dress, slick, sides...), so the two can differ in anything, not only their sides. Left out: 'Sides', Stepped or Strata.
//   slick              true: bare ground (a top without cover) is slippery, for Lad and for karts
//   offered            true once w has approved it: only then does the editor offer it
import meadow from './meadow.js';
import ice from './ice.js';
import cloudBillow from './cloudBillow.js';
import cloudSunset from './cloudSunset.js';
import cloudScroll from './cloudScroll.js';
import cloudStorm from './cloudStorm.js';

const over = (a, b) => { const o = { ...a }; for (const [k, v] of Object.entries(b)) o[k] = v && a[k] && typeof v === 'object' && !Array.isArray(v) && typeof a[k] === 'object' && !Array.isArray(a[k]) ? over(a[k], v) : v; return o; };
const bare = { ...meadow, cover: { ...meadow.cover, material: {} } }; // the grass's sunlight on strands is not passed on
export const STYLES = { meadow: { shape: {}, blades: true, offered: true, ...meadow } };
export function addStyle(s) { STYLES[s.id] = { ...over({ shape: {}, blades: false, ...bare }, s), offered: !!s.offered }; }
for (const s of [ice, cloudBillow, cloudSunset, cloudScroll, cloudStorm]) addStyle(s); // one line per style: import it above and name it here
const VARIED = {}; // 'ice~v1' -> the style with that choice's own options
export const modeOf = (sides) => (sides === 'v1' || sides === 'strata' ? 'v1' : 'v2');
// the style as it is under one of its two choices (sides: the part's own setting)
export function lookOf(name, sides) { const st = styleOf(name), m = modeOf(sides), own = st.vary?.[m]; if (!own) return st; const id = st.id + '~' + m; return (VARIED[id] ||= { ...over(st, own), id, label: st.label }); }
export const styleOf = (name) => STYLES[name] || STYLES.meadow;
export const styleId = (name) => (STYLES[name] ? name : 'meadow');
