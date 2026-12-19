// Run against a private, temporary semaphore. No shared QA slot is claimed.
import assert from 'node:assert/strict';
import {fork} from 'node:child_process';
import {once} from 'node:events';
import {mkdtempSync,readFileSync,readdirSync,rmdirSync,unlinkSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {heavySlot} from './lib.mjs';

if(process.argv[2]==='worker'){
 const mine=heavySlot(process.argv[3]);
 assert.equal(heavySlot('reentrant'),mine);
 process.send(mine);
 process.once('message',()=>process.exit(0));
}else{
 const dir=mkdtempSync(join(tmpdir(),'toybox-fifo-')),workers=[],entered=[];
 const env={...process.env,QA_LOCK_DIR:dir,QA_SLOTS:'2',QA_NO_LOCK:'0',TOYBOX_QA_SLOT:'',QA_LOCK_WAIT:'15'};
 const slot=i=>join(dir,'slot'+i);
 const start=(name,settings={})=>{
  const child=fork(new URL(import.meta.url),['worker',name],{env:{...env,...settings},silent:true});
  workers.push(child);
  const waiting=new Promise(resolve=>child.stderr.on('data',d=>{if(String(d).includes('waiting for'))resolve()}));
  const held=new Promise(resolve=>child.once('message',file=>{entered.push(name);resolve(file)}));
  const done=once(child,'exit');
  return {child,waiting,held,done,release:()=>{child.send('finish');return done}};
 };
 try{
  writeFileSync(slot(0),process.pid+' original-format placeholder\n');
  writeFileSync(slot(1),'2147483647 abandoned\n');
  writeFileSync(join(dir,'wait-0000-2147483647'),'2147483647 abandoned\n');
  const a=start('first');assert.equal(await a.held,slot(1));
  assert.equal(Number(readFileSync(slot(1),'utf8').split(' ')[0]),a.child.pid);
  const b=start('second');await b.waiting;
  const abandoned=start('stop');await abandoned.waiting;
  const c=start('third');await c.waiting;
  const short=start('timeout',{QA_LOCK_WAIT:'.1'});
  assert.equal((await short.done)[0],3);
  const nested=start('inherited',{TOYBOX_QA_SLOT:slot(0)});
  assert.equal(await nested.held,slot(0));await nested.release();
  abandoned.child.kill('SIGTERM');await abandoned.done;
  assert.deepEqual(entered,['first','inherited']);
  await a.release();assert.equal(await b.held,slot(1));
  const d=start('fourth');await d.waiting;
  unlinkSync(slot(0));assert.equal(await c.held,slot(0));
  await b.release();assert.equal(await d.held,slot(1));
  await c.release();await d.release();
  assert.deepEqual(entered,['first','inherited','second','third','fourth']);
  assert.deepEqual(readdirSync(dir),[]);
  console.log('PASS FIFO order, capacity, legacy slot, timeout, stale slot and tickets, stopped waiter, inherited job, cleanup');
 }finally{
  for(const child of workers)if(child.exitCode==null&&!child.signalCode)child.kill('SIGKILL');
  for(const file of readdirSync(dir))unlinkSync(join(dir,file));
  rmdirSync(dir);
 }
}
