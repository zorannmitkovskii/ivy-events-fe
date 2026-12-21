import { afterEach, expect, it, vi } from 'vitest'
import axios from 'axios'

/**
 * A file sent through the shared client leaves as a file. With the client's
 * JSON default on it, axios turned the form into JSON, the server answered
 * "unsupported type", and no vendor could upload a photo.
 */
afterEach(() => vi.restoreAllMocks())

it('sends a form as a form, not as JSON', async () => {
  const create = vi.spyOn(axios, 'create')
  vi.resetModules()
  const { api } = await import('@/services/api')
  const sent = []
  create.mock.results.forEach(({ value }) => {
    value.defaults.adapter = async (config) => {
      sent.push(config)
      return { data: {}, status: 200, statusText: 'OK', headers: {}, config }
    }
  })

  const form = new FormData()
  form.append('file', new Blob(['x'], { type: 'image/png' }), 'x.png')
  await api.post('/vendor-portal/media', form)
  await api.post('/anything', { a: 1 })

  expect(sent[0].data).toBeInstanceOf(FormData)
  expect(String(sent[0].headers.get('Content-Type') ?? '')).not.toContain('json')
  expect(sent[1].headers.get('Content-Type')).toContain('application/json')
})
