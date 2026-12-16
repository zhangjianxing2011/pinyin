export type Point = [number, number]
export type Verdict = {
  level: 'ok' | 'near' | 'wrong'
  message: string
  score: number
}

// All coordinates use the full writing square (1000 × 1000, y pointing down).
const samples = 32
const distance = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1])
const wrong = (message: string): Verdict => ({ level: 'wrong', message, score: 0 })

function distances(points: Point[]) {
  const lengths = [0]
  for (let i = 1; i < points.length; i++) {
    lengths.push(lengths[i - 1] + distance(points[i], points[i - 1]))
  }
  return lengths
}

// Sample by distance rather than time. Slow corners and repeated pointer events
// must not carry more weight than a quickly drawn line of the same length.
function sample(points: Point[]): Point[] {
  if (points.length < 2 || points.some(([x,y]) => !Number.isFinite(x + y))) return []
  const lengths = distances(points)
  const length = lengths.at(-1)!
  if (length < 1) return []
  let i = 1
  return Array.from({length: samples + 1}, (_, n): Point => {
    const d = length * (n / samples)
    while (lengths[i] < d) i++
    const t = (d - lengths[i - 1]) / (lengths[i] - lengths[i - 1] || 1)
    const [x,y] = points[i - 1]
    return [x + (points[i][0] - x) * t, y + (points[i][1] - y) * t]
  })
}

function meanGap(a: Point[], b: Point[]) {
  return a.reduce((sum, point, i) => sum + distance(point, b[i]), 0) / a.length
}

function direction(dx: number, dy: number) {
  return Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? '右' : '左') : (dy > 0 ? '下' : '上')
}

// Offset from the nearest point on any segment, even between sparse events.
function offsetFrom([x,y]: Point, path: Point[]): Point {
  let best = Infinity, dx = x-path[0][0], dy = y-path[0][1]
  for (let i = 1; i < path.length; i++) {
    const [a,b] = path[i-1]
    const u = path[i][0]-a, v = path[i][1]-b
    const t = Math.max(0, Math.min(1, ((x-a)*u + (y-b)*v) / (u*u + v*v || 1)))
    const ex = x-a-t*u, ey = y-b-t*v
    const squared = ex*ex + ey*ey
    if (squared < best) {
      best = squared
      dx = ex
      dy = ey
    }
  }
  return [dx,dy]
}

// Compare the actual joins in board coordinates. Font centerlines can stop
// short of a join by about one pen width, so keep that gap in the reference.
function checkSpacing(ink: Point[], target: Point[], previous: Point[][], medians: Point[][]) {
  for (let i = previous.length - 1; i >= 0; i--) {
    const earlier = previous[i], reference = medians[i]
    if (!reference?.length || !earlier?.length) continue
    for (const n of [0, samples, samples/4, samples/2, 3*samples/4]) {
      const offset = offsetFrom(target[n], reference)
      const expected = Math.hypot(...offset)
      const endpoint = n === 0 || n === samples
      if (expected <= 38) {
        const drawn = offsetFrom(ink[n], earlier)
        const gap = Math.hypot(...drawn)
        // Require nearly opposite offsets (within 30 degrees). At a bend
        // even slight jitter can switch which segment is closest.
        if (endpoint && gap > 32 && distance(drawn, offset) > 52 &&
            drawn[0]*offset[0]+drawn[1]*offset[1] < -Math.cos(Math.PI/6) * gap * expected) {
          return (n ? '收笔' : '起笔') + '越过了第' + (i+1) + '笔'
        }
        if (gap > Math.max(46, expected + (endpoint ? 35 : 50))) {
          return '和第' + (i+1) + '笔离得太远，靠近一点'
        }
      } else if (endpoint && expected >= 70 && expected <= 180) {
        const actual = Math.hypot(...offsetFrom(ink[n], earlier))
        // A horizontal may extend past a join, e.g. the bottom of 口.
        // A shorter overhang should not be mistaken for collapsed spacing.
        const inside = target[n === 0 ? samples/8 : samples*7/8]
        if (actual < 0.58 * expected && expected - actual > 42 &&
            Math.hypot(...offsetFrom(inside, reference)) >= expected - 20) {
          return '和第' + (i+1) + '笔挤在一起了，留些空隙'
        }
      }
    }
  }
}

function checkShape(ink: Point[], target: Point[], length: number) {
  const [x,y] = target[0], [a,b] = ink[0]
  const dx = target[samples][0]-x, dy = target[samples][1]-y
  const u = ink[samples][0]-a, v = ink[samples][1]-b
  const span = Math.hypot(dx,dy)
  // A short horizontal written as a rising diagonal has a small mean error.
  // Compare angles only when the stroke has a clear overall direction.
  if (span > 0.78 * length && span >= 60) {
    const angle = Math.atan2(Math.abs(dx*v-dy*u), dx*u+dy*v)
    if (angle > Math.PI/8) {
      if (Math.abs(dy) < span * 0.25) return '这一笔太斜了，写平一点'
      if (Math.abs(dx) < span * 0.25) return '这一笔太斜了，写直一点'
      return '方向偏了，跟着示范再写一次'
    }
  }
  // Locate a downward stroke's hook at its lowest point. Measure its return
  // from there so moving the corner or rounding the turn is still allowed.
  const lowest = (path: Point[]) => path.reduce((best,p,i) => p[1] > path[best][1] ? i : best, 0)
  const turn = lowest(target)
  if (turn >= 20 && turn < samples && target[turn][1]-target[turn-6][1] > 45) {
    const rise = target[turn][1] - target[samples][1]
    const back = target[turn][0] - target[samples][0]
    // A broad curved base can have several equally low points (竖弯钩).
    // Use the final tangent to distinguish upward hooks from side hooks.
    const last = target[Math.max(turn, samples-2)]
    if (rise > 50 && last[1]-target[samples][1] > 2*Math.abs(last[0]-target[samples][0])) {
      if (ink[lowest(ink)][1]-ink[samples][1] < rise * 0.42) return '收笔要往上钩出'
    } else if (rise > 18 && Math.abs(back) > 50) {
      const actual = ink[lowest(ink)][0] - ink[samples][0]
      if (actual / back < 0.42) return '收笔要往' + (back > 0 ? '左' : '右') + '钩出'
    }
  }
}

export function judgeStroke(input: Point[], medians: Point[][], index: number, previous: Point[][] = []): Verdict {
  const target = sample(medians[index] || [])
  if (!target.length) return wrong('请重新打开这个字')
  const ink = sample(input)
  if (!ink.length) return wrong('按住起笔点，顺着这一笔写')
  const length = distances(target).at(-1)!
  // Re-measure after sampling so tiny high-frequency tremors do not inflate length.
  const drawn = distances(ink).at(-1)!
  if (drawn < Math.min(25, length * 0.35)) return wrong('这一笔太短了，再写长一点')

  const gap = meanGap(ink, target)
  // Only call it a stroke-order error if another stroke is a substantially
  // better match. Nearby parallel strokes can be just a finger width apart.
  if (gap > 32) {
    for (let i = 0; i < medians.length; i++) {
      if (i === index) continue
      const other = sample(medians[i])
      if (other.length && meanGap(ink, other) < Math.min(50, gap * 0.55, gap - 26)) {
        return wrong('笔顺不对，请先写第' + (index + 1) + '笔')
      }
    }
  }

  // Keep translation for position feedback, remove only that offset when
  // judging shape and direction. Scaling would conceal a length error.
  let dx = 0, dy = 0
  for (let i = 0; i < ink.length; i++) {
    dx += ink[i][0] - target[i][0]
    dy += ink[i][1] - target[i][1]
  }
  dx /= ink.length
  dy /= ink.length
  const centered = ink.map(([x,y]): Point => [x - dx, y - dy])
  const shape = meanGap(centered, target)
  if (meanGap(centered.slice().reverse(), target) < shape * 0.65) {
    return wrong('方向反了，从另一头起笔')
  }
  const shift = Math.hypot(dx,dy)
  const move = '往' + direction(-dx,-dy) + '移一点'
  const size = Math.min(1, length / 500)
  const long = drawn > length
  const lengthTip = long ? '这一笔写长了，收短一点' : '这一笔写短了，再写长一点'
  const lengthError = Math.abs(drawn - length) / Math.max(length, 120)
  const turnTip = '跟着示范，注意转弯和收笔'
  const shapeLimit = 16 + 28 * size
  const startGap = distance(ink[0], target[0])
  const endGap = distance(ink[samples], target[samples])
  const endLimit = 52 + 40 * size
  const endpoint = Math.max(startGap, endGap)
  const which = startGap > endGap ? 0 : samples
  const endpointTip = (which ? '收笔' : '起笔') + '再往' +
    direction(target[which][0] - ink[which][0], target[which][1] - ink[which][1]) + '一点'

  if (lengthError > 0.32) return wrong(lengthTip)
  const shapeTip = checkShape(ink, target, length)
  if (shapeTip) return wrong(shapeTip)
  if (shift > 45 + 28 * size) return wrong('位置偏了，' + move)
  if (shape > shapeLimit) return wrong('笔形不对，跟着示范再写一次')
  if (endpoint > endLimit) return wrong(endpointTip)

  // A missed hook can affect only the last few samples of a long stroke.
  const tail = distance(centered[samples], target[samples])
  if (tail > endLimit * 0.82 && tail > shape * 1.6) return wrong(turnTip)
  if (centered.some((p,i) => distance(p,target[i]) > 35 + 40 * size)) return wrong(turnTip)
  const spacingTip = checkSpacing(ink, target, previous, medians)
  if (spacingTip) return wrong(spacingTip)

  let tip = ''
  if (shift > 40) tip = '稍微' + move
  else if (endpoint > endLimit * 0.62) tip = endpointTip
  else if (lengthError > 0.19) tip = lengthTip
  else if (shape > shapeLimit * 0.62) tip = '再贴近范字一点'
  const penalty = Math.round(shift / 5 + 12 * shape / shapeLimit + 28 * lengthError)
  if (tip) return { level: 'near', message: tip, score: Math.min(89, 100 - penalty) }
  return { level: 'ok', message: '这一笔写对了', score: Math.max(90, 100 - penalty) }
}

// Only accepted strokes count toward the average. Bound the cost of retries
// so practice still rewards a good final trace.
export function gradeWriting(verdicts: Verdict[], errors: number): number {
  if (!verdicts.length) return 0
  const average = verdicts.reduce((sum, v) => sum + v.score, 0) / verdicts.length
  return Math.max(0, Math.round(average - Math.min(20, Math.max(0, errors) * 3)))
}
