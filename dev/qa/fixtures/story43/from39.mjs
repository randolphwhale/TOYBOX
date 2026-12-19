// Optional fixture generator. Point at the src/ directory of the original
// Build 39 tree. Never regenerate this compatibility fixture with later code.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {writeFileSync} from 'node:fs';

if(!process.argv[2]) throw Error('Pass the original Build 39 src directory.');
const old = path => import(pathToFileURL(resolve(process.argv[2],path)));
const {createSaveApi,saveKey}=await old('game/GameSave.js');
const {threads,example}=await old('game/Threads.js');
const {QUEST_TEMPLATES,normalizeQuest}=await old('kits/rpg/data/quests.js');
const memory=new Map();
globalThis.localStorage={getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,v)};
const id='qa43-build39';
const book={plus:true,keepMeters:true,scenes:example()};
const clock=Date.now;
Date.now=()=>Date.UTC(2026,0,2,12); // Fixed only for reproducible file metadata
try {
  const save=createSaveApi({gameId:id,slot:0});
  save.clear('port');save.setAt('port');
  const story=threads(book,save,'port');
  for(const scene of ['bell','anchor','light']){
    const s=story.available().find(row=>row.id===scene);
    assert.ok(story.choose(s,story.choices(s)[0]));
  }
  const completed=JSON.parse(memory.get(saveKey(id,0)));
  assert.ok(completed.finished&&completed.flags['read.light']);
  assert.equal(completed.storyChoices,undefined);
  const mystery=QUEST_TEMPLATES.find(t=>t.id==='mystery').make();
  assert.equal(normalizeQuest(mystery).steps.filter(s=>s.id==='s4').length,2,'Requires the Build 39 Mystery');
  writeFileSync(new URL('./completed39.json',import.meta.url),JSON.stringify({id,book,completed,mystery},null,2)+'\n');
} finally { Date.now=clock; }
