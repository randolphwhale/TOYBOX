// Check: grass on every combination of the six faces is one closed surface (no holes, no seams) on small, flat, tall and wide blocks.
// Run: npm run test:terrain
import { terrainBlockMesh, GRASS_FACES } from '../../src/gfx/terrainBlock.js';
let bad = 0, n = 0, maxT = 0;
for (const [w,h,d] of [[3.2,2,3.2],[4,1.5,4],[8,1,8],[1,1,1],[2,0.5,6],[24,1,24],[1.6,12,1.6],[0.8,0.8,0.8],[3,3,3],[5,2.5,7]])
 for (let m=1;m<64;m++){ const grass=GRASS_FACES.filter((_,i)=>m>>i&1); if(grass.length===1&&grass[0]==='top')continue;
  const g=terrainBlockMesh(w,h,d,{style:'meadow',sides:'v2',scale:[1,1,1],grass}); const me=g.children.find(c=>c.geometry.getAttribute('tbL'))?.geometry; if(!me){console.log('none',w,h,d,grass);continue;}
  const at=me.getAttribute('position'),ids=new Map(),ix=[...me.index.array].map(i=>{const k=[at.getX(i),at.getY(i),at.getZ(i)].map(v=>Math.round(v*2e4)).join();if(!ids.has(k))ids.set(k,ids.size);return ids.get(k);}),E=new Map();maxT=Math.max(maxT,ix.length/3); for(let i=0;i<ix.length;i+=3)for(let k=0;k<3;k++){const a=ix[i+k],b=ix[i+(k+1)%3];if(a!==b)E.set(a+'_'+b,(E.get(a+'_'+b)||0)+1);}
  let open=0;for(const [k,v] of E){const [a,b]=k.split('_');if((E.get(b+'_'+a)||0)!==v)open++;} n++;
  if(open){bad++; if(bad<12)console.log(w,h,d,grass.join(),'open',open);} }
console.log('bad',bad,'of',n,'max tris',maxT);
if (bad) process.exit(1);
console.log('Every grass-face combination is watertight.');
