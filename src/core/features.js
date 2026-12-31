// Optional choices on a start, party member or townsperson. Absent values keep the original model.
const select = (label, choices) => ({ type: 'select', hidden: true, label, default: 'original',
  options: Object.entries({ original: 'Original', ...choices }).map(([value, label]) => ({ value, label })) });
const tones = { pearl: 0xffdfc4, honey: 0xeeb077, bronze: 0xbf7853, umber: 0x874c35, mahogany: 0x593326 };
const hair = { black: 0x30212b, chestnut: 0x51291e, copper: 0xb74920, gold: 0xf2bf5b, plum: 0x613859 };
export const featureProps = {
  faceStyle: select('Face', { button: 'Button eyes', round: 'Round eyes', freckles: 'Freckles', bold: 'Bold brows' }),
  skinTone: select('Skin tone', { pearl: 'Light', honey: 'Golden', bronze: 'Bronze', umber: 'Umber', mahogany: 'Deep brown' }),
  hairStyle: select('Hair', { short: 'Short', long: 'Long' }),
  hairTint: select('Hair colour', { black: 'Black', chestnut: 'Chestnut', copper: 'Copper', gold: 'Gold', plum: 'Plum' }),
};
export function featuresOf(p) {
  const out = {};
  for (const [key, spec] of Object.entries(featureProps)) {
    const v = p?.[key];
    if (v && v !== 'original' && spec.options.some(o => o.value === v)) out[key] = v;
  }
  return out;
}
export function tintFeatures(colors, f) {
  if (f?.skinTone) colors.skin = tones[f.skinTone];
  if (f?.hairTint) colors.hair = hair[f.hairTint];
  return colors;
}
