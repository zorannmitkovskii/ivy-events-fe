import { afterEach, describe, expect, it } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import i18n from '@/i18n'
import AppConfirm from '@/components/generic/AppConfirm.vue'
import { confirmDialog, settleConfirm } from '@/composables/useConfirm'

let wrapper
const show = () => { wrapper = mount(AppConfirm, { attachTo: document.body, global: { plugins: [i18n], stubs: { teleport: true, transition: true } } }) }
afterEach(() => { settleConfirm(false); wrapper?.unmount() })

describe('the one confirm dialog', () => {
  it('answers yes only to the confirming button', async () => {
    show()
    const yes = confirmDialog('Да се избрише?', { danger: true })
    await flushPromises()
    expect(wrapper.get('[data-testid="confirm-text"]').text()).toBe('Да се избрише?')
    await wrapper.get('[data-testid="confirm-ok"]').trigger('click')
    expect(await yes).toBe(true)

    const no = confirmDialog('Пак?')
    await flushPromises()
    await wrapper.get('[data-testid="confirm-cancel"]').trigger('click')
    expect(await no).toBe(false)
  })

  it('Escape means no', async () => {
    show()
    const answer = confirmDialog('Сигурно?')
    await flushPromises()
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))
    expect(await answer).toBe(false)
  })

  it('a second question answers the first with no', async () => {
    show()
    const first = confirmDialog('Прво?')
    const second = confirmDialog('Второ?')
    expect(await first).toBe(false)
    await flushPromises()
    await wrapper.get('[data-testid="confirm-ok"]').trigger('click')
    expect(await second).toBe(true)
  })
})
