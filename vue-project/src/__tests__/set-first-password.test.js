import { describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import mk from '@/i18n/locales/mk.json'

/** The mail of an account opened for somebody leads here: they set a password, they forgot none (AD-04). */

const route = vi.hoisted(() => ({ params: { lang: 'mk' }, query: {} }))
vi.mock('@/services/auth.service', () => ({ requestPasswordReset: vi.fn(), confirmPasswordReset: vi.fn() }))
vi.mock('vue-router', async () => ({ ...(await vi.importActual('vue-router')), useRoute: () => route, useRouter: () => ({ replace: vi.fn() }) }))
const Page = (await import('@/pages/auth/AuthForgotPasswordPage.vue')).default

const render = () => mount(Page, { global: { plugins: [createI18n({ legacy: false, locale: 'mk', messages: { mk } })], stubs: { RouterLink: true } } })

describe('the password page', () => {
  it('greets a new account differently from a forgotten password', () => {
    route.query = { new: '1' }
    expect(render().text()).toContain('Поставете лозинка')
    route.query = {}
    expect(render().text()).toContain('Ја заборавивте лозинката?')
  })
})
