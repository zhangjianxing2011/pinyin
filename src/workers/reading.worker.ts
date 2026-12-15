import type { Reference } from '../domain/contracts'
import { readSlots } from '../domain/reading'
import { makeLookup } from '../domain/reference'

const lookup=makeLookup()
self.onmessage = async ({ data }: MessageEvent<{ queryId: number; text: string }>) => {
  if (!Number.isSafeInteger(data?.queryId)) return
  const { queryId, text } = data
  try {
    const reference:Reference=await lookup(text).catch(()=>({unavailable:true}))
    const slots=readSlots(text,reference.phrasePinyin)
    self.postMessage({ queryId, slots, reference })
  } catch {
    self.postMessage({ queryId, error: '暂时无法获取读音，请重试' })
  }
}
