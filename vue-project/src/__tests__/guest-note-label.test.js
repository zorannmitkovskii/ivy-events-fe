import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import AddGuestModal from '@/components/dashboard/tables/AddGuestModal.vue'
import en from '@/i18n/locales/en.json'
import mk from '@/i18n/locales/mk.json'
import sq from '@/i18n/locales/sq.json'

/** AG-41: the note's label showed its key, "guests.note", and named no field for one guest. */
const LABEL = { mk: 'Забелешка', en: 'Note', sq: 'Shënim' }

async function openForm(locale, guest = null) {
  const i18n = createI18n({ legacy: false, locale, messages: { en, mk, sq } })
  const modal = mount(AddGuestModal, {
    props: { open: false, guest },
    global: { plugins: [i18n], stubs: { teleport: true, Transition: false } },
  })
  await modal.setProps({ open: true })
  return modal
}

function noteOf(modal, text) {
  const label = modal.findAll('label').find((l) => l.text() === text)
  expect(label, text).toBeTruthy()
  return modal.get(`[id="${label.attributes('for')}"]`)
}

describe.each(Object.keys(LABEL))('the note field in %s', (locale) => {
  it.each(['individual', 'household'])('is labelled for an %s', async (kind) => {
    const modal = await openForm(locale)
    await modal.get(`[data-testid="guest-kind-${kind}"]`).setValue()
    expect(noteOf(modal, LABEL[locale]).element.tagName).toBe('TEXTAREA')
    expect(modal.text()).not.toContain('guests.note')
  })
})

describe('the note itself', () => {
  it('is kept when a guest is added, and stays optional', async () => {
    const modal = await openForm('mk')
    await modal.findAll('input.input')[0].setValue('Ана')
    await modal.get('form').trigger('submit')
    expect(modal.emitted('submit')[0][0].note).toBeNull()

    await noteOf(modal, LABEL.mk).setValue('до прозорец')
    await modal.get('form').trigger('submit')
    expect(modal.emitted('submit')[1][0].note).toBe('до прозорец')
  })

  it('is there when a guest is edited', async () => {
    const modal = await openForm('mk', { id: '1', name: 'Ана', note: 'до прозорец' })
    expect(noteOf(modal, LABEL.mk).element.value).toBe('до прозорец')
  })
})
