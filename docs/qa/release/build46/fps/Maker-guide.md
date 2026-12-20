# First-person ranges

Open [Three Bell Run](three-bell-run.level.toybox) in the builder’s **Import** dialog. Play once, then open it for editing. Each new floor introduces a weapon and asks you to hit a striped target across the lane. The central coin trail leads to the goal. The higher coins are optional.

## Taking the shot

| Scheme | Turn and look | Fire | Aim | Reload |
| --- | --- | --- | --- | --- |
| Keys + Mouse | Mouse | Left button | Hold right button | Backquote, left of 1 on a US layout |
| Two Hands on Keys | Arrows | Slash | Tap period to toggle | Backslash |
| Two Hands on Keys with IJKL | IJKL | H | Tap semicolon to toggle | Backslash |
| Standard controller | Right stick | RT | Hold LT | D-pad down in first person with a magazine |

Move with WASD or the left stick. Tap Q or Y on the controller to swap gear. Hold to drop it. On keyboards without an accessible Backquote, open **Pause → Controls → On foot → Reload** and choose a spare key or mouse button. Check the displayed chord after remapping. A short tap of the mouse Aim button also requests a reload with a blaster.

Let a magazine refill normally or tap Reload again inside the marked interval. A perfect blaster reload finishes immediately and earns +25% damage for that load. Missing the interval adds 0.6 seconds. The standard window spans 38% to 62% of the refill time. A nearly simultaneous request when an empty magazine starts reloading gets a short grace period. The aiming ring also shows bow charge. Let go of Fire to shoot a drawn bow.

When the weapon pulls back and the obstruction marker appears, move clear of the wall. A scoped view hides your hands, but a close wall can still stop the shot.

## Three Bell Run

| Station | Stand | Loaded / total | Reload | Where to aim |
| --- | --- | ---: | ---: | --- |
| Copper | Longleaf Musket | 1 / 3 | 1.43 s | Hit the right target once. When the gold line turns red, the sniper has committed. Sidestep. |
| Willow | Ribbon Pistol | 3 / 14 | 0.80 s | Land two separate hits on the left. Move between the fan’s slow shots. |
| Aurora | Aurora Rail | 2 / 7 | 1.68 s | Hit the right target twice, reload and hit it once more. There is time for a normal reload. |

The Bullseye Relay allows 3.4 seconds **between** hits. Its 0.19-second contact cooldown prevents a volley from counting as a whole sequence. A successful chain pulses a Bell channel, such as `WillowBell`. A latch stores that pulse on `WillowGate`. The door and Fan Battery read the same channel, so both change together. The latch keeps the lane open after the relay resets.

To repeat the lane, connect a switch to `WillowReset` and allow the door to close clear of the player. To make misses matter, use `WillowStock` from Field Supplies as a second signal for a lamp or counter. Each station has its own Bell, Gate, Reset and Stock names.

The supply pad gives up to two magazines of spare rounds. Stay on the pad to collect another refill after two seconds. It stops when the loaded and spare rounds together reach the stand’s total. Each magazine of a clipless finite weapon counts as a fifth of its supply, rounded up. A fully stocked player can heal instead. A pad that gives nothing stays ready and sends no signal.

## Build another range

1. Select the first-person view for the level or place a View Zone and select first person there. Choose a field of view between 55° and 100°. To narrow a single room, enable **Custom lens** on that zone. Other first-person rooms inherit the level angle.
2. Under **Two-hit recovery**, choose 2–30 seconds. An injury starts a visible countdown. A second hit during that time kills, and a heart clears the warning. Set **Red tint** to zero to keep the warning without the red border. RPG health takes priority when present. A manual retry cannot erase an active injury.
3. Place a ranged weapon. Turn on **Tune weapon** to reveal the controls supported by that model. A tuned stand replaces earlier adjustments to that weapon. A plain stand adds ammunition and preserves the adjustments. When moving the weapon between areas, local balance applies to its original values.
4. Add Field Supplies near a retreat route. Choose 1–8 magazines and a refill delay of 1–90 seconds. Leave space to approach and turn. Tie **On use** to the reward that should happen only after a pickup.
5. Add a Bullseye Relay, choose 1–12 hits and allow 0.3–12 seconds between them. Aim through the sight line before placing cover. For a multi-hit target, allow time to reload or give the player a way to land the whole sequence in one magazine.
6. Face a Sniper Nest or Fan Battery across the approach. Adjust **Lock time**, **Recovery** and **Sight range** before raising damage. A Spotter Drone can announce a lock without shooting. Pair **Sleep while ON** with the door’s channel to reward a successful shot.

### Stand settings

| Adjustment | Range | What to watch |
| --- | --- | --- |
| Pickup rounds | ×0.10–4 | Includes the loaded magazine. A small total can leave the first magazine partly empty. |
| Magazine size | ×0.25–4 | Adds room without adding rounds. |
| Reload time | ×0.20–3 | Low values speed up refills and shorten the timing window. |
| Fire rate | ×0.25–3 | Drawing, winding and cooking still take time. |
| Shot spread | ×0–3 | Zero removes scatter. Spread tops out at 150°. |
| Damage | ×0.25–4 | Applies before defences. A pure push stays nonlethal. |
| Aim field of view | ×0.50–1.40 | Multiplies the weapon’s native zoom. A final angle of half the room’s normal lens or less gives a scope. |

### Pick the job before choosing the weapon

| Weapon | Loaded / total | Reload | Try it here |
| --- | ---: | ---: | --- |
| Firefly Flintlock | 1 / 18 | 1.45 s | Push a heavy foe off a narrow bridge with one decisive shot. |
| Longleaf Musket | 1 / 15 | 2.20 s | Wait for four targets to line up on a causeway. |
| Bellmouth Blunderbuss | 1 / 20 | 1.80 s | Catch a crowd at the door with a short, wide nine-pellet fan. |
| Canyon Revolver | 6 / 48 | 1.50 s | Use a side wall to reach a target around a corner. |
| Ribbon Pistol | 12 / 96 | 0.80 s | Split single shots between several timing gates. |
| Hornet SMG | 28 / 196 | 1.35 s | Fire short bursts at a moving swarm. |
| Spruce Carbine | 20 / 140 | 1.60 s | Track a crossing at medium distance with sustained fire. |
| Boardwalk Shotgun | 5 / 40 | 2.10 s | Stop a charge with six pellets in a tighter group. |
| Lookout Rifle | 4 / 28 | 2.40 s | Use the strongest native scope to catch a second target behind the first. |
| Prism Repeater | 14 / 112 | 1.60 s | Use four bounces inside a zigzag corridor. |
| Comet Lobber | 3 / 21 | 2.00 s | Arc a splash over a low wall. |
| Wisp Beacon | 6 / 36 | 1.80 s | Send slow seeking lights after a moving target. |
| Aurora Rail | 2 / 20 | 2.10 s | Fire through a deep column and use cover while reloading. |

These are stock values. Individual stand settings, traits and game balance can change the actual load and effects.

## Rendering contact sheets

For a source build with the test dependencies installed, open a terminal in the project directory. Put the matching offline package one directory above it. This command uses a Firefox display with WebGL to equip every handheld in a running game and save the first-person poses.

```sh
node dev/qa/fps46_browser.mjs --browser firefox --file ../Toybox-Builder.html --only palms --out ../handheld-poses
```

On a Linux server with a virtual display, start with

```sh
xvfb-run -a -s "-screen 0 1920x1080x24" node dev/qa/fps46_browser.mjs --browser firefox --file ../Toybox-Builder.html --only palms --out ../handheld-poses
```

Open `hands-01.png` through `hands-16.png` from the output directory at original size. Each image labels the weapon ID below its pose. Check whether the hand grips the handle, the working end points in the right direction and the weapon has a recognisable outline. Use `--only gallery` in place of `--only palms` for full frames of the range weapons and a selection of older grips and charge actions. Run without `--only` and add `--all-grips` to reproduce the whole Firefox J suite.
