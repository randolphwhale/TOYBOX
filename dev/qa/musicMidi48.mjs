// MIDI interchange has no Toybox extension. Confirm actual channel data
// and durations in both directions, including a short final clip.
import assert from 'node:assert/strict';
import {freshScore,lane,scoreMidi,compileScore} from '../../src/audio/score.js';
import {importMidi} from '../../src/audio/songFile.js';
import {inspectScore} from '../../src/audio/scoreImport.js';

const file=bytes=>Uint8Array.from([
  77,84,104,100,0,0,0,6,0,0,0,1,1,224,77,84,114,107,0,0,0,bytes.length,...bytes
]);
const fixture=(n,...cc)=>file([0,176,10,n,0,144,60,100,...cc,120,128,60,0,0,255,47,0]);
const tone=(pitch=0,step=0,length=1)=>({pitch,step,pattern:0,length,velocity:1});
const span=score=>compileScore(score).steps.length;
const near=(a,b,msg)=>assert.ok(Math.abs(a-b)<.0081,msg+' '+a+' vs '+b);

for(const [v,p] of [[0,-1],[32,-.5],[64,0],[96,.5],[127,1]]){
  const {score}=importMidi(fixture(v));
  near(score.tracks[0].pan,p,'CC10 value '+v);
  assert.equal(span(score),1);
}
const changed=importMidi(fixture(64,0,176,10,127));
assert.equal(changed.score.tracks[0].pan,0);
assert.ok(changed.warnings.some(x=>/pan/i.test(x)));
console.log('PASS five CC10 positions, initial pan only, warning on movement, one-step clip');

const spread=freshScore('Left to right');
const pans=[-.25,-1,.25,1,0,.5,-.5,-.2,.9,-.75,.65,-.85];
spread.tracks=pans.map((pan,index)=>({
  ...lane(index===10?'drum':'bell'),pan,volume:1,
  notes:[tone(index===10?2:index,index)]
}));
const decoded=importMidi(scoreMidi(spread));
assert.equal(decoded.noteCount,12);assert.equal(decoded.score.tracks.length,12);
for(const l of decoded.score.tracks)near(l.pan,pans[l.notes[0].step],l.voice);
assert.equal(span(decoded.score),32);
assert.equal(inspectScore(decoded.score).noteCount,12);
console.log('PASS twelve separately panned channels including percussion on MIDI channel 10');

for(const sig of [3,4]){
  for(const length of [1,5,8*sig-1,8*sig]){
    const s=freshScore(),n=sig*8;
    s.sig=sig;s.order=[0,0];
    s.clips=[{start:0,length:n},{start:0,length}];
    s.tracks[0].notes=[tone()];
    s.markers=[{pattern:0,step:0,name:'Verse'}];
    const {score}=importMidi(scoreMidi(s));
    assert.equal(span(score),n+length);
    assert.deepEqual(score.order,[0,0]);
    assert.equal(inspectScore(score).noteCount,1);
  }
}
const tied=freshScore();
tied.tracks[0].notes=[tone(5,31,6)];
const tail=importMidi(scoreMidi(tied));
assert.equal(span(tail.score),37);
assert.equal(tail.score.tracks[0].notes[0].length,6);
const fine=importMidi(file([0,144,60,96,121,128,60,0,0,255,47,0]));
assert.equal(span(fine.score),2);
assert.ok(fine.warnings.some(x=>/end/i.test(x)));
console.log('PASS 3/4 and 4/4 shortened endings, linked patterns, held tail, sub-step end warning');
