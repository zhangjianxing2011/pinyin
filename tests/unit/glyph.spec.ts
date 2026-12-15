import { readFileSync } from 'node:fs'
import { createSSRApp } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { test, expect, vi } from 'vitest'
import { createGlyphReader } from '../../src/workers/glyph.worker'
import index from '../../src/content/glyphIndex.json'
import HanziPlayer from '../../src/components/HanziPlayer.vue'

function query(char: string) {
  return { char, queryId: 7, slotRevision: 13 }
}

function localAssets() {
  return vi.fn(async (path: RequestInfo | URL) => {
    expect(path).toMatch(/^\/hanzi\/\d+\.bin$/)
    return new Response(readFileSync('public' + String(path)))
  })
}

test('字库完整，归档未改动原始 JSON 或许可文件', () => {
  const chars = Array.from(index.chars)
  expect(chars).toHaveLength(9574)
  for (const char of ['用', '银', '行', '一', '龟', chars.at(-1)!]) {
    const pos = chars.indexOf(char)
    const group = Math.floor(pos / index.groupSize)
    const start = pos % index.groupSize ? index.offsets[pos - 1]! : 0
    const packed = readFileSync('public/hanzi/' + group + '.bin')
    expect(packed.subarray(start, index.offsets[pos]))
      .toEqual(readFileSync('node_modules/hanzi-writer-data/' + char + '.json'))
  }
  expect(readFileSync('public/hanzi/ARPHICPL.TXT'))
    .toEqual(readFileSync('node_modules/hanzi-writer-data/ARPHICPL.TXT'))
})

test('不支持的字不请求文件，支持的字保留字位、查询编号和笔画顺序', async () => {
  const request = localAssets()
  const read = createGlyphReader(request)
  for (const missing of ['𠮷', '', '银行', '../']) {
    expect(await read(query(missing))).toEqual({ ...query(missing), data: null })
  }
  expect(request).not.toHaveBeenCalled()
  for (const [char, n] of [['用', 5], ['行', 6], ['永', 5], ['人', 2]] as const) {
    const response = await read(query(char))
    expect(response).toMatchObject(query(char))
    expect(response.data?.strokes.length).toBe(n)
    expect(response.data?.medians.length).toBe(n)
  }
})

test('最近 32 字缓存会淘汰最久未读项，同组并发请求复用一次加载', async () => {
  const request = localAssets()
  const read = createGlyphReader(request)
  const chars = Array.from(index.chars).slice(0, 33)
  await Promise.all(chars.slice(0,32).map(c => read(query(c))))
  expect(request).toHaveBeenCalledTimes(1)
  await read(query(chars[0]!))
  await read(query(chars[32]!))
  await read(query(chars[0]!))
  expect(request).toHaveBeenCalledTimes(2)
  await read(query(chars[1]!))
  expect(request).toHaveBeenCalledTimes(3)
})

test('基础字笔序方向回归，坐标以正上方为正 Y', async () => {
  const read = createGlyphReader(localAssets())
  const directions: Record<string, string> = {
    一: '横', 十: '横竖', 人: '撇捺', 木: '横竖撇捺',
    行: '撇撇竖横横竖', 用: '撇折横横竖',
  }
  for (const [char, expected] of Object.entries(directions)) {
    const { data } = await read(query(char))
    expect(data?.medians.map(path => {
      const [x, y] = path[0]!
      const [u, v] = path.at(-1)!
      if (v > y - 100 && u > x) return '横'
      if (path.slice(1).some(([px, py]) => px > x + 200 && py >= y - 50)) return '折'
      if (u < x - 100) return '撇'
      if (u > x + 100) return '捺'
      return '竖'
    }).join('')).toBe(expected)
  }
})

test('损坏字形可重试，不会被当作缺字缓存', async () => {
  const request = localAssets().mockResolvedValueOnce(new Response('bad'))
  const read = createGlyphReader(request)
  expect((await read(query('用'))).error).toBeTruthy()
  expect((await read(query('用'))).data?.strokes.length).toBe(5)
})

test('切换到其他分组会取消过时读取，新字照常返回', async () => {
  let canceled = false
  const request = localAssets()
  const read = createGlyphReader(async (path, init) => {
    if (path === '/hanzi/0.bin') return new Promise<Response>((_, reject) => {
      init!.signal!.addEventListener('abort', () => { canceled = true; reject(new Error()) })
    })
    return request(path)
  })
  const old = read(query(Array.from(index.chars)[0]!))
  expect((await read(query('用'))).data?.strokes.length).toBe(5)
  await old
  expect(canceled).toBe(true)
})

test('组件可根据完整笔数恢复，缺字仅影响笔顺区域', async () => {
  const { data } = await createGlyphReader(localAssets())(query('用'))
  const props = { char: '用', data, completed: 2, active: false, paused: false }
  const html = await renderToString(createSSRApp(HanziPlayer, props))
  expect(html).toContain('已写 2 笔')
  expect(html).toContain('继续')
  expect(html.match(/data-testid="hanzi-step"/g)).toHaveLength(5)
  const missing = await renderToString(createSSRApp(HanziPlayer, { ...props, data: null }))
  expect(missing).toContain('暂无笔顺数据')
  expect(missing).not.toContain('hanzi-play"')
})
