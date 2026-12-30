<template>
  <BaseModal :open="open" :title="t('newAgencyEvent.title')" @close="$emit('close')">
    <form id="new-agency-event" class="nae" novalidate @submit.prevent="create">
      <fieldset :disabled="busy">
        <legend>{{ t('newAgencyEvent.what') }}</legend>
        <label v-for="option in ['PLAN', 'INVITE']" :key="option" class="nae__kind">
          <input v-model="form.kind" type="radio" name="nae-kind" :value="option" />
          <span><b>{{ t(`newAgencyEvent.kind.${option}.title`) }}</b><small>{{ t(`newAgencyEvent.kind.${option}.body`) }}</small></span>
        </label>
      </fieldset>

      <label>
        <span>{{ t('newAgencyEvent.name') }}</span>
        <input id="nae-name" v-model.trim="form.name" type="text" maxlength="255" :disabled="busy" :aria-invalid="tried && !form.name" />
        <small v-if="tried && !form.name" class="nae__error">{{ t('newAgencyEvent.need.name') }}</small>
      </label>

      <label>
        <span>{{ t('newAgencyEvent.type') }}</span>
        <select id="nae-type" v-model="form.type" :disabled="busy" :aria-invalid="tried && !form.type">
          <option value="" disabled>{{ t('newAgencyEvent.pick') }}</option>
          <option v-for="type in types" :key="type.key" :value="type.key">{{ type.label }}</option>
        </select>
        <small v-if="tried && !form.type" class="nae__error">{{ t('newAgencyEvent.need.type') }}</small>
      </label>

      <label>
        <span>{{ t('newAgencyEvent.date') }}</span>
        <input id="nae-date" v-model="form.date" type="date" :min="today" :disabled="busy" :aria-invalid="tried && !dateOk" />
        <small v-if="tried && !dateOk" class="nae__error">{{ t('newAgencyEvent.need.date') }}</small>
      </label>

      <label v-if="isOwner && team.length > 1">
        <span>{{ t('newAgencyEvent.lead') }}</span>
        <select id="nae-lead" v-model="form.organizerId" :disabled="busy">
          <option v-for="person in team" :key="person.id" :value="person.id">{{ person.name }}</option>
        </select>
      </label>

      <p class="nae__note">{{ t('newAgencyEvent.later') }}</p>
      <p v-if="isOwner" class="nae__note">
        <RouterLink :to="`/${lang}/agency/pipeline`" @click="$emit('close')">{{ t('newAgencyEvent.connect') }}</RouterLink>
      </p>
      <p v-if="error" class="nae__error" role="alert">{{ error }}</p>
    </form>
    <template #footer>
      <button type="button" class="nae__do" :disabled="busy" @click="$emit('close')">{{ t('common.cancel') }}</button>
      <button type="submit" form="new-agency-event" class="nae__do nae__do--main" :disabled="busy" data-testid="nae-create">
        {{ t(`newAgencyEvent.create.${form.kind}`) }}
      </button>
    </template>
  </BaseModal>
</template>

<script setup>
/**
 * A new event of the agency, the same short form wherever it is asked for
 * (AG-07). Only the event by default: no design, no names, no price. With an
 * invitation, the same event goes on to choosing a design for it.
 *
 * <p>Zone, currency and language are not asked for: the server takes them from
 * the agency's settings, and the event keeps them (AG-46).
 *
 * <p>A dialog, so closing it leaves the page and its filters as they were.
 */
import { computed, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import BaseModal from '@/components/ui/BaseModal.vue'
import { EventCategoryEnum } from '@/enums/EventCategory'
import { categoryLabelKey } from '@/helper/CategoryMapping.helper.js'
import { useAgencyRole } from '@/composables/useAgencyRole'
import { useEventCategories } from '@/composables/usePublicCatalog'
import { useOpenAgencyEvent } from '@/composables/useOpenAgencyEvent'
import { leadOrganizerService } from '@/services/leadOrganizer.service'
import { eventsService } from '@/services/events.service'
import { getUserId, getUsername } from '@/services/auth.service'
import { getErrorMessage } from '@/services/apiError'
import { selectEvent } from '@/services/eventSelection.service'
import { setInvitationName } from '@/store/onboarding.store'

const props = defineProps({ open: { type: Boolean, default: false } })
const emit = defineEmits(['close'])

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const { isOwner } = useAgencyRole()
const { openEvent } = useOpenAgencyEvent()
const { categories, load: loadCategories } = useEventCategories()
const lang = computed(() => route.params.lang || 'mk')

const empty = () => ({ kind: 'PLAN', name: '', type: '', date: '', organizerId: '' })
const form = reactive(empty())
const team = ref([])
const busy = ref(false)
const tried = ref(false)
const error = ref('')
/** One per opening: sent again after a failure, the server answers with the event the first one made. */
let requestId = ''

const localDay = (now) => [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((n) => String(n).padStart(2, '0')).join('-')
const today = ref(localDay(new Date()))
const dateOk = computed(() => !!form.date && form.date >= today.value)

/** Any kind of event can be planned; an invitation only where there are designs for it. */
const types = computed(() => Object.values(EventCategoryEnum)
  .filter((category) => category !== EventCategoryEnum.GALLERY)
  .map((category) => ({ category, card: categories.value.find((card) => card.category === category) }))
  .filter(({ card }) => form.kind === 'PLAN' || card?.available)
  .flatMap(({ category, card }) => {
    const label = t(categoryLabelKey(category))
    return card?.types?.length > 1
      ? card.types.map((code) => ({ key: `${category}/${code}`, category, code, label: `${label} · ${t(`onboarding.category.types.${code}`, code)}` }))
      : [{ key: category, category, code: null, label }]
  }))

watch(types, (list) => {
  if (form.type && !list.some((type) => type.key === form.type)) form.type = ''
})

watch(() => props.open, async (open) => {
  if (!open) return
  Object.assign(form, empty(), { organizerId: getUserId() || '' })
  requestId = crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`
  today.value = localDay(new Date())
  tried.value = false
  error.value = ''
  loadCategories()
  // Without the list the person making it leads it, as before.
  if (isOwner.value) team.value = await leadOrganizerService.team().catch(() => [])
}, { immediate: true })

async function create() {
  if (busy.value) return
  tried.value = true
  const type = types.value.find((one) => one.key === form.type)
  if (!form.name || !type || !dateOk.value) {
    const first = !form.name ? 'nae-name' : !type ? 'nae-type' : 'nae-date'
    document.getElementById(first)?.focus()
    return
  }
  busy.value = true
  error.value = ''
  try {
    const event = await eventsService.create({
      name: form.name,
      categoryType: type.category,
      ...(type.code ? { typeCode: type.code } : {}),
      date: form.date,
      status: 'DRAFT',
      username: getUsername(),
      withInvitation: form.kind === 'INVITE',
      clientRequestId: requestId,
      ...(form.organizerId && form.organizerId !== getUserId() ? { organizerId: form.organizerId } : {}),
    })
    emit('close')
    if (form.kind === 'INVITE') {
      selectEvent({ id: event.id, categoryType: type.category, status: 'DRAFT' })
      setInvitationName('')
      await router.push({ name: 'dashboard.invitations', params: { lang: lang.value }, query: { then: 'edit' } })
    } else {
      openEvent({ eventId: event.id, categoryType: type.category, status: 'DRAFT' }, 'guests')
    }
  } catch (failure) {
    error.value = getErrorMessage(failure)
  } finally {
    busy.value = false
  }
}
</script>

<style scoped>
.nae { display: grid; gap: 14px; }
.nae fieldset { display: grid; gap: 8px; margin: 0; padding: 0; border: 0; }
.nae legend, .nae label > span { padding: 0; margin-bottom: 6px; font-weight: 600; font-size: 14px; }
.nae label { display: grid; }
.nae .nae__kind { grid-template-columns: auto 1fr; gap: 10px; align-items: start; padding: 12px; border: 1px solid var(--line, #ddd); border-radius: 12px; cursor: pointer; }
.nae__kind:has(input:checked) { border-color: var(--brand); background: var(--mist-2, #f2f6f3); }
.nae .nae__kind > span { display: grid; margin: 0; font-weight: 400; }
.nae__kind small, .nae__note { opacity: 0.8; font-size: 14px; }
.nae input:not([type='radio']), .nae select { width: 100%; min-height: 44px; padding: 0 12px; border: 1px solid var(--line, #ddd); border-radius: 10px; background: #fff; color: inherit; font: inherit; font-size: 16px; }
.nae [aria-invalid='true'] { border-color: #a4312a; }
.nae p { margin: 0; }
.nae a { display: inline-flex; min-height: 44px; align-items: center; text-decoration: underline; }
.nae__do { min-height: 44px; padding: 0 20px; border: 1px solid var(--line, #ddd); border-radius: 999px; background: transparent; color: inherit; font: inherit; font-weight: 600; cursor: pointer; }
.nae__do--main { background: var(--brand); border-color: var(--brand); color: #fff; }
.nae__do:disabled { opacity: 0.6; cursor: default; }
.nae__error { color: #a4312a; font-size: 14px; }
</style>
