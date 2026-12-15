export interface QueryText {
  text: string
  chars: string[]
  kind: 'char' | 'phrase'
}

/** Database keys retain the exact characters and their order, including repeats. */
export function normalize(raw: string): QueryText {
  const text = raw.replace(/\s+/gu, '').replace(/([\p{Unified_Ideograph}〇])[,，](?=[\p{Unified_Ideograph}〇])/gu, '$1')
  if (/[\uFE00-\uFE0F\u{E0100}-\u{E01EF}]/u.test(text)) {
    throw new Error('暂不支持异体选择符，请改用基础汉字')
  }
  const chars = Array.from(text)
  if (!chars.length || chars.length > 20) throw new Error('请输入 1 至 20 个汉字')
  if (!/^[\p{Unified_Ideograph}〇]+$/u.test(text)) {
    throw new Error('请只输入汉字，可输入单字或词组')
  }
  return { text, chars, kind: chars.length === 1 ? 'char' : 'phrase' }
}
