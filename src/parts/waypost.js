import model from '../successor/models/pieces/waypost.js';
import { fromHitbox } from '../collision/shapes.js';
import { template } from '../gfx/modelTemplate.js';
import { pickedColour } from '../gfx/paletteShades.js';
// The remade Waypost. What it does is class Waypost in kit_rpg.js, which the legacy one (rpg_signpost) uses as it is. In the editor the
// lantern is lit, so that a maker sees what it is; in play it is dark until the hero has come by.
const coloursOf = (part) => { const picked = part?.props?.$look?.palette || {}, c = {}; for (const { key } of model.palette) if (picked[key]) c[key] = pickedColour(picked[key]); return c; };
const LAMP = [0, 2.22, 0];
export const waypost = (Base) => {
  class Waypost extends Base {
    constructor(part, ctx) {
      super(part, ctx); this.found = 9; this.lamp = LAMP; this.bubbleY = 3; this.glow = coloursOf(part).light ?? model.palette[0].design;
      this.unbatchedNodes = new Set([this.object3D.getObjectByName('lantern')]); this.show(false);
    }
    show(on) { for (const [n, v] of [['lit', on], ['dark', !on]]) { const o = this.object3D.getObjectByName(n); if (o) o.visible = v; } }
    step(dt, ctx) { this.found += dt; super.step(dt, ctx); model.animate(this.object3D, this.t, { found: this.found }); }
    activate() { const was = this.ctx.map?.lit(this); super.activate(); if (!was && this.ctx.map?.lit(this)) this.found = 0; }
  }
  return {
    id: 'waypost', kit: 'rpg', category: 'items', tier: 0, diesAs: 'things', inside: { when: ['hit'] }, label: 'Waypost', size: model.size, scaleMode: 'uniform',
    tags: ['waypost', 'way post', 'signpost', 'waypoint', 'fast travel', 'teleport', 'map', 'lantern'],
    description: 'Its lantern lights when the hero comes by. From then on the map can take them there',
    props: { name: { type: 'text', label: 'Name', default: 'Village Square', tip: 'Shown on the map' } },
    palette: model.palette, hideWash: true,
    buildMesh: (part) => { const colors = coloursOf(part); return template('waypost' + JSON.stringify(colors), () => model.build({ state: 'lit', colors })).clone(); },
    colliders: () => fromHitbox(model.hitbox), create: (part, ctx) => new Waypost(part, ctx),
  };
};
