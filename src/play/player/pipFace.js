// Pip's face, one design for the game and the gallery: what is painted on the head, the nose, and the shape of the jaw.
//   paintFace(g, face, mode)   g = a 2D canvas already scaled so that the face is 1 unit in radius, +y up; mode 0 open, 1 blink, 2 mouth open
//   face.nose = [half width, half height, depth, y]    face.head = extra options for headGeo
const TAU = Math.PI * 2, INK = '#15152a', HAIR = '#6b3417';
const BASE = { eye: { x: 0.335, y: 0.08, rx: 0.205, ry: 0.295, px: 0.13, py: 0.19, iris: null }, cheeks: true, freckles: false, brows: null, mouth: 'flat', mouthY: -0.485, nose: [0.067, 0.057, 0.054, -0.059], head: {} };
export const FACES = {
  today: BASE,
  nose: { ...BASE, nose: [0.1, 0.088, 0.092, -0.07], mouthY: -0.545 },
  eyes: { ...BASE, eye: { x: 0.25, y: 0.1, rx: 0.172, ry: 0.315, px: 0.135, py: 0.225, iris: '#2f9e63' } },
  mouth: { ...BASE, cheeks: false, freckles: true, mouth: 'grin' },
  brows: { ...BASE, eye: { ...BASE.eye, y: 0.0, ry: 0.265 }, brows: { w: 0.095, y: 0.335, tilt: 0.04 }, mouthY: -0.52, head: { chin: 0.1, cheek: 0.01 } },
  mix: { ...BASE, eye: { x: 0.275, y: 0.035, rx: 0.172, ry: 0.27, px: 0.122, py: 0.195, iris: null }, cheeks: false, freckles: true, brows: { w: 0.08, y: 0.355, tilt: 0.04 }, mouth: 'grin', mouthY: -0.525, nose: [0.086, 0.075, 0.08, -0.08], head: { chin: 0.04, cheek: 0.035 } },
};
export function paintFace(g, face, mode) {
  const oval = (x, y, rx, ry, fill) => { g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, TAU); g.fillStyle = fill; g.fill(); };
  const curve = (w, col, x0, y0, cx, cy, x1, y1) => { g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo(cx, cy, x1, y1); g.lineCap = 'round'; g.lineWidth = w; g.strokeStyle = col; g.stroke(); };
  const e = face.eye, my = face.mouthY;
  for (const s of [-1, 1]) {
    if (face.cheeks) oval(s * 0.62, -0.27, 0.165, 0.12, 'rgba(255,154,138,0.85)');
    if (face.freckles) for (const [x, y] of [[0.5, -0.2], [0.61, -0.27], [0.7, -0.18]]) oval(s * x, y, 0.032, 0.03, '#d98a5e');
    const x = s * e.x, px = x - s * 0.012;
    if (mode === 1) curve(0.055, INK, x - 0.15, e.y - 0.02, x, e.y - 0.14, x + 0.15, e.y - 0.02);
    else {
      oval(x, e.y, e.rx, e.ry, '#ffffff');
      if (e.iris) { oval(px, e.y - 0.012, e.px, e.py, e.iris); oval(px, e.y - 0.012, e.px * 0.72, e.py * 0.76, INK); } else oval(px, e.y - 0.012, e.px, e.py, INK);
      oval(px + 0.036, e.y + 0.065, 0.05, 0.06, '#ffffff');
    }
    if (face.brows) { const b = face.brows, up = mode === 2 ? 0.04 : 0; curve(b.w, HAIR, s * (e.x - 0.13), b.y + up, s * (e.x + 0.03), b.y + b.tilt * 2 + up, s * (e.x + 0.17), b.y - b.tilt + up); }
  }
  if (face.mouth === 'grin') {
    if (mode === 2) {
      const shape = () => { g.beginPath(); g.moveTo(-0.24, my + 0.05); g.quadraticCurveTo(0, my - 0.03, 0.27, my + 0.08); g.quadraticCurveTo(0.2, my - 0.23, 0, my - 0.22); g.quadraticCurveTo(-0.2, my - 0.22, -0.24, my + 0.05); };
      g.save(); shape(); g.fillStyle = INK; g.fill(); shape(); g.clip(); oval(0.02, my - 0.24, 0.15, 0.1, '#ff7a72'); g.restore();
    } else { curve(0.07, INK, -0.21, my + 0.01, 0.03, my - 0.13, 0.25, my + 0.06); curve(0.05, INK, 0.225, my + 0.085, 0.265, my + 0.07, 0.28, my + 0.03); } // a smile that goes up on one side
  } else if (mode === 2) { const y = my - 0.055; oval(0, y, 0.16, 0.14, INK); g.save(); g.beginPath(); g.ellipse(0, y, 0.16, 0.14, 0, 0, TAU); g.clip(); oval(0, y - 0.12, 0.12, 0.08, '#ff7a72'); g.restore(); }
  else oval(0, my, 0.155, 0.052, INK);
}
