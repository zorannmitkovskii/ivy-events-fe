<template>
  <section v-if="waiting.length || error" class="closings" :data-testid="`${words}-closings`">
    <h2>{{ t(`${words}Closing.adminTitle`) }}</h2>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <article v-for="one in waiting" :key="one.id">
      <h3>{{ one.agency ?? one.vendor }}</h3>
      <p>{{ one.reason || '—' }}</p>
      <ClosingSurvey :survey="one.survey" :words="words" />
      <label v-if="one.survey.open"><input v-model="reviewed[one.id]" type="checkbox" /> {{ t(`${words}Closing.reviewed`) }}</label>
      <label>{{ t(`${words}Closing.note`) }}<textarea v-model="notes[one.id]" rows="2" maxlength="1000"></textarea></label>
      <div class="acts">
        <button type="button" class="btn btn-primary btn-sm" :disabled="busy || (one.survey.open && !reviewed[one.id])" @click="close(one)">{{ t(`${words}Closing.close`) }}</button>
        <button type="button" class="btn btn-ghost btn-sm" :disabled="busy" @click="decide('refuse', one)">{{ t(`${words}Closing.refuse`) }}</button>
      </div>
    </article>
  </section>
</template>

<script setup>
/** Agencies whose owners asked to close them; closing is a suspension and deletes nothing (AG-124). */
import { onMounted, reactive, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import ClosingSurvey from '@/components/agency/ClosingSurvey.vue'
import { confirmDialog } from '@/composables/useConfirm'
import { agencyHandoverService, vendorHandoverService } from '@/services/agencyHandover.service'
import { getErrorMessage } from '@/services/apiError'

const props = defineProps({
  /** Which words: an agency's, or a vendor's business profile (VD-77). */
  words: { type: String, default: 'agency' },
})
const service = props.words === 'vendor' ? vendorHandoverService : agencyHandoverService
const emit = defineEmits(['changed'])
const { t } = useI18n()
const waiting = ref([])
const reviewed = reactive({})
const notes = reactive({})
const busy = ref(false)
const error = ref('')

async function run(work) {
  busy.value = true
  error.value = ''
  try {
    const found = await work()
    waiting.value = Array.isArray(found) ? found : []
    return true
  } catch (failure) {
    error.value = getErrorMessage(failure)
    return false
  } finally {
    busy.value = false
  }
}
onMounted(() => run(service.waiting))

const decide = async (what, one) => {
  if (await run(() => service[what](one.id, { reviewed: Boolean(reviewed[one.id]), note: notes[one.id]?.trim() || null }))) emit('changed')
}
async function close(one) {
  if (await confirmDialog(t(`${props.words}Closing.closeSure`, { name: one.agency ?? one.vendor }), { danger: true, confirmLabel: t(`${props.words}Closing.close`) })) await decide('close', one)
}
</script>

<style scoped>
.closings { margin-bottom: 24px; padding: 18px; border: 1px solid var(--line, #d9ded9); border-radius: 12px; }
.closings h2 { margin: 0 0 10px; font-size: 18px; }
.closings label { display: block; margin: 8px 0; font-size: 14px; }
.closings textarea { display: block; width: 100%; max-width: 560px; margin-top: 4px; }
.acts { display: flex; flex-wrap: wrap; gap: 10px; }
.error { color: var(--rose-ink, #9b2c2c); }
</style>
