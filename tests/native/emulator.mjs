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
 await p.locator('button[type=submit]:enabled').waitFor()
 const text=await body()
 if(text.includes('存储未连接'))throw Error('native database failed to initialize')
 console.log(name,message.match(/TotalTime: .+/)?.[0],text.slice(0,75))
}
const body=()=>p.locator('body').innerText()
const tid=id=>p.getByTestId(id)
const click=selector=>p.locator(selector).first().click()
const search=async word=>{await p.locator('input').first().fill(word);await click('form .primary')}
const back=()=>click('button[aria-label="返回"]')
const saved=async id=>{
 const button=tid(id)
 if(!(await button.innerText()).includes('已收录'))await button.click()
 await button.filter({hasText:'已收录'}).waitFor()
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
 await tid('pinyin-play').waitFor()
 await tid('hanzi-play').waitFor()
 assert.match(await body(),/háng/)
 assert.equal(await tid('hanzi-step').count(),6)
 assert.equal(await tid('save-char').count(),0)
 assert.doesNotMatch(await body(),/只收录|2\s*\/\s*2/)
 await saved('save-whole')
 await wait(400)
 await shot('learn')
 await back()
 await search('行')
 await p.getByRole('button',{name:'háng',exact:true}).click()
 await saved('save-whole')
 await back()
 await search('用')
 await tid('hanzi-play').click()
 await p.locator('.hanzi-player header').filter({hasText:'第 4 笔'}).waitFor()
 await tid('hanzi-play').click()
 await wait(450)
 await launch()
 await p.locator('.continue').filter({hasText:'已写 3 笔'}).waitFor()
 await click('.continue')
 await tid('hanzi-play').filter({hasText:'继续'}).waitFor()
 assert.match(await body(),/已写 3 笔/)
 await tid('hanzi-play').click()
 await p.locator('.hanzi-player header').filter({hasText:'第 4 笔'}).waitFor()
 await tid('hanzi-play').filter({hasText:'播放笔顺'}).waitFor()
 console.log('PASS stroke 3 checkpoint, force stop + resume from 4 to 5')
 await tid('pinyin-play').click()
 await wait(490)
 shell('input','keyevent','KEYCODE_HOME')
 await wait(650)
 shell('am','start','-W',app+'/.MainActivity')
 await tid('pinyin-play').filter({hasText:'继续'}).waitFor()
 await tid('pinyin-play').click()
 await tid('pinyin-play').filter({hasText:'播放'}).waitFor()
 await back()
 await click('.tabs a[href*="book"]')
 await p.locator('.entry').nth(1).waitFor()
 assert.equal(await p.locator('.entry').count(),2)
 assert.match(await body(),/háng/)
 await shot('collection')
 await click('[aria-label="移除行"]')
 await p.locator('.entry').nth(1).waitFor({state:'detached'})
 await click('.toast button')
 await p.locator('.entry').nth(1).waitFor()
 await click('.tabs a')
 await search('　银 行 ')
 await tid('save-whole').filter({hasText:'已收录'}).waitFor()
 await back()
 await click('.tabs a[href*="book"]')
 await p.locator('.entry').nth(1).waitFor()
 assert.equal(await p.locator('.entry').count(),2)
 await click('.tabs a')
 await click('[aria-label="设置与关于"]')
 await p.getByText('开源软件许可',{exact:true}).first().click()
 await p.locator('dialog pre').filter({hasText:'MIT'}).waitFor()
 console.log('PASS native SQL two distinct records, duplicate, undo, background/resume, local notices')
}catch(e){if(p){console.error((await body().catch(()=>'' )).slice(0,260));await shot('failure').catch(()=>{})}throw e}
finally{if(b)await b.close();try{adb('forward','--remove','tcp:'+port)}catch{}}

