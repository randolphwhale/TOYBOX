import { obstructionChoices, modeOf } from '../gfx/passage.js';
// Part settings > Camera: one choice for what the camera does when this piece stands between it and Lad.
// Two stored settings sit behind it, unchanged, so every older level keeps working:
//   $look.obstruction  'auto' | 'outline' | 'opaque'   (missing = the level's setting, then the game's)
//   $camSolid          true = secret: the camera is also kept from looking past the piece. It wins over $look.obstruction (nothing is
//                      cut away and no dark shape shows through it), so "secret" is simply the strongest choice in the same list.
//                      $camSolid works through the piece's collision, so choosing Secret also stores 'opaque': pieces without any
//                      collision (bushes, banners) then stay whole too.
const VOLUMES = new Set(['cam_volume', 'cam_blocker']); // never drawn in play: nothing to look through, and they have their own settings
const HELP = {
  '': 'Uses the setting among the moves on the Lad or Lass piece, or the game’s own.',
  auto: 'When Lad is mostly covered, his dark shape shows through this piece. A hole opens in it only when it is so close to the camera that it fills most of the screen.',
  outline: 'This piece always stays whole. When Lad is mostly covered, his dark shape shows through it.',
  opaque: 'This piece stays whole and Lad cannot be seen behind it. The camera may still move to the far side.',
  secret: 'For secret walls. This piece stays whole, Lad cannot be seen through it, and the camera never looks past it, so a room behind stays secret. A Camera Blocker around the room keeps the camera out from every side.',
};
export const cameraChoice = (part) => (part?.props?.$camSolid ? 'secret' : part?.props?.$look?.obstruction || '');
export function setCameraChoice(c, v) {
  const look = (o) => { const n = { ...o }; if (v) n.obstruction = v === 'secret' ? 'opaque' : v; else delete n.obstruction; return Object.keys(n).length ? n : undefined; };
  c.ed.beginEdit();
  c.ed.liveEdit((p) => ({ props: { $camSolid: v === 'secret' ? true : undefined, $look: look(p.props?.$look) } }));
  c.commit('When it blocks Lad');
}
export const cameraSection = {
  id: 'camsecret', title: 'Camera', icon: 'camera', order: 55,
  appliesTo: (c) => c.parts.length > 0 && c.parts.every((p) => !VOLUMES.has(p.type)),
  isOn: (c) => c.parts.some((p) => cameraChoice(p)),
  summary: (c) => {
    if (c.defs.every((d) => d?.camSolid)) return 'Always secret';
    const v = c.parts.map(cameraChoice);
    if (v.some((x) => x !== v[0])) return 'Mixed';
    return v[0] === 'secret' ? 'Secret' : v[0] ? obstructionChoices.find(([id]) => id === v[0])?.[1] || v[0] : 'As the level';
  },
  render(el, c) {
    const note = (text) => { const p = document.createElement('p'); p.className = 'tb-xnote'; p.textContent = text; el.append(p); };
    if (c.defs.every((d) => d?.camSolid)) { note('This piece is always secret: the camera never looks through or past it.'); return; }
    const v = c.parts.map(cameraChoice), one = v.every((x) => x === v[0]);
    const level = obstructionChoices.find(([id]) => id === modeOf(c.ed.store.getLevel()))?.[1];
    const options = [{ value: '', label: c.ed.store.getLevel().ext?.player?.obstruction ? `As the level (${level})` : 'As the level' },
      ...obstructionChoices.map(([value, label]) => ({ value, label })), { value: 'secret', label: 'Secret: camera never sees past it' }];
    el.append(c.row('When it blocks Lad', c.control({ type: 'select', options }, v, { live() {}, commit: (x) => setCameraChoice(c, x) }), !one, 'What the camera does when this piece stands between it and Lad.'));
    if (one) note(HELP[v[0]] || '');
    if (c.values('$look').some((l) => l?.passage)) note('False terrain opens up by itself while Lad is inside it. That takes priority over this setting.');
  },
};
