// P3 (CONTRACTS3 20): root of the lazy play chunk (assets/play.js). Everything App needs to run a level - World, HUD, pause card,
// game runner, Attic travel (hub carry + curtain) - is reached through this file only, so the play engine stays out of app.js.
// App.loadPlay() imports it (main.js starts the fetch at boot next to the editor chunk; enterPlay / travel / playGame wait for it).
// Node code keeps importing the modules themselves.
export { World } from './World.js';
export { Hud, applyLevelStart } from '../ui/Hud.js';
export { PauseOverlay } from '../ui/PauseOverlay.js';
export { snapshotCarry, restoreCarry, carrySummary } from '../systems/hub.js';
export { hubUI, curtain } from '../ui/hud/hub.js';
export { GameRunner } from '../game/GameRunner.js';
