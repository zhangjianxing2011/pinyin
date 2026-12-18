import { shallowRef } from 'vue'
import { isTextbook } from '../content/textbooks'
import type { Point } from '../domain/handwriting'
import { readInk, writeInk, type BookFilter } from '../platform/db'
import { keyFor, validReadings, upgradeReadings } from '../platform/checkpoint'

// One bounded snapshot. A book session only stores the filter and current word,
// so deleting a word never leaves a second copy of the entire book on disk.
export interface WritingDraft {
  text: string
  readings: (string|null)[]
  index: number
  book: BookFilter | null
  tracing: boolean
  strokes: Point[][]
  errors: number
  misses: number
}
export const lastWriting = shallowRef<WritingDraft|null>(null)

/** 恢复个人分类或指定教材的练字进度，拒绝失效的册别和损坏的笔迹。 */
export function decodeWriting(raw: string|null): WritingDraft|null {
  if (!raw || raw.length > 700000) return null
  try {
    const d: WritingDraft & {readingVersion?:number} = JSON.parse(raw)
    const size = Array.from(keyFor(d.text)).length
    const count = (n:number) => Number.isSafeInteger(n) && n >= 0
    if (keyFor(d.text) !== d.text || !validReadings(d.readings, size) ||
        !count(d.index) || d.index >= size || typeof d.tracing !== 'boolean' ||
        !count(d.errors) || !count(d.misses) || d.misses > d.errors ||
        (d.book !== null && ((!['all','char','phrase'].includes(d.book.filter) && !isTextbook(d.book.filter)) ||
          typeof d.book.search !== 'string' || typeof d.book.exact !== 'string')) ||
        !Array.isArray(d.strokes) || d.strokes.length > 64 ||
        !d.strokes.every(line => Array.isArray(line) && line.length > 0 && line.length <= 512 &&
          line.every(p => Array.isArray(p) && p.length === 2 && p.every(n => Number.isFinite(n) && n>=0 && n<=1000)))) return null
    if (d.readingVersion !== 2) d.readings = upgradeReadings(d.text,d.readings)
    return d
  } catch { return null }
}
export async function restoreWriting() {
  lastWriting.value = decodeWriting(await readInk())
}
export function saveWriting(draft: WritingDraft|null) {
  lastWriting.value = draft
  return writeInk(draft ? JSON.stringify({...draft,readingVersion:2}) : null)
}
