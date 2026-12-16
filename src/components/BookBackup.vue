<script setup lang="ts">
import {ref} from 'vue'
import {Capacitor} from '@capacitor/core'
import {settings} from '../application/study'
import {parseBook} from '../domain/bookBackup'
import {exportBook,importBook} from '../platform/db'
import {openBackupFile,saveBackupFile} from '../platform/backupFile'
import Icon from './Icon.vue'

const dialog=ref<HTMLDialogElement>()
const busy=ref(false),status=ref(''),failed=ref(false),count=ref(0)
let pending=''
function reset(){
 pending='';count.value=0;status.value='';failed.value=false
}
async function run(action:'export'|'select'|'merge'){
 if(busy.value)return
 busy.value=true;status.value='';failed.value=false
 try{
  if(action==='export'){
   const snapshot=await exportBook()
   if(!snapshot.count){status.value='还没有可导出的字词';return}
   if(await saveBackupFile(snapshot.json)){
    status.value=Capacitor.getPlatform()==='android'
      ? '已导出 '+snapshot.count+' 条字词'
      : '已开始下载 '+snapshot.count+' 条字词'
   }
  }else if(action==='select'){
   const json=await openBackupFile()
   if(json===null||!dialog.value?.open)return
   const size=parseBook(json).length
   if(!size){status.value='备份里没有字词';return}
   pending=json;count.value=size
  }else{
   const {added,skipped}=await importBook(pending)
   reset()
   if(added){
    settings.exact='';settings.search='';settings.filter='all';settings.bookRevision++
   }
   status.value='已导入 '+added+' 条，跳过重复 '+skipped+' 条'
  }
 }catch(error){
  failed.value=true
  status.value=error instanceof Error ? error.message : '操作失败，请重试'
 }finally{busy.value=false}
}
</script>
<template>
 <button class="link backup" data-testid="book-backup" :disabled="busy" @click="dialog?.showModal()"><Icon name="archive" :size="17"/>备份</button>
 <dialog ref="dialog" aria-labelledby="backup-title" @close="reset">
  <header class="row spread"><h2 id="backup-title">{{count?'确认导入':'错字集备份'}}</h2>
   <button class="icon" aria-label="关闭备份" @click="dialog?.close()"><Icon name="close"/></button>
  </header>
  <template v-if="count">
   <p>备份中有 <b>{{count}}</b> 条记录。重复字词会跳过，保留本机已选的读音。</p>
   <div class="row confirm">
    <button class="link" :disabled="busy" @click="reset">取消</button>
    <button class="primary" data-testid="backup-merge" :disabled="busy" @click="run('merge')">确认导入</button>
   </div>
  </template>
  <template v-else>
   <div class="choices">
    <button data-testid="backup-export" :disabled="busy" @click="run('export')">
     <Icon name="export"/><span><b>导出全部</b><small>保存所有字词和读音，不受筛选影响</small></span>
    </button>
    <button data-testid="backup-open" :disabled="busy" @click="run('select')">
     <Icon name="import"/><span><b>导入备份</b><small>选择字记导出的 JSON 文件，自动去重</small></span>
    </button>
   </div>
   <p class="explain">文件未加密，请保存在可信位置。备份不含学习进度和练字笔迹。</p>
  </template>
  <p v-if="status||busy" class="result" :class="{failed}" role="status">{{busy?'正在处理…':status}}</p>
 </dialog>
</template>
<style scoped>
.backup{padding:0 4px;gap:4px}
dialog{width:min(92vw,410px);padding:0 17px 16px}
header{margin-right:-8px;margin-bottom:8px}
.choices{display:grid;gap:9px}
.choices button{display:flex;align-items:center;gap:12px;padding:13px 12px;text-align:left;border:1px solid var(--line);border-radius:13px;color:var(--teal)}
small{display:block;color:var(--muted);font-size:12px;margin-top:3px}
.explain{margin:12px 1px 0}
.confirm{gap:25px;justify-content:flex-end;margin-top:18px}
.result{background:var(--wash);padding:10px 12px;border-radius:12px;color:var(--teal);font-size:14px;margin-top:12px}
.failed{background:#f9e6db;color:#954027}
</style>
