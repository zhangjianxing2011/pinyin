import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import { chromium } from 'playwright'
import { preview } from 'vite'

async function medians(char) {
  const url = new URL('../../node_modules/hanzi-writer-data/' + char + '.json', import.meta.url)
  return JSON.parse(await fs.readFile(url, 'utf8')).medians
}
const [horizontal, vertical] = await medians('十')
const [one] = await medians('一')
const server = await preview({ preview: { host: '127.0.0.1', port: 0, open: false } })
const url = 'http://127.0.0.1:' + server.httpServer.address().port
const browser = await chromium.launch({ executablePath: process.env.SHELL_EXE }).catch(() => chromium.launch({ channel: 'chrome' }))
try {
  const page = await browser.newPage({ viewport: { width: 360, height: 800 }, hasTouch: true, isMobile: true })
  const cdp = await page.context().newCDPSession(page)
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('request', req => { if (!req.url().startsWith(url)) errors.push(req.url()) })
  page.setDefaultTimeout(7000)
  const control = id => page.getByTestId('writing-' + id)
  const board = control('board')
  const count = (n, total = 2) => control('count').filter({
    hasText: new RegExp('(?:^|\\D)' + n + '\\s*/\\s*' + total + '(?!\\d)')
  }).waitFor()
  async function shot(name) {
    if (!process.env.TEST_OUTPUT) return
    await fs.mkdir(process.env.TEST_OUTPUT, { recursive: true })
    await page.screenshot({ path: process.env.TEST_OUTPUT + '/writing-' + name + '.png', fullPage: true })
  }
  async function draw(points, input = 'mouse') {
    await board.scrollIntoViewIfNeeded()
    const rect = await board.boundingBox()
    assert.ok(rect && rect.width > 0 && Math.abs(rect.width - rect.height) < 2)
    // Use the local dictionary directly so a broken board transform cannot pass by round trip.
    const path = points.map(([x, y]) => ({
      x: rect.x + rect.width * (60 + x * 880 / 1024) / 1000,
      y: rect.y + rect.height * (60 + (900 - y) * 880 / 1024) / 1000
    }))
    const [start, ...moves] = path
    if (input === 'mouse') {
      await page.mouse.move(start.x, start.y)
      await page.mouse.down()
      for (const { x, y } of moves) await page.mouse.move(x, y, { steps: 4 })
      await page.mouse.up()
    } else {
      const touch = (type, ...touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints })
      await touch('touchStart', start)
      for (const point of moves) await touch('touchMove', point)
      await touch(input === 'cancel' ? 'touchCancel' : 'touchEnd')
    }
  }
  async function wrong(points) {
    await draw(points)
    const feedback = control('feedback').and(page.locator('[data-level="wrong"]'))
    await feedback.waitFor()
    const message = (await feedback.innerText()).trim()
    assert.ok(message)
    await count(0)
    // A rejected stroke remains visible briefly while input is locked.
    await page.waitForTimeout(820)
    return message
  }

  await page.goto(url)
  await page.locator('input[type="search"]').first().fill('十')
  await page.locator('form .primary').first().click()
  await page.getByTestId('open-writing').click()
  await page.waitForURL('**/#/write')
  await count(0)
  await shot('start')
  const reverse = await wrong([...horizontal].reverse())
  const displaced = await wrong(horizontal.map(([x, y]) => [x, y - 260]))
  assert.notEqual(reverse, displaced, '方向和位置错误应分别提示')
  await shot('offset')
  await draw(horizontal.map(([x,y])=>[x,y-260]))
  await board.locator('.demo').waitFor()
  await board.locator('.demo').waitFor({state:'detached'})
  await draw(horizontal)
  await count(1)
  await control('undo').click()
  await count(0)
  await draw(horizontal, 'cancel')
  await count(0)
  await draw(horizontal, 'touch')
  await count(1)
  await page.reload()
  await count(1)
  await shot('resume')
  await draw(vertical, 'touch')
  await control('score').waitFor()
  const score = Number((await control('score').innerText()).match(/\d+/)?.[0])
  assert.ok(score >= 0 && score <= 100)
  const compare = control('compare')
  const previous = await compare.getAttribute('aria-pressed')
  assert.ok(['true', 'false'].includes(previous))
  await compare.click()
  assert.equal(await compare.getAttribute('aria-pressed'), String(previous !== 'true'))
  await shot('result')
  await control('reset').click()
  await count(0)
  assert.equal(await control('score').isVisible(), false)
  await control('free').click()
  await control('hint').click()
  await draw(horizontal)
  await count(1)
  await control('reset').click()
  await count(0)
  console.log('PASS handwriting direction, position, undo, cancellation, touch, resume, score, overlay and retry')

  const items = [['三四', ['sān', 'sì']], ['一', ['yī']], ['十', ['shí']]].map(([text, readings], i) => ({
    text, readings, createdMs: 1000 - i, updatedMs: 1000 - i, sourceWord: null, sourceIndex: null
  }))
  await page.evaluate(rows => localStorage.setItem('ziji.mistakes.v1', JSON.stringify(rows)), items)
  await page.setViewportSize({ width: 320, height: 720 })
  await page.goto(url + '/#/book')
  await page.locator('.entry').nth(2).waitFor()
  await page.getByRole('button', { name: '单字', exact: true }).click()
  await page.locator('.entry').nth(2).waitFor({ state: 'detached' })
  await page.getByTestId('book-writing').click()
  await count(0, 1)
  await draw(one)
  await control('score').waitFor()
  await control('next').click()
  await count(0, 2)
  await draw(horizontal)
  await count(1)
  await draw(vertical)
  await control('score').waitFor()
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  assert.deepEqual(errors, [])
  await control('next').click()
  await page.waitForURL('**/#/book')
  await page.locator('.tabs a').first().click()
  await page.locator('input[type="search"]').first().fill('一十')
  await page.locator('form .primary').first().click()
  await page.getByTestId('open-writing').click()
  await count(0,1)
  await draw(one.map(([x,y])=>[x,y-65]))
  await control('feedback').and(page.locator('[data-level="near"]')).waitFor()
  await control('next').click()
  await count(0)
  await draw(horizontal)
  await count(1)
  const back = () => page.getByRole('button',{name:'返回',exact:true}).click()
  await back()
  await page.getByTestId('open-writing').waitFor()
  await back()
  await page.getByTestId('resume-writing').click()
  await count(1)
  await back()
  await page.getByRole('link',{name:'设置与关于'}).click()
  await page.getByLabel('记录上次学习位置').uncheck()
  await back()
  await page.locator('.feature').waitFor()
  assert.equal(await page.getByTestId('resume-writing').count(),0)
  await page.locator('.feature').click()
  await page.getByTestId('open-writing').click()
  await count(0,5)
  await draw((await medians('永'))[0])
  await count(1,5)
  await page.reload()
  await page.locator('.feature').waitFor()
  assert.equal(await page.evaluate(()=>localStorage.getItem('ziji.writing.v1')),null)
  assert.deepEqual(errors, [])
  console.log('PASS third retry demo, near pass, phrase, back/resume, disabled retention')
  console.log('PASS writing from filtered mistake list, sequential practice, 320px width and offline requests')

  // An older version accepted a diagonal in place of the bottom 横 of 狗.
  const dog = await medians('狗')
  const diagonal = [[512,668],[542,625],[577,581],[612,566]]
  const prefix = dog.slice(0,7).map(line => line.map(([x,y]) =>
    [Math.round(60 + x * 880/1024), Math.round(60 + (900-y) * 880/1024)]))
  await page.evaluate(strokes => {
    localStorage.setItem('resume','on')
    localStorage.setItem('ziji.writing.v1', JSON.stringify({
      text:'狗', readings:['gǒu'], index:0, book:null, tracing:false,
      strokes, errors:0, misses:0, readingVersion:2
    }))
  }, [...prefix, diagonal])
  await page.reload()
  await page.getByTestId('resume-writing').click()
  async function expectUnfinishedDog() {
    await count(7,8)
    assert.equal(await control('score').isVisible(), false)
    assert.equal(await control('next').isVisible(), false)
    assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('ziji.writing.v1')).strokes), prefix)
  }
  await expectUnfinishedDog()
  await draw(diagonal.map(([x,y]) => [(x-60)*1024/880, 900-(y-60)*1024/880]), 'touch')
  await control('feedback').and(page.locator('[data-level="wrong"]')).waitFor()
  await board.and(page.locator('[aria-disabled="false"]')).waitFor()
  await expectUnfinishedDog()
  await draw(dog[7], 'touch')
  await count(8,8)
  await control('score').waitFor()
  await control('next').waitFor()
  assert.deepEqual(errors, [])
  console.log('PASS 狗 resumes seven valid strokes, rejects a diagonal retry and completes after a correct 横')
} finally {
  await browser.close()
  await server.close()
}
