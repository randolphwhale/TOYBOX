import lectern from '../../../successor/models/world/home_f_base_lectern.js';
import noticeboard, { COLOURS as noticeboardColours } from '../../../successor/models/world/home_noticeboard.js';
import { template } from '../../../gfx/modelTemplate.js';
import { pickedColour, shadeOf } from '../../../gfx/paletteShades.js';
import { booksOf, isReadable } from '../../../systems/books.js';
import { NOTICEBOARD_PALETTE } from '../../../systems/noticeboard.js';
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
