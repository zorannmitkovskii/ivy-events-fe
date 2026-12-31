import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * What a vendor typed at signup, from the form to the portal (FD-05). It waits
 * in the browser until they are signed in, so the rules here are about whose
 * it is and that it is never lost.
 */

const auth = vi.hoisted(() => ({ refreshAccessToken: vi.fn() }))
const api = vi.hoisted(() => ({ start: vi.fn() }))
const privileges = vi.hoisted(() => ({ load: vi.fn() }))
const profile = vi.hoisted(() => ({ reset: vi.fn() }))

vi.mock('@/services/auth.service', () => auth)
vi.mock('@/services/vendorDirectory.service', () => ({ vendorApplicationService: api }))
vi.mock('@/composables/usePrivileges', () => ({ usePrivileges: () => privileges }))
vi.mock('@/composables/useVendorProfile', () => ({ useVendorProfile: () => profile }))

const { cleanPhone, isPhone, pendingVendorDraft, resumeVendorSignup, stashVendorDraft, vendorBasicsComplete } =
  await import('@/services/vendorOnboarding.service')

const BASICS = { name: 'Фото Ана', type: 'PHOTOGRAPHY', city: 'Скопје', phone: '070123456' }

function signedInAs(email) {
  const payload = btoa(JSON.stringify({ email }))
  localStorage.setItem('access_token', `h.${payload}.s`)
}

beforeEach(() => {
  vi.clearAllMocks()
  localStorage.clear()
  api.start.mockResolvedValue({})
})

describe('the vendor draft kept from signup', () => {
  it('opens the profile, takes the new role and forgets the draft', async () => {
    stashVendorDraft(BASICS, 'Ana@Foto.mk', 'mk')
    signedInAs('ana@foto.mk')

    expect(await resumeVendorSignup('mk')).toBe('/mk/vendor/home')
    expect(api.start).toHaveBeenCalledWith({ ...BASICS, lang: 'mk' })
    expect(auth.refreshAccessToken).toHaveBeenCalledOnce()
    expect(privileges.load).toHaveBeenCalledWith({ force: true })
    expect(pendingVendorDraft()).toBeNull()
  })

  it("is not used for somebody else signing in on the same computer", async () => {
    stashVendorDraft(BASICS, 'ana@foto.mk', 'mk')
    signedInAs('marko@example.com')

    expect(await resumeVendorSignup('mk')).toBeNull()
    expect(api.start).not.toHaveBeenCalled()
  })

  it('without an address counts only on the way back from Google sign-up', async () => {
    stashVendorDraft(BASICS, null, 'mk')
    signedInAs('ana@gmail.com')

    expect(await resumeVendorSignup('mk')).toBeNull()
    expect(await resumeVendorSignup('mk', { fromGoogle: true })).toBe('/mk/vendor/home')
  })

  it('asks for the rest when Google sign-up skipped the form', async () => {
    stashVendorDraft({ ...BASICS, city: '' }, null, 'mk')
    signedInAs('ana@gmail.com')

    expect(await resumeVendorSignup('mk', { fromGoogle: true })).toBe('/mk/become-vendor')
    expect(api.start).not.toHaveBeenCalled()
    expect(pendingVendorDraft()).toMatchObject({ name: 'Фото Ана', email: 'ana@gmail.com' })
  })

  it('survives a failed start, so nothing is typed twice', async () => {
    api.start.mockRejectedValue(new Error('offline'))
    stashVendorDraft(BASICS, 'ana@foto.mk', 'mk')
    signedInAs('ana@foto.mk')

    expect(await resumeVendorSignup('mk')).toBe('/mk/become-vendor?retry=1')
    expect(pendingVendorDraft()).toMatchObject(BASICS)
  })

  it('never holds the password', () => {
    stashVendorDraft({ ...BASICS, password: 'Lozinka1!' }, 'ana@foto.mk', 'mk')

    expect(JSON.stringify({ ...localStorage })).not.toContain('Lozinka1!')
  })
})

describe('what the form needs', () => {
  it('is all four fields and a phone somebody can call', () => {
    expect(vendorBasicsComplete(BASICS)).toBe(true)
    expect(vendorBasicsComplete({ ...BASICS, type: '' })).toBe(false)
    expect(vendorBasicsComplete({ ...BASICS, phone: '070' })).toBe(false)
  })
})

describe('the phone (VD-04)', () => {
  it('has one spelling and no made-up country code', () => {
    expect(cleanPhone('070 123-456')).toBe('070123456')
    expect(cleanPhone('00389 (70) 123.456')).toBe('+38970123456')
    expect(isPhone('+389 70/123 456')).toBe(true)
  })

  it.each(['12345', '070 abc 123', '070123456 / 071123456', ''])('does not take "%s"', (typed) => {
    expect(isPhone(typed)).toBe(false)
    expect(vendorBasicsComplete({ ...BASICS, phone: typed })).toBe(false)
  })
})
