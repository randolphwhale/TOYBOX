import { box, surface } from '../collision/shapes.js';
// The remade Noticeboard's colours and solid shape, for its model (kits/home/models/remade.js) and its piece (parts/kit_home.js).
const slot = (key, label, design) => ({ key, label, design }); // the design colours of src/successor/models/world/home_noticeboard.js
export const NOTICEBOARD_PALETTE = [slot('roof', 'Roof', '#dc4331'), slot('timber', 'Posts', '#8a5230'), slot('board', 'Boards', '#dea75f'), slot('cork', 'Cork', '#d09a5c')];
// two posts, the cork between them, and a roof Lad can stand on; the gap under the cork is open
const FOOT = 1.5, TOP = 2.34, W = 2.42, SLOPE = Math.tan(0.52) * W / 2, H = TOP - FOOT, roof = (ridge) => (u) => Math.max(0, (ridge - SLOPE * Math.abs(u) - FOOT) / H);
export const noticeboardCols = () => [...[-1, 1].map((s) => box(0.21, 1.7, 0.21, [s * 0.85, 0, 0])), box(1.56, 1.45, 0.18, [0, 0.475, 0]), surface(W, H, 0.4, roof(TOP), [0, FOOT, 0], {}, roof(2.18))];
