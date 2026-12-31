<template>
  <div class="hold">
    <template v-if="!open">
      <button type="button" class="deal-btn" data-testid="hold-open" @click="start">{{ t(held ? 'deals.hold.change' : 'deals.hold.place') }}</button>
      <button v-if="held && !agreed" type="button" class="deal-btn deal-btn--quiet" :disabled="busy" data-testid="hold-release" @click="release">{{ t('deals.hold.release') }}</button>
    </template>
    <form v-else novalidate @submit.prevent="place">
      <p>{{ t('deals.hold.hint') }}</p>
      <label><span>{{ t('deals.hold.until') }}</span><input v-model="until" type="datetime-local" data-testid="hold-until"></label>
      <template v-if="!agreed">
        <label><span>{{ t('deals.form.startsAt') }}</span><input v-model="startsAt" type="datetime-local"></label>
        <label><span>{{ t('deals.form.endsAt') }}</span><input v-model="endsAt" type="datetime-local" :min="startsAt"></label>
      </template>
      <template v-if="!agreed && choices.length">
        <p>{{ t('resources.keep') }}</p>
        <ResourcePicker v-model="picked" :choices="choices" />
      </template>
      <div class="hold__actions">
        <button type="button" class="deal-btn" @click="open = false">{{ t('common.cancel') }}</button>
        <button type="submit" class="deal-btn deal-btn--main" :disabled="busy || !until" data-testid="hold-save">{{ t('deals.hold.place') }}</button>
      </div>
    </form>
    <p v-if="error" class="hold__error" role="alert">{{ error }}</p>
  </div>
</template>

<script setup>
/** The vendor keeping a date for one client until an hour both can read (VD-21). */
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { confirmDialog } from '@/composables/useConfirm'
import { getErrorMessage } from '@/services/apiError'
import { bookingsService } from '@/services/bookings.service'
import { fromLocalInput, toLocalInput } from '@/utils/localMoment'
import ResourcePicker from '@/components/vendor/resources/ResourcePicker.vue'
import { vendorResourcesService } from '@/services/vendorResources.service'
import { unwrap } from '@/services/vendorWorkspace.service'

const props = defineProps({ quote: { type: Object, required: true }, booking: { type: Object, default: null } })
const emit = defineEmits(['changed'])

const TWO_DAYS_MS = 2 * 86400000

const { t } = useI18n()
const open = ref(false)
const busy = ref(false)
const error = ref('')
const until = ref('')
const startsAt = ref('')
const endsAt = ref('')

const live = computed(() => !!props.booking && !['CANCELLED', 'EXPIRED'].includes(props.booking.stage))
const held = computed(() => live.value && !!props.booking.holdUntil && !props.booking.holdReleasedAt)
/** The client accepted this time; only the hour of the promise can still move. */
const agreed = computed(() => live.value && !!props.booking.clientConfirmedAt)

/** Who and what is kept with the date, when the vendor has any written down (VD-45). */
const choices = ref([])
const picked = ref([])
watch([open, startsAt, endsAt], async ([shown, from, to]) => {
  if (!shown || agreed.value || !from || !to || to <= from) return
  try {
    const list = unwrap(held.value ? await vendorResourcesService.choices(props.booking.id)
      : await vendorResourcesService.choicesAt(fromLocalInput(from), fromLocalInput(to)))
    if (startsAt.value === from && endsAt.value === to) choices.value = Array.isArray(list) ? list : []
  } catch {
    choices.value = []
  }
})

async function start() {
  const term = live.value ? props.booking : props.quote
  until.value = toLocalInput(held.value ? props.booking.holdUntil : Date.now() + TWO_DAYS_MS)
  startsAt.value = toLocalInput(term.startsAt)
  endsAt.value = toLocalInput(term.endsAt)
  error.value = ''
  picked.value = []
  if (held.value) {
    try {
      picked.value = (unwrap(await vendorResourcesService.plan(props.booking.id))?.uses ?? []).map((use) => ({
        resourceId: use.resourceId, layout: use.layout, quantity: use.kind === 'EQUIPMENT' ? use.quantity : null, from: null, until: null }))
    } catch {
      // The date can still be kept without them.
    }
  }
  open.value = true
}

async function run(action) {
  if (busy.value) return
  busy.value = true
  error.value = ''
  try {
    await action()
    open.value = false
    emit('changed')
  } catch (failure) {
    error.value = getErrorMessage(failure)
  } finally {
    busy.value = false
  }
}

const place = () => run(() => bookingsService.hold(props.quote.id, fromLocalInput(until.value),
  agreed.value ? null : fromLocalInput(startsAt.value), agreed.value ? null : fromLocalInput(endsAt.value),
  ...(picked.value.length ? [{ serviceId: null, place: null, travelMinutes: null, guests: null, resources: picked.value }] : [])))

async function release() {
  if (await confirmDialog(t('deals.hold.releaseConfirm'), { confirmLabel: t('deals.hold.release') })) {
    await run(() => bookingsService.releaseHold(props.quote.id))
  }
}
</script>

<style scoped src="./deals.css"></style>
<style scoped>
.hold form { display: grid; gap: 10px; padding: 14px; border: 1px solid var(--line); border-radius: 10px; }
.hold p { margin: 0; font-size: 14px; color: var(--ink-2); }
.hold label { display: grid; gap: 4px; font-size: 14px; }
.hold input { box-sizing: border-box; width: 100%; min-height: 44px; padding: 8px 10px; border: 1px solid var(--line); border-radius: 8px; background: var(--card); color: var(--ink); font: inherit; }
.hold__actions { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 8px; }
.hold .hold__error { margin-top: 8px; color: #a4312a; }
</style>
