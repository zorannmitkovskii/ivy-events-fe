import { describe, it, expect, vi, afterEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import en from '@/i18n/locales/en.json'
import mk from '@/i18n/locales/mk.json'
import { formatWeddingDateFull, formatRsvpDeadline } from '@/utils/date.js'
import { __setRuntimeSupport } from '@/utils/localeDate.js'
import { readableText } from '@/utils/contrast.js'
import { isExampleItem } from '@/utils/creationSteps'
import { DESIGN_PRESETS } from '@/config/designPresets/index.js'
import { LEGACY_DEFAULT_ITEMS } from '@/config/designPresets/legacyDefaultItems.js'

/*
 * TD-07 §11, the quick fixes on every invitation design: the date in the
 * invitation's language, "&" kept with the second name, a readable button,
 * a full local demo, and an RSVP that starts with "Will you come?".
 */

describe('the wedding date', () => {
  afterEach(() => { __setRuntimeSupport('mk'); __setRuntimeSupport('sq') })
  const day = new Date(2027, 5, 22, 16)

  it.each([
    ['mk', 'вторник, 22 јуни 2027'],
    ['sq', 'e martë, 22 qershor 2027'],
  ])('is written in %s even where the browser has no data for it', (lang, text) => {
    __setRuntimeSupport(lang, false)
    expect(formatWeddingDateFull(day, lang)).toBe(text)
  })

  it('is English for en', () => {
    expect(formatWeddingDateFull(day, 'en')).toBe('Tuesday, June 22, 2027')
  })

  it('gives the reply-by date in the same language', () => {
    __setRuntimeSupport('mk', false)
    expect(formatRsvpDeadline(day, 'mk')).toBe('22 мај 2027')
  })
})

describe('the button label', () => {
  it('turns dark on a pale button', () => {
    expect(readableText('#F9A8D4', '#ffffff')).toBe('#1f2328')
    expect(readableText('#94a3b8', '#ffffff')).toBe('#1f2328')
  })

  it("keeps the design's own label when it reads", () => {
    expect(readableText('#1f2937', '#ffffff')).toBe('#ffffff')
  })

  it('leaves a colour it cannot measure alone', () => {
    expect(readableText('linear-gradient(red, blue)', '#ffffff')).toBe('#ffffff')
  })
})

describe('the names', () => {
  it('keep "&" with the second name', async () => {
    const Hero = (await import('@/components/invitations/wedding/CoastalBreeze/HeroSection.vue')).default
    const i18n = createI18n({ legacy: false, locale: 'mk', messages: { mk } })
    const w = mount(Hero, { props: { brideName: 'Билјана', groomName: 'Зоран' }, global: { plugins: [i18n] } })
    expect(w.find('h1 .names-tail').text()).toBe('& Зоран')
    expect(w.find('h1').text()).toBe('Билјана & Зоран')
  })
})

describe("each design's demo", () => {
  const presets = Object.values(DESIGN_PRESETS)

  it('is set in a place in Macedonia, with its own photo', () => {
    const places = presets.map((p) => p.defaultConfig.location)
    expect(places).not.toContain('Paris, France')
    // The animated designs share one demo couple and photo.
    const own = presets.filter((p) => p.family !== 'animated')
    expect(new Set(own.map((p) => p.defaultConfig.heroPhotoUrl)).size).toBe(own.length)
  })

  it('has a story, a programme and the details with a place', () => {
    // A graduation has no couple's story (animated-designs.test.js).
    for (const p of presets.filter((x) => !x.category)) {
      expect(p.defaultItems.ourStory).toHaveLength(3)
      expect(p.defaultItems.agenda).toHaveLength(6)
      expect(p.defaultItems.eventDetails.every((d) => d.location?.latitude)).toBe(true)
    }
  })

  it('keeps recognising the examples old drafts may hold, and the new ones', () => {
    expect(isExampleItem({ ...LEGACY_DEFAULT_ITEMS.agenda[2] }, 'agenda')).toBe(true)
    expect(isExampleItem({ ...LEGACY_DEFAULT_ITEMS.ourStory[0] }, 'ourStory')).toBe(true)
    expect(isExampleItem({ ...presets[0].defaultItems.ourStory[1] }, 'ourStory')).toBe(true)
    expect(isExampleItem({ type: 'CHURCH', time: '15:00', description: 'Наша црква' }, 'agenda')).toBe(false)
  })
})

describe('the RSVP form', () => {
  const RsvpForm = () => import('@/components/invitations/shared/RsvpForm.vue').then((m) => m.default)
  const i18n = () => createI18n({ legacy: false, locale: 'en', messages: { en } })
  const render = async (send = vi.fn().mockResolvedValue()) =>
    mount(await RsvpForm(), { props: { send }, global: { plugins: [i18n()] } })

  it('asks "Will you attend?" before anything else', async () => {
    const w = await render()
    const first = w.find('form').element.firstElementChild
    expect(first.getAttribute('data-testid')).toBe('rsvp-attendance')
  })

  it('asks about food, children and companions only after a yes', async () => {
    const w = await render()
    await w.find('input[type="radio"][value="decline"]').setValue(true)
    expect(w.find('select').exists()).toBe(false)
    expect(w.find('.add-guest-btn').exists()).toBe(false)
    await w.find('input[type="radio"][value="accept"]').setValue(true)
    expect(w.find('select').exists()).toBe(true)
    expect(w.find('.add-guest-btn').exists()).toBe(true)
  })

  it('sends a decline with the name alone', async () => {
    const send = vi.fn().mockResolvedValue()
    const w = await render(send)
    await w.find('input[type="radio"][value="decline"]').setValue(true)
    await w.find('input.field-input[type="text"]').setValue('Ana Petrova')
    await w.find('form').trigger('submit')
    await flushPromises()
    expect(send.mock.calls[0][0]).toMatchObject({
      attendance: 'decline',
      guests: [{ fullName: 'Ana Petrova', isChild: false, dietary: '', allergies: '' }],
      notificationType: '',
    })
  })

  it('says what is missing instead of greying the button out', async () => {
    const send = vi.fn()
    const w = await render(send)
    const button = w.find('button[type="submit"]')
    expect(button.attributes('disabled')).toBeUndefined()
    await w.find('form').trigger('submit')
    expect(send).not.toHaveBeenCalled()
    expect(w.find('[data-testid="rsvp-missing-attendance"]').text()).toBe(en.invitation.rsvpPickAnswer)
    // The name is asked once there is an answer.
    expect(w.find('[data-testid="rsvp-missing-name"]').exists()).toBe(false)
    await w.find('input[type="radio"][value="decline"]').setValue(true)
    await w.find('form').trigger('submit')
    expect(send).not.toHaveBeenCalled()
    expect(w.find('[data-testid="rsvp-missing-name"]').text()).toBe(en.invitation.rsvpNameMissing)
  })
})
