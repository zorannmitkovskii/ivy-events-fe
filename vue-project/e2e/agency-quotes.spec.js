/* global process */
import { test, expect } from '@playwright/test'
import { signIn } from './support/session.js'

/** Asking own vendors for quotes: what is shared comes first, answers are compared, a favourite books nothing (AG-85). */
const EVENT = '8924484d-ff82-43f2-b8e2-405813312db9'
const VENDORS = [{ id: 'v1', name: 'Кетеринг Вкус', email: 'vkus@example.com' }, { id: 'v2', name: 'Кетеринг Сонце', email: null }, { id: 'v3', name: 'Стар кетеринг', archived: true }]
const shot = async (page, name) => { if (process.env.SHOTS) { await page.waitForTimeout(400); await page.screenshot({ path: `${process.env.SHOTS}/${name}.png`, fullPage: true }) } }

for (const width of [1280, 375]) {
  test(`asked, answered and compared (${width})`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    const state = { requests: [], sent: [], writes: [] }
    await page.addInitScript(() => { localStorage.setItem('cookie_consent', 'declined'); localStorage.setItem('cookie_consent_version', '2') })
    await page.route('**/v1/api/**', (route) => {
      const request = route.request()
      const url = new URL(request.url()).pathname.replace('/v1/api', '')
      const method = request.method()
      const json = (body) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) })
      const ok = (data) => json({ success: true, data })
      const quotes = `/events/${EVENT}/agency-quotes`
      if (method !== 'GET') state.writes.push(`${method} ${url}`)
      if (url === '/agency/vendors') return ok(VENDORS)
      if (url === `${quotes}/preview`) {
        const ask = request.postDataJSON()
        return ok({ subject: `Агенција бара понуда: ${ask.service}`, intro: 'Агенцијата ве моли за понуда.', details: [{ label: 'Услуга', value: ask.service }, { label: 'Број на гости', value: String(ask.guests) }],
          message: ask.message, reply: 'Одговорот испратете го на a@example.com.', recipients: VENDORS.filter((one) => ask.vendorIds.includes(one.id)) })
      }
      if (url === quotes && method === 'POST') {
        const ask = request.postDataJSON()
        state.sent.push(ask)
        state.requests = [{ ...ask, quotes: VENDORS.filter((one) => ask.vendorIds.includes(one.id)).map((one) => ({ id: `q-${one.id}`, vendorName: one.name, answer: null, favourite: false })) }]
      }
      const one = url.match(/\/quotes\/(q-v\d)(\/favourite)?$/)
      if (one) {
        const quote = state.requests[0].quotes.find((row) => row.id === one[1])
        if (one[2]) for (const row of state.requests[0].quotes) row.favourite = row === quote && request.postDataJSON().on
        else Object.assign(quote, request.postDataJSON(), { expired: request.postDataJSON().validUntil < '2026-12-31' && !!request.postDataJSON().validUntil })
      }
      if (url.startsWith(quotes)) return ok(state.requests)
      if (url.endsWith('/agency-services') && method === 'POST') state.agreed = request.postDataJSON()
      if (url === `/events/${EVENT}`) return json({ id: EVENT, name: 'Ана & Марко', status: 'ACTIVE', categoryType: 'WEDDING', date: '2099-06-12', location: { name: 'Хотел Парк' } })
      return ok(url === '/public/vendors' ? { content: [], totalElements: 0 } : [])
    })
    await signIn(page, { userId: '11111111-1111-1111-1111-111111111111', eventId: EVENT, roles: ['AGENCY', 'USER'], packages: ['INV_PREMIUM'] })
    await page.goto('/mk/dashboard/events/quotes')

    await page.getByTestId('quotes-ask').click()
    const dialog = page.locator('.ivy-modal')
    await expect(dialog.locator('#ask-place')).toHaveValue('Хотел Парк')
    await expect(dialog.getByText('Стар кетеринг')).toHaveCount(0)
    await dialog.getByRole('button', { name: 'Прегледај' }).click()
    await expect(dialog.getByRole('alert')).toBeVisible()
    await dialog.locator('#ask-service').fill('Вечера со послужување')
    await dialog.locator('#ask-guests').fill('120')
    for (const vendor of ['Вкус', 'Сонце']) await dialog.locator('.vendor', { hasText: vendor }).click()
    await shot(page, `quote-form-${width}`)
    await dialog.getByRole('button', { name: 'Прегледај' }).click()
    const preview = dialog.getByTestId('quote-preview')
    await expect(preview).toContainText('vkus@example.com')
    await expect(preview).not.toContainText('Ана & Марко')
    expect(state.sent, 'nothing leaves before the preview').toHaveLength(0)
    await shot(page, `quote-preview-${width}`)
    await dialog.getByTestId('quote-send').dblclick()
    await expect(page.getByTestId('quote-row')).toHaveCount(2)
    expect(state.sent.length).toBe(1)
    expect(state.sent[0]).toMatchObject({ guests: 120, eventDate: '2099-06-12', vendorIds: ['v1', 'v2'] })

    const first = page.getByTestId('quote-row').filter({ hasText: 'Вкус' })
    await expect(first).toContainText('Чека одговор')
    await first.getByRole('button', { name: 'Одговор од' }).click()
    await dialog.locator('#answer-price').fill('144000')
    await dialog.locator('#answer-includes').fill('Мени со три јадења\nПослужување')
    await dialog.getByRole('button', { name: 'Зачувај' }).click()
    await expect(first).toContainText('144.000')
    await first.getByRole('button', { name: 'Избери како фаворит' }).click()
    await expect(first).toContainText('Фаворит')
    await expect(page.getByTestId('quote-request')).toContainText('Ништо не е резервирано')
    expect(state.writes.filter((write) => write.includes('agency-services') || write.includes('booking'))).toEqual([])

    await first.getByRole('button', { name: 'Договори' }).click()
    await page.getByTestId('confirm-ok').click()
    await expect.poll(() => state.agreed).toEqual({ quoteId: 'q-v1' })

    await page.getByTestId('quote-row').filter({ hasText: 'Сонце' }).getByRole('button', { name: 'Одговор од' }).click()
    await dialog.locator('#answer-kind').selectOption('DECLINED')
    await dialog.getByRole('button', { name: 'Зачувај' }).click()
    await expect(page.getByTestId('quote-row').filter({ hasText: 'Сонце' })).toContainText('Одби')
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
    await shot(page, `quotes-${width}`)
  })
}
