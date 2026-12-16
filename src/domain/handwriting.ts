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

export function judgeStroke(input: Point[], medians: Point[][], index: number): Verdict {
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
  const shapeLimit = 19 + 39 * size
  const startGap = distance(ink[0], target[0])
  const endGap = distance(ink[samples], target[samples])
  const endLimit = 75 + 50 * size
  const endpoint = Math.max(startGap, endGap)
  const which = startGap > endGap ? 0 : samples
  const endpointTip = (which ? '收笔' : '起笔') + '再往' +
    direction(target[which][0] - ink[which][0], target[which][1] - ink[which][1]) + '一点'

  if (lengthError > 0.35) return wrong(lengthTip)
  if (shift > 74 + 23 * size) return wrong('位置偏了，' + move)
  if (shape > shapeLimit) return wrong('笔形不对，跟着示范再写一次')
  if (endpoint > endLimit) return wrong(endpointTip)

  // A missed hook can affect only the last few samples of a long stroke.
  const tail = distance(centered[samples], target[samples])
  if (tail > endLimit * 0.82 && tail > shape * 1.6) return wrong(turnTip)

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
