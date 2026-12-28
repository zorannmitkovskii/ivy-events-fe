import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import { createRouter, createMemoryHistory } from 'vue-router'
import { defineComponent, h, nextTick, reactive, ref } from 'vue'
import en from '@/i18n/locales/en.json'
import mk from '@/i18n/locales/mk.json'
import sq from '@/i18n/locales/sq.json'

/**
 * INV-503 — keyboard and screen reader support in the invitation editor.
 *
 * Main actions work with the keyboard alone (sections as real buttons in one
 * list — TD-06 —, Escape goes back), focus goes somewhere predictable when a
 * panel, dialog or sheet opens and closes, states are said in words (not only
 * colour), labels and errors are tied to their fields, and the custom colours
 * are checked for readability.
 */

const desktop = ref(true)
vi.mock('@/composables/useMediaQuery', () => ({ useMediaQuery: () => desktop }))
vi.mock('@/services/auth.service', () => ({
  isAuthenticated: () => false,
  getUsername: () => '',
  getEventId: () => null,
}))

const InvitationEditLayout = (await import('@/components/invitations/shared/InvitationEditLayout.vue')).default
const BaseModal = (await import('@/components/ui/BaseModal.vue')).default
const EditInfoPanel = (await import('@/components/invitations/shared/EditInfoPanel.vue')).default
const EditAgendaModal = (await import('@/components/modals/EditAgendaModal.vue')).default
const EditRsvpModal = (await import('@/components/modals/EditRsvpModal.vue')).default
const RadiusPicker = (await import('@/components/invitations/shared/RadiusPicker.vue')).default
const EditFontsModal = (await import('@/components/modals/EditFontsModal.vue')).default
const IntroPicker = (await import('@/components/invitations/animated/IntroPicker.vue')).default
const AddOurStoryModal = (await import('@/components/modals/AddOurStoryModal.vue')).default
const DateInput = (await import('@/components/generic/DateInput.vue')).default
const { useWeddingInvitation } = await import('@/composables/useWeddingInvitation')
const { DESIGN_PRESETS } = await import('@/config/designPresets/index.js')
const { readabilityChecks } = await import('@/utils/colorReadability')

const i18n = createI18n({ legacy: false, locale: 'en', messages: { en, mk, sq } })

const SECTIONS = [
  { key: 'hero', label: 'Hero photo', tab: 'sections', group: 'content', mandatory: true, icon: '' },
  { key: 'agendaList', label: 'Programme', tab: 'sections', group: 'content', icon: '' },
  { key: 'ourStoryImages', label: 'Story photos', tab: 'sections', group: 'content', panel: true, switch: false, icon: '' },
  { key: 'rsvp', label: 'RSVP', tab: 'sections', group: 'rsvp', mandatory: true, icon: '' },
  { key: 'look', label: 'Appearance', mandatory: true, icon: '' },
]

const key = (el, k, opts = {}) => el.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...opts }))
const click = async (el) => { el.click(); await flushPromises() }

function mountEditor({ activeSection = null } = {}) {
  const props = reactive({ activeSection, visibility: {} })
  const wrapper = mount({
    render: () => h(InvitationEditLayout, {
      editMode: true,
      sections: SECTIONS,
      activeSection: props.activeSection,
      sectionVisibility: props.visibility,
      'onSelect-section': (k) => { props.activeSection = k },
      onBack: () => { props.activeSection = null },
      'onToggle-visibility': (k) => { props.visibility = { ...props.visibility, [k]: props.visibility[k] === false } },
    }, {
      'section-agendaList': () => h(EditAgendaModal, {
        open: true,
        items: [{ id: 'a-1', type: 'CEREMONY', time: '16:30' }],
        onClose: () => { props.activeSection = null },
      }),
      'section-rsvp': () => h('input', { 'data-testid': 'rsvp-field', 'aria-label': 'Deadline' }),
      'section-hero': () => h('button', { 'data-testid': 'hero-pick' }, 'Pick'),
      'section-ourStoryImages': () => h('button', { 'data-testid': 'story-slot' }, 'Photo 1'),
      'section-look': () => h('input', { 'data-testid': 'look-field', 'aria-label': 'Colour' }),
    }),
  }, { global: { plugins: [i18n] }, attachTo: document.body })
  return { wrapper, props }
}

beforeEach(() => {
  localStorage.clear()
  desktop.value = true
  i18n.global.locale.value = 'en'
  document.body.innerHTML = ''
  document.body.style.overflow = ''
})

describe('BaseModal', () => {
  const mounted = []
  afterEach(() => { mounted.splice(0).forEach((w) => w.unmount()) })

  function mountModal(props = {}, { panel = false } = {}) {
    const events = { close: 0 }
    const opener = document.createElement('button')
    opener.textContent = 'Open'
    document.body.appendChild(opener)
    opener.focus()
    const wrapper = mount(BaseModal, {
      props: { open: true, title: 'Programme', ...props, onClose: () => { events.close++ } },
      slots: { default: () => h('input', { 'data-testid': 'first-field' }), footer: () => h('button', { 'data-testid': 'last' }, 'Done') },
      global: { plugins: [i18n], ...(panel ? { provide: { editPanelMode: ref(true) } } : {}) },
      attachTo: document.body,
    })
    mounted.push(wrapper)
    return { wrapper, events, opener }
  }

  it('mounted already open (as the editor mounts it), it is a labelled dialog that answers Escape — the INV-103 bug', async () => {
    const { events } = mountModal()
    await flushPromises()
    const dialog = document.querySelector('[role="dialog"]')
    expect(dialog.getAttribute('aria-modal')).toBe('true')
    expect(document.getElementById(dialog.getAttribute('aria-labelledby')).textContent).toBe('Programme')
    expect(document.activeElement.dataset.testid).toBe('first-field')
    expect(document.querySelector('.ivy-modal__close').getAttribute('aria-label')).toBe('Close')
    key(document.activeElement, 'Escape')
    expect(events.close).toBe(1)
  })

  it('Tab stays inside, and focus returns to what opened it on close', async () => {
    const { wrapper, opener } = mountModal()
    await flushPromises()
    document.querySelector('[data-testid="last"]').focus()
    key(document.activeElement, 'Tab')
    expect(document.activeElement.classList.contains('ivy-modal__close')).toBe(true)
    key(document.activeElement, 'Tab', { shiftKey: true })
    expect(document.activeElement.dataset.testid).toBe('last')
    await wrapper.setProps({ open: false })
    await flushPromises()
    expect(document.activeElement).toBe(opener)
    expect(document.body.style.overflow).toBe('')
  })

  it('two open: Escape closes only the top one', async () => {
    const first = mountModal({ title: 'First' })
    await flushPromises()
    const second = mountModal({ title: 'Second' })
    await flushPromises()
    key(document.activeElement, 'Escape')
    expect(second.events.close).toBe(1)
    expect(first.events.close).toBe(0)
  })

  it('inside the sidebar it is not a modal dialog; a sub-form takes the focus and Escape goes back to its list only', async () => {
    const { events } = mountModal({ subModal: true }, { panel: true })
    await flushPromises()
    expect(document.querySelector('[role="dialog"]')).toBe(null)
    expect(document.activeElement.classList.contains('ivy-modal__back')).toBe(true)
    const outer = vi.fn()
    document.body.addEventListener('keydown', outer)
    key(document.activeElement, 'Escape')
    expect(events.close).toBe(1)
    expect(outer).not.toHaveBeenCalled()
    document.body.removeEventListener('keydown', outer)
  })
})

describe('desktop sidebar', () => {
  it('one named list of sections, each a real button; no tabs (TD-06)', async () => {
    const { wrapper } = mountEditor()
    await flushPromises()
    expect(document.querySelector('[role="tablist"]')).toBe(null)
    const list = document.querySelector('[data-testid="section-list"] [role="group"]')
    expect(list.getAttribute('aria-label')).toBe('Invitation sections')
    const triggers = [...list.querySelectorAll('[data-section-trigger]')]
    expect(triggers.map((b) => b.dataset.sectionTrigger)).toEqual(['hero', 'agendaList', 'ourStoryImages', 'rsvp', 'look'])
    expect(triggers.every((b) => b.tagName === 'BUTTON')).toBe(true)
    wrapper.unmount()
  })

  it('a section opens in place of the list, focus on its Back button; Escape in it goes back and focus is on its row', async () => {
    const { wrapper, props } = mountEditor()
    await flushPromises()
    const trigger = document.querySelector('[data-section-trigger="rsvp"]')
    trigger.focus()
    await click(trigger)
    expect(props.activeSection).toBe('rsvp')
    const region = document.querySelector('[data-open-section="rsvp"]')
    expect(region.getAttribute('role')).toBe('region')
    expect(document.getElementById(region.getAttribute('aria-labelledby')).textContent).toBe('RSVP')
    expect(document.activeElement.dataset.testid).toBe('section-back')
    region.querySelector('[data-testid="rsvp-field"]').focus()
    key(document.activeElement, 'Escape')
    await flushPromises()
    expect(props.activeSection).toBe(null)
    expect(document.activeElement).toBe(document.querySelector('[data-section-trigger="rsvp"]'))
    wrapper.unmount()
  })

  it('a section that closes by its own Close button gives the focus to its row, not the page', async () => {
    const { wrapper, props } = mountEditor()
    await flushPromises()
    await click(document.querySelector('[data-section-trigger="agendaList"]'))
    const close = [...document.querySelectorAll('[data-open-section="agendaList"] button')].find((b) => b.textContent.trim() === 'Close')
    close.focus()
    await click(close)
    expect(props.activeSection).toBe(null)
    expect(document.activeElement).toBe(document.querySelector('[data-section-trigger="agendaList"]'))
    wrapper.unmount()
  })

  it('the visibility switch is a named switch next to the button, "Hidden" in words', async () => {
    const { wrapper, props } = mountEditor()
    await flushPromises()
    const sw = document.querySelector('[data-section-toggle="agendaList"]')
    expect(sw.getAttribute('role')).toBe('switch')
    expect(sw.closest('[data-section-trigger]')).toBe(null)
    await click(sw)
    expect(props.visibility.agendaList).toBe(false)
    expect(sw.getAttribute('aria-checked')).toBe('false')
    expect(document.querySelector('[data-section-trigger="agendaList"]').textContent).toContain('Hidden')
    wrapper.unmount()
  })

  it('the preview width buttons have names and say which one is on', async () => {
    const { wrapper } = mountEditor()
    await flushPromises()
    const btn = (d) => document.querySelector(`[data-preview-device="${d}"]`)
    expect(btn('mobile').getAttribute('aria-label')).toBe('Mobile')
    expect(btn('desktop').getAttribute('aria-pressed')).toBe('true')
    expect(btn('mobile').getAttribute('aria-pressed')).toBe('false')
    wrapper.unmount()
  })
})

describe('phone sheet', () => {
  beforeEach(() => { desktop.value = false })
  const customize = () => document.querySelector('[data-testid="mobile-customize"]')

  it('is a dialog: focus starts on Close, Tab stays inside, Escape closes it and focus is back on Edit', async () => {
    const { wrapper } = mountEditor()
    await flushPromises()
    await click(customize())
    await flushPromises()
    const sheet = document.querySelector('[data-testid="mobile-sheet"]')
    expect(sheet.getAttribute('role')).toBe('dialog')
    expect(document.getElementById(sheet.getAttribute('aria-labelledby')).textContent).toBe('Edit')
    expect(document.activeElement.getAttribute('aria-label')).toBe('Close')
    key(document.activeElement, 'Tab', { shiftKey: true })
    expect(sheet.contains(document.activeElement)).toBe(true)
    key(document.activeElement, 'Escape')
    await flushPromises()
    expect(document.querySelector('[data-testid="mobile-sheet"]')).toBe(null)
    expect(document.activeElement).toBe(customize())
    wrapper.unmount()
  })

  it('the same list in the sheet; a section takes the focus to its Back button and Escape goes back to the list first', async () => {
    const { wrapper } = mountEditor()
    await flushPromises()
    await click(customize())
    const list = document.querySelector('[data-testid="mobile-section-list"]')
    expect([...list.querySelectorAll('[data-section-trigger]')].map((b) => b.dataset.sectionTrigger))
      .toEqual(['hero', 'agendaList', 'ourStoryImages', 'rsvp', 'look'])
    await click(list.querySelector('[data-section-trigger="ourStoryImages"]'))
    await flushPromises()
    expect(document.activeElement.dataset.testid).toBe('section-back')
    key(document.activeElement, 'Escape')
    await flushPromises()
    expect(document.querySelector('[data-testid="mobile-sheet"]')).not.toBe(null)
    expect(document.activeElement).toBe(document.querySelector('[data-testid="mobile-section-list"] [data-section-trigger="ourStoryImages"]'))
    wrapper.unmount()
  })

  it('a section opened from the sheet shows inside it, not over the page', async () => {
    const { wrapper, props } = mountEditor()
    await flushPromises()
    await click(customize())
    await click(document.querySelector('[data-testid="mobile-section-list"] [data-section-trigger="agendaList"]'))
    await flushPromises()
    expect(props.activeSection).toBe('agendaList')
    expect(document.querySelector('[role="dialog"].ivy-modal')).toBe(null)
    const sheet = document.querySelector('[data-testid="mobile-sheet"]')
    expect(sheet.querySelector('[data-open-section="agendaList"]')).not.toBe(null)
    wrapper.unmount()
  })
})

describe('labels and errors tied to their fields', () => {
  const describedTexts = (el) => (el.getAttribute('aria-describedby') || '').split(/\s+/).filter(Boolean)
    .map((id) => document.getElementById(id)?.textContent.trim())

  it('Info: a field the stepper reports is invalid says why, and the field is read with it', async () => {
    const w = mount(EditInfoPanel, {
      props: { brideName: '', groomName: 'Марко', weddingDate: '2020-01-01', invalidFields: ['brideName'] },
      global: { plugins: [i18n] },
      attachTo: document.body,
    })
    await flushPromises()
    const bride = w.get('[data-info-field="brideName"]').element
    expect(bride.getAttribute('aria-invalid')).toBe('true')
    expect(describedTexts(bride)[0]).toContain("Enter the bride's name.")
    expect(w.get('[data-info-field="groomName"]').attributes('aria-describedby')).toBeUndefined()
    // The past date warning is read with the date field.
    expect(describedTexts(w.get('[data-info-field="date"]').element).join(' ')).toContain('already passed')
    w.unmount()
  })

  it('Info: only a couple’s event has a wedding date', async () => {
    const dateLabel = (titleMode) => {
      const w = mount(EditInfoPanel, { props: { titleMode }, global: { plugins: [i18n] } })
      const label = w.get(`label[for="${w.get('[data-info-field="date"]').attributes('id')}"]`).text()
      w.unmount()
      return label
    }
    expect(dateLabel(false)).toBe('Wedding Date')
    expect(dateLabel(true)).toBe('Event date')
  })

  it('programme items: a real toggle button with aria-expanded, a named delete, labelled fields', async () => {
    const w = mount(EditAgendaModal, {
      props: { open: true, items: [{ id: 'a-1', type: 'CEREMONY', time: '16:30' }] },
      global: { plugins: [i18n], provide: { editPanelMode: ref(true) } },
      attachTo: document.body,
    })
    const toggle = w.get('.item-toggle')
    expect(toggle.element.tagName).toBe('BUTTON')
    expect(toggle.attributes('aria-expanded')).toBe('false')
    expect(w.get('.icon-btn--danger').attributes('aria-label')).toBe('Delete: Ceremony')
    await toggle.trigger('click')
    expect(toggle.attributes('aria-expanded')).toBe('true')
    const body = document.getElementById(toggle.attributes('aria-controls'))
    const type = body.querySelector('select')
    expect(body.querySelector(`label[for="${type.id}"]`).textContent).toBe('Type')
    const time = body.querySelector('[role="group"]')
    expect(document.getElementById(time.getAttribute('aria-labelledby')).textContent).toBe('Start Time')
    expect([...time.querySelectorAll('select')].map((s) => s.getAttribute('aria-label'))).toEqual(['Hours', 'Minutes'])
    w.unmount()
  })

  it('RSVP: the deadline has its label and is read with its problem; choices are pressed and ticked, not only coloured', async () => {
    const w = mount(EditRsvpModal, {
      props: { open: true, liveEdit: true, rsvpDeadline: '2099-12-31', eventDateTime: '2099-06-01T16:00', contactMethod: 'phone' },
      global: { plugins: [i18n], provide: { editPanelMode: ref(true) } },
      attachTo: document.body,
    })
    await flushPromises()
    const deadline = w.get('[data-rsvp-field="deadline"] input[type="text"]').element
    expect(document.querySelector(`label[for="${deadline.id}"]`).textContent).toBe('Reply by')
    expect(deadline.getAttribute('aria-invalid')).toBe('true')
    expect(describedTexts(deadline).join(' ')).toContain(w.get('[data-testid="rsvp-deadline-warning"]').text().replace(/^!\s*/, ''))
    const phone = w.findAll('.chip').find((c) => c.attributes('aria-pressed') === 'true')
    expect(phone.text()).toBe('✓ Phone (Viber/WhatsApp)')
    expect(w.findAll('.chip').filter((c) => c.attributes('aria-pressed') === 'true')).toHaveLength(1)
    expect(w.findAll('.stepper-btn').map((b) => b.attributes('aria-label'))).toEqual(['Fewer: Most people in one reply', 'More: Most people in one reply'])
    w.unmount()
  })

  it('the corners of the reply form are chosen among the looks: pressed and ticked too', async () => {
    const w = mount(RadiusPicker, { props: { current: '12px' }, global: { plugins: [i18n] } })
    const radius = w.findAll('.radius-chip')
    expect(radius.map((r) => r.attributes('aria-label'))).toEqual(['Corners: 4px', 'Corners: 8px', 'Corners: 12px', 'Corners: 24px'])
    expect(radius[2].attributes('aria-pressed')).toBe('true')
    expect(radius[2].find('.radius-check').exists()).toBe(true)
    await radius[0].trigger('click')
    expect(w.emitted('select')).toEqual([['4px']])
    w.unmount()
  })

  it('fonts and opening designs: the chosen one is pressed and ticked', () => {
    const fonts = mount(EditFontsModal, {
      props: { open: true, liveEdit: true, currentHeading: 'Lora', currentBody: 'Lato' },
      global: { plugins: [i18n], provide: { editPanelMode: ref(true) } },
    })
    const pressed = fonts.findAll('.font-btn[aria-pressed="true"]').map((b) => b.text())
    expect(pressed).toEqual(['✓ Lora', '✓ Lato'])
    expect(fonts.findAll('[role="group"]')).toHaveLength(2)
    const entry = mount(IntroPicker, {
      props: { intros: [{ id: 'envelope', name: 'Envelope' }, { id: 'waves', name: 'Waves' }], current: 'waves' },
      global: { plugins: [i18n] },
    })
    expect(entry.findAll('button[aria-pressed="true"]').map((b) => b.text())).toEqual(['✓ Waves'])
    expect(entry.get('[role="group"]').attributes('aria-label')).toBeTruthy()
  })

  it('story: the photo picker and "show title" are buttons the keyboard can use', async () => {
    const w = mount(AddOurStoryModal, {
      props: { open: true, subModal: true },
      global: { plugins: [i18n], provide: { editPanelMode: ref(true) } },
      attachTo: document.body,
    })
    await flushPromises()
    expect(w.get('.image-upload-area').element.tagName).toBe('BUTTON')
    const sw = w.get('.toggle-row')
    expect(sw.attributes('role')).toBe('switch')
    const before = sw.attributes('aria-checked')
    await sw.trigger('click')
    expect(sw.attributes('aria-checked')).not.toBe(before)
    w.unmount()
  })

  it('the date field: the hidden native picker is not a tab stop; id and messages reach the visible field', () => {
    const w = mount(DateInput, { props: { modelValue: '', inputId: 'd1', describedBy: 'e1', invalid: true } })
    const [text, picker] = w.findAll('input')
    expect(text.attributes('id')).toBe('d1')
    expect(text.attributes('aria-describedby')).toBe('e1')
    expect(text.attributes('aria-invalid')).toBe('true')
    expect(picker.attributes('tabindex')).toBe('-1')
    expect(picker.attributes('aria-hidden')).toBe('true')
  })
})

describe('readability of the custom colours', () => {
  it('passes the readable pairs (short #fff too), flags the unreadable ones, leaves out what is not a hex', () => {
    const checks = readabilityChecks({
      text: '#1f2937', rootBg: '#fff', sectionBg: '#333333', cardBg: '#f9fafb',
      buttonText: '#ffffff', buttonBg: 'linear-gradient(#000, #fff)',
    })
    expect(checks.map((c) => c.key)).toEqual(['textOnBackground', 'textOnSections', 'textOnCards'])
    expect(checks.find((c) => c.key === 'textOnBackground').passes).toBe(true)
    const sections = checks.find((c) => c.key === 'textOnSections')
    expect(sections.passes).toBe(false)
    expect(sections.ratio).toBeLessThan(4.5)
  })

  it('every preset palette of the editor is readable for body text', async () => {
    // The light/dark palettes offered in the Colors panel (the same values).
    const palettes = [
      ['#F7F2E8', '#111111', '#161616'], ['#F6F1E8', '#1C2520', '#222C25'], ['#F8F5EE', '#1B2432', '#202B3A'],
      ['#322A2C', '#F7EFF1', '#F4E9EC'], ['#3A312F', '#FAF4EE', '#F6EBE4'], ['#31372F', '#F6F5EF', '#EEEDE3'],
      ['#2D3640', '#F4F7FA', '#EBF1F7'], ['#312E38', '#F7F4FA', '#F0EBF6'], ['#3B312D', '#FFF6F0', '#FCEEE4'],
      ['#352E2D', '#F5F2F0', '#F0E8E7'],
    ]
    for (const [text, rootBg, sectionBg] of palettes) {
      const checks = readabilityChecks({ text, rootBg, sectionBg })
      expect(checks.every((c) => c.passes)).toBe(true)
    }
  })
})

describe('the editor\'s control names follow the language (INV-501 known issue)', () => {
  it('SIDEBAR_SECTIONS labels change with the locale, without a reload', async () => {
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [{ path: '/:lang/invitations/:design', name: 'weddingInvitation', component: { render: () => null } }],
    })
    await router.push('/en/invitations/coastal-breeze?new=1&edit=true')
    let inv
    const Harness = defineComponent({
      setup() {
        inv = useWeddingInvitation(DESIGN_PRESETS['coastal-breeze'])
        return () => h('ul', inv.SIDEBAR_SECTIONS.map((s) => h('li', s.label)))
      },
    })
    const w = mount(Harness, { global: { plugins: [i18n, router] } })
    await flushPromises()
    const agenda = () => inv.SIDEBAR_SECTIONS.find((s) => s.key === 'agendaList').label
    expect(agenda()).toBe(en.editSection.controls.agendaList)
    i18n.global.locale.value = 'mk'
    await nextTick()
    expect(agenda()).toBe(mk.editSection.controls.agendaList)
    expect(w.text()).toContain(mk.editSection.controls.agendaList)
    w.unmount()
  })
})

describe('texts', () => {
  it('the new texts exist in all three languages, without vue-i18n special characters', () => {
    const flat = (o, p = '') => Object.entries(o).flatMap(([k, v]) => (typeof v === 'object' ? flat(v, `${p}${k}.`) : [`${p}${k}`]))
    const keys = flat(en.editSection.a11y).sort()
    for (const messages of [mk, sq]) expect(flat(messages.editSection.a11y).sort()).toEqual(keys)
    for (const messages of [en, mk, sq]) {
      for (const k of keys) {
        const value = k.split('.').reduce((o, part) => o[part], messages.editSection.a11y)
        expect(value.replace(/\{[a-z]+\}/g, '')).not.toMatch(/[|@{}]/)
      }
    }
  })
})
