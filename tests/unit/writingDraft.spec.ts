import { expect, test } from 'vitest'
import { decodeWriting, type WritingDraft } from '../../src/application/writing'

const draft: WritingDraft = {
  text: '银行', readings: ['yín','háng'], index:1,
  book:{filter:'phrase',search:'银',exact:''}, tracing:false,
  strokes:[[[150,225],[120,315]]], errors:3, misses:1
}
test('书写存档包含当前字位、所选读音、练习范围、已写笔迹和重试次数', () => {
  expect(decodeWriting(JSON.stringify(draft))).toEqual(draft)
  expect(decodeWriting(null)).toBeNull()
})
test('损坏的练字记录不影响启动，不接受越界坐标、超长轨迹或无效进度', () => {
  expect(decodeWriting('{')).toBeNull()
  for (const patch of [{index:2},{readings:[]},{strokes:[[[500,1001]]]}, {strokes:[Array(513).fill([50,50])]},
    {strokes:[[]]},{strokes:['bad']},{book:{filter:'all'}},{misses:4},{text:'非中文123'}]) {
    expect(decodeWriting(JSON.stringify({...draft,...patch}))).toBeNull()
  }
})
