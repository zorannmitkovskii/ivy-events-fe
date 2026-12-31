/* global process */
/* global Buffer */
import { test, expect } from '@playwright/test'
import { signIn } from './support/session.js'

/** The team's notes and documents on a task, from the agency's task list (AG-66). */

const OWNER = '11111111-1111-1111-1111-111111111111'
const ANA = { id: '22222222-2222-2222-2222-222222222222', name: 'Ана Петрова' }
const TASK = { id: 't-1', eventId: 'e-1', eventName: 'Марија & Филип', title: 'Потврди кетеринг', status: 'PENDING', dueAt: '2099-01-01T12:00:00', overdue: false, sortOrder: 1, assignee: { id: OWNER, name: 'Зоран' } }

for (const width of [360, 1280]) {
  test(`a note names a member, is changed, and a file is kept and opened (${width})`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    const sent = []
    const notes = { comments: [], files: [], team: [ANA] }
    await page.route('**/v1/api/**', async (route) => {
      const request = route.request()
      const path = new URL(request.url()).pathname.replace('/v1/api', '')
      const wrapped = (data) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, message: null, data }) })
      if (path === '/analytics/agency/tasks') return wrapped({ viewer: 'OWNER', tasks: [TASK], team: [ANA], events: [{ eventId: 'e-1', name: TASK.eventName }] })
      if (path === '/me/privileges') return wrapped([{ type: 'AGENCY', owner: true, privileges: ['agency:dashboard', 'agency:events', 'agency:tasks'] }])
      if (path === '/tasks/t-1') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ...TASK, dueDate: '2099-01-01', type: 'TASK' }) })
      if (path.startsWith('/events/e-1/tasks/t-1/notes')) {
        const method = request.method()
        if (path.endsWith('/files/f-1') && method === 'GET') return route.fulfill({ status: 200, contentType: 'application/octet-stream', body: 'pdf' })
        if (method !== 'GET') sent.push(`${method} ${path.split('/notes')[1]}`)
        if (path.endsWith('/files')) notes.files = [{ id: 'f-1', name: 'Договор.pdf', size: 2048, addedBy: 'Зоран', at: '2026-12-31T10:00:00Z', mayDelete: true }]
        else if (method === 'POST' || method === 'PUT') {
          const body = request.postDataJSON()
          notes.comments = [{ id: 'c-1', author: 'Зоран', body: body.body, mentions: body.mentions.map(() => ANA), at: '2026-12-31T10:00:00Z', editedAt: method === 'PUT' ? '2026-12-31T10:05:00Z' : null, mine: true, mayDelete: true }]
        }
        return wrapped(notes)
      }
      return wrapped(null)
    })
    await signIn(page, { userId: OWNER, eventId: 'none', lang: 'mk', roles: ['AGENCY', 'USER'] })
    await page.addInitScript(() => {
      localStorage.setItem('cookie_consent', 'declined')
      localStorage.setItem('cookie_consent_version', '2')
    })
    await page.goto('/mk/agency/tasks')
    await page.getByRole('button', { name: 'Потврди кетеринг' }).first().click()

    const box = page.getByTestId('task-notes')
    await expect(box).toBeVisible()
    await page.getByTestId('comment-body').fill('Провери ја цената')
    await box.getByLabel('Ана Петрова').check()
    await page.getByTestId('comment-save').click()
    await expect(page.getByTestId('task-comment')).toContainText('Спомнати: Ана Петрова')
    await expect(page.getByTestId('comment-body')).toHaveValue('')

    await page.getByTestId('comment-edit').click()
    await page.getByTestId('comment-body').fill('Провери ја цената до петок')
    await page.getByTestId('comment-save').click()
    await expect(page.getByTestId('task-comment')).toContainText('изменет')

    await page.getByTestId('file-add').setInputFiles({ name: 'Договор.pdf', mimeType: 'application/pdf', buffer: Buffer.from('x') })
    const download = page.waitForEvent('download')
    await page.getByTestId('file-open').click()
    expect((await download).suggestedFilename()).toBe('Договор.pdf')
    expect(sent).toEqual(['POST ', 'PUT /c-1', 'POST /files'])
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
    await box.scrollIntoViewIfNeeded()
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/notes-${width}.png` })
  })
}
