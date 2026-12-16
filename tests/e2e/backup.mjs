import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {chromium} from 'playwright'
import {preview} from 'vite'
import {pinyin} from 'pinyin-pro'

const singles=Array.from('天地玄黄宇宙洪荒日月盈昃辰宿列张寒来暑往秋收冬藏闰余成岁律吕调阳云腾致雨露结为霜金生丽水玉出昆冈剑号巨阙珠称夜光')
const rows=['行','𠮷',...singles,'银行'].map((text,i)=>({
 text,readings:text==='行'?['háng']:text==='𠮷'?[null]:pinyin(text,{type:'array',toneSandhi:false}),
 createdMs:1000-i,updatedMs:1000-i,sourceWord:text==='行'?'银行':null,sourceIndex:text==='行'?1:null
}))
const server=await preview({preview:{host:'127.0.0.1',port:0,open:false}})
const url='http://127.0.0.1:'+server.httpServer.address().port
const browser=await chromium.launch({executablePath:process.env.SHELL_EXE}).catch(()=>chromium.launch({channel:'chrome'}))
try{
 const p=await browser.newPage({viewport:{width:320,height:720},hasTouch:true,isMobile:true})
 p.setDefaultTimeout(7000)
 const errors=[]
 p.on('pageerror',err=>errors.push(err.message))
 p.on('request',r=>{if(!r.url().startsWith(url)&&!r.url().startsWith('blob:'+url))errors.push(r.url())})
 const click=id=>p.getByTestId(id).click()
 const dialog=p.getByRole('dialog')
 const search=p.getByRole('searchbox')
 const entries=p.locator('.entry')
 const more=p.getByRole('button',{name:'继续加载'})
 const status=text=>dialog.getByRole('status').filter({hasText:text}).waitFor()
 const fits=async()=>assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth&&
  [...document.querySelectorAll('dialog[open],.tools')].every(d=>d.scrollWidth<=d.clientWidth)),'320px overflow')
 const store=async items=>{
  await p.evaluate(value=>localStorage.setItem('ziji.mistakes.v1',JSON.stringify(value)),items)
  await p.reload()
 }
 const saved=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('ziji.mistakes.v1')))
 const picker=async()=>{
  const [chooser]=await Promise.all([p.waitForEvent('filechooser'),click('backup-open')])
  return chooser
 }
 const choose=async buffer=>(await picker()).setFiles({name:'备份.json',mimeType:'application/json',buffer})

 await p.goto(url+'/#/book')
 await p.locator('.blank').waitFor()
 await store(rows)
 await more.waitFor()
 assert.equal(await entries.count(),50)
 await search.fill('行')
 await p.locator('.filters button').getByText('词组',{exact:true}).click()
 await p.locator('.bar').getByText('找到 1 条',{exact:true}).waitFor()
 await entries.getByText('银行',{exact:true}).waitFor()
 await fits()
 await click('book-backup')
 await fits()
 const [download]=await Promise.all([p.waitForEvent('download'),click('backup-export')])
 assert.match(download.suggestedFilename(),/^字记-错字集-[0-9]{4}-[0-9]{2}-[0-9]{2}[.]json$/)
 const file=await readFile(await download.path())
 const book=JSON.parse(file.toString('utf8'))
 assert.deepEqual(book,{format:'ziji.mistakes',version:1,items:rows})
 await status('已开始下载 '+rows.length+' 条字词')
 assert.deepEqual(await saved(),rows)
 console.log('PASS 搜索和分类筛选下仍导出全部分页，保留来源、时间、指定读音和缺音')

 const local=[{...rows[0],readings:['xíng'],sourceWord:'行走',sourceIndex:0,updatedMs:3000}]
 await store(local)
 await entries.getByText('xíng',{exact:true}).waitFor()
 await search.fill('银行')
 await p.locator('.blank').waitFor()
 await click('book-backup')
 // Playwright intercepts the native picker. Deliver its cancel event to the real input.
 await (await picker()).element().dispatchEvent('cancel')
 await p.locator('input[type=file]').waitFor({state:'detached'})
 await choose(Buffer.from('{'))
 await status('文件内容有误')
 await choose(Buffer.from(JSON.stringify({...book,items:[rows[1],{...rows[2],readings:[]}]})))
 await status('第 2 条')
 assert.equal(await p.getByTestId('backup-merge').count(),0)
 await choose(file)
 await dialog.getByText(String(rows.length),{exact:true}).waitFor()
 await fits()
 await dialog.getByRole('button',{name:'取消'}).click()
 assert.deepEqual(await saved(),local)
 console.log('PASS 选择文件后取消、格式错误和确认前取消均不改动本机记录')

 await choose(file)
 await click('backup-merge')
 await status('已导入 '+(rows.length-1)+' 条，跳过重复 1 条')
 await fits()
 const merged=await saved()
 assert.deepEqual(merged.map(({readingVersion,...item})=>item),[...local,...rows.slice(1)])
 await choose(file)
 await click('backup-merge')
 await status('已导入 0 条，跳过重复 '+rows.length+' 条')
 assert.deepEqual(await saved(),merged)
 await dialog.getByRole('button',{name:'关闭备份'}).click()
 await more.waitFor()
 assert.equal(await search.inputValue(),'')
 await entries.getByText('xíng',{exact:true}).waitFor()
 await p.reload()
 await more.click()
 await entries.getByText('银行',{exact:true}).waitFor()
 assert.equal(await entries.count(),rows.length)
 await entries.getByText('xíng',{exact:true}).waitFor()
 await fits()
 assert.deepEqual(errors,[])
 console.log('PASS 合并和重复导入不覆盖本机读音，列表自动刷新，重启后可查，无 320px 水平溢出')
}finally{await browser.close();await server.close()}
