# Controls design — Toybox Builder v3

Owner streams: Wave 0A (touch purge), Wave 1 / 2 Controls (`src/play/Input.js`, `src/input/*`, `src/ui/ControlsPanel.js`, `src/ui/PauseOverlay.js`), Wave 2 (HUD glyph prompts, menu migration to `MenuNav`).
Contract: PLAN3.md 3.9. Companion docs: `camera.md` (look, zoom, recentre behaviour), `feel.md` (what each action does to the hero).
Priority tags: **P1** must, **P2** should, **P3** nice. "f" = one frame at 60 Hz.

The user's words: *"This game is for laptops"* and *"One should be able to play equally well in both of two controller modes: two hands on the keyboard, and one hand on keyboard one hand on mouse."*

---

## 1. Audit (`src/play/Input.js`, 402 lines, and key handling elsewhere)

| Finding | Detail | Consequence |
|---|---|---|
| Hard-coded `KEYMAP` | 28 codes → 16 names; no rebinding, no profiles, no storage | cannot adapt to a keyboard layout or a preference |
| Duplicates and leftovers | `E`, `F`, `J` all = action; `K` = jump; `ShiftLeft`, `ShiftRight`, `C` all = crouch; `Q`/`Z` = zoom; `X` attack, `V` aim, `G` cast, `T` swap, `H` drop, `B` whistle | left hand is asked to reach G/T/H/B while on WASD; right-hand keys are a half-finished second scheme |
| Keyboard camera is a fake mouse | arrow keys become `look.dx/dy` at a constant `LOOK_KEY_RATE 900 px/s` (2.25 rad/s) | no ramp, no fine taps, no own sensitivity, no recentre; keyboard-only play is second class |
| LMB = action **and** attack | `_onMouseDown` presses both; `PlayerController._filterInput` untangles them; `consumePress` clears both | clicking a lever also dives; unarmed click = dive |
| Menus read gameplay input | `garage.js` ~522 edge-detects `inp.move` inside a physics substep, same pattern in `npc.js`, `satchel.js`, `party.js` | held key re-fires at substep rate: the user-reported "scrolls too quick" bug; every panel navigates differently |
| Key handling is scattered | own `keydown` listeners in 16 files (`Editor.js` 7 sites, `photo.js` 5, `EditorUI.js` 3, `App.js`, `PauseOverlay.js`, `Hud.js`, `race2.js`, `match.js`, `workshop.js`, `stickers.js`, `boxgen.js`, …) | no single place to list, rebind or conflict-check keys |
| Prompts are literal strings | pause card lists `W|A|S|D`, `E|F`, `LMB|X`…; HUD hints and toasts say "press E" in text | prompts go stale the moment a key is rebound or the scheme changes |
| `R` respawns instantly | one tap, next to `E` and `F` | accidental checkpoint warps |
| Modifier hazards | none today, but any future `Ctrl`/`Alt` binding collides with the browser (`Ctrl+W` closes the tab while running forward) | must be designed out |
| Touch remnants | header comments and `TOUCH_HOLD` in `Input.js`; `coarse()` in `PauseOverlay.js`; lists in PLAN3 1.3 | dead code and on-screen clutter; **touch/phone mode is removed entirely** |
| What is good and stays | latched edges (a tap shorter than a frame is never lost), `STALE_MS` drop of presses typed into menus, pointer-lock spike filter, `moveTap`, `consumePress`, `markPanel`/`anyPanelOpen`, gamepad mapping | keep behaviour, move behind the new action map |

---

## 2. Principles

1. **Two equal schemes, no second-class citizen.** Every action, in every context, has a comfortable key in both schemes. QA runs the same five levels on each (PLAN3 §6).
2. **Both schemes are live at the same time.** Their default keys do not overlap, so nothing has to be "switched"; the scheme setting only decides pointer lock, glyphs and a few camera defaults (§3.3).
3. **Left hand never leaves WASD.** Play actions use `Q E R F Z X C`, `Space`, `Left Shift`, digits 1–6 and the key just left of `1` on a US keyboard. Less frequent Extras can also use `T G V B`.
4. **One meaning per button per context.** `action` = use the thing in front of you, else dash-move; `attack` = weapon, else spin. No button does two things from one press.
5. **No `Ctrl`, `Alt`, `Meta`, `Tab`, `Esc` or function keys as gameplay bindings.** They belong to the browser or the shell.
6. **Prompts are generated, never typed.** All on-screen key names come from `glyph(action)`.
7. **Menus never read gameplay input.** One shared `MenuNav` reads raw key state per render frame.
8. **Laptop first.** Trackpads have no middle button and awkward right-drag: nothing required may sit only on MMB or the wheel; the Two Hands scheme needs no pointing device at all.

---

## 3. Schemes

### 3.1 The two schemes

| | **Keys + Mouse** (KM) | **Two Hands on Keys** (TH) |
|---|---|---|
| Left hand | WASD block (shared) | WASD block (shared) |
| Right hand | mouse: look, attack, aim, zoom | key cluster: orbit, attack, aim, cast, recentre, interact, zoom |
| Pointer lock | requested on entering play and on canvas click | **never** requested; cursor stays free and hides after 2 s idle |
| Right-hand presets | — | **Arrows** (default) or **IJKL** |
| Camera follow default | Normal | High (camera.md §7) |
| Aim default | hold | toggle |
| Soft aim assist (ranged) | off | on (reticle sticks within 6°) |
| Pause | `Esc` (leaving pointer lock pauses) or `P` | `Esc` or `P` |

### 3.2 Scheme setting

`Auto` (default) / `Keys + Mouse` / `Two Hands`.

- **Auto**: both are live. The *active family* (used for glyphs, pointer lock and the per-scheme defaults) switches when the other family is used: a canvas click or > 40 px of mouse travel in 0.25 s → KM; any right-hand cluster key → TH. Hysteresis 0.6 s; a one-line toast the first time ("Showing keyboard prompts"). In Auto, TH never grabs the pointer; KM grabs it on click.
- **First play** (no stored controls): a two-card chooser — an illustration of a keyboard with both hands, and a keyboard plus mouse — with "You can change this any time in Pause → Controls". `Enter` picks the focused card; skipping = Auto.
- Forced schemes disable the other family's right-hand block (useful when a cat walks on the mouse).

### 3.3 What the scheme changes (and nothing else)

Glyph family; pointer lock policy; defaults for camera follow strength, aim hold/toggle, aim assist; the pause card's key list. Movement, physics and timing windows are identical (replay metrics run once, not per scheme).

---

## 4. Action map (`src/input/Bindings.js`)

Every action has an id, a label, a one-line description (shown in the Controls panel), a kind, and per-context default slots. Each action has **two keyboard slots (A, B) and one mouse slot**.

| Kind | Meaning |
|---|---|
| button | `{pressed, held, released}` with latched edges |
| axis | −1..1 built from two buttons; **last pressed wins** when both are held (A then D = right, release D = left again), never cancel to zero (P1) |
| analogLook | accumulates per frame (mouse pixels) or rate with held time (keys) |

Contexts: `foot`, `vehicle`, `swim`, `climb`, `menu`, `editor`, plus `global` (always). `swim` and `climb` inherit `foot` and override labels/behaviour only; a rebind in `foot` applies to them unless overridden.

### 4.1 Global

| Action | Keys | Notes |
|---|---|---|
| `pause` | `Esc`, `P` | `Esc` is fixed (pointer lock forces it); `P` rebindable |
| `backToEditor` | `Tab` | only in editor test-play; fixed |
| `retry` | **hold** `R` 0.6 s (radial fill on the HUD) | instant in Challenge-kit levels with "instant retry"; rebindable |
| `ruleLog` | `F9` | maker debug, test-play only |
| `photo` | from pause menu; `F2` shortcut (P3) | |

### 4.2 On foot (`foot`)

| Action | What it does (feel.md has the frame data) | Left / shared (slot A) | KM (mouse or key) | TH — Arrows preset (slot B) | TH — IJKL preset (slot B) |
|---|---|---|---|---|---|
| `moveF` `moveB` `moveL` `moveR` | run (camera-relative) | `W` `S` `A` `D` | — | — | — |
| `jump` | jump, chain jumps, wall jump, swim stroke | `Space` | — | — | — |
| `crouch` | crouch / crawl, ground pound in the air, slide on ladders | `Left Shift` | — | — | — |
| `action` | interact with what the prompt shows; otherwise dive (air / running), roll (with crouch) | `E` | — | `Enter` | `O` |
| `attack` | weapon; unarmed = spin | — | `LMB` | `/` | `H` |
| `aim` | raise aim (ranged, grapple, shield, carried prop) | — | `RMB` | `.` | `;` |
| `reload` | refill a magazine, tap again at the centre mark to finish a blaster reload early | Backquote (grave / tilde on US keyboards) | — | Backslash | Backslash |
| `cast` | cast selected spell | `F` | `MMB` (extra) | `,` | `U` |
| `swap` | next gear; **hold 0.5 s = drop** | `Q` | — | — | — |
| `tiptoe` | hold to walk slowly (3.2 m/s), never steps off ledges | `X` | — | — | — |
| `whistle` | call mount / horn | `Z` | — | — | — |
| `spell1`..`spell6` | pick spell | `1`..`6` | — | — | — |
| `spellPrev` / `spellNext` | cycle spell | — | `Shift + wheel` (P2) | `[` `]` | `[` `]` |
| `lookL` `lookR` `lookU` `lookD` | orbit camera (ramped, camera.md §6) | — | mouse move | `←` `→` `↑` `↓` | `J` `L` `I` `K` |
| `recentre` | camera behind hero | `C` | — | `Right Shift` | `N` |
| `zoomIn` / `zoomOut` | step zoom preset | — | wheel (continuous) | `;` `'` | `Y` `M` |
| `drop` | (merged into hold `swap`); separately bindable | unbound | — | — | — |

Notes:

- IJKL preset: zoom is `Y` (in) and `M` (out), both reached by the index finger; `P` stays the pause alternative.
- Changes from today: `C` is recentre (was crouch); `Q` is swap (was zoom); `Z` is whistle (was zoom out); `X` is tiptoe (was attack); `F` is cast (was action); `J`, `K`, `G`, `T`, `H`, `B`, `V` lose their fixed meanings. `Right Shift` is no longer crouch.
- `action` precedence (single press, first match): mounted → dismount rules (§4.3); interact target in range (a prompt is showing) → interact and **consume**; carrying → put down; pick-up candidate → pick up; power-up action; otherwise the dash-move (dive / roll). The dash-move never fires on the same press that an interaction consumed.
- `attack` never sets `action` any more. `consumePress(inp, 'action')` stops clearing `attack`.
- Aim toggle (TH default): press toggles; any of `attack` release after a shot + 1.5 s idle, `crouch`, or `aim` again lowers it.

Ergonomics check (both presets): the three most frequent right-hand needs are orbit, attack, interact.
- Arrows: index on `←`, middle on `↑`/`↓`, ring on `→`; `/` and `Right Shift` are one row up under the index/middle finger, `Enter` under the ring/little finger, `.` and `,` one key further.
- IJKL: fingers rest on `J K L ;`; `H` (attack) is the index finger's neighbour, `;` (aim) is held by the little finger **while** `IJKL` still orbit, `U`/`O` are one row up. This preset is recommended on keyboards whose arrow cluster ghosts (see §10).

### 4.3 Vehicles and mounts (`vehicle`)

Generic meanings; each handling class (PLAN3 §4) labels them for its own prompt strip, shown bottom-left for 4 s after mounting and in the pause card.

| Action | Ground (kart, buggy, bike, tank, mech, rail cart, sled) | Water (boat, jet ski, submarine) | Air (plane, glider, heli, hover, airship, rocket) | Creature mount | Keys (shared) | KM | TH Arrows / IJKL |
|---|---|---|---|---|---|---|---|
| `throttle` / `brake` | accelerate / brake-reverse | same | plane: pitch down / up (option "Flight pitch: push forward to dive", default on); heli, hover, airship: forward / back | run | `W` / `S` | — | — |
| `steerL` / `steerR` | steer | steer | bank + turn; hover, heli: strafe | turn | `A` / `D` | — | — |
| `hop` | hop; **hold while steering = drift** (kart); wheelie (bike) | hop / surface | rise (heli, hover, airship, sub); boost-climb (plane) | jump | `Space` | — | — |
| `special` | brake-drift / handbrake; crouch-tuck (sled) | dive (sub) | descend (heli, hover, airship, sub); airbrake (plane) | crouch / stomp | `Left Shift` | — | — |
| `use` | item / fire / horn-ram / turret fire | same | fire | mount attack | — | `LMB` | `/` / `H` |
| `aim` | turret aim (tank, mech) | — | — | aim | — | `RMB` | `.` / `;` |
| `trick` | ramp trick (tap in the air) | — | barrel roll (also double-tap `A`/`D`) | — | `F` | — | `,` / `U` |
| `lookBack` | rear view while held | same | same | — | `C` | — | `Right Shift` / `N` |
| `horn` | horn | horn | — | call | `Z` | — | — |
| `exit` | leave the vehicle: tap `action`; **hold 0.4 s** while a race or battle is running | same | same (only when landed or hovering; otherwise "bail out" hold 0.8 s) | dismount (tap `action`; `jump` still jumps the mount if `usesJump`) | `E` | — | `Enter` / `O` |
| look / zoom | orbit offset then auto-recentre (camera.md §8) | same | same | as on foot | — | mouse / wheel | orbit keys / zoom keys |

`jump` no longer dismounts by default (today it does unless `usesJump`): leaving is always `action`. P1, because accidental ejects in races are fatal.

### 4.4 Swimming (`swim`, inherits `foot`)

| Action | Surface | Underwater (pool) | Free swim (floating blob) |
|---|---|---|---|
| move keys | swim (camera-relative, horizontal) | swim horizontal | swim toward where the camera looks (W = into the screen, incl. up/down pitch) |
| `jump` | hop out / breach jump; near a ledge = boosted exit (existing) | tap = stroke up, hold = rise | rise (camera-up); within 1.2 m of the surface = exit leap |
| `crouch` | dive under | hold = descend | sink (camera-down) |
| `attack` | spin (surface splash) | swim dash (weapon if a water-usable one is held) | swim dash |
| `action` | interact / grab | interact / grab | interact / grab |
| `aim`, `cast`, `swap` | as on foot where the gear allows | same | same |

### 4.5 Climbing (`climb`, inherits `foot`)

| Action | Ladder | Net / climb wall | Pole | Monkey bars / ceiling grip | Rope |
|---|---|---|---|---|---|
| `moveF` / `moveB` | up / down | up / down | up / down | forward / back along the bars | up / down |
| `moveL` / `moveR` | lean, then side-leap with `jump` | left / right | rotate around the pole | sideways | pump the swing |
| `jump` | jump off backward; with a side key = side leap; at the top = hop up onto the ledge | same | leap away from where the hero faces; at the top = high pole jump | swing-off forward | leap along the swing |
| `crouch` | hold = slide down fast | let go | hold = slide down fast | let go | hold = slide down |
| `action` | let go (drop) | let go | let go | let go | let go |
| `attack` | — | spin (hits through the net, P3) | — | — | — |
| look / zoom / recentre | as on foot | | | | |

Ledge hang keeps today's inputs (toward or `jump` = climb, away or `crouch` = drop, away + `jump` = wall jump, sideways = shimmy).

### 4.6 Menus (`menu`) — `src/input/MenuNav.js`

Both hands always work; the mouse always works. Menu bindings are fixed in v3 (rebinding menus is P3).

| Action | Keys | Mouse |
|---|---|---|
| `navUp` `navDown` `navLeft` `navRight` | `W` `S` `A` `D` and `↑` `↓` `←` `→` (and `I` `K` `J` `L` when the IJKL preset is active) | hover moves focus (after > 4 px of travel) |
| `confirm` | `Enter`, `Space`, `E` | left click |
| `back` | `Esc`, `Backspace` | right click, or the panel's close button |
| `tabPrev` / `tabNext` | `Q` / `R`, also `,` / `.` | click the tab |
| `alt1` (panel verb: sort, favourite, equip…) | `F`, also `/` | panel button |
| `alt2` (second verb: drop, sell, details…) | `X`, also `'` | panel button |
| `pagePrev` / `pageNext` | `PageUp` / `PageDown`, `[` / `]` | wheel scrolls |
| quick pick | `1`–`9` choose the Nth visible option in dialogue choices and small lists | — |

Every panel shows its live verbs in a **footer hint bar** built from glyphs ("`E` Choose  `Esc` Back  `F` Sort").

Timing (per render frame from raw key state, **never** per physics substep, never from `input.move`):

| Parameter | Value |
|---|---|
| Tap | exactly one move on key-down |
| Initial repeat delay | **320 ms** |
| Repeat interval | **110 ms** (≤ 7 moves in the first second) |
| Long-hold acceleration (P2) | after 1.5 s held: 70 ms (long lists only; never on tabs or sliders) |
| Sliders | tap = 1 step; held = 110 ms repeat; `Shift` held = × 5 step |
| Wrap-around | a tap at the end wraps; a **held repeat stops at the end** (no overshoot loops) |
| Opposite keys | last pressed wins |
| Open guard | a panel ignores `confirm`/`back` until the key that opened it is released, and for 120 ms after opening |
| Close guard | the key that closed a panel is consumed until released (no jump on leaving a shop with `Space`) |
| Stale drop | presses made while paused/hidden are dropped (existing `STALE_MS`) |
| Focus memory | each panel remembers its last focused item per session; first focus = first enabled item |
| Disabled items | focusable (so the hint bar can say why), `confirm` plays a soft "no" tick |
| Grid navigation | moves to the geometrically nearest item in that direction; rows remember the column |
| Scroll | focused item is scrolled into view with a 1-row margin, eased 90 ms |
| Sounds | move tick, confirm, back, error; rate-limited to one per 60 ms |

`MenuNav` API (for Wave 2 migration of garage, satchel, shop, stable, style, fusion, stickers, party, NPC dialogue, pause, title, file select, world map):

```js
const nav = createMenuNav({ items, columns?, wrap?, onMove, onConfirm, onBack, onTab, onAlt, hints });
nav.open(); nav.close(); nav.setItems(list); nav.focus(i);    // driven by MenuNav's own rAF tick
```

Panels stop reading `ctx.input` altogether; while any panel is open the play `Input` reports neutral values (extends `anyPanelOpen()`).

### 4.7 Editor (`editor`)

Existing keys stay (muscle memory); they move into the action map so the Controls panel can **list** them (read-only in v3; rebindable P3) and so conflicts with registered tools are detected at registration (`src/editor/tools/registry.js`).

| Group | Action | Keys (existing) |
|---|---|---|
| Tools | Select / Place / Paint area / Path brush / Scatter brush / Erase | `V` / `B` / `N` / `L` / `K` / `X` |
| | Eyedropper | `Alt + click` |
| | Back to Select / deselect | `Esc`, right-click |
| Building | Rotate 90° / back | `R` / `Shift R` |
| | Turn 15° | `Q` / `E` |
| | Layer down / up | `[` / `]` |
| | Off-grid while held | `Shift` |
| | Snap on/off | `G` |
| | Raise / lower / drop to ground | `PgUp` / `PgDn` / `End` |
| Selecting | Add / remove | `Shift + click` / `Ctrl + click` |
| | Box select / select all | drag empty space / `Ctrl A` |
| | Move / rotate / size gizmo | `1` / `2` / `3` |
| Editing | Undo / redo | `Ctrl Z` / `Ctrl Y`, `Ctrl Shift Z` |
| | Duplicate / copy / paste / delete | `Ctrl D` / `Ctrl C` / `Ctrl V` / `Del`, `Backspace` |
| | Nudge | arrow keys |
| | Save / save selection as stamp | `Ctrl S` / `Ctrl Shift S` |
| Brushes | Finish / remove last point / cancel | `Enter`, double-click, right-click / `Backspace` / `Esc` |
| | Spacing or radius | `-` / `=` |
| Camera | Orbit | right-drag |
| | Pan | middle-drag, `Space + drag`, `Shift + right-drag`, `W A S D` (`Shift` = faster) |
| | Zoom | wheel |
| | Focus selection | `F`, double-click |
| Play | Play from the start / test from here / back to editor | `P` / `Shift P` / `Tab` |
| Help | Cheat sheet | `?`, `F1` |

Additions proposed here (final say: `editor_ux.md`):

| Pri | Action | Key | Why |
|---|---|---|---|
| P1 | Orbit without a right button | `Alt + drag`; `,` / `.` orbit 15° steps | trackpads |
| P1 | Zoom without a wheel | `Shift + =` / `Shift + -`; pinch on a trackpad arrives as `ctrl+wheel` and must zoom the view, not the page | trackpads |
| P1 | Pan faster / vertical pan | `Shift` (existing) / `Space + W`/`S` moves the layer plane | big worlds |
| P2 | Motion tool / Wire (rules) tool / Terrain sculpt / Water brush / Camera volume | `M` / `J` / `T` / `U` / `Y` | new v3 tools, all on free letters |
| P2 | Group selection as… / hide selection | `Ctrl G` / `H` | rules workflow |
| P2 | Uniform scale step | `Shift + [` / `Shift + ]` | no gizmo dragging on a trackpad |
| P2 | Command search | `Ctrl K` (`?` and `F1` stay help) | find any tool or part by name |

Editor key repeat for nudge / layer / raise uses the same 320 / 110 ms timing as menus (today it uses OS repeat, which differs per machine).

---

## 5. Input pipeline

```
DOM events → RawState (codes down + timestamps, mouse buttons, movement, wheel)
           → Bindings.resolve(context)  → actions {pressed, held, released, heldTime}
           → Input facade (same fields as today + new ones) → PlayerController / vehicles / camera
           → MenuNav (separate consumer of RawState; never the facade)
```

| Rule | Spec | Pri |
|---|---|---|
| Physical keys | bindings store `KeyboardEvent.code` (layout independent); labels via `navigator.keyboard.getLayoutMap()` when available, else a US label table | P1 |
| Latched edges | keep: a press between polls is seen at the next poll and stays until `clearEdges()` | P1 |
| Stale drop | keep `STALE_MS` 250 | P1 |
| Opposite directions | last pressed wins (`A`+`D`, `W`+`S`) | P1 |
| Diagonals | normalised (‖move‖ ≤ 1) | keep |
| Facade fields kept | `move`, `moveTap`, `jump`, `crouch`, `action`, `attack`, `aim`, `cast`, `swap`, `drop`, `whistle`, `respawn`, `spellSel`, `spellCycle`, `zoom`, `usingGamepad`, `lookActive`, `enabled` | P1 |
| Facade fields new | `lookMouse {dx, dy}` (pixels), `lookKeys {x, y, heldX, heldY}` (−1..1 and seconds held), `recentre`, `zoomStep` (−1/0/+1), `tiptoe`, `lookBack`, `trick`, `family` ('km' / 'th' / 'pad'), `context` | P1 |
| `look` (legacy) | kept for old consumers: mouse pixels only; key orbit no longer faked as pixels | P1 |
| Text fields | no gameplay action fires while an `<input>`, `<textarea>` or contenteditable has focus (existing) | keep |
| Browser defaults to suppress in play | `Space`, arrows, `/`, `'` (quick find), `Backspace`, `Tab`, wheel, context menu | P1 |
| Never bindable | `Esc`, `Tab`, `F1`–`F12`, `Ctrl`, `Alt`, `Meta`, `CapsLock`, OS keys | P1 |
| Focus loss | window blur / visibility change releases everything and pauses (KM: pointer-lock loss already pauses) | P1 |
| Pointer lock refused | KM falls back to right-drag look (existing) and shows a one-line hint | keep |
| First locked mouse event | ignored; per-event movement clamped to 300 px (existing) | keep |
| Mouse buttons | LMB/RMB act only while pointer-locked (KM); in TH a canvas click does nothing in Forced TH, switches family in Auto | P1 |
| Input record / replay | `Input.snapshot()` / `Input.feed(frame)` serialise the facade per fixed step for `dev/qa/replay.mjs` | P1 |
| Gamepad | unchanged mapping; glyph family `pad` (P3: pad glyph art; until then text labels) | as-is |
| Touch | **deleted**: no overlay, no `usingTouch`, no coarse-pointer branches, no on-screen pause button | P1 (0A) |

---

## 6. Rebinding UX (`src/ui/ControlsPanel.js`)

Opened from Pause → Controls, Title → Options, and the editor's help dialog. Fully usable with keys alone and with the mouse alone.

### 6.1 Layout

Tabs: **Scheme** · **On foot** · **Vehicles** · **Swim and climb** · **Menus** (read-only) · **Editor** (read-only) · **Camera** (options of camera.md §12).

- **Scheme tab**: three large cards (Auto / Keys + Mouse / Two Hands) with a keyboard diagram that lights up the keys of the focused card; Two Hands shows the Arrows / IJKL preset toggle. Below: aim hold/toggle, aim assist, "Hold to retry" on/off.
- **Binding tabs**: one row per action: label, one-line description, slot A, slot B, mouse slot. Actions are grouped (Move, Core, Combat, Camera, Extras). A keyboard diagram at the top highlights the focused row's keys and shades every key in use (free keys are visibly free).
- **Try it strip** (bottom): lights up the action names as you press keys, so a binding can be checked without leaving the panel.

### 6.2 Capturing a key

| Step | Behaviour |
|---|---|
| Start | `confirm` on a slot → the slot pulses and reads "Press a key…" |
| Capture | first non-modifier `keydown`; a lone `Shift` is captured on its `keyup`; mouse slot captures LMB / RMB / MMB / wheel up / wheel down |
| Cancel / clear | `Esc` cancels; `Backspace` or `Delete` clears the slot; 6 s without input cancels |
| Refused keys | shake + inline note "That key belongs to the browser" (list in §5) |
| Conflict (same context, or `global`) | no popup: the row shows inline "`/` is Attack. **Swap** · **Replace** · **Cancel**" (focus on Swap). Swap exchanges the two slots; Replace leaves the other action's slot empty |
| Cross-context reuse | allowed and normal (`Space` = jump on foot and hop in vehicles); shown with a small link icon |
| Required actions | move ×4, `jump`, `action`, `pause` may not end with zero bindings: Replace is disabled, note "Jump needs a key" |
| Feedback | soft click on capture; the keyboard diagram updates immediately |

### 6.3 Resets and storage

- "Reset this row" (focused row, `alt2`), "Reset this tab", "Reset everything" (inline two-step button: label changes to "Sure? Press again", reverts after 3 s). No `confirm()` dialogs.
- Storage key `toybox.controls.v1`, wrapped in try/catch with an in-memory fallback (sandbox may throw):

```json
{ "v": 1, "scheme": "auto", "thPreset": "arrows",
  "binds": { "foot": { "attack": { "a": null, "b": "Slash", "m": "LMB" } } },
  "opts": { "mouseSens": 1, "keyLook": 1, "keyLookStyle": "smooth", "invertX": false, "invertY": false,
            "follow": null, "zoom": "normal", "fov": 60, "shake": 1, "fallLook": true,
            "aimMode": null, "aimAssist": null, "holdRetry": true } }
```

Only differences from defaults are stored (`null` = scheme default), so new default bindings in later versions reach existing players. Unknown codes on load are dropped with a console note, never a crash.

- Profiles (P2): "Default", "Left-handed" (mirrors the left block to `IJKL` + `;` area and orbit to `WASD`), plus one "Custom" slot per scheme.
- A game made in Toybox may ship **suggested bindings** in its GameProject (P3); the player's own always win.

---

## 7. Glyph prompts (`src/input/glyphs.js`)

`glyph(actionId, { context?, family?, form? }) → { kind:'key'|'mouse'|'pad', label, wide, html }` and `glyphText(template)`.

| Rule | Spec | Pri |
|---|---|---|
| Templates | all player-facing strings use tokens: `"{action} Talk"`, `"Hold {crouch} to slide down"`; `glyphText` expands them for the active family | P1 |
| Lint | `dev/qa/text.lint.mjs` fails on literal key names in strings (`/\b(press|hold|tap)\s+(E|F|Space|Shift|LMB|RMB|…)\b/i`) outside `src/input/` | P1 |
| Family | follows the active family (§3.2) with 0.6 s hysteresis; all visible prompts re-render on change | P1 |
| Which slot | TH family shows slot B if bound, else slot A; KM shows the mouse slot if bound, else slot A | P1 |
| Keycap look | rounded square 26 px (HUD) / 20 px (inline text), 2 px bottom lip, white on ink; single characters centred; named keys (`Space`, `Shift`, `Enter`) use a wide cap with a short word or icon (⏎ ⇧ ␣ as vector icons, not font glyphs); arrows are drawn triangles | P1 |
| Mouse look | mouse outline with the relevant button filled; wheel shows a chevron; "move mouse" shows four small arrows | P1 |
| Forms | `tap` (plain), `hold` (ring that fills over the hold time), `mash` (bouncing cap), `double` (×2 badge), `combo` (`{crouch}+{jump}` with a plus) | P1 hold/combo, P2 mash/double |
| Unbound | shows a dashed empty cap; the prompt adds "(unbound)" and the pause card links to Controls | P1 |
| World prompt bubble | appears above the interactable when it is the current `action` target (nearest within range and within 120° in front); pop-in 0.12 s; **one bubble at a time**; text = glyph + verb ("`E` Open", "`E` Ride", "`E` Talk") from `def.promptVerb` | P1 |
| Context strip | bottom-left, glyph + verb pairs for the current context when it changes (mounting a vehicle, grabbing a ladder, entering water, raising aim); auto-hides after 4 s; the pause card always lists the same verbs | P1 |
| First-use coaching | the first time a move becomes possible (first wall touched in the air, first ladder, first ledge hang) a single prompt shows once per save: "`Space` Wall jump"; controlled by a level setting "Coaching prompts" (on / off / first level only) | P2 |
| Pause card | generated from the action map for the active family and current context; replaces today's hard-coded list | P1 |
| Maker text | sign, dialogue and tutorial parts accept the same `{action}` tokens; the text editor offers an "insert key" dropdown | P2 |

---

## 8. HUD changes tied to controls

| Change | Pri |
|---|---|
| Remove the on-screen pause button and every `(pointer: coarse)` rule (touch purge, PLAN3 1.3) | P1 |
| "Tab back to editor" hint uses a glyph and shows only in editor test-play | P1 |
| Hold-to-retry radial at screen centre-bottom while `R` is held | P1 |
| Aim reticle shows a small "toggle on" pip in TH | P2 |
| Scheme toast on family switch (once per session) | P1 |

---

## 9. Test metrics

| Harness | Check | Pass |
|---|---|---|
| `dev/qa/menu.nav.mjs` | every registered panel at 30 / 60 / 144 fps: a 50 ms tap = exactly 1 move; a 1 s hold = 1 + ⌊(1000 − 320)/110⌋ = 7 moves (≤ 8); held repeat never wraps; opposite keys = last pressed | all panels |
| | open with `E`, keep holding 2 s: 0 confirms; close with `Space`: hero does not jump | 0 leaks |
| `dev/qa/bindings.test.mjs` | no two actions share a key within a context (defaults of both schemes and both TH presets merged) | 0 conflicts |
| | every action in every context has ≥ 1 binding in KM and ≥ 1 in TH that needs no mouse | 100 % |
| | left-hand defaults use `W A S D Q E R F Z X C`, `Space`, `ShiftLeft`, digits 1–6, Backquote for Reload and `T G V B` for Extras | pass |
| | storage round-trip; corrupted/unknown JSON falls back to defaults; `localStorage` throwing is survived | pass |
| | swap / replace / clear / reset flows keep required actions bound | pass |
| `dev/qa/input.edges.mjs` | a 5 ms tap is seen exactly once at 30 / 60 / 144 fps with 1–8 substeps; `A`+`D` sequences follow last-pressed; blur releases all | pass |
| | `attack` press never produces `action`; an interaction consumes exactly its own press | pass |
| `dev/qa/text.lint.mjs` | no literal key names in UI strings; every action has label + description | pass |
| `dev/qa/replay.mjs` | each showcase golden replay is authored once and passes under both families (identical facade stream) | pass |
| Scheme parity bot | the same five levels cleared by a bot restricted to TH actions with **zero look input** and by a bot using KM with mouse look; completion times within 10 % | pass |
| Human checklist `docs/qa/controls.md` | each scheme through the same 5 levels; rebinding every row once; three laptops (one known 2-key-rollover membrane keyboard) | sign-off |

---

## 10. Keyboard hardware notes (for QA and defaults)

- Many laptop membranes register only some 3-key combinations. Default chords used in play are: `W`+`A/D`+`Space`, `Left Shift`+`W`+`Space`, `W`+`Space`+`E`. These are among the combinations laptop matrices are usually built to support, but the arrow cluster is commonly weak with `Space` (for example `↑`+`←`+`Space`). Mitigations: orbiting is never required while jumping (camera follow High in TH); the IJKL preset avoids the arrow cluster; the QA checklist includes a rollover probe page in `dev/qa/` that reports which default chords fail on the test machine.
- Trackpads: "tap to click" palms cause stray clicks. In Forced TH the canvas ignores clicks; in Auto a single stray click only switches glyphs and asks for pointer lock, which a second deliberate click confirms.
- International layouts: defaults are physical positions; the diagram and glyphs show the user's legend when the browser exposes the layout map.

---

## 11. Priorities and dependencies

| Pri | Item |
|---|---|
| P1 | Touch purge; `Bindings.js` action map + contexts + conflict detection + storage; both schemes live with family auto-switch; TH Arrows and IJKL presets; interact/attack separation; last-pressed axes; `MenuNav` with 320/110 timing and guards; `ControlsPanel` (scheme, rebinding, camera options); `glyphs.js` + token templates + pause card; hold-to-retry; vehicle `exit` on `action` only; record/replay hooks |
| P2 | Tiptoe; long-hold menu acceleration; profiles (left-handed, custom); coaching prompts; maker text tokens; editor additions for trackpads and new tools; aim assist tuning |
| P3 | Rebindable menu and editor keys; gamepad glyph art; per-game suggested bindings; `F2` photo shortcut |

| Depends on | For |
|---|---|
| Camera stream | consumes `lookMouse`, `lookKeys`, `recentre`, `zoomStep`, `lookBack`; owns the Camera tab's option semantics |
| Feel stream | consumes `tiptoe`, the `action`/`attack` split, `heldTime`; defines per-state prompt verbs |
| HUD shell (Wave 2) | world prompt bubble, context strip, hint bars |
| Menu migration (Wave 2) | every panel moved to `MenuNav` |
| Rules / parts | `def.promptVerb`, interact range, `consumePress` semantics |
| QA skeleton (0D) | `menu.nav`, `bindings.test`, `input.edges`, `text.lint`, replay |
| Game layer | options reachable from Title; optional suggested bindings in GameProject |
