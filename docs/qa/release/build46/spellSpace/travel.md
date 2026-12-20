# Movement spells and return marks

Run `node dev/qa/spell46/travel.mjs` in the source project. A quoted argument selects a substring of the case name. A case uses a fresh world and advances the real controller at 120 Hz. Blink, Mirage Step and Surge Dash use the deck through KeyF. Other cards execute their registered cast method inside the normal player frame so that the test can choose an exact aim point or cover a deliberately obstructed target. The two phase cases exercise the shared teleport helper directly.

The [initial 60 cases](before/travel.log) on c05b7db failed 40 expectations. For example a 90° Volt cable with a five metre X offset and **zero** Z offset drew its bar midpoint five metres off the line. Surge Dash misplaced the player by 28.72 m in the wall field. Recasting Shade Door after a room turn returned 17.37 m from the expected centre-corrected position. The old return consumed the mark even when the original room was sealed.

[All 62 checks passed](after/travel.log) after 4a0815e, based on 762d7ee. The added cases check two spells taking off over a shallow step. Probes include a side scrape, a thin edge near the cap or boots, different player sizes, an ordinary one-way, a one-way in front of a solid, an intentionally permeable route, a blocked destination, rail and zip endpoints, the two Volt bar meshes, a long rail whose origin is out of range, competing rails, an inactive rail, both mark timeouts and explicit effect cancellation.

* Travel checks the full body along a solid route and the destination in its sampled gravity frame. A route that permits crossing a wall still requires room to stand at the other end. A grounded cast retains enough step clearance to leave a connected platform rim. Direction changes and lift over a small step do not grant clearance through a suspended head or foot obstruction.
* The rail search measures distance to the live segment. Powered travel chooses the farther endpoint and honours post height, orientation, scaling and authored zero offsets.
* Shade Door stores a world-space return with the original up and facing, checks the return, and leaves a blocked mark available until expiry. Rewind Mark and Shade Door use the deck's recast policy. Neither grants a fixed mana refund.

## Controls

The [combat cast drill](after/travel-w3_combat.log) recorded 48 of 48 new cards, matching [the parent source](before/762d7ee-travel-w3_combat.log). An earlier pass reached 47. A trace showed Burrow fizzling on the connected edge of a temporary disc. Grounded clearance was adjusted to at most 0.15 m per unit of player scale and capped by the controller's step height, while suspended and airborne clearances remain smaller.

Before that final takeoff adjustment, [35 casting checks](after/travel-casts.log), [28 rewind checks](after/travel-rewind.log) and [12 starting-loadout checks](after/travel-loadout.log) passed. The equivalent c05b7db logs for [casting](before/casts.log), [rewinding](before/rewind.log) and [combat](before/travel-w3_combat.log) are retained.

This is source-world coverage. Angled sweeps sample intervals based on player radius with binary refinement at contact. The tests do not prove arbitrary sub-sample edge grazing or moving obstacles crossing entirely between two simulation frames. The marker result checks local geometry and position. It does not assess how easy it is for a player to spot the mark in every camera view.
