import clothesModel from '../successor/models/world/clothes_item.js';
import roomModel, { COLOURS as ROOM, setClosed } from '../successor/models/world/changing_room.js';
import { template, own } from './modelTemplate.js';
import { cleanWear } from '../play/player/pipwear.js';
// The clothes to find and the changing room, for the game and the editor (parts/wardrobe.js).

export const isWholeOutfit = (gives) => String(gives || '').startsWith('outfit:');
// an outfit's clothes come along on the piece (props.dress), because a piece on its own can't ask the level for them
export function clothesMesh(part) {
  const p = part.props || {}, gives = p.gives || 'hat:cap', wear = isWholeOutfit(gives) ? cleanWear(p.dress) || { hat: ['cap'] } : gives;
  return template('clothes' + JSON.stringify([wear, p.colours || null]), () => clothesModel.build({ gives: wear, colours: p.colours || null })).clone();
}

const slot = (key, label) => ({ key, label, design: ROOM[key], shades: [] });
export const ROOM_PALETTE = [slot('curtain', 'Curtain'), slot('walls', 'Walls'), slot('wood', 'Wood')];
export function roomMesh(part) {
  const c = part.props?.$look?.palette || {}, o = Object.fromEntries(['curtain', 'walls', 'wood'].filter((k) => typeof c[k] === 'string').map((k) => [k, c[k]]));
  return template('changing_room' + JSON.stringify(o), () => roomModel.build(o)).clone();
}
export const roomBoxes = () => roomModel.hitbox();
// the curtain changes shape while it is drawn, so a room in play has its own
export function ownCurtain(root) { const m = root.getObjectByName('cloth'); if (m) { m.geometry = m.geometry.clone(); own(m.geometry, false); } return m?.geometry || null; }
export const drawCurtain = setClosed;
