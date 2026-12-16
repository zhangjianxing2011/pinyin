import type { SavedItem } from './contracts'
import { normalize } from './normalize'
import { parseSyllable } from './syllable'

export const maxBookBytes = 8 * 1024 * 1024
const format = 'ziji.mistakes'
const version = 1

function checkSize(json: string) {
  if (json.length > maxBookBytes || new TextEncoder().encode(json).length > maxBookBytes)
    throw new Error('错字集备份不能超过 8 MB')
}

function validWord(value: unknown): value is string {
  if (typeof value !== 'string' || value.length > 40) return false
  try { return normalize(value).text === value } catch { return false }
}
function validTime(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 && value <= 8.64e15
}

// Reconstruct only supported fields. A backup never supplies database IDs,
// reading versions, SQL, learning progress or settings.
function record(raw: unknown, index: number): SavedItem {
  const error = () => new Error(`第 ${index+1} 条字词记录不完整或格式有误`)
  if (!raw || typeof raw !== 'object') throw error()
  const {text, readings, sourceWord, sourceIndex, createdMs, updatedMs} = raw as Partial<SavedItem>
  if (!validWord(text) || !Array.isArray(readings) || readings.length !== Array.from(text).length ||
      !readings.every(s => s === null || (typeof s === 'string' && s.length <= 16 && parseSyllable(s))) ||
      !validTime(createdMs) || !validTime(updatedMs)) throw error()
  if (sourceWord !== null || sourceIndex !== null) {
    if (!validWord(sourceWord) || typeof sourceIndex !== 'number' || !Number.isInteger(sourceIndex) ||
        Array.from(sourceWord)[sourceIndex] !== text) throw error()
  }
  return {text, readings, sourceWord, sourceIndex, createdMs, updatedMs}
}

export function serializeBook(items: SavedItem[]) {
  const json = JSON.stringify({format, version, items: items.map(record)})
  checkSize(json)
  return {json, count: items.length}
}

export function parseBook(json: string): SavedItem[] {
  checkSize(json)
  let book: {format?: unknown, version?: unknown, items?: unknown}
  try { book = JSON.parse(json.replace(/^\uFEFF/, '')) }
  catch { throw new Error('文件内容有误，请选择完整的错字集备份') }
  if (book?.format !== format || !Array.isArray(book.items)) throw new Error('请选择字记导出的错字集备份')
  if (book.version !== version) throw new Error('暂不支持此备份版本，请更新字记')
  return book.items.map(record)
}
