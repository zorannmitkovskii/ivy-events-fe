<template>
  <section v-if="waiting.length" class="d-card d-card-pad waiting" aria-labelledby="waiting-title" data-testid="waiting-replies">
    <h2 id="waiting-title" ref="titleRef" tabindex="-1">{{ t('waitingReplies.title', { n: waiting.length }) }}</h2>
    <p class="lead">{{ t('waitingReplies.lead') }}</p>
    <ul>
      <li v-for="one in waiting" :key="one.id" data-testid="waiting-reply">
        <p class="why">{{ t(`waitingReplies.reason.${one.listed ? one.reason : 'GONE'}`, { name: one.reply.name }) }}</p>
        <dl class="sides">
          <div v-for="[side, person] in sidesOf(one)" :key="side" :data-testid="`side-${side}`">
            <dt>{{ t(`waitingReplies.${side}`) }}</dt>
            <dd class="who">{{ person.name }} <b>{{ t(`waitingReplies.status.${person.status}`) }}</b></dd>
            <dd v-for="line in detailsOf(person)" :key="line">{{ line }}</dd>
          </div>
        </dl>
        <div class="do">
          <ButtonMain v-if="one.listed" variant="main" :disabled="!!busy" data-testid="waiting-same" @click="resolve(one, 'MERGED')">{{ t('waitingReplies.same') }}</ButtonMain>
          <ButtonMain v-if="one.reason !== 'ANSWERED_BEFORE' || !one.listed || one.reply.status === 'CONFIRMED'" variant="outline" :disabled="!!busy" data-testid="waiting-other" @click="resolve(one, 'ADDED')">{{ t('waitingReplies.other') }}</ButtonMain>
          <button type="button" class="drop" :disabled="!!busy" data-testid="waiting-drop" @click="resolve(one, 'DISMISSED')">{{ t('waitingReplies.drop') }}</button>
        </div>
      </li>
    </ul>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
  </section>
</template>

<script setup>
/** Online replies that may be from somebody on the list (AG-12): the host says whose they are. */
import { nextTick, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import ButtonMain from '@/components/generic/ButtonMain.vue'
import { confirmDialog } from '@/composables/useConfirm'
import { getErrorMessage } from '@/services/apiError'
import { waitingRepliesService } from '@/services/waitingReplies.service'

const props = defineProps({ eventId: { type: String, default: '' } })
/** The list changed: a reply was put on a guest, or a guest was added. */
const emit = defineEmits(['changed'])

const { t } = useI18n()
const waiting = ref([])
const busy = ref('')
const error = ref('')
const titleRef = ref(null)

watch(() => props.eventId, async (id) => {
  waiting.value = []
  if (!id) return
  try {
    const found = await waitingRepliesService.list(id)
    if (id === props.eventId) waiting.value = found
  } catch { /* who may not change the list is not asked */ }
}, { immediate: true })

const sidesOf = (one) => [['reply', one.reply], ...(one.listed ? [['listed', one.listed]] : [])]

const DIETARY = { VEGETARIAN: 'vegetarian', VEGAN: 'vegan', GLUTEN_FREE: 'glutenFree', FISH: 'fish', CHICKEN: 'chicken', OTHER: 'other' }
function detailsOf(person) {
  const meal = DIETARY[String(person.dietary || '').toUpperCase()]
  return [
    person.email, person.phone,
    person.table && t('waitingReplies.table', { table: person.table }),
    meal && t(`guests.dietaryOptions.${meal}`),
    person.allergies && t('waitingReplies.allergies', { text: person.allergies }),
    person.note,
  ].filter(Boolean)
}

async function resolve(one, as) {
  if (busy.value) return
  if (as === 'DISMISSED' && !(await confirmDialog(t('waitingReplies.confirmDrop', { name: one.reply.name }), { confirmLabel: t('waitingReplies.drop') }))) return
  busy.value = one.id
  error.value = ''
  try {
    waiting.value = await waitingRepliesService.resolve(props.eventId, one.id, as)
    if (as !== 'DISMISSED') emit('changed')
    // The pressed button is gone with its reply.
    await nextTick()
    titleRef.value?.focus()
  } catch (failure) {
    error.value = getErrorMessage(failure)
  } finally {
    busy.value = ''
  }
}
</script>

<style scoped>
.waiting { border-left: 4px solid var(--dash-gold, #c79a4a); }
.waiting h2 { margin: 0 0 4px; font-size: 18px; }
.waiting h2:focus { outline: none; }
.lead { max-width: 70ch; margin: 0; font-size: 14px; }
ul { margin: 0; padding: 0; list-style: none; }
li { padding: 16px 0; }
li + li { border-top: 1px solid var(--dash-cream-border); }
.why { margin: 0 0 12px; font-weight: 600; }
.sides { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 220px), 1fr)); gap: 12px; margin: 0; }
.sides > div { min-width: 0; padding: 12px 14px; border: 1px solid var(--dash-cream-border); border-radius: 10px; }
dt { margin-bottom: 4px; font-size: 13px; }
dd { margin: 0; font-size: 14px; overflow-wrap: anywhere; }
.who { font-size: 16px; }
.do { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; margin-top: 12px; }
.drop { min-height: 44px; padding: 0 12px; border: 0; background: none; color: inherit; font: inherit; font-size: 14px; text-decoration: underline; cursor: pointer; }
.error { margin: 8px 0 0; color: var(--error, #a3262a); }
</style>
