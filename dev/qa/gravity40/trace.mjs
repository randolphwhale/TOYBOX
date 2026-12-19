// Independent QA math. Input vectors are [x,y,z] in world space at the same instant.
const sub = (a, b) => [a[0]-b[0], a[1]-b[1], a[2]-b[2]]
const dot = (a, b) => a[0]*b[0] + a[1]*b[1] + a[2]*b[2]
const cross = ([a,b,c], [x,y,z]) => [b*z-c*y, c*x-a*z, a*y-b*x]
const norm = v => Math.hypot(...v)
const finite = Number.isFinite
const largest = ([x,y,z]) => Math.max(Math.abs(x), Math.abs(y), Math.abs(z))
const divide = (v, scale) => v.map(x => x / scale)
// Allow rounding at a tick boundary without a fixed floor on the trace's time scale.
const later = (t, base, delay=0) => t - base - delay >
  8 * Number.EPSILON * Math.max(Math.abs(t),Math.abs(base),Math.abs(delay))

function requireData(condition, message) {
  if (!condition) throw new TypeError(message)
}

function vec(v, name) {
  requireData(Array.isArray(v) && v.length === 3 && [0,1,2].every(i => finite(v[i])),
    name + ' needs three finite coordinates')
  return v
}

function unit(v, name) {
  const scale = largest(vec(v,name))
  requireData(scale > 0, name + ' has no usable direction')
  const scaled = divide(v,scale)
  return divide(scaled,norm(scaled))
}

const degrees = (a, b) => Math.atan2(norm(cross(a,b)), dot(a,b)) * 180 / Math.PI

// Two-sided line along -up. Keep negative distances to expose sinking.
// A hit on the infinite plane outside this actual triangle is a miss.
function triangleGap(origin, up, face) {
  if (face === null) return null
  requireData(Array.isArray(face) && face.length === 3, 'expected three triangle vertices or null')
  const [a,b,c] = face.map((v,i) => vec(v, 'vertex ' + i))
  // Scale edges independently so the triple product cannot lose a small height.
  const ab = sub(b,a), ac = sub(c,a), s = sub(origin,a)
  const m = largest(ab), n = largest(ac)
  if (!m || !n) return null
  const e = divide(ab,m), f = divide(ac,n)
  const d = up.map(x => -x), p = cross(d,f), q = cross(s,e)
  const det = dot(e,p)
  if (Math.abs(det) <= 1e-10 * norm(e) * norm(f)) return null
  const u = dot(s,p) / det / m, v = dot(d,q) / det / n
  if (!finite(u) || !finite(v) || u < -1e-9 || v < -1e-9 || u+v > 1+1e-9) return null
  return dot(f,q) / det
}

function checkTime(frames, maxGap, failures) {
  requireData(finite(maxGap) && maxGap > 0, 'set a positive maxGap in seconds')
  requireData(Array.isArray(frames) && frames.length >= 2, 'need at least two frames')
  let worstGap = 0
  for (const [i,f] of frames.entries()) {
    requireData(finite(f?.t) && (!i || f.t > frames[i-1].t), 'bad time at frame ' + i)
    if (!i) continue
    const gap = f.t - frames[i-1].t
    requireData(finite(f.t-frames[0].t), 'time range overflow at frame ' + i)
    if (later(f.t, frames[i-1].t, maxGap)) failures.push({i, t:f.t, key:'gap', gap, maxGap})
    worstGap = Math.max(worstGap, gap)
  }
  return worstGap
}

// Select a homogeneous window, then supply absolute limits for each required metric.
// Missing geometry is recorded separately. Malformed data throws with frame context.
export function assessMotion(frames, {maxGap, minDuration, limits, minProgress}) {
  const failures = [], stats = {}
  const worstGap = checkTime(frames, maxGap, failures)
  const duration = frames.at(-1).t - frames[0].t
  requireData(finite(minDuration) && minDuration > 0, 'set a positive minDuration in seconds')
  if (later(frames[0].t, frames.at(-1).t, -minDuration)) failures.push({key:'short-trace', duration, minDuration})
  let furthest = -Infinity, changes = 0
  const metrics = {
    rootUp: (f,u) => dot(sub(vec(f.root,'root'),f.body),u),
    rootSide: (f,u) => norm(cross(sub(vec(f.root,'root'),f.body),u)),
    bodyFloor: (f,u) => f.floor === null ? null : dot(sub(f.body,vec(f.floor,'floor')),u),
    floorSide: (f,u) => f.floor === null ? null : norm(cross(sub(f.body,vec(f.floor,'floor')),u)),
    bodyMesh: (f,u) => triangleGap(f.body,u,f.bodyFace),
    rootMesh: (f,u) => triangleGap(vec(f.root,'root'),u,f.rootFace),
    tiltDeg: (f,u) => degrees(u,unit(f.modelUp,'modelUp')),
    anchorDrift: f => norm(sub(f.body,vec(f.anchor,'anchor'))),
    intentDeg: f => norm(vec(f.wish,'wish')) === 0 ? null
      : degrees(unit(f.intent,'intent'),unit(f.wish,'wish')),
    retreat: f => {
      requireData(finite(f.progress), 'missing route progress')
      furthest = Math.max(furthest,f.progress)
      return furthest - f.progress
    },
    zoneChanges: (f,u,i) => {
      requireData(typeof f.zone === 'string', 'zone needs a stable name')
      if (i && frames[i-1].zone !== f.zone) changes++
      return changes
    }
  }
  const keys = Object.keys(limits)
  requireData(keys.length, 'expected at least one metric')
  for (const key of keys) {
    requireData(Object.hasOwn(metrics,key) && finite(limits[key]) && limits[key] >= 0,
      'unknown metric or invalid limit for ' + key)
    stats[key] = {samples:0, missing:0, worst:null}
  }
  for (const [i,f] of frames.entries()) {
    try {
      vec(f.body,'body')
      const up = unit(f.up,'up')
      for (const key of keys) {
        const value = metrics[key](f,up,i)
        const stat = stats[key]
        if (value === null) {
          stat.missing++
          failures.push({i, t:f.t, key, reason:'missing hit or command'})
          continue
        }
        requireData(finite(value), key + ' overflow')
        stat.samples++
        if (!stat.worst || Math.abs(value) > Math.abs(stat.worst.value))
          stat.worst = {i, t:f.t, value}
        if (Math.abs(value) > limits[key]) failures.push({i, t:f.t, key, value, limit:limits[key]})
      }
    } catch (err) {
      throw new TypeError('frame ' + i + ' at ' + f.t + 's: ' + err.message, {cause:err})
    }
  }
  if (stats.retreat || minProgress !== undefined) {
    requireData(stats.retreat && finite(minProgress) && minProgress > 0,
      'set retreat and a positive minProgress together')
    const progress = frames.at(-1).progress - frames[0].progress
    if (!finite(progress) || progress < minProgress) failures.push({key:'progress', progress, minProgress})
  }
  return {ok:!failures.length, frames:frames.length, duration, worstGap, stats, failures}
}

// One already-started excursion per window. Compare to a scenario supplied before play.
// Set landing to null for interrupted excursions that must discard their return.
export function assessFlip(frames, {maxGap, earliest, recoverBy, through, expected, landing}) {
  const failures = []
  const worstGap = checkTime(frames, maxGap, failures)
  requireData([earliest,recoverBy,through].every(finite) && earliest <= recoverBy && recoverBy < through,
    'need earliest <= recoverBy < through in seconds')
  requireData(expected && typeof expected === 'object' && !Array.isArray(expected)
    && Object.keys(expected).length && Object.values(expected).every(value =>
    value === null || ['string','boolean'].includes(typeof value) || finite(value)),
    'specify expected scalar recovery state')
  const checks = ['previewError','laneError','shift']
  requireData(landing === null || checks.every(k => finite(landing?.[k]) && landing[k] >= 0),
    'set previewError, laneError and shift limits, or landing:null on interruption')
  requireData(frames[0].t < earliest && frames[0].active === true, 'start active before earliest release')
  if (later(through,frames.at(-1).t)) failures.push({key:'short-trace', through})
  let release = null
  for (const [i,f] of frames.entries()) {
    requireData(typeof f.active === 'boolean', 'missing active flag at frame ' + i)
    const fail = (key, info={}) => failures.push({i, t:f.t, key, ...info})
    if (f.active) {
      if (release) fail('reentered')
      else if (!later(recoverBy,f.t)) fail('still-active')
    } else if (!release) {
      release = {i, t:f.t}
      if (later(earliest,f.t) || later(f.t,recoverBy)) fail('release-time', {earliest, recoverBy})
      if (landing && f.commit) {
        const {at,preview,target,normal,clear} = f.commit
        if (clear !== true) fail('unsafe-destination')
        const shift = sub(vec(at,'commit.at'),vec(target,'commit.target'))
        release.shift = norm(shift)
        release.laneError = dot(shift,unit(normal,'commit.normal'))
        release.previewError = preview == null ? null : norm(sub(at,vec(preview,'commit.preview')))
        for (const k of checks) {
          if (!finite(release[k]) || Math.abs(release[k]) > landing[k])
            fail(k,{value:release[k], limit:landing[k]})
        }
      } else if (landing) fail('missing-commit')
    }
    if (f.commit != null && (!landing || release?.i !== i)) fail('unexpected-commit')
    if (!later(recoverBy,f.t)) {
      for (const [key,want] of Object.entries(expected)) {
        const found = Object.hasOwn(f.state ?? {},key) && f.state[key] !== undefined
        if (!found || f.state[key] !== want)
          fail('state.' + key,{want, actual:found ? f.state[key] : '[missing]'})
      }
    }
  }
  if (!release) failures.push({key:'no-release'})
  return {ok:!failures.length, frames:frames.length, worstGap, release, failures}
}
