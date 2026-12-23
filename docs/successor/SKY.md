# Sky system (successor)

One place for the sky: how it looks, what moves time, how days are counted, and the weather. Nothing here needs the home kit;
the home kit, creature encounters, quests, shops, music and rules all read the same clock.

## Level data (`level.settings`)

An absent key always means the behaviour of Build 42, so old levels keep their sky, clock and weather.

| Key | Meaning |
| --- | --- |
| `sky` | Colour preset (`day`, `sunset`, ...). Unchanged. |
| `skybox` | `{v:1, base:'grass'|'none', pieces?:[...]}`. Absent = the old scenery (hills, islands, clouds). `pieces` absent = the base's own arrangement. |
| `time` | The level owns time (below). Absent = `clock` / `calendar` / home plot decide, exactly as before. |
| `weather` | `{kind, intensity, ...}` as before, plus optional `plan` (changing weather). |

`skybox.pieces[]`: `{k: piece id, a: azimuth in degrees, d: distance in metres, y: height above the meadow in metres, s: size, r?: turn in degrees,
c?: colour variant, f?: mirrored, m?: drift speed (clouds)}`. Azimuth 0 = +Z, 90 = +X. Pieces circle the player: they follow the
view on X and Z, so they never get closer. They have no hitbox, no shadow and no gameplay. The meadow is 34 m below the world's zero
height. `skybox: null` = the maker chose the old scenery (a missing key may be filled in once, see `wantsSkybox` in `src/skybox/spec.js`).

`time`: `{v:1, mode:'still'|'run'|'sleep'|'events'|'computer', start, minutes, count:'off'|'up'|'down', first, total, turn, wake,
keep:'level'|'game', id, dates?:{date, season, springMonth}, end?:{result, cutscene, text}, show:[...]}`.

## Runtime

- `env.setSkybox(spec | null)`: scenery. `null` / `undefined` = legacy scenery. `env.setLevelSky(settings, instant)`: colours and scenery together.
- `ed.openSkybox()`: the skybox editor (`src/editor/skybox/`). New pieces: one entry in `src/skybox/pieces.js`.
- `ctx.clock`, `ctx.weather`: unchanged API. `ctx.sky`: day count, sleep, countdown ending, weather plan, on-screen pill.
- `ctx.sky.sleep({part, hours})`: move time on by the level's rules; `true` when time advanced. Never fires `slept` (the caller does).
