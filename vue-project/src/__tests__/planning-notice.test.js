import { afterEach, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import mk from '@/i18n/locales/mk.json'
import PlanningNotice from '@/components/dashboard/packages/PlanningNotice.vue'
import { setEventPackages } from '@/store/eventPackages.store'

const show = (props) => mount(PlanningNotice, {
  props,
  global: { plugins: [createI18n({ legacy: false, locale: 'mk', messages: { mk } })], stubs: { RouterLink: { template: '<a><slot /></a>' } } },
})
afterEach(() => setEventPackages('', undefined))

it('explains the lock only when the server says the package has no planning', () => {
  setEventPackages('e-1', ['INV_BASIC'], { hasPlanning: false })
  expect(show().text()).toContain(mk.packages.planning.body)
  setEventPackages('e-1', ['INV_PRO'], { hasPlanning: true })
  expect(show().text()).toBe('')
  // Not known: nothing is claimed.
  setEventPackages('e-1', null)
  expect(show().text()).toBe('')
})

it('asks about budget and tasks apart from tables: a wedding Pro has only the tables', () => {
  setEventPackages('e-1', ['INV_PRO'], { hasPlanning: true, hasManagement: false })
  expect(show().text()).toBe('')
  expect(show({ management: true }).text()).toContain(mk.packages.planning.body)
})
