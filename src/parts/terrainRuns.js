import {Group} from 'three';
import {number} from '../systems/tuning.js';

// Repeat a static section about its bottom centre. All distances are in
// unscaled local metres. The editor and the runtime apply pose only once.
export function terrainRuns(d, fields) {
  if (!d.buildMesh || d.create || /^(hub_|signpost$)|_signpost$/.test(d.id) || d.max || d.editorGizmo || d.homeFurniture ||
      !Array.isArray(d.size) || !d.size.every(n=>Number.isFinite(n)&&n>0) ||
      !/bridge|fence|stair|step|path|rail|platform|walk|wall|hedge|ledge|plank|road|beam|tile|runway|slab|column|pillar|arch|ramp|block|post|barrier|track|panel|stone|brick|tower|floor|island|board|pipe|log\b|chain|slope|row\b/i.test(d.label+' '+d.id)) return;
  const many=p=>p.props?.sectionCount>1;
  fields.sectionCount=number('Sections',1,1,16,1,'Repeat this piece as a single editable run, centred on its placement.');
  if(d.props?.surfaceMoon)fields.sectionCount.showIf=p=>!p.props?.surfaceMoon||p.props.sectionCount>1;
  fields.sectionLayout={type:'select',label:'Run along',tip:'Arrange sections along the local width or depth, or offset alternate sections sideways.',options:['across','forward','zigzag','staggered'],default:'across',showIf:many};
  fields.sectionGap={...number('Gap (local m)',0,0,30,.05,'Empty distance between adjacent sections before stretching.'),showIf:many};
  fields.sectionRise={...number('Rise (local m)',0,0,12,.05,'Height added at each section, starting at floor level.'),showIf:many};
  const size=d.sizeFor,build=d.buildMesh,collide=d.colliders;
  function layout(part){
    const props=part?.props;
    if (!(props?.sectionCount>=2)) return null;
    const n=Math.min(16,Math.floor(props.sectionCount));
    const [w,h,z]=size?.call(d,part) || d.size;
    const gap=Math.min(30,Math.max(0,+props.sectionGap||0));
    const rise=Math.min(12,Math.max(0,+props.sectionRise||0));
    const side=props.sectionLayout==='zigzag'?w*.65:props.sectionLayout==='staggered'?w*.32:0;
    const along=side>0||props.sectionLayout==='forward';
    const positions=Array.from({length:n},(_,i)=>{
      const t=i-(n-1)/2;
      return [along?(i%2?side:-side):t*(w+gap),i*rise,along?t*(z+gap):0];
    });
    return {positions,size:[along?w+side*2:w+(w+gap)*(n-1),h+rise*(n-1),along?z+(z+gap)*(n-1):z]};
  }
  d.sizeFor=part=>layout(part)?.size||size?.call(d,part)||d.size;
  d.buildMesh=function(part,...args){
    const plan=layout(part);
    if(!plan)return build.call(this,part,...args);
    const whole=d.buildSections?.(part,plan.positions,...args);
    if(whole)return whole;
    const group=new Group();
    for(const [x,y,z] of plan.positions){
      const wrapper=new Group();
      wrapper.position.set(x,y,z);
      wrapper.add(build.call(this,part,...args));
      group.add(wrapper);
    }
    return group;
  };
  d.colliders=function(part,...args){
    const base=collide.call(this,part,...args),plan=layout(part);
    if (!plan||!base?.length)return base;
    return plan.positions.flatMap(pos=>base.filter(Boolean).map(c=>({...c,
      offset:pos.map((n,i)=>n+(c.offset?.[i]||0))})));
  };
}
