<template>
  <EmptyState v-if="failed" tone="error" :title="$t('adminList.failed')" :body="reason" data-testid="list-failed">
    <template #action><button type="button" class="btn btn-ghost btn-sm" @click="$emit('retry')">{{ $t('adminList.retry') }}</button></template>
  </EmptyState>
  <EmptyState v-else-if="filtered" tone="no-results" :title="noMatch || $t('adminList.noMatch')" data-testid="list-no-match">
    <template #action><button type="button" class="btn btn-ghost btn-sm" @click="$emit('clear')">{{ $t('adminList.clear') }}</button></template>
  </EmptyState>
  <EmptyState v-else tone="no-results" :title="empty" data-testid="list-empty" />
</template>

<script setup>
import EmptyState from '@/components/ui/EmptyState.vue'

/** Why an admin list shows no rows: the load failed, the filters fit none, or there are none yet (AD-19). */
// "None yet" keeps the look it had: the plus of `first-run` reads as a button.
defineProps({
  failed: { type: Boolean, default: false },
  reason: { type: String, default: '' },
  filtered: { type: Boolean, default: false },
  empty: { type: String, required: true },
  /** Said instead of the general "nothing matches". */
  noMatch: { type: String, default: '' },
})
defineEmits(['retry', 'clear'])
</script>
