# Polygon Studio · Build 41

## Try Mothlight Lane

Import [Mothlight Lane](mothlight-lane.level.toybox) in Toybox and choose **Play now**. Hold W to follow the coin trail. Jump with Space just under the arch to clear the gap. Jump again after the pair of lanterns to reach the star.

Open the level in the editor to take it apart. The blue step has a custom pivot and a solid cylinder. The arch has no collider, so you can run straight through. The three lamps share one drawing. Two placements change the glass colour. Both moths bob in place.

[See the opening](in-play.png) · [First jump](jump.png) · [See the moth in the workshop](moth.png) · [See a stretched collision shape](placed-oval.png) · [Test notes](verification.md)

## Make a prop

1. Place **Custom Decor**, select the piece and open **Polygon Studio…**. You can start from the Sunwheel, choose a thumbnail under **Designs** or use **New drawing**. The latter keeps your previous draft one Undo away.
2. Click to draw. Click the first corner again to close the outline. Drag a dot to move it, click an edge to add a dot, or right-click a dot to remove it. Drag a face to move a layer. Use the layer menu for faces hidden behind other layers.
3. Set the depth and front/back position of each layer. Paint from the palette, a custom colour or the colours already in the drawing. Try **Glow** for the lamp window, **Alloy** for metalwork and **Enamel** for painted trim. Glow brightens the surface without casting light on scenery.
4. Expand **Arrange & name layer** for precise rotation steps, scaling, names and ordering. Later layers win ties between coplanar surfaces. Use **Front / back** to actually separate them in space.
5. Set **Pivot** where the part sits, hangs or turns. Drag the cross or enter X, Y and Z. The anchor stays at the placement's position. Changing it moves both the art and its collider. **Base** rests the model on the ground. **Centre** suits a pinwheel.
6. Choose **Collision**. New drawings let the player pass through. **Fit to drawing** encloses the current model in a box or a round cylinder. Run Fit again after changing the drawing. Trim the width, height, position or diameter manually for more forgiving gameplay.
7. Orbit the preview by dragging, or select a fixed view. **At scale** shows the current placement with its colours, scale, facing and collision. Toggle to **Original** for the reusable drawing. The 2D sheet and number fields always use drawing metres.
8. Choose the save mode before **Apply changes**. **Cancel** discards the draft, including pending shelf removals. Within the workshop, Undo and Redo cover the last 60 editing steps. Back in the editor, Undo reverses the level edit as one action. The browser shelf has its own saved copy.

### Controls

| Action | Input |
| --- | --- |
| Pan or zoom the drawing | Middle-drag or choose Pan grid. Scroll or press + / −. |
| Frame | F or Fit. All shows the full 16 m sheet. |
| Pick corners | [ / ] or the point menu |
| Move the cursor, corner, layer or pivot | Arrow keys in the grid. Hold Shift for 1 cm steps. |
| Draw with keys | Enter adds a point. Shift+Enter finishes. Delete removes the current point. |
| Turn or zoom the preview | Arrow keys or + / − in the 3D pane |
| Undo and redo | Ctrl or Cmd with Z, Shift+Z, or Y |

### Reuse and share

**Place another** and Alt+click preserve the drawing, placement colours, facing and scale. **Place unlinked** strips the design ID. It keeps the appearance while leaving unrelated placement properties like group membership, triggers and hidden state behind.

Press **L** after sampling a drawing to repeat it along a line. Its facing sets the turn relative to the line. **Follow ground** finds the surface under each rotated drawing. Turn it off to keep the line at the exact heights you marked.

Press **K** for Scatter. Each mix has room for one Custom Decor design, alongside other kinds of parts. Alt+click another drawing to replace this entry. Turn off **Random turn** and set **Size jitter** to zero to keep the original facing and dimensions. Tight bends, off-centre pivots and narrow scenery may need more spacing.

**Designs** has six examples, named drawings used in the level and a searchable shelf for this browser. **Copy** and imported files default to a fresh design ID on Apply. **Link** joins an existing design. **Update all** uses matching IDs in every area of this level, even when two areas use the same placement ID. Each placement keeps its transform, motion and appearance overrides. On a real surface, placement rests the drawing’s base on the surface. On an empty build layer, the pivot snaps to the layer. Shared edits are opt-in. Use an independent copy to preserve the other placements. A stale shelf entry that differs from the level offers Copy.

The shelf uses browser storage and can be unavailable or full. **Export design** writes a standalone `.toybox.json` file. Full level and game exports embed all the drawings, including layers, colours, finishes, pivot and collision. They can be played without a shelf. Existing `toybox-decor-1` files, unconfigured Sunwheels, matte layers and round cylinders remain supported. Older builds cannot interpret the new pivot, finishes or stretched cylinder.

### Limits and recovery

- One to 24 layers, each with 3 to 64 corners. Keep edges at least 1 cm long. Each face needs more than 10 cm² of area, with no self-intersections or touching edges.
- Coordinates, pivot and collider position range from −8 to 8 m. Layer centres can sit from −4 to 4 m in depth. Layer thickness ranges from 0.04 to 6 m. Box dimensions and cylinder diameter or height range from 0.1 to 24 m. Standalone drawing imports are limited to 512 KiB.
- Each design has at most one proxy. A box or cylinder fills gaps, including archways. Keep the arch permeable and use separate solid supports when necessary. A round cylinder uses the larger of the horizontal placement scales. **Stretch with X and Z** follows both scales using a 48-sided oval. A dashed disabled proxy identifies false terrain or a piece that starts hidden. Invisible solid pieces still collide.
- A malformed file leaves the draft intact and reports the problem. A damaged level keeps usable layers and disables unsafe collision. If no valid outline remains, look for the amber repair sign. Cancel preserves the original level data. Save a separate backup before replacing damaged artwork.
- The workshop shows a static pose. Test motion, tilt, reveal logic and contacts in the level before publishing. At very unequal scales, use a fixed view and zoom to examine a thin edge.
