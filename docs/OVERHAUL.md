# Toybox Builder • Overhaul roadmap

18 December 2026

## What to build first

A maker opens a blank level, draws a floor, places a starter pedestal and adds a patch of encounter grass. They pick **After sunset** on one species, paint four bars of music, and set the grass to bring in a soft drum track. They press Play, choose a pet with E and watch it follow Pip. As dusk falls they hear the drums, meet the night species, and bring it back to a house they built from the same pieces as the street outside.

This is the first complete example I would build. It exercises the ambitious parts of the overhaul in a level small enough to debug. Each step should also work by itself. Someone building a platformer should be able to borrow the drum track, the clock, or a single front door.

## Implementation order

| Order | Deliverable | Evidence needed before moving on |
|---|---|---|
| 0 | Standalone parts, companion visibility, readable battle controls | Recreate in a new file, a sample and a saved game. Repeat after reloading the offline build. |
| 1 | A two-bar music drawer and a shared clock preview | A first-time maker can save a loop, hear it in one zone, and scrub from day to dusk without altering a save. Existing music continues to play. |
| 2 | Conditions on existing content | Assign a night visitor to a meadow, a shop schedule and a seasonal recipe using the same condition controls. Inspect the active choice and its reason. |
| 3 | House and village construction, progression and collections | A furnished home and a standalone facade can share wall, window and roof parts. Furniture and visitors survive a season change and a round trip through another level. |
| 4 | Deeper composition, movement, combat, racing, cards, arcade and authoring tools | Test a complete route with alternate endings, an accessible practice option, a remix and a saved return visit. Each chapter below supplies smaller tests. |
| 5 | Browser performance and release verification | Compare identical routes on the same machines, including Windows Firefox. Retain every feature and compare matching camera frames for visual regressions. |

The music editor is the one new major tool. Time choices belong in the existing world settings. Encounter conditions belong on the rows they affect. A player should never have to learn a second scripting language to connect them.

## Shared decisions

- **Keep old worlds predictable.** Unconditional encounters retain their weights. Existing music and clocks retain their behavior. Offer computer time explicitly per project. An author preview must never grant a daily reward or rewrite a saved date.
- **Make the result inspectable.** At any position, the maker should be able to see which score, encounter table, weather and shop inventory won, which condition excluded a candidate, and when it becomes eligible again.
- **Give a useful default.** Every new part gets a test with a start and floor. If it needs a real partner, such as a gate destination or puzzle boundary, show that relationship and offer to place the missing piece. Loading a demo first must never be a prerequisite.
- **Measure before expanding.** Capture the Arcade Shelf route and the small meadow now, then repeat after each milestone. Treat a higher frame rate obtained by hiding details as a failed comparison.

## Status of this pass

The first implementation includes Music Room, calendar rules and encounter changes, housing, 48 additional hazards, Gravity Run, large-level optimizations and a first review of older gear. See Toybox-Update.md for tested behaviour and limitations. The design chapters describe the wider roadmap, including proposals that remain open.
