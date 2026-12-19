import '../../src/ui/ui.css';
import * as THREE from 'three';
import { LevelStore } from '../../src/core/LevelStore.js';
import { kit } from '../../src/gfx/meshkit.js';
import { createEnvironment } from '../../src/gfx/environment.js';
import { Editor } from '../../src/editor/Editor.js';
import { Hud } from '../../src/ui/Hud.js';
import { PauseOverlay } from '../../src/ui/PauseOverlay.js';
import { Events } from '../../src/core/Events.js';
import { fakeRegistry } from './fakeRegistry.js';

const useReal = location.hash.includes('real');
if (useReal) {
  import('../../src/App.js').then(({ App }) => { window.app = new App(document.getElementById('app'), document.getElementById('ui')); });
} else {
  const container = document.getElementById('app'), uiRoot = document.getElementById('ui');
  const r = new THREE.WebGLRenderer({ antialias: true }); r.shadowMap.enabled = true; r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.ACESFilmicToneMapping;
  container.appendChild(r.domElement);
  const scene = new THREE.Scene(); const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 600);
  const env = createEnvironment(scene, r);
  const store = new LevelStore({ version: 1, name: 'Harness Hills', settings: { sky: 'day' }, parts: [] });
  const sample = { version: 1, name: 'Mini Sample', settings: { sky: 'sunset' }, parts: [{ type: 'grass_block', pos: [0, 0, 0] }, { type: 'start', pos: [0, 1, 0] }] };
  const editor = new Editor({ renderer: r, scene, camera, canvas: r.domElement, uiRoot, store, registry: fakeRegistry, kit, env, sampleLevel: sample, onPlay: () => { console.log('PLAY'); } });
  const hud = new Hud(uiRoot); const pause = new PauseOverlay(uiRoot, { onResume() {}, onRestart() {}, onExit() {} });
  const resize = () => { r.setSize(container.clientWidth, container.clientHeight, false); camera.aspect = container.clientWidth / container.clientHeight; camera.updateProjectionMatrix(); };
  addEventListener('resize', resize); resize();
  editor.activate();
  const clock = new THREE.Clock();
  r.setAnimationLoop(() => { const dt = Math.min(clock.getDelta(), 0.05); editor.update(dt); hud.update(dt); r.render(scene, camera); });
  // demo helpers
  window.ed = editor; window.store = store; window.hud = hud; window.pause = pause;
  window.demo = () => {
    const P = (type, pos, extra = {}) => ({ type, pos, ...extra, props: { ...(extra.props || {}) } });
    const parts = [];
    for (let x = -4; x <= 4; x += 4) for (let z = -4; z <= 4; z += 4) parts.push(P('grass_block', [x, 0, z]));
    parts.push(P('block', [1, 1, 1]), P('block', [1, 2, 1]), P('ramp', [-1, 1, 1], { rot: 1 }), P('tree', [-4, 1, -4]), P('tree', [4.5, 1, -5], { scale: [1.3, 1.3, 1.3] }),
      P('start', [-4, 1, 4]), P('coin', [0, 1, 4]), P('coin', [1, 1, 4]), P('coin', [2, 1, 4]), P('enemy_walker', [3, 1, 3]),
      P('moving_platform', [8, 2, 0], { props: { offset: [0, 0, 6] } }), P('spring', [-1, 1, -3]), P('water', [-9, -0.5, 0], { scale: [1.5, 1, 2] }), P('goal_star', [8, 2.5, 0]));
    store.addParts(parts); ed.frameLevel(true); return store.parts.length;
  };
  window.fakePlay = () => {
    const events = new Events();
    const ctx = { events, level: store.getLevel(), game: { coins: 12, keys: 1, stars: 0, hearts: 2, maxHearts: 3, time: 42.3 }, player: { hasPowerup: (id) => id === 'boots' || id === 'wings' } };
    editor.deactivate(); hud.attach(ctx, {}); events.emit('powerup', { id: 'boots', duration: 15 }); events.emit('powerup', 'wings'); events.emit('toast', 'Checkpoint!');
    window.hctx = ctx; return 'ok';
  };
}
