# Borrowed gear and Circuit Item Boxes

## Maker guide

Place a **Circuit Item Box** where the player can pass through its floating cube. Set **Respawn (s)** to control the wait between pickups. The borrowed power lasts ten seconds of active play, independently of the box’s respawn time. A clock on an individual prop can change when that prop comes back. It cannot shorten or prolong equipment already granted. Dialogue and shop pauses suspend both.

On foot the box draws an eligible weapon or spell. A second box can offer another item. If it gives the same temporary spell again, its timer starts over. A box cannot refill a weapon the player already holds, take a slot from earned gear, or force a pinned spell out of the hand. If there is no room, the box can still refill a spell user’s missing mana. Otherwise it stays ready.

A player riding a race vehicle with no ordinary loadout gets Turbo, Zap Bolt or Star Dash. Press **Trick** to spend one use. The prompt and race panel follow the vehicle binding. The stock key is F with keyboard and mouse, comma with the arrow-key preset, U with IJKL, or RB on a standard pad.

Temporary equipment is local to the current area. It cannot be dropped, stolen or saved for a return trip. A permanent pickup of the same kind replaces the temporary copy. A real dropped weapon still carries its own tuning and remaining rounds. A hero who supplies the same weapon can keep using it when the box timer ends. Removing the last temporary owner returns the earlier selection if available. A lock defers removal until unlock.

## Verification

| Run | Result | Scope |
| --- | --- | --- |
| [Equipment ownership](owners.txt) | 18/18 | All 278 equipment records. Includes receipt identity, nested owners, partial drops, theft recovery, moving between areas, hero swaps, restart and an equip listener that claims the item immediately. |
| [Before](before.txt) | 8/24 | The following world probes on the integrated equipment and spell APIs at `ee69a5a`, before correcting the Circuit timers and prompt. |
| [After](after.txt) | 24/24 | Same probes on this revision. Includes exact expiry at 20, 30, 60 and 120 Hz, overlap, pause, local prop time, a removed race gate and both removed boxes, and actual Race Kart 2 controls across three keyboard schemes, a remap and a simulated pad. |

Removing a start gate previously discarded the active list, leaving both gifts permanent for that visit. Each box and gate also advanced the list with its own time step. That could freeze timers, advance them during dialogue, or miss exact expiry by one frame. The world now owns a single pausable clock. Its entries follow the actual gear receipt or spell card. Claiming a permanent item clears its timer without an incorrect expiry message.

The tests run the regular game simulation in Node. They fix the random draw to isolate each case and issue keys through the input service. They do not render the race board or use a physical controller. The equipment suite calls the release closures directly. The box suite advances the world clock, keeps the player standing inside a box through respawn and also calls the box contact method directly for timed overlaps. The mounted cases spend Turbo uses and check the prompt. They do not measure vehicle acceleration or race balance.

The associated integration pass on `ee69a5a` plus these clock and prompt changes passed the 14 primer and card cases, 14 equipment cases, 20 recovery cases, eight first-person routes, 87 combat checks and the 1,080-module source import check. The separate hero-start suite passed eight of nine. Clover’s bar spell stayed at rank one on receiving a permanent copy while she held her temporary kit. That conflict was sent to the spell system owner. Its regression test remains in place.

Run in the source directory with the normal test dependencies installed.

```sh
node dev/qa/timedGear46.mjs
node dev/qa/itemBoxes46.mjs
node dev/qa/spell46/loans.mjs
node dev/qa/gear46.mjs
node dev/qa/gearLoan46.mjs
node dev/qa/gearStart46.mjs
node dev/qa/fps46_travel.mjs
node dev/qa/fps46_combat.mjs
node dev/qa/w3_chunks.mjs --no-dist
```
