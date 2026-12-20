import { describe, it, expect, vi } from 'vitest'

vi.mock('@/services/baseUrl', () => ({ baseUrl: 'https://api.ivyevents.mk', default: 'https://api.ivyevents.mk' }))

const { publicImageUrl } = await import('@/utils/publicImage')

/*
 * Production: the server gives "/public/images/…" with no host and the page read
 * it from its own origin (HTML back, letter fallbacks on every design card);
 * keys were put under /v1/api (404) with their slashes as %2F (400).
 */
describe('publicImageUrl', () => {
  it('puts a host-less proxy path on the API host', () => {
    expect(publicImageUrl('/public/images/uploads/invitation/wedding/a_b.png'))
      .toBe('https://api.ivyevents.mk/public/images/uploads/invitation/wedding/a_b.png')
  })

  it('moves a proxy URL on the site host to the API host', () => {
    expect(publicImageUrl('https://ivyevents.mk/public/images/uploads/x.png'))
      .toBe('https://api.ivyevents.mk/public/images/uploads/x.png')
  })

  it('turns a storage key into its URL, slashes kept, never under /v1/api', () => {
    const url = publicImageUrl('contributions/ev 1/photo.jpg')
    expect(url).toBe('https://api.ivyevents.mk/public/images/contributions/ev%201/photo.jpg')
    expect(url).not.toContain('/v1/api')
    expect(url).not.toContain('%2F')
  })

  it('leaves static files, other hosts, blobs and empties alone', () => {
    expect(publicImageUrl('/thumbnails/persian-wedding.svg')).toBe('/thumbnails/persian-wedding.svg')
    expect(publicImageUrl('https://cdn.example.com/a.png')).toBe('https://cdn.example.com/a.png')
    expect(publicImageUrl('blob:abc')).toBe('blob:abc')
    expect(publicImageUrl('')).toBe('')
    expect(publicImageUrl(null)).toBe('')
  })
})
