import {Vector3} from 'three';

// Meshkit cylinders start at the base. Choose both anchor points in the
// weapon's local space so bands, cords and handles meet the moving model.
const axis=new Vector3(0,1,0);
export function rodBetween(kit,start,end,radius,material,sides=6){
  const base=new Vector3(...start);
  const span=new Vector3(...end).sub(base);
  const rod=kit.cyl(radius,radius,span.length(),material,sides);
  rod.position.copy(base);
  rod.quaternion.setFromUnitVectors(axis,span.normalize());
  return rod;
}
