import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import { ref } from 'vue'
import mk from '@/i18n/locales/mk.json'
import EventCalendarPage from '@/pages/dashboard/EventCalendarPage.vue'
import MoodboardPage from '@/pages/dashboard/MoodboardPage.vue'
import PlaylistPanel from '@/components/dashboard/planning/PlaylistPanel.vue'
import { dayKey, monthGrid } from '@/utils/monthGrid'
import { songsOf } from '@/utils/playlistFile'

/** The calendar, the inspiration board and the playlist of the largest wedding package. */

const { calendar, board, playlist, push } = vi.hoisted(() => ({
  calendar: { list: vi.fn(), add: vi.fn(), change: vi.fn(), remove: vi.fn() },
  board: { list: vi.fn(), add: vi.fn(), addImage: vi.fn(), change: vi.fn(), remove: vi.fn() },
  playlist: { get: vi.fn(), save: vi.fn() },
  push: vi.fn(),
}))
vi.mock('@/services/planning.service', () => ({
  eventCalendarService: calendar, moodboardService: board, playlistService: playlist,
}))
vi.mock('@/composables/useAuthUser', () => ({ useAuthUser: () => ({ eventId: ref('e-1') }) }))
vi.mock('@/composables/useConfirm', () => ({ confirmDialog: () => Promise.resolve(true) }))
vi.mock('vue-router', async () => ({ ...(await vi.importActual('vue-router')), useRouter: () => ({ push }) }))

const i18n = createI18n({ legacy: false, locale: 'mk', messages: { mk } })
async function render(page, props) {
  const wrapper = mount(page, {
    props,
    global: { plugins: [i18n], stubs: { PlanningNotice: true, teleport: true, RouterLink: true } },
  })
  await flushPromises()
  return wrapper
}
const today = dayKey(new Date())

beforeEach(() => {
  vi.clearAllMocks()
  calendar.list.mockResolvedValue({
    currency: 'MKD',
    items: [
      { id: 'p', kind: 'PAYMENT', title: 'Капар', day: today, amount: 12000, done: false },
      { id: 't', kind: 'TASK', title: 'Покани', day: today, done: false },
    ],
  })
})

describe('the month grid', () => {
  it('starts on a Monday and names each day by the local clock', () => {
    const cells = monthGrid(new Date(2027, 4, 1))
    expect(cells).toHaveLength(42)
    expect(cells[0]).toEqual({ key: '2027-04-26', day: 26, inMonth: false })
    expect(cells.find((cell) => cell.inMonth).key).toBe('2027-05-01')
  })
})

describe('the calendar', () => {
  it('writes a meeting on the day that was chosen', async () => {
    const wrapper = await render(EventCalendarPage)
    await wrapper.find('[data-testid="calendar-add"]').trigger('click')
    await wrapper.find('[data-testid="entry-title"]').setValue('Дегустација')
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(calendar.add).toHaveBeenCalledWith('e-1', expect.objectContaining({ kind: 'MEETING', title: 'Дегустација', day: today, time: null, amount: null }))
    expect(calendar.list).toHaveBeenCalledTimes(2)
  })

  it('marks a payment as paid, and opens a task on its own page', async () => {
    const wrapper = await render(EventCalendarPage)
    const list = wrapper.find('[data-testid="calendar-list"]')
    expect(list.findAll('input')).toHaveLength(1)
    await list.find('input').setValue(true)
    await flushPromises()
    expect(calendar.change).toHaveBeenCalledWith('e-1', 'p', expect.objectContaining({ title: 'Капар', done: true }))
    await wrapper.findAll('[data-testid="calendar-list"] .line')[1].trigger('click')
    expect(push).toHaveBeenCalledWith({ name: 'dashboard.tasks', params: { lang: 'mk' } })
  })
})

describe('the inspiration board', () => {
  it('takes an address as a link and other words as a note', async () => {
    board.list.mockResolvedValue([])
    board.add.mockImplementation((_, item) => Promise.resolve({ id: Math.random(), ...item }))
    const wrapper = await render(MoodboardPage)
    const field = wrapper.find('[data-testid="moodboard-words"]')
    for (const words of ['https://www.pinterest.com/pin/1', 'Божури на масите']) {
      await field.setValue(words)
      await wrapper.find('.words').trigger('submit')
      await flushPromises()
    }
    expect(board.add.mock.calls.map(([, item]) => item)).toEqual([{ link: 'https://www.pinterest.com/pin/1' }, { note: 'Божури на масите' }])
    expect(wrapper.findAll('[data-testid="moodboard-item"]')).toHaveLength(2)
    expect(wrapper.text()).toContain('pinterest.com')
  })
})

describe('songs from a playlist file', () => {
  it('reads what Exportify and Soundiiz write, and a plain list', () => {
    expect(songsOf('\uFEFF"Track URI","Track Name","Album Name","Artist Name(s)"\r\n"spotify:track:1","Hello, ""you""","A","Адел"\r\n"spotify:track:1","Hello, ""you""","A","Адел"'))
      .toEqual([{ title: 'Hello, "you"', artist: 'Адел' }])
    expect(songsOf('title;artist;album\nЗајди, зајди;Александар Сариевски;X')).toEqual([{ title: 'Зајди, зајди', artist: 'Александар Сариевски' }])
    expect(songsOf('Леб и сол - Јовано, Јованке\n\nTose - Zemjo')).toEqual([
      { title: 'Леб и сол - Јовано, Јованке', artist: '' }, { title: 'Tose - Zemjo', artist: '' }])
    expect(songsOf('')).toEqual([])
  })

  it('adds only the new songs of a file to the list', async () => {
    const known = { title: 'A', artist: 'B' }
    playlist.get.mockResolvedValue({ spotifyId: '37i9dQZF1DXcBWIGoYBM5M', url: 'https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M', songs: [known] })
    playlist.save.mockImplementation((_, body) => Promise.resolve({ spotifyId: null, ...body }))
    const wrapper = await render(PlaylistPanel, { eventId: 'e-1' })
    expect(wrapper.find('iframe').attributes('src')).toContain('/embed/playlist/37i9')
    const input = wrapper.find('[data-testid="playlist-file"]')
    Object.defineProperty(input.element, 'files', { value: [{ size: 10, text: () => Promise.resolve('title,artist\nA,B\nC,D') }] })
    await input.trigger('change')
    await flushPromises()
    expect(playlist.save.mock.calls[0][1].songs).toEqual([known, { title: 'C', artist: 'D' }])
    expect(wrapper.emitted('songs').at(-1)).toEqual([2])
  })
})
