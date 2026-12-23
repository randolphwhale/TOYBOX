// Builds the shaders of a new scene before its first frame. Drawing a scene whose shaders are not built yet makes the browser build
// them one after another while the page is frozen; asked for together beforehand, it builds them side by side in the background.
//   const w = new ShaderWarmup(renderer)
//   w.start() -> Promise    a new scene is coming: busy until its shaders are ready (or MAX_WAIT has passed)
//   w.compile(scene, camera, target, play)   ask for every shader the visible scene needs when drawn into target (null = the canvas);
//                                      play: with the play camera's see-through patch
//   w.poll() -> bool        true while still waiting; call once per frame
import { installOccluder } from './occluderFade.js';

const MAX_WAIT = 8000; // ms: then draw anyway, and the browser finishes the rest in the first frame as it always did

export class ShaderWarmup {
  constructor(renderer) {
    this.r = renderer; this.busy = false; this.compiled = false; this._done = null; this._until = 0;
    // without this the browser cannot say when a shader is ready, and waiting would gain nothing
    this.parallel = !!renderer.getContext().getExtension('KHR_parallel_shader_compile');
  }
  start() {
    this._finish();
    if (!this.parallel) return Promise.resolve();
    this.busy = true; this.compiled = false; this._until = performance.now() + MAX_WAIT;
    return new Promise((res) => { this._done = res; });
  }
  compile(scene, camera, target, play) {
    this.compiled = true;
    const r = this.r, before = r.getRenderTarget();
    // compile() walks hidden objects too, which would build the editor's shaders for play: hand it the visible ones only.
    // The lights come from the real scene (third argument), so this walk reports none of its own.
    const visible = { traverse: (fn) => scene.traverseVisible(fn), traverseVisible() {} };
    try {
      // the play camera patches these materials within seconds (occluderFade.js sweep), which would build them all twice
      if (play) visible.traverse((o) => { if (o.isMesh && !o.userData?.noOccDither) for (const m of [].concat(o.material || [])) installOccluder(m); });
      r.setRenderTarget(target); // the target is part of a shader's identity (colour output)
      r.compile(visible, camera, scene);
    } catch (e) { console.warn('[shaders] warm-up skipped', e); this._finish(); }
    r.setRenderTarget(before);
  }
  poll() {
    if (this.busy && this.compiled && (performance.now() > this._until || this.r.info.programs.every((p) => p.isReady()))) this._finish();
    return this.busy;
  }
  _finish() { this.busy = false; const d = this._done; this._done = null; d?.(); }
}
