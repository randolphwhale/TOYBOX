import { regatta } from './regatta.mjs';
import { go, checkpoint, defeat, steer, swimTo } from '../../gamebot/dsl.mjs';

const goal = go({ type: 'goal_star' });
const clear = (...steps) => ({ steps: [...steps, goal], expect: { cleared: true } });
const p = (x, z, y = 1) => go([x, y, z]);
export function dive(id, star, x, z) {
  const depth = star === 'button-air' ? -3.3 : star === 'wreck' ? -4.5 : -5.8;
  return steer(G => {
    const h = G.hero(), cam = G.world().ctx.camera;
    const yaw = cam.inputYaw ?? cam.yaw ?? 0;
    const dx = x - h.pos.x, dz = z - h.pos.z, d = Math.max(1, Math.hypot(dx, dz));
    return {
      x: (-dx * Math.cos(yaw) + dz * Math.sin(yaw)) / d,
      z: (dx * Math.sin(yaw) + dz * Math.cos(yaw)) / d,
      buttons: !h.isSwimming ? [] : d > 2 && Math.hypot(h.vel.x, h.vel.z) < 1 ? ['jump'] : h.pos.y > depth ? ['crouch'] : h.pos.y < depth - 0.6 && h.swimSub === 'under' ? ['jump'] : [], // he keeps his depth by himself, so the script steers it both ways, and rises over what is in the way
    };
  }, G => G.save.isGot(id, id + '-' + star), { timeout: 12 });
}
const routes = {
  'w2-hub': { steps: [p(-21, -6), p(-24, 13), p(-17,10), p(18,10), dive('w2-hub','pearl',24,10)], expect: {} },
  'w2-c1': clear(p(0,7,1.5), dive('w2-c1','wreck',-15,30), swimTo([0,1.5,45])),
  'w2-c2': clear(p(8,-3), p(10,15), p(24,23,2), p(28,23,3)),
  'w2-c3': clear(p(0,10), dive('w2-c3','drain',0,30), swimTo([5,1,39]), p(5,45)),
  'w2-c4': regatta,
  'w2-c5': clear(p(-8,6), dive('w2-c5','trench',-9,28), swimTo([0,1,45]), checkpoint(), defeat({type:'tide_brine_bess'})),
  'w2-boss': clear(p(0,-19), checkpoint(), defeat({type:'gulch_overland_juggernaut'}, {timeout:65})),
  'w2-secret': clear(p(-3,2),p(-3,77)),
};
routes['w2-hub'].expect.stars = ['w2-hub-line', 'w2-hub-pearl'];
routes['w2-c1'].expect.stars = ['w2-c1-wreck'];
routes['w2-c3'].expect.stars = ['w2-c3-drain'];
routes['w2-c4'].expect.stars = ['w2-c4-wide'];
routes['w2-c5'].expect.stars = ['w2-c5-trench'];
export default routes;
