// The Fence tool (Terrain, 6): pickets, a black garden fence, red bricks or chain link (parts/gardenFence.js), drawn like every line (tools/drawn.js).
import { uiSlider } from '../Brushes.js';
import { drawnMode } from './drawn.js';

const SVG = (d) => `<svg viewBox="0 0 32 22" width="30" height="21" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const LOOKS = [
  { id: 'picket', label: 'Pickets', tip: 'White wooden pickets. Bare wood is under Appearance', glyph: SVG('<path d="M5 19 V7 L7.5 4 L10 7 V19 Z M13.5 19 V7 L16 4 L18.5 7 V19 Z M22 19 V7 L24.5 4 L27 7 V19 Z"/>') },
  { id: 'iron', label: 'Garden', tip: 'A black garden fence with slim bars', glyph: SVG('<path d="M4 19 V4 M28 19 V4 M10 19 V6 M16 19 V6 M22 19 V6 M4 9 H28 M4 16 H28"/>') },
  { id: 'brick', label: 'Bricks', tip: 'A low wall of red bricks with stone on top', glyph: SVG('<path d="M3 5 H29 V19 H3 Z M3 12 H29 M12 5 V12 M21 5 V12 M8 12 V19 M17 12 V19 M25 12 V19"/>') },
  { id: 'link', label: 'Chain link', tip: 'Steel posts with a mesh of wire that one can see through', glyph: SVG('<path d="M4 19 V3 M28 19 V3 M4 5 H28"/><path stroke-width="1.5" d="M4 11 L10 5 L24 19 M4 19 L18 5 L28 15 M10 19 L24 5 L28 9 M4 11 L12 19 M18 19 L28 9"/>') },
];
const usual = (look) => (look === 'link' ? 2 : 1); // metres high, until the maker picks a height
export const fenceMode = drawnMode({
  id: 'fence', type: 'garden_fence', label: 'Fence', key: '6', tip: 'Pickets, a black garden fence, red bricks or chain link: along any line, over hills and round planetoids', looks: LOOKS, lay: 'carpet', sharp: true,
  fresh: (prefs, look) => ({ height: prefs.height || usual(look?.id) }),
  panel: (ed, a) => ({ top: [uiSlider('Height', a.part ? +a.props.height || 1 : a.prefs.height || usual(a.prefs.look), { soft: [0.5, 3], hard: [0.5, 60], step: 0.1, unit: 'm', tip: 'How high it stands over the ground', onCommit: (v) => { a.setPref('height', v); if (a.part) a.edit({ height: v }, 'Fence height'); } })] }),
});
