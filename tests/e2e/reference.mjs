import {chromium} from 'playwright'
import {preview} from 'vite'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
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
 const click=selector=>p.locator(selector).first().click()
 const shot=async name=>{if(process.env.TEST_OUTPUT){await fs.mkdir(process.env.TEST_OUTPUT,{recursive:true});await p.screenshot({path:process.env.TEST_OUTPUT+'/v2-'+name+'.png',fullPage:true})}}
 const back=async()=>click('button[aria-label="返回"]')
 const search=async text=>{await p.locator('input').first().fill(text);await click('form .primary');await tid('save-whole').and(p.locator(':enabled')).waitFor()}
 const noOverflow=async()=>assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
 const checkYin=async (panel,width)=>{
  await p.setViewportSize({width,height:800})
  await noOverflow()
  const sizes=await tid(panel).locator('.annotated .pair').first().evaluate(pair=>[
   getComputedStyle(pair.querySelector('span')).fontSize,
   getComputedStyle(pair.querySelector('small')).fontSize
  ])
  assert.deepEqual(sizes,['16px','11px'],panel+' at '+width+'px')
  const ink=await tid('pinyin-player').locator('.sheet').evaluate(svg=>{
   // For yín the third body stroke is the i stem, following the two strokes of y.
   const stem=svg.querySelectorAll('path.trace[data-kind="body"]')[2]
   const tone=svg.querySelector('path.trace[data-kind="tone"]')
   const position=(path,distance)=>path.getPointAtLength(distance).matrixTransform(path.getScreenCTM())
   const start=position(tone,0),end=position(tone,tone.getTotalLength())
   const top=position(stem,0)
   const thickness=parseFloat(getComputedStyle(tone).strokeWidth)*tone.getScreenCTM().a
   return {center:(start.x+end.x)/2,stem:top.x,
    rising:start.x<top.x && end.x>top.x && end.y<start.y,
    gap:top.y-start.y-thickness}
  })
  assert.ok(ink.gap>0)
  assert.ok(ink.rising)
  assert.ok(Math.abs(ink.center-ink.stem)<0.1,'yín at '+width+'px '+JSON.stringify(ink))
 }
 await p.goto(url)
 const words=()=>p.locator('.examples button').allTextContents()
 const all=new Set()
 for(let n=0;n<4;n++){
   await p.locator('.groups button').nth(n).click()
   const name=await p.locator('.groups button[aria-pressed=true]').innerText()
   const first=await words()
   for(let i=0;i<6;i++){
    const here=await words()
    assert.equal(here.length,6)
    for(const w of here){assert(!all.has(w));all.add(w)}
    await click('.samples .link')
    assert.equal(await p.locator('.groups button[aria-pressed=true]').innerText(),name)
   }
   assert.notDeepEqual(await words(),first)
   await tid('practice-prev').click()
   assert.match(await tid('practice-page').innerText(),/^6 /)
 }
 assert.equal(all.size,144)
 const go=async n=>{
  await tid('practice-page').click()
  await tid('practice-number').fill(String(n))
  await tid('practice-go').click()
 }
 const total=Number((await tid('practice-page').innerText()).split('/')[1])
 assert.ok(total>7000)
 await go(total)
 await p.setViewportSize({width:320,height:720})
 await noOverflow()
 const end=await words()
 await p.reload()
 await p.locator('.groups button').nth(3).click()
 assert.deepEqual(await words(),end)
 await click('.samples .link')
 assert.equal((await words())[0],'一心一意')
 await go(1000)
 await p.setViewportSize({width:360,height:800})
 await click('.samples .link')
 const last=await words()
 await shot('home')
 await click('.examples button')
 await tid('meaning').locator('.annotated').first().waitFor()
 await back()
 assert.deepEqual(await words(),last)
 console.log('PASS 4 categories, previous group, jump, resume, wrap and return')
 for(const [text,part] of [['情不自禁','控制'],['不入虎穴，焉得虎子','比喻'],['纸上谈兵','实际问题']]){
   await search(text)
   const def=tid('meaning').locator('.annotated')
   await def.waitFor()
   assert.ok((await def.getAttribute('data-text')).includes(part))
   assert.ok(await def.locator('small').count()>4)
   if(text==='情不自禁'){
    assert.deepEqual(await p.locator('.strip small').allTextContents(),['qíng','bù','zì','jīn'])
    await shot('idiom-full')
   }
   await back()
 }
 await search('清楚')
 assert.deepEqual(await p.locator('.strip small').allTextContents(),['qīng','chu'])
 await click('button[aria-label="下一字"]')
 await tid('pinyin-player').getByText('chu',{exact:true}).waitFor()
 assert.equal(await tid('pinyin-player').locator('.sheet path.trace[data-kind="tone"]').count(),0)
 await back()
 console.log('PASS 清楚 uses neutral chu in the reading and four-line grid')
 await search('行')
 await tid('hanzi-play').waitFor()
 assert.equal(await p.getByText('切换读音',{exact:true}).count(),0)
 for(const [r,v] of Object.entries({'xíng':'行走','háng':'银行','hàng':'树行子','héng':'道行'})){
  await p.getByRole('button',{name:r,exact:true}).click()
  assert.equal(await p.locator('.readings [aria-pressed=true]').innerText(),r)
  assert.equal(await tid('pinyin-player').locator('.reading').innerText(),r)
  await tid('examples').locator('[data-text="'+v+'"]').waitFor()
  assert.equal(await tid('examples').locator('[data-text="'+v+'"] small').count(),v.length)
  await noOverflow()
  if(r==='háng'||r==='xíng')await shot(r)
 }
 await back()
 await search('银')
 await tid('examples').locator('[data-text="银行"]').waitFor()
 await tid('hanzi-play').waitFor()
 assert.equal(await tid('pinyin-player').locator('.reading').innerText(),'yín')
 for(const width of [320,430,360])await checkYin('examples',width)
 await shot('silver')
 await back()
 await search('银行')
 await tid('meaning').locator('.annotated').waitFor()
 await tid('hanzi-play').waitFor()
 assert.match(await tid('meaning').locator('.annotated').getAttribute('data-text'),/存款/)
 for(const width of [320,360,430]){
  await checkYin('meaning',width)
  await shot('bank'+width)
 }
 console.log('PASS example and meaning fonts, yín accent midpoint aligns with the i stem at 320, 360 and 430px')
 await back()
 await click('[aria-label="设置与关于"]')
 await tid('toggle-pinyin').uncheck()
 await shot('settings')
 await p.reload()
 await tid('toggle-pinyin').waitFor()
 assert.equal(await tid('toggle-pinyin').isChecked(),false)
 await back()
 for(const text of ['银行','行','银行月亮','一心一意','愉快','水','木','好','中','长','用','着','汉','语','乐','重','读']){
  await search(text)
  await tid('hanzi-play').waitFor()
  assert.equal(await tid('pinyin-player').count(),0)
  if(text.length===1)await tid('examples').locator('.annotated small').first().waitFor()
  else await tid('meaning').locator('.annotated small').first().waitFor()
  if(text==='行'){
   await p.getByRole('button',{name:'háng',exact:true}).click()
   await tid('examples').locator('[data-text="银行"]').waitFor()
  }
  if(text==='一心一意')await shot('no-pinyin')
  await noOverflow()
  await back()
 }
 await click('[aria-label="设置与关于"]')
 await tid('toggle-pinyin').check()
 await back()
 await search('银')
 await tid('pinyin-play').waitFor()
 assert.deepEqual(errors,[])
 console.log('PASS reading selection, grouped examples, definitions, annotation, settings persisted, pinyin hidden and restored, offline')
}finally{await browser.close();await server.close()}
