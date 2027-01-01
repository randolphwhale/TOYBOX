// The new Fence in the gallery: four kinds, drawn along any line. The model itself is ../pieces/garden_fence.js
import game from '../pieces/garden_fence.js';
export default {
  ...game, family: 'Scenery', size: [6, 1, 0.5],
  blurb: 'One Fence, four kinds: the white picket fence you approved, a slim black garden fence, a red brick one with stone caps, and chain link on steel posts. You draw it along any line, with bends or sharp corners, and it can lie on the land and climb a hill.',
  views: [{ label: 'Straight' }, { label: 'Any bends', build: (o) => game.build({ ...o, way: 'bends' }) }, { label: 'Round a garden', build: (o) => game.build({ ...o, way: 'yard' }) }, { label: 'Up a hill', build: (o) => game.build({ ...o, way: 'hill' }) }],
  variants: [{ label: 'Black garden fence', opts: { look: 'iron' } }, { label: 'Red brick', opts: { look: 'brick' } }, { label: 'Chain link', opts: { look: 'link', height: 2 } }, { label: 'White pickets', opts: { look: 'picket' } }, { label: 'Bare wood pickets', opts: { look: 'picket', wood: 'bare' } }],
};
