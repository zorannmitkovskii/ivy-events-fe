/* global process, Buffer */
import { test, expect } from '@playwright/test'
import { signIn } from './support/session.js'

/** Ivy's invoices to firms: the rules, the register and one made elsewhere (AG-21, AG-22). */

const shot = async (page, name) => process.env.SHOTS && page.screenshot({ path: `${process.env.SHOTS}/${name}.png`, fullPage: true })

for (const width of [1280, 375]) {
  test(`the administrator sets the rules and attaches an invoice (${width})`, async ({ page }) => {
    const sent = []
    const made = { id: 'd-1', kind: 'INVOICE', number: '27-001', buyer: 'Бршлен ДООЕЛ', amount: 1990, currency: 'MKD', issuedOn: '2027-01-01', hasPdf: true, uploaded: true, paymentReference: 'aa11', invoiceNumber: null }
    await page.setViewportSize({ width, height: 900 })
    await page.addInitScript(() => localStorage.setItem('cookie_consent', 'rejected'))
    await page.route('**/v1/api/**', (route) => {
      const request = route.request()
      const ask = `${request.method()} ${new URL(request.url()).pathname.split('/v1/api')[1]}`
      const data = {
        'GET /admin/documents/rules': { active: false, prefix: '', nextNumber: 1, year: null, vatPayer: false, vatNumber: null, vatRate: 18 },
        'PUT /admin/documents/rules': { active: true, prefix: 'IVY-', nextNumber: 1, year: null, vatPayer: false, vatNumber: null, vatRate: 18 },
        'GET /admin/documents': { issued: [], missing: [{ paymentId: 'p-1', reference: 'aa11', buyer: 'Бршлен ДООЕЛ', amount: 1990, currency: 'MKD' }] },
        'POST /admin/documents': { issued: [made], missing: [] },
      }[ask]
      if (request.method() !== 'GET') sent.push([ask, request.postData()])
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, data: data ?? null }) })
    })
    await signIn(page, { userId: '11111111-1111-1111-1111-111111111111', roles: ['ADMIN'] })
    await page.goto('/mk/admin/packages')
    await page.getByTestId('tab-billingAccount').click()
    await page.getByTestId('rules-active').check()
    await page.getByTestId('rules-prefix').fill('IVY-')
    await expect(page.getByTestId('rules-example')).toContainText(`IVY-1/${new Date().getFullYear()}`)
    await shot(page, `rules-${width}`)
    await page.getByTestId('invoice-rules').getByRole('button').click()
    await expect(page.getByTestId('invoice-rules').getByRole('status')).toBeVisible()

    await page.getByTestId('tab-documents').click()
    await expect(page.getByTestId('missing-documents')).toContainText('Бршлен ДООЕЛ')
    await page.getByTestId('document-upload').click()
    await page.getByTestId('document-reference').fill('aa11')
    await page.getByTestId('document-number').fill('27-001')
    await page.getByTestId('document-day').fill('2027-01-01')
    await page.getByTestId('document-file').setInputFiles({ name: 'f.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.7') })
    await page.getByTestId('document-save').click()
    await expect(page.getByTestId('issued-documents')).toContainText('27-001')
    await shot(page, `documents-${width}`)
    expect(sent[0][1]).toContain('IVY-')
    expect(sent[1][1]).toContain('27-001')
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
  })
}
