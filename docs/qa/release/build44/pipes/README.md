# Glass Pipe routes

## Ride Bell Harbour

Open **Browse Toy Sets → Showcase levels → Glassworks • Bell Harbour**. Press **Tab** to play. Walk through the large turquoise ring at the end of the quay. The linked sections rock as one over the water.

Watch the labels above the first fork. A line joins each label to the real outlet. Gold marks the automatic route. Tap the indicated movement key or use the stick to pick another. A green **Picked** mark confirms the choice. The labels follow the camera, so Jet is usually on the left of the picture even though the maker placed it on the fork’s right socket.

- Hold **Jump** as the fork approaches to rise into the passing bell. The purple courier travels underneath. Release Jump to continue. The bell keeps you up while the courier is directly below.
- Take **+5 coins** to put the courier to sleep. The shutter may close before you arrive. Its jaws and warning light show the cycle. The countdown tells you how long to wait.
- Take **Jet** to trade the shutter for a faster trip through the patrol. Banking the ten coins opens the shutter on the opposite side.
- At the second fork, take the dock to the star pier or turn back around the loop to bank both rewards. Either bank lights the goal. The two lamps at the pier show which banks you visited. Walk through the last two coins into the star.

**The High Road** is still available. It uses the original fork, vertical climb, jet and timed puffer. The new course is appended after the earlier Meadow showcases so numbered links keep their destinations.

## Build a route

1. Place a **Glass Pipe • Dock** on a level patch. The wide ring faces out toward the player. Select the dock and use **Connect a pipe**. Each free ring has its own piece list, direction and Add button.
2. Choose a straight or elbow. Turns work at fine yaw angles as well as quarter turns. Combine an Upturn, Shaft and Crest to change height. Continue from the newly selected piece or choose **Find next open end**. An open socket releases a rider. To receive riders on a named side layer, use an explicit dock close to that layer.
3. A straight or shaft spans 4–24 m between rings. Type fractional metres for a custom length. Existing sections with older out-of-range numbers retain their saved values and original physical limits. The panel also shows actual ring spacing.
4. Leave a gap between two aligned facing rings. **Joins next ring** fits equal lengths across it, including fractional lengths. One undo removes the whole extension. More than 24 sections require deliberately selecting the long fit. The panel shows count and length before the action. One operation stays within the editor’s 2,000-piece drag budget and the level sharing limit. For bigger distances, work in stages.
5. The connected count follows the current component. **Open** means an outlet. **Conflicting** means coincident rings do not form exactly one opposed pair. Shift, rotate or remove the extra section. A loop with an exit can be intentional. Check dock modes if a closed loop has no way out.
6. Use one mover with a rigid group to rock, turn or move a whole ride. **Keep group** adds followers to the selected piece’s group. The builder leaves its mover on the leader. Clear the checkbox for a stationary section next to a moving joint. Pairs are tested at their current positions whenever the network moves.

Rings must be less than 5 mm apart and face nearly opposite directions. That small allowance covers placement rounding in shared levels. A mouth’s wide lip is private. It never becomes an accidental link to another dock. A piece marked **Hidden at start** can reserve an opening until activation. A hidden duplicate leaves an otherwise valid live pair intact. Selecting a hidden piece previews the full assembly. Making a visible piece transparent or visually invisible leaves its gameplay active.

## Give each branch a purpose

| Piece | Maker choices |
| --- | --- |
| Dock | Accept and emit, accept only, or emit only. Set capture speed and exit lift. An entrance-only dock encountered from inside sends the rider back. |
| Fork and Crossroads | Set the preferred socket, decision time and signal override. Add a passing bell and choose a separate courier socket. Switch selects an alternate open socket. A deliberate direction wins. |
| Jet | Set the travel speed from its midpoint onward. A second Jet can slow the rider for a decision. |
| Treasure | Pay once per run. Pulse a channel on every passage to set a latch, wake another route or light a goal. |
| Shutter | Wait for an opening or rebound on contact. Choose period, phase, danger fraction and a safety channel. Crossing an open threshold reserves time to pass the closing jaws. |
| Puffer | An inflated puffer costs a hit and reverses travel. Let it shrink, time a different route or activate its safety channel. |
| Courier | Set speed, turn distance in sections and a sleep channel. A sleeping courier stays attached to its current section. A passing bell above a junction lets a rider wait out an approaching patrol. |

The local mechanism clock affects travel and timed hazards. Reaching a ring can wake a long section even when its middle is farther away than the wake radius. The start delay still applies. Use **Return to dock** with the shown action key if a route repeats, a shutter keeps you waiting, or a mechanism stops. The prompt also appears in the passing bell. Repeated trapping has a fallback after 45 seconds and more than three visits to the same incoming ring.

## Fit and recovery limits

- Dismount and leave possession before boarding. A second controller, checkpoint, teleport or restart takes priority over the pipe. A cinematic can move the parent assembly while the rider waits.
- Leave a clear approach and landing beyond the wide lip. A blocked landing returns the passenger to the inlet. If both landings are obstructed, normal respawn takes over. A section that vanishes drops its rider in place if clear. A wall around it triggers the same return check.
- Pipe skins are scenery along the travel path. They do not make a solid tunnel for walking or a barrier against outside hazards. Oversized characters and overhead parcels can extend through the skin while in transit. The landing check includes the actual body and held item. It cannot guarantee a future path through a moving wall.
- A side-view layer has its own walking plane. Keep the dock’s release point within 1.6 m of the destination plane and closer than half the distance between layers. A wall along this final adjustment can send you back to the dock. A bare open end retains the source layer. An active flip excursion still returns through its original view rules.
- An extreme typed speed can leave very little time to choose. Add a readable decision interval, a slow Jet or a passing bell. Very large fits can be costly to render and save. The 2,000-section boundary was tested as geometry planning only.

See the verification record in this folder for the exact automated runs and remaining coverage.
