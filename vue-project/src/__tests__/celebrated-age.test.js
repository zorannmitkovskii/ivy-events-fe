import { describe, it, expect, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import i18n from '@/i18n'
import EditInfoPanel from '@/components/invitations/shared/EditInfoPanel.vue'
import { ageOf } from '@/utils/celebratedAge'
import { celebratedAgeError } from '@/utils/eventBasics'
import { blockingStep, computeCreationSteps } from '@/utils/creationSteps'
import { basicsProblems, guestPreviewNotes } from '@/utils/guestPreviewNotes'
import { editorFixLocation, fixTarget, prePublishCheck, serverPublishProblems } from '@/utils/prePublishCheck'

vi.mock('@/services/auth.service', () => ({ getUsername: () => 'zoki' }))
const { EVENT_READ_FIELDS, buildEventFullPayload } = await import('@/utils/buildEventFullPayload')

describe('the celebrated age', () => {
  it('is a whole number from 1 to 99, or nothing', () => {
    expect([5, '5', ' 18 ', 99].map(ageOf)).toEqual([5, 5, 18, 99])
    expect([0, -3, 100, '5a', '4.5', '', null, undefined].map(ageOf)).toEqual(['', '', '', '', '', '', '', ''])
  })

  it('goes with a birthday, emptied as 0; never with a wedding', () => {
    const payload = (categoryType, celebratedAge, more) => buildEventFullPayload({ config: { celebratedAge }, categoryType, ...more })
    expect(payload('BIRTHDAY', 5).celebratedAge).toBe(5)
    expect(payload('BIRTHDAY', '').celebratedAge).toBe(0)
    expect(payload('WEDDING', '')).not.toHaveProperty('celebratedAge')
    expect(EVENT_READ_FIELDS).toContain('celebratedAge')
    expect(payload('BIRTHDAY', 5, { eventLoaded: false })).not.toHaveProperty('celebratedAge')
  })

  it('is required where the design asks for it', () => {
    const basics = { title: 'Мила', date: '2099-06-12', time: '17:00', timezone: 'Europe/Skopje', location: { name: 'Игротека' } }
    const steps = (celebratedAge) => computeCreationSteps({ current: 'details', category: 'BIRTHDAY', basics, celebratedAge, hasDesign: true })
    expect(blockingStep(steps(''), 'preview').problems.map((p) => p.field)).toEqual(['celebratedAge'])
    expect(blockingStep(steps(5), 'preview').key).toBe('preview')
    expect(blockingStep(steps(undefined), 'preview').key).toBe('preview')

    const { blockers } = prePublishCheck(guestPreviewNotes({ basicsProblems: basicsProblems(celebratedAgeError('')) }))
    const [fromServer] = serverPublishProblems({ celebratedAge: 'missing' })
    expect(blockers).toEqual([fromServer])
    expect(editorFixLocation('/mk/invitations/kids-space?eventId=1', fixTarget(fromServer)).query.fix).toBe('celebratedAge')
  })
})

describe('the field', () => {
  const open = (props) => {
    i18n.global.locale.value = 'mk'
    const wrapper = mount(EditInfoPanel, {
      props: { titleMode: true, brideName: 'Мила', asksAge: true, ...props,
        onChange: (v) => wrapper.setProps({ brideName: v.brideName, celebratedAge: ageOf(v.celebratedAge) }) },
      global: { plugins: [i18n], stubs: { AuthLocationInput: true } },
    })
    return wrapper
  }
  const field = (w) => w.find('[data-info-field="celebratedAge"]')

  it('shows the saved age and changes it', async () => {
    const w = open({ celebratedAge: 5 })
    await w.vm.$nextTick()
    expect(field(w).element.value).toBe('5')
    await field(w).setValue('6')
    expect(w.props('celebratedAge')).toBe(6)
    await w.vm.$nextTick()
    expect(field(w).element.value).toBe('6')
  })

  it('keeps what was typed when it is not an age, and says so', async () => {
    const w = open({ celebratedAge: 5 })
    await w.vm.$nextTick()
    await field(w).setValue('100')
    await w.vm.$nextTick()
    expect(w.props('celebratedAge')).toBe('')
    expect(field(w).element.value).toBe('100')
    expect(w.get('[data-testid="info-field-error"]').text()).toContain('Внеси кој роденден се слави')
  })

  it('is only there for a birthday design', () => {
    expect(field(open({ asksAge: false })).exists()).toBe(false)
  })
})
