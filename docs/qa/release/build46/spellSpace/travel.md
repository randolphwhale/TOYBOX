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

## Two-way exchanges

Run `node dev/qa/spell46/trades.mjs`. On [4a0815e](before/trades.log) 43 of the 46 checks failed, including event ordering on otherwise successful exchanges. An observer could see Pip arrive while the other actor was still in the same place. Both spells also accepted sealed landings and a sleeping crate could remain asleep at its new position.

Trade and Swap Places now test both bodies against their new floors and ceilings before either moves. The target moves before the player's teleport event so the callback sees both at their destinations. Ordinary props keep their upright physics. Local props and enemies keep the sampled field at the destination. A rejected exchange leaves the bodies, resting state and teleport event count alone. The two arrivals are installed after the old simulation frame has returned its vectors to the scene.

[All 46 cases](after/trades.log) passed. The six native KeyF exchanges cover upright, ceiling and side gravity. Controlled casts also check blocked headroom at each end, heavy props, waking crates and two-way transfers between ordinary ground and a wall. The cross-field cases use both direct and local player callbacks. Swap Places now exchanges actual foot positions, omitting its previous hardcoded 0.10 m hover. Its upward stun kick on non-Gloom targets is preserved and measured along the receiving surface normal. Three physics ticks produced 0.1125 m lift for a crate in either direction.
