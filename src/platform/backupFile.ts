import { Capacitor, registerPlugin } from '@capacitor/core'
import { maxBookBytes } from '../domain/bookBackup'

const android = registerPlugin<{
  save(options: { json: string }): Promise<{ cancelled: boolean }>
  open(): Promise<{ cancelled: true } | { json: string }>
}>('BackupFile')

let busy = false
async function withPicker<T>(action: () => Promise<T>): Promise<T> {
  if (busy) throw new Error('请先完成上一次文件操作')
  busy = true
  try { return await action() }
  finally { busy = false }
}

export async function saveBackupFile(json: string): Promise<boolean> {
  return withPicker(async () => {
    if (!json) throw new Error('备份内容为空')
    if (Capacitor.getPlatform() === 'android') return !(await android.save({ json })).cancelled
    const blob = new Blob([json], { type: 'application/json' })
    if (blob.size > maxBookBytes) throw new Error('错字集备份不能超过 8 MB')
    const link = document.createElement('a')
    const date = new Date()
    const day = [date.getFullYear(), date.getMonth() + 1, date.getDate()]
      .map(n => String(n).padStart(2, '0')).join('-')
    link.download = `字记-错字集-${day}.json`
    const url = URL.createObjectURL(blob)
    try {
      link.href = url
      document.body.append(link)
      link.click()
      // On the web this starts the download. The browser owns the save dialog.
      return true
    } catch {
      throw new Error('无法下载备份，请检查浏览器设置')
    } finally {
      link.remove()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
    }
  })
}

function chooseFile(): Promise<File | null> {
  return new Promise((resolve, reject) => {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = '.json,application/json'
    input.hidden = true
    const finish = () => {
      input.onchange = input.oncancel = null
      input.remove()
    }
    input.onchange = () => {
      resolve(input.files?.[0] ?? null)
      finish()
    }
    input.oncancel = () => {
      resolve(null)
      finish()
    }
    try {
      document.body.append(input)
      input.click()
    } catch {
      finish()
      reject(new Error('无法打开文件选择器'))
    }
  })
}

export async function openBackupFile(): Promise<string | null> {
  return withPicker(async () => {
    if (Capacitor.getPlatform() === 'android') {
      const result = await android.open()
      return 'json' in result ? result.json : null
    }
    const file = await chooseFile()
    if (!file) return null
    if (file.size > maxBookBytes) throw new Error('错字集备份不能超过 8 MB')
    try {
      return new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer())
    } catch {
      throw new Error('无法读取文件，请选择 UTF-8 编码的错字集备份')
    }
  })
}
