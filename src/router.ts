import {createRouter, createWebHashHistory} from 'vue-router'
import Search from './pages/SearchPage.vue'
import Learn from './pages/LearnPage.vue'
import Collection from './pages/MistakePage.vue'
import About from './pages/AboutPage.vue'
import {study,leave,opening,pause} from './application/study'
export const router=createRouter({
 history:createWebHashHistory(),
 routes:[
  {path:'/',component:Search},
  {path:'/book',component:Collection},
  {path:'/play',component:()=>import('./pages/PlaybackPage.vue')},
  {path:'/print',component:()=>import('./pages/PrintPage.vue')},
  {path:'/learn',component:Learn},
  {path:'/write',component:()=>import('./pages/WritingPage.vue')},
  {path:'/about',component:About},
  {path:'/:pathMatch(.*)*',redirect:'/'}
 ],
 scrollBehavior:(_to,_from,saved)=>saved||{top:0}
})
router.beforeEach((to,from)=>{
 if(to.path==='/write')to.meta.source=from.path
 if(to.path==='/learn'&&!study.text)return '/'
 if(from.path==='/learn'&&to.path==='/write')pause()
 else if(study.text && (from.path==='/learn'||from.path==='/write') && to.path!=='/learn' && to.path!=='/write')leave()
})
export function back(){
 if(router.currentRoute.value.path==='/write'){
  const prev=history.state?.back
  if(prev==='/'||prev==='/book'||(prev==='/learn'&&study.text))router.back()
  else void router.replace('/')
  return
 }
 if(['/print','/play'].includes(router.currentRoute.value.path)){
  if(history.state?.back==='/book')router.back()
  else void router.replace('/book')
  return
 }
 if(router.currentRoute.value.path==='/learn'&&history.state?.back===opening.from)router.back()
 else if(router.currentRoute.value.path==='/learn')void router.replace(opening.from)
 else void router.replace('/')
}
export function openCard(word:string,mode:'lookup'|'saved'|'resume'='lookup'){
 if(!opening.run(word,mode,router.currentRoute.value.path)) return
 void router.push('/learn')
}
