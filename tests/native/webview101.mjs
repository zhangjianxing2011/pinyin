// Integration test for a dedicated, disposable Literacy* emulator with a debug APK.
// Deliberately avoids clearing the app's database. Repeated runs check upgrade behavior.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { chromium } from 'playwright'
import { setTimeout as wait } from 'node:timers/promises'
import fs from 'node:fs'
const device=process.argv[2]
if(!/^emulator-\d+$/.test(device||'')) throw Error('Specify a dedicated emulator serial')
const port=Number(device.split('-')[1])+3900
const adb=(...args)=>execFileSync('adb',['-s',device,...args],{encoding:'utf8',timeout:30000}).trim()
const name=adb('emu','avd','name').split(/\r?\n/)[0].trim()
assert(/^Literacy\d+$/.test(name),'Use a separate Literacy test AVD')
const app='app.ziji.literacy'
const shell=(...args)=>adb('shell',...args)
assert.equal(shell('settings','get','global','airplane_mode_on'),'1')
let b,p
// WebView 101 lacks Element.checkVisibility. Exercise events directly without Playwright visibility checks.
function loc(css,index=0,match=''){
 const find=()=>p.evaluateHandle(({css,index,match})=>[...document.querySelectorAll(css)].filter(el=>!match||el.innerText.includes(match))[index],{css,index,match})
 const get=async(detached=false)=>{for(let i=0;i<180;i++){
 let h=await find()
 if(!!h.asElement()!==detached)return h
 await h.dispose();await wait(70)
 }throw Error(css+', '+match+' not found')}
 return {first:()=>loc(css,0,match),nth:i=>loc(css,i,match),filter:({hasText})=>loc(css,index,hasText),waitFor:async({state})=>{await(await get(state==='detached')).dispose()},count:async()=>p.evaluate(s=>document.querySelectorAll(s).length,css),innerText:async()=>(await get()).evaluate(el=>el.innerText),evaluate:async(fn,arg)=>(await get()).evaluate(fn,arg)}
}

async function launch(){
 if(b)await b.close()
 shell('am','force-stop',app)
 const message=shell('am','start','-W',app+'/.MainActivity')
 const pid=shell('pidof',app)
 assert.match(pid,/^[0-9]+$/)
 adb('forward','tcp:'+port,'localabstract:webview_devtools_remote_'+pid)
 const url='http://127.0.0.1:'+port
 for(let i=0;i<60;i++){
  try{const list=await(await fetch(url+'/json/list')).json()
   if(list.some(t=>t.url.startsWith('https://localhost/')))break
  }catch{}
  await wait(250)
 }
 b=await chromium.connectOverCDP(url,{noDefaults:true,timeout:12000})
 p=b.contexts()[0].pages()[0]
 p.setDefaultTimeout(14000)
 await loc('button[type=submit]:enabled').waitFor({state:'attached'})
 const text=await body()
 if(text.includes('存储未连接'))throw Error('native database failed to initialize')
 console.log(name,message.match(/TotalTime: .+/)?.[0],text.slice(0,75))
}
const body=()=>loc('body').innerText()
const tid=id=>loc('[data-testid='+id+']')
const click=selector=>loc(selector).first().evaluate(el=>el.click())
const search=async word=>{await loc('input').first().evaluate((el,word)=>{el.value=word; el.dispatchEvent(new Event('input',{bubbles:true}))},word);await click('form .primary')}
const back=()=>click('button[aria-label="返回"]')
const saved=async id=>{
 const button=tid(id)
 if(!(await button.innerText()).includes('已收录'))await button.evaluate(el=>el.click())
 await button.filter({hasText:'已收录'}).waitFor({state:'attached'})
}
const shot=async tag=>{
 if(!process.env.TEST_OUTPUT)return
 fs.mkdirSync(process.env.TEST_OUTPUT,{recursive:true})
 const png=execFileSync('adb',['-s',device,'exec-out','screencap','-p'],{maxBuffer:16e6})
 fs.writeFileSync(process.env.TEST_OUTPUT+'/'+name+'-'+tag+'.png',png)
}
try{
 await launch()
 await shot('start')
 await search('银行')
 await click('.strip button:nth-child(2)')
 await tid('pinyin-play').waitFor({state:'attached'})
 await tid('hanzi-play').waitFor({state:'attached'})
 assert.match(await body(),/háng/)
 assert.equal(await tid('hanzi-step').count(),6)
 assert.equal(await tid('save-char').count(),0)
 assert.doesNotMatch(await body(),/只收录|2\s*\/\s*2/)
 await saved('save-whole')
 await wait(400)
 await shot('learn')
 await back()
 await search('行')
 await loc('.readings button').filter({hasText:'háng'}).evaluate(el=>el.click())
 await saved('save-whole')
 await back()
 await search('用')
 await tid('hanzi-play').evaluate(el=>el.click())
 await loc('.hanzi-player header').filter({hasText:'第 4 笔'}).waitFor({state:'attached'})
 await tid('hanzi-play').evaluate(el=>el.click())
 await wait(450)
 await launch()
 await loc('.continue').filter({hasText:'已写 3 笔'}).waitFor({state:'attached'})
 await click('.continue')
 await tid('hanzi-play').filter({hasText:'继续'}).waitFor({state:'attached'})
 assert.match(await body(),/已写 3 笔/)
 await tid('hanzi-play').evaluate(el=>el.click())
 await loc('.hanzi-player header').filter({hasText:'第 4 笔'}).waitFor({state:'attached'})
 await tid('hanzi-play').filter({hasText:'播放笔顺'}).waitFor({state:'attached'})
 console.log('PASS stroke 3 checkpoint, force stop + resume from 4 to 5')
 await tid('pinyin-play').evaluate(el=>el.click())
 await wait(490)
 shell('input','keyevent','KEYCODE_HOME')
 await wait(650)
 shell('am','start','-W',app+'/.MainActivity')
 await tid('pinyin-play').filter({hasText:'继续'}).waitFor({state:'attached'})
 await tid('pinyin-play').evaluate(el=>el.click())
 await tid('pinyin-play').filter({hasText:'播放'}).waitFor({state:'attached'})
 await back()
 await click('.tabs a[href*="book"]')
 await loc('.entry').nth(1).waitFor({state:'attached'})
 assert.equal(await loc('.entry').count(),2)
 assert.match(await body(),/háng/)
 await shot('collection')
 await click('[aria-label="移除行"]')
 await loc('.entry').nth(1).waitFor({state:'detached'})
 await click('.toast button')
 await loc('.entry').nth(1).waitFor({state:'attached'})
 await click('.tabs a')
 await search('　银 行 ')
 await tid('save-whole').filter({hasText:'已收录'}).waitFor({state:'attached'})
 await back()
 await click('.tabs a[href*="book"]')
 await loc('.entry').nth(1).waitFor({state:'attached'})
 assert.equal(await loc('.entry').count(),2)
 await click('.tabs a')
 await click('[aria-label="设置与关于"]')
 await loc('button').filter({hasText:'开源软件许可'}).first().evaluate(el=>el.click())
 await loc('dialog pre').filter({hasText:'MIT'}).waitFor({state:'attached'})
 console.log('PASS native SQL two distinct records, duplicate, undo, background/resume, local notices')
}catch(e){if(p){console.error((await body().catch(()=>'' )).slice(0,260));await shot('failure').catch(()=>{})}throw e}
finally{if(b)await b.close();try{adb('forward','--remove','tcp:'+port)}catch{}}

