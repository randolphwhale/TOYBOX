# Editor UX — the editor revolution (Wave B design)

Scope: the level editor and the game editor (`src/editor/*`, new `src/editor/tools/*`, `src/editor/panels/*`, `src/editor/game/*`).
Companion doc: `rules_vocab.md` (rule cards, Wire tool defaults, 30 recipes).
Priorities: **P1** must ship in Wave 2, **P2** should, **P3** nice.
Depends on Wave 0/1 cores named per section (motion 3.1, rules 3.2, behaviours 3.3, water 3.4, terrain 3.5, game layer 3.7, camera 3.8 of PLAN3.md).

Contents: 1 Audit · 2 Principles · 3 Shell · 4 Motion · 5 Terrain · 6 Water · 7 Volumes · 8 Enemy behaviour · 9 Groups, layers, lock, hide · 10 Transform upgrades · 11 Unified limits · 12 Game editor · 13 Dialogue editor · 14 Cutscene editor · 15 Templates · 16 Onboarding · 17 Playtest loop · 18 Shortcuts · 19 Data mapping · 20 Click budgets (acceptance) · 21 Open decisions

---

## 1. Audit: what the editor is today (read from code)

4,709 lines in 20 files. It is a competent *part placer* and nothing more: no motion authoring, no logic authoring beyond channel letters, no shaping, no organisation, no game layer.

### 1.1 What exists

| Area | File | What it actually does |
|---|---|---|
| Tools | `Editor.js` `TOOLS` | Six: select, place, paint, path, scatter, erase. "Path" is a **stamp-copies-along-a-curve brush** (`Brushes.js`), not motion. |
| Placement | `Editor.js` `computePlacement` | Good: rests on surfaces and slopes, sticks to side faces, falls back to a build layer. Row drag and area paint. |
| Transform | `Editor.js` `tcChange` | three.js TransformControls on a proxy. Move and yaw-rotate work on multi-selection. Scale does not. |
| Props | `PropsPanel.js` | Auto-generated from `def.props`: number, bool, select, color, vec3, channel, parttype, text. Multi-edit only for props shared by key and type. |
| Level settings | `LevelSettings.js` | Shown when nothing is selected: name, sky, gravity, fall limit, time limit, music on/off, hero, starting gear, 8 goal types, weather, mutators, hostility. |
| Reuse | `templates.js`, `stamps_builtin.js`, `Buddy.js`, `buddy_recipes.js` | 7 templates, 27 built-in stamps, up to 60 user stamps, 18 Build Buddy recipes × 14 franchise role tables. |
| Browse | `Palette.js`, `Worlds.js` | Category tabs, search, favourites, recents (10), franchise filter, token locks, Field Guide. |
| Files | `Storage.js`, `EditorUI.js` | Autosave (2 s), named slots, share code (200 kB cap), JSON. One level at a time. |
| Undo | `History.js` | 200 deep; commands for add, remove, patch parts, replace level, settings. |
| Extras | `Minimap.js`, ctx bar, hover tag, eyedropper (Alt+click), Test from here (Shift+P) | Solid quality-of-life already. Keep all of it. |

### 1.2 Where it is shallow, wrong or arbitrary

| # | Finding | Evidence |
|---|---|---|
| A1 | **Motion is typed, not drawn.** A moving platform's route is a `vec3` "Travel offset" typed into three number boxes; A-to-B only; the route is visible only while selected. Nothing else can move. | `contraptions.js:112` `pathProps`; `PropsPanel.js` vec3 control |
| A2 | **Logic is eight letters.** 44 props of `type:'channel'` and ~22 `logic_*` gadgets all share channels A–H. No wires drawn, no list of what is linked, no counting ("all 6 coins"), no appear/vanish. The category tip literally says "wire them up with channel letters". | `constants.js:22`; `EditorUI.js` `CAT_TIPS.logic` |
| A3 | **Scale limits disagree and scale is single-part only.** Gizmo clamps 0.25–50, panel slider 0.25–8, so a part scaled to 20 with the gizmo snaps to 8 the moment its slider is touched. `updateGizmo` silently falls back to Move when 2+ parts are selected. | `Editor.js:232`, `:190`; `PropsPanel.js:133` |
| A4 | **Scaling is always about the centre.** To lengthen a floor toward one side you scale, then move, then re-snap. No face handles. | `tcChange` scale branch |
| A5 | **Rotation is yaw only**, stored as `rot` (90° steps) plus `yaw` clamped to ±45° in the panel. No tilt. | `PropsPanel.js` "Turn" row |
| A6 | **Hidden caps everywhere.** Row drag 24 cells, area 10×10, path brush 240 parts and spacing 0.5–12, scatter radius 1–10 and 8 per dab and 8 kinds, build layer −20..80 m, fall limit −100..−5, time limit ≤600 s, stamps 60, recents 10. None are explained when hit. | `cellsBetween`, `Brushes.js` `MAX_PATH`, `setLayer`, `LevelSettings.js` |
| A7 | **No organisation.** No groups, layers, lock, hide, isolate or outliner. The only "group" is a stamp, which is a copy, not a link. Marquee picks by projected centre point and selects through walls. | `onUp` marquee branch |
| A8 | **No shaping.** Terrain is whatever fixed part the palette offers. Water is one stretched box. | `parts/land*.js`, `parts/water.js` |
| A9 | **No game layer.** One level in memory. "Worlds" in the UI means *franchises*. The title screen is hard-coded (`TitleScreen.js`, the six letters of the logo are a constant). No hub, unlocks or save slots a maker can design. | `TitleScreen.js:14`, `Worlds.js` |
| A10 | **Dialogue is a one-line text box** using `|` and `{Label>A>Reply}` micro-syntax. Cutscenes are `camera_mark` + `cutscene_trigger` parts with no timeline. | `systems/npc.js:10` |
| A11 | **Top bar is a row of about 20 controls** of equal weight (New, Save, Load, Showcase, Buddy, Stickers, Share, Help…). Nothing tells a beginner which three matter. | `buildTopbar` |
| A12 | **Onboarding is one static four-step card** plus an empty-level arrow. It teaches "place a part, press Play" and stops. Help still lists a Tablet section. | `showCoach`, `openHelp` |
| A13 | **Phone and touch code is still woven through** (dock, sheets, `touchDown`, pinch, `phoneAfterPick`). Wave 0A deletes it; nothing below may reintroduce a narrow-screen layout. | `buildPhoneDock`, `Editor.js` touch block |
| A14 | **Undo cannot see level-wide data.** `History` snapshots `{id,type,pos,rot,yaw,scale,props}` only. Rules, dialogues, layers and game data need their own commands or they will not undo. | `History.js:2` |
| A15 | **Clipboard is in-memory, per page.** No paste between levels of a game. Duplicate always offsets on +X. | `copy`, `duplicate` |
| A16 | **Enemy settings are generic props.** No picture of where an enemy will walk. | `PropsPanel.js` |

---

## 2. Principles (every flow below is judged against these)

1. **Draw it where it happens.** Paths, zones, water and wires are made in the 3D view with the mouse. Number boxes exist only to refine.
2. **Select, then one button.** Every power feature is reachable from the selection's floating bar in one click: Move it, Wire it, Group, Behaviour, Hide.
3. **Sensible default first, options after.** The first click produces something that already works in play. Options appear on the thing just made.
4. **See it run without leaving the editor.** A Preview clock animates movers, clockwork enemies and water in place. Play is for feel, not for checking timing.
5. **One path editor.** Motion paths, ribbons, water tubes, patrols, camera rails and cutscene actor moves all use the same node widget. Learn it once.
6. **Sentences, not schemas.** Logic reads as "When … then …". Names are words ("Bridge coins"), never ids or letters.
7. **Budgets, not caps.** Nothing is silently clamped. A meter shows cost; the editor warns, then explains, and only stops at a real engine limit.
8. **Everything undoes, including rules, groups, game map edits and sculpt strokes.** One gesture = one undo step.
9. **Two input styles, laptop only.** Every action has a mouse route and a key; nothing depends on a middle button or numpad. Trackpad: two-finger scroll zooms, Alt+drag orbits (in addition to right-drag).

---

## 3. Shell

### 3.1 Layout (P1)

```
+--------------------------------------------------------------------------------------+
| [Game: Sky Garden v] > [Level: Pond Hop v]   Undo Redo   | Level | Game | Story |    [Preview >] [Test here] [PLAY] |
+----+--------------+-----------------------------------------------------+------------+
| T  |  Palette     |                                                     | Inspector  |
| o  |  search      |                3D view                              | tabs:      |
| o  |  Shapes      |      (floating bar above the selection)             | Part       |
| l  |  Parts       |                                                     | Motion     |
| s  |  Stamps      |                                                     | Behaviour  |
|    |  Recipes     |                                                     | Rules      |
+----+--------------+-----------------------------------------------------+------------+
| Outliner (collapsible)  | hint line                       | Budget meter | Autosaved  |
+--------------------------------------------------------------------------------------+
```

| Region | Change from today |
|---|---|
| Top bar | Three zones. Left: breadcrumb (game ▸ level), each a dropdown. Middle: **mode switch Level / Game / Story**. Right: Preview, Test here, Play. Everything else (New, Open, Save as, Share, Showcase, Stickers, Help, Settings) moves into a single **Menu** button at far left and the command palette. About 20 controls become 8. |
| Tool rail | Vertical, left edge, icon + key letter. Replaces the tool group in the top bar. Tools are registered in `src/editor/tools/registry.js` (Wave 0A). |
| Palette | Gains three shelves above the category tabs: **Shapes** (section 5.1), **Stamps**, **Recipes** (rule recipes, see rules_vocab §8). |
| Inspector | Right panel becomes tabbed (`src/editor/panels/registry.js`): **Part** (today's panel), **Motion**, **Behaviour** (enemies and NPCs only), **Rules** (rules touching the selection; whole list when nothing selected). Level settings moves to the Level dropdown in the breadcrumb and stays the no-selection view of the Part tab. |
| Floating bar | Adds **Move it**, **Wire**, **Group**, **Hide**, **Lock**; "More" overflow. Icons only, tooltips with keys. |
| Outliner | New, bottom-left drawer, collapsed by default (section 9.4). |
| Status bar | Adds the **Budget meter** (section 11.2). |

### 3.2 Tool rail

| Key | Tool | Sub-modes (number keys 1–9 while the tool is active) | P |
|---|---|---|---|
| V | Select | Move / Rotate / Size gizmo (1 2 3, as today) | P1 |
| B | Place | — | P1 |
| N | Paint | Row / Area / Fill box (3D) | P1 |
| L | Line brush | (today's "Path" brush, renamed so "path" always means motion) | P1 |
| K | Scatter | — | P1 |
| X | Erase | — | P1 |
| M | **Motion** | Path, Back-and-forth, Orbit, Spin, Bob, Swing, Wave | P1 |
| C | **Wire** (connect) | — (see rules_vocab §5) | P1 |
| T | **Terrain** | Draw land, Sculpt, Ribbon, Push/pull | P1 |
| U | **Water** | Pool, Fill, Box, Blob, Tube, Sea, Current, Waterfall | P1 |
| O | **Volume** (zone) | Trigger, Territory, Camera, Hazard, Wind, Gravity, Ambience, Encounter | P1 |
| J | **Jump ruler** | (section 17.3) | P2 |

W A S D stay camera pan, so no tool uses those letters.

### 3.3 Command palette (P1)

`Ctrl+K` or `/` opens a search box over the view. It searches **tools, actions, parts, levels of the game, groups, rules and help topics** in one list. Typing "move" offers the Motion tool; "coins" offers the Coin part, the group "Bridge coins" and the rule that uses it. Enter runs or selects. This is the escape hatch for discoverability and replaces hunting through menus.

### 3.4 Preview clock (P1, needs deterministic `ctx.time` from 3.1/3.3)

A **Preview** toggle (key `Space` when nothing is being dragged; pan moves to Alt+drag / middle-drag / Shift+right-drag) runs motion, clockwork enemy behaviours, water wobble and timers in the editor without entering play.

| Control | Effect |
|---|---|
| Play / pause | Runs or freezes level time |
| Scrub bar (0 to the longest loop, min 10 s) | Drag to any moment; everything is deterministic so scrubbing is exact |
| Speed ×0.25 / ×1 / ×4 | For inspecting tight timing or long cycles |
| Reset (Home) | Back to t = 0 |
| Beat grid toggle | Shows ticks at the level BPM; movers' periods can snap to beats |

Editing while previewing is allowed; a moved part returns to its rest pose for the drag, then resumes.

---

## 4. Motion tool — anything follows any path (P1; needs 3.1 Motion)

### 4.1 Concept

Motion is a property of **any part** (`props.$motion`), not a kind of part. Coins, enemies, platforms, spikes, water blobs, lights, signs, checkpoints, camera volumes, whole groups. Seven kinds, all with a live handle in the view.

| Kind | Handle in the view | Default on first click | Typical use |
|---|---|---|---|
| Path | Nodes and curve | — (you draw it) | Platforms, saw blades, coin trains, patrols |
| Back-and-forth (`line`) | One end handle | 6 m forward, ping-pong, 3 m/s | The classic moving platform |
| Orbit | Centre pin and radius ring | Radius 4 m around a point 4 m ahead, 6 s per lap | Fire bars, planets, water blobs |
| Spin | Arc arrow | 4 s per turn on Y | Rotating bars, fans, wheels |
| Bob | Double arrow | ±0.5 m, 2 s | Floating coins, buoys |
| Swing | Pivot pin above | 45° each side, 3 s | Pendulums, swinging axes, ropes |
| Wave | Arrow and wavelength bar | Sine 1 m amplitude along a 6 m line | Flying fish, drifting clouds |

### 4.2 Flows (fewest clicks)

**F1 — Make a platform go back and forth: 2 actions.**
1. Select the platform. 
2. Press `M`, then **drag from the platform to where it should go**. Release.
   Result: ping-pong motion, a ghost of the platform at the far end, and the Preview clock starts so it is already moving.

**F2 — Make anything follow a drawn path: 1 + n actions.**
1. Select the part, press `M`.
2. Click each point in the world (clicks land on surfaces, hovering 0.5 m above them for items, on the ground for walkers). 
3. `Enter` (or double-click the last point; click the first node to close the loop).

**F3 — Add a preset motion: 2 clicks.** Select, click **Move it** on the floating bar, click a preset card (Orbit, Spin, Bob, Swing, Wave). Its handle appears; drag to adjust.

**F4 — Put six coins on one loop, evenly spaced: 3 actions.**
1. Draw the loop once on one coin (F2).
2. Box-select all six coins.
3. `M` then click the existing path. The Motion tab offers **Share this path** (default) with **Spread evenly** on. 
   Result: a named track ("Track 1", a `path_track`), six followers, phases 0, 1/6, 2/6…

**F5 — Draw a track first, then drop riders on it: place + drag.** Motion tool with nothing selected draws a free-standing track. Dragging any part from the palette onto a track attaches it (the track glows as a drop target). The track's inspector has **Riders: N, spread evenly**.

**F6 — Stagger a row: 2 actions.** Select several parts that have (or are given) the same motion, drag the **Stagger** slider in the Motion tab: phases fan out left to right in selection order. This is the single control that turns five identical bobbing platforms into a wave.

**F7 — Start on a condition: 1 click.** Motion tab, **Starts**: Always (default) / When stepped on / When a rule says / On signal. Choosing "When a rule says" offers **Make the rule now**, which opens a card pre-filled with "… then start [this part] moving".

**F8 — Edit later.** Click any part that moves: its path is drawn (it is always drawn faintly when the Paths layer eye is on). Click a node to select it.

### 4.3 The path widget (shared by motion, ribbons, tubes, patrols, rails)

| Gesture | Result |
|---|---|
| Drag a node | Move on the ground plane of that node; snaps to grid and to surfaces |
| Shift+drag a node (or drag its vertical stalk) | Change height only; a drop line to the ground shows the height |
| Click a segment | Insert a node there |
| `Delete` on a node | Remove it |
| Double-click a node | Toggle that corner sharp / smooth |
| Drag the ghost part along the curve | Sets **phase** (where it is at t = 0) |
| Click a node, node bubble | Wait here (s) · Speed here (×) · Send signal (fires a rule trigger `moverArrived` with this node's name) · Ease in/out |
| `R` with the path selected | Reverse direction |
| Curve style chips | Straight · Smooth · Rounded corners (`line` / `smooth` / `round`) |
| Right-click path | Close/open loop · Convert to shared track · Copy path · Paste path · Flatten to this height · Drop to ground |

**Time beads:** in Preview, beads are drawn along the path at one per 0.5 s of travel. Close beads = slow, wide beads = fast. Timing is readable at a glance, which is what obstacle-course design needs.

### 4.4 Motion tab (inspector)

| Row | Control | Notes |
|---|---|---|
| Kind | Seven icon cards | Switching keeps what it can (path → back-and-forth keeps first and last node) |
| Speed **or** Lap time | Toggle between "3 m/s" and "takes 4 s" | Lap time is what makers think in when syncing; store whichever was set |
| Sync to… | Eyedropper: click another mover | Copies its lap time; optional ×½, ×2 |
| Snap to beat | Toggle | Lap time rounds to beats of the level BPM |
| When it reaches the end | Go back (ping-pong) · Loop · Stop · Wait for a signal | `pingpong / loop / once / onSignal` |
| Starts | Always · When stepped on · When a rule says · On signal | F7 |
| Start delay / Phase | Sliders, or drag the ghost | |
| Facing | Keep · Face along the path · Bank into turns | `keep / follow / bank` |
| Carries riders | On by default for anything solid | |
| Walks on the ground | Shown for enemies and NPCs | Uses `rail:'ground'`; path is drawn as footprints |
| Move as one piece | Shown for groups | Rigid group motion around the group pivot vs each part separately |
| Stagger | Slider, multi-selection only | F6 |

### 4.5 Guard rails

| Check | Feedback |
|---|---|
| Path passes through solid terrain | Segment drawn red; tip "This will push through the wall. Fine for saws, not for platforms." |
| Solid mover speed > 14 m/s | Amber badge "Faster than the hero can ride" |
| Mover carries the hero below the fall limit | Amber badge with "Lower the fall limit" one-click fix |
| `once` path with no trigger and "Starts: Always" | Hint: "It will move once at the start and stop." |
| Legacy `moving_platform` offset/speed/mode props | Shown through the same handles (adapter in 3.1); editing writes `$motion` and clears the old props |

### 4.6 Motion stamps (P2)

Ready-made, placed like stamps, fully editable afterwards: Ferris wheel (8 platforms on one orbit), Conveyor of coins, Saw corridor, Pendulum row (staggered), Elevator pair (counter-phase), Figure-eight track, Blob chain (section 6), Patrol square.

---

## 5. Terrain tools (P1 core; needs 3.5 Terrain)

### 5.1 Shapes shelf: shape × style (P1)

The ~60 universal shapes from `src/terrain/shapes.js` appear as one **Shapes** shelf, independent of franchise. A **Style** chip row above it picks the look (Meadow grass, Frost ice, Volt metal…). Any shape in any style: 60 tiles, not 60 × 16.

| Flow | Steps |
|---|---|
| Place a 30° slope in ice style | Click Style "Frost" (sticky until changed) → click the slope tile → click in the world. Second and later shapes: 2 clicks. |
| Restyle built terrain | Select terrain (any amount) → floating bar **Style** → pick. 3 clicks to re-skin a whole level. |
| Swap a shape, keep size and place | Select → **Shape** on the floating bar → pick. Turns a block into a slope of the same footprint. |

Shelf groups: Blocks · Slopes (15/30/45/60) · Corners (inner/outer ramps) · Rounds (cone, dome, bowl, torus, cylinder) · Passages (arch, tunnel, walk-in pipe) · Walls (curved wall, cliff, overhang) · Climbs (spiral stair, spiral ramp, loop) · Tiles (hex, prism).

### 5.2 Push/pull face handles (P1)

When one scalable terrain part is selected with the Size gizmo (`3`), six **face arrows** replace the centre-scale handles. Dragging a face moves only that face; the opposite face stays put. Snaps to the grid.

| Gesture | Result |
|---|---|
| Drag a face arrow | Resize from that side (fixes A4) |
| Alt+drag a face arrow | **Extrude**: a new part of the same type and style grows from that face (one undo step) |
| Double-click a face arrow | Extend until it touches the next solid part in that direction ("fill the gap") |
| Drag a corner dot | Uniform scale |
| Parametric parts (spiral, arch, loop) | Extra coloured handles for their own numbers: turns, radius, rise, span. Dragging the spiral's top handle upward adds turns. |

Multi-selection keeps the box handles of section 10.1.

### 5.3 Draw land — `terrain_poly` (P1)

Any outline, pulled up into a platform, island or cliff.

**Flow: 4 actions for any island.**
1. `T` (Draw land is the default sub-mode).
2. Click the outline points on the ground or on existing terrain. Drag instead of click for a quick rectangle; hold Shift while dragging for a circle.
3. `Enter` or click the first point.
4. Drag the **height arrow** that appears in the middle (starts at 1 m; down makes a pit wall).

| Option (inspector, live) | Values | Default |
|---|---|---|
| Style | Any terrain style | Last used |
| Corners | Sharp · Rounded (radius) | Sharp |
| Top edge | Flat · Bevel · Rounded lip · Overhang | Bevel |
| Sides | Straight · Sloped in · Sloped out (angle) | Straight |
| Top surface | Same as style · Grass · Sand · Ice · Mud · Bouncy · Sticky · Hot (section 5.6) | Style |
| Hollow | Off · Walls only (thickness) | Off |
| Edit outline | Re-opens the points with the path widget | — |

`Ctrl+click` an edge of a selected poly inserts a point. Polys accept motion, rules and groups like any part.

### 5.4 Sculpt — `terrain_patch` (P1 brushes; P2 auto-stitch)

Rolling ground, hills, valleys, ramps with no seams.

**Flow: 3 actions to a hill.**
1. `T` then `2` (Sculpt).
2. Drag a rectangle on the ground to lay a patch (or click existing flat terrain and choose **Make sculptable**: the top face is replaced by a patch of the same size and style).
3. Drag with the brush.

| Brush (key) | Drag does | Platformer use |
|---|---|---|
| Raise (1) / Lower (2) | Pushes height by Strength per second | Hills, pits |
| Smooth (3) | Averages neighbours | Rounding off |
| Flatten (4) | Sets everything under the brush to the height first clicked | Plateaus, landing spots |
| **Ramp (5)** | Drag from A to B: a straight slope between the two heights, brush-width wide | Guaranteed walkable ramps |
| Terrace (6) | Quantises to 0.5 m steps | Stair-step cliffs, chunky style |
| Paint (7) | Paints the top surface type | Ice patches, mud, sand |
| Noise (8) | Seeded gentle bumps | Natural ground |

| Brush setting | Control | Range (soft) |
|---|---|---|
| Size | `[` `]` or Alt+wheel | 0.5–20 m |
| Strength | `-` `=` | 0.1–4 m/s |
| Falloff | Sharp · Round · Soft | Round |
| Steepness guard | Toggle: never exceed the walkable slope | On |
| Mirror | Off · X · Z · Both | Off |

The cursor shows the brush ring draped on the surface, and slopes too steep to walk are tinted red while the Sculpt tool is active. One stroke = one undo step. Patches are ≤64×64 cells each; brushing past an edge **adds a neighbouring patch automatically and keeps the seam welded** (P2), so the limit is never met by the maker.

### 5.5 Ribbon — `terrain_ribbon` (P1; basis of kart tracks)

A cross-section swept along a path: roads, bridges, walls, fences, rails, half-pipes, tubes, slides, river beds.

**Flow: 2 + n actions.**
1. `T` then `3`, pick a profile card (Road is the default).
2. Click the points (same path widget as motion). 
3. `Enter`.

| Profile | Cross-section | Notes |
|---|---|---|
| Road | Flat with kerbs | Width 2–40 m |
| Bridge | Flat, railings, auto supports | Supports drop to the ground at a set spacing |
| Wall | Tall, thin, walkable top | Height handle |
| Fence / Rail | Repeating posts (uses `kit.repeatAlong`) | Grind rail option for volt |
| Half-pipe | U | Radius handle |
| Tube | Closed pipe, walk-in | Pairs with the Water tube |
| Slide | Banked chute, slippery surface | Auto-bank |
| Trench / River bed | Sunken U | Fill with water in one click (section 6) |
| Track | Kart road with start grid, see `kart.md` | Checkpoints auto-laid |

Per-node handles (drag in the view): **Width** (side dots), **Bank** (arc at the node), **Roll** (full twist, for corkscrews), **Height** (stalk). Node bubble adds: Gap here (a jump), Fork (start a branch), Stamp a **Loop** or **Corkscrew** (inserts the nodes for a clean one).
Ribbon inspector: Closed loop · Auto-bank into turns (0–100%) · Supports (none / pillars / fill to ground) · Surface type · Lanes painted · **Use as a track** (exposes the centre line as a `path_track`, so anything, including coins and enemies, can ride the road).

### 5.6 Surface types (P2)

A top-surface setting on polys, patches, ribbons and blocks that **changes how the hero moves**, shown as a tint in the editor and a material in play.

| Surface | Effect in play |
|---|---|
| Grip (default) | Normal |
| Ice | Low friction, long slides |
| Mud | 60% run speed, no long jump |
| Sand | Sinks 0.2 m, slow turn |
| Bouncy | Every landing bounces to 1.5× jump height |
| Sticky | No sliding on slopes up to 60°, lets the hero climb steep ramps |
| Hot | Hurts after 1 s of standing; hop to cross |
| Conveyor | Moves the hero in a set direction (arrow handle) |
| Crumbly | Falls 0.6 s after first touch, returns after 4 s |

### 5.7 Smaller terrain helpers

| Helper | Flow | P |
|---|---|---|
| Fill box (Paint sub-mode 3) | Drag a rectangle, then drag up: fills the 3D box with the picked block as **one scaled part**, not hundreds | P1 |
| Stairs between | Select two platforms → floating bar **Join** → Stairs / Ramp / Bridge / Ladder | P2 |
| Cut a hole | Draw land in **Hole** mode on a poly or patch | P3 |
| Tilt | Parts flagged `tiltable` get a pitch/roll ring on the Rotate gizmo | P3 |

---

## 6. Water brush — unlimited, shaped, floating, moving (P1; needs 3.4 Water)

### 6.1 Sub-modes

| Key | Mode | Gesture | Makes | Default |
|---|---|---|---|---|
| 1 | **Pool** | Click an outline, Enter, drag the depth arrow | `water_poly` | Surface at the outline height, 3 m deep |
| 2 | **Fill** | Click inside any basin (a pit, bowl, trench, sculpted valley) | `water_poly` fitted to the basin's rim at the clicked height | Fills to 0.25 m below the lowest rim |
| 3 | Box | Drag footprint, drag up | `water` box | No size cap |
| 4 | **Blob** | Click in the air, drag outward for radius | `water_blob` | Radius 3 m, floats where clicked (uses the build layer height) |
| 5 | **Tube** | Click path points, Enter | `water_tube` | Radius 2 m |
| 6 | Sea | One click anywhere | `water_sea` at the clicked height | Level-wide |
| 7 | Current | Drag an arrow inside any water | `current` | 4 m/s, as wide as the drag is long ÷ 3 |
| 8 | Waterfall | Drag from a top edge downward | `waterfall` + splash pool hint | Width 3 m |
| 9 | Extras | Click | Whirlpool, bubble stream, geyser | — |

### 6.2 Flows

**W1 — A lake of any shape: 4 actions.** `U`, click the outline, `Enter`, drag depth.

**W2 — Flood a pit you already built: 2 actions.** `U` `2`, click in the pit. A horizontal **level handle** (a blue plane edge with an arrow) stays selected: drag it up or down to set the water line.

**W3 — A floating ball of water: 2 actions.** `U` `4`, click-drag in the air.

**W4 — A floating ball of water that moves: 4 actions.** W3, then `M` and drag (back-and-forth) or pick Orbit. The hero is carried while inside (water `vel` from the mover).

**W5 — A chain of blobs to leap between: 3 actions.** Place one blob (W3); with it selected press `M` and draw a loop; in the Motion tab set **Riders 5, spread evenly**. Five blobs circle the track.

**W6 — A water slide through the air: 2 + n actions.** `U` `5`, click points up and over, `Enter`. Add a Current along it with **Flow along tube** (one toggle on the tube's inspector).

**W7 — A whole underwater level: 2 actions.** `U` `6`, click at the height the surface should be. Everything below is underwater. Level settings shows **Air meter: Off / On (seconds)**.

**W8 — Water that rises and drains on cue: 3 actions.** Select any water, floating bar **Levels**: drag out named level marks (Low, High; add more). Then wire a switch to the water: the Wire default is "set water to High" (rules_vocab §5).

### 6.3 Water inspector

| Row | Values | Default |
|---|---|---|
| Swim style | Pool (surface, gravity) · Free (no gravity, swim any way) | Pool for pool/box/sea, Free for blob/tube |
| Liquid | Water · Lava (hurts) · Goo (slow, no jump out) · Fizz (pushes up) · Ice-cold (air meter drains faster) | Water |
| Current | None · Direction arrow (speed) · Along tube | None |
| Surface | Calm · Ripple · Choppy (visual + small bob) | Ripple |
| Wobble (blobs) | 0–100% | 40% |
| Levels | Named marks with heights | — |
| Tint | Colour | Per liquid |
| Motion | Opens the Motion tab; all water accepts `$motion` | — |

The editor camera gets the underwater tint when it dips below a surface, so depth reads correctly while building. Water is always click-through-selectable from its **surface outline**, not its body, so it never blocks selecting what is inside (press `U` to make bodies selectable).

---

## 7. Volumes — territory, camera, trigger and friends (P1; needs 3.2, 3.3, 3.8)

A **volume** is an invisible named region. One tool, one look (tinted glass with an icon and a name tag), one creation gesture.

**Gesture for every kind: 2 actions.** `O` + kind key, **drag the footprint, then drag up** for height. Hold Shift on the first drag for a cylinder, Alt for a sphere. Face arrows (5.2) resize afterwards. Each new volume gets a readable name ("Zone 1", "Coin room cam").

| Key | Kind | Colour | Default on creation | Follow-up shown immediately |
|---|---|---|---|---|
| 1 | Trigger | Yellow | Fires when the hero enters | A rule card stub: "When the hero enters [Zone 1], then ▢" with the action picker open |
| 2 | Territory | Red | Enemies assigned stay inside, drop aggro outside | "Assign enemies": click enemies, or it auto-assigns enemies already inside |
| 3 | Camera | Blue | Hint direction = the editor camera's current heading | Mode cards (7.2) |
| 4 | Hazard | Orange | Hurt 1 heart per second | Hurt / Knock out / Push back |
| 5 | Wind | Teal | Push 6 m/s along a drag arrow | Affects hero / items / enemies toggles |
| 6 | Gravity | Purple | Low gravity 40% | Low · High · Reverse · Toward a point |
| 7 | Ambience | Green | Changes music inside | Music · Sky · Weather · Fog · Darkness |
| 8 | Encounter | Pink | (Battle kit) wild encounters | Species table |

Volumes accept `$motion` (a camera zone riding with a moving platform, a hazard sweeping a corridor) and can be the target of appear/vanish rules.

### 7.1 Territory flows

**T1 — Fence in enemies with zero drawing: 2 clicks.** Select one or more enemies → floating bar **Fence in**. The editor finds the connected walkable surface each enemy stands on, creates a territory fitted to it (with 0.5 m margin and 3 m height) and assigns the enemies. This is the default answer to "limit enemies to a certain roaming space".

**T2 — Draw it yourself.** `O` `2`, drag, drag up. Enemies inside are assigned automatically; a count badge shows on the volume.

**T3 — Reassign.** Select enemies → Behaviour tab → **Territory** dropdown lists named territories, or the eyedropper picks one in the view.

Territory inspector: Outside it, enemies… Turn back (default) · Give up the chase and walk home · Cannot leave even if knocked. Aggro: Only chase the hero inside (default) · Never chase · Always.

### 7.2 Camera volume flows

**C1 — "Look this way in here": 2 actions.** Orbit the editor camera to the view you want, then `O` `3` and draw the volume. The hint yaw is taken from the editor camera.

**C2 — Any other mode: +1 click** on a card:

| Card | Mode | Handles in the view |
|---|---|---|
| Nudge | hintYaw | Arrow on the floor |
| Fixed spot | fixed | A camera icon you can drag; **Use my current view** button |
| Rail | rail | Path widget for the camera; it tracks the hero along it |
| Side-on | side2d | A plane showing the 2D line of play; the hero is constrained to it if "Lock to line" is on |
| Top-down | topdown | Height stalk |
| Look at | lookAt | Eyedropper to pick the thing to keep in frame |
| Zoom | zoom | Distance slider with live preview |

**C3 — Check it without playing: 1 click.** **Look through** on the volume's inspector switches the view to the game camera with a draggable **hero dummy**; drag the dummy around to see exactly what the player will see, including blends between volumes. `Esc` returns.

Camera inspector: Priority · Blend time (0.2–3 s) · Player can still turn the camera (on by default).

### 7.3 Visibility

Volumes are drawn only when the **Volumes** layer eye is on (default on while the Volume, Wire or Behaviour tool/tab is active, faint otherwise). They never block clicks to parts unless the Volume tool is active.

---

## 8. Enemy behaviour presets UI (P1; needs 3.3 Behaviours)

Select any enemy: the inspector's **Behaviour** tab shows a strip of animated cards. One click assigns; handles appear in the view; Preview shows it running.

| Card | `$ai.mode` | Handles in the view | Knobs | Default on click |
|---|---|---|---|---|
| Itself | native | Leash ring (optional) | Leash radius, Territory | As designed |
| Pace | pace | Two end posts | Speed, pause at ends | 3 m each way along its facing |
| Patrol | path | Path widget (footprints) | Speed, wait per node, loop / there-and-back | Opens path drawing |
| Loop | loop | Closed path | Speed or lap time | 4 m square around it |
| Circle | circle | Centre pin, radius ring | Lap time, direction | Radius 3 m |
| Sentry | sentry | View cone | Turn angle, turn period, pause | Sweeps 90° every 3 s |
| Timed | timed | Clock badge | Period, phase, what it does on the beat (hop / lunge / shoot / pop spikes, from `def`) | Every 2 s |
| Hop | hop | Arc previews between landing spots | Hop distance, height, interval | 2 m hops, 1 per second |
| Guard | guard | Home pin, alert ring | Alert radius, return speed | Radius 5 m |

Shared rows under the cards:

| Row | Values | Default for non-native cards |
|---|---|---|
| Notices the hero | Never (pure obstacle) · Only inside its territory · As designed | **Never** |
| Faces | Travel direction · Fixed · The hero | Travel |
| Phase | Slider, or drag its ghost | 0 |
| Territory | Dropdown / eyedropper / **Fence in** | None |
| Clockwork badge | Read-only: "Same every time" when the mode is deterministic | — |

### Flows

**E1 — Turn a chaser into an obstacle that paces a ledge: 2 clicks.** Select enemy → **Pace** card. Drag the end posts to fit.

**E2 — A conga line circling a platform (obstacle-course staple): 4 actions.** Place one enemy → **Loop** card, shape the loop → floating bar **Make a parade** → set the count (default 4). Creates a `formation` on the loop, evenly phased.

**E3 — Same behaviour on many: 2 clicks.** Box-select enemies of any types → click a card. **Stagger** slider offsets their phases.

**E4 — Copy a behaviour.** `Ctrl+Shift+C` on one enemy, `Ctrl+Shift+V` on others ("Paste settings" pastes motion, behaviour and matching props, never position).

**E5 — Sync with a platform.** Behaviour tab **Sync to…** eyedropper, click the platform: the enemy's period matches the platform's lap time.

Behaviour stamps (P2): Pacing pair (counter-phase), Parade of 6, Sentry corridor, Hopper stairs, Guarded treasure.

---

## 9. Groups, layers, lock, hide (P1)

### 9.1 Groups

One concept, two uses: a **group** is a named set of parts. It is what rules count ("all of *Bridge coins*") and, if **Stick together** is on, what the editor selects and moves as one.

| Action | Flow | Result |
|---|---|---|
| Group | Select parts → `Ctrl+G` | Named automatically from contents ("Coins 1", "Crates 2", "Mixed 3"); the name is selected for typing; Stick together is on |
| Group for rules only | Select → floating bar **Group** → untick Stick together (or just use the Wire tool, which groups for you) | Parts stay individually selectable |
| Select a stuck group | Click any member | Whole group selected; double-click to enter and edit one member; `Esc` leaves |
| Add to a group | Select parts + `Ctrl+G` while a group member is in the selection | Offers "Add to *Coins 1*" first |
| Ungroup | `Ctrl+Shift+G` | Rules that used the group are flagged, never silently deleted |
| Count badge | Always on a selected group | "6 coins" in the group colour; the same colour is used by its wires |
| A part in several groups | Allowed (`$group` array) | Inspector lists chips with × |

Copy, duplicate, stamp and paste **rename groups to keep them unique** ("Coins 1" → "Coins 2") and copy any rule whose every reference lies inside the copied set, re-pointed to the new names. A duplicated coin-bridge puzzle works at once.

### 9.2 Layers

Zero-setup **smart layers** by default, with an eye and a padlock each:

Land · Water · Items · Enemies · Machines · Characters · Decor · Volumes · Paths and wires

Custom layers (P2): "+ Layer", drag parts or groups in from the outliner; a part's custom layer is stored as `$layer`. Typical use: "Act 2", "Secret area", "Background".

### 9.3 Lock and hide

| Action | Key | Stored | Notes |
|---|---|---|---|
| Lock selection | `Ctrl+L` | `$lock` on the part | Locked parts cannot be clicked or box-selected; they still act as surfaces to build on. Padlock glyph on hover. |
| Unlock | `Ctrl+Shift+L` unlocks all, or click the padlock in the outliner | | |
| Hide selection | `H` | Session only | For seeing inside things |
| Isolate (hide everything else) | `Shift+H` | Session only | A banner "Showing 12 of 840 parts — Show all (Alt+H)" stays visible |
| Show all | `Alt+H` | | |
| Starts hidden (gameplay) | Checkbox in the Part tab | `$hidden` | A different thing: the part exists but is invisible until a rule makes it appear. Drawn as a dashed ghost in the editor so it is never confused with editor-hide. |
| Cut-away | `Alt+wheel` on the layer height (P2) | Session | Hides everything above the build layer, for interiors and caves |

### 9.4 Outliner

Bottom-left drawer (`Ctrl+O` toggles). Tree: Layer ▸ Group ▸ Part. Per row: eye, padlock, name, count, a wire glyph if rules use it, a motion glyph if it moves. Click selects (and the view glides to it on double-click), drag re-parents, type to filter. With 2,000 parts it is virtualised like the palette.

### 9.5 Selection upgrades

| Upgrade | Detail | P |
|---|---|---|
| Marquee by bounds | A part is selected when its box overlaps the marquee, not only its centre | P1 |
| Visible only | Marquee ignores parts hidden behind others; `Alt`+marquee selects through | P1 |
| Select similar | Floating bar More ▸ Same kind / Same group / Same style / Same layer | P1 |
| Grow selection | `Ctrl+]` adds touching parts (flood through neighbours) | P2 |
| Selection memory | `Ctrl+1..4` stores, `Alt+1..4` recalls a selection | P3 |

---

## 10. Transform upgrades (P1 unless noted)

### 10.1 Multi-select scale

With 2+ parts selected, the Size gizmo (`3`) shows a **bounding box with face arrows and corner dots**.

| Gesture | Positions | Each part's own size |
|---|---|---|
| Drag a corner dot | Scale about the opposite corner | Uniform factor applied, clamped by each part's `scaleLimits` |
| Drag a face arrow | Stretch along that axis from the opposite face | Axis factor applied to parts whose `scaleMode` allows that axis; others only move |
| Hold `Alt` | Scale about the centre instead | Same |
| Hold `Ctrl` | **Spread only**: positions scale, sizes do not (space things out) | Unchanged |

Parts that could not take the full factor (fixed-size parts, or at a limit) flash amber once and are listed in a toast: "3 parts kept their size (springs cannot be resized)". Paths, rails and volumes attached to selected parts scale with them. Typed route: the Part tab shows **Group size ×** with one number box.

### 10.2 Other transform additions

| Feature | Flow | P |
|---|---|---|
| Mirror | Select → floating bar More ▸ Mirror X / Z (about the selection pivot; rotations and path nodes mirrored) | P1 |
| Array duplicate | `Ctrl+Shift+D`: drag out a line (count shows) or pick Ring (count, radius). One step. | P1 |
| Duplicate by drag | `Alt`+drag a selection drags a copy; repeat with `Ctrl+D` to continue the same offset | P1 |
| Align and distribute | Floating bar More ▸ Align left/centre/right/top/bottom, Distribute evenly | P2 |
| Snap to things | While dragging, edges and centres snap to neighbours with guide lines; `Shift` disables | P2 |
| Pivot choice | Rotate/scale about: selection centre · last-clicked part · a clicked point | P2 |
| Paste in place | `Ctrl+Shift+V` when the clipboard came from another level of the same game | P1 |
| Cross-level clipboard | Clipboard is kept in memory for the session and mirrored under `toybox.clipboard.v1` when storage allows | P1 |
| Nudge height | `PgUp/PgDn` (exists); add `Alt+Arrow` for 0.1 m fine nudge | P1 |

---

## 11. Unified limits (P1)

### 11.1 One rule for every number

| Old | New |
|---|---|
| Gizmo 0.25–50 vs panel 0.25–8 | Both read `def.scaleLimits` (default `[0.25, 64]`) |
| Sliders hard-clamp | Every number prop has `soft:[min,max]` (slider range) and `hard:[min,max]` (typed range). Typing beyond soft works; the slider stretches to include the typed value. |
| Row 24, area 10×10 | No count cap; a single drag is limited only by the budget meter, with a "that is 400 parts — use Fill box?" hint above 200 |
| Line brush 240 parts | 2,000, budget-checked |
| Scatter radius 10, 8 per dab, 8 kinds | Radius 40, 32 per dab, 16 kinds |
| Build layer −20..80 | −200..400 |
| Fall limit −100..−5 | Auto (lowest part − 15 m) by default, or typed −1000..0 |
| Time limit ≤ 600 s | ≤ 3,600 s |
| Spiral ≤ 3–4 turns, radius ≤ 8–14 | Turns 0.25–40, radius/length/rise to 64 (3.5), with handles |
| Stamps 60, recents 10 | Stamps limited by storage only; recents 24 |
| `def.max` ("Only 1 allowed") | Kept where real (Start). The message names the fix: "Only one Start. Click to select the existing one." (already partly done) |

### 11.2 Budget meter

A pill in the status bar: green, amber at 70%, red at 100% of the tightest budget. Click opens the breakdown.

| Budget | Amber | Red (asks before adding more) | Why (shown in the popover) |
|---|---|---|---|
| Parts | 3,000 | 6,000 | Load time |
| Triangles on screen (worst view) | 420k | 600k | Frame rate |
| Triangles in one part | 20k | 60k (stops; suggests splitting) | From 3.5 |
| Moving things | 250 | 500 | Simulation time |
| Rule actions in one frame | 32 | 64 (engine cap) | From 3.2; popover names the rule that bursts |
| Sculpt patches | 48 | 96 | Collision memory |
| Share code size | 150 kB | 200 kB | Clipboard and link limits |
| Storage used (game) | 3 MB | 4.5 MB | Browser quota |

Red never deletes or clamps: it shows "Add anyway" and "Show me what is heavy" (selects the top offenders).

### 11.3 Limit feedback rule

Whenever a value stops because of a limit, the control shakes once and a one-line reason appears next to it with the fix, if any. No silent clamps anywhere (rubric: "no arbitrary limit").

---

## 12. Game editor (P1; needs 3.7 Game layer)

Mode switch **Game** replaces the 3D view with the **Game Board**. The level editor is one double-click away from any level card and `Esc` returns to the board.

### 12.1 Game Board

```
[ Title screen ] -> [ File select ] -> | World 1: Sunny Shelf      | World 2: Cellar Deep   | [+ World]
                                       | (Hub) Shelf Plaza         | (Hub) —                |
                                       | 1-1 Pond Hop   ----.      | 2-1 …                  |
                                       | 1-2 Gear Climb <---'  3*  |                        |
                                       | [+ Level]                 | [+ Level]              |   [ Credits ]
```

Cards show a thumbnail (auto-captured), name, star/collectible totals (auto-counted), and warning dots from the Game Doctor. Arrows are unlock links. Everything on the board drags.

### 12.2 Flows

| # | Goal | Steps | Count |
|---|---|---|---|
| G1 | Start a game | Menu ▸ New ▸ **Game** ▸ pick a starter (section 15.3) | 3 clicks |
| G2 | Turn the level I am editing into a game | Breadcrumb "Level" ▸ **Make this a game** | 2 clicks; the level becomes 1-1 of World 1 |
| G3 | Add a level | **+ Level** in a world column ▸ Blank / Template / From my saved levels / Duplicate of… | 2 clicks |
| G4 | Reorder or move between worlds | Drag the card | 1 drag |
| G5 | Make a level the world's hub | Drag its card into the Hub slot (or card menu ▸ Use as hub) | 1 drag |
| G6 | Generate a hub | Hub slot ▸ **Build one for me**: a plaza in the world's style with one door per level, signposts, locked-door dressing | 2 clicks |
| G7 | Unlock rule "B opens when A is cleared" | Drag from A's right edge to B | 1 drag |
| G8 | Change what an unlock needs | Click the arrow ▸ Cleared · Stars ≥ N · Collectible ≥ N · A story flag · All of world | 2 clicks |
| G9 | Gate a whole world | Drag an arrow to the world header; default "needs 60% of the previous world's stars" | 1 drag |
| G10 | Link a door inside a level to another level | In the level: select a door/portal ▸ **Leads to** dropdown shows the game's levels with thumbnails, then that level's entrances | 3 clicks |
| G11 | Add an arrival point | Place an **Entrance** part (`entry_point`), name it | 1 place |
| G12 | Play the game from a chosen point | Card menu ▸ **Play from here** ▸ Fresh save / Everything unlocked / My test save | 2 clicks |
| G13 | Choose how a world's levels are picked | World header ▸ Level select: **Hub level** · **Map screen** · **List** · **In order** (no select; next level starts) | 2 clicks |

### 12.3 Level select designer (Map screen)

For worlds using a Map screen (`WorldMap.js`): a 2D canvas with a backdrop (colour, pattern, or a top-down snapshot of the hub), draggable **level nodes**, and paths between them drawn automatically from the unlock arrows. Node styles: dot, flag, door, planet, island. Locked nodes show the requirement ("3 stars"). 4 actions: pick backdrop, drag nodes into place, pick node style, done.

### 12.4 Unlocks and collectibles

| Item | Design |
|---|---|
| Collectible kinds | Game ▸ Collectibles: a list of the game's persistent currencies. Defaults: Stars (goal), Coins (not saved per level), Gems (saved). Each: name, icon (from 40), colour, **Saved forever / Per run**, shown on HUD yes/no. |
| Persistent ids | Any part of a "Saved forever" kind gets `$pid` on placement, automatically. A small pin glyph shows it. Collected ones appear as ghosts in play (3.7). |
| Totals | Counted automatically per level and world; unlock pickers show "of 42". |
| Flags | Story flags are plain names created where first used (rule action "remember *met the king*"); the unlock picker lists them. |
| Impossible unlocks | Doctor warns "World 2 needs 30 stars but only 24 exist before it". |

### 12.5 Title screen designer

A live, WYSIWYG screen. Click things to edit them.

| Element | Options | Default |
|---|---|---|
| Backdrop | **A level of the game with a slow camera** (pick level; camera: orbit around a point, drift along a rail, or "use my current view" from that level) · Solid/gradient · Pattern | The first level, slow orbit around its Start |
| Logo | Text (the game title), 12 lettering styles (Chunky, Rounded, Stencil, Neon, Carved, Paper-cut…), 2 colours, wobble / bounce-in / shine animation; drag to position, corner to resize | Chunky, bounce-in |
| Subtitle | Free text | "A Toybox game by [author]" |
| Menu | Items on/off and renamed: Start, Continue, Options, Credits; layout: stacked · row · radial; cursor style | Stacked |
| Press-start prompt | On/off, text | On |
| Music | Theme picker | The first world's theme |
| Extras | Falling particles (leaves, snow, stars, confetti), vignette, logo sting sound | None |

Flow: Game Board ▸ click the Title card (1) ▸ click the logo and type the name (2). A usable title screen exists from the moment the game is created; everything else is optional. **Preview** runs it exactly as shipped.

### 12.6 Save slots (File select)

| Setting | Values | Default |
|---|---|---|
| Slots | None (arcade: no saving) · 1 · 3 | 3 |
| Slot card shows | Pick up to 4: world name, stars, a collectible, playtime, % complete, hero face | World, stars, playtime |
| Saves when | Level cleared · Checkpoint · Entering the hub · Any combination | Level cleared + hub |
| Lives | Off (retry freely) · On (N lives, game over returns to the hub) | Off |
| On finish | Credits then title · Free roam continues · New Game with a flag set | Credits then title |
| Card look | 6 frames, colour | Matches the title lettering |

### 12.7 Game settings, kits, credits

Game ▸ Settings: title, author, cover (snapshot of any view), default hero and control hints, **Kits** toggles (Kart, Battle, Cards, Home, RPG, Challenge; each adds its palette shelf and board tabs), HUD layout presets, credits editor (sections of names; auto-filled "Made with Toybox"), language of built-in prompts.

### 12.8 Game Doctor (P1)

Runs on Play and on Share; a checklist with **Fix** or **Show me** per line.

| Check | Fix offered |
|---|---|
| Level has no Start / no way to win | Jump to level; place it |
| Door leads to a missing level or entrance | Picker |
| Level cannot be reached from the start | Draw an unlock or add a door |
| Unlock loop (A needs B needs A) | Show the arrows |
| Unlock needs more collectibles than exist | Lower to the maximum |
| Hub has no door to a level in its world | Add a door (places one near the Start) |
| Rule points at a group or zone that no longer exists | Open the rule |
| Storage nearly full | Export the game code |

### 12.9 Sharing a game

Menu ▸ Share ▸ Game code (compressed text, as levels today) or single level code. Import offers "Add to my games" or "Open this one level". Games live in a **Library** screen (grid of covers) reached from the Menu and the app's front end.

---

## 13. Dialogue editor (P1; needs 3.7 dialogue trees)

Opened from: an NPC's floating bar **Talk** (1 click), a rule action "say…" (click the text), or Story mode ▸ Dialogues.

### 13.1 Script view (default): write it like a chat

```
Mossby:  Lovely day for a climb!
         Have you seen my six acorns?
  > Yes, here!        [if has 6 acorns]  -> thanks
  > Not yet.                              -> hint
# thanks
Mossby:  You found them all!   /give star   /remember helped Mossby
# hint
Mossby:  Try the treetops.
```

| Key | Does |
|---|---|
| Enter | New line by the same speaker |
| Tab at line start | Turn the line into a **choice** (`>`) |
| `#name` | Start a named branch; choices point to branches with `->` (auto-complete) |
| `/` | Action menu: give, take, remember (set flag), set counter, start quest, open shop, start battle, play cutscene, fire signal, end |
| `[` | Condition menu: has item, counter compare, flag, first time talking, quest state |
| `{` | Insert: hero name, a counter value, an item name; effects: shake, wave, slow, big, colour |
| `Ctrl+Enter` | **Try it**: plays the conversation in a preview bubble beside the editor, with debug toggles for conditions |

No syntax is ever shown raw: lines are bubbles, choices are chips, conditions and actions are coloured tokens. The existing `|` and `{Label>A>Reply}` strings are imported into this view on first open (and still play unchanged if never opened).

### 13.2 Tree view (toggle)

Auto-laid-out node graph of the same data for branch-heavy talks: nodes are bubbles, edges are choices. Drag to rewire. Orphan branches and dead ends are flagged.

### 13.3 Speakers and reuse

Speaker = any NPC in the level (portrait is its thumbnail), the hero, or a named off-screen voice. Emotes per line (happy, worried, angry, surprised) drive the NPC's idle. A dialogue is stored once by name (`ext.dialogues[name]`); several NPCs can use it; game-wide ones live in `story.dialogues`.

**Fastest flow, one-line NPC: 3 actions.** Select NPC ▸ Talk ▸ type ▸ click away.

---

## 14. Cutscene editor (P1 shots and captions; P2 actor tracks)

Opened from Story mode ▸ Cutscenes, or from a rule action "play cutscene…" ▸ New.

### 14.1 Record by flying

The 3D view stays live with a **timeline** docked below.

| Track | Add by | Edit |
|---|---|---|
| Camera | Fly the editor camera to a view, press `K` (**Add shot here**). Repeat. | Drag shot blocks to retime; transition between shots: Cut · Glide · Arc · Push in; hold time |
| Actors | Select a part or NPC, press `K` on the actor track: records its pose; or draw a path for it with the path widget | Walk / run / jump / emote / face toward / appear / vanish |
| Words | Click the Words track: caption, or a dialogue by name | Speaker, timing, wait for key press |
| Signals | Click the Signals track | Fire a rule or signal at that moment (open the gate *during* the scene) |
| Sound | Click | Music change, sound effect, silence |
| Screen | Click | Letterbox on/off, fade in/out, flash, shake |

**C1 — Three-shot intro: 4 key presses.** Fly, `K`, fly, `K`, fly, `K`, `Space` to preview.

### 14.2 One-click cutscenes

| Preset | What it builds | Where |
|---|---|---|
| **Show it happening** | A 2.5 s look-at: glide to frame the rule's targets, hold while the action plays, glide back | A checkbox on any rule action (rules_vocab §4.3). Zero authoring. |
| Level fly-by | Sweep from the goal back to the Start along the level's bounding path | Level settings ▸ Intro |
| Boss entrance | Push in on the boss, name caption, cut back | Boss part ▸ floating bar |
| Door reveal | Arc around a door as it opens | Door part |
| Ending | Slow orbit of the hero, fade, credits | Game Board ▸ Credits card |

### 14.3 Cutscene settings

Skippable (on) · Hero frozen (on) · Enemies frozen (on) · Plays once per save (on for story scenes) · Starts: by rule, on level start, on entrance *name*.

---

## 15. Templates (P1)

### 15.1 Level starters (New ▸ Level)

Replace the 7 small prefab "templates" as the answer to an empty level with **playable starter levels**, each tiny, finished and annotated with sticky notes that explain what to change.

| Starter | Teaches | Contents |
|---|---|---|
| Blank + ground | — | A 20 m pad, Start, Goal |
| First course | Jumps, coins, checkpoint | 60 s linear course |
| Moving parts | Motion tool | Platforms, a coin train, a pendulum row |
| Switches and secrets | Rules and wires | "Collect all 6 → bridge appears", a key door, a timed switch |
| Obstacle run | Clockwork enemies | Pacers, a parade, sentries, timed spikes |
| Up we go | Verticality | Ladders, poles, wall-kick shaft, spiral |
| Water world | Water brush | Lake, floating blobs, a current, a rising tide rule |
| Open playground | Sculpt and territory | Sculpted hills, three fenced camps, five hidden stars |
| Side-scroller | Camera volumes | Side-on camera zone the length of the level |
| Race track | Ribbon | A closed road with a start grid |
| Arena | Waves and battle rules | Lock-in, three waves, reward |
| Village | Dialogue | Four NPCs, a fetch quest, a shop |

### 15.2 Stamps, improved

| Change | Detail |
|---|---|
| Stamps carry motion, behaviour, groups and rules | Saved with their internal rules; group names made unique on placement (section 9.1) |
| Smart stamps | A stamp may expose 1–3 **knobs** shown while placing: count, length, height (e.g. Coin bridge: number of coins; Staircase: steps). Authoring: mark a group as "repeat N" when saving. P2 |
| Mechanic stamps | Each of the 30 recipes in rules_vocab §8 ships as a ready stamp in the **Recipes** shelf |
| Stamp from another level | Outliner of any level in the game ▸ drag a group into the current level. P2 |
| Existing | The 7 templates, 27 stamps and Build Buddy stay; Buddy moves into the palette's Stamps shelf as "Surprise me" with a style picker |

### 15.3 Game starters (New ▸ Game)

| Starter | Structure it creates |
|---|---|
| Blank game | Title, 1 world, 1 blank level |
| Hub adventure | Title, 3 slots, 2 worlds each with a generated hub and 3 levels, star gates |
| Course pack | Title, map-screen level select, 8 short levels in order, medals |
| Grand prix | Kart kit on, 1 cup of 4 tracks, podium |
| Creature quest | Battle and RPG kits on, town hub, 2 routes, 1 rival |
| Cosy village | Home kit on, one village level, no win state |
| Mixed bag | A hub with one door to each of the above in miniature |

Every starter is complete and playable before the maker changes anything.

---

## 16. Onboarding (P1)

### 16.1 Replace the static coach card with the **Maker's Trail**

A checklist panel (dismissible, resumable from Help) where each step is completed **by doing it in the real editor**; the next thing to click pulses. Steps tick themselves by watching editor events.

| Trail | Steps (each one action) | Time |
|---|---|---|
| 1. First level | Place ground · Place a Start · Place a Goal · Press Play · Come back (Tab) | 2 min |
| 2. Make it move | Select a platform · Press M and drag · Watch the preview · Give a coin a Bob | 2 min |
| 3. Make things happen | Place 3 coins · Wire them to a block · Play and collect | 3 min |
| 4. Shape the land | Draw an island · Pull it up · Sculpt a hill · Flood a pit | 3 min |
| 5. Tame the enemies | Pick Pace · Fence in · Make a parade | 2 min |
| 6. Make it a game | Make this a game · Add a level · Draw an unlock · Name the title | 3 min |

Finishing a trail awards a sticker in the existing Sticker Book (ties onboarding to a reward system already in the game).

### 16.2 Always-on guidance

| Mechanism | Behaviour |
|---|---|
| **Suggestion chips** on selection | Up to three context actions under the floating bar the first few times a kind of part is selected: coin → "Make it bob", "Count these for a rule"; enemy → "Make it pace", "Fence it in"; platform → "Make it move". Fade out after being used twice. |
| First-use tool tip | The first time each tool is opened, one sentence and a 3-frame animated glyph of the gesture in the hint line. Never a modal. |
| Hint line | Stays (it is good); extended to every new tool and sub-mode |
| Level Doctor on Play | "No Start", "No way to win", "Hero spawns inside terrain", "This rule can never fire" — each with Fix |
| Empty-state actions | An empty level offers **Starters** (15.1), not an arrow |
| Help | Becomes searchable through the command palette; the cheat sheet is generated from the tool and action registries so it is never stale; the Tablet section is removed |
| "What is this?" | Kept; adds "Used in these rules" and "Try it" (drops the part into a tiny test room and plays) P2 |

### 16.3 Copy rules

Plain verbs, no jargon: "Move it" not "Add motion component", "Starts hidden" not "$hidden", "Group" not "tag", "Signal" not "channel" (letters A–H remain visible as "Signal A" for existing levels).

---

## 17. Playtest loop

| # | Feature | Detail | P |
|---|---|---|---|
| 17.1 | Instant swap | `Tab` toggles Play and Edit from anywhere; Edit returns to the same camera; "Test here" (Shift+P) stays | P1 |
| 17.2 | Rule log | `F9` in play: live list of rules firing, in the same sentences as the cards; click an entry after returning to jump to that rule | P1 |
| 17.3 | **Jump ruler** (`J`) | Click a ledge: arcs show how far the hero reaches from there with a walk jump, running jump, long jump, double/triple and wall kick, as translucent shells. Drag a platform and it snaps to "comfortable", "stretch" and "expert" distances. Reads the real movement constants so it stays true after Feel tuning. | P2 |
| 17.4 | Breadcrumbs | After a playtest, the hero's last route is drawn in the editor as a dotted line with markers for deaths, damage and where the camera was blocked. Clear with one click. | P2 |
| 17.5 | Pause and tweak | In play, `F8` freezes time and re-opens the inspector on a clicked part; number changes apply live | P3 |
| 17.6 | Test save | Playtests inside a game use a throwaway save; a debug panel sets stars, flags and unlocks | P1 |

---

## 18. Shortcuts (complete, conflict-checked against today's map)

| Keys | Action | Status |
|---|---|---|
| V B N L K X | Select, Place, Paint, Line brush, Scatter, Erase | Existing (L renamed) |
| M C T U O J | Motion, Wire, Terrain, Water, Volume, Jump ruler | **New** |
| 1–9 | Sub-mode of the active tool (gizmo modes in Select) | Extended |
| R / Shift+R, Q E | Rotate 90°, turn 15° | Existing |
| G | Snap on/off | Existing |
| F | Focus selection | Existing |
| P / Shift+P / Tab | Play, Test here, swap Play/Edit | Existing |
| [ ] | Layer down/up; brush size in Sculpt | Existing/extended |
| PgUp PgDn End | Raise, lower, drop to ground | Existing |
| Space | Preview clock play/pause | **Changed** (pan: Alt+drag, middle-drag, Shift+right-drag) |
| Ctrl+K or / | Command palette | **New** (`?` and F1 still open Help) |
| Ctrl+G / Ctrl+Shift+G | Group, ungroup | **New** |
| Ctrl+L / Ctrl+Shift+L | Lock, unlock all | **New** |
| H / Shift+H / Alt+H | Hide, isolate, show all | **New** |
| Ctrl+O | Outliner | **New** |
| Ctrl+Shift+D | Array duplicate | **New** |
| Ctrl+Shift+C / V | Copy / paste settings (paste in place when the clipboard holds parts from another level) | **New** |
| Ctrl+Z Y D C V A S | Undo, redo, duplicate, copy, paste, all, save | Existing |
| K (cutscene editor only) | Add shot / key | **New** |
| F9 | Rule log (play) | **New** |

---

## 19. Data mapping (UI → level format) and implementer notes

| UI thing | Stored as | Notes |
|---|---|---|
| Motion | `props.$motion` | Shared tracks are `path_track` parts referenced by name |
| Behaviour | `props.$ai` | Territory by name in `$ai.zone` |
| Group | `props.$group` (string or array) | Group options (Stick together, colour) in `ext.editor.groups[name]` |
| Lock, custom layer | `props.$lock`, `props.$layer` | Not in PLAN3 3.0's list; `$` keys already survive. **Hook request** to add them to CONTRACTS3. |
| Starts hidden | `props.$hidden` | |
| Persistent id | `props.$pid` | Auto-assigned |
| Rules | `ext.rules[]` | See rules_vocab |
| Dialogues, cutscenes | `ext.dialogues`, `ext.cutscenes` (level) or `story.*` (game) | |
| Editor-only state | `ext.editor = { groups, layers, notes }` | Stripped by the runtime, kept by share codes. **Hook request**: add `editor` to the `ext` pass-through list. |
| Volumes | parts of category `logic` (`territory`, `cam_volume`, `trigger_zone`, …) | Named via `props.name` |
| Game | `GameProject` under `toybox.games.v1` | |

Implementer notes:

1. **Undo (A14):** add `SetExt(path, before, after, label)` and `GameEdit` commands; rules, dialogues, layers, groups-meta and Game Board edits all go through them. Sculpt strokes store a cell-rectangle diff, not the whole heightfield.
2. **Tool and panel registries** (Wave 0A) own all new tools; `Editor.js` keeps only selection, picking, gizmo and history. Each tool: `{ id, key, icon, hint(), onDown/onMove/onUp/onKey, panel?, overlay? }`.
3. **The path widget is one module** (`src/editor/tools/pathWidget.js`) used by Motion, Ribbon, Water tube, Patrol, Camera rail, Cutscene actor paths.
4. **Group renaming on paste** must also rewrite `$ai.zone`, `$motion.track`, rule references and door targets that point inside the pasted set.
5. **Picking order:** handles > parts > water surface outlines > volumes (volumes first only while the Volume tool is active).
6. **Preview clock** drives the same `Mover`/`behavior.step` code as play, with a stub `ctx`; no second implementation.
7. **Naming collision (A9):** the franchise browser is today titled "Worlds". Rename it **Toy Sets** in all editor copy so that "World" means a world of the maker's game.
8. Remove on sight: phone dock, sheets, touch tutorial copy, Tablet help (Wave 0A).

---

## 20. Click budgets (acceptance targets for QA `docs/qa/` checklists)

Counted from a level open in Select mode; a drag or a key press is one action.

| Task | Today | Target |
|---|---|---|
| Platform moves between two points | Place + type 3 numbers | **2** (M, drag) |
| Coin follows a 4-point loop | Impossible | **6** (M, 4 clicks, close) |
| Six coins evenly on one loop | Impossible | **+3** |
| Collect all 6 coins → platform appears | Impossible | **2** (box-select coins; C-drag to platform) |
| Enemy paces a ledge and ignores the hero | Impossible | **2** |
| Enemies confined to their island | Impossible | **2** (select, Fence in) |
| Irregular lake | Several stretched boxes | **4** |
| Floating water ball that orbits | Impossible | **4** |
| Island of any outline | Many blocks | **4** |
| Scale a 40-part building ×2 | 40 separate edits | **2** (3, drag corner) |
| Side-on camera for a section | Impossible | **3** |
| Lengthen a floor on one side | Scale, move, re-snap | **1** drag |
| New game with hub and 3 levels | Impossible | **3** |
| Level B unlocks after level A | Impossible | **1** drag |
| NPC says one line | Select, find prop, type | **3** |
| Three-shot cutscene | Place marks and triggers, set channels | **4** key presses + flying |

Every new tool must also pass the "Is this exactly best?" rubric (PLAN3 §6) at ≥ 17/20.

---

## 21. Priorities, dependencies, open decisions

| Feature | P | Needs |
|---|---|---|
| Shell: tool rail, tabbed inspector, command palette, budget meter | P1 | 0A registries |
| Preview clock | P1 | Motion 3.1, deterministic `ctx.time` |
| Motion tool + path widget + shared tracks + stagger | P1 | Motion 3.1 |
| Wire tool + Rules tab | P1 | Rules 3.2 (see rules_vocab) |
| Shapes shelf, push/pull, Draw land, Sculpt, Ribbon | P1 | Terrain 3.5, poly collider |
| Water tool modes 1–7, level marks | P1 | Water 3.4 |
| Volumes: trigger, territory (Fence in), camera (Look through) | P1 | 3.2, 3.3, 3.8 |
| Behaviour cards, parade | P1 | Behaviours 3.3 |
| Groups, smart layers, lock, hide, outliner, selection upgrades | P1 | LevelStore `$` keys, `ext.editor` |
| Multi-select scale, mirror, array, unified limits | P1 | `def.scaleLimits`, soft/hard |
| Game Board, title designer, save slots, Doctor, Library | P1 | Game layer 3.7 |
| Dialogue script view, cutscene shots + "Show it happening" | P1 | 3.7, director.js |
| Starters (levels and games), Maker's Trail, suggestion chips | P1 | All of the above |
| Surface types, auto-stitch patches, smart stamps, Jump ruler, breadcrumbs, align/snap guides, custom layers, actor tracks, dialogue tree view | P2 | — |
| Hole cut, tilt, pause-and-tweak, selection memory | P3 | — |

Open decisions for the integrator:

1. `Space` for Preview moves pan off Space+drag. Alternative: keep Space pan and put Preview on `` ` ``. Recommended as written (preview is used far more than Space-pan on a laptop with right-drag available).
2. `ext.editor`, `$lock`, `$layer` additions to the format contract (section 19).
3. Editor-hide is session-only by design; confirm no one needs it persisted.
4. Surface types (5.6) need a collider material flag from the Collision and Feel streams.
