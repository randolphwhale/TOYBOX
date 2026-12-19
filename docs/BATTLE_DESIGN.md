# A companion on the road

Design proposals for Palbound, custom levels and Shelf Scuffle. Priority 0 describes the minimum acceptable play experience. Items are design targets and test cases, independent of what has shipped.

## Priority 0 · From the pedestal to the first encounter

**The first walk.** After a player confirms Heximp, the pedestal goes dark and Heximp hops to Pip’s side. A brief prompt explains “Change who walks with you in Party.” The existing Lead the party button in `src/ui/battle/screens.js` already reorders the six saved records. Start by using the first able member, retaining its nickname, species and shimmer. Later allow a walking companion pinned by record UID without changing the battle lead. Show a footprint next to that pet. If it moves to storage, explain why the lead takes over.

Reuse the model and animation helpers in `src/kits/battle/world/overworld.js`. Follow a short, bounded trail of Pip’s safe footprints, interpolate turns and pause at a small stopping distance. Rejoin with a tiny puff after warps or missed jumps. Ground pets hop, winged pets bank, floating pets bob. Never press switches, block doors, activate encounters or need a physics body. Hide the follower during battle, mounts and death. Restore it once on return. Offer a visibility switch for precision courses.

**The first battle.** Let the field show the two pets. Show the current decision clearly in the lower panel. Keep species, current HP, status and the active decision visible. At narrow widths collapse older log entries behind History, put the most recent result above the menu and let descriptions wrap. The wild menu in `src/ui/battle/battleHud.js` has five commands. Budget for all five including Run away, the title, shortcut badges and footer. Do not size the entire panel to a single fixed height. Separate commands from details so focusing a long move description cannot move the target under the cursor. Give keyboard, controller and hover the same move preview. Keep disabled actions readable with a reason.

For the first turn, make the wild pet's current hearts and mood legible next to Befriend. Preview the heart gain or range based on the actual tool, affinity and status calculation. Show how many treats remain before spending one. A full party should explicitly name the destination box. Full storage should warn before any consumable is spent. After battle, summarize one cause and one consequence, e.g. “The spicy treat was a favourite. Heximp joined your party.” Include written labels for type advantage and status so colour and sound are optional.

**Release tests**

- Start with terrain, a spawn and a pedestal. Cancel, reopen, confirm and walk. Repeat in Button Lane Lab. Turn sharply, ride a moving platform, die, retry, change the lead, deposit it, reload and visit a map without a battle prop. Count visible companions and live models after twenty swaps.
- At 800×600, 1280×720 and 1920×1080, including 125% browser zoom in Firefox and Chromium, exercise wild, trainer and forced switch menus. Use a six-pet party, long names, a disabled move, two statuses, an empty bag and a full box. Check button text bounds, reachable focus, shortcut collisions and log readability. Escape must return to the prior choice without spending a turn.
- Confirm that battle presentation, animation speed, history and companion visibility leave the same seeded battle result and rewards.

## Priority 1 · A grove worth revisiting

The existing `bt_zone` controller parses its table at creation and uses weighted rolls for roaming, rustling and hidden encounters. Keep the current simple list as the default. Add an optional **When** section with condition rows built from the same clock, weather and rule flags used elsewhere in the maker. Each row names an action, a priority and a condition. A preview shows the active rows, effective odds and level ranges at a chosen moment.

| Maker action | Condition | Effect in a teaching grove |
| --- | --- | --- |
| Default table | Always | Tumblet 60, Digby 40 |
| Replace | Dusk or night | Heximp 75, Digby 25 |
| Add | Autumn rain | Deckcrab weight 25 |
| Adjust | Restored the bridge | Double Digby’s weight |
| Pause new encounters | Festival parade active | Keep visible creatures until they leave |

Apply the highest-priority replacement first, then additions and multipliers in displayed order. Warn on tied replacements. Normalize once. Autumn rain at dusk before the bridge repair gives 60% Heximp, 20% Digby and 20% Deckcrab. Empty eligible lists can deliberately mean quiet grass. Distinguish a deliberate pause from a misspelled species. A preview should highlight the latter and suggest a valid match.

Invalidate cached weights at a condition boundary. Let creatures already visible keep their identities until they leave. Lock a rustling patch's contents when the patch appears. Hidden rolls use the time of the step. Snapshot the arena, weather, time and music when the battle begins. A clock crossing midnight must never change an opponent mid-turn. Avoid checking the computer clock separately in every patch on every frame.

**How the player learns.** Add habitat sightings to the existing almanac. First sight records the place, weather and broad time window. A second sight adds a behavioural clue. A local guide can disclose one missing condition. Players can place a reminder in the game calendar. Let makers provide alternate access through an event or shelter when real-world availability is restrictive. In the maker, scrub midnight and leap day on a preview clock without granting rewards or changing a save.

**More interesting rematches.** Give each captain an optional second team keyed to a badge, paired captain victory, weather or story flag. Show the tactical premise before accepting. A rematch can change one rule at a time, such as a rainy surface with a specialist opener. Separate one-time prizes and repeat practice awards. Preserve the two valid captain orders. Test every team against early, middle and late player rosters, including parties without a specific starter. Track turns to first useful decision, faint chains, stalling and low-use moves by matchup.

## Priority 2 · Give the binder a place in the world

**Try a change.** The binder already offers a curve, legality checks, automatic completion, crafting, filters and export codes. Add a comparison drawer beside the current 20-card deck. Swap one card and show the changed opening hand options, early Battery costs and missing copies. Run both versions through the same small set of seeded draws. Explain the observed difference in counts, e.g. “You could play a Toy on turn one in 7 of 10 hands.” Label this as a sample. Let the player keep, discard or save a new version without consuming Lint.

**Learn at a table.** Use the card engine's existing clone, legal actions and turn simulation to stage a short puzzle from a rival duel. Nan Thimble asks the player to protect an edge Toy with one Nudge. Preview the threatened lane, allow one rewind in practice, then replay the result with lane-by-lane explanations. Practice runs receive no collectible rewards and never consume inventory. Save puzzles as initial state plus engine version, seed and actions. Validate them when imported.

**A reason to visit home.** A completed habitat page can unlock a display stand recipe. Show the player's chosen foil card, an encounter date and a tiny matching pet silhouette. A placed binder or table should work in a house, village square or blank course. A theme chosen in the music editor can play at the table, transition into the rival’s arrangement at the next bar and return to the room on exit. The duel clock must remain independent of the audio context.

**One calendar.** The card kiosk and swap board currently use a day derived from UTC milliseconds in `src/ui/cards/shop.js`. Route both through the same calendar as the grove. Preserve the old rotation for existing saves unless the maker opts in. Show when stock changes. Store claims per vendor and calendar period, keep an open offer stable through confirmation and do not grant repeat first-win rewards when a maker rewinds time.

## A playable integration test

Begin in Button Lane Lab. Choose a starter, meet the nearby card rival, then visit a grove at dusk. A guide hints that rain brings a shoreline visitor. The player befriends Deckcrab and unlocks a display for a village house. The same house doubles as the rival’s practice venue. Clearing the puzzle unlocks an arrangement of the grove melody. Returning at dawn changes the population and arrangement while preserving the display, collection and companion.

Build the route using existing rule events such as `petBefriended`, `duelWon`, `setComplete` and `cardGot`. Add explicit species, location and first-win filters where needed. Test each section on its own first. A missing optional music, calendar, house or card feature must leave a playable ordinary pet route. Full saves, cancelled menus and repeated visits must never duplicate prizes.
