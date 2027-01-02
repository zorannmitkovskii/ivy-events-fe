import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import i18n from '@/i18n'

vi.mock('@/animated/pages.js', () => ({
  loadDesignPage: vi.fn(async () => '<p>design</p>'),
  loadIntroPage: vi.fn(async () => '<p>intro</p>'),
}))
import { loadDesignPage, loadIntroPage } from '@/animated/pages.js'
import AnimatedInvitation from '@/components/invitations/animated/AnimatedInvitation.vue'

const props = {
  design: 'ohrid', variant: 2, intro: 'waves', introVisible: true, lang: 'mk',
  content: { bride: 'Ана', groom: 'Марко', dateText: '' }, hide: ['info'], send: vi.fn(),
}
let wrapper
const frames = () => [...wrapper.element.querySelectorAll('iframe')]
const intro = () => wrapper.find('[data-testid="animated-intro"] iframe').element
const say = (frame, data) => window.dispatchEvent(new MessageEvent('message', { data, source: frame.contentWindow }))
const open = async (extra = {}) => {
  wrapper = mount(AnimatedInvitation, { props: { ...props, ...extra }, global: { plugins: [i18n] }, attachTo: document.body })
  await flushPromises()
}

beforeEach(() => { vi.useFakeTimers(); props.send.mockReset(); vi.clearAllMocks() })
afterEach(() => { wrapper?.unmount(); vi.useRealTimers() })

describe('an animated invitation', () => {
  it('is signed at the bottom once, with the song\'s author under it', async () => {
    await open({ intro: '', music: 'evening' })
    const page = frames()[0]
    page.contentDocument.body.innerHTML = '<footer data-sec="foot"></footer>'
    say(page, { pk: 'ready' })
    const foot = page.contentDocument.body
    expect(foot.querySelector('footer').nextElementSibling.dataset.ivyFoot).toBe('')
    expect(foot.querySelector('[data-made-by] a').getAttribute('href')).toBe('https://ivyevents.mk')
    expect(foot.querySelector('[data-made-by]').textContent).toContain('IvyEvents.mk')
    expect(foot.querySelector('[data-music-credit]').textContent).toContain('Kevin MacLeod')
    await wrapper.setProps({ music: '' })
    expect(foot.querySelectorAll('[data-made-by]')).toHaveLength(1)
    expect(foot.querySelector('[data-music-credit]')).toBeNull()
  })

  it('waits under the intro, starts when it opens and is alone when it is over', async () => {
    await open()
    // On a slow connection the closed invitation comes first, alone.
    expect(loadDesignPage).not.toHaveBeenCalled()
    say(intro(), { pk: 'ready' })
    await flushPromises()
    const page = frames().find((f) => f !== intro())
    expect(page.__ivy).toMatchObject({ boja: 2, wait: true, still: false, hide: ['info'], data: { bride: 'Ана' } })
    expect(intro().__ivy.t).toBeTruthy()
    const post = vi.spyOn(page.contentWindow, 'postMessage')
    say(page, { pk: 'ready' })
    expect(post).not.toHaveBeenCalled()
    say(intro(), { pk: 'open' })
    expect(post).toHaveBeenCalledWith({ pk: 'go' }, '*')
    expect(wrapper.emitted('enter')).toBeUndefined()
    say(intro(), { pk: 'finish' })
    expect(wrapper.emitted('enter')).toHaveLength(1)
    expect(frames()).toEqual([page])
  })

  it('opens without an intro when there is none', async () => {
    await open({ intro: '' })
    expect(loadIntroPage).not.toHaveBeenCalled()
    expect(frames()[0].__ivy.wait).toBe(false)
  })

  it('is never held up by an intro that does not load', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    loadIntroPage.mockRejectedValueOnce(new Error('offline'))
    await open()
    expect(wrapper.emitted('enter')).toHaveLength(1)
    wrapper.unmount()
    await open()
    vi.advanceTimersByTime(8000)
    expect(wrapper.emitted('enter')).toHaveLength(1)
    await flushPromises()
    expect(frames()).toHaveLength(1)
    expect(frames()[0].__ivy.wait).toBe(false)
  })

  it('ignores messages of other windows', async () => {
    await open()
    window.dispatchEvent(new MessageEvent('message', { data: { pk: 'finish' }, source: window }))
    expect(wrapper.emitted('enter')).toBeUndefined()
  })

  it('says the invitation did not load, and the editor loads it again', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    loadDesignPage.mockRejectedValueOnce(new Error('offline'))
    await open({ intro: '', isEditMode: true })
    expect(wrapper.find('[role="alert"]').exists()).toBe(true)
    await wrapper.find('[role="alert"] button').trigger('click')
    await flushPromises()
    expect(wrapper.find('[role="alert"]').exists()).toBe(false)
  })

  it('sends a reply, and says a refusal in the guest\'s language', async () => {
    await open({ intro: '' })
    const { send } = frames()[0].__ivy.rsvp
    props.send.mockResolvedValueOnce()
    await send({ attendance: 'accept' })
    expect(props.send).toHaveBeenCalledWith({ attendance: 'accept' })
    props.send.mockRejectedValueOnce({ response: { status: 422 } })
    await expect(send({})).rejects.toMatchObject({ pkText: i18n.global.t('invitation.rsvpClosed') })
  })

  it('draws a change in the editor behind the page on screen, then swaps them', async () => {
    await open({ intro: '', isEditMode: true })
    const first = frames()[0]
    expect(first.__ivy).toMatchObject({ still: true, edit: true })
    say(first, { pk: 'ready' })
    await wrapper.setProps({ content: { ...props.content } })
    vi.advanceTimersByTime(400); await flushPromises()
    expect(frames()).toEqual([first]) // the same content: nothing drawn
    await wrapper.setProps({ content: { ...props.content, bride: 'Елена' } })
    vi.advanceTimersByTime(400); await flushPromises()
    expect(frames()).toHaveLength(2)
    say(frames()[1], { pk: 'ready' })
    expect(frames()).toHaveLength(1)
    expect(frames()[0].__ivy.data.bride).toBe('Елена')
  })

  it.each([
    [{ sec: 'hero' }, 'hero'], [{ sec: 'program', item: 'agenda' }, 'agendaList'], [{ sec: 'program', item: 'details' }, 'details'],
    [{ sec: 'story' }, 'ourStoryList'], [{ sec: 'gallery' }, 'collage'], [{ sec: 'rsvp' }, 'rsvp'], [{ sec: 'count' }, 'info'],
  ])('opens the section behind %o', async (what, key) => {
    await open({ intro: '', isEditMode: true })
    say(frames()[0], { pk: 'ready' })
    say(frames()[0], { pk: 'edit', ...what })
    expect(wrapper.emitted('edit')[0][0].key).toBe(key)
  })
})
