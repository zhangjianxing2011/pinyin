import { chromium } from 'playwright'
import { preview } from 'vite'
import { pinyin } from 'pinyin-pro'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'

const words = ['一十','𠮷','行','银行','答应','画龙点睛','快乐','还钱','明天','上学','月亮','水果','语言','小狗','床前明月光疑是地上霜举头望明月低头思故乡',...Array.from('天地玄黄宇宙洪荒日月盈昃辰宿列张寒来暑往秋收冬藏闰余成岁律吕调阳云腾致雨露结为霜'),'二']
const items = words.map((text,i)=>({
 text,readings:text==='行'?['háng']:text==='答应'?['dā','yìng']:text==='𠮷'?[null]:pinyin(text,{type:'array',toneSandhi:false}),
 createdMs:1000-i,updatedMs:1000-i,sourceWord:null,sourceIndex:null,readingVersion:2
})).reverse()
const server = await preview({preview:{host:'127.0.0.1',port:0,open:false}})
const url = 'http://127.0.0.1:'+server.httpServer.address().port
const browser = await chromium.launch({executablePath:process.env.SHELL_EXE}).catch(()=>chromium.launch({channel:'chrome'}))
try {
 const p=await browser.newPage({viewport:{width:360,height:800},hasTouch:true,isMobile:true})
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 p.on('request',r=>{if(!r.url().startsWith(url))errors.push(r.url())})
 p.setDefaultTimeout(8500)
 const id=name=>p.getByTestId(name)
 const click=name=>id(name).click()
 const button=name=>p.getByRole('button',{name,exact:true})
 const card=id('play-card')
 const current=async (value,phase='drawing')=>{
   await p.locator('[data-char="'+value+'"][data-phase="'+phase+'"]').waitFor()
 }
 async function shot(name,width,height){
   await p.setViewportSize({width,height})
   await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))
   const sizes=await p.evaluate(()=>[document.documentElement.scrollWidth,innerWidth,document.documentElement.scrollHeight,innerHeight])
   assert.ok(sizes[0]<=sizes[1],name+' overflow '+sizes)
   if(process.env.TEST_OUTPUT){
     await fs.mkdir(process.env.TEST_OUTPUT,{recursive:true})
     await p.screenshot({path: process.env.TEST_OUTPUT+'/play-'+name+'.png',fullPage:true})
   }
 }
 await p.goto(url+'/#/book')
 await p.locator('.blank').waitFor()
 assert.ok(await id('book-play').isDisabled())
 await p.evaluate(rows=>{
   localStorage.setItem('ziji.mistakes.v1',JSON.stringify(rows))
   localStorage.setItem('showPinyin','off')
 },items)
 await p.reload()
 await p.locator('.entry').nth(49).waitFor()
 await button('词组').click()
 await p.locator('.entry').nth(49).waitFor({state:'detached'})
 await click('book-play')
 await current('一')
 await click('play-toggle')
 assert.match(await id('play-count').innerText(),new RegExp('1 / '+items.length+' 条'))
 const trace=card.locator('[stroke-dashoffset]')
 const offset=await trace.getAttribute('stroke-dashoffset')
 await p.waitForTimeout(300)
 assert.equal(await trace.getAttribute('stroke-dashoffset'),offset)
 // 个人错字播放默认原速，暂停时也可以切换四档速度。
 const speed=p.getByLabel('播放速度')
 assert.equal(await speed.inputValue(),'1')
 assert.deepEqual(await speed.locator('option').allTextContents(),['0.75×','1×','1.25×','1.5×'])
 for(const rate of ['0.75','1','1.25','1.5']){
   await speed.selectOption(rate)
   assert.equal(await speed.inputValue(),rate)
 }
 await click('play-toggle')
 await current('十')
 await current('𠮷','missing')
 await current('行')
 await p.getByRole('img',{name:'拼音 háng'}).waitFor()
 await click('play-toggle')
 assert.equal(await id('play-toggle').innerText(),'继续')
 await button('下一字').click()
 await current('银')
 await p.getByRole('img',{name:'拼音 yín'}).waitFor()
 const py=await card.locator('.pinyin').boundingBox(), hz=await card.locator('.grid').boundingBox()
 assert.ok(py.y+py.height<hz.y)
 await click('play-toggle')
 await id('play-status').filter({hasText:'第 4 笔'}).waitFor()
 await click('play-toggle')
 await shot('phone',360,800)
 await shot('compact',320,640)
 await shot('portrait',800,1280)
 await shot('landscape',1280,800)
 await p.locator('aside.queue').waitFor()
 await shot('short',1024,600)
 await p.locator('.songs button').filter({hasText:'床前明月光'}).click()
 await current('床')
 await click('play-toggle')
 await shot('long',320,720)
 await click('open-queue')
 await p.getByRole('dialog').waitFor()
 await button('下一页').click()
 await p.locator('.songs button').last().click()
 await current('二')
 await current('二','end')
 assert.equal(await id('play-toggle').innerText(),'从头播放')
 assert.ok(await button('下一字').isDisabled())
 await click('play-toggle')
 await current('一')
 assert.ok(await button('上一字').isDisabled())
 await button('返回').click()
 await p.waitForURL('**/#/book')
 assert.equal(await button('词组').getAttribute('aria-pressed'),'true')
 assert.deepEqual(await p.evaluate(()=>JSON.parse(localStorage.getItem('ziji.mistakes.v1'))),items)
 assert.deepEqual(errors,[])
 console.log('PASS 全集顺序、跨页、词内逐字、缺字、保存的多音字、暂停与倍速、横竖屏、跳转、结束和返回')
} finally {
 await browser.close()
 await server.close()
}
