// Stream A runtime harness: a small level played by World with the real registry/kit/env.
import * as THREE from 'three';
import { registry } from '../../src/registry.js';
import { kit } from '../../src/gfx/meshkit.js';
import { createEnvironment } from '../../src/gfx/environment.js';
import { Particles } from '../../src/gfx/particles.js';
import { sfx } from '../../src/audio/Sfx.js';
import { World } from '../../src/play/World.js';
const el = document.getElementById('app');
const r = new THREE.WebGLRenderer({ antialias: false }); r.setSize(el.clientWidth, el.clientHeight); r.shadowMap.enabled = true; el.appendChild(r.domElement);
const scene = new THREE.Scene(); const camera = new THREE.PerspectiveCamera(60, el.clientWidth / el.clientHeight, 0.1, 600);
const env = createEnvironment(scene, r); env.setSky?.('day');
const particles = new Particles(scene);
const P = (id, type, pos, o = {}) => ({ id, type, pos, rot: o.rot ?? 0, yaw: o.yaw ?? 0, scale: o.scale ?? [1, 1, 1], props: o.props ?? {} });
const parts = [
  P('s', 'start', [0, 0, 0]),
  P('g', 'grass_block', [0, -1, 0], { scale: [24, 1, 24] }),
  P('r', 'ramp', [5, 0, 4]),
  P('m', 'moving_platform', [-5, 1, 4], { props: { offset: [0, 0, 5], speed: 2 } }),
  P('rp', 'rotating_platform', [0, 1, 8]),
  P('w1', 'enemy_walker', [3, 0, -4]),
  P('c1', 'coin', [0, 0.5, 3]), P('c2', 'coin', [1, 0.5, 3]), P('c3', 'coin', [2, 0.5, 3]),
  P('sp', 'spring', [-3, 0, -3]),
  P('ow', 'oneway_platform', [-6, 2, -5]),
];
// a big grid of static blocks to measure perf
for (let i = 0; i < 600; i++) parts.push(P('b' + i, 'block', [((i % 30) - 15) * 2, -1 - Math.floor(i / 30) * 0.01, 30 + Math.floor(i / 30) * 2]));
const world = (window.world = new World({ version: 1, name: 't', settings: { killY: -30 }, parts }, { scene, renderer: r, camera, dom: r.domElement, registry, kit, sfx, particles, env, onExit() {} }));
let last = performance.now(), frames = 0, simMs = 0;
function loop() {
  const now = performance.now(); const dt = Math.min((now - last) / 1000, 0.05); last = now;
  const t0 = performance.now(); world.update(dt); simMs += performance.now() - t0; frames++;
  particles.update(dt); env.update?.(dt, world.ctx.player?.pos ?? new THREE.Vector3());
  r.render(scene, camera); requestAnimationFrame(loop);
}
window.stats = () => ({ frames, simMsPerFrame: +(simMs / frames).toFixed(2), entities: world.entities.length, colliders: world.col.all.size, player: world.player?.pos.toArray().map((v) => +v.toFixed(2)), grounded: world.player?.grounded, coins: world.game.coins });
loop();
