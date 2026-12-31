import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { eventsService } from '@/services/events.service'
import { onboardingStore } from '@/store/onboarding.store'
import { designOfEvent, invitationEditorRoute } from '@/utils/invitationEditorLink'
import { plannedWithoutInvitation } from '@/utils/withoutInvitation'

/**
 * "Edit invitation" from the dashboard (TD-06 §6): straight into the editor
 * of the selected event's invitation — its design, its id, in the screen's
 * language. An event without an invitation yet goes to the choice of design,
 * as before.
 *
 * The design is read from the event itself (`invitation.invitationName`):
 * the onboarding store's `invitationName` may hold a catalogue id picked on
 * the design page and never applied.
 */
export function useInvitationEditorLink() {
  const route = useRoute()
  const router = useRouter()
  const lang = computed(() => route.params.lang || 'mk')

  const design = ref('')
  /** The agency plans it without one: offered as something to add, not to edit (AG-08). */
  const withoutInvitation = ref(false)
  // The event whose design `design` is; null until one was read.
  const readFor = ref(null)
  let inFlight = null

  const pickerTo = computed(() => ({ name: 'dashboard.invitations', params: { lang: lang.value }, // An invitation added to a planned event goes on in the editor (AG-12).
    query: { from: 'dashboard', ...(withoutInvitation.value && { then: 'edit' }) } }))

  /** Reads the selected event's design once (again after a switch of event). */
  async function resolve() {
    const eventId = onboardingStore.eventId
    if (!eventId) return ''
    if (readFor.value === eventId) return design.value
    if (inFlight?.eventId === eventId) return inFlight.promise
    const promise = eventsService.getById(eventId)
      .then((res) => {
        const event = res?.data && !res?.id ? res.data : res
        if (onboardingStore.eventId === eventId) {
          design.value = designOfEvent(event)
          withoutInvitation.value = plannedWithoutInvitation(event)
          readFor.value = eventId
        }
        return design.value
      })
      .catch(() => design.value)
      .finally(() => { if (inFlight?.eventId === eventId) inFlight = null })
    inFlight = { eventId, promise }
    return promise
  }

  watch(() => onboardingStore.eventId, (id) => {
    if (id === readFor.value) return
    design.value = ''
    withoutInvitation.value = false
    readFor.value = null
    if (id) resolve()
  }, { immediate: true })

  /** Where "Edit invitation" (or "Edit in the invitation" at a section) leads. */
  function editorTo(section) {
    if (!design.value || readFor.value !== onboardingStore.eventId) return pickerTo.value
    return invitationEditorRoute({ lang: lang.value, design: design.value, eventId: onboardingStore.eventId, section })
  }

  /** The address of editorTo, for an <a href>. */
  function editorHref(section) {
    return router.resolve(editorTo(section)).href
  }

  /** Opens the editor once the design is known (the picker when there is none). */
  async function openEditor(section) {
    await resolve()
    return router.push(editorTo(section))
  }

  const hasInvitation = computed(() => !!design.value && readFor.value === onboardingStore.eventId)

  return { design, hasInvitation, withoutInvitation, resolve, editorTo, editorHref, openEditor, pickerTo }
}
