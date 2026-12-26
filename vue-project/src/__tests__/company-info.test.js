import { describe, it, expect, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import i18n from '@/i18n'
import EditCompanyPanel from '@/components/invitations/shared/EditCompanyPanel.vue'
import { COMPANY_DEMOS } from '@/animated/presets.js'
import { SPEAKERS_MAX, companyInfoOf, enteredCompanyInfo, hasCompanyInfo } from '@/utils/companyInfo'

vi.mock('@/services/auth.service', () => ({ getUsername: () => 'zoki' }))
const { EVENT_READ_FIELDS, buildEventFullPayload } = await import('@/utils/buildEventFullPayload')

const ana = { name: 'Ана', role: 'Директор', text: '' }

describe('what is saved', () => {
  it('is trimmed, without empty speakers', () => {
    expect(enteredCompanyInfo({ company: ' Вардар Тек ', speakers: [ana, { name: ' ' }, null] }))
      .toEqual({ company: 'Вардар Тек', kind: '', tagline: '', speakers: [ana] })
    expect(hasCompanyInfo({ speakers: [{ name: ' ' }] })).toBe(false)
    expect(hasCompanyInfo({ speakers: [ana] })).toBe(true)
  })

  it('keeps to the limits of the server, which would refuse the whole save', () => {
    const info = companyInfoOf({ company: 'x'.repeat(500), speakers: Array(20).fill(ana) })
    expect(info.company).toHaveLength(120)
    expect(info.speakers).toHaveLength(SPEAKERS_MAX)
    Object.values(COMPANY_DEMOS).forEach((demo) => expect(companyInfoOf(demo)).toEqual(demo))
  })

  it('goes with a corporate event, also emptied; never with a wedding', () => {
    const payload = (categoryType, companyInfo, more) => buildEventFullPayload({ config: { companyInfo }, categoryType, ...more })
    expect(payload('CORPORATE', { company: 'Вардар Тек', speakers: [ana] }).companyInfo)
      .toEqual({ company: 'Вардар Тек', kind: '', tagline: '', speakers: [ana] })
    expect(payload('CORPORATE', companyInfoOf(null)).companyInfo).toEqual({ company: '', kind: '', tagline: '', speakers: [] })
    expect(payload('WEDDING', companyInfoOf(null))).not.toHaveProperty('companyInfo')
    // The event could not be read: what is on screen is not its own.
    expect(EVENT_READ_FIELDS).toContain('companyInfo')
    expect(payload('CORPORATE', { company: 'Вардар Тек' }, { eventLoaded: false })).not.toHaveProperty('companyInfo')
  })
})

describe('the panel', () => {
  const open = (modelValue) => {
    i18n.global.locale.value = 'mk'
    const wrapper = mount(EditCompanyPanel, {
      props: { modelValue, onChange: (v) => wrapper.setProps({ modelValue: v }) },
      global: { plugins: [i18n] }, attachTo: document.body,
    })
    return wrapper
  }

  it('takes the company, and adds, orders and removes speakers', async () => {
    const wrapper = open(companyInfoOf(null))
    await wrapper.get('[data-company-field="company"]').setValue('Вардар Тек')
    for (const name of ['Ана', 'Марко']) {
      await wrapper.get('[data-testid="speaker-add"]').trigger('click')
      await wrapper.findAll('[data-speaker-field="name"]').at(-1).setValue(name)
    }
    const names = () => wrapper.props('modelValue').speakers.map((s) => s.name)
    expect(wrapper.props('modelValue').company).toBe('Вардар Тек')
    expect(names()).toEqual(['Ана', 'Марко'])
    await wrapper.get('[data-testid="speaker-up"]').trigger('click')
    expect(names()).toEqual(['Марко', 'Ана'])
    await wrapper.get('[data-testid="speaker-remove"]').trigger('click')
    expect(names()).toEqual(['Ана'])
    wrapper.unmount()
  })

  it('stops at the most speakers there may be, and names every field', () => {
    const wrapper = open({ speakers: Array(SPEAKERS_MAX).fill(ana) })
    expect(wrapper.find('[data-testid="speaker-add"]').exists()).toBe(false)
    wrapper.findAll('input, textarea').forEach((f) => expect(wrapper.find(`label[for="${f.element.id}"]`).exists()).toBe(true))
    wrapper.unmount()
  })
})
