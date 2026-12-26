import model from '../successor/models/pieces/wooden_signpost.js';
import { Entity } from '../play/Entity.js';
import { fromHitbox } from '../collision/shapes.js';
import { template } from '../gfx/modelTemplate.js';
import { pickedColour } from '../gfx/paletteShades.js';
import { readInfo, signProps } from '../gfx/signText.js';
// The remade Signpost. The legacy one is `signpost` in land_themes.js.
// w, 25 December: "it will not have legible text on it from now on; it will be more like just a squiggle and will have to be interacted with".
// So a sign of the successor never draws the maker's words: it shows a squiggle, and its reading record says `read: 'always'`
// (systems/signReader.js). dev/qa/successor/pieceRules.test.mjs, rule `signs`, holds every piece to that.
const SHAPES = [['board', 'Board'], ['arrow', 'Arrow'], ['hanging', 'Hanging']];
const P = (part) => part?.props || {};
const shapeOf = (part) => (SHAPES.some(([v]) => v === P(part).shape) ? P(part).shape : 'board');
const textOf = (part) => String(P(part).text ?? 'This way!').trim() || String(P(part).title ?? '').trim();
function mesh(part) {
  const shape = shapeOf(part), text = textOf(part), picked = P(part).$look?.palette || {}, colors = {};
  for (const { key } of model.palette) if (picked[key]) colors[key] = pickedColour(picked[key]);
  const g = template('wooden_signpost' + JSON.stringify([shape, !text, colors]), () => model.build({ shape, blank: !text, colors })).clone();
  g.userData.signRead = readInfo({ props: { ...P(part), read: 'always' } }, { text, bubbleY: shape === 'hanging' ? 2.45 : 2.1, color: 0xc98a4b, label: 'Signpost' });
  return g;
}
// the hanging board swings on its links; a board or an arrow is still scenery
class HangingSign extends Entity {
  constructor(part, ctx) { super(part, ctx); this.t = (this.pos.x * 0.7 + this.pos.z * 0.3) % 6; this.unbatchedNodes = new Set([this.object3D.getObjectByName('sign')]); }
  update(dt) { this.t += dt; model.animate(this.object3D, this.t, { shape: 'hanging', wall: P(this.part).againstWall === true }); }
}
const { title, mustRead, readChannel } = signProps();
export const woodenSignpost = {
  id: 'wooden_signpost', goesOn: ['floor', 'wall'], category: 'land', inside: { when: ['hit'] }, label: 'Signpost',
  description: 'Lad walks up to it and reads your words. The sign itself only shows a squiggle', size: model.size, sizeFor: (part) => (shapeOf(part) === 'hanging' ? [2.03, 2.42, 0.25] : model.size), scaleMode: 'uniform',
  props: {
    text: { type: 'text', label: 'Text', default: 'This way!', tip: 'What Lad reads when he walks up and presses the interact key. Any length. | starts a new page. {cast} / {action} show the player\'s current key. Leave it empty for a bare sign' },
    title: { ...title, tip: 'Optional heading on the reading box' }, mustRead, readChannel,
    shape: { type: 'select', hidden: true, options: SHAPES.map(([value, label]) => ({ value, label })), default: 'board' }, // chosen in Appearance
    againstWall: { type: 'bool', label: 'Against a wall', default: false, tip: 'The hanging board only swings outwards', showIf: (part) => shapeOf(part) === 'hanging' },
  },
  appearanceOptions: [{ key: 'shape', label: 'Shape', options: SHAPES }], palette: model.palette, hideWash: true,
  buildMesh: mesh, colliders: (part) => fromHitbox(model.hitbox({ shape: shapeOf(part) })),
  create: (part, ctx) => (shapeOf(part) === 'hanging' ? new HangingSign(part, ctx) : undefined),
};
