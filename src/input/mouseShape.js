// The mouse as every key picture draws it (w's drawing, 2026-12-24): two buttons, the wheel and the body as separate shapes, the pressed one
// filled in. With Shift held it is one picture: the Shift arrow stands over the lower left of the
// mouse, and the mouse is cut away around it (CUT), so that empty space parts the two and not a drawn line.
// Paths in a 17 x 22 box; the arrow reaches SHIFT_ROOM further left. Used by input/glyphs.js (page text) and ui/handheld/style.js (drawn).
export const MOUSE_W = 17, MOUSE_H = 22, SHIFT_ROOM = 6;
export const MOUSE = {
  left: 'M7 1C3.3 1.2 1.2 4 1.1 8.6H4.5C4.7 6.8 5.5 5.7 7 5.2Z', right: 'M10 1C13.7 1.2 15.8 4 15.9 8.6H12.5C12.3 6.8 11.5 5.7 10 5.2Z',
  wheel: 'M8.5 6.4A1.6 2 0 0 1 8.5 10.4A1.6 2 0 0 1 8.5 6.4Z', body: 'M1.1 11.6H15.9C15.9 17.4 13.6 21 8.5 21C3.4 21 1.1 17.4 1.1 11.6Z',
  shift: 'M1 9.6L7.4 16H4V22H-2V16H-5.4Z', // the arrow, solid
};
export const CUT = 'M-20 -20H40V40H-20ZM1 6.4L12.2 18H6.2V40H-20V18H-10.2Z'; // even-odd: everywhere but the arrow and 2 around it
// which shapes are filled in: '' for none
export const pressed = (code) => ({ Mouse0: 'left', Mouse2: 'right', Mouse1: 'wheel', WheelUp: 'wheel', WheelDown: 'wheel' }[code] || '');
