import type { CharacterJson } from 'hanzi-writer'
import index from '../content/glyphIndex.json'

export interface GlyphQuery { queryId: number; slotRevision: number; char: string }
export type GlyphAnswer = GlyphQuery & { data: CharacterJson | null; error?: string }

const positions = new Map(Array.from(index.chars, (char, i) => [char, i] as const))
const decoder = new TextDecoder('utf-8', { fatal: true })

async function verify(bytes: ArrayBuffer, digest: string) {
  // Untrusted LAN dev servers can lack SubtleCrypto. Packaged Android runs at https://localhost.
  if (!globalThis.crypto?.subtle) return
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))
  const actual = Array.from(hash, n => n.toString(16).padStart(2, '0')).join('')
  if (actual !== digest) throw new Error('字库校验失败')
}

export function createGlyphReader(request: typeof fetch = fetch) {
  const lru = new Map<string, CharacterJson>()
  let pending: { group: number; promise: Promise<ArrayBuffer>; abort: AbortController } | null = null

  async function loadGroup(group: number, signal: AbortSignal) {
    const response = await request('/hanzi/' + group + '.bin', { signal })
    if (!response.ok) throw new Error('本地字库读取失败')
    const bytes = await response.arrayBuffer()
    const end = Math.min((group + 1) * index.groupSize, index.offsets.length)
    if (bytes.byteLength !== index.offsets[end - 1]) throw new Error('字库长度异常')
    await verify(bytes, index.digests[group]!)
    return bytes
  }

  async function read(char: string): Promise<CharacterJson | null> {
    const i = positions.get(char)
    const group = i === undefined ? -1 : Math.floor(i / index.groupSize)
    if (pending && (pending.group !== group || lru.has(char))) {
      pending.abort.abort()
      pending = null
    }
    if (i === undefined) return null
    let data = lru.get(char)
    if (!data) {
      if (!pending) {
        const abort = new AbortController()
        const promise = loadGroup(group, abort.signal).finally(() => {
          if (pending?.abort === abort) pending = null
        })
        pending = { group, promise, abort }
      }
      const bytes = await pending.promise
      const start = i % index.groupSize === 0 ? 0 : index.offsets[i - 1]!
      const glyph = decoder.decode(new Uint8Array(bytes, start, index.offsets[i]! - start))
      const raw: CharacterJson = JSON.parse(glyph)
      if (!Array.isArray(raw.strokes) || !raw.strokes.length ||
          !Array.isArray(raw.medians) || raw.strokes.length !== raw.medians.length) {
        throw new Error('字形数据异常')
      }
      data = raw
    }
    lru.delete(char)
    lru.set(char, data)
    if (lru.size > 32) lru.delete(lru.keys().next().value!)
    return data
  }

  return async (query: GlyphQuery): Promise<GlyphAnswer> => {
    const { queryId, slotRevision, char } = query
    try {
      return { queryId, slotRevision, char, data: await read(char) }
    } catch {
      return { queryId, slotRevision, char, data: null, error: '笔顺读取失败，请重试' }
    }
  }
}

if (typeof self !== 'undefined' && typeof document === 'undefined') {
  const reply = createGlyphReader()
  let latest = 0
  self.onmessage = async (event: MessageEvent<GlyphQuery>) => {
    const n = ++latest
    const response = await reply(event.data)
    if (n === latest) self.postMessage(response)
  }
}
