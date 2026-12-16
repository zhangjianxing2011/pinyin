import paths from '../content/pinyinPaths.json'
import { parseSyllable } from './syllable'

export const rules = [16, 108, 200, 292] as const
export const GRID_WIDTH = 830
export const PEN_WIDTH = 11
export interface Part {
  d: string
  x: number
  y: number
  letter: number
  kind: 'body' | 'dot' | 'tone'
}

interface Glyph {
  width: number
  anchor: number
  strokes: string[]
  dots?: string[]
}
const glyphs: Record<string, Glyph> = {
  ...paths.letters,
  'ê': {...paths.letters.e, dots:['M26 86 L46 69 L66 86']},
}
const gap = 14

/** Widen the coordinate space on unusually long spellings, scaling all four rules equally. */
export function layoutPinyin(value: string) {
  const parsed = parseSyllable(value)
  if (!parsed) return null
  const { letters, tone, markedAt } = parsed
  const width = letters.reduce((sum, c) => sum + (glyphs[c]?.width ?? 0) + gap, -gap)
  const viewWidth = Math.max(GRID_WIDTH, width + 64)
  let x = (viewWidth - width) / 2
  let toneX = 0
  const parts: Part[] = []
  for (const [letter, c] of letters.entries()) {
    const glyph = glyphs[c]
    if (!glyph) return null
    const marked = letter === markedAt
    if (marked) toneX = x + glyph.anchor
    for (const d of glyph.strokes) parts.push({ kind: 'body', letter, d, x, y: 0 })
    if (c !== 'i' || !marked) {
      for (const d of glyph.dots ?? []) parts.push({ kind: 'dot', letter, d, x, y: 0 })
    }
    x += glyph.width + gap
  }
  if (tone) {
    // A full-width accent spans the neighbours of a narrow i. Keep it over
    // the stem, near the missing dot. The two dots on ü need extra clearance.
    const target = letters[markedAt]
    const y = target === 'i' ? 78 : target === 'ü' ? 44 : target === 'ê' ? 39 : 60
    const d = target === 'i' ? paths.iTones[tone] : paths.tones[tone]
    parts.push({ kind: 'tone', letter: markedAt, d, x: toneX, y })
  }
  return { ...parsed, parts, viewWidth }
}
