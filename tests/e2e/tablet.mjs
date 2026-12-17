import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import { chromium } from 'playwright'
import { preview } from 'vite'

const portrait = { width: 800, height: 1280 }
const landscape = { width: 1280, height: 800 }
const items = [['行', ['háng']], ['银行', ['yín','háng']], ['十', ['shí']], ['画龙点睛', ['huà','lóng','diǎn','jīng']]]
  .map(([text,readings], i) => ({ text, readings, createdMs: 100-i, updatedMs: 100-i, sourceWord: null, sourceIndex: null }))
const server = await preview({ preview: { host: '127.0.0.1', port: 0, open: false } })
const url = 'http://127.0.0.1:' + server.httpServer.address().port
const browser = await chromium.launch({ executablePath: process.env.SHELL_EXE }).catch(() => chromium.launch({ channel: 'chrome' }))
try {
  const page = await browser.newPage({ viewport: portrait, hasTouch: true, isMobile: true })
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  page.setDefaultTimeout(7000)
  const byId = id => page.getByTestId(id)
  const back = () => page.getByRole('button', { name: '返回', exact: true }).click()
  async function rotate(viewport, name) {
    await page.setViewportSize(viewport)
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), name + ' 横向溢出')
    if (process.env.TEST_OUTPUT) {
      await fs.mkdir(process.env.TEST_OUTPUT, { recursive: true })
      await page.screenshot({ path: process.env.TEST_OUTPUT + '/tablet-' + name + '.png', fullPage: true })
    }
  }
  // Verify real positions after rotation, independent of CSS grid implementation.
  async function panels(name, first, second) {
    await first.waitFor()
    await second.waitFor()
    await rotate(portrait, name + '-portrait')
    const top = await first.boundingBox(), bottom = await second.boundingBox()
    assert.ok(top.y + top.height <= bottom.y + 1, name + ' 竖屏上下排列')
    await rotate(landscape, name + '-landscape')
    const left = await first.boundingBox(), right = await second.boundingBox()
    assert.ok(left.x + left.width <= right.x + 1 && right.x + right.width <= landscape.width, name + ' 横屏左右分栏')
  }

  await page.goto(url)
  await panels('home', page.locator('.intro'), page.locator('.samples'))
  await page.getByRole('searchbox').fill('十')
  await page.locator('form .primary').first().click()
  await panels('learn', byId('pinyin-player'), byId('hanzi-player'))
  assert.ok((await page.locator('.hanzi-player .grid').boundingBox()).width > 250)
  console.log('PASS 平板查字与学习页横竖屏切换')

  await byId('open-writing').click()
  const board = byId('writing-board')
  await board.waitFor()
  async function stroke(x1,y1,x2,y2) {
    await board.scrollIntoViewIfNeeded()
    const { x,y,width,height } = await board.boundingBox()
    assert.ok(width > 550 && Math.abs(width-height) < 2, '田字格放大并保持正方形')
    await page.mouse.move(x + width*x1, y + height*y1)
    await page.mouse.down()
    await page.mouse.move(x + width*x2, y + height*y2, { steps: 10 })
    await page.mouse.up()
  }
  await stroke(.155,.45,.85,.42)
  const oneStroke = byId('writing-count').filter({ hasText: /1\s*\/\s*2/ })
  await oneStroke.waitFor()
  await panels('writing', page.locator('.practice-sheet .context'), board)
  await rotate(portrait, 'writing-resumed')
  await oneStroke.waitFor()
  await stroke(.49,.145,.49,.86)
  await byId('writing-score').waitFor()
  console.log('PASS 横屏写横，旋转后保留笔迹，竖屏写竖并完成「十」')

  await back()
  await byId('open-writing').waitFor()
  await back()
  await page.locator('.tabs').waitFor()
  await page.evaluate(rows => localStorage.setItem('ziji.mistakes.v1', JSON.stringify(rows)), items)
  await page.getByRole('link', { name: '错字集' }).click()
  const entries = page.locator('.entry')
  await entries.nth(items.length-1).waitFor()
  for (const [viewport, columns] of [[portrait,2], [landscape,3]]) {
    await rotate(viewport, 'book-' + columns)
    const positions = await entries.evaluateAll(nodes => nodes.map(node => node.getBoundingClientRect().top))
    assert.equal(positions.filter(y => y === positions[0]).length, columns)
    assert.ok(positions[columns] > positions[0])
  }
  await byId('open-print').click()
  await byId('mode-hanzi').click()
  await panels('print', page.getByRole('group', { name: '打印内容' }), byId('preview-sheet'))
  assert.equal(await byId('mode-hanzi').getAttribute('aria-pressed'), 'true')
  assert.ok((await byId('preview-sheet').locator('text').allTextContents()).includes('银'))
  await byId('choose-items').click()
  const choices = page.getByRole('dialog').locator('label')
  assert.equal((await choices.nth(0).boundingBox()).y, (await choices.nth(1).boundingBox()).y)
  await byId('apply-selection').click()
  assert.deepEqual(errors, [])
  console.log('PASS 错字集竖屏双列和横屏三列，打印设置与预览分栏、选项保持和双列选字')
} finally {
  await browser.close()
  await server.close()
}
