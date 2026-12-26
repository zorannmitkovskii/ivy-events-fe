import { describe, it, expect, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import i18n from '@/i18n'
import EditSchoolPanel from '@/components/invitations/shared/EditSchoolPanel.vue'
import { buildContent } from '@/animated/content.js'
import { SCHOOL_DEMOS } from '@/animated/presets.js'
import { enteredSchoolInfo, hasSchoolInfo, schoolInfoOf } from '@/utils/schoolInfo'

vi.mock('@/services/auth.service', () => ({ getUsername: () => 'zoki' }))
const { EVENT_READ_FIELDS, buildEventFullPayload } = await import('@/utils/buildEventFullPayload')

const EMPTY = { school: '', klas: '', generation: '' }

describe('a prom\'s school, class and generation', () => {
  it('are trimmed and kept to the limits of the server, which would refuse the whole save', () => {
    expect(enteredSchoolInfo({ school: ' Орце Николов ', klas: null })).toEqual({ ...EMPTY, school: 'Орце Николов' })
    const long = 'x'.repeat(500)
    expect(Object.values(schoolInfoOf({ school: long, klas: long, generation: long })).map((v) => v.length)).toEqual([120, 40, 60])
    expect(hasSchoolInfo({ klas: ' ' })).toBe(false)
    expect(hasSchoolInfo({ klas: 'IV-3' })).toBe(true)
    Object.values(SCHOOL_DEMOS).forEach((demo) => expect(schoolInfoOf(demo)).toEqual(demo))
  })

  it('go with a prom, also emptied; never with a wedding', () => {
    const payload = (categoryType, schoolInfo, more) => buildEventFullPayload({ config: { schoolInfo }, categoryType, ...more })
    expect(payload('PROM', { klas: ' IV-3 ' }).schoolInfo).toEqual({ ...EMPTY, klas: 'IV-3' })
    expect(payload('PROM', EMPTY).schoolInfo).toEqual(EMPTY)
    expect(payload('WEDDING', EMPTY)).not.toHaveProperty('schoolInfo')
    // The event could not be read: what is on screen is not its own.
    expect(EVENT_READ_FIELDS).toContain('schoolInfo')
    expect(payload('PROM', { klas: 'IV-3' }, { eventLoaded: false })).not.toHaveProperty('schoolInfo')
  })

  it('reach the invitation as entered', () => {
    const content = buildContent({ config: { schoolInfo: { school: ' Орце Николов ', klas: 'IV-3' } }, details: [], agenda: [], stories: [], lang: 'mk', t: (k) => k })
    expect(content).toMatchObject({ school: 'Орце Николов', klas: 'IV-3', generation: '' })
  })

  it('are typed in a panel that names every field', async () => {
    i18n.global.locale.value = 'mk'
    const wrapper = mount(EditSchoolPanel, {
      props: { modelValue: EMPTY, onChange: (v) => wrapper.setProps({ modelValue: v }) },
      global: { plugins: [i18n] },
    })
    await wrapper.get('[data-school-field="school"]').setValue('Орце Николов')
    await wrapper.get('[data-school-field="klas"]').setValue('IV-3')
    expect(wrapper.props('modelValue')).toEqual({ ...EMPTY, school: 'Орце Николов', klas: 'IV-3' })
    wrapper.findAll('input').forEach((f) => expect(wrapper.find(`label[for="${f.element.id}"]`).exists()).toBe(true))
  })
})
