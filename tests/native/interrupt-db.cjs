const {chromium}=require('playwright'),assert=require('node:assert/strict'),{execFileSync}=require('node:child_process');
const device = process.argv[2]
assert(/^emulator-\d+$/.test(device || ''))
const port='tcp:'+(Number(device.split('-')[1])+3900)
const adb=(...args)=>execFileSync('adb',['-s',device,...args],{encoding:'utf8'}).trim()
const app='app.ziji.literacy'
async function connect(){
 let pid=adb('shell','pidof',app)
 adb('forward',port,'localabstract:webview_devtools_remote_'+pid)
 const b=await chromium.connectOverCDP('http://127.0.0.1:'+port.slice(4),{noDefaults:true})
 let p=b.contexts()[0].pages()[0]
 await p.waitForFunction(()=>!!document.querySelector('button[type=submit]:enabled'))
 return [b,p]
}
async function run(p,mode){
 return p.evaluate(async mode=>{
 const db=window.Capacitor.Plugins.CapacitorSQLite
 const opts={database:'ziji_literacy',readonly:false}
 const test='试验词条'
 const probe=async()=> (await db.query({...opts,statement:'SELECT COUNT(*) AS n FROM mistakes WHERE text_key=?',values:[test]})).values[0].n
 if(await probe()!==0)throw Error('fixture exists')
 const insert=(i,transaction)=>db.run({...opts,transaction,statement:'INSERT INTO mistakes(text_key,kind,reading_json,source_word,source_index,created_ms,updated_ms,data_version) VALUES (?,?,?,?,?,?,?,?) ON CONFLICT(text_key) DO NOTHING',values:[test,'phrase','[null,null,null,null]',null,null,i,i,'1']})
 if(mode===1){
 await db.beginTransaction(opts)
 const change=await insert(4,false)
 return [change.changes.changes,(await db.isTransactionActive(opts)).result,await probe()]
 }
 const rows=await Promise.all(Array.from({length:20},(_,i)=>insert(i,true)))
 const count=await probe()
 const integrity=(await db.query({...opts,statement:'PRAGMA integrity_check',values:[]})).values
 await db.run({...opts,transaction:true,statement:'DELETE FROM mistakes WHERE text_key=?',values:[test]})
 return {inserts:rows.reduce((n,r)=>n+r.changes.changes,0),count,integrity,remaining:await probe()}
 },mode)
}
;(async()=>{
 assert(adb('emu','avd','name').split(/\r?\n/)[0].trim()==='Literacy33')
 let b,p;
 try{
 for(let i=1;i<=2;i++){
 adb('shell','am','force-stop',app)
 adb('shell','am','start','-W',app+'/.MainActivity')
 await new Promise(r=>setTimeout(r,3300))
 ;[b,p]=await connect()
 const res=await run(p,i);console.log(i,res)
 if(i===1){assert.deepEqual(res,[1,true,1]);adb('shell','am','force-stop',app)}
 else assert.deepEqual(res,{inserts:1,count:1,integrity:[{integrity_check:'ok'}],remaining:0})
 await b.close()
 }
 console.log('PASS interrupted uncommitted transaction + 20 retries')
 }finally{if(b)await b.close();adb('forward','--remove',port)}
})().catch(e=>{console.error(e);process.exitCode=1})
