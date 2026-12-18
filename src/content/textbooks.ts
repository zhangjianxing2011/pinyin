import lessons from './textbooks.json'
import type { SavedItem } from '../domain/contracts'

/** 以教材册名标识筛选范围，沿用书目中的年级和学期顺序。 */
export type Textbook = keyof typeof lessons
/** 设置和错字集共享同一份册别列表。 */
export const textbooks = Object.keys(lessons) as Textbook[]

/** 只接受内置册别，避免把未知的练字存档当成教材。 */
export function isTextbook(value: string): value is Textbook {
  return Object.prototype.hasOwnProperty.call(lessons, value)
}

/** 按课先识后写，同册只取首次出现的字和读音。教材记录仅供浏览和练习，不写入个人错字集。 */
export function textbookItems(book: Textbook, search = ''): SavedItem[] {
  const query = search.replace(/\s+/gu, '')
  const seen = new Set<string>()
  const items: SavedItem[] = []
  for (const [read, write, sounds] of lessons[book]) {
    const readings = sounds.split(' ')
    Array.from(read + write).forEach((text, index) => {
      if (seen.has(text) || !text.includes(query)) return
      seen.add(text)
      items.push({text, readings:[readings[index]], sourceWord:null, sourceIndex:null, createdMs:0, updatedMs:0})
    })
  }
  return items
}
