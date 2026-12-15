import type { Session } from '../domain/contracts'
import { normalize } from '../domain/normalize'

export function keyFor(text: string): string {
  return normalize(text).text
}

export function validReadings(values: unknown, size: number): values is (string | null)[] {
  return Array.isArray(values) && values.length === size &&
    values.every(v => v === null || (typeof v === 'string' && v.length <= 64))
}

function validSession(s: Session) {
  const size = Array.from(s.text).length
  const counts = (a: number[]) => Array.isArray(a) && a.length === size &&
    a.every(i => Number.isSafeInteger(i) && i >= 0 && i <= 1024)
  return keyFor(s.text) === s.text && Number.isSafeInteger(s.index) &&
    s.index >= 0 && s.index < size && Number.isSafeInteger(s.version) && s.version >= 0 &&
    (s.channel === null || s.channel === 'pinyin' || s.channel === 'hanzi') &&
    validReadings(s.readings, size) && counts(s.hanzi) && counts(s.pinyin)
}

// Content versions and actual stroke bounds are checked by the player on asset load.
export function encodeSession(s: Session | null): string | null {
  if (s === null) return null
  if (!validSession(s)) throw new Error('当前学习进度无效')
  return JSON.stringify({ schemaVersion: 1, session: s })
}

export function decodeSession(raw: unknown): Session | null {
  if (!raw || typeof raw !== 'string') return null
  try {
    const { schemaVersion, session } = JSON.parse(raw)
    return schemaVersion === 1 && validSession(session) ? session : null
  } catch {
    // An unreadable checkpoint must not block access to saved words.
    return null
  }
}
