// G0.5 part packs: palette part files whose heavy bodies (meshes, colliders, entities, showcases) live in a lazy chunk. Pure data:
// read by src/packs/index.js (runtime), dev/build/kitchunks.mjs (chunk plan) and dev/build/manifest.mjs (stub manifest).
//   <pack>: { kit (the kit engine it rides with, same chunk) | null, chunk, files: {fileKey: path under src/} }
// Kit packs go to assets/kit-<kit>.js; 'extras' (wave-6/7 _base systems) to assets/extras.js. The app chunk keeps a light stub def
// per part (src/packs/manifest.gen.js) and the rule / editor registrations (src/packs/heads/*.js). w6_mods (global mod registry)
// and w6_stickers (sticker tracking runs in every level) stay in the app chunk.
export const PACKS = {
  kart: { kit: 'kart', chunk: 'kit-kart', files: { kit_kart_track: 'parts/kit_kart_track.js', kit_kart_race: 'parts/kit_kart_race.js' } },
  battle: { kit: 'battle', chunk: 'kit-battle', files: { kit_battle: 'parts/kit_battle.js' } },
  cards: { kit: 'cards', chunk: 'kit-cards', files: { kit_cards: 'parts/kit_cards.js' } },
  home: { kit: 'home', chunk: 'kit-home', files: { kit_home: 'parts/kit_home.js' } },
  rpg: { kit: null, chunk: 'adventure', files: { kit_rpg: 'parts/kit_rpg.js' } },
  challenge: { kit: 'challenge', chunk: 'kit-challenge', files: { kit_challenge: 'parts/kit_challenge.js' } },
  quest: { kit: 'quest', chunk: 'kit-quest', files: { kit_quest: 'parts/kit_quest.js' } },
  view: { kit: 'view', chunk: 'kit-view', files: { kit_view: 'parts/kit_view.js' } },
  mode: { kit: 'mode', chunk: 'kit-mode', files: { kit_mode: 'parts/kit_mode.js' } },
  puzzle: { kit: 'puzzle', chunk: 'kit-puzzle', files: { kit_puzzle: 'parts/kit_puzzle.js' } },
  extras: {
    kit: null, chunk: 'extras',
    files: Object.fromEntries(['w6_party', 'w6_volley', 'w6_scorecards', 'w6_fusion', 'w6_style', 'w6_stable', 'w6_boxgen', 'w7_hub', 'w7_garage', 'w7_dogfight', 'w7_satchel', 'w7_hatchery', 'w7_athletics', 'w7_heroes'].map((k) => [k, 'franchises/_base/' + k + '.js'])),
  },
};
export const PACK_NAMES = Object.keys(PACKS);
// fileKey -> pack name
export const FILE_PACK = Object.fromEntries(PACK_NAMES.flatMap((p) => Object.keys(PACKS[p].files).map((k) => [k, p])));
