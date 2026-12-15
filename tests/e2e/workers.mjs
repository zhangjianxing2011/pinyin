// Run after npm run build. Failures are injected only in this isolated Playwright context.
import assert from 'node:assert/strict'
import { readFile, access } from 'node:fs/promises'
import { createServer } from 'node:http'
import { extname, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'

const root = fileURLToPath(new URL('../../dist/', import.meta.url))
await access(resolve(root, 'index.html'))
const mime = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.json': 'application/json' }
const server = createServer(async (req, res) => {
  try {
    const path = decodeURIComponent(new URL(req.url, 'http://localhost').pathname)
    const filename = resolve(root, path === '/' ? 'index.html' : '.' + path)
    if (!filename.startsWith(resolve(root) + sep)) throw Error('Outside dist')
    const bytes = await readFile(filename)
    res.writeHead(200, { 'Content-Type': mime[extname(filename)] ?? 'application/octet-stream' })
    res.end(bytes)
  } catch {
    res.writeHead(404).end()
  }
})
await new Promise((ok, fail) => server.once('error', fail).listen(0, '127.0.0.1', ok))
const origin = 'http://127.0.0.1:' + server.address().port
let browser

// Keep the browser's real dedicated workers and local dictionaries. Hold selected
// *responses*, not requests, so even a worker with cancellation sees old data arrive last.
function instrumentWorkers() {
  const env = window.faults = {
    hold: {}, attempts: { reading: 0, glyph: 0 }, failures: {}, terminate: {},
    pending: {}, sent: { reading: 0, glyph: 0 },
    release(name) {
      const queued = env.pending[name]
      delete env.pending[name]
      queued.worker.dispatchEvent(new MessageEvent('message', { data: queued.data }))
    },
  }
  const NativeWorker = window.Worker
  window.Worker = class extends NativeWorker {
    constructor(url, options) {
      const channel = String(url).match(/(glyph|reading)\.worker/)?.[1]
      if (!channel) throw new Error('Unknown worker ' + url)
      env.attempts[channel]++
      if (env.failures[channel] > 0) {
        env.failures[channel]--
        throw new DOMException('Injected creation failure', 'SecurityError')
      }
      super(url, options)
      this.channel = channel
      this.addEventListener('message', event => {
        if (!event.isTrusted || !env.hold[channel]) return
        event.stopImmediatePropagation()
        env.hold[channel] = false
        env.pending[channel] = { worker: this, data: event.data }
      })
    }
    postMessage(...args) {
      env.sent[this.channel]++
      super.postMessage(...args)
      if (env.terminate[this.channel]) {
        env.terminate[this.channel] = false
        this.terminate()
      }
    }
  }
}

try {
  try {
    browser = await chromium.launch({ headless: true, executablePath: process.env.SHELL_EXE || undefined })
  } catch (error) {
    if (process.env.SHELL_EXE || !String(error).includes("Executable doesn't exist")) throw error
    // A local Chrome installation can run the offline tests without a browser download.
    browser = await chromium.launch({ headless: true, channel: 'chrome' })
  }
  const errors = []
  async function fresh(config = {}) {
    const page = await browser.newPage({ viewport: { width: 375, height: 812 } })
    page.setDefaultTimeout(5000)
    page.on('pageerror', e => errors.push(e.message))
    page.on('request', r => { if (new URL(r.url()).origin !== origin) errors.push('Unexpected origin ' + r.url()) })
    await page.addInitScript(instrumentWorkers)
    await page.goto(origin)
    await page.evaluate(c => Object.assign(window.faults, c), config)
    return page
  }
  async function search(page, word) {
    const input = page.getByRole('searchbox')
    await input.fill(word)
    await input.press('Enter')
    await page.locator('.detail').waitFor()
  }
  const hold = (page, channel) => page.waitForFunction(c => !!window.faults.pending[c], channel)
  const release = (page, channel) => page.evaluate(async c => {
    window.faults.release(c)
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
  }, channel)
  const attempts = page => page.evaluate(() => window.faults.attempts)
  async function card(page, syllable, count, timeout = 5000) {
    await page.locator('.pinyin-player .reading').filter({ hasText: syllable }).waitFor({ timeout })
    await page.locator('.hanzi-player .steps button').nth(count - 1).waitFor({ timeout })
    assert.equal(await page.locator('.hanzi-player .steps button').count(), count)
    assert.equal(await page.locator('.players .warning').count(), 0)
  }

  {
    const p = await fresh({ hold: { reading: true, glyph: true } })
    await search(p, '银行')
    await Promise.all([hold(p, 'reading'), hold(p, 'glyph')])
    await p.getByRole('button', { name: '返回', exact: true }).click()
    await search(p, '用')
    await card(p, 'yòng', 5)
    await release(p, 'reading')
    await release(p, 'glyph')
    await card(p, 'yòng', 5)
    assert.equal(await p.locator('.detail b').textContent(), '用')
    assert.deepEqual(await attempts(p), { reading: 1, glyph: 1 })
    await p.close()
    console.log('PASS 旧词两条迟到响应未覆盖新词，两条 Worker 均复用')
  }
  {
    const p = await fresh({ hold: { reading: true, glyph: true } })
    await search(p, '银行')
    await Promise.all([hold(p, 'glyph'), hold(p, 'reading')])
    await p.getByRole('button', { name: '下一字' }).click()
    await p.locator('.hanzi-player .steps button').nth(5).waitFor()
    assert.equal(await p.locator('.pinyin-player').count(), 0)
    await release(p, 'reading')
    await card(p, 'háng', 6)
    await release(p, 'glyph')
    await card(p, 'háng', 6)
    assert.deepEqual(await p.evaluate(() => window.faults.sent), { reading: 1, glyph: 2 })
    await p.close()
    console.log('PASS 切字复用整词读音，字形不等待读音，旧字形未更新当前字位')
  }
  for (const channel of ['reading', 'glyph']) {
    const p = await fresh({ failures: { [channel]: 2 } })
    await search(p, '用')
    const retry = p.locator('.players .warning')
    await retry.waitFor()
    assert.equal((await attempts(p))[channel], 2)
    const other = p.locator(channel === 'reading' ? '.hanzi-player' : '.pinyin-player')
    await other.locator('.play').click()
    await other.locator('.play').filter({ hasText: '暂停' }).click()
    await other.locator('.play').filter({ hasText: '继续' }).waitFor()
    await retry.click()
    await card(p, 'yòng', 5)
    assert.equal((await attempts(p))[channel], 3)
    assert.equal((await attempts(p))[channel === 'reading' ? 'glyph' : 'reading'], 1)
    await p.close()
    console.log('PASS ' + channel + ' 创建失败，自动重试一次，对侧可播放，点击重试后恢复')
  }
  await Promise.all(['reading', 'glyph'].map(async channel => {
    const p = await fresh({ terminate: { [channel]: true } })
    await search(p, '用')
    await p.locator(channel === 'reading' ? '.hanzi-player' : '.pinyin-player').waitFor()
    await card(p, 'yòng', 5, 12000)
    assert.equal((await attempts(p))[channel], 2)
    await p.close()
    console.log('PASS ' + channel + ' 进程中断无响应，超时后自动重建并重新查询')
  }))
  assert.deepEqual(errors, [])
  console.log('PASS 仅访问本机发布资源，无未处理的页面异常')
} finally {
  await browser?.close()
  server.closeAllConnections()
  server.close()
}
