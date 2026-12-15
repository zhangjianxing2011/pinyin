// Run only against the dedicated, disposable Literacy36 Android 16 emulator.
// The app's optional "last lookup" checkpoint changes. No collection writes.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { setTimeout as delay } from 'node:timers/promises'
import { chromium } from 'playwright'

const serial = process.argv[2]
assert.equal(serial, 'emulator-5582')
const adb = (...args) => execFileSync('adb', ['-s', serial, ...args], { encoding: 'utf8', timeout: 20000 }).trim()
const shell = (...args) => adb('shell', ...args)
assert.equal(adb('emu','avd','name').split(/\r?\n/)[0].trim(), 'Literacy36')
assert.equal(shell('getprop','ro.build.version.sdk'), '36')
assert.equal(shell('settings','get','global','airplane_mode_on'), '1')
const app = 'app.ziji.literacy'
const count = 30
let browser, page, port
const samples = []
const metrics = values => {
  const sorted = [...values].sort((a,b) => a-b)
  assert.ok(sorted.every(Number.isFinite) && sorted.length)
  const q = n => +sorted[Math.ceil(n*sorted.length)-1].toFixed(2)
  return { n: sorted.length, p50: q(.5), p95: q(.95), max: q(1) }
}
const summary = (rows, keys) => Object.fromEntries(keys.map(k=>[k, metrics(rows.map(r=>r[k]))]))

async function detach() {
  if (browser) { await browser.close(); browser = undefined }
  if (port) { adb('forward','--remove','tcp:' + port); port = undefined }
}

async function launch() {
  await detach()
  shell('am','force-stop',app)
  const start = performance.now()
  const result = shell('am','start','-W',app+'/.MainActivity')
  const activity = Number(result.match(/TotalTime:\s*(\d+)/)?.[1])
  assert.ok(activity > 0, result)
  const pid = shell('pidof',app)
  assert.match(pid, /^\d+$/)
  port = adb('forward', 'tcp:0', 'localabstract:webview_devtools_remote_' + pid)
  const url = 'http://127.0.0.1:' + port
  for (let i = 0; i < 150; i++) {
    try {
      const targets = await (await fetch(url + '/json/list', {signal: AbortSignal.timeout(500)})).json()
      if (targets.some(t => t.url.startsWith('https://localhost/'))) break
    } catch {}
    await delay(40)
  }
  browser = await chromium.connectOverCDP(url, {noDefaults: true, timeout: 10000})
  page = browser.contexts()[0].pages().find(p => p.url().startsWith('https://localhost/'))
  assert.ok(page)
  await page.locator('form button[type=submit]:enabled').waitFor({timeout:10000})
  const readyUpper = performance.now() - start
  assert.equal(await page.locator('button.warning').count(), 0)
  return { activity, readyUpper }
}

// All UI timings below use WebView performance.now(), excluding ADB/CDP transport.
// Observe completed DOM then allow two animation frames for the paint opportunity.
async function probe(mode, value) {
  return page.evaluate(async ({mode, value}) => {
    const $ = s => document.querySelector(s)
    const frame = () => new Promise(r => requestAnimationFrame(r))
    const until = async condition => {
      const deadline = performance.now()+6000
      while (!condition()) {
        if (performance.now() > deadline) throw Error('timeout: '+mode+' '+document.body.innerText.slice(0,120))
        await frame()
      }
    }
    if (mode === 'search') {
      $('button[aria-label="返回"]')?.click()
      await until(() => $('form button[type=submit]:enabled'))
      const input = $('input[type=search]')
      input.value = value
      input.dispatchEvent(new Event('input', { bubbles: true }))
      await frame()
    }
    const btn = mode === 'search' ? $('form button[type=submit]') : document.querySelectorAll('.strip button')[value]
    const selected = mode === 'search' ? value[0] : btn.lastChild.textContent.trim()
    const began = performance.now()
    btn.click()
    let reading, glyph
    await until(() => {
      if (mode === 'search' && $('.detail .ellipsis')?.textContent !== value) return false
      const cells = [...document.querySelectorAll('.strip button small')]
      if (mode === 'switch' && btn.getAttribute('aria-current') !== 'true') return false
      if (reading === undefined && cells.length===20 && cells.every(el=>el.textContent!=='·') && $('[data-testid=pinyin-play]')) reading = performance.now()-began
      if (glyph === undefined && $('[data-testid=hanzi-play]') && $('.hanzi-player .grid')?.getAttribute('aria-label') === selected+'字田字格') glyph = performance.now()-began
      return glyph !== undefined && reading !== undefined
    })
    await frame()
    await frame()
    return { reading, glyph, rendered:performance.now()-began }
  }, {mode, value})
}

async function memory(session, switches) {
  await delay(400)
  await session.send('HeapProfiler.collectGarbage')
  const heap = await session.send('Runtime.getHeapUsage')
  const dom = await session.send('Memory.getDOMCounters')
  const output = shell('dumpsys','meminfo',app)
  const pssKiB = Number(output.match(/TOTAL PSS:\s*(\d+)/)?.[1])
  return {switches, pssKiB, jsBytes:heap.usedSize, ...dom}
}

try {
  for (let i=0; i<count; i++) {
    const row = await launch()
    samples.push(row)
    console.log('cold', i+1, JSON.stringify(row))
  }
  console.log('STARTUP_MS',JSON.stringify(summary(samples,['activity','readyUpper'])))
  const chars = '银行行走音乐快乐妈妈女儿绿色牛奶六月永用'
  assert.equal(chars.length,20)
  const lookups = [], switches = [], snapshots = []
  for (let i=0;i<count;i++) {
    const offset = i%chars.length
    const word = chars.slice(offset)+chars.slice(0,offset)
    const row = await probe('search', word)
    lookups.push(row)
    console.log('lookup',i+1,JSON.stringify(row))
  }
  console.log('LOOKUP_MS',JSON.stringify(summary(lookups,['reading','glyph','rendered'])))
  const session = await page.context().newCDPSession(page)
  for (let i=0; i<=100; i++) {
    if (i>0) switches.push(await probe('switch',i%20))
    if (i%25===0) {
      const point = await memory(session,i)
      snapshots.push(point)
      console.log('memory',JSON.stringify(point))
    }
  }
  console.log('SWITCH_MS',JSON.stringify(summary(switches,['reading','glyph','rendered'])))
  console.log('MEMORY',JSON.stringify(snapshots))
  await session.detach()
} finally {
  await detach()
}
