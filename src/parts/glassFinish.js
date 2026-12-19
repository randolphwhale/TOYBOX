// Built-in Three materials keep the day/night lighting, placement colours and
// camera occlusion patch. The same shader variants serve every pipe.
import { MeshStandardMaterial, DoubleSide, Vector4 } from 'three';

const noRider = {value:new Vector4(0,0,0,0)};
const output = '#include <opaque_fragment>';

// Clear through the middle with a bright edge and a reflected line of sky.
// The highlight follows the normal around elbows, shafts and the passing bell.
export class PipeGlass extends MeshStandardMaterial {
  constructor() {
    super({color:0x96ecff, roughness:.32, opacity:.17, transparent:true, depthWrite:false, side:DoubleSide});
    this.forceSinglePass = true;
  }
  customProgramCacheKey() { return 'pipe-glass'; }
  onBeforeCompile(shader) {
    shader.fragmentShader = shader.fragmentShader.replace(output, `
      vec3 glassEye = normalize(vViewPosition);
      float glassFacing = abs(dot(normal, glassEye));
      float glassEdge = 1.0 - smoothstep(.06,.74,glassFacing);
      float horizon = smoothstep(-.42,.38, normal.y);
      vec3 reflected = mix(vec3(.035,.19,.34),vec3(.68,.95,1.),horizon);
      outgoingLight = mix(outgoingLight, reflected, glassEdge);
      float glint = abs(dot(normal, normalize(vec3(.29,.89,.36))) - .82);
      float glassLine = 1.0 - smoothstep(.014, .036 + fwidth(glint), glint);
      float rim = 1.0 - smoothstep(.014,.043 + fwidth(glassFacing),abs(glassFacing-.40));
      float light = max(glassLine,rim * .78);
      outgoingLight = mix(outgoingLight, vec3(.92,1.,1.), light);
      diffuseColor.a *= .56 + 2.35*glassEdge + 1.72*light;
      #include <opaque_fragment>
    `);
  }
}

// Draw the collars after opaque geometry. At a joint only the part of a band
// between the lens and the rider softens. The hero's occlusion silhouette
// stays reserved for actual scenery instead of flashing at every join.
export class PipeBand extends MeshStandardMaterial {
  constructor(color = 0xffffff) {
    super({color, roughness:.32, transparent:true});
  }
  customProgramCacheKey() { return 'pipe-band'; }
  onBeforeCompile(shader) {
    shader.uniforms.uPipeRider = this.rider || noRider;
    shader.fragmentShader = 'uniform vec4 uPipeRider;\n' + shader.fragmentShader.replace(output, `
      if (uPipeRider.w > .0) {
        vec3 toRider = -(viewMatrix * vec4(uPipeRider.xyz, 1.)).xyz;
        vec3 ray = normalize(vViewPosition);
        float halo = 1. - smoothstep(.98, 1.78, length(toRider - vViewPosition));
        outgoingLight += halo * (.45 * diffuseColor.rgb + vec3(.05,.09,.1));
        float depth = dot(toRider, ray);
        float offset = length(toRider - depth * ray);
        float front = smoothstep(-.12,.35,depth - length(vViewPosition));
        diffuseColor.a *= 1. - .90 * front * (1. - smoothstep(.49,.99,offset));
      }
      #include <opaque_fragment>
    `);
  }
}

export function bindBands(root, rider) {
  root.traverse(o => { if (o.material instanceof PipeBand) o.material.rider = rider; });
}
