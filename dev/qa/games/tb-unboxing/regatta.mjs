import { steer, api } from '../../gamebot/dsl.mjs';

// A rudder turns the hull relative to its current heading. Aim eleven metres along the
// racing spline to allow for lateral slip, then accept the result only after three laps.
export const regatta = {
  steps: [
    steer(G => {
      const boat = G.hero().mounted, path = G.world().ctx.racing?.path;
      if (!boat || !path) return { x: 0, z: 1 };
      const p = boat.pos, target = path.at(path.project(p).s + 11, p.clone());
      const theta = boat.yaw - Math.atan2(target.x - p.x, target.z - p.z);
      return { x: Math.atan2(Math.sin(theta), Math.cos(theta)) * 2.3, z: 1 };
    }, G => !!G.world().ctx.racing?.results, { timeout: 120 }),
    api('racing.continue'),
  ],
  expect: { cleared: true },
};
