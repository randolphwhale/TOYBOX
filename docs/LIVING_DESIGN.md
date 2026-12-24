# A year in one village

Directed design proposal for the existing level maker. The examples and quantities below are proposed work. They describe how to test each improvement.

## First playable example

Build a lane with one meadow, a pond, a bakery and two houses. Set the clock to the computer's local time. At 17:00 on the first Friday of autumn, the baker closes the shop and carries a pie to the square. Rain moves the gathering beneath the arcade. In nearby grass, Heximp becomes more common at dusk. A player can follow an individual that appeared before dusk and still encounter that same pet. Donate a dusk catch and the curator mounts it in the window. A music box plays the maker's fair theme, with the same melody audible through the bakery door. The following morning the square clears, the mount remains and the baker mails a recipe.

The maker can jump to each moment on a preview timeline without waiting for Friday. Deleting the baker, pond, music or houses leaves the encounter rule working. A completely separate three-piece level can use that same meadow.

## 1 · Give the world one calendar

**Current behavior.** `src/systems/clock.js` wraps hours at 24 and emits four phases. Dawn starts at 05:00, day at 07:30, dusk at 17:00 and night at 19:30. Home has its own phase calculation, a 06:00 rollover, sleep and daily work in `src/kits/home/index.js`. Plots and town boards can configure the clock. `src/systems/weather.js` already supports temporary zones over ambient weather. Preserve those capabilities.

**Maker controls.** Add a Calendar tab to world settings. Show the next seven days as draggable cards. Clicking a card previews sky, weather, visitors, stock, wild chances and active rules. Include a searchable “What changes next?” list. A level inherits its game calendar unless explicitly assigned a local one. Keep existing levels on their old settings until the maker opts in.

| Source | What advances it | Example |
| --- | --- | --- |
| Computer | Local civil time, including while the game is closed. Optional fixed time zone for a shared festival. | Visit the night market after dinner. |
| Simulated | Saved date plus active play time, adjustable day length, beds and skips. | One 20-minute day across several levels. |
| Story | Maker actions set date, advance days, set season or freeze the current moment. | Bring spring back by clearing the ice tower. |

Offer real months with editable season boundaries, including southern hemisphere presets, or custom seasons with names and lengths in simulated and story mode. A manual season override changes season conditions without falsifying the date. Show its source and an explicit release action. In computer mode, a bed restores health without changing time. Disable time-changing controls with a plain explanation. Display the next opening in local time. Never silently advance the calendar to satisfy a quest.

**Rules.** Expose conditions for date, weekday, first or last weekday of a month, inclusive date range crossing New Year, hour range crossing midnight, phase, season, festival, weather and named story flags. Distinguish “while true” for lighting or available stock, “when this starts” for a bell, and “first visit during this window” for a gift. Provide repeat settings per occurrence, per day, once per save or each entry. Show the next three matching times and flag impossible dates. Support the same conditions on existing rule actions, including music, spawns, dialogue, doors and signals.

**Clock contract.** Read time once for the world and derive the displayed date, season, phase and separate service day. Midnight updates the date. A configurable reset hour, initially 06:00 for Home, advances crops, deliveries, stock and requests. Keep one saved record per calendar and occurrence for rewards. On resume, recompute continuous conditions, aggregate eligible growth and pending mail, and show a summary. Skip missed transient effects. A repeated hour or clock rollback must not duplicate purchases, gifts or harvests. A skipped hour uses a maker choice of skip or deliver at next visit. Preview and replay inject their own time and never write player saves. Computer time is local and editable by the player, so avoid promising tamper resistance.

**Release checks.** Test 05:59 to 06:01, a nap across dawn, a bed followed by a level transfer, February 29, year rollover, clock rollback, both daylight saving transitions, and reopening after 400 days. Confirm one growth update per eligible service day, bounded processing on resume and no duplicate claims. Verify an empty calendar level works without a plot, dial, noticeboard or weather vane.

## 2 · Let the same conditions change encounters and village life

**Encounter grass.** The current `src/kits/battle/world/overworld.js` parses a weighted table when creating a zone. Add an optional “When” drawer below each base table. Give each row an action of add species, change weight, remove species or replace table. Apply rows in displayed order. Show the resulting percentages and the matching reasons beside the preview clock.

For example, start with Tumblet weight 3 and Heximp weight 1. At dusk, multiply Heximp by 3. When raining, add Deckcrab weight 2. A rainy dusk yields 37.5%, 37.5% and 25%. Let makers explicitly choose “no encounters” for a closed habitat. Warn on an accidentally empty table. Preserve the existing fallback for old zones. Refresh on relevant condition changes only. Visible roamers keep their identity until caught or naturally despawned. Hidden encounters sample at the encounter step. A battle keeps its starting conditions until it ends.

**Nature and weather.** Extend existing time and weather filters in Home fishing and bug data with seasons, tide and calendar events. Show sightings in the museum log by habitat, with hints from residents. Let makers keep rare species secret. Add season-specific weather probabilities, a seeded weekly forecast and date exceptions. A covered room suppresses falling rain and wind inside without changing the forecast outdoors. A pond can freeze with a marked safe fishing hole. Warn before a scheduled change would strand a player on ice. Allow gardeners to turn on rain barrels and greenhouse beds. Keep ordinary crops safe when the player is away.

**Pets and companions.** After starter confirmation, show the new friend walking out beside Lad. Expose a party pin to choose a follower or hide it. Preserve this across doors, restarts and travel. Give followers safe catch-up points after ledges and teleports. During kart races, use a passenger pose where supported and restore walking after dismount. A follower can sniff out a dig field or curl up in its own basket. Neither behavior grants items without a configured reward. Verify the same flow in an empty level and with a separate RPG companion.

**Residents and shops.** Extend named village spots with alternate locations for rain, holidays and blocked routes. Let any NPC reuse a schedule independently of Home. Show opening hours and a route hint on closed stalls. Stock rows can be daily, seasonal, quest-bound or always available, with visible quantity and restock dates. Keep persistent Home money and per-level vendor sparks separate unless explicitly linked. Validate stock prerequisites before publication. A sale interrupted by closing time must complete once at the displayed price or cancel without charging.

**Stories and exploration.** Extend the RPG quest sentence cards with a scheduled visit, a named donation and a decorated room objective. Use ordinary saved flags for consequences in the exploration map, such as an innkeeper unlocking a shortcut after the fair. Extend the quest doctor to identify a required event that expires before its prerequisite, a permanently closed return route and impossible weather combinations. Offer an alternate objective, recurrence or deliberate expiry. A rare reward may require returning next winter. Main-story gating should show that wait to the maker before publication.

## 3 · Build houses from ordinary terrain pieces

The existing `home_room` supplies an indoor shell, door gap, cutaway, wallpaper, flooring and furniture adoption. Keep it useful. Add a house preset that places an editable group of ordinary walls, floors, corners, roofs, foundations, windows, doors, steps, railings, porches, chimneys, shutters, trim and signs. Every module also appears individually in the terrain palette. A facade can be scenery, a walk-in building or a door to a linked room.

Start with a half-timbered bakery, tiled courtyard house, seaside stilt cottage, brick townhouse, glass conservatory and mushroom lodge. Swapping style preserves openings, footprint, chosen interior finishes and furniture. Expose each wall face separately. Let players choose plaster inside and brick outside, then paint only the north wall. A whole-street brush changes matching trim without touching interiors. Save a furnished building as a reusable group and allow ungrouping without geometry changes.

Give every new room a persistent ID. Existing rooms with shared names must keep their old shared layout unless explicitly separated. Duplicating a house creates independent storage and furnishings by default. Offer an intentional shared layout option. Doors reserve swing and landing space. A resize previews any displaced objects and moves them into storage only on confirmation. Roofs and near walls fade for the camera while preserving collision. Rain, sound and light follow the doorway. A visitor entering the shop hears its music fade in without restarting the lane's beat.

**Release checks.** Place one window wall and one staircase with no Home components. Verify rotated openings, player and follower clearance, climbing, roof collision and camera return. Duplicate a decorated house, change one wallpaper and reload. Confirm distinct interiors, working undo, unchanged old saves and a usable exit after a style swap. Build a street of 30 homes, compare frame times and memory with identical camera paths, and batch repeated static materials while preserving independent doors, lamps and edits.

## 4 · Make furnishings worth finding

The catalogue in `src/parts/kit_home.js` describes 400 existing pieces. Target 240 additional distinct objects in staged collections. Count a new silhouette or function once. Finishes and recolours are variants. Each piece needs a palette entry, size, placement surface, interaction description, shop or crafting source, and a preview in daylight and lamplight.

| Collection | Target | Examples and uses |
| --- | ---: | --- |
| Spring | 24 | Rain-chain basin fills a watering can, blossom trellis, seed library, hatchling lamp |
| Summer | 24 | Hammock, folding beach counter, firefly screen, shaved-ice cart using harvested fruit |
| Autumn | 24 | Cider press, leaf-print curtains, squash lantern, quilt rack displaying a player's pattern |
| Winter | 24 | Boot warmer, frosted picture window, midnight countdown clock, tabletop snow village |
| Everyday | 48 | Modular counters, dish racks, shelving, children's desks, laundry lines, pet beds, coat hooks |
| Luxury | 32 | Grand piano playing a saved composition, marble bath, silk canopy, stained-glass skylight, mechanical chandelier |
| Oddities | 32 | Upside-down aquarium, moon-phase mirror, migrating bookshelf, teapot elevator, singing staircase |
| Village and work | 32 | Bakery displays, awnings, bus shelters, benches, produce stalls, museum cases, maker's workshop |

Launch the first set with one complete furnished bakery, including unglamorous filler such as flour bins and drying racks. Add filters for footprint, wall height, surface, verb, season, price and owned quantity. Let players try a whole room arrangement and buy only missing items. Protect the door path, support layered rugs and shelf slots, and undo a group move in one step. Keep earned seasonal objects usable all year. Let the town fair provide exclusive finishes and the ordinary shop offer alternate versions.

**Acceptance scene.** Put a playable piano, a pet bed and a pie counter on a plain slab. Their basic verbs work without a plot, another actor or a nearby sign. If a custom song, recipe or pet is unavailable, show a specific fallback. Then import the same three objects into a home and verify ownership, placement, music and inventory survive a seasonal rollover and save reload.

## Order of work

1. Stabilize standalone interactions, follower visibility and readable battle controls. Test keyboard-only use, remapped inputs and long move labels at 800 × 600 and browser zoom.
2. Ship one calendar preview and one conditional meadow. Use the same clock for the pond, baker, quest and forecast. Validate both a bare level and a multi-level save.
3. Build the bakery from reusable terrain modules, furnish it and connect a music cue. Establish save migration and rendering measurements before multiplying the content.
4. Expand styles, festivals, furniture, museum collections and quest templates in playable groups. Test every group independently and in the full village. Record frame-time percentiles, input latency and retained memory alongside visual comparisons.
