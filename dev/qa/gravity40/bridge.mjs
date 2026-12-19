const part=(id,type,pos,props={},scale=[1,1,1])=>({id,type,pos,props,scale,yaw:0,rot:0});
const motions={
 slide:{kind:'line',pts:[[0,0,0],[7,3,4]],mode:'pingpong',ease:'smooth'},
 roll:{kind:'spin',axis:'x'},bank:{kind:'spin',axis:'z'},
 yaw:{kind:'spin',axis:'y'},tilt:{kind:'spin',axis:[1,1,.3]},
};
export function bridge(kind,move,ride){
 const link=kind==='rounded'?{surfaceMoon:true,moonLink:'Keel',entered:'boarded',enemies:true}
   :{wrapGravity:true,wrapGroup:'Keel',wrapEntered:'boarded',wrapEnemies:true};
 const $group='Ferry';
 const props={...link,$group};
 const motion=motions[move]?{$motion:{...motions[move],delay:.5,period:12,rigid:true}}:{};
 const base=part('base','block',[0,-4,-5],{...props,...motion},[6,8,5]);
 const far=kind==='notch'?part('far','terrain_poly',[0,-4,5],{...props,preset:'custom',height:8,
   poly:[[-6,-5],[6,-5],[6,5],[2,5],[2,2],[-2,2],[-2,5],[-6,5]],edge:'flat',corners:'sharp'})
  :part('far','sand_block',[0,-4,5],props,[6,8,5]);
 const parts=[base,far,part('spawn','start',[0,4.06,-6])];
 if(ride)parts.push(part('ride',ride,[0,4.04,-6]));
 return {version:1,name:'Ferry • '+kind+' '+move,settings:{killY:-70,sky:'space'},parts};
}
