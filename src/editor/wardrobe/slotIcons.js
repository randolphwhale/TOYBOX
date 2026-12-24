// One simple picture per kind of clothing, drawn as fat outlines like editor/icons.js.
const P = {
  outfits: '<path d="M12 4.2a1.9 1.9 0 1 1 1.6 2.9c-1 .3-1.6.8-1.6 1.8v.6L3.4 15c-1.3.9-.8 2.7.8 2.7h15.6c1.6 0 2.1-1.8.8-2.7L12 9.5"/>',
  hat: '<path d="M5 15a7 7 0 0 1 14 0"/><path d="M3.5 15h17a1.5 1.5 0 0 1 0 4h-17a1.5 1.5 0 0 1 0-4z"/><circle cx="12" cy="5.5" r="2"/>',
  face: '<circle cx="7" cy="12.5" r="3.7"/><circle cx="17" cy="12.5" r="3.7"/><path d="M10.7 12c.8-.7 1.8-.7 2.6 0"/>',
  neck: '<path d="M4.5 7c4.5 3.5 10.5 3.5 15 0l.5 3.5c-5 3.5-11 3.5-16 0z"/><path d="m14 13 .8 7.5 4-.8-1.3-8"/>',
  top: '<path d="M8.5 4 3 7.5l2 5 2.5-1V20h9v-8.5l2.5 1 2-5L15.5 4c-1.5 2-5.5 2-7 0z"/>',
  back: '<path d="M6 10a6 6 0 0 1 12 0v9a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 6 19z"/><path d="M9 13.5h6v4H9z"/><path d="M10 4.3V3h4v1.3"/>',
  hands: '<path d="M7 20.5v-9.5a5 5 0 0 1 10 0v9.5z"/><path d="M7 14.5c-2.5-.3-4-2-3.5-3.5s2.5-1 3.5.5"/><path d="M7 17.5h10"/>',
  bottom: '<path d="M6 4h12l1.5 16h-5.8L12 11l-1.7 9H4.5z"/><path d="M6 7.5h12"/>',
  legs: '<path d="M8 3.5h7V13l4 3.2a2.7 2.7 0 0 1-3.4 4.2L8.6 16A2 2 0 0 1 8 14.6z"/><path d="M8 7.5h7"/>',
  shoes: '<path d="M6 4h6v7.5c3.5 1 8 1.5 8 5V19H5.5c-.5-4 .5-9 .5-15z"/><path d="M5.5 16H20"/>',
};
export const slotIcon = (s, size = 26) => `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[s] || P.top}</svg>`;
