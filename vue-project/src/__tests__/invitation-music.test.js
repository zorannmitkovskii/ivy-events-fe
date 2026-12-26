import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import { MUSIC_TRACKS, demoTrack, trackById, trackOfTheme } from '@/config/musicTracks.js'
import { buildEventFullPayload } from '@/utils/buildEventFullPayload'
import InvitationMusic from '@/components/invitations/shared/InvitationMusic.vue'
import MusicPicker from '@/components/invitations/shared/MusicPicker.vue'
import MusicCredit from '@/components/invitations/shared/MusicCredit.vue'
import en from '@/i18n/locales/en.json'
import mk from '@/i18n/locales/mk.json'
import sq from '@/i18n/locales/sq.json'

const i18n = createI18n({ legacy: false, locale: 'en', messages: { en } })
const global = { plugins: [i18n] }

let made
class FakeAudio {
  constructor(src) { this.src = src; this.play = vi.fn(() => FakeAudio.answer()); this.pause = vi.fn(); made.push(this) }
}
beforeEach(() => {
  made = []
  FakeAudio.answer = () => Promise.resolve()
  vi.stubGlobal('Audio', FakeAudio)
  sessionStorage.clear()
})
afterEach(() => { vi.unstubAllGlobals(); document.body.innerHTML = '' })

const button = () => document.body.querySelector('[data-testid="sound-toggle"]')

describe('the songs', () => {
  it('each has its file, a named kind in mk, sq and en, and a line in LICENSES.md', () => {
    const licences = readFileSync('public/music/LICENSES.md', 'utf8')
    for (const track of MUSIC_TRACKS) {
      expect(existsSync(`public/music/${track.id}.mp3`), track.id).toBe(true)
      const line = licences.split('\n').find((l) => l.startsWith(`| ${track.id}.mp3 |`))
      expect(line, track.id).toBeTruthy()
      // The author is named on the invitation exactly where the licence asks.
      expect(line.includes('CC BY'), track.id).toBe(!!track.credit)
      for (const m of [mk, sq, en]) expect(m.music.kinds[track.kind], track.kind).toBeTruthy()
    }
    expect(readdirSync('public/music').filter((f) => f.endsWith('.mp3'))).toHaveLength(MUSIC_TRACKS.length)
  })

  it('a demo of every category has a song that exists', () => {
    for (const c of [undefined, 'BIRTHDAY', 'PROM', 'GRADUATION', 'CORPORATE']) expect(trackById(demoTrack(c)), c).toBeTruthy()
  })

  it('is saved in the theme; an unknown song is no music', () => {
    const save = (musicTrack) => buildEventFullPayload({ config: {}, musicTrack }).theme.music
    expect(save('evening')).toEqual({ track: 'evening' })
    expect(save('')).toBeNull()
    expect(trackOfTheme({ music: { track: 'evening' } })).toBe('evening')
    for (const theme of [null, {}, { music: null }, { music: { track: 'gone' } }]) expect(trackOfTheme(theme)).toBe('')
  })
})

describe('on the invitation', () => {
  it('loads nothing before the tap, then plays in a loop', async () => {
    const w = mount(InvitationMusic, { props: { track: 'evening', covered: true }, global })
    expect(made).toHaveLength(0)
    expect(button()).toBeNull()
    w.vm.start()
    await flushPromises()
    expect(made[0].src).toBe('/music/evening.mp3')
    expect(made[0].loop).toBe(true)
    expect(button().getAttribute('aria-pressed')).toBe('true')
    w.unmount()
    expect(made[0].pause).toHaveBeenCalled()
  })

  it('turned off it stays off for the visit; without an opening it waits for its own button', async () => {
    const w = mount(InvitationMusic, { props: { track: 'evening' }, global })
    expect(button().textContent).toContain('Play music')
    button().click(); await flushPromises()
    button().click(); await flushPromises()
    expect(button().getAttribute('aria-pressed')).toBe('false')
    w.unmount()
    const again = mount(InvitationMusic, { props: { track: 'evening' }, global })
    again.vm.start()
    expect(made).toHaveLength(1)
    again.unmount()
  })

  it('refused by the browser: the button offers it again', async () => {
    FakeAudio.answer = () => Promise.reject(new Error('NotAllowedError'))
    const w = mount(InvitationMusic, { props: { track: 'evening' }, global })
    w.vm.start(); await flushPromises()
    expect(button().getAttribute('aria-pressed')).toBe('false')
    expect(button().textContent).toContain('Play music')
    w.unmount()
  })

  it('without a song there is no button', () => {
    const w = mount(InvitationMusic, { props: { track: '' }, global })
    w.vm.start()
    expect(button()).toBeNull()
    expect(made).toHaveLength(0)
    w.unmount()
  })

  it('names the author only of a song that asks for it', () => {
    expect(mount(MusicCredit, { props: { trackId: 'evening' }, global }).text()).toContain('Kevin MacLeod (incompetech.com), CC BY 4.0')
    expect(mount(MusicCredit, { props: { trackId: 'canon-in-d' }, global }).find('p').exists()).toBe(false)
  })
})

describe('the picker', () => {
  it('chooses without a sound; "Listen" plays one at a time and stops when left', async () => {
    const w = mount(MusicPicker, { props: { current: '' }, global })
    await w.get('[data-track="evening"]').trigger('click')
    expect(w.emitted('select')).toEqual([['evening']])
    expect(made).toHaveLength(0)
    await w.get('[data-listen="evening"]').trigger('click')
    await w.get('[data-listen="air"]').trigger('click')
    expect(made[0].pause).toHaveBeenCalled()
    w.unmount()
    expect(made[1].pause).toHaveBeenCalled()
  })
})
