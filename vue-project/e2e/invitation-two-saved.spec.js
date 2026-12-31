import { test, expect } from '@playwright/test'
import { signIn } from './support/session.js'
import { openInfo } from './support/editor.js'

/** US-06: what was typed is there when the draft is opened again, and one invitation never writes into another. */
const FIRST = '55555555-5555-5555-5555-555555555551'
const SECOND = '55555555-5555-5555-5555-555555555552'

test.use({ viewport: { width: 1400, height: 900 } })

/** A server that keeps what it is sent, per event. */
function server() {
  const kept = {
    [FIRST]: { design: 'coastal-breeze', brideName: 'Ана', groomName: 'Марко', date: '2099-06-12', time: '17:30' },
    [SECOND]: { design: 'modern-collage', brideName: 'Ива', groomName: 'Петар', date: '2099-09-05', time: '18:00' },
  }
  const state = { kept, puts: [], posts: 0, broken: false }
  state.serve = async (page) => {
    await page.addInitScript(() => localStorage.setItem('cookie_consent', 'rejected'))
    await page.route('**/v1/api/**', async (route) => {
      const request = route.request()
      const path = new URL(request.url()).pathname
      const answer = (data, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify({ success: status < 400, data }) })
      if (path.endsWith('/events/full') && request.method() === 'POST') state.posts++
      const id = path.match(/\/events\/full\/([^/]+)$/)?.[1]
      if (id && request.method() === 'PUT') {
        if (state.broken) return answer({ errorCode: 'INTERNAL' }, 500)
        const body = request.postDataBuffer().toString('utf8')
        const sent = JSON.parse(body.slice(body.indexOf('{'), body.lastIndexOf('}') + 1))
        state.puts.push(id)
        Object.assign(kept[id], { brideName: sent.brideName, groomName: sent.groomName, date: sent.date, time: sent.time, design: sent.invitationName })
        return answer({ event: { id }, eventDetails: [], agendas: [], ourStories: [] })
      }
      return answer(null)
    })
    await page.route('**/public/invitation-page/**', (route) => {
      const one = kept[route.request().url().includes(SECOND) ? SECOND : FIRST]
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({
        event: { coupleNames: { bride: one.brideName, groom: one.groomName }, eventCategory: 'WEDDING', status: 'DRAFT', timezone: 'Europe/Skopje', startDate: Date.parse(`${one.date}T${one.time.slice(0, 5)}:00+02:00`) },
        agenda: [], ourStory: [], weddingDetails: [], ourStoryImages: [], collageImages: [],
      }) })
    })
    await signIn(page, { userId: '33333333-3333-3333-3333-333333333333', eventId: FIRST, lang: 'en', roles: ['USER'] })
  }
  return state
}

const field = (page, name) => page.locator(`aside.edit-sidebar [data-info-field="${name}"]`)
const status = (page) => page.getByTestId('save-status').first()
const open = async (page, design, id) => {
  await page.goto(`/en/invitations/${design}?edit=true&eventId=${id}`)
  await openInfo(page)
}

test('two invitations open at once each keep their own design, names and date', async ({ context }) => {
  const state = server()
  const [one, two] = [await context.newPage(), await context.newPage()]
  await state.serve(one)
  await state.serve(two)
  await open(one, 'coastal-breeze', FIRST)
  await open(two, 'modern-collage', SECOND)

  await field(one, 'brideName').fill('Елена')
  await field(one, 'date').fill('2099-07-20')
  await expect(status(one)).toHaveAttribute('data-status', 'synced')
  await field(two, 'groomName').fill('Лука')
  await expect(status(two)).toHaveAttribute('data-status', 'synced')

  expect(state.kept[FIRST]).toMatchObject({ design: 'coastal-breeze', brideName: 'Елена', groomName: 'Марко', date: '2099-07-20' })
  expect(state.kept[SECOND]).toMatchObject({ design: 'modern-collage', brideName: 'Ива', groomName: 'Лука', date: '2099-09-05' })
  expect(state.posts).toBe(0)

  await open(one, 'coastal-breeze', FIRST)
  await expect(field(one, 'brideName')).toHaveValue('Елена')
  await expect(field(one, 'date')).toHaveValue('2099-07-20')
  await open(two, 'modern-collage', SECOND)
  await expect(field(two, 'brideName')).toHaveValue('Ива')
  await expect(field(two, 'groomName')).toHaveValue('Лука')
})

test('a save that failed says so, is offered only on its own invitation, and is sent once', async ({ page }) => {
  const state = server()
  await state.serve(page)
  await open(page, 'coastal-breeze', FIRST)
  state.broken = true
  await field(page, 'brideName').fill('Елена')
  await expect(status(page)).toHaveAttribute('data-status', 'error')
  await expect(status(page)).not.toContainText('Saved to your account')
  expect(state.kept[FIRST].brideName).toBe('Ана')

  state.broken = false
  page.on('dialog', (dialog) => dialog.accept())
  await open(page, 'modern-collage', SECOND)
  await expect(field(page, 'brideName')).toHaveValue('Ива')
  await page.waitForTimeout(2000)
  expect(state.puts).toEqual([])

  await page.goto(`/en/invitations/coastal-breeze?edit=true&eventId=${FIRST}`)
  await page.getByTestId('save-status-retry').first().click()
  await expect(status(page)).toHaveAttribute('data-status', 'synced')
  expect(state.puts).toEqual([FIRST])
  expect(state.posts).toBe(0)
  expect(state.kept[FIRST].brideName).toBe('Елена')
  expect(state.kept[SECOND].brideName).toBe('Ива')
})
