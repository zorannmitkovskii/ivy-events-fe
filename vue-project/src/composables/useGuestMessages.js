import { computed, ref, watch } from 'vue'
import { eventAddressService, invitationLinkFor } from '@/services/eventAddress.service'
import { eventsService } from '@/services/events.service'
import { guestLinksService } from '@/services/guestLinks.service'
import { plannedWithoutInvitation } from '@/utils/withoutInvitation'
import { sentByGuest } from '@/utils/guestReplies'

/**
 * What the guest list needs to send personal links: the published invitation's
 * address, and who was sent what.
 */
export function useGuestMessages(eventId) {
  const event = ref(null)
  const address = ref(null)
  const sent = ref({})

  const invitationUrl = computed(() =>
    invitationLinkFor(address.value, event.value?.invitation?.invitationUrl || event.value?.invitationUrl))
  const eventName = computed(() => event.value?.name || '')
  const canSend = computed(() => event.value?.status === 'ACTIVE' && !!invitationUrl.value)

  const withoutInvitation = computed(() => plannedWithoutInvitation(event.value))

  watch(eventId, load, { immediate: true })

  async function load() {
    const id = eventId.value
    event.value = null
    sent.value = {}
    if (!id) return
    // The guest list works without any of this: a failure only hides "send".
    const [loaded, ownAddress] = await Promise.all([
      eventsService.getById(id).catch(() => null),
      eventAddressService.get(id).catch(() => null),
    ])
    if (id !== eventId.value) return
    event.value = loaded?.data ?? loaded
    address.value = ownAddress
    await loadSent()
  }

  async function loadSent() {
    const id = eventId.value
    const messages = await guestLinksService.sent(id).catch(() => null)
    if (messages && id === eventId.value) sent.value = sentByGuest(messages)
  }

  return { sent, canSend, withoutInvitation, invitationUrl, eventName, loadSent }
}
