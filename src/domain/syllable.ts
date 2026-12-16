export type Tone = 0 | 1 | 2 | 3 | 4
export interface Syllable {
  letters: string[]
  tone: Tone
  markedAt: number
}

const marks = new Map<string, Exclude<Tone, 0>>([
  ['\u0304', 1], ['\u0301', 2], ['\u030c', 3], ['\u0300', 4],
])

/** Keep the dictionary's written vowel and mark location, including iu and ui. */
export function parseSyllable(value: string): Syllable | null {
  const letters: string[] = []
  let tone: Tone = 0
  let markedAt = -1
  for (const unit of value.toLowerCase().normalize('NFD')) {
    const i = letters.length - 1
    if (/^[a-z]$/.test(unit)) {
      letters.push(unit)
    } else if (unit === '\u0308' && letters[i] === 'u') {
      letters[i] = 'ü'
    } else if (unit === '\u0302' && letters[i] === 'e') {
      letters[i] = 'ê'
    } else {
      const mark = marks.get(unit)
      if (!mark || tone || !/^[aeêiouümn]$/.test(letters[i] ?? '')) return null
      tone = mark
      markedAt = i
    }
  }
  return letters.length ? { letters, tone, markedAt } : null
}
