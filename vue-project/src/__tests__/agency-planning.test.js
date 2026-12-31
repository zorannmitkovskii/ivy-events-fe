import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import i18n from '@/i18n'
import AgencyPlanningCard from '@/components/agency/AgencyPlanningCard.vue'
import EventStateTags from '@/components/agency/EventStateTags.vue'
import { setEventPackages } from '@/store/eventPackages.store'
import { confirmState, settleConfirm } from '@/composables/useConfirm'
import { ApiError } from '@/services/apiError'
import { guestsService } from '@/services/guests.service'
import { guestImportService } from '@/services/guestImport.service'
import { householdsService } from '@/services/households.service'

/** An agency's draft is activated only on a clear yes, in the same request that adds the guest (AG-05). */

vi.mock('@/composables/useOpenAgencyEvent', () => ({ useOpenAgencyEvent: () => ({ openEvent: vi.fn() }) }))
const { get, post } = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }))
vi.mock('@/services/api', () => ({ api: { get, post } }))

const refusal = (used, limit) => new ApiError({
  status: 422, errorCode: 'BR_AGENCY_EVENT_NOT_ACTIVATED', detail: 'Нацрт', validationErrors: { used, limit, tier: 'FREE' },
})

beforeEach(() => {
  get.mockReset()
  post.mockReset()
  i18n.global.locale.value = 'mk'
})

describe('the first guest of a draft', () => {
  const file = new File(['x'], 'gosti.csv')
  it.each([
    ['a guest', () => guestsService.create({ eventId: 'e1' })],
    ['a household', () => householdsService.create('e1', {})],
    ['an import', () => guestImportService.confirm('e1', file, 'mk')],
  ])('%s: says what it takes, then activates and saves in one request', async (_, add) => {
    post.mockRejectedValueOnce(refusal('0', '1')).mockResolvedValueOnce({ data: { id: 'g1' } })
    const added = add()
    await flushPromises()

    expect(confirmState.open).toBe(true)
    expect(confirmState.message).toContain('1 од 1')
    expect(confirmState.message).toContain('Нема автоматска наплата')
    expect(post).toHaveBeenCalledTimes(1)
    settleConfirm(true)
    await added

    expect(post).toHaveBeenCalledTimes(2)
    expect(post.mock.calls[1][2].params).toMatchObject({ activatePlanning: true })
  })

  it('sends nothing more after a no', async () => {
    post.mockRejectedValueOnce(refusal('0', '1'))
    const added = guestsService.create({}).catch((error) => error)
    await flushPromises()
    settleConfirm(false)
    expect((await added).message).toContain('ништо не е додадено')
    expect(post).toHaveBeenCalledTimes(1)
  })

  it('does not offer what cannot be done: with no place left it says why and what helps', async () => {
    post.mockRejectedValueOnce(refusal('1', '1'))
    const error = await guestsService.create({}).catch((failure) => failure)
    expect(confirmState.open).toBe(false)
    expect(error.message).toMatch(/Архивирајте.*поголем пакет/)
  })

  it('leaves every other refusal alone', async () => {
    const other = new ApiError({ status: 403, errorCode: 'AUTHZ_ACCESS_DENIED' })
    post.mockRejectedValueOnce(other)
    await expect(guestsService.create({})).rejects.toBe(other)
    expect(confirmState.open).toBe(false)
  })
})

describe('the card in the event settings', () => {
  const view = (over) => ({ data: { state: 'DRAFT', used: 0, limit: 1, tier: 'FREE', mayManage: true, mayArchive: false, ...over } })
  async function card(over) {
    get.mockResolvedValue(view(over))
    const wrapper = mount(AgencyPlanningCard, {
      props: { eventId: 'e1' },
      global: { plugins: [i18n], stubs: { RouterLink: { props: ['to'], template: '<a :href="to"><slot /></a>' } } },
    })
    await flushPromises()
    return wrapper
  }

  it('is not there for an event that is not an agency\'s', async () => {
    expect((await card({ state: null })).find('section').exists()).toBe(false)
  })

  it('activates without guests', async () => {
    const wrapper = await card()
    expect(wrapper.text()).toContain('0 од 1')
    post.mockResolvedValue(view({ state: 'ACTIVE', used: 1 }))
    await wrapper.find('[data-testid="planning-action"]').trigger('click')
    await flushPromises()
    expect(post).toHaveBeenCalledWith('/events/e1/planning/activate')
    expect(wrapper.find('[data-testid="planning-state"]').text()).toBe('Активен')
    expect(wrapper.find('[data-testid="planning-action"]').exists()).toBe(false)
  })

  it('offers the archive only for what can be archived', async () => {
    expect((await card({ state: 'ACTIVE', used: 1, mayArchive: true })).find('[data-testid="planning-action"]').text()).toContain('Архивирај')
  })

  it('says what stands in the way of the archive (AG-49)', async () => {
    const wrapper = await card({ state: 'ACTIVE', used: 1, mayArchive: false, archiveBlocks: ['NOT_OVER', 'REPLIES_OPEN'] })
    expect(wrapper.findAll('[data-testid="archive-blocks"] li').map((li) => li.text()))
      .toEqual(['Настанот уште не поминал.', 'Рокот за одговор на гостите уште трае.'])
  })

  it('archives only after saying what that means (AG-49)', async () => {
    const wrapper = await card({ state: 'ACTIVE', used: 1, mayArchive: true, archiveBlocks: [] })
    await wrapper.find('[data-testid="planning-action"]').trigger('click')
    expect(confirmState.message).toContain('Ништо не се брише')
    settleConfirm(false)
    await flushPromises()
    expect(post).not.toHaveBeenCalled()
  })

  it('with every place taken gives the two ways out instead of a button', async () => {
    const wrapper = await card({ used: 1 })
    expect(wrapper.find('[data-testid="planning-action"]').exists()).toBe(false)
    expect(wrapper.findAll('a').map((a) => a.attributes('href'))).toEqual(['/mk/agency/events', '/mk/contact'])
  })

  it('says what was bought, each with its own end, apart from the package (AG-14)', async () => {
    setEventPackages('e1', ['INV_PRO'], { services: [
      { type: 'INV_PRO', status: 'ACTIVE', accessUntil: '2028-01-15T10:00:00' }, { type: 'GALLERY_BASIC', status: 'READ_ONLY', accessUntil: null }] })
    const bought = (await card({ state: 'ACTIVE', used: 1 })).find('[data-testid="event-services"]')
    expect(bought.findAll('li').map((li) => li.text())).toEqual(['Покана Pro, важи до 15.01.2028', 'Галерија Basic, само за читање'])
    setEventPackages('another', ['INV_PRO'], { services: [{ type: 'INV_PRO', status: 'ACTIVE' }] })
    expect((await card({ state: 'ACTIVE', used: 1 })).find('[data-testid="event-services"]').text()).toContain('Планирањето работи и без нив')
  })

  it('an invitation that waits to be paid does not hide that the event is planned (AG-14)', () => {
    const tags = (row) => mount(EventStateTags, { props: { row }, global: { plugins: [i18n], mocks: {} } }).text()
    expect(tags({ status: 'PENDING', planning: 'ACTIVE' })).toBe('Во подготовкаЧека плаќање')
    expect(tags({ status: 'PENDING' })).toBe('Чека плаќање')
  })

  it('only tells a member without the right', async () => {
    expect((await card({ mayManage: false })).find('[data-testid="planning-action"]').exists()).toBe(false)
  })
})
