import { test } from 'node:test'
import assert from 'node:assert/strict'
import { assessMotion, assessFlip } from './trace.mjs'

// Synthetic measurements only. The reference deck translates and rotates through 360°.
function deck(t) {
  const angle = 2*Math.PI*t, c = Math.cos(angle), s = Math.sin(angle)
  const at = (x,y,z) => [10+2*t+c*x-s*y, 7-t+s*x+c*y, z+3*t]
  const face = [at(0,0,-1),at(2,0,-1),at(1,0,1)]
  return {t, up:[-2*s,2*c,0], modelUp:[-s,c,0],
    body:at(1,0,0), root:at(1,0,0), floor:at(1,0,0),
    bodyFace:face, rootFace:[...face].reverse(), anchor:at(1,0,0)}
}
const limits = {rootUp:1e-9, rootSide:1e-9, bodyFloor:1e-9, floorSide:1e-9,
  bodyMesh:1e-9, rootMesh:1e-9, tiltDeg:1e-9, anchorDrift:1e-9}
const motion = {maxGap:.25, minDuration:1, limits}
const frameSet = () => [0,.25,.5,.75,1].map(deck)
const errors = result => result.failures.map(item => item.key)
const near = (x,y) => assert.ok(Math.abs(x-y)<1e-9, x+' should be near '+y)

test('moving deck and both windings give no apparent drift at four sample rates', () => {
  for (const hz of [20,30,60,120]) {
    const rows = Array.from({length:hz+1}, (_,i) => deck(i/hz))
    const report = assessMotion(rows, {...motion,maxGap:1/hz})
    assert.deepEqual(report.failures, [])
    assert.equal(report.stats.rootMesh.samples,hz+1)
    near(report.worstGap,1/hz)
  }
})

test('sideways up detects a floating model with an unchanged physical contact', () => {
  const rows = frameSet()
  rows[1].root[0] -= .25
  const r = assessMotion(rows,motion)
  assert.deepEqual(errors(r),['rootUp','rootMesh'])
  near(r.stats.rootUp.worst.value,.25)
  assert.equal(r.stats.rootUp.worst.i,1)
  near(r.stats.bodyFloor.worst.value,0)
})

test('under the support both roots sink together, so offset alone would miss it', () => {
  const rows = frameSet()
  rows[2].body[1] += .03
  rows[2].root[1] += .03
  const r = assessMotion(rows,motion)
  assert.deepEqual(errors(r),['bodyFloor','bodyMesh','rootMesh','anchorDrift'])
  near(r.stats.bodyMesh.worst.value,-.03)
  near(r.stats.rootMesh.worst.value,-.03)
})

test('geometry differs from collider, model turns upside down and slides', () => {
  const rows = frameSet(), f = rows[0]
  f.root[2] += .25
  f.modelUp = [0,-1,0]
  for (const vertex of f.bodyFace) vertex[1] -= .04
  const r = assessMotion(rows,motion)
  assert.deepEqual(errors(r),['rootSide','bodyMesh','rootMesh','tiltDeg'])
  near(r.stats.tiltDeg.worst.value,180)
  near(r.stats.bodyMesh.worst.value,.04)
})

test('off-axis floor sample, parallel, degenerate and out-of-bounds faces cannot quietly pass', () => {
  const rows = frameSet()
  rows[0].floor[0] += 1
  rows[0].rootFace = [[0,7,0],[0,7,1],[1,7,1]]
  rows[1].rootFace = [[0,0,0],[1,0,0],[1,1,0]]
  rows[2].rootFace = [[1,1,1],[2,2,2],[3,3,3]]
  rows[3].rootFace = null
  rows[4].floor = null
  const r = assessMotion(rows,motion)
  assert.equal(r.ok,false)
  assert.equal(r.stats.rootMesh.missing,4)
  assert.equal(r.stats.bodyFloor.missing,1)
  assert.equal(r.stats.floorSide.worst.value,1)
})

test('off-centre triangle seam, sloped face and opposite winding keep signed distance', () => {
  const rows = [0,.5,1].map(t => ({t,body:[.75,0,0],up:[0,1,0],
    bodyFace:[[0,0,0],[1,1,0],[0,0,1]]}))
  rows[1].bodyFace.reverse()
  const r = assessMotion(rows,{minDuration:1,maxGap:.5,limits:{bodyMesh:1}})
  assert.deepEqual(r.failures,[])
  near(r.stats.bodyMesh.worst.value,-.75)
})

test('a one-way held crossing catches backtracking, input inversion, a lost command and zone chatter', () => {
  const rows = frameSet().map((f,i) => ({...f, intent:[0,0,1], wish:[0,0,1],
    zone:i<2 ? 'A':'B', progress:i}))
  const plan = {...motion, limits:{intentDeg:5,retreat:.1,zoneChanges:1},minProgress:4}
  assert.equal(assessMotion(rows,plan).ok,true)
  rows[3].progress = 1
  rows[3].wish = [0,0,-1]
  rows[3].zone = 'A'
  rows[4].wish = [0,0,0]
  const r = assessMotion(rows,plan)
  assert.deepEqual(errors(r),['intentDeg','retreat','zoneChanges','intentDeg','zoneChanges'])
  near(r.stats.intentDeg.worst.value,180)
  assert.equal(r.stats.intentDeg.missing,1)
  for (const f of rows) f.progress = 0
  assert.ok(errors(assessMotion(rows,plan)).includes('progress'))
})

test('truncated, gapped, malformed, repeated and unmeasured traces fail closed', () => {
  const rows = frameSet()
  assert.deepEqual(errors(assessMotion([rows[0],rows[2]],motion)),['gap','short-trace'])
  assert.throws(() => assessMotion([rows[0],rows[0]],motion),/bad time/)
  assert.throws(() => assessMotion(rows,{...motion,limits:{typo:1}}),/unknown metric/)
  assert.throws(() => assessMotion(rows,{...motion,limits:{}}),/metric/)
  rows[2].body[0] = NaN
  assert.throws(() => assessMotion(rows,motion),/frame 2.*body/)
  rows[2].body = [1,,3]
  assert.throws(() => assessMotion(rows,motion),/frame 2.*body/)
  rows[2] = {...deck(.5),up:[0,0,0]}
  assert.throws(() => assessMotion(rows,motion),/direction/)
})

const ready = {controls:true,camera:'lane',ride:'R',carry:'C',pending:false}
const flip = {earliest:.2,recoverBy:.3,through:.5,maxGap:.1,expected:ready,
  landing:{shift:.5,laneError:.001,previewError:.01}}
const excursion = () => [0,.1,.2,.3,.4,.5].map((t,i) => ({
  t,active:i<2,state:i>=3 ? {...ready} : undefined,
  commit:i===2 ? {at:[1.2,0,2.2],target:[1,0,2],normal:[-1,0,1],
    preview:[1.2,0,2.2],clear:true} : null
}))

test('an independently clear nearby fallback stays in the slanted lane', () => {
  const r = assessFlip(excursion(),flip)
  assert.equal(r.ok,true)
  near(r.release.shift,Math.sqrt(.08))
  near(r.release.laneError,0)
})

test('stale preview, wrong depth, unsafe landing, movement and carry loss remain distinct', () => {
  const rows = excursion()
  rows[2].commit.at[2] += 2
  rows[2].commit.clear = false
  rows[4].state.controls = false
  delete rows[4].state.carry
  assert.deepEqual(errors(assessFlip(rows,flip)),
    ['unsafe-destination','previewError','laneError','shift','state.controls','state.carry'])
})

test('blocked premature commit, retrigger and duplicate landing cannot pass', () => {
  const rows = excursion()
  rows[1] = {...rows[2],t:.1}
  rows[4].active = true
  assert.deepEqual(errors(assessFlip(rows,flip)),['release-time','unexpected-commit','reentered'])
})

test('interruptions drop the return event and preserve the destination camera through the old deadline', () => {
  const plan = {...flip,landing:null,expected:{controls:true,camera:'destination',pending:false}}
  const rows = excursion()
  for (const f of rows) f.state = {...plan.expected}
  assert.deepEqual(errors(assessFlip(rows,plan)),['unexpected-commit'])
  rows[2].commit = null
  assert.equal(assessFlip(rows,plan).ok,true)
  rows[5].state.camera = 'lane'
  assert.deepEqual(errors(assessFlip(rows,plan)),['state.camera'])
  assert.deepEqual(errors(assessFlip(rows.slice(0,-1),plan)),['short-trace'])
})

test('no release, absent preview and missing commit report only what was sampled', () => {
  const rows = excursion()
  rows[2].commit.preview = null
  assert.deepEqual(errors(assessFlip(rows,flip)),['previewError'])
  rows[2].commit = null
  assert.deepEqual(errors(assessFlip(rows,flip)),['missing-commit'])
  for (const f of rows) f.active = true
  assert.ok(errors(assessFlip(rows,flip)).includes('no-release'))
})

test('a static player left behind by the moving deck cannot pass on alignment alone', () => {
  const rows = frameSet()
  for (const f of rows) f.body = f.root = rows[0].body
  const r = assessMotion(rows,{...motion,limits:{rootUp:.01,rootSide:.01,anchorDrift:.01}})
  assert.equal(r.failures.length,4)
  assert.ok(r.failures.every(issue => issue.key === 'anchorDrift'))
})

test('an empty hand is observable and distinct from a missing observation', () => {
  const plan = {...flip,expected:{carry:null}}
  const rows = excursion()
  for (const f of rows) f.state = {carry:null}
  assert.equal(assessFlip(rows,plan).ok,true)
  delete rows[4].state
  rows[5].state.carry = undefined
  assert.deepEqual(errors(assessFlip(rows,plan)),['state.carry','state.carry'])
  assert.throws(() => assessFlip(rows,{...plan,landing:undefined}),/landing/)
  assert.throws(() => assessFlip(rows,{...plan,through:.2}),/through/)
  assert.throws(() => assessFlip(rows,{...plan,earliest:0}),/before earliest/)
})

test('a late release and camera failure are both attributable even if recovery follows', () => {
  const rows = excursion()
  rows[4].commit = rows[2].commit
  rows[2].commit = null
  rows[2].active = rows[3].active = true
  rows[3].state.camera = 'top-down'
  assert.deepEqual(errors(assessFlip(rows,flip)),['still-active','state.camera','release-time'])
})

test('10,000 seeded interior points retain signed distance for oblique rays', () => {
  let seed = 20161219
  const random = () => (seed = (Math.imul(1664525,seed)+1013904223) >>> 0) / 4294967296
  const xyz = () => Array.from({length:3},() => 2*random()-1)
  const plus = (a,b) => a.map((v,i) => v+b[i])
  const scale = (a,s) => a.map(v => v*s)
  const plan = {minDuration:1,maxGap:1,limits:{bodyMesh:1}}
  for (let i=0; i<10000; i++) {
    const bodyFace = [xyz(),xyz(),xyz()]
    const weights = xyz().map(Math.abs), sum = weights.reduce((a,b) => a+b)
    const target = bodyFace.map((p,j) => scale(p,weights[j]/sum)).reduce(plus)
    const up = xyz(), height = 2*random()-1
    const body = plus(target,scale(up,height/Math.hypot(...up)))
    const f = {body,up,bodyFace}
    const r = assessMotion([{...f,t:0},{...f,t:1}],plan)
    assert.equal(r.ok,true,'triangle ' + i)
    near(r.stats.bodyMesh.worst.value,height)
  }
})

test('triangle height remains measurable across scales and non-unit up vectors', () => {
  for (const size of [1e-130,1,1e130]) {
    const bodyFace = [[0,0,0],[size,0,0],[0,0,size]]
    const body = [.25*size,size,.25*size]
    const rows = [0,1].map(t => ({t,bodyFace,body,up:[0,Number.MIN_VALUE,0]}))
    const r = assessMotion(rows,{minDuration:1,maxGap:1,limits:{bodyMesh:size/2}})
    assert.deepEqual(errors(r),['bodyMesh','bodyMesh'])
    near(r.stats.bodyMesh.worst.value/size,1)
  }
})

test('rounding a deadline cannot hide a bad recovery or mask a short trace', () => {
  const rows = excursion()
  rows[3].t = .3 - Number.EPSILON
  rows[3].state.controls = false
  assert.deepEqual(errors(assessFlip(rows,flip)),['state.controls'])
  rows[3].state.controls = true
  rows[2].t = .2 - Number.EPSILON
  assert.equal(assessFlip(rows,flip).ok,true)
  const short = [deck(0),deck(1e-11)]
  const r = assessMotion(short,{...motion,maxGap:1e-12,minDuration:2e-11})
  assert.deepEqual(errors(r),['gap','short-trace'])
})

test('a point inside the face bounding box can be outside the far edge', () => {
  const bodyFace = [[0,0,0],[1,0,0],[0,0,1]]
  const rows = [.5,.51].map((x,t) => ({t,bodyFace,body:[x,0,.5],up:[0,1,0]}))
  const r = assessMotion(rows,{minDuration:1,maxGap:1,limits:{bodyMesh:0}})
  assert.equal(r.stats.bodyMesh.samples,1)
  assert.equal(r.stats.bodyMesh.missing,1)
  assert.equal(r.failures[0].i,1)
})

test('small consecutive reversals accumulate against the furthest progress', () => {
  const rows = frameSet().map((f,i) => ({...f,progress:[0,1,.94,.88,2][i]}))
  const r = assessMotion(rows,{...motion,limits:{retreat:.1},minProgress:2})
  assert.deepEqual(errors(r),['retreat'])
  near(r.stats.retreat.worst.value,.12)
})
