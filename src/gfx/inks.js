// Bark and wood grain drawn in the shader, for logs bigger than normal. The marks are the very ones logModel builds into a log of
// normal size, as large in metres; only their softness shrinks as the log grows, so that a big log's grain is as distinct as if it
// had been enlarged with the log. An edge is never finer than a screen pixel, so nothing shimmers from afar.
// Used through terrainMaterial({ink}); the geometry's uv says where on the surface a point is.
const MARK = /* glsl */`
// How dark a mark is (1 in its middle, 0 outside) and how fast that changes. d = distance from the middle, w = where the mark of a
// normal log has faded out. The half-way point stays put; sharp makes the step between the two tones that many times shorter.
vec2 inkMark(float d, float w, float sharp, float px){
  float s = max(w / sharp, px), t = clamp((d - 0.5 * w) / s + 0.5, 0.0, 1.0);
  return vec2(1.0 - t * t * (3.0 - 2.0 * t), t > 0.0 && t < 1.0 ? -6.0 * t * (1.0 - t) / s : 0.0);
}
`;
const STEP = 1024;
// How much crisper than on a normal log, for a log this many times as thick. The square root was picked by eye and by measure against
// a log enlarged with its grain: the full step gives cut-out edges with a hard outline. Exactly 1 up to normal size.
export const crispness = (size) => Math.sqrt(Math.max(1, size));
// uv of the bark: planks counted from the start of the turn, and metres along the log. The crispness and the number of planks go in with them.
export const barkUV = (plank, along, planks, crisp) => [plank + 8 + 64 * Math.round(crisp * 16), along + STEP * planks];
// relief: the light catches the grooves. Toward the ends of a log they run out flat (relief 0).
const bark = (relief) => ({ key: 'bark' + relief, bump: relief > 0, glsl: MARK + /* glsl */`
vec2 tbBump; // how fast the surface rises per screen pixel, in metres
vec3 tbInk(vec2 uv, vec3 c){
  float N = floor(uv.y / ${STEP}.0 + 0.5), s = uv.y - N * ${STEP}.0, q = floor(uv.x / 64.0), x = uv.x - q * 64.0 - 8.0, sharp = q / 16.0;
  vec2 d1 = dFdx(uv), d2 = dFdy(uv);
  // the two grooves on either side; each wavers from end to end
  float at[4], lean[4]; float base = floor(x) - 1.0;
  for (int n = 0; n < 4; n++) { float k = mod(base + float(n), N) * 2.39996;
    at[n] = base + float(n) + 0.24 * sin(s * 0.5 + k * 3.0) + 0.13 * sin(s * 1.15 + k * 5.0); lean[n] = 0.12 * cos(s * 0.5 + k * 3.0) + 0.1495 * cos(s * 1.15 + k * 5.0); }
  int m = x < at[1] ? 0 : x < at[2] ? 1 : 2;
  float wide = at[m + 1] - at[m], f = (x - at[m]) / wide, slant = mix(lean[m], lean[m + 1], f);
  vec2 run = vec2(d1.x - slant * d1.y, d2.x - slant * d2.y) / wide; // f per screen pixel
  vec2 g = inkMark(min(f, 1.0 - f), 0.27, sharp, abs(run.x) + abs(run.y));
  // half the depth logModel gives its grooves: there the light is worked out at the points of the mesh, which halves it
  tbBump = -${(0.5 * relief).toFixed(2)} * min(N * 0.00915, 0.13) / sharp * g.y * (f < 0.5 ? 1.0 : -1.0) * run;
  return c * pow(vec3(1.04 - 0.36 * g.x), vec3(0.75, 0.9, 1.0));
}
` });
export const BARK = bark(1), BARK_HALF = bark(0.5), BARK_FLAT = bark(0);
// uv of a cut end: rings counted from the middle, and the crispness
export const WOOD = { key: 'wood', glsl: MARK + /* glsl */`
vec3 tbInk(vec2 uv, vec3 c){
  float px = fwidth(uv.x), t = uv.x, sharp = uv.y, ring = inkMark(0.5 - abs(fract(t) - 0.5), 0.17, sharp, px).x;
  float heart = clamp((0.27 - t) / max(0.17 / sharp, px) + 0.5, 0.0, 1.0);
  return c * pow(vec3(mix(1.12 - 0.18 * ring, 0.84, heart)), vec3(0.75, 0.9, 1.0));
}
` };
