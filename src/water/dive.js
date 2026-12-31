// The view from inside the successor's water (look.js). One picture laid over the finished frame, with the frame and its depth to read from: things lose
// their red and fade into blue with every metre of water between, the net of light plays over whatever lies flat, and soft shafts hang from the surface.
// Where the camera is half in, the picture is cut along the moving waterline.
import * as THREE from 'three';
import { grab, waterUniforms, NET, TONES, LOOK } from './look.js';

const FS = /* glsl */`
uniform float uTime, uGrabOn, uSurf, uBall, uLight; uniform vec3 uShal, uMid, uDeep, uSky, uTop, uLow, uSun; uniform vec2 uFlow; uniform sampler2D uPic, uGrab, uDepth; uniform vec4 uView; uniform mat4 uInv, uCam;
${NET}
void main() {
  vec2 uv = gl_FragCoord.xy / uView.xy; vec4 q = uInv * vec4(uv * 2.0 - 1.0, 1.0, 1.0); vec3 look = q.xyz / q.w; look /= -look.z; float lean = length(look); vec3 dir = normalize(mat3(uCam) * look), eye = uCam[3].xyz;
  vec3 at = eye + dir * uView.z * lean * 1.5; float line = uSurf + 0.02 * (sin(at.x * 9.0 + uTime * 1.9) + sin(at.z * 7.0 - uTime * 1.5)) * 0.5;
  if (uBall < 0.5 && at.y > line) discard;
  vec2 sway = vec2(sin(uv.y * 14.0 + uTime * 1.3), cos(uv.x * 11.0 + uTime * 1.1)) * 0.0016; vec2 to = clamp(uv + sway, 0.002, 0.998);
  if (uGrabOn < 0.5) { gl_FragColor = vec4(mix(uDeep, uMid, 0.5) * uLight, 0.5); return; } // no picture to read from (yet): a plain blue veil
  float z = farAt(to), away = z * lean, up = uSurf - eye.y;
  if (uBall > 0.5) away = min(away, 4.0); else if (dir.y > 0.001) away = min(away, up / dir.y);
  vec3 ray = dir * lean; float level = flatAt(uv, ray, dFdx(ray), dFdy(ray));
  vec3 P = eye + dir * away; float low = uBall > 0.5 ? 1.0 : max(uSurf - P.y, 0.0), here = uBall > 0.5 ? 1.0 : max(up, 0.0);
  vec3 c = texture2D(uGrab, to).rgb; float hit = step(away + 0.05, z * lean) ; hit = 1.0 - hit;
  c *= 1.0 + dapple(P.xz - uSun.xz / max(uSun.y, 0.35) * low * 0.4, low) * hit * level * exp(-low * 0.05) * 0.85; // light through the waves: it only brightens and dims what faces up
  c *= vec3(0.78, 0.98, 1.04) * exp(-max(away - 5.0, 0.0) * vec3(0.22, 0.03, 0.008)); // Lad, a few metres off, keeps his colours
  if (uBall < 0.5) { float l = dot(c, vec3(0.3, 0.5, 0.2)); c = mix(c, l * vec3(0.40, 1.42, 1.85) * 1.2, smoothstep(4.5, 11.0, away) * 0.75); } // and stone and earth turn blue instead of grey
  vec3 far = mix(mix(uDeep, uMid, 0.45), mix(uMid, uShal, 0.6), smoothstep(-0.55, 0.6, dir.y)) * uLight * mix(1.12, 0.90, smoothstep(2.0, 18.0, here));
  float fog = 1.0 - exp(-max(away - 4.0, 0.0) * 0.058); c = mix(c, far, uBall > 0.5 ? 0.22 : clamp(fog + 0.09, 0.0, 1.0));
  if (uBall < 0.5) { float s = 0.0; for (int i = 1; i <= 5; i++) { float t = float(i) * 2.3; if (t > away) break; vec3 p = eye + dir * t; s += smoothstep(0.27, 0.47, texture2D(uPic, (p.xz + uSun.xz / max(uSun.y, 0.3) * (uSurf - p.y)) / 17.0 + uTime * 0.006, 2.5).b) * exp(-max(uSurf - p.y, 0.0) * 0.11) / (1.0 + t * 0.16); } c += uSky * s * 0.06 * smoothstep(-0.8, 0.4, dir.y); }
  if (uBall < 0.5) c = mix(c, uSky, (1.0 - smoothstep(0.0, 0.012, line - at.y)) * 0.55);
  gl_FragColor = vec4(c, 1.0);
}`;

export function createDive({ scene, camera }) {
  const [s, m, d] = TONES.water.map((h) => new THREE.Color(h));
  const U = { ...waterUniforms(), uSurf: { value: 0 }, uBall: { value: 0 }, uLight: LOOK.light, uShal: { value: s }, uMid: { value: m }, uDeep: { value: d }, uSun: { value: new THREE.Vector3(0.4, 0.8, 0.35).normalize() }, uFlow: { value: new THREE.Vector2() }, uInv: { value: new THREE.Matrix4() }, uCam: { value: new THREE.Matrix4() } };
  const mat = new THREE.ShaderMaterial({ uniforms: U, vertexShader: 'void main(){ gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: FS, depthTest: false, depthWrite: false, transparent: true, toneMapped: false });
  const geo = new THREE.PlaneGeometry(2, 2), mesh = new THREE.Mesh(geo, mat); mesh.name = 'underWater'; mesh.frustumCulled = false; mesh.renderOrder = 9000; mesh.raycast = () => {}; mesh.visible = false; mesh.userData.noBatch = true;
  mesh.onBeforeRender = (renderer, sc, cam) => { grab(renderer, sc, cam, true); if (cam !== camera) LOOK.grabOn.value = 0; U.uInv.value.copy(cam.projectionMatrixInverse); U.uCam.value.copy(cam.matrixWorld); };
  scene.add(mesh);
  return { mesh, update({ on, surfaceY = null }) { mesh.visible = !!on; U.uBall.value = surfaceY == null ? 1 : 0; U.uSurf.value = surfaceY ?? 0; }, dispose() { scene.remove(mesh); geo.dispose(); mat.dispose(); } };
}
