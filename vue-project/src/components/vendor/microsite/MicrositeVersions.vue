<template>
  <section v-if="rows.length" class="versions" data-testid="microsite-versions">
    <h3>{{ t('micrositeVersions.title') }}</h3>
    <ul>
      <li v-for="row in rows" :key="row.number">
        <span><b>{{ t('micrositeVersions.number', { number: row.number }) }} · {{ t(`vendorWork.microsite.theme.${row.theme}.name`) }}</b>
          <small>{{ momentText(row.publishedAt, locale) }}</small></span>
        <small v-if="row.live && published">{{ t('micrositeVersions.live') }}</small>
        <button v-else-if="!row.live" type="button" class="btn btn-ghost btn-xs" :disabled="busy" @click="restore(row)">{{ t('micrositeVersions.restore') }}</button>
      </li>
    </ul>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
  </section>
</template>

<script setup>
/** What was published before, to be taken back into the draft; never straight to the visitors (VD-67). */
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { momentText } from '@/composables/useAdminNames'
import { confirmDialog } from '@/composables/useConfirm'
import { getErrorMessage } from '@/services/apiError'
import { unwrap, vendorWorkspaceService } from '@/services/vendorWorkspace.service'

const props = defineProps({ version: { type: Number, default: null }, published: { type: Boolean, default: false } })
const emit = defineEmits(['restored'])

const { t, locale } = useI18n()
const rows = ref([])
const busy = ref(false)
const error = ref('')

watch(() => props.version, async (number) => {
  if (!number) return
  try {
    rows.value = unwrap(await vendorWorkspaceService.micrositeVersions()) ?? []
  } catch {
    // The list is a help, not the page: without it everything else still works.
    rows.value = []
  }
}, { immediate: true })

async function restore(row) {
  if (!(await confirmDialog(t('micrositeVersions.restoreAsk', { number: row.number }), { confirmLabel: t('micrositeVersions.restore') }))) return
  busy.value = true
  error.value = ''
  try {
    emit('restored', unwrap(await vendorWorkspaceService.restoreMicrosite(row.number)))
  } catch (failure) {
    error.value = getErrorMessage(failure)
  } finally {
    busy.value = false
  }
}
</script>

<style scoped>
.versions { margin-top: 20px; padding-top: 16px; border-top: 1px solid var(--line); }
.versions h3 { margin: 0 0 6px; font-size: 15px; }
.versions ul { margin: 0; padding: 0; list-style: none; }
.versions li { display: flex; align-items: center; justify-content: space-between; gap: 10px; min-height: 48px; border-top: 1px solid var(--line); font-size: 14px; }
.versions li:first-child { border-top: 0; }
.versions small { display: block; color: var(--ink-3); }
.error { color: var(--rose-ink); }
</style>
