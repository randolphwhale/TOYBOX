import lectern from '../../../successor/models/world/home_f_base_lectern.js';
import noticeboard, { COLOURS as noticeboardColours } from '../../../successor/models/world/home_noticeboard.js';
import bookcase, { SHELVES } from '../../../successor/models/pieces/home_f_bookcase.js';
import table from '../../../successor/models/pieces/home_f_dining_table.js';
import lamp from '../../../successor/models/pieces/home_f_floor_lamp.js';
import bed from '../../../successor/models/pieces/home_f_pine_bed.js';
import stool from '../../../successor/models/pieces/home_f_stool.js';
import stove from '../../../successor/models/pieces/home_f_stove.js';
import { template } from '../../../gfx/modelTemplate.js';
import { pickedColour, shadeOf } from '../../../gfx/paletteShades.js';
import { booksOf, isReadable } from '../../../systems/books.js';
import { NOTICEBOARD_PALETTE } from '../../../systems/noticeboard.js';
import { REMADE_FURNITURE, lookOf } from '../../../systems/remadeFurniture.js';
import { lecternBook, lecternWood } from '../../../systems/lectern.js';
// Remade furniture, from src/successor/models. Colours come from the piece's palette (def.palette in kit_home.js).
const PAPER = { old: 0xf0dcae, fancy: 0xfaeccb, modern: 0xffffff }; // a lectern with no book of the maker's own shows cream pages
export function lecternMesh(variant, props) {
  const part = { props: { ...props, variant } }, picked = pickedColour(props.$look?.palette?.wood), wood = picked || (+variant ? lecternWood(part) : null), color = lecternBook(part), page = booksOf(part)[0]?.page, readable = isReadable(part);
  return template(['lectern', wood, color, page, readable].join(), () => lectern.build({ wood, color: parseInt(color.slice(1), 16), paper: PAPER[page], readable })).clone();
}
export function noticeboardMesh(part) {
  const picked = part.props?.$look?.palette || {}, c = Object.fromEntries(NOTICEBOARD_PALETTE.map(({ key }) => [key, picked[key] && pickedColour(picked[key])]).filter(([, v]) => v));
  if (c.board) c.cork = shadeOf(noticeboardColours.cork, noticeboardColours.board, picked.board);
  return template('noticeboard' + JSON.stringify(c), () => noticeboard.build(c)).clone();
}

// ---- the furniture w approved on 25 December. props.variant picks a colourway in the home system's own decorating
const coloursOf = (part, key) => { const p = part.props?.$look?.palette || {}, c = {}; for (const { key: k } of REMADE_FURNITURE[key].palette) if (p[k]) c[k] = pickedColour(p[k]); return c; };
const copy = (key, model, opts, colors) => template(key + JSON.stringify([opts, colors]), () => model.build({ ...opts, colors })).clone();
const nth = (part, ...list) => list[+part.props?.variant || 0] || list[0];
const LOOKS = { // key -> [model, options for this part, how it moves]
  dining_table: [table, (part) => ({ runner: lookOf('dining_table', part) !== 'bare', color: designOf('dining_table', 'runner', part) })],
  floor_lamp: [lamp, (part) => ({ color: designOf('floor_lamp', 'shade', part) }), { nodes: ['shade'], glow: 'glowLamp' }],
  pine_bed: [bed, (part) => ({ quilt: nth(part, 'moon', 'rose', 'lilac') }), { nodes: ['mattress'], soft: true }],
  stool: [stool, (part) => ({ color: nth(part, 'rose', 'moon', 'lilac') }), { nodes: ['cushion'], soft: true }],
  stove: [stove, (part) => ({ state: lookOf('stove', part), color: designOf('stove', 'enamel', part) }), { nodes: ['lid', 'puff0', 'puff1'], always: true }],
};
function designOf(key, slot, part) { const d = REMADE_FURNITURE[key].palette.find((s) => s.key === slot).design; return typeof d === 'function' ? d(part) : d; }
export function remadeFurniture(key, part) {
  const [model, options, moves] = LOOKS[key], opts = options(part), g = copy(key, model, opts, coloursOf(part, key));
  if (moves && opts.state !== 'off') g.userData.lively = { ...moves, pose: (root, t) => model.animate(root, t, opts) };
  if (part.props?.lit === false && (part.props.lightMode || 'manual') === 'manual') { const glow = g.getObjectByName('glowLamp'); if (glow) glow.visible = false; }
  return g;
}
// own: the maker's own books, once Lad can read them. They stand on the shelves in place of the designed ones (./books.js)
export const bookcaseMesh = (part, own) => copy('bookcase', bookcase, { fill: own ? 'empty' : lookOf('bookcase', part) }, coloursOf(part, 'bookcase'));
export const BOOKCASE_ROWS = { w: SHELVES.width - 0.02, h: SHELVES.clear - 0.04, d: 0.23, z: 0, main: [SHELVES.y[2], SHELVES.y[0]], more: [SHELVES.y[1], SHELVES.y[3]] };
