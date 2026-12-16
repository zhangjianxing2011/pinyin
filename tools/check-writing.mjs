import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createServer } from 'vite'

// Run after npm test or node tools/prepare-content.mjs. Exercise the packaged
// glyphs, including the same group checksums and coordinate transform as the app.
const chars = Array.from(JSON.parse(readFileSync('src/content/glyphIndex.json', 'utf8')).chars)
assert.equal(chars.length, 9574)
assert.equal(new Set(chars).size, chars.length)

// One reproducible perturbation per character. This checks tolerance to small
// variations, not handwriting recognition accuracy on real users.
function simulate(char, medians) {
  let seed = char.codePointAt(0)
  const random = () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return seed / 0x80000000 - 1
  }
  const scale = 1 + random() * 0.05
  const dx = random() * 20, dy = random() * 20
  const move = (v, offset) => Math.round(Math.max(0, Math.min(1000,
    500 + (v - 500) * scale + offset + random() * 5)))
  return medians.map(line => line.map(([x, y]) => [move(x, dx), move(y, dy)]))
}

const server = await createServer({
  server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true },
  appType: 'custom',
})
try {
  const { judgeStroke } = await server.ssrLoadModule('/src/domain/handwriting.ts')
  const { createGlyphReader } = await server.ssrLoadModule('/src/workers/glyph.worker.ts')
  const read = createGlyphReader(async path => new Response(readFileSync('public' + path)))
  const exact = { failed: 0, failedChars: 0, examples: [] }
  const simulated = { failed: 0, failedChars: 0, examples: [] }
  let strokes = 0
  function replay(char, medians, paths, stats) {
    const previous = []
    const before = stats.failed
    for (const [index, points] of paths.entries()) {
      const result = judgeStroke(points, medians, index, previous)
      if (result.level === 'wrong') {
        stats.failed++
        if (stats.examples.length < 10) stats.examples.push(`${char} 第 ${index + 1} 笔，${result.message}`)
      }
      previous.push(points)
    }
    if (stats.failed > before) stats.failedChars++
  }
  for (const [queryId, char] of chars.entries()) {
    const { data, error } = await read({ queryId, char, slotRevision: 0 })
    assert.ok(data, char + ' ' + error)
    const medians = data.medians.map(line =>
      line.map(([x, y]) => [60 + x * 880 / 1024, 60 + (900 - y) * 880 / 1024]))
    strokes += medians.length
    replay(char, medians, medians, exact)
    replay(char, medians, simulate(char, medians), simulated)
  }
  const rate = (failed, n) => `${n - failed}/${n} (${(100 * (1 - failed/n)).toFixed(3)}%)`
  for (const [label, stats] of [['范字', exact], ['模拟手写', simulated]]) {
    console.log(label, '笔画通过', rate(stats.failed, strokes), '整字通过', rate(stats.failedChars, chars.length))
    if (stats.examples.length) console.log(stats.examples.join('\n'))
  }
  assert.equal(exact.failed, 0, '范字轨迹应全部通过')
  assert.equal(simulated.failed, 0, '轻微偏移的模拟轨迹应全部通过')
} finally {
  await server.close()
}
