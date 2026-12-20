# Boss Builder campaign

## Controller runs

The pilot advances a real World at 60 updates per second from seed 45. It writes movement, camera, jump and weapon buttons. Observers wrap existing methods and listen to events. They do not grant health, set a phase, advance attack timers or award a pickup. These are automated routes with knowledge of the encounter, including the locations of active hazards. They do not measure discovery or difficulty for a first-time player.

| Rows | Record | Scope |
|---:|---|---|
| 46 | [Preset fights](presets.jsonl) | All 23 authored types from the Builder and its franchise presets, each on a spherical moon and a wrapped cylinder. The two runs for each type used its default modules and health. All 98 phases committed each configured attack, with 381 total observed commits including repeats. Each fight ended at the collected goal. |
| 18 | [Maker variations](edits.jsonl) | Nine paired changes, including fire lock with the Ember Lantern, turning the pitch into a flooded arena, a custom beat sequence at Sharp pace, a Moon Sickle reveal against copies, and actual walls for Rootsnap and Juggernaut. Both wall fights observe a guarded hit and damage after a crash. The first two sheets together exercise all 12 patterns and 20 attack modules. |
| 8 | [Pillar fights](pillars.jsonl) | Strawgantua, Mega Mungo, The Hollow Moon and The Drowned Dreadnought. Each route stood on a real 2.2 m slam pillar, landed a damaging stomp from it, witnessed all configured moves in all three phases, and reached the reward. The pilot could use the gun for the rest of the fight. |
| 1 | [Midnight Express attempt](column-first-pass.jsonl) | The first column run with the latest projectile trajectory ended in player defeat after all three phases. A faster change of strafing direction and a slightly slower sidestep enabled both winning runs. The encounter kept its normal rules. |

Run from the source folder with Node.

```sh
node dev/qa/boss45/run.mjs boss_core champ_maestro champ_unbeaten gloom_madame gloom_the_grandfather gulch_inspector gulch_overland meadow_boss realm_gatewarden realm_hollow realm_vault star_hollow star_warden stomp_boss tide_bosun tide_drowned volt_dj volt_midnight
node dev/qa/boss45/run.mjs --case=wrecker,tide,lock,device,rope,prism,sharp,rootsnap,juggernaut,straw,mungo,moon,dread
```

Default reruns can have different timings after integration of other changes. The preset and edited trials in this folder include the preserved projectile centre and subsequent measured lob solver. They predate the later stationary pickup alignment. A raw victory alone is insufficient. Inspect the issues list, attack and gate events, HUD before damage, hit history, field and actual reward.

## Rebound finding

[Four initial cylinder attempts](pillars-before.jsonl) reached a high pillar and then fell beyond the 8 m field during a fully held chained jump. [Cutting the jump shorter](pillars-short.jsonl) reached three giant heads. A forced 13 m/s upward rebound could still throw the hero out of the field. Those runs had a 1,750-frame diagnostic limit, and none is counted as a win.

The revised response estimates the headroom and conservative pull available above the current contact and reduces the automatic bounce only on a Climb the Giant counter. The normal PlayerController still upgrades a held or buffered Jump. Launching deliberately or making an especially high jump can still leave a shallow field. For raised arenas, the Field reach tooltip suggests leaving extra space above the highest platform. The preset's 8 m reach, gravity strength and jump tuning remain intact during these tests. The column pilot uses a short jump cut and waits briefly after a sideways landing on The Hollow Moon.

## Deliberate interventions

[129 controls](controls.jsonl) use direct actions on live actors. Run `node dev/qa/boss45/controls.mjs`. These include issued attacks, cancel and sleep, interrupted effects, changing ownership to represent a reflected shot, direct impacts, generator destruction, HP set just below a known repair ceiling, and moving the player up for a separate rebound check. No control counts as a win.

- The [earlier checks](../BuilderControls.md) cover 78 of these combinations. Repeating the 21 marked lobs after projectile-centre preservation and sampled falloff gave a maximum 0.045 m miss at 7.2 m. This test uses unobstructed targets. Intervening actors and walls can intercept a live shot.
- Three repair tests capped two support casts at the current phase's ceiling. Nine checks distinguished a real pull or launch during an active tug from an ordinary slash.
- Twenty-four floor tests verified eight matching terrain types under three gravities. Defeat removed the boss's patch while preserving independently owned and placed patches at the same location.
- Nine projectile controls verified removal of the attacker's own shots at sleep, death and quiet removal. A shot already returned to the player stayed alive.
- Six elevated rebound controls checked held and released Jump on flat ground, moon and column. At five metres of launch height, holding Jump retained 16 m/s in all three.

## Forms, poses and editor controls

[Initial measurements](models-before.jsonl) showed 13 of 23 forms with unchanged model bounds at Size 1 and Size 4. Twenty ignored the Builder colour. The [new measurements](models.jsonl) include 69 live-world checks over 172 frames apiece plus separate editor builds. Each type changed its intended material, scaled visible bounds and collision body consistently, and animated during the opening warning. Default size runs use the moon. Extremes use the cylinder. A default look may include horns, sails, guns and held tools outside the damage body. These checks do not promise limb-perfect collision.

Use `node dev/qa/boss45/bodies.mjs` for numerical checks and `node dev/qa/boss45/gallery.mjs PATH_TO_OFFLINE_HTML OUTPUT_FOLDER` for the staged editor views. The latter uses normalized framing, a fixed studio camera and explicitly selected attack poses. The submitted controller runs have no pose injection.

The existing Builder Size changes the rig and gameplay body. Its colour paints selected materials while keeping face details and attack colours. Appearance settings remain independent. No extra save property or new appearance override is needed. A second model pass after the studio review moved Maestro's grille onto the actual mask, joined Mascot's arms, exposed the mascot and captain faces, clarified Cobwebb's legs and moved the Dreadnought's ring away from its lantern eyes.
