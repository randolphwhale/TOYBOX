# Sky system (successor)

One place for the sky: how it looks, what moves time, how days are counted, and the weather. Nothing here needs the home kit;
the home kit, creature encounters, quests, shops, music and rules all read the same clock.

## Level data (`level.settings`)

An absent key always means the behaviour of Build 42, so old levels keep their sky, clock and weather.

| Key | Meaning |
| --- | --- |
| `sky` | Colour preset (`day`, `sunset`, ...). Unchanged. |
| `skybox` | `{v:1, base:'grass'|'none', floor?:0, pieces?:[...]}`. Absent = the old scenery (hills, islands, clouds). `pieces` absent = the base's own arrangement. |
| `time` | The level owns time (below). Absent = `clock` / `calendar` / home plot decide, exactly as before. |
| `weather` | `{kind, intensity, ...}` as before, plus optional `plan` (changing weather). |

`skybox.pieces[]`: `{k: piece id, a: azimuth in degrees, d: distance in metres, y: height above the meadow in metres, s: size, r?: turn in degrees,
c?: ready-made colours, col?: { part: '#rrggbb' } any of its colours changed (pieceSlots in src/skybox/pieces.js), f?: mirrored, m?: drift speed (clouds)}`. Azimuth 0 = +Z, 90 = +X. Pieces circle the player: they follow the
view on X and Z, so they never get closer. They have no hitbox, no shadow and no gameplay. The ground is one plain colour with no pattern; `floor: 0` leaves it out and the pieces fade into the sky at their feet. It is 34 m below the world's zero
height. `skybox: null` = the maker chose the old scenery (a missing key may be filled in once, see `wantsSkybox` in `src/skybox/spec.js`).

### `settings.time`

`{v:1, mode, start, minutes, count, first, total, turn, wake, sleepTo, keep, id, dates, end, show}`. `cleanTime()` fills in the rest.

- `mode`: `still` (no `start` = the look alone decides), `run`, `sleep` (a bed or a rule), `events` (rules and sun dials; beds only rest), `computer`.
- `start` hour 0-24, `minutes` per day, `turn` = the hour a new day begins (6), `wake` (7), `sleepTo:'swap'` = sleeping by day brings the night.
- `count`: `off`, `up` (from `first`; `total` 0 = no end) or `down` (`total` days). The day number is `first + days gone` in both.
- `end`: `{result:'lose'|'win'|'none', cutscene, text}` when `total` runs out. Order: rules (`daysOut`), cutscene, result. Losing restarts the level at the first day.
- `keep`: `level` = starts over on every visit; `game` = saved under `@days/<id>`, shared by levels with the same `id`, cleared when a countdown ends.
- `dates`: `{date, season, springMonth}` gives weekdays, dates and seasons. `show`: any of `day`, `time`, `weather`.
- When it exists, `settings.clock`, `settings.calendar`, a Home Plot and a town board no longer set the time or the weather. A Sky Controller still can: it is a piece someone placed for that.
- The editor shows older levels through `adoptTime(level)` and writes `settings.time` only when the maker changes something. A home's daily weather becomes a plan with the same chances; the rolls differ.

### `settings.weather.plan`

`{every:'day'|'minutes', minutes, chances:{clear:6, rain:3}, days:[{when:'day 4', kind:'storm'}]}`. Special days win over chances. The rolls come from the level's seed, so
a level has the same weather every time it is played.

### Schedule words

One language (`matchesSchedule`, `src/systems/calendar.js`) for rules, shop hours, shop stock (`key:9@day 4`), quests, music and wild creatures. New words: `day 4`, `only day 4`,
`days 3-5`, `days 10+`, `final day`, `final 3 days`, `2 days left`, `every 7 days`, and `real:` before any time or date word for the player's own clock (`real:12-25`, `real:saturday`).
`day 8-16` still means daytime between 8 and 16 o'clock.

### Rules

When: a new day begins (or day N), the last day is over. If: it is day N, N days left or fewer. Then: move time on to dawn/day/dusk/night, skip days, make it day N, change the days left,
let time pass / stop time, change the sky (or back to the level's own). "Set the hour" stays on the same day; "move time on" goes forward and may start a new day.

## Runtime

- `env.setSkybox(spec | null)`: scenery. `null` / `undefined` = legacy scenery. `env.setLevelSky(settings, instant)`: colours and scenery together.
- `ed.openSkybox()`: the skybox editor (`src/editor/skybox/`). New pieces: one entry in `src/skybox/pieces.js`.
- `ctx.clock`, `ctx.weather`: unchanged API. `ctx.sky`: day count, sleep, countdown ending, weather plan, on-screen pill.
- `ctx.sky.sleep({part, hours})`: move time on by the level's rules; `true` when time advanced. Never fires `slept` (the caller does).
- `ctx.sky.snapshot()` / `restore(snap)`: plain JSON, used when a death puts the level back. Restoring fires no `newDay`.
- `ctx.sky.advance / skipTo / setHour / nextDay / setDay / addDays / run`: what the rules call. `clock.days` is the read-only view the schedule words use.
- The display is `.hud-sky.hud-daytime`; `ctx.displays?.mode('time')` (Systems & displays) can force or hide it.
- Editor: `src/editor/SkySettings.js`, opened with `ui.showSkySettings()`.

## Checks

`dev/qa/successor/sky.test.mjs`, `dev/qa/skybox.mjs`, `dev/qa/skyboxBrowser.mjs`, `dev/qa/skySettingsBrowser.mjs` (the last two need a build).
