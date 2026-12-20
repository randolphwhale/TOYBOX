// The water renderer draws beds, walls and the rippling surface after
// ordinary transparent meshes. A solid ice shell still blends the view
// behind it, but needs to reject later fragments *farther* from the eye.
// Water in front of the ice still passes the depth test. Do not give
// frost particles, a second glint layer or an inner bubble this role.
export function iceSurface(opacity, extra={}) {
  return {...extra,transparent:true,opacity,depthWrite:true};
}
