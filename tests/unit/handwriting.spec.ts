import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { gradeWriting, judgeStroke, type Point } from '../../src/domain/handwriting'

function glyph(char: string): Point[][] {
  const {medians} = JSON.parse(readFileSync('node_modules/hanzi-writer-data/' + char + '.json', 'utf8'))
  return medians.map((path: Point[]) => path.map(([x,y]) => [60 + x * 880/1024, 60 + (900 - y) * 880/1024]))
}

test('真实字库的点、撇捺、折、钩及相交笔画都能通过，正写与倒写可区分', () => {
  for (const char of '永十行小三乙心钩火山口银水一龙赢') {
    const medians = glyph(char)
    medians.forEach((points, i) => {
      const verdict = judgeStroke(points, medians, i)
      expect(verdict, char + i).toMatchObject({level:'ok', score:100})
      const reverse = judgeStroke(points.slice().reverse(), medians, i)
      expect(reverse.level, char + i).toBe('wrong')
      expect(reverse.message, char + i).toContain('方向')
    })
  }
})

test('允许自然手写，忽略重复触点、轻微抖动和笔锋差异', () => {
  const cross = glyph('十')
  expect(judgeStroke([[155,450],[155,450],[250,460],[251,458],[850,420]], cross, 0).level).toBe('ok')
  expect(judgeStroke([[490,145],[490,860]], cross, 1).level).toBe('ok')
  expect(judgeStroke([[417,120],[527,190]], glyph('永'), 0).level).toBe('ok')
  expect(judgeStroke([[518,170],[510,790],[394,751]], glyph('小'), 0).level).not.toBe('wrong')
  expect(judgeStroke([[328,346],[702,320],[645,605]], glyph('口'), 1).level).not.toBe('wrong')
})

test('笔形正确仍检查绝对位置，提示向正确方向调整', () => {
  const medians = glyph('一')
  const move = (dx: number,dy: number) => judgeStroke(medians[0].map(([x,y])=>[x+dx,y+dy]), medians, 0)
  expect(move(0,22).level).toBe('ok')
  expect(move(0,68)).toMatchObject({level:'near', message:expect.stringContaining('上')})
  expect(move(-60,0).message).toContain('右')
  expect(move(105,0)).toMatchObject({level:'wrong', message:expect.stringContaining('左')})
  expect(move(0,-190)).toMatchObject({level:'wrong', message:expect.stringContaining('下')})
})

test('区分同方向的不同笔、交叉笔和重复写已完成的笔', () => {
  for (const c of '三十') {
    const paths = glyph(c)
    for (const [i,j] of [[0,1],[1,0]]) {
      expect(judgeStroke(paths[i], paths, j)).toMatchObject({
        level:'wrong', message:expect.stringContaining('第'+(j+1)+'笔')
      })
    }
  }
})

test('过长、过短、变形、漏钩都要求重写', () => {
  const bar = glyph('一')
  expect(judgeStroke([[162,500],[401,490]],bar,0).message).toContain('短')
  expect(judgeStroke([[0,490],[1000,490]],bar,0).message).toContain('长')
  expect(judgeStroke([[160,496],[510,710],[855,489]],bar,0).level).toBe('wrong')
  expect(judgeStroke([[488,170],[515,785]],glyph('小'),0).level).toBe('wrong')
  expect(judgeStroke([[324,334],[498,310],[489,807]],glyph('永'),1).level).toBe('wrong')
})

test('无轨迹、点按及无效索引不通过', () => {
  const paths = glyph('永')
  expect(judgeStroke([], paths, 0).level).toBe('wrong')
  expect(judgeStroke([[425,119],[425,119]], paths, 0).level).toBe('wrong')
  expect(judgeStroke([[425,119],[429,118]], paths, 0).level).toBe('wrong')
  expect(judgeStroke(paths[0], paths, 7).level).toBe('wrong')
})

test('整字分数取已通过各笔的平均分，重试扣分有上限', () => {
  const paths = glyph('一')
  const good = judgeStroke(paths[0], paths, 0)
  const near = judgeStroke(paths[0].map(([x,y])=>[x+50,y]), paths, 0)
  expect(gradeWriting([], 1)).toBe(0)
  expect(gradeWriting([good], 0)).toBe(100)
  expect(gradeWriting([good], 1)).toBeLessThan(100)
  expect(gradeWriting([good], 80)).toBe(80)
  expect(gradeWriting([good,near], 0)).toBe(Math.round((100 + near.score)/2))
})
