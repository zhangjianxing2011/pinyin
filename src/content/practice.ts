import extended from './extendedPractice.json'
import extra from './extra.json'
import idiomIndex from './idiomIndex.json'

const starters = [
  {
    name: '多音字',
    groups: [
      ['银行', '行走', '音乐', '快乐', '还钱', '长大'],
      ['还好', '长短', '重要', '重新', '睡觉', '感觉'],
      ['到处', '处理', '好人', '爱好', '种子', '种树'],
      ['弯曲', '歌曲', '背包', '后背', '干净', '干活'],
      ['空气', '空地', '相信', '照相', '得到', '觉得'],
      ['方便', '便宜', '转身', '转圈', '分开', '水分'],
    ],
  },
  {
    name: '轻声与声调',
    groups: [
      ['妈妈', '月亮', '女儿', '绿色', '牛奶', '六月'],
      ['爸爸', '哥哥', '姐姐', '弟弟', '妹妹', '奶奶'],
      ['星星', '太阳', '石头', '木头', '耳朵', '眼睛'],
      ['桌子', '椅子', '杯子', '帽子', '鞋子', '裤子'],
      ['葡萄', '萝卜', '西瓜', '苹果', '香蕉', '橘子'],
      ['朋友', '衣服', '明白', '漂亮', '喜欢', '告诉'],
    ],
  },
  {
    name: '常用单词',
    groups: [
      ['学校', '老师', '同学', '书包', '铅笔', '课本'],
      ['早晨', '中午', '晚上', '昨天', '今天', '明天'],
      ['春天', '夏天', '秋天', '冬天', '雨水', '雪花'],
      ['天空', '白云', '大海', '高山', '小河', '森林'],
      ['小鸟', '白兔', '熊猫', '蝴蝶', '蜜蜂', '金鱼'],
      ['读书', '写字', '画画', '唱歌', '跳舞', '跑步'],
    ],
  },
  {
    name: '四字成语',
    groups: [
      ['一心一意', '井底之蛙', '山清水秀', '画龙点睛', '守株待兔', '亡羊补牢'],
      ['掩耳盗铃', '拔苗助长', '刻舟求剑', '画蛇添足', '狐假虎威', '坐井观天'],
      ['春暖花开', '鸟语花香', '百花齐放', '秋高气爽', '冰天雪地', '风和日丽'],
      ['五颜六色', '七上八下', '四面八方', '千山万水', '十全十美', '三心二意'],
      ['专心致志', '全神贯注', '聚精会神', '勤学苦练', '不耻下问', '学以致用'],
      ['欢天喜地', '眉开眼笑', '兴高采烈', '大吃一惊', '手舞足蹈', '目瞪口呆'],
    ],
  },
] as const

// Only the four-character index is needed on the home screen. Definitions
// and readings stay in the same offline shards used by search.
const additional = {
  多音字: Object.keys(extended.多音字),
  轻声与声调: Object.keys(extended.轻声与声调),
  常用单词: [...Object.keys(extended.常用单词), ...Object.keys(extra).filter(w => w.length === 2)],
  四字成语: idiomIndex.match(/.{4}/gu) ?? [],
}

export const practice = starters.map(({ name, groups }) => {
  const words = additional[name]
  const more: string[][] = []
  for (let i = 0; i < words.length; i += 6) more.push(words.slice(i, i + 6))
  // Keep the initial examples familiar, introduce new sets immediately.
  return {name, groups: [groups[0], ...more.slice(0, 6), ...groups.slice(1), ...more.slice(6)]}
})

export class PracticeSession {
  category = 0
  private readonly pages = practice.map(() => 0)

  get groups() { return practice[this.category].groups }
  get page() { return this.pages[this.category] }
  get words() { return this.groups[this.page] }

  goTo(index: number) {
    if (Number.isInteger(index) && index >= 0 && index < this.groups.length) this.pages[this.category] = index
  }

  next() {
    this.pages[this.category] = (this.page + 1) % this.groups.length
  }
}
