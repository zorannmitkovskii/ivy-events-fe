<template>
  <div class="mam">
    <p v-if="loading" class="mam__note" role="status">{{ t('memberAccess.loading') }}</p>
    <p v-else-if="failed" class="mam__note" role="alert">
      {{ t('memberAccess.failed') }}
      <button type="button" class="mam__retry" @click="load">{{ t('memberAccess.retry') }}</button>
    </p>

    <template v-else-if="access">
      <table class="mam__table">
        <caption class="mam__caption">{{ t('memberAccess.caption') }}</caption>
        <thead>
          <tr>
            <th scope="col">{{ t('memberAccess.area') }}</th>
            <th v-for="action in ACTIONS" :key="action" scope="col">{{ t(`memberAccess.action.${action}`) }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in access.rows" :key="row.area">
            <th scope="row">{{ t(`memberAccess.areas.${row.area}`) }}</th>
            <td v-for="action in ACTIONS" :key="action" :data-label="t(`memberAccess.action.${action}`)">
              <span v-if="!row[action]" class="mam__none" :aria-label="t('memberAccess.noSuch')">—</span>
              <template v-else>
                <b :class="['mam__level', row[action].level]">{{ levelOf(row[action]) }}</b>
                <small>{{ sourceOf(row[action]) }}</small>
              </template>
            </td>
          </tr>
        </tbody>
      </table>

      <p v-if="access.events.length" class="mam__note">
        {{ t('memberAccess.onEvents') }}
        <template v-for="(event, i) in access.events" :key="event.id">
          <template v-if="i">, </template>{{ event.name }}<template v-if="event.leads"> ({{ t('memberAccess.leads') }})</template>
        </template>
      </p>
      <p v-else class="mam__note">{{ t('memberAccess.noEvents') }}</p>
    </template>
  </div>
</template>

<script setup>
/**
 * What a colleague may really do and what gives it to them (AG-52). Read only:
 * the agency's permissions are ticked above it, those of an event on the event.
 */
import { onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { privilegesService } from '@/services/privileges.service'

const ACTIONS = ['view', 'edit', 'export', 'approve']

const props = defineProps({ userId: { type: String, required: true } })
const { t, te } = useI18n()

const access = ref(null)
const loading = ref(true)
const failed = ref(false)

async function load() {
  loading.value = true
  failed.value = false
  try {
    const response = await privilegesService.access(props.userId)
    access.value = response?.data?.data ?? response?.data ?? null
  } catch {
    failed.value = true
  } finally {
    loading.value = false
  }
}
onMounted(load)
defineExpose({ load })

function levelOf(cell) {
  return cell.level === 'SOME'
    ? t('memberAccess.level.SOME', { n: cell.events, of: cell.of })
    : t(`memberAccess.level.${cell.level}`)
}

function sourceOf(cell) {
  if (cell.source !== 'PRIVILEGE') return t(`memberAccess.source.${cell.source}`)
  const key = `privileges.names.${cell.privilege}`
  return t('memberAccess.source.PRIVILEGE', { name: te(key) ? t(key) : cell.privilege })
}
</script>

<style scoped>
.mam { margin-top: 14px; }
.mam__table { width: 100%; border-collapse: collapse; font-size: 14px; }
.mam__caption { padding-bottom: 8px; text-align: left; font-size: 13px; color: var(--ink-3, #5f6a64); }
.mam__table th, .mam__table td { padding: 9px 10px; border-top: 1px solid var(--line, #dce3dc); text-align: left; vertical-align: top; }
.mam__table thead th { font-size: 12.5px; color: var(--ink-3, #5f6a64); }
.mam__table small { display: block; font-size: 12px; color: var(--ink-3, #5f6a64); }
.mam__level.ALL { color: #1f5b3a; }
.mam__level.SOME { color: #7a5412; }
.mam__level.NONE { color: #8a4530; }
.mam__none { color: var(--ink-3, #5f6a64); }
.mam__note { margin: 10px 0 0; font-size: 13.5px; color: var(--ink-2, #4a544e); overflow-wrap: anywhere; }
.mam__retry { min-height: 44px; padding: 0 8px; border: 0; background: none; color: inherit; text-decoration: underline; cursor: pointer; }

@media (max-width: 720px) {
  .mam__table, .mam__table tbody, .mam__caption { display: block; }
  .mam__table thead { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
  .mam__table tr { display: grid; grid-template-columns: 1fr 1fr; padding: 10px 0; border-top: 1px solid var(--line, #dce3dc); }
  .mam__table tbody th { grid-column: 1 / -1; }
  .mam__table th, .mam__table td { border: 0; padding: 5px 0; }
  .mam__table td::before { content: attr(data-label); display: block; font-size: 12px; color: var(--ink-3, #5f6a64); }
}
</style>
