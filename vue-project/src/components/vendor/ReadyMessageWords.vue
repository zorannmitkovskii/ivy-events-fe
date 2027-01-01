<template>
  <BaseModal :open="true" :title="t('readyMessage.wordsTitle')" @close="$emit('close')">
    <form id="ready-words" class="words" @submit.prevent="save">
      <div class="pair">
        <label>{{ t('readyMessage.about') }}<select v-model="kind"><option v-for="(_, one) in READY_KINDS" :key="one" :value="one">{{ t(`readyMessage.kind.${one}`) }}</option></select></label>
        <label>{{ t('readyMessage.language') }}<select v-model="language"><option v-for="one in ['mk', 'sq', 'en']" :key="one" :value="one">{{ t(`readyMessage.lang.${one}`) }}</option></select></label>
      </div>
      <label>{{ t('readyMessage.text') }}<textarea ref="field" v-model="body" rows="9" maxlength="3000" required data-testid="words-body"></textarea></label>
      <p class="muted">{{ t('readyMessage.placesHint') }}</p>
      <div class="places"><button v-for="one in READY_KINDS[kind].places" :key="one" type="button" class="btn btn-ghost btn-xs" @click="put(one)">{{ t(`readyMessage.place.${one}`) }}</button></div>
      <p v-if="error" class="error" role="alert">{{ error }}</p>
      <p v-else-if="saved" class="muted" role="status">{{ t('readyMessage.saved') }}</p>
    </form>
    <template #footer>
      <button v-if="sheet?.own" type="button" class="btn btn-ghost btn-sm" :disabled="busy" @click="drop">{{ t('readyMessage.back') }}</button>
      <button type="submit" form="ready-words" class="btn btn-primary btn-sm" :disabled="busy || !sheet || body === sheet.body">{{ t('common.save') }}</button>
    </template>
  </BaseModal>
</template>

<script setup>
/** The vendor's own wording by kind and language; what was already sent or waits keeps its words (VD-62). */
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import BaseModal from '@/components/ui/BaseModal.vue'
import { READY_KINDS } from '@/config/readyMessages.js'
import { getErrorMessage } from '@/services/apiError'
import { vendorMessagesService } from '@/services/vendorMessages.service'

const props = defineProps({ start: { type: String, default: 'ANSWER' }, lang: { type: String, default: 'mk' } })
const emit = defineEmits(['close', 'changed'])

const { t } = useI18n()
const kind = ref(props.start)
const language = ref(props.lang)
const sheets = ref([])
const body = ref('')
const field = ref(null)
const busy = ref(false)
const saved = ref(false)
const error = ref('')

const sheet = computed(() => sheets.value.find((one) => one.kind === kind.value && one.lang === language.value))
watch(sheet, (one) => { body.value = one?.body ?? '' })
watch([kind, language], () => { saved.value = false; error.value = '' })

/** Where the cursor stands, so nobody has to type the braces. */
async function put(name) {
  const { selectionStart: from, selectionEnd: to } = field.value
  body.value = `${body.value.slice(0, from)}{${name}}${body.value.slice(to)}`
  await nextTick()
  field.value.focus()
  field.value.setSelectionRange(from + name.length + 2, from + name.length + 2)
}

async function run(what) {
  busy.value = true
  error.value = ''
  try {
    sheets.value = await what()
    return true
  } catch (failure) {
    error.value = getErrorMessage(failure)
    return false
  } finally {
    busy.value = false
  }
}
async function change(what) {
  saved.value = await run(what)
  if (saved.value) emit('changed')
}
const save = () => change(() => vendorMessagesService.write(kind.value, language.value, body.value))
const drop = () => change(() => vendorMessagesService.drop(kind.value, language.value))
onMounted(() => run(() => vendorMessagesService.sheets()))
</script>

<style scoped>
.words { display: grid; gap: 12px; }
.words label { display: grid; gap: 4px; color: var(--ink-2); font-size: 13px; }
.words select, .words textarea { width: 100%; min-height: 44px; padding: 8px 10px; border: 1px solid var(--line); border-radius: 8px; background: var(--card); color: var(--ink); font: inherit; font-size: 14px; }
.pair { display: grid; grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)); gap: 12px; }
.places { display: flex; flex-wrap: wrap; gap: 6px; }
.muted { margin: 0; color: var(--ink-3); font-size: 13px; }
.error { margin: 0; color: var(--rose-ink); }
</style>
