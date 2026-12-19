import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it, vi } from 'vitest'
import { apply } from '../src/client/mount.js'

const toggle = vi.hoisted(() => vi.fn((_props: { checked: boolean; onChange(value: boolean): Promise<void> }) => null))
vi.mock('@deepseek-ai/dsh-client-ui-primitives/client', () => ({ Switch: toggle }))

it('binds the standalone display switch to the live Lens form', async () => {
  const slot = 'settings.general.group.display.item'
  const form = { set: vi.fn(async () => true) }
  const get = vi.fn(() => form)
  const register = vi.fn()
  const scope = {
    effect: (run: () => void) => run(),
    configForms: {
      get,
      whileServed: (ids: string[], mount: () => void) => {
        expect(ids).toEqual(['dsh-lens'])
        mount()
      },
    },
    slots: {
      inject: (name: string, mount: () => void) => {
        if (name === slot) mount()
      },
      register,
    },
  }
  apply({
    ...scope,
    inject: (deps: string[], run: (ctx: typeof scope) => void) => {
      if (deps.includes('configForms')) run(scope)
    },
    uiConversation: { events: { register() {} } },
  } as never)
  expect(get).toHaveBeenCalledWith('dsh-lens')
  const [entry, View] = register.mock.calls[0]
  const { hooks, save, localeBridge } = entry.inject()
  expect(hooks.settings).toBe(form)
  const render = (generationEnabled: boolean) => renderToStaticMarkup(createElement(View, {
    useSettings: () => ({ status: 'ready', writable: true, value: { generationEnabled } }),
    save,
    localeBridge,
  }))
  render(true)
  expect(toggle.mock.lastCall?.[0].checked).toBe(true)
  render(false)
  const props = toggle.mock.lastCall![0]
  expect(props.checked).toBe(false)
  await props.onChange(true)
  expect(form.set).toHaveBeenCalledWith('generationEnabled', true)
})
