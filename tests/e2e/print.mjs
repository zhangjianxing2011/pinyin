import {chromium} from 'playwright'
import {preview} from 'vite'
import {pinyin} from 'pinyin-pro'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'

const paths=JSON.parse(await fs.readFile(new URL('../../src/content/pinyinPaths.json',import.meta.url),'utf8'))
const poem='床前明月光疑是地上霜举头望明月低头思故乡'
const singles=Array.from('天地玄黄宇宙洪荒日月盈昃辰宿列张寒来暑往秋收冬藏闰余成岁律吕调阳云腾致雨露结为霜金生丽水玉出昆冈剑号巨阙珠称夜光')
const rows=['行','𠮷',...singles,poem,'银行'].map((text,i)=>({
 text,readings:text==='行'?['háng']:text==='𠮷'?[null]:pinyin(text,{type:'array',toneSandhi:false}),
 createdMs:1000-i,updatedMs:1000-i,sourceWord:null,sourceIndex:null
}))
const server=await preview({preview:{host:'127.0.0.1',port:0,open:false}})
const url='http://127.0.0.1:'+server.httpServer.address().port
const browser=await chromium.launch({executablePath:process.env.SHELL_EXE}).catch(()=>chromium.launch({channel:'chrome'}))
try{
 const p=await browser.newPage({viewport:{width:360,height:800},hasTouch:true,isMobile:true})
 const errors=[]
 p.on('pageerror',err=>errors.push(err.message))
 p.on('request',r=>{if(!r.url().startsWith(url))errors.push(r.url())})
 p.setDefaultTimeout(7000)
 const tid=id=>p.getByTestId(id)
 const click=id=>tid(id).click()
 const sheet=tid('preview-sheet')
 const count=async n=>tid('print-count').filter({hasText:new RegExp('(?:^|\\D)'+n+'\\s*条')}).waitFor()
 const back=async()=>{
  await p.locator('button[aria-label="返回"]').click()
  await p.waitForURL('**/#/book')
 }
 const fits=async width=>{
  await p.setViewportSize({width,height:780})
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth &&
   [...document.querySelectorAll('dialog[open]')].every(d=>d.scrollWidth<=d.clientWidth)),width+'px overflow')
 }
 // Snapshot the pages synchronously at print time, without opening a printer.
 await p.addInitScript(()=>{
  window.jobs=[]
  window.print=()=>{
   window.jobs.push([...document.querySelectorAll('.print-pages svg')].map(svg=>({
    text:[...svg.querySelectorAll('text')].map(el=>el.textContent),
    paths:[...svg.querySelectorAll('path')].map(el=>el.getAttribute('d'))
   })))
   window.dispatchEvent(new Event('afterprint'))
  }
 })
 const submit=async()=>{
  const number=await p.evaluate(()=>window.jobs.length)
  await click('print-submit')
  await p.waitForFunction(n=>window.jobs.length>n,number)
  return p.evaluate(()=>window.jobs.at(-1))
 }
 await p.goto(url+'/#/book')
 await p.locator('.blank').waitFor()
 assert.ok(await tid('open-print').isDisabled())
 await p.evaluate(items=>localStorage.setItem('ziji.mistakes.v1',JSON.stringify(items)),rows)
 await p.reload()
 await p.getByRole('button',{name:'继续加载'}).waitFor()
 assert.equal(await p.locator('.entry').count(),50)
 await click('open-print')
 await count(rows.length)
 await sheet.waitFor()
 const first=await sheet.locator('text').allTextContents()
 assert.ok(first.includes('行'))
 const positions=await sheet.locator('text').evaluateAll(nodes=>nodes
   .map(n=>[Number(n.getAttribute('x')),Number(n.getAttribute('y'))])
   .filter(([,y])=>y>25 && y<277))
 assert.deepEqual(positions.slice(0,6).map(([x])=>x),[25,65,105,145,185,25])
 assert.equal(positions[4][1],positions[0][1])
 assert.ok(positions[5][1]>positions[4][1])
 await click('print-next')
 assert.notDeepEqual(await sheet.locator('text').allTextContents(),first)
 const pages=await submit()
 assert.ok(pages.length>1)
 const expected=rows.flatMap(row=>Array.from(row.text))
 assert.deepEqual(pages.flatMap(page=>page.text).filter(t=>expected.includes(t)),expected)
 assert.ok(pages.some(page=>page.text.join('').includes(poem)))
 await click('print-prev')
 assert.deepEqual(await sheet.locator('text').allTextContents(),first)
 console.log('PASS 预览和打印包含未加载的记录，长词完整，翻页后仍打印整份练习')

 const dialog=p.locator('dialog[open]')
 const checks=dialog.locator('input[type=checkbox]')
 await click('choose-items')
 await dialog.waitFor()
 await fits(320)
 await checks.first().uncheck()
 await p.keyboard.press('Escape')
 await dialog.waitFor({state:'hidden'})
 await count(rows.length)
 await click('choose-items')
 assert.ok(await checks.first().isChecked())
 await click('toggle-all')
 assert.equal(await dialog.locator('input:checked').count(),0)
 await checks.first().check()
 await click('apply-selection')
 await count(1)
 const hang=[...Array.from('hang').flatMap(letter=>paths.letters[letter].strokes),paths.tones[2]]
 let firstGrid
 for(const mode of ['hanzi','pinyin','both']){
  await click('mode-'+mode)
  for(const width of [320,360,430])await fits(width)
  const grid=await sheet.locator('line').evaluateAll(lines=>lines.map(l=>l.outerHTML))
  assert.equal(grid.length,2+7*(22+4))
  firstGrid??=grid
  assert.deepEqual(grid,firstGrid)
  if(mode!=='pinyin')assert.equal(await sheet.getByText('行',{exact:true}).getAttribute('x'),'25')
  const job=await submit()
  assert.equal(job.length,1)
  assert.equal(job[0].text.includes('行'),mode!=='pinyin')
  assert.deepEqual(job[0].paths,mode==='hanzi'?[]:hang)
  assert.deepEqual(job[0].text,await sheet.locator('text').allTextContents())
  if(process.env.TEST_OUTPUT){
   await fs.mkdir(process.env.TEST_OUTPUT,{recursive:true})
   await p.screenshot({path:process.env.TEST_OUTPUT+'/print-'+mode+'.png',fullPage:true})
  }
 }
 console.log('PASS 取消选择、单条打印、三种版式、已保存的 háng 读音及 320–430px 页面宽度')
 await click('choose-items')
 await checks.nth(1).check()
 await click('apply-selection')
 await count(2)
 const [missing]=await submit()
 assert.ok(missing.text.includes('𠮷'))
 assert.deepEqual(missing.paths,hang,'缺少读音时保留汉字且拼音位置留空')
 await back()
 const search=p.getByRole('searchbox')
 await search.fill('行')
 await p.locator('.entry').nth(2).waitFor({state:'detached'})
 await p.locator('.filters button').getByText('词组',{exact:true}).click()
 await p.locator('.entry').nth(1).waitFor({state:'detached'})
 await p.locator('.entry').getByText('银行',{exact:true}).waitFor()
 await click('open-print')
 await count(1)
 await click('mode-hanzi')
 assert.deepEqual((await submit())[0].text.filter(t=>expected.includes(t)),['银','行'])
 await back()
 assert.equal(await search.inputValue(),'行')
 assert.equal(await p.locator('.filters [aria-pressed=true]').innerText(),'词组')
 assert.deepEqual(await p.evaluate(()=>JSON.parse(localStorage.getItem('ziji.mistakes.v1'))),rows)
 assert.deepEqual(errors,[])
 console.log('PASS 搜索和词组筛选限定打印范围，返回后保留条件，未改动错字集')
}finally{await browser.close();await server.close()}
