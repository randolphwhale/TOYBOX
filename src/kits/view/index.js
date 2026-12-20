// Wave 4K kit 'view': level-wide view presets (Free 3D / Side-scroller / Top-down / Fixed rooms), view zones, view rooms, 2D / top-down
// player profiles. Owner: k1_view. Chunk assets/kit-view.js. Contract: CONTRACTS3.md sections 17, 20 and 21. Loaded on demand when a level
// uses a `vw_` part, level.ext.view is a non-empty object, settings.kits / a game's systems name it, or the palette shows a vw_ stub.
//
// ======================================================================================================================== PUBLIC API
// A. DATA + PART FACTORIES (app chunk, always loaded): src/parts/kit_view.js (8 palette defs, prefix vw_, VIEW_DEFS, VIEW_COLORS,
//    viewShowcase; its BODY rides in this chunk via src/packs/config.js, the app keeps stubs) and src/packs/heads/view.js (VIEW_PRESETS,
//    viewConfig(ext.view), buildSideLevel / buildDungeonLevel, rule vocabulary, Level Settings group 'view', commands view.edit2d /
//    view.edit2dLayer, level templates view_side / view_dungeon, game template view_duo). Franchises import only those.
// B. RUNTIME (this chunk): ctx.kits.view = install(ctx, world), once per World build, before entities are constructed:
//    id, ctx, world, cfg (viewConfig), create(part, ctx) -> Entity | undefined (vw_view_zone, vw_room_zone, vw_layer_door, vw_shutter,
//    vw_backdrop; the land parts are static), dispose()
//    preset() -> 'free' | 'side' | 'top' | 'rooms' | 'first' (level.ext.view.preset; absent = 'free')
//    kind  -> 'free' | 'side' | 'top' | 'room'               (the view in effect now: a View Zone > a quest side room > the preset)
//    state() -> {kind, key, layer, room, zone, hint, scrolling, layerAnim, runK}
//    room (the View Room the hero is in, or null)  rooms (all View Room entities)  zones  doors  shutters  backdrops
//    lane (the active side lane {a, ax, az, cx, cz, ox, oz, layers, spacing}) levelLane  layer (0 = front)
//    setView('side' | 'top' | 'free' | 'rooms' | 'first' | 'level')  (rule action setView; 'level' = back to the preset)
//    setLayer(n | 'next') -> bool (rule action setLayer; 1-based numbers)   liveIn(room) -> live enemies in it
//    aimDir() -> Vector3, aimYaw() -> rad, aimActive() -> bool   (twin-stick aim: mouse cursor or look keys; shots follow it)
//    stats {switches, transitions, resets, cleared}
//    Rules fired: viewChanged {group: kind, or 'first' for key='first' with free movement}, layerChanged {group: '1'..'3'}, roomEntered {group: room name}, roomCleared {group}.
//    The player profile hook: setViewProfile(ctx, {wish}) from src/play/player/viewProfile.js (one call site in PlayerController._wish).
//    Camera: ONE 'fixed' hint with live pos / target and the view's fov (CameraRig hint API, priority 20), never edits CameraRig. Aim:
//    the aim service's ray / reticle providers (aim.setRayProvider / setReticleProvider, id 'view') and the loadout's
//    setFacingProvider while a side / top view is on (removed on dispose; CONTRACTS3 22).
// C. EDITOR (this chunk, lazy through the head's commands): edit2d.toggle(ed) / edit2d.nextLayer(ed) / edit2d.isOn() (src/ui/view/edit2d.js):
//    side-on narrow-lens editor camera locked to the lane, orbit locked, pan in the lane plane, new parts snap onto the lane layer.
// Kit UI: src/ui/view/** (same chunk; imported only from this kit's modules). Never import src/kits/** from src/parts/** or app code.
import { createView } from './runtime.js';
import * as edit2dMod from '../../ui/view/edit2d.js';
export const id = 'view';
export const edit2d = edit2dMod;
export function install(ctx, world) { return createView(ctx, world); }
export default { id, install };
