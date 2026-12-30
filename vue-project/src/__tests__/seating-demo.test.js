import { describe, it, expect, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import mk from '@/i18n/locales/mk.json'
import en from '@/i18n/locales/en.json'
import sq from '@/i18n/locales/sq.json'
import GuestDemo from '@/components/landingPage/GuestDemo.vue'
import { exampleCsv } from '@/utils/seatingExample'

const route = vi.hoisted(() => ({ query: { demo: 'seating' } }))
vi.mock('vue-router', () => ({ useRoute: () => route }))

const render = () => mount(GuestDemo, {
  global: { plugins: [createI18n({ legacy: false, locale: 'mk', messages: { mk } })] },
})
const names = (w, id) => w.findAll(`[data-testid="${id}"] .people button`).map((b) => b.text())

describe('the seating to try, from the guide (R30-05)', () => {
  it('opens on the tables with the invitation still closed, five seated and Petar waiting', () => {
    const w = render()
    expect(w.find('[data-testid=demo-seal]').exists()).toBe(true)
    expect(names(w, 'demo-table-1')).toHaveLength(3)
    expect(names(w, 'demo-table-2')).toHaveLength(2)
    expect(names(w, 'demo-unseated')).toEqual(['Петар Тест'])
  })

  it('has three at each table after Petar is moved, and starts over', async () => {
    const w = render()
    await w.get('[data-testid=demo-unseated] .people button').trigger('click')
    expect(w.get('[data-testid=demo-target]').element.value).toBe('Маса 2')
    await w.get('.move').trigger('submit')
    expect(names(w, 'demo-table-1')).toHaveLength(3)
    expect(names(w, 'demo-table-2')).toHaveLength(3)
    expect(w.get('[data-testid=demo-said]').text()).toBe('Петар Тест седи на: Маса 2.')
    await w.get('[data-testid=demo-seating-reset]').trigger('click')
    expect(names(w, 'demo-unseated')).toEqual(['Петар Тест'])
  })

  it('opens on the answers for everybody else', () => {
    route.query = {}
    expect(render().find('[data-testid=seating-demo]').exists()).toBe(false)
  })

  it.each([['mk', mk], ['en', en], ['sq', sq]])('writes six rows the import reads, in %s', (lang, messages) => {
    const { head, rows } = messages.seatingGuide.example
    // GuestImportColumn.java, in the page's language.
    expect(head).toEqual({ mk: ['Име и презиме', 'Маса', 'Домаќинство'], en: ['Full name', 'Table', 'Household'], sq: ['Emri dhe mbiemri', 'Tavolina', 'Familja'] }[lang])
    const lines = exampleCsv(head, rows).trimEnd().split('\r\n')
    expect(lines).toHaveLength(7)
    expect(lines[0]).toBe(`\uFEFF${head.join(',')}`)
    expect(lines.join()).not.toMatch(/@|\d{5}/)
  })
})
