// Local metres. Construction, the collision preview and play agree about
// which surface an automatic springboard watches.
export function padHeight(f,p={}){
  if(p.solidity==='full box'||p.solidity==='top only')return f.size[1];
  if(p.solidity==='pass through')return 0;
  if(f.form==='spring')return .45;
  switch(f.id){
    case 'base_swing_set':case 'canopy_vineswing':return .61;
    case 'base_trampoline':return .56;
    case 'bunk9_gravpad':return .245;
    case 'clover_springsofa':return .54;
  }
  return 0;
}

export function padRadius(f){
  if(f.form==='spring')return (f.model==='saucer'||f.model==='moon') ? .683 : .529;
  if(f.id==='bunk9_gravpad'||f.id==='base_trampoline'||f.id==='stomp_manhole_rug')return f.size[0]*.449;
  return 0;
}
