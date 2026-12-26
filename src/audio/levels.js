// How loud every instrument is by itself, so that a new lane is never too quiet or too loud beside the others. Measured, not guessed:
// each plays the same eighth-note line at the same settings and is brought to the same perceived loudness (ITU-R BS.1770). The basses are
// measured two octaves down, where they live. dev/qa/successor/musicVoices.test.mjs measures it again and fails if one drifts.
// A new instrument needs a line here: run that test with --suggest, and copy the number it gives.
export const LEVEL = {
  marimba: 1.221, bell: 1.031, celesta: 1.182, vibes: 1.058, epiano: 1.362, pluck: 3.734, twang: 3.92, lute: 2.046, koto: 1.876,
  oud: 2.775, harpsi: 5.364, harp: 1.498, pizz: 1.907, flute: 0.497, ney: 0.524, whistle: 0.676, ocarina: 0.53, theremin: 0.605,
  brass: 1.221, accordion: 0.974, calliope: 0.679, organ: 0.65, saw_lead: 1.352, square_lead: 1.243, square: 3.767, synth: 2.737,
  chip: 1.085, choir: 1.37, pad: 0.442, dark_pad: 0.951, strings: 1.175, synth_pad: 2.171, brass_pad: 1.762, chip_pad: 3.795,
  power: 1.619, drone: 1.788, sub: 0.459, pluck_bass: 1.733, upright: 1.803, pizz_bass: 1.859, saw_bass: 1.8, tuba: 1.465,
  chip_bass: 1.849, piano: 0.81, guitar: 0.969, electric_guitar: 0.338, electric_bass: 0.733, violin: 0.368, trumpet: 0.377,
  clarinet: 0.362, sax: 0.292, music_box: 0.445, kalimba: 0.514, steel_drum: 0.845, timpani: 0.944, sitar: 0.904,
  wine_glasses: 0.333, jaw_harp: 2.698, kazoo: 0.447, robot: 1.954, cat: 1.613, rubber_duck: 0.402, custom: 0.934,
};
// The kit's eight sounds, in order: the hats, clap and rim were almost inaudible beside the kick.
export const DRUM_LEVEL = [0.94, 2.44, 2.75, 0.76, 4.42, 1.79, 5.14, 0.9];
// Songs play this much louder than one part of a built-in theme, so that a song of a few lanes is as loud in a level as a theme.
export const SONG = 1.8;

// The trims in use until December 2026. Songs made with them (no `levels: 1`) keep the mix their maker heard: cleanScore turns their
// volumes into today's once.
const OLD = { flute: 0.55, ney: 0.55, ocarina: 0.55, whistle: 0.6, theremin: 0.6, calliope: 0.6, choir: 0.43, brass: 0.75, accordion: 0.7, saw_lead: 0.8, square_lead: 0.8, chip: 0.8,
  marimba: 1.25, pizz: 1.2, koto: 1.1, celesta: 1.1, lute: 1.1, sub: 0.4, tuba: 1.4, drone: 0.8, strings: 0.85, pad: 0.8, dark_pad: 0.9 };
export const oldShare = (voice) => (OLD[voice] ?? 1) / (LEVEL[voice] ?? 1);
export const oldLane = (voice) => oldShare(voice) / SONG;
export const oldDrum = (pitch) => 1 / (SONG * DRUM_LEVEL[((pitch % 8) + 8) % 8]);
