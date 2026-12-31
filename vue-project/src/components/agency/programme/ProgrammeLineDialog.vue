<template>
  <BaseModal :open="open" :title="line ? t('dayProgramme.edit') : t('dayProgramme.add')" @close="$emit('close')">
    <form id="programme-line" class="form" novalidate @submit.prevent="save">
      <label class="wide">
        <span>{{ kind ? t('dayProgramme.more', { type: kind }) : `${t('dayProgramme.name')} *` }}</span>
        <input id="line-title" v-model="form.title" class="input" type="text" maxlength="300" :aria-invalid="problem && !named ? 'true' : undefined" />
      </label>
      <label><span>{{ t('dayProgramme.startsAt') }} *</span><input id="line-from" v-model="form.startsAt" class="input" type="time" /></label>
      <label><span>{{ t('dayProgramme.endsAt') }}</span><input id="line-to" v-model="form.endsAt" class="input" type="time" /><small v-if="past">{{ t('dayProgramme.endsNextDay') }}</small></label>
      <label class="wide check"><input id="line-next-day" v-model="form.nextDay" type="checkbox" /><span>{{ t('dayProgramme.nextDay') }}</span></label>
      <label class="wide">
        <span>{{ t('dayProgramme.visibility') }}</span>
        <select id="line-visibility" v-model="form.visibility" class="input">
          <option value="TEAM">{{ t('dayProgramme.forTeam') }}</option>
          <option value="PUBLIC">{{ t('dayProgramme.forGuests') }}</option>
        </select>
        <small>{{ form.visibility === 'TEAM' ? t('dayProgramme.forTeamHint') : t('dayProgramme.forGuestsHint') }}</small>
      </label>
      <label><span>{{ t('dayProgramme.space') }}</span><input id="line-space" v-model="form.space" class="input" type="text" maxlength="160" :list="ids.spaces" /></label>
      <label><span>{{ t('dayProgramme.vendor') }}</span><input id="line-vendor" v-model="form.vendor" class="input" type="text" maxlength="160" :list="ids.vendors" /></label>
      <label><span>{{ t('dayProgramme.responsible') }}</span><input id="line-responsible" v-model="form.responsible" class="input" type="text" maxlength="160" :list="ids.people" /></label>
      <label><span>{{ t('dayProgramme.phone') }}</span><input id="line-phone" v-model="form.contactPhone" class="input" type="tel" maxlength="40" /></label>
      <label class="wide"><span>{{ t('dayProgramme.preparation') }}</span><textarea id="line-preparation" v-model="form.preparation" class="input" rows="2" maxlength="2000"></textarea></label>
      <label class="wide"><span>{{ t('dayProgramme.note') }}</span><textarea id="line-note" v-model="form.note" class="input" rows="2" maxlength="2000"></textarea></label>
      <p class="wide hint">{{ t('dayProgramme.private') }}</p>
      <p v-if="problem" class="err wide" role="alert">{{ problem }}</p>
      <datalist :id="ids.people"><option v-for="one in people" :key="one" :value="one" /></datalist>
      <datalist :id="ids.vendors"><option v-for="one in vendors" :key="one" :value="one" /></datalist>
      <datalist :id="ids.spaces"><option v-for="one in spaces" :key="one" :value="one" /></datalist>
    </form>
    <template #footer>
      <ButtonMain v-if="line" class="delete" variant="danger" type="button" data-testid="line-delete" @click="$emit('remove', line)">{{ t('common.delete') }}</ButtonMain>
      <ButtonMain variant="outline" type="button" @click="$emit('close')">{{ t('common.cancel') }}</ButtonMain>
      <ButtonMain variant="main" type="submit" form="programme-line" :loading="busy">{{ t('common.save') }}</ButtonMain>
    </template>
  </BaseModal>
</template>

<script setup>
/** One activity of the day: when, where, who and what has to be ready (AG-103). */
import { computed, reactive, ref, useId, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import BaseModal from '@/components/ui/BaseModal.vue'
import ButtonMain from '@/components/generic/ButtonMain.vue'
import { programmeService } from '@/services/programme.service'
import { getErrorMessage } from '@/services/apiError'
import { useLineText } from './useLineText'

const props = defineProps({
  open: { type: Boolean, default: false },
  eventId: { type: String, required: true },
  line: { type: Object, default: null },
  people: { type: Array, default: () => [] },
  vendors: { type: Array, default: () => [] },
  spaces: { type: Array, default: () => [] },
})
const emit = defineEmits(['close', 'saved', 'remove'])

const { t } = useI18n()
const { typeOf } = useLineText()
const uid = useId()
const ids = { people: `${uid}-people`, vendors: `${uid}-vendors`, spaces: `${uid}-spaces` }

const EMPTY = { title: '', startsAt: '', endsAt: '', nextDay: false, visibility: 'TEAM', space: '', vendor: '', responsible: '', contactPhone: '', preparation: '', note: '' }
const form = reactive({ ...EMPTY })
const busy = ref(false)
const problem = ref('')

const kind = computed(() => (props.line ? typeOf(props.line) : ''))
const named = computed(() => Boolean(form.title.trim() || kind.value))
const past = computed(() => Boolean(form.endsAt && form.startsAt && form.endsAt < form.startsAt))

watch(() => props.open, (open) => {
  if (!open) return
  problem.value = ''
  for (const key of Object.keys(EMPTY)) form[key] = props.line?.[key] ?? EMPTY[key]
}, { immediate: true })

async function save() {
  if (busy.value) return
  problem.value = !named.value ? t('dayProgramme.nameNeeded')
    : !form.startsAt ? t('dayProgramme.startNeeded')
    : form.startsAt === form.endsAt ? t('dayProgramme.sameTimes') : ''
  if (problem.value) return
  busy.value = true
  try {
    await programmeService.save(props.eventId, props.line?.id, { ...form, endsAt: form.endsAt || null })
    emit('saved')
  } catch (error) {
    problem.value = getErrorMessage(error)
  } finally {
    busy.value = false
  }
}
</script>

<style scoped src="../../dashboard/budget/budget-form.css"></style>
<style scoped>
.form .check { display: flex; align-items: center; gap: 10px; min-height: 32px; }
.check input { width: 20px; height: 20px; accent-color: var(--ivy); }
.hint { font-size: 13px; color: var(--ink-3); }
.delete { margin-right: auto; }
textarea.input { resize: vertical; }
</style>
