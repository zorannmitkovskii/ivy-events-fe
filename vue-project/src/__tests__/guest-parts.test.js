// @vitest-environment node
import { describe, it, expect } from 'vitest'
import { Buffer } from 'node:buffer'
import { guestParts } from '../../vite/guestParts.js'
import { GUEST_TEXTS, pickTexts } from '../../vite/guestTexts.js'
import { ANIMATED_DESIGNS, ANIMATED_INTROS } from '@/animated/catalog.js'
import { isGuestPage, isInvitationEditor, isInvitationView } from '@/utils/invitationPageKey'
import mk from '@/i18n/locales/mk.json'
import sq from '@/i18n/locales/sq.json'
import en from '@/i18n/locales/en.json'

/** What a page gets from one of the build's modules. */
async function partOf(name) {
  const plugin = guestParts()
  const code = await plugin.load.call({ addWatchFile() {} }, plugin.resolveId(`virtual:${name}`))
  return import(/* @vite-ignore */ `data:text/javascript;base64,${Buffer.from(code).toString('base64')}`)
}

describe('what a guest downloads of the catalogue', () => {
  it('put together again, the parts are the whole catalogue', async () => {
    const designs = structuredClone((await partOf('designs')).default)
    const { looks, intros } = await partOf('design-looks')
    for (const id of Object.keys(designs)) {
      expect(designs[id].variants).toBeUndefined()
      designs[id].variants = looks[id]
    }
    expect(designs).toEqual(JSON.parse(JSON.stringify(ANIMATED_DESIGNS)))
    expect(intros).toEqual(ANIMATED_INTROS)
  })
  it('one design\'s colours come alone', async () => {
    expect((await partOf('design-look/satin-bow')).default).toEqual(ANIMATED_DESIGNS['satin-bow'].variants)
  })
  it('leaves every other module to the build', () => {
    expect(guestParts().resolveId('virtual:other')).toBeNull()
    expect(guestParts().resolveId('vue')).toBeNull()
  })
})

describe('what a guest downloads of the texts', () => {
  it.each([['mk', mk], ['sq', sq], ['en', en]])('every listed text exists in %s, unchanged', async (lang, all) => {
    const picked = (await partOf(`guest-texts/${lang}`)).default
    for (const key of GUEST_TEXTS) {
      const at = (texts) => key.split('.').reduce((o, k) => o?.[k], texts)
      expect(at(picked), key).toBeDefined()
      expect(at(picked), key).toEqual(at(all))
    }
    expect(JSON.stringify(picked).length).toBeLessThan(JSON.stringify(all).length / 5)
  })
  it('skips what a language does not have', () => {
    expect(pickTexts({ a: { b: 1, c: 2 } }, ['a.b', 'a.x', 'z', 'z.y'])).toEqual({ a: { b: 1 } })
  })
})

describe('which pages are a guest\'s', () => {
  const invitation = (query = {}) => ({ name: 'weddingInvitation', params: { design: 'satin-bow' }, query })
  it('an invitation is, its editor and the preview from it are not', () => {
    expect(isInvitationView(invitation({ eventId: '1' }))).toBe(true)
    expect(isInvitationView(invitation({ preview: '1', embed: '1' }))).toBe(true)
    for (const query of [{ edit: 'true' }, { preview: '1' }]) {
      expect(isInvitationEditor(invitation(query))).toBe(true)
      expect(isInvitationView(invitation(query))).toBe(false)
    }
    expect(isInvitationView({ name: 'dashboard' })).toBe(false)
  })
  it('the front door of an event\'s own address is too; the home page only there', () => {
    expect(isGuestPage({ name: 'event.site' })).toBe(true)
    expect(isGuestPage({ name: 'home' })).toBe(false)
    expect(isGuestPage({ name: 'home' }, { onOwnAddress: true })).toBe(true)
  })
})
