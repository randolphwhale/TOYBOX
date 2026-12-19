# Toybox Builder: architecture plan (by Fable) + Phase 0 contracts

Browser 3D platformer level editor. Toy-box creative mode where what you build plays like a bright, chunky 3D platformer. ORIGINAL game only: no Nintendo/Disney names, characters, or look-alike assets. Bright flat/toon low-poly primitives, procedural geometry only (no asset files). Three.js 0.170 + Vite, plain JS ES modules. Runs in a sandboxed iframe with CSP: no runtime network fetches, no alert/confirm/prompt, no downloads; pointer lock and audio only from click handlers; localStorage may throw (try/catch).

## Conventions
- Metres, Y up, 1 m grid, 0.5 m height steps. `part.pos` is the bottom-centre of the part.
- Every mesh, collider and entity is authored in LOCAL space, origin at bottom-centre, unrotated, unscaled. Front = +Z. Yaw 0 faces +Z.
- World and editor apply pos/rot/yaw/scale to the root object and colliders. Defs never do.
- Streams never edit files they do not own. Contract gaps go in your handback, not in a shared file. You may ADD new files inside your own folder/prefix.
- `npm run build` (vite build) must pass before handback.

## Files and owners
```
src/main.js App.js registry.js sampleLevel.js core/*        INT (integrator)
src/collision/*  play/{World,Entity,Actor,GameState,Signals}.js     A Engine
src/play/{Input,PlayerController,PlayerModel,ThirdPersonCamera,powerups}.js   B Player
src/parts/enemies.js parts/projectiles.js                    C Enemies
src/gfx/* audio/Sfx.js parts/{land,water,items,pickups}.js   D Scenery & presentation
src/parts/{contraptions,obstacles,vehicles}.js               E Mechanisms
src/editor/* src/ui/*                                        F Editor & UI
```
Read the seed files in src/ before you start: they define the frozen public APIs (core/constants.js, core/LevelStore.js, core/math.js, core/Events.js, collision/shapes.js, play/Entity.js, play/Actor.js, gfx/meshkit.js, App.js, registry.js).

## Level JSON (single source of truth; play mode never mutates it)
```js
{ version:1, name:"My Level", settings:{ sky:"day"|"sunset"|"night", killY:-30, timeLimit:0 },
  parts:[ { id:"p12", type:"moving_platform", pos:[x,y,z], rot:0..3 /*Y quarter turns*/, yaw:0 /*extra degrees*/,
            scale:[1,1,1], props:{ offset:[0,0,6], speed:3 } } ] }
```
LevelStore (core/LevelStore.js): getLevel, load, toJSON, addParts, removeParts, patchParts([{id,patch}]), get(id), nextId, setSettings, setName, on('added'|'removed'|'changed'|'reset'|'settings', fn), static validate(json)->{ok,errors,level}.

## Part registry entry (each parts/*.js default-exports an array of these)
```js
{ id:'spring', category:'contraptions', label:'Spring Pad', description:'Bounces you high',
  size:[2,0.5,2],            // unscaled bounds: ghost, selection box, grid footprint
  scaleMode:'none'|'xyz'|'xz'|'radial'|'uniform',
  max: undefined | 1,        // e.g. the start marker
  hidden: false,             // true = not in palette (projectiles, spawn-only things)
  props:{ power:{type:'number',label:'Bounce',default:24,min:8,max:40,step:1} },
      // prop types: number | bool | select{options:[...]} | color | vec3 | channel | text | parttype{category}
  buildMesh(part, kit) -> Object3D,   // kit = gfx/meshkit.js `kit`; also used for thumbnail and editor ghost. Must be cheap & pure.
  colliders(part) -> ColliderDesc[],  // static shapes, local space (optional)
  create(part, ctx) -> Entity,        // optional; omitted => World wraps mesh + colliders in a static Entity
  editorGizmo(part, kit) -> Object3D  // optional, e.g. path line + end ghost for moving platforms
}
```
`part.props` may be missing keys: always read with defaults (`props.speed ?? 3`). Editor fills defaults from `def.props[k].default` on placement.

## Entity / Actor (play/Entity.js, play/Actor.js — A implements internals, API frozen)
Entity fields `{id, part, def, ctx, object3D, colliders[], pos(Vector3), yaw, scale, alive}`. Optional hooks:
- `update(dt, ctx)`
- `onPlayerContact(player, contact, ctx)`, `contact = {kind:'ground'|'side'|'head'|'overlap'|'stomp', normal, collider}`
- `onHit(hit, ctx)`, `hit = {kind:'stomp'|'pound'|'fire'|'star'|'shell'|'dive'|'explosion'|'crush', from, dir}`
- `onSignal(channel, on, ctx)`
- `dispose()`
Movers call `this.setPose(pos, yawRad)`; World syncs object3D + colliders and derives per-collider velocity, which carries riders. `this.object3D` is placed by World at pos/yaw/scale each frame (entities animate CHILDREN of object3D freely).
Actor (extends Entity) for enemies, logs, shells: `body {pos, vel, radius, height, stepHeight, grounded}`, `gravity`, `hp`, `stompable`, `contactDamage`, override `think(dt, ctx)`; default `update` = think + `physicsStep` (gravity + world.moveBody). Helpers `ledgeAhead(dist)`, `dirToPlayer()`, `distToPlayer()`, `facePlayer(rate, dt)`, `die(style)` ('squash'|'poof'|'launch'), default `onHit` (hp--, die) and default `onPlayerContact` (stomp => onHit stomp + player.bounce; side => player.hurt(contactDamage)). Player-vs-actor: World calls `onPlayerContact` with kind 'stomp' when `player.vel.y < 0` and feet above `actor.top - 0.35*height`, else 'side'. When the player is invincible (starshine) World calls `actor.onHit({kind:'star'})` instead.
Mountable (vehicles): Entity with `mountable:true`, `seatOffset:[x,y,z]`, `drive(input, dt, ctx)`, `onMount(player)`, `onDismount(player)`. Player presses action near it (within 1.8 m) to mount.

## Runtime ctx (one per World, passed to every hook)
```js
ctx = { scene, root /*Group all play objects go under*/, time, level, kit, registry,
  player,                                   // PlayerController instance (API below)
  input,                                    // Input instance
  world: { moveBody(body,dt), groundAt(x,z,yFrom,maxDrop)->{y,normal,collider}|null, raycast(o,dir,max,mask)->{dist,point,normal,collider}|null,
           overlapCylinder(pos,r,h,mask)->Collider[], entitiesInRadius(pos,r,filter)->Entity[],
           waterAt(pos)->{surfaceY}|null, addCollider(desc,owner)->handle, removeCollider(handle) },
  spawn(type,{pos,rot,yaw,props,vel})->Entity, despawn(entity),
  events:{on,off,emit},   // names in core/constants.js EVENTS
  signals:{get(ch), set(ch,bool), toggle(ch)},          // channels 'A'..'H'; entities with onSignal get notified
  audio:{play(name,{pitch,volume,pos})},                // names in SFX_NAMES
  particles:{burst(kind,pos,opts)},                     // kinds in PARTICLE_KINDS; opts {count,color,speed,size}
  game:{coins,keys,stars,hearts,maxHearts,time, addCoins(n), addKey(), useKey()->bool, addStar(), heal(n),
        setCheckpoint(pos,yaw), win(), toast(text)},
  camera:{yaw, shake(amount,ms)} }
```
Collider handle (runtime): `{desc, owner, enabled, flags, worldTop(x,z), vel:Vector3, angVel}` — A defines the rest.

## Player API (B owns, everyone consumes)
State: `pos` (feet, Vector3), `vel`, `radius`, `height`, `yaw`, `grounded`, `groundCollider`, `state` (string), `invincible` (bool), `isPounding`, `isDiving`, `isSwimming`, `mounted` (entity|null), `dead`.
Methods: `hurt(n,{from:Vector3,knockback})`, `kill(reason)`, `bounce(vy)` (stomp/spring; holds jump => higher), `launch(vec3,{lockMs})` (cannons, springs with direction), `teleport(pos)`, `addExternalVelocity(vec3)` (per-substep: wind, conveyor; consumed each step), `givePowerup(id)`, `hasPowerup(id)`, `clearPowerups()`, `mount(entity)`, `dismount()`, `respawn(pos,yaw)`.
Construction: `new PlayerController(ctx, {pos, yaw})`, `fixedUpdate(dt, input)` per substep, `frameUpdate(dt)` per frame (model animation, blob shadow), `object3D`, `dispose()`.
Input: `new Input(domElement)`; `poll(dt)` once per frame; fields `move:{x,z}` (x right, z forward, len<=1, raw stick, NOT camera-relative), `jump:{pressed,held,released}`, `crouch:{pressed,held}`, `action:{pressed,held}`, `respawn:{pressed}`, `look:{dx,dy}` (pixels since last poll), `zoom` (wheel delta); `clearEdges()` after the first substep; `dispose()`.
Camera: `new ThirdPersonCamera(threeCamera, ctx)`; `update(dt, input)`; `yaw`; `shake(amount, ms)`; `snapBehind()`.

## Play loop (A's World)
Per frame: `dt = min(dt, 1/20)` split into substeps <= 1/100 s. Substep order: input edges, entities update (movers set poses), player controller (carry, then move), actor-vs-player contacts and sensors, deferred spawns/despawns. Camera, particles and squash animation run once per render frame.
Mode switch: App.enterPlay() creates `new World(structuredClone(level), deps)` with `deps = { scene, renderer, camera, dom, registry, kit, sfx, particles, hud, env, onExit }`; World builds ctx, creates Input(deps.dom), PlayerController at the `start` part (origin if none), ThirdPersonCamera, entities. `world.update(dt)`, `world.restart()`, `world.finished` (true after win), `world.dispose()` (removes everything it added to scene). App handles pointer lock and Tab/Esc; PauseOverlay shows on lock loss.

## Character controller tuning (B)
| Parameter | Value |
|---|---|
| Max run speed | 8.5 m/s |
| Ground accel / decel / reverse (skid) | 60 / 50 / 95 m/s² |
| Air accel / air decel | 28 / 8 m/s² |
| Facing turn rate | 14 rad/s |
| Gravity rising / falling | 38 / 62 m/s² |
| Terminal fall speed | 32 m/s |
| Jump velocity | 14 (apex ~2.6 m) |
| Jump cut on release | clamp vy to 6 |
| Chained jumps (re-jump within 200 ms of landing, speed > 3) | 16.5, then 19.5 with a flip |
| Coyote / jump buffer | 110 ms / 130 ms |
| Ground pound | 0.18 s hang, then vy -34; 0.25 s land lock; shockwave r 2.2 (calls onHit pound on actors); jump within 0.2 s of landing => vy 18 |
| Long jump (crouch + jump, speed > 5) | vy 10.5, forward 15, gravity 30, air control x0.3 |
| Backflip (crouch + jump standing) | vy 18, backward 3.5 |
| Dive (action in air or while running) | forward 14, vy +5; belly-slide friction 12; jump to roll out |
| Wall slide / wall jump | fall cap 4.5 when pushing into wall; jump vy 14.5, away 9.5, 0.18 s control lock |
| Walkable slope / step-up / ground snap | 46° (steeper slides) / 0.35 m / 0.35 m |
| Stomp bounce | 11 (16 if jump held) |
| Swim | gravity 8, sink cap 3, stroke +6.5, speed 5 |
| Health | 3 hearts, 1.5 s i-frames, knockback 8 horizontal / 9 up |
Feel: squash/stretch spring (k 300, c 18): takeoff (0.8,1.25,0.8); landing up to (1.3,0.7,1.3) by impact. Lean up to 12° into accel. Dust on skid/land, camera shake on pound. Blob shadow disc at groundAt below player, radius 1.0 → 0.5 over 8 m height, opacity 0.45, always on.
Powerups (play/powerups.js; entries `{id,label,color,duration,onGain,onLose,tuning(t),onAction}`): `wings` +1 air jump; `boots` speed x1.5 accel x1.3 15 s; `grow` scale x1.5, +1 hit, breaks `brick` (brick entities respond to onHit {kind:'crush'} or head bonk); `blaster` action shoots bouncing `proj_fireball` (max 2); `starshine` 10 s invincible, rainbow; `cape` hold jump while falling: fall cap 2.5 glide forward 9. Taking a hit removes the newest non-timed powerup instead of a heart.
Camera: FOV 60, distance 9 (wheel 4-16), pitch 22° (-10..70), target player+1.2 m, horizontal smoothing 0.08 s, vertical platform-lock (follow Y when grounded or >2 m out of dead zone, smoothing 0.25 s), mouse 0.0025 rad/px under pointer lock, RMB-drag and arrow-key fallbacks, auto-yaw toward travel after 1.2 s idle at 0.8 rad/s, spherecast clip avoidance (r 0.3, min distance 1.2, fade player below 1.5).
Input: WASD move, Space jump, Shift/C crouch, E/F/LMB action, R respawn at checkpoint, Tab/Esc editor. Gamepad optional (nice to have).

## Collision (A)
One primitive: a Y-rotated prism (footprint rectangle or circle, base y0, height h, optional `top(u,v)` and `bottom(u,v)` functions); see collision/shapes.js for ColliderDesc. Flags: solid, oneWay, sensor, water, hazard('spike'|'lava'|'fire'), ice, conveyor:[vx,vz] (local, rotated by World), bouncy (number = bounce vy), tag.
`moveBody(body, dt)` with `body={pos,vel,radius,height,stepHeight,owner}` fills `grounded, groundCollider, groundNormal, wallNormal, hitCeiling, water, overlaps[]`: 1 carry by moving ground collider (linear + yaw about pivot); 2 horizontal sub-moves <= 0.5r with push-out & wall normal; 3 vertical support when footprint distance <= 0.6r, feet within [top-step, top+snap], vy <= 0; normal from finite differences; ceiling; 4 one-way only from above; sensors/water/hazards reported in overlaps. Spatial hash (4 m) for statics, list for dynamics. World routes overlaps: hazard => player.hurt/kill, sensor => owner.onPlayerContact(kind 'overlap'), ground => owner.onPlayerContact(kind 'ground'), bouncy flag => player.bounce. killY => player dies, respawn at checkpoint.

## Editor (F)
Top bar: level name, big Play button, undo/redo, snap toggle, tools, Save, Load, Export/Import, New, sky select, Help. Left palette: category tabs (core CATEGORIES) with search and 64 px thumbnails (gfx/thumbnails.js makeThumbnail(def, renderer)). Right property panel: pos/rot/scale + auto-generated controls from def.props, Duplicate, Delete. Bottom status bar: tool, layer height, hotkey hints. Custom DOM modals only.
Tools: Select (V; click, shift-click, marquee; drag moves on plane; TransformControls gizmo with snap; arrows nudge camera-relative; PgUp/PgDn height ±0.5). Place (auto when palette item picked; translucent ghost from buildMesh snaps to the face under cursor so stacking is natural, else work plane at layerY; [ and ] change layer; click places, drag paints a row; Esc → Select; red ghost when invalid e.g. max reached). Erase (X). Alt+click eyedropper. Keys: R/Shift+R rotate ±90°, Q/E ±15° yaw, G snap, Ctrl+D duplicate, Ctrl+C/V, Del, Ctrl+Z/Ctrl+Y/Ctrl+Shift+Z, F focus, P Play. Camera: RMB orbit, MMB or Space+drag pan, wheel zoom, WASD pan.
Undo: command pattern {label, do(store), undo(store)}: AddParts, RemoveParts, PatchParts(before,after) (drags commit on mouseup), ReplaceLevel; 200 deep. EditorScene syncs meshes from LevelStore events; shows editorGizmo overlays.
Storage: autosave `toybox.autosave` (debounced 2 s), named slots `toybox.levels.v1`, try/catch with in-memory fallback. Export = modal textarea + Copy button; Import = paste box with validate() errors inline.
Editor API used by App: `new Editor({renderer, scene, camera, canvas, uiRoot, store, registry, kit, env, onPlay})`, `activate()` (show editor root + UI, take camera), `deactivate()` (hide), `update(dt)`, `focus` (Vector3 the env shadow camera follows). Hud API: `new Hud(uiRoot)`, `attach(ctx,{onRestart,onExit})`, `update(dt)`, `detach()`. PauseOverlay: `new PauseOverlay(uiRoot,{onResume,onRestart,onExit})`, `show()`, `hide()`.

## Stream deliverables
- C Enemies (all Actors; react to stomp, pound, fire, star, shell, dive hits): `enemy_walker` Wobbler (patrol, turns at ledges/walls), `enemy_charger` Ramrod (telegraph then 12 m/s dash, stunned on wall hit), `enemy_flyer` Flit (sine hover, swoops), `enemy_shell` Shellby (stomp → kickable shell 14 m/s that kills enemies, rebounds off walls), `enemy_spiky` Prickle (hurts on stomp; fire/shell only), `enemy_turret` Spitter (aims, fires proj_seed every 2 s), `enemy_bouncer` Boing (hops toward player), `enemy_chaser` Shade (pursues only when player faces away), `enemy_bomb` Fizz (fuse then explosion), `enemy_fish` Snapper (leaps from water), `enemy_boss` Big Grumble (3 HP, charge + shockwave jump, drops goal star). Projectiles (hidden): `proj_fireball`, `proj_seed`, `proj_cannonball`.
- D Scenery & presentation: toon materials, palette, meshkit (real rounded box, wedge, quarter-pipe, arch, disc, eyes...), sky gradient dome + clouds + fog per sky, hemisphere + directional light with PCFSoft shadows following focus, pooled particles, thumbnails, WebAudio synth. Land: `block`, `grass_block`, `brick` (breakable), `ice_block`, `ramp`, `ramp_steep`, `quarter_pipe`, `arc_bridge`, `hill`, `cylinder`, `disc_platform`, `plank_bridge`, `oneway_platform`, `fence`, `tree`. Water: `water` (scalable volume, animated surface). Items: `start` (max 1), `goal_star`, `coin`, `coin_ring`, `big_coin`, `key`, `checkpoint`, `heart`, `item_box` (prop contents). Pickups: `pu_wings`, `pu_boots`, `pu_grow`, `pu_blaster`, `pu_starshine`, `pu_cape`.
- E Mechanisms: contraptions `moving_platform` (offset, speed, pause), `rotating_platform`, `spring`, `conveyor`, `cannon` (enter, aim, launch the player), `switch` (pound or step; toggle or timed), `door` (channel), `locked_door` (key), `crumble_platform`, `fan` (wind column), `seesaw`, `teleporter` pair. Obstacles: `spikes`, `rolling_log` (spawner), `swing_hammer`, `fire_bar`, `lava`, `saw`, `thwomper` (crusher block). Vehicles: `kart` (16 m/s, steering), `hoverboard` (hovers 0.5 m over land and water, 13 m/s, can jump), `boat` (water only, 9 m/s).

## Sample level "Sunny Summit" (INT, Phase 2)
Meadow (start, coins, Wobblers, item box grow, bricks) → ramp hill (ramp, quarter-pipe, Shellby, Prickles, spring to coin ring) → lake (water, boat, Snapper, plank and arc bridges, hoverboard) → machine canyon (moving/rotating platforms over lava, conveyor, fire bar, hammer, crumble, fan lift, wall-jump shaft with wings) → fort (switch+door, key behind Spitter and Ramrod, locked door, cannon, checkpoint) → summit (Big Grumble, blaster, starshine; goal star drops on defeat; cape glide back; kart track around base).
