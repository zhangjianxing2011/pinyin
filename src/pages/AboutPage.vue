<script setup lang="ts">
import {ref} from 'vue'
import {lastWriting} from '../application/writing'
import {back} from '../router'
import {settings,enableResume,forget,setPinyin,setTextbookVisible} from '../application/study'
import {textbooks} from '../content/textbooks'
import Icon from '../components/Icon.vue'
const notice=ref(''),dialog=ref<HTMLDialogElement>(),heading=ref('')
async function license(title:string,file:string){
 heading.value=title;notice.value='正在读取…';dialog.value?.showModal()
 try{
  const res=await fetch(file)
  if(!res.ok||res.headers.get('content-type')?.includes('text/html'))throw Error()
  notice.value=await res.text()
 }catch{notice.value='文件读取失败，请重新打开。'}
}
</script>
<template>
 <header class="bar detail"><button class="icon" aria-label="返回" @click="back"><Icon name="back"/></button><b>设置与关于</b><span class="icon"></span></header>
 <div class="about">
  <img src="/mark.png" width="74" alt=""><h1>字记</h1><p>离线字词练习 · 0.5.5</p>
 </div>
 <section class="settings">
  <label>显示拼音拼读与书写<input data-testid="toggle-pinyin" type="checkbox" :checked="settings.showPinyin" @change="setPinyin(($event.target as HTMLInputElement).checked)"></label>
  <label>记录上次学习位置<input type="checkbox" :checked="settings.resume" @change="enableResume(($event.target as HTMLInputElement).checked)"></label>
  <button :disabled="!settings.last&&!lastWriting" @click="forget">清除最近学习记录<Icon name="trash" :size="17"/></button>
 </section>
 <p class="explain">关闭拼音模块只隐藏四线三格和播放控件，读音、组词和释义注音仍会显示。<br>字词、读音选择、错字集、最近一次学习进度和练字笔迹只保存在本机。关闭学习记录会清除上次进度，错字集不受影响。卸载前请在错字集点「备份」导出全部字词和读音。备份不含学习进度和练字笔迹。<br>打印时，所选字词会交给系统打印服务。请确认打印机或 PDF 的保存位置。</p>
 <section aria-labelledby="book-settings">
  <h2 id="book-settings">错字集显示的教材</h2>
  <div class="filters books">
   <button v-for="book in textbooks" :key="book" :aria-pressed="settings.visibleBooks.includes(book)"
    @click="setTextbookVisible(book,!settings.visibleBooks.includes(book))">{{book}}</button>
  </div>
  <p class="explain">可多选。按统编语文教材（2024 年审核）课次合并识字表和写字表。隐藏教材不影响个人收录和练字进度。</p>
 </section>
 <section class="settings">
  <button @click="license('开源软件许可','/notices/THIRD_PARTY.txt')">开源软件许可<Icon name="next"/></button>
  <button @click="license('组词与释义来源','/lexicon/NOTICE.txt')">组词与释义来源<Icon name="next"/></button>
  <button @click="license('字形来源与版权','/notices/hanzi-writer-COPYING.md')">字形来源与版权<Icon name="next"/></button>
  <button @click="license('文鼎公众授权书','/hanzi/ARPHICPL.TXT')">文鼎公众授权书<Icon name="next"/></button>
 </section>
 <p class="explain">读音由 pinyin-pro 根据上下文推荐，点击拼音即可选择读音。组词和释义来自内置词库，成语数据主要来自码谱，释义中的拼音由程序标注。笔顺数据来自 Hanzi Writer Data 和 Make Me a Hanzi。字母轨迹为手绘示例，特殊读音与书写顺序请以所用教材为准。</p>
 <dialog ref="dialog"><header class="row spread"><b>{{heading}}</b><button class="icon" aria-label="关闭" @click="dialog?.close()"><Icon name="close"/></button></header><pre>{{notice}}</pre></dialog>
</template>
<style scoped>
.books{display:grid;grid-template-columns:repeat(3,1fr);margin:10px 0}
.books button{padding-inline:4px;min-height:44px}
</style>
