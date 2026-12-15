import { createApp } from 'vue'
import { Capacitor } from '@capacitor/core'
import { App as NativeApp } from '@capacitor/app'
import Root from './App.vue'
import { router, back } from './router'
import { boot, pause } from './application/study'
import './style.css'

createApp(Root).use(router).mount('#app')
void boot()
document.addEventListener('visibilitychange', () => { if(document.hidden) pause() })
if(Capacitor.isNativePlatform()){
  NativeApp.addListener('backButton',()=>{
    if (document.querySelector('dialog[open]')) { (document.querySelector('dialog[open]') as HTMLDialogElement).close(); return }
    if(router.currentRoute.value.path!=='/') back()
    else void NativeApp.minimizeApp()
  })
  NativeApp.addListener('appStateChange', e=> { if(!e.isActive) pause() })
}
