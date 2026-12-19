# Arcade authoring

The Arcade Shelf stores 24 destinations and the Neon Concourse hub in `src/games/arcade/index.js`. Each row in the games table has a stable level key, a source board or custom builder, a door label, a mission and a gold time in seconds. The builder clones showcase boards before adapting their controllers and objectives. Give each row a workshop entry with a part type and a specific experiment. A level with `ext.editor.starter` offers **Make one like this** on its clear screen. Built-in starters open as independent single-level copies with campaign gates removed and the Notes panel open.

Table Tennis uses three close-up matches. Each umpire chair must stay closest to its own table. The win channels A, B and C light the three markers. Each channel has a rule that reveals the goal only when all three signals are on. Keep individual win-level flags off. Players leave each match with Esc and collect the star near the middle bleachers. Changing a points target or rival also calls for a new timing check in both control modes.

Cabinets supply `init`, `update` and `draw`. Their idle demos use virtual controls. Use `api.rnd` for game randomness and keep drawing free of state changes. During a campaign, cabinet records live in `arcadeBest`, mode records in `modeBest` and sports records in `scorecardBest` on the active save. Outside a campaign the local high scores remain available.

The Multicade's Prize Desk option opens the shop. The three scores in `src/ui/arcade/prizes.js` define each cabinet's bronze, silver and gold goals. The default target signal fires at silver. Best medals from doors and cabinets are worth one, two or three tickets each. An upgrade pays only the difference. The wallet subtracts the price of owned goods from earned tickets. Ownership and equipped cosmetics live in `arcadePrizes` on the same save. Keep item keys and prices stable when extending the shop.

Run these checks from the project root.

- `node dev/qa/g8_ladder.mjs` plays both paddle control models against three rivals and verifies that the star unlocks. It teleports between tables and to the star.
- `node dev/qa/g8_prizes.mjs` tests all eight cabinet gold scores with controller inputs, shop purchases and cosmetic toggles.
- `node dev/qa/g8_shelf.mjs` loads all destinations and checks medals, the starter action and the final gate with simulated clears.
- `node dev/qa/s4_game.mjs` checks cabinet lifecycles and storage failure handling.

Time targets for the adapted boards remain provisional. Loading a destination and submitting a simulated clear does not prove that its mission can be beaten in the target time.
