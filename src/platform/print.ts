import { Capacitor, registerPlugin } from '@capacitor/core'
import type { Command } from '../domain/worksheet'

const printer=registerPlugin<{print(job:{pages:Command[][]}):Promise<void>}>('WorksheetPrinter')

export async function printSheets(pages:Command[][], browserPrint:()=>Promise<void>){
 if(Capacitor.getPlatform()==='android') return printer.print({pages})
 if(!Capacitor.isNativePlatform() && typeof window.print==='function') return browserPrint()
 throw new Error('此设备未提供打印服务')
}
