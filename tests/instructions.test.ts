import { createUserMessage } from '@deepseek-ai/dsh-llm'
import { describe, expect, it } from 'vitest'
import { splitLensInput } from '../src/runtime/instructions.js'

const user = (text: string) => createUserMessage({ content: [{ type: 'text', text }], source: { kind: 'user' } })

describe('专属指示分流', () => {
  it('保留身份、来源、附件和正文，按原顺序收集多段指示', () => {
    const file = { type: 'file', attachment: { attachmentId: 'ref', name: '数据.csv', bytes: 12 } } as const
    const message = createUserMessage({
      source: { kind: 'user' },
      content: [
        { type: 'text', text: '分析<lens>分组\n汇总</lens>订单' },
        file,
        { type: 'text', text: '<lens>  </lens><lens> 画图 </lens>' },
      ],
    })
    expect(splitLensInput([message, user('<lens>折线图</lens>')])).toEqual({
      messages: [{ ...message, content: [{ type: 'text', text: '分析订单' }, file] }],
      instructions: '分组\n汇总\n画图\n折线图',
    })
    expect(message.content).toHaveLength(3)
  })

  it('忽略普通文本、宿主附加上下文及界面操作回传', () => {
    const context = createUserMessage({
      source: { kind: 'runtime-context' }, content: [{ type: 'text', text: '<lens>上下文</lens>' }],
    })
    expect(splitLensInput([user(' 普通文本 '), context, user('[A2UI Action] <lens>值</lens>')])).toBeUndefined()
  })

  it.each(['<lens>缺失', '孤立</lens>', '<lens>外<lens>内</lens></lens>'])('拒绝错误标识 %s', text => {
    expect(splitLensInput([user(text)])).toBe('invalid')
  })
})
