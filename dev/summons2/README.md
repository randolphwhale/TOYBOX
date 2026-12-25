# Sum Mons, second prototype

A playable page outside the game. Nothing here is imported by Toybox. The first prototype is in `dev/summons`.

- `node dev/summons2/build.mjs [out.html]` makes one self-contained page.
- `node dev/summons2/check.mjs` checks the rules on small set boards, including every puzzle's answer.
- `node dev/summons2/simall.mjs 200 speed` plays the computer against itself on every processor and prints win rates for creatures, cards and gear. Settings go on the end: `n=12`, `coward=1`, `vs=sharp,gentle`.

| File | What it holds |
| --- | --- |
| `data.js` | Colours, creatures, things, items, cards, gear, symbols, and the words that describe a move |
| `rules.js` | The whole game: state in, state out, with a list of events. `view(state, side)` is what one side may know (no rival traps or cloaked creatures) |
| `brain.js` | The computer player. It only ever sees `view()` |
| `creatures.js` | Seven new models: slime (blue and green), Gloomp, Flurry, Gumbo, Munch, Robinette, Moletrician |
| `board.js` | The 3D board: shows a state, plays events |
| `main.js`, `page.html` | Screens and controls |
| `puzzles.js` | Six one-turn puzzles |

Nothing is random during a turn. What a crate, a vending machine or a gift will be is always shown first; the only secrets are traps and cloaks.
