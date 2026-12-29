import { test, expect } from '@playwright/test'
import { signIn } from './support/session.js'

/** The link the couple gives to everybody: from the panel, to the guest's page, to the server. */
const EVENT_ID = '8924484d-ff82-43f2-b8e2-405813312db9'
const TOKEN = 'AbCdEf0123456789_-xyzQ'

async function answer(page, answers) {
  await page.route('**/v1/api/**', (route) => {
    const path = new URL(route.request().url()).pathname
    if (path.endsWith('/events/workspace')) return route.fulfill({ json: [] })
    const key = Object.keys(answers).find((each) => path.endsWith(each))
    const data = key ? answers[key](route.request()) : null
    return route.fulfill({ json: { success: true, data } })
  })
  await page.addInitScript(() => {
    localStorage.setItem('cookie_consent', 'declined')
    localStorage.setItem('cookie_consent_version', '2')
  })
}

for (const width of [1366, 390]) {
  test(`the song link is in the panel while music is on, and opens a form that sends at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 })
    let enabledTypes = []
    let sent = ''
    await answer(page, {
      '/public/contributions': (request) => { sent = request.postData(); return { id: 'c1' } },
      '/contributions/settings': (request) => {
        if (request.method() === 'PUT') enabledTypes = request.postDataJSON().enabledTypes
        return { enabledTypes, songLinkToken: enabledTypes.length ? TOKEN : null }
      },
      '/contributions': () => [],
    })
    await signIn(page, { userId: '11111111-1111-1111-1111-111111111111', eventId: EVENT_ID, roles: ['USER'] })
    await page.goto('/mk/dashboard/events/contributions')
    const music = page.getByRole('checkbox', { name: 'Музика' })
    const card = page.getByTestId('song-link')
    await expect(music).toBeVisible()
    await expect(card).toHaveCount(0)

    await music.check()
    await expect(card.locator('canvas')).toBeVisible()
    const url = (await card.locator('.url-text').textContent()).trim()
    expect(url).toContain(`/mk/contribute?event=${EVENT_ID}&t=${TOKEN}&for=songs`)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)

    await page.getByRole('checkbox', { name: 'Фотографија' }).check()
    await page.goto(url)
    await expect(page.getByRole('heading', { name: 'Која песна сакате да ја слушнете?' })).toBeVisible()
    // Songs only, though the couple takes photos from personal links as well.
    await expect(page.getByRole('button', { name: 'Фотографија' })).toHaveCount(0)
    await page.getByLabel('Песна и изведувач').fill('Јовано, Јованке · Леб и сол')
    await page.getByRole('button', { name: 'Испрати', exact: true }).click()
    await expect(page.getByRole('heading', { name: 'Пристигна' })).toBeVisible()
    expect(sent).toContain(TOKEN)
    expect(sent).toContain('MUSIC_REQUEST')
  })
}
