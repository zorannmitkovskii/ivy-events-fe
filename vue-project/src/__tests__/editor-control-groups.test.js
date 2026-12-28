import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import { createRouter, createMemoryHistory } from 'vue-router'
import { defineComponent, h, nextTick, reactive, ref } from 'vue'
import en from '@/i18n/locales/en.json'
import mk from '@/i18n/locales/mk.json'
import sq from '@/i18n/locales/sq.json'

/**
 * TD-06 §3 — one list of the invitation's sections (replaces INV-501's tabs
 * and groups and INV-103's quick / advanced mode).
 *
 * Info, the sections in the order guests read them, then "Appearance"; only
 * the sections the chosen design shows are listed. The same list on the
 * desktop sidebar and in the phone sheet, with "Done" (TD-06 §4) and the save
 * status always next to it. The list never copies or resets a value, and the
 * saved section order is not changed.
 */

const desktop = ref(true)
vi.mock('@/composables/useMediaQuery', () => ({ useMediaQuery: () => desktop }))
vi.mock('@/services/auth.service', () => ({
  isAuthenticated: () => false,
  getUsername: () => '',
  getEventId: () => null,
}))

const InvitationEditLayout = (await import('@/components/invitations/shared/InvitationEditLayout.vue')).default
const { useWeddingInvitation } = await import('@/composables/useWeddingInvitation')
const { DESIGN_PRESETS } = await import('@/config/designPresets/index.js')
const { clearDraft } = await import('@/store/invitationDraft.store')

const i18n = createI18n({ legacy: false, locale: 'en', messages: { en, mk, sq } })

/** The editor's real state (useWeddingInvitation) for a design. */
async function realEditorState(design = 'coastal-breeze') {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/:lang/invitations/:design', name: 'weddingInvitation', component: { render: () => null } }],
  })
  await router.push(`/en/invitations/${design}?new=1&edit=true`)
  let inv
  const Harness = defineComponent({
    setup() {
      inv = useWeddingInvitation(DESIGN_PRESETS[design] || DESIGN_PRESETS['coastal-breeze'])
      return () => h('div')
    },
  })
  const wrapper = mount(Harness, { global: { plugins: [i18n, router] } })
  await flushPromises()
  return { wrapper, inv }
}

function mountLayout(sections, { activeSection = null, visibility = {} } = {}) {
  const props = reactive({ activeSection, sectionVisibility: visibility })
  const events = { preview: 0, save: 0, visibility: [] }
  const wrapper = mount({
    render: () => h(InvitationEditLayout, {
      editMode: true,
      sections,
      activeSection: props.activeSection,
      sectionVisibility: props.sectionVisibility,
      saveStatus: 'synced',
      'onSelect-section': (key) => { props.activeSection = key },
      onBack: () => { props.activeSection = null },
      'onPreview-guest': () => { events.preview += 1 },
      onSave: () => { events.save += 1 },
      'onToggle-visibility': (key) => { events.visibility.push(key) },
    }, {
      default: () => h('div', { 'data-testid': 'preview' }),
      'section-info': () => h('input', { 'data-testid': 'names' }),
    }),
  }, { global: { plugins: [i18n] }, attachTo: document.body })
  return { wrapper, props, events }
}

const click = async (el) => { el.click(); await flushPromises() }
const keys = (sections) => sections.map((s) => s.key)
/** The rows of a list, by section key. */
const rows = (root) => [...root.querySelectorAll('[data-section-trigger]')].map((b) => b.dataset.sectionTrigger)

beforeEach(() => {
  localStorage.clear()
  desktop.value = true
  i18n.global.locale.value = 'en'
  document.body.innerHTML = ''
})

describe('the list per design (only what the design shows)', () => {
  it('a design without story photos or a gallery opening: no photo rows', async () => {
    const { wrapper, inv } = await realEditorState('coastal-breeze')
    expect(keys(inv.editorSections.value)).toEqual([
      'info', 'hero', 'entry', 'details', 'agendaList', 'ourStoryList', 'rsvp', 'look',
    ])
    // The names are the editor's own nouns.
    expect(inv.editorSections.value.map((s) => s.label)).toEqual([
      'Basics', 'Cover photo', 'Opening animation', 'Event details', 'Programme', 'Our story', 'RSVP', 'Appearance',
    ])
    wrapper.unmount()
  })

  it('a design that draws story photos lists them after the story', async () => {
    const { wrapper, inv } = await realEditorState('persian-wedding')
    expect(keys(inv.editorSections.value)).toEqual([
      'info', 'hero', 'entry', 'details', 'agendaList', 'ourStoryList', 'ourStoryImages', 'rsvp', 'look',
    ])
    wrapper.unmount()
  })

  it('a corporate design has the company and its speakers after Info, empty until they are entered', async () => {
    const { wrapper, inv } = await realEditorState('corp-assembly')
    expect(keys(inv.editorSections.value).slice(0, 3)).toEqual(['info', 'company', 'hero'])
    // The demo's company is never put in the person's own invitation.
    expect(inv.config.companyInfo).toEqual({ company: '', kind: '', tagline: '', speakers: [] })
    inv.onCompanyChange({ company: 'Вардар Тек', speakers: [{ name: 'Ана' }] })
    expect(inv.config.companyInfo).toEqual({ company: 'Вардар Тек', kind: '', tagline: '', speakers: [{ name: 'Ана', role: '', text: '' }] })
    wrapper.unmount()
    clearDraft()
  })

  it('a prom design has the school after Info, empty until it is entered', async () => {
    const { wrapper, inv } = await realEditorState('prom-ticket')
    expect(keys(inv.editorSections.value).slice(0, 3)).toEqual(['info', 'school', 'hero'])
    // The demo's school is never put in the person's own invitation.
    expect(inv.config.schoolInfo).toEqual({ school: '', klas: '', generation: '' })
    inv.onSchoolChange({ klas: 'IV-3' })
    expect(inv.config.schoolInfo).toEqual({ school: '', klas: 'IV-3', generation: '' })
    wrapper.unmount()
    clearDraft()
  })

  it('a birthday design asks which birthday it is, until it is entered', async () => {
    const { wrapper, inv } = await realEditorState('kids-space')
    // The demo's age is never put in the person's own invitation.
    expect(inv.config.celebratedAge).toBe('')
    inv.onInfoChange({ brideName: 'Мила', celebratedAge: '6' })
    expect(inv.config.celebratedAge).toBe(6)
    inv.onInfoChange({ celebratedAge: '' })
    expect(inv.config.celebratedAge).toBe('')
    wrapper.unmount()
    clearDraft()
  })

  it('the builder: collage photos while the gallery opening shows, and not once it is hidden', async () => {
    const { wrapper, inv } = await realEditorState('my-wedding')
    expect(keys(inv.editorSections.value)).not.toContain('collage')
    inv.onEntryChange({ type: 'gallery', design: inv.entryDesign.value })
    await nextTick()
    expect(keys(inv.editorSections.value)).toContain('collage')
    expect(keys(inv.editorSections.value).slice(-3)).toEqual(['collage', 'rsvp', 'look'])
    inv.toggleVisibility('entry')
    await nextTick()
    expect(keys(inv.editorSections.value)).not.toContain('collage')
    wrapper.unmount()
  })

  it('a show/hide switch only where the invitation draws that visibility; Info and Appearance have none', async () => {
    const { wrapper, inv } = await realEditorState('persian-wedding')
    const switched = inv.editorSections.value.filter((s) => !s.mandatory && s.switch !== false)
    expect(keys(switched)).toEqual(['entry', 'details', 'agendaList', 'ourStoryList'])
    wrapper.unmount()
  })

  it('the list does not change the saved section order or any value', async () => {
    const { wrapper, inv } = await realEditorState('coastal-breeze')
    const snapshot = () => JSON.stringify({
      visibility: inv.sectionVisibility.value,
      order: inv.orderedSections.value.map((s) => s.key),
    })
    const before = snapshot()
    inv.selectSection('look')
    inv.selectSection('rsvp')
    await flushPromises()
    expect(snapshot()).toBe(before)
    wrapper.unmount()
  })
})

describe('desktop sidebar', () => {
  it('the sections in one list, Done and the save status above it', async () => {
    const { wrapper: state, inv } = await realEditorState('coastal-breeze')
    const { wrapper, events } = mountLayout(inv.editorSections.value)
    await flushPromises()
    const aside = document.querySelector('aside.edit-sidebar')
    expect(rows(aside)).toEqual(keys(inv.editorSections.value))
    expect(aside.querySelector('[role="tablist"]')).toBe(null)
    const done = aside.querySelector('[data-testid="editor-save"]')
    expect(done.textContent.trim()).toBe('Done')
    expect(done.disabled).toBe(false)
    expect(aside.querySelector('[data-testid="save-status"], .save-status')).not.toBe(null)
    await click(done)
    expect(events.save).toBe(1)
    wrapper.unmount()
    state.unmount()
  })

  it('a section opens in place of the list with its way back; Back returns to the list', async () => {
    const { wrapper: state, inv } = await realEditorState('coastal-breeze')
    const { wrapper, props } = mountLayout(inv.editorSections.value)
    await flushPromises()
    await click(document.querySelector('[data-section-trigger="info"]'))
    expect(props.activeSection).toBe('info')
    expect(document.querySelector('[data-open-section="info"] [data-testid="names"]')).not.toBe(null)
    expect(document.querySelector('[data-section-trigger]')).toBe(null)
    await click(document.querySelector('[data-testid="section-back"]'))
    expect(props.activeSection).toBe(null)
    expect(rows(document)).toEqual(keys(inv.editorSections.value))
    wrapper.unmount()
    state.unmount()
  })
})

describe('phone sheet', () => {
  beforeEach(() => { desktop.value = false })

  it('the same list, in the same order, as the sidebar', async () => {
    const { wrapper: state, inv } = await realEditorState('persian-wedding')
    const { wrapper } = mountLayout(inv.editorSections.value)
    await flushPromises()
    await click(document.querySelector('[data-testid="mobile-customize"]'))
    expect(rows(document.querySelector('[data-testid="mobile-section-list"]'))).toEqual(keys(inv.editorSections.value))
    wrapper.unmount()
    state.unmount()
  })

  it('show/hide and the "Hidden" word on the phone too', async () => {
    const { wrapper: state, inv } = await realEditorState('coastal-breeze')
    const { wrapper, events } = mountLayout(inv.editorSections.value, { visibility: { agendaList: false } })
    await flushPromises()
    await click(document.querySelector('[data-testid="mobile-customize"]'))
    const sheet = document.querySelector('[data-testid="mobile-sheet"]')
    expect(sheet.querySelector('[data-section-trigger="agendaList"]').textContent).toContain('Hidden')
    await click(sheet.querySelector('[data-section-toggle="agendaList"]'))
    expect(events.visibility).toEqual(['agendaList'])
    expect(sheet.querySelector('[data-section-toggle="info"]')).toBe(null)
    wrapper.unmount()
    state.unmount()
  })

  it('Preview as guest and Done are in the sheet; Done and the save status also outside it', async () => {
    const { wrapper: state, inv } = await realEditorState('coastal-breeze')
    const { wrapper, events } = mountLayout(inv.editorSections.value)
    await flushPromises()
    expect(document.querySelector('[data-testid="editor-save"]')).not.toBe(null)
    expect(document.querySelector('.save-status')).not.toBe(null)
    await click(document.querySelector('[data-testid="mobile-customize"]'))
    await click(document.querySelector('[data-testid="sheet-preview-as-guest"]'))
    expect(events.preview).toBe(1)
    await click(document.querySelector('[data-testid="mobile-customize"]'))
    const done = document.querySelector('[data-testid="sheet-done"]')
    expect(done.textContent.trim()).toBe('Done')
    await click(done)
    expect(events.save).toBe(1)
    wrapper.unmount()
    state.unmount()
  })
})

describe('labels', () => {
  const NEW = [
    'done', 'controls.info', 'controls.look', 'sectionList.label', 'sectionList.back', 'saveStatus.idle',
    'invitationLang.label', 'invitationLang.hint', 'invitationLang.mk', 'invitationLang.sq', 'invitationLang.en',
    'agendaPrivateNote', 'look.editEntry', 'look.layouts',
  ]
  const at = (messages, k) => k.split('.').reduce((o, p) => o?.[p], messages.editSection)

  it('every new label exists in mk, en and sq, translated, without i18n special characters', () => {
    for (const k of NEW) {
      for (const messages of [en, mk, sq]) {
        expect(at(messages, k), k).toBeTruthy()
        expect(at(messages, k)).not.toMatch(/[|@{}$]/)
      }
    }
    expect(mk.editSection.done).toBe('Готово')
    expect(mk.editSection.controls.look).toBe('Изглед')
    expect(mk.editSection.controls.agendaList).toBe('Програма')
    expect(mk.editSection.controls.details).toBe('Детали за настанот')
  })

  it('the texts of the removed mode, tabs and groups are gone', () => {
    for (const messages of [en, mk, sq]) {
      for (const k of ['editorMode', 'editorGroups', 'contentTab', 'layoutTab', 'advancedTab', 'save']) {
        expect(messages.editSection[k], k).toBeUndefined()
      }
      // The status names the button by what is written on it.
      expect(messages.editSection.saveStatus.localNotCreated).toContain(messages.editSection.saveToAccount)
      expect(messages.editSection.demoEdit.basicsLeft).toContain(messages.editSection.saveToAccount)
    }
  })

  it('renders the list in Macedonian', async () => {
    i18n.global.locale.value = 'mk'
    const { wrapper: state, inv } = await realEditorState('coastal-breeze')
    const { wrapper } = mountLayout(inv.editorSections.value)
    await flushPromises()
    const aside = document.querySelector('aside.edit-sidebar')
    expect(aside.textContent).toContain('Програма')
    expect(aside.textContent).toContain('Изглед')
    // Four parts; only the one with several rows has a heading.
    expect([...aside.querySelectorAll('[data-section-group]')].map((g) => g.dataset.sectionGroup)).toEqual(['basics', 'content', 'rsvp', 'look'])
    expect([...aside.querySelectorAll('h3')].map((h) => h.textContent)).toEqual(['Содржина'])
    expect(aside.querySelector('[data-testid="editor-save"]').textContent.trim()).toBe('Готово')
    wrapper.unmount()
    state.unmount()
  })
})
