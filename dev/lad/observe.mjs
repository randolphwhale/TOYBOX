import fs from 'node:fs';
const path='dev/qa/successor/partyBrowser.test.mjs';
const s=fs.readFileSync(path,'utf8');
const first=s.indexOf("await test('the maker"), start=s.indexOf("await test('a punch"), end=s.indexOf("await test(", start+12);
if(first<0 || start<0 || end<0) throw Error([first,start,end]);
fs.writeFileSync(path,s.slice(0,first)+s.slice(start,end).replace('await until(() => __e.fleeT <= 0', `
   for(let i=0;i<34;i++){
     const a=await ev(()=>{let e=__e;return [e.t,e.fleeT,e.state,e.pos.x,e.pos.y,e.pos.z,e.wanderR,e.pauseT,e.body.grounded].map(x=>typeof x==='number'?x.toFixed(2):x)});
     console.log('RETURN',i,JSON.stringify(a)); if(+a[1]<=0 && Math.hypot(+a[3],+a[5])<1)break;
     await sleep(1000);
   }
   await until(() => __e.fleeT <= 0`)+"\nawait shot('after');await close(); console.log(offenders,errors); if(offenders.length||errors.length)process.exitCode=1;");
