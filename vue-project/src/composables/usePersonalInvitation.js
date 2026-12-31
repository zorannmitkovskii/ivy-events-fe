import { ref } from 'vue'
import { guestLinksService } from '@/services/guestLinks.service'

/**
 * The invitation opened through a guest's own link (`?g=`): whose it is, and
 * their answer.
 *
 * A link that was withdrawn is not a dead end. The invitation still opens, and
 * the guest answers by typing their name, as on the shared link; the form says so.
 */
export function usePersonalInvitation(code) {
  const invitedPeople = ref([])
  /** To the couple's own questions, from an earlier reply. */
  const previousAnswers = ref([])
  /** 'refused' — withdrawn or made up; 'failed' — could not be read, a reload may help. */
  const linkState = ref('')

  async function load() {
    if (!code) return
    const opened = await guestLinksService.open(code).catch((e) => {
      linkState.value = (e?.status ?? e?.response?.status) === 403 ? 'refused' : 'failed'
      return null
    })
    previousAnswers.value = opened?.answers || []
    invitedPeople.value = opened?.people || []
  }

  function reply(form, language) {
    const known = form.guests.filter((g) => g.guestId)
    const companions = form.guests.filter((g) => !g.guestId)
    return guestLinksService.reply(code, {
      people: known.map((g) => ({
        guestId: g.guestId,
        attending: g.attending,
        dietary: g.dietary || null,
        allergies: g.allergies || null,
      })),
      companions: companions.map((g) => ({
        name: g.fullName,
        isChild: g.isChild,
        dietary: g.dietary || null,
        allergies: g.allergies || null,
      })),
      note: form.message || null,
      language,
      answers: form.answers || [],
    })
  }

  return { invitedPeople, previousAnswers, linkState, load, reply }
}
