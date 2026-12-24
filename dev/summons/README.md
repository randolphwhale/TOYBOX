# SUM MONS prototype

A trial of the creature battle system proposed to replace the pet battle kit. It is not part of the game: nothing in `src/` imports it, and it only borrows the successor's creature models.

- `data.js` creatures, moves, cards, buildings, items (numbers only)
- `rules.js` the rules: state in, state out, no drawing, no luck during play. `CFG` holds the tunable numbers
- `brain.js` the computer player
- `puzzles.js` three one-turn puzzles
- `board.js` the 3D board; `main.js` and `page.html` the screens
- `node dev/summons/build.mjs out.html` builds one HTML file
- `node dev/summons/simall.mjs 240 speed` plays computer against computer; add `coward=1`, `passFee=true` and so on to try another rule, `MOVES=1` in front to count moves
