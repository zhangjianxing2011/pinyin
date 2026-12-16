import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { judgeStroke, type Point } from '../../src/domain/handwriting'

function glyph(char: string): Point[][] {
  const {medians} = JSON.parse(readFileSync('node_modules/hanzi-writer-data/' + char + '.json', 'utf8'))
  return medians.map((path: Point[]) => path.map(([x,y]) => [60 + x * 880/1024, 60 + (900 - y) * 880/1024]))
}

function evaluate(char: string, strokes: Point[][]) {
  const medians = glyph(char)
  return strokes.map((points,i) => judgeStroke(points, medians, i, strokes.slice(0,i)).level)
}

// Approximate centerlines from the reported screenshot. The final stroke
// overlaps the left vertical, so its precise starting point is uncertain.
const pixels: Point[][] = [
  [[446,668],[401,736],[340,810],[255,881],[187,928]],
  [[279,743],[328,806],[385,905],[406,980],[414,1047],[408,1120],[389,1208],[361,1257],[352,1217]],
  [[429,923],[343,1003],[270,1059],[215,1093],[198,1114]],
  [[659,612],[608,693],[554,757],[479,842],[465,862]],
  [[552,924],[591,890],[651,867],[706,858],[763,862],[798,876],[812,924],[800,1119],
   [789,1223],[774,1270],[731,1344],[701,1350],[679,1322],[638,1250],[626,1214]],
  [[551,1019],[545,1073],[543,1150],[548,1189]],
  [[510,1029],[568,1004],[621,996],[642,997],[645,1005],[611,1077],[591,1111]],
  [[551,1174],[580,1133],[613,1091],[646,1077]],
]
const screenshot: Point[][] = pixels.map(path => path.map(([x,y]) =>
  [Math.round((x-68)*1000/944), Math.round((y-543)*1000/944)]))

test('狗：左边的钩写得太短或第三笔越到钩的右侧都要重写', () => {
  const dog = glyph('狗')
  expect(judgeStroke(screenshot[1], dog, 1, [screenshot[0]])).toMatchObject({
    level:'wrong', message:expect.stringContaining('钩')
  })
  expect(judgeStroke(screenshot[2], dog, 2, dog.slice(0,2))).toMatchObject({
    level:'wrong', message:expect.stringContaining('第2笔')
  })
})

test('狗：右侧的撇和横折钩明显脱开时不能连续通过', () => {
  const dog = glyph('狗')
  const strokes = [...dog.slice(0,3), ...screenshot.slice(3,5)]
  expect(evaluate('狗', strokes).slice(3)).toContain('wrong')
})

test('狗：口的两边向下挤成尖角时不能连续通过', () => {
  const dog = glyph('狗')
  const strokes = [...dog.slice(0,5), ...screenshot.slice(5,7)]
  expect(evaluate('狗', strokes).slice(5)).toContain('wrong')
  const narrow: Point[] = [[470,490],[605,490],[510,585]]
  expect(judgeStroke(narrow, dog, 6, dog.slice(0,6))).toMatchObject({
    level:'wrong', message:expect.stringContaining('第6笔')
  })
})

test('狗：封口的横写成陡斜线应重写，不能只扣分', () => {
  const dog = glyph('狗')
  expect(judgeStroke(screenshot[7], dog, 7, dog.slice(0,7))).toMatchObject({
    level:'wrong', message:expect.stringContaining('写平')
  })
  expect(evaluate('狗', screenshot)).toContain('wrong')
})

test('口：竖与横折各自形状正确，但相对错开后不能放行', () => {
  const box = glyph('口')
  const left = box[0].map(([x,y]): Point => [x-42,y])
  const top = box[1].map(([x,y]): Point => [x+48,y])
  expect(judgeStroke(left, box, 0).level).not.toBe('wrong')
  expect(judgeStroke(top, box, 1).level).not.toBe('wrong')
  expect(judgeStroke(top, box, 1, [left]).level).toBe('wrong')
  const shifted = box.map(line => line.map(([x,y]): Point => [x+48,y]))
  expect(evaluate('口', shifted)).not.toContain('wrong')
})

test('正常手写可略微偏移，撇钩、折角、相交与封口允许自然变化', () => {
  const hand: Record<string,Point[][]> = {
    狗: [
      [[372,191],[347,251],[263,362],[174,423]],
      [[224,214],[290,288],[338,393],[356,502],[351,659],[321,751],[235,720]],
      [[323,439],[261,552],[121,667]],
      [[583,162],[545,280],[484,364],[435,421]],
      [[492,356],[733,327],[766,336],[778,360],[768,593],[743,743],[703,813],[602,757]],
      [[438,497],[450,513],[478,648]],
      [[457,505],[577,479],[597,484],[584,579],[575,612]],
      [[474,630],[537,622],[604,616]],
    ],
    口: [
      [[288,340],[310,397],[350,691]],
      [[311,359],[670,314],[697,327],[639,637]],
      [[350,669],[650,628]],
    ],
    十: [[[155,450],[251,458],[850,420]],[[490,145],[490,860]]],
    人: [[[490,210],[450,375],[343,576],[132,750]],[[455,429],[629,635],[800,740],[890,750]]],
    子: [
      [[330,232],[640,198],[511,350]],
      [[482,345],[521,431],[520,730],[484,790],[370,755]],
      [[159,495],[861,453]],
    ],
  }
  for (const [char, paths] of Object.entries(hand)) {
    expect(evaluate(char, paths), char).not.toContain('wrong')
  }
})
