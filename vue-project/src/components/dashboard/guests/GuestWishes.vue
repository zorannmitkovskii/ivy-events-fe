<template>
  <section v-if="wishes.length" class="d-card d-card-pad wishes" aria-labelledby="wishes-title" data-testid="guest-wishes">
    <h2 id="wishes-title" ref="titleRef" tabindex="-1">{{ t('guestWishes.title') }}</h2>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <ul>
      <li v-for="one in waiting" :key="one.change.id" data-testid="guest-wish">
        <p><b>{{ one.now.name }}</b> <small>{{ [one.by, momentText(one.change.askedAt, locale)].filter(Boolean).join(' · ') }}</small></p>
        <p v-for="line in guestDifferences(one.change, t)" :key="line.what">{{ line.what }}: {{ line.from }} → <b>{{ line.to }}</b></p>
        <p v-if="one.change.note" class="note">{{ one.change.note }}</p>
        <div v-if="one.moved" class="moved">
          <p><b>{{ t('guestWishes.moved') }}</b></p>
          <p v-for="line in guestDifferences({ before: one.change.before, after: one.now }, t)" :key="line.what">{{ line.what }}: {{ line.from }} → <b>{{ line.to }}</b></p>
        </div>
        <label v-if="refusing === one.change.id">{{ t('guestWishes.why') }}<input v-model="why" type="text" maxlength="500" data-testid="wish-why" /></label>
        <p class="do">
          <ButtonMain v-if="refusing !== one.change.id" variant="main" :disabled="busy" data-testid="wish-accept" @click="decide(one, true)">{{ t('guestWishes.accept') }}</ButtonMain>
          <ButtonMain variant="outline" :disabled="busy" data-testid="wish-refuse" @click="refuse(one)">{{ t('guestWishes.refuse') }}</ButtonMain>
          <ButtonMain v-if="refusing === one.change.id" variant="outline" :disabled="busy" @click="refusing = ''">{{ t('common.cancel') }}</ButtonMain>
        </p>
      </li>
    </ul>
    <details v-if="answered.length"><summary>{{ t('guestWishes.answered', { n: answered.length }) }}</summary>
      <ul>
        <li v-for="one in answered" :key="one.change.id">
          <p><b>{{ one.change.before.name }}</b> <small>{{ [t(`clientGuests.state.${one.change.status}`), one.by, momentText(one.change.decidedAt, locale)].filter(Boolean).join(' · ') }}</small></p>
          <p v-for="line in guestDifferences(one.change, t)" :key="line.what">{{ line.what }}: {{ line.from }} → {{ line.to }}</p>
        </li>
      </ul>
    </details>
  </section>
</template>

<script setup>
/** What clients would like changed on the list, beside how each guest stands now; the team decides (AG-79). */
import { computed, nextTick, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import ButtonMain from '@/components/generic/ButtonMain.vue'
import { momentText } from '@/composables/useAdminNames'
import { getErrorMessage } from '@/services/apiError'
import { guestWishesService } from '@/services/eventPapers.service'
import { guestDifferences } from '@/utils/guestDifferences'

const props = defineProps({ eventId: { type: String, default: '' } })
/** A guest was changed. */
const emit = defineEmits(['changed'])
const { t, locale } = useI18n()

const wishes = ref([])
const busy = ref(false)
const error = ref('')
const refusing = ref('')
const why = ref('')
const titleRef = ref(null)
const waiting = computed(() => wishes.value.filter((one) => one.change.status === 'WAITING'))
const answered = computed(() => wishes.value.filter((one) => one.change.status !== 'WAITING'))

watch(() => props.eventId, load, { immediate: true })

async function load() {
  const id = props.eventId
  if (!id) { wishes.value = []; return }
  try {
    const all = await guestWishesService.all(id)
    if (id === props.eventId) wishes.value = all ?? []
  } catch { /* who may not see the list is not asked */ }
}

function refuse(one) {
  if (refusing.value === one.change.id) return decide(one, false)
  why.value = ''
  refusing.value = one.change.id
}

/** Changed meanwhile: the list is read again, so the difference is there to be seen. */
async function decide(one, accept) {
  busy.value = true
  error.value = ''
  try {
    wishes.value = await guestWishesService.decide(props.eventId, one.change.id, accept, one.now, accept ? null : why.value.trim() || null)
    refusing.value = ''
    if (accept) emit('changed')
    await nextTick()
    titleRef.value?.focus()
  } catch (failure) {
    error.value = getErrorMessage(failure)
    await load()
  } finally {
    busy.value = false
  }
}
</script>

<style scoped>
.wishes { border-left: 4px solid var(--ivy); }
.wishes h2 { margin: 0; font-size: 18px; }
.wishes h2:focus { outline: none; }
.wishes ul { margin: 0; padding: 0; list-style: none; }
.wishes li { display: grid; gap: 6px; padding: 14px 0; border-bottom: 1px solid var(--line, #ddd); overflow-wrap: anywhere; }
.wishes li:last-child { border-bottom: 0; }
.wishes p { margin: 0; }
.wishes small { color: var(--ink-3); font-size: 14px; font-weight: 400; }
.note { padding-left: 12px; border-left: 3px solid var(--line, #ddd); }
.moved { display: grid; gap: 4px; padding: 10px 12px; border: 1px solid var(--error); border-radius: 10px; }
.do { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 6px; }
.wishes label { display: grid; gap: 4px; font-size: 14px; font-weight: 600; }
.wishes input { width: 100%; min-height: 44px; padding: 0 12px; border: 1px solid var(--line, #ddd); border-radius: 10px; background: var(--card); color: inherit; font: inherit; font-size: 16px; }
.wishes summary { min-height: 44px; padding: 10px 0; font-weight: 600; cursor: pointer; }
.error { color: var(--error); font-weight: 600; }
</style>
