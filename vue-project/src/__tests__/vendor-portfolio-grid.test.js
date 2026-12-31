import { describe, it, expect, vi, beforeEach } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import en from '@/i18n/locales/en.json'

/**
 * The supplier's portfolio, as a grid (IVY-702).
 *
 * <p>Two things are asserted here, and the first is the reason the second was
 * ever worth writing. The vendor-portal endpoints answer with a bare list
 * while the rest of the API wraps everything in `ApiResponse`; the page used
 * to destructure `{ data }` off that list, which is `undefined`, and then
 * `!items.length` threw on every render. A grid that cannot show a picture is
 * not a grid, so the shape comes first.
 */

const media = vi.hoisted(() => ({ rows: [], upload: vi.fn(), list: null }))

// A real ref, not a lookalike: the template reads `profile.instagramUrl` and
// relies on Vue unwrapping it. A plain `{ value }` passes the computed, which
// dereferences by hand, and silently fails the template — which is precisely
// the difference this file exists to catch.
const held = vi.hoisted(() => ({ profile: null }))

vi.mock('@/services/vendorPortal.service', () => ({
  vendorPortalService: {
    // Bare array — exactly what the server sends, no envelope.
    listMedia: () => (media.list ? media.list() : Promise.resolve(media.rows)),
    uploadMedia: media.upload,
    addMediaLink: vi.fn(),
    deleteMedia: vi.fn(() => Promise.resolve()),
  },
}))

vi.mock('@/composables/useVendorProfile', async () => {
  const { ref } = await import('vue')
  held.profile = ref(null)
  return {
    useVendorProfile: () => ({ profile: held.profile, load: () => Promise.resolve() }),
  }
})

vi.mock('@/components/ui/PageHeader.vue', () => ({
  default: { props: ['title', 'subtitle'], template: '<header />' },
}))

const VendorPortfolioPage = (
  await import('@/pages/vendorDashboard/VendorPortfolioPage.vue')
).default

const i18n = createI18n({ legacy: false, locale: 'en', messages: { en } })

function render() {
  return mount(VendorPortfolioPage, { global: { plugins: [i18n] } })
}

/** onMounted awaits two promises before the grid exists. */
async function settle(wrapper) {
  await Promise.resolve()
  await Promise.resolve()
  await wrapper.vm.$nextTick()
}

beforeEach(() => {
  media.rows = []
  media.list = null
  media.upload.mockReset()
  held.profile.value = { capabilities: ["GALLERY"], instagramUrl: null }
})

describe('the grid survives the shape the server actually sends', () => {
  it('renders a tile per item when the list arrives unwrapped', async () => {
    media.rows = [
      { id: '1', kind: 'IMAGE', url: '/a.jpg', title: 'Ceremony' },
      { id: '2', kind: 'IMAGE', url: '/b.jpg', title: 'First dance' },
      { id: '3', kind: 'VIDEO', url: 'https://youtu.be/x', title: 'Showreel' },
    ]

    const wrapper = render()
    await settle(wrapper)

    expect(wrapper.findAll('.grid .cell')).toHaveLength(3)
  })

  it('shows the empty state rather than throwing on an empty list', async () => {
    const wrapper = render()
    await settle(wrapper)

    expect(wrapper.find('.empty').exists()).toBe(true)
    expect(wrapper.find('.grid').exists()).toBe(false)
  })
})

describe('the Instagram handle', () => {
  it('reads the handle off the profile URL the vendor already gave', async () => {
    held.profile.value = {
      capabilities: ['GALLERY'],
      instagramUrl: 'https://www.instagram.com/studio.lumiere/?hl=mk',
    }

    const wrapper = render()
    await settle(wrapper)

    expect(wrapper.find('.ig-handle').text()).toBe('@studio.lumiere')
    expect(wrapper.find('.ig-link').attributes('href'))
      .toBe('https://www.instagram.com/studio.lumiere/?hl=mk')
  })

  it('offers nothing at all when the vendor has given no profile', async () => {
    const wrapper = render()
    await settle(wrapper)

    expect(wrapper.find('.ig-link').exists()).toBe(false)
  })
})

describe('the lightbox', () => {
  it('opens on the tile that was clicked and walks the grid from there', async () => {
    media.rows = [
      { id: '1', kind: 'IMAGE', url: '/a.jpg', title: 'One' },
      { id: '2', kind: 'IMAGE', url: '/b.jpg', title: 'Two' },
    ]

    const wrapper = render()
    await settle(wrapper)

    await wrapper.findAll('.cell-open')[1].trigger('click')
    expect(wrapper.find('.lb-figure img').attributes('src')).toBe('/b.jpg')

    // Wrapping is the point: a grid has no last tile once you are inside it.
    await wrapper.find('.lb-nav.next').trigger('click')
    expect(wrapper.find('.lb-figure img').attributes('src')).toBe('/a.jpg')
  })
})

describe('uploading over a connection that drops', () => {
  const photo = (name) => new File(['x'], name, { type: 'image/jpeg' })
  const store = (file, title) => { media.rows = [...media.rows, { id: `m-${media.rows.length + 1}`, kind: 'IMAGE', url: '/p.jpg', title }] }

  async function pick(wrapper, ...files) {
    await wrapper.get('[data-testid="media-rights"]').setValue(true)
    const input = wrapper.get('input[type="file"]')
    Object.defineProperty(input.element, 'files', { value: files, configurable: true })
    await input.trigger('change')
    await flushPromises()
  }

  it('says what did not arrive and sends only that again', async () => {
    media.upload.mockImplementationOnce(async (f, t) => store(f, t)).mockRejectedValueOnce(new Error('down')).mockImplementation(async (f, t) => store(f, t))
    const wrapper = render()
    await flushPromises()
    await pick(wrapper, photo('one.jpg'), photo('two.jpg'))

    expect(wrapper.findAll('.grid .cell')).toHaveLength(1)
    expect(wrapper.get('[role="alert"]').text()).not.toBe('')
    const retry = wrapper.get('[data-testid="upload-retry"]')
    expect(retry.text()).toContain('two.jpg')
    expect(retry.text()).not.toContain('one.jpg')

    await retry.get('button').trigger('click')
    await flushPromises()
    expect(media.rows.map((row) => row.title)).toEqual(['one', 'two'])
    expect(wrapper.find('[data-testid="upload-retry"]').exists()).toBe(false)
    expect(wrapper.find('[role="alert"]').exists()).toBe(false)
  })

  it('does not send a picture again when only the answer was lost', async () => {
    media.upload.mockImplementationOnce(async (f, t) => { store(f, t); throw new Error('lost') })
    const wrapper = render()
    await flushPromises()
    await pick(wrapper, photo('one.jpg'))
    expect(wrapper.find('[data-testid="upload-retry"]').exists()).toBe(false)
    expect(wrapper.findAll('.grid .cell')).toHaveLength(1)
  })

  it('sends nothing without the word that it may be shown, nor what is not a picture (VD-08)', async () => {
    media.upload.mockImplementation(async (f, t) => store(f, t))
    const wrapper = render()
    await flushPromises()
    expect(wrapper.get('input[type="file"]').attributes('disabled')).toBeDefined()
    await pick(wrapper, photo('one.jpg'), new File(['x'], 'list.pdf', { type: 'application/pdf' }))
    expect(media.upload).toHaveBeenCalledTimes(1)
    expect(media.upload.mock.calls[0][2]).toBe(true)
    expect(wrapper.get('[role="alert"]').text()).toContain('list.pdf')
  })

  it('does not call a portfolio it could not read empty', async () => {
    media.list = () => Promise.reject(new Error('down'))
    const wrapper = render()
    await flushPromises()
    expect(wrapper.find('[data-testid="portfolio-unread"]').exists()).toBe(true)
    expect(wrapper.text()).not.toContain(en.vendorPortal.portfolioEmpty)
  })
})
