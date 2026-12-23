import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import { createRouter, createMemoryHistory } from 'vue-router'
import { defineComponent, h, nextTick, reactive, ref } from 'vue'
import en from '@/i18n/locales/en.json'
import mk from '@/i18n/locales/mk.json'
import sq from '@/i18n/locales/sq.json'

/**
 * TD-06 §3 — the editor without the quick / advanced mode (INV-103 removed).
 *
 * Every section is in the one list; a click opens it in place of the list,
 * with at most one level more, and "Back" returns. Moving between sections
 * keeps every value; nothing about a mode is stored. The opening animation's
 * section is no longer opened by itself — "Edit entry" on the overlay opens it.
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

const i18n = createI18n({ legacy: false, locale: 'en', messages: { en, mk, sq } })

const SECTIONS = [
  { key: 'info', label: 'Info', mandatory: true, icon: '' },
  { key: 'hero', label: 'Cover photo', mandatory: true, icon: '' },
  { key: 'entry', label: 'Opening animation', icon: '' },
  { key: 'agendaList', label: 'Programme', icon: '' },
  { key: 'ourStoryImages', label: 'Story photos', switch: false, icon: '' },
  { key: 'rsvp', label: 'RSVP', mandatory: true, icon: '' },
  { key: 'look', label: 'Appearance', mandatory: true, icon: '' },
]

/**
 * A stand-in for the editor page: one reactive state, rendered in the preview
 * and edited through the section slots — like UnifiedWeddingInvitation.
 */
function mountEditor({ activeSection = null } = {}) {
  const state = reactive({ names: 'Ана & Марко', rsvpMax: 4, palette: 'Original' })
  const props = reactive({ activeSection })
  const slots = {
    default: () => h('div', { 'data-testid': 'preview', 'data-palette': state.palette }, state.names),
    'section-info': () => h('input', {
      'data-testid': 'names', value: state.names,
      onInput: (e) => { state.names = e.target.value },
    }),
    'section-rsvp': () => h('input', {
      'data-testid': 'rsvp-max', value: state.rsvpMax,
      onInput: (e) => { state.rsvpMax = Number(e.target.value) },
    }),
    'section-entry': () => h('p', { 'data-testid': 'entry-settings' }, 'entry'),
    'section-look': () => h('button', { 'data-testid': 'palette-dark', onClick: () => { state.palette = 'Dark Luxe' } }, 'Dark Luxe'),
    'section-ourStoryImages': () => h('p', { 'data-testid': 'story-images' }, 'slots'),
  }
  const layout = ref(null)
  const wrapper = mount({
    render: () => h(InvitationEditLayout, {
      ref: layout,
      editMode: true,
      sections: SECTIONS,
      activeSection: props.activeSection,
      'onSelect-section': (key) => { props.activeSection = key },
      onBack: () => { props.activeSection = null },
    }, slots),
  }, { global: { plugins: [i18n] }, attachTo: document.body })
  return { wrapper, state, props, layout }
}

const click = async (el) => { el.click(); await flushPromises() }

beforeEach(() => {
  localStorage.clear()
  desktop.value = true
  document.body.innerHTML = ''
})

describe('desktop sidebar', () => {
  it('no mode switch, no tabs, no stored mode; every section in the list', async () => {
    const { wrapper } = mountEditor()
    await flushPromises()
    expect(wrapper.find('[data-testid="editor-mode"]').exists()).toBe(false)
    expect(wrapper.find('[role="tablist"]').exists()).toBe(false)
    expect(wrapper.findAll('[data-section-trigger]').map((b) => b.attributes('data-section-trigger')))
      .toEqual(SECTIONS.map((s) => s.key))
    expect(localStorage.getItem('invitation_editor_mode_v1')).toBe(null)
    wrapper.unmount()
  })

  it('moving between sections keeps every value (info, RSVP, appearance)', async () => {
    const { wrapper, state } = mountEditor()
    await flushPromises()
    await click(document.querySelector('[data-section-trigger="info"]'))
    await wrapper.find('[data-testid="names"]').setValue('Ана & Иван')
    await click(document.querySelector('[data-testid="section-back"]'))
    await click(document.querySelector('[data-section-trigger="look"]'))
    await click(document.querySelector('[data-testid="palette-dark"]'))
    await click(document.querySelector('[data-testid="section-back"]'))
    await click(document.querySelector('[data-section-trigger="rsvp"]'))
    await wrapper.find('[data-testid="rsvp-max"]').setValue('6')
    await click(document.querySelector('[data-testid="section-back"]'))
    expect(state).toEqual({ names: 'Ана & Иван', rsvpMax: 6, palette: 'Dark Luxe' })
    const preview = wrapper.find('[data-testid="preview"]')
    expect(preview.text()).toBe('Ана & Иван')
    expect(preview.attributes('data-palette')).toBe('Dark Luxe')
    wrapper.unmount()
  })

  it('a section asked for from outside (Edit entry, a preview note) opens in the sidebar', async () => {
    const { wrapper, props, layout } = mountEditor()
    await flushPromises()
    layout.value.requestSection('entry')
    await flushPromises()
    expect(props.activeSection).toBe('entry')
    expect(wrapper.find('[data-open-section="entry"] [data-testid="entry-settings"]').exists()).toBe(true)
    wrapper.unmount()
  })
})

describe('the opening animation is not opened by itself', () => {
  it('the editor starts on the list while the overlay shows; a section open when it closes stays open', async () => {
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [{ path: '/:lang/invitations/:design', name: 'weddingInvitation', component: { render: () => null } }],
    })
    await router.push('/en/invitations/coastal-breeze?new=1&edit=true')
    let inv
    const Harness = defineComponent({
      setup() {
        inv = useWeddingInvitation(DESIGN_PRESETS['coastal-breeze'])
        return () => h('div')
      },
    })
    const w = mount(Harness, { global: { plugins: [i18n, router] } })
    await flushPromises()
    inv.showEntry.value = true
    await nextTick()
    expect(inv.activeRootSection.value).toBe(null)
    inv.selectSection('rsvp')
    inv.showEntry.value = false
    await nextTick()
    expect(inv.activeRootSection.value).toBe('rsvp')
    w.unmount()
  })
})

describe('phone sheet', () => {
  beforeEach(() => { desktop.value = false })

  it('a section opened from the sheet shows its content in the sheet, with the way back to the list', async () => {
    const { wrapper, props } = mountEditor()
    await flushPromises()
    await click(document.querySelector('[data-testid="mobile-customize"]'))
    await click(document.querySelector('[data-testid="mobile-section-list"] [data-section-trigger="ourStoryImages"]'))
    expect(props.activeSection).toBe('ourStoryImages')
    expect(document.querySelector('[data-testid="mobile-sheet-panel"] [data-testid="story-images"]')).not.toBe(null)
    await click(document.querySelector('[data-testid="mobile-sheet"] [data-testid="section-back"]'))
    expect(props.activeSection).toBe(null)
    expect(document.activeElement?.dataset.sectionTrigger).toBe('ourStoryImages')
    wrapper.unmount()
  })

  it('Edit entry opens the sheet on the entry section', async () => {
    const { wrapper, props, layout } = mountEditor()
    await flushPromises()
    expect(document.querySelector('[data-testid="mobile-sheet"]')).toBe(null)
    layout.value.requestSection('entry')
    await flushPromises()
    expect(props.activeSection).toBe('entry')
    expect(document.querySelector('[data-testid="mobile-sheet"] [data-testid="entry-settings"]')).not.toBe(null)
    wrapper.unmount()
  })

  it('values set on the phone stay after going back to the list', async () => {
    const { wrapper, state } = mountEditor()
    await flushPromises()
    await click(document.querySelector('[data-testid="mobile-customize"]'))
    await click(document.querySelector('[data-testid="mobile-section-list"] [data-section-trigger="look"]'))
    await click(document.querySelector('[data-testid="palette-dark"]'))
    await click(document.querySelector('[data-testid="mobile-sheet"] [data-testid="section-back"]'))
    expect(state.palette).toBe('Dark Luxe')
    expect(wrapper.find('[data-testid="preview"]').attributes('data-palette')).toBe('Dark Luxe')
    wrapper.unmount()
  })
})
