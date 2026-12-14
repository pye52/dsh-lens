import { describe, expect, it } from 'vitest'
import { mountSurface, officialFormSource } from '../src/client/official-adapter.js'
import { submissionErrors } from '../src/client/validation.js'
import { parseChecks } from '../src/shared/checks.js'
import { applyA2UIMessage, createEmptySurfaceState } from '../src/shared/reducer.js'
import { validateA2UIMessage } from '../src/shared/schema.js'
import { BASIC_CATALOG_ID } from '../src/shared/types.js'

const email = { '@path': '/contact/email' }
const required = { '@call': 'required', args: { value: email } }
const format = { '@call': 'email', args: { value: email } }
const optional = {
  '@call': 'or',
  args: { values: [{ '@call': 'not', args: { value: required } }, format] },
}

describe('提交校验', () => {
  it('按当前数据执行可选邮箱组合规则，不附加必填限制', () => {
    const checks = parseChecks([{ condition: optional, message: '邮箱格式错误' }])!
    const run = (email: string) => submissionErrors(checks, { contact: { email } }, '无效')
    expect(run('')).toEqual([])
    expect(run('你好啊')).toEqual(['邮箱格式错误'])
    expect(run('you@example.com')).toEqual([])
    expect(submissionErrors([], {}, '无效')).toEqual([])
  })

  it('通过逻辑表达式联合多个字段，保留各条错误信息并去重', () => {
    const value = { '@path': '/code' }
    const condition = {
      '@call': 'and',
      args: { values: [
        { '@call': 'length', args: { value, min: 3, max: 5 } },
        { '@call': 'regex', args: { value, pattern: '^[A-Z]+$' } },
        { '@call': 'numeric', args: { value: { '@path': '/amount' }, min: 1, max: 10 } },
      ] },
    }
    const checks = parseChecks([
      { condition, message: '请检查编号和数量' },
      { condition: { '@path': '/confirmed' } },
      { condition: { '@path': '/confirmed' } },
    ])!
    const run = (code: string, amount: number, confirmed: boolean) =>
      submissionErrors(checks, { code, amount, confirmed }, '请确认')
    expect(run('ABC', 1, true)).toEqual([])
    expect(run('a33', 1, false)).toEqual(['请检查编号和数量', '请确认'])
    expect(run('ABC', 11, true)).toEqual(['请检查编号和数量'])
    expect(run('AB', 5, true)).toEqual(['请检查编号和数量'])
  })

  it('拒绝错误参数、不可用的函数及无效表达式，避免生成缺少约束的表单', () => {
    for (const condition of [
      { '@path': 'missing-slash' },
      { '@call': 'regex', args: { value: email, pattern: '[' } },
      { '@call': 'length', args: { value: email } },
      { '@call': 'and', args: { values: [true, { '@call': 'openUrl', args: {} }] } },
      { '@call': 'not', args: { value: { '@call': 'unknown', args: {} } } },
    ]) {
      const components = [
        { id: 'root', component: 'Card', children: ['send'] },
        { id: 'send', component: 'Button', '@checks': [{ condition }], action: { event: 'submit' } },
      ]
      const createSurface = { surfaceId: 's', catalogId: BASIC_CATALOG_ID, components }
      expect(validateA2UIMessage({ createSurface })).toBeNull()
      expect(validateA2UIMessage({ updateComponents: { surfaceId: 's', components } })).toBeNull()
    }
  })

  it('官方渲染器使用实时表单值，单选值还原为标量，修改数据通知清除错误', () => {
    const state = createEmptySurfaceState()
    const checks = [{ condition: format, message: '请输入邮箱' }]
    applyA2UIMessage(state, {
      createSurface: {
        surfaceId: 'form', catalogId: BASIC_CATALOG_ID, dataModel: { contact: { email: '' }, city: 'a' },
        components: [
          { id: 'root', component: 'Card', children: ['email', 'city', 'ok'] },
          { id: 'email', component: 'TextField', props: { value: email } },
          { id: 'city', component: 'Select', props: {
            value: { '@path': '/city' }, options: [{ label: '甲', value: 'a' }, { label: '乙', value: 'b' }],
          } },
          { id: 'ok', component: 'Button', '@checks': checks, action: { event: 'submit' } },
        ],
      },
    })
    const { surface, processor } = mountSurface({
      state, renderExtension: () => null, fallback: null, onSubmit() {},
    })!
    const form = officialFormSource(surface.dataModel, new Set(['/city']))
    expect(submissionErrors(checks, form.read(), '无效')).toEqual(['请输入邮箱'])
    let edits = 0
    const unsubscribe = form.subscribe(() => edits++)
    surface.dataModel.set('/contact/email', 'you@example.com')
    surface.dataModel.set('/city', ['b'])
    unsubscribe()
    expect(edits).toBe(2)
    expect(form.read()).toEqual({ contact: { email: 'you@example.com' }, city: 'b' })
    expect(submissionErrors(checks, form.read(), '无效')).toEqual([])
    expect(surface.dataModel.get('/city')).toEqual(['b'])
    processor.dispose()
  })
})
