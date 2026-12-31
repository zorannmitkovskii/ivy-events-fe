<template>
  <span class="tags">
    <span :class="['tag', { 'tag--quiet': isDraftEvent(row) }]" data-testid="event-state">{{ state }}</span>
    <span v-if="awaitsPayment" class="tag tag--quiet" data-testid="event-payment">{{ t('agencyWork.status.PENDING') }}</span>
    <template v-if="row.invitation && row.categoryType !== 'GALLERY'">
      <span class="tag tag--quiet" data-testid="event-invitation">{{ t(`agencyWork.invitation.${row.invitation}`) }}</span>
      <button
        v-if="row.invitation === 'NONE' && row.mayEditInvitation"
        type="button"
        class="tag-add"
        :aria-label="`${t('agencyWork.invitation.add')}: ${row.name}`"
        data-testid="event-add-invitation"
        @click.stop="openEvent(row, 'invitations?then=edit')"
        @keydown.enter.stop
      >{{ t('agencyWork.invitation.add') }}</button>
    </template>
  </span>
</template>

<script setup>
/** How an agency's event is worked on, and whether it has an invitation (AG-08): the same in the table and the cards. */
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { isDraftEvent } from '@/utils/agencyFormat.js'
import { useOpenAgencyEvent } from '@/composables/useOpenAgencyEvent'

const props = defineProps({ row: { type: Object, required: true } })
const { t } = useI18n()
const { openEvent } = useOpenAgencyEvent()

/** An invitation waiting to be paid does not stop the planning, so it is said beside it (AG-14). */
const awaitsPayment = computed(() => props.row.status === 'PENDING' && !!props.row.planning && !props.row.cancelled)

/** Planning decides, except where the event itself has stopped or ended. */
const state = computed(() => {
  const { status, planning, cancelled } = props.row
  if (cancelled) return t('agencyWork.status.CANCELLED')
  if (['COMPLETED', 'SUSPENDED'].includes(status) || !planning) return t(`agencyWork.status.${status}`)
  return t(`agencyWork.status.${planning === 'DRAFT' ? 'DRAFT' : 'ACTIVE'}`)
})
</script>

<style scoped>
.tags {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  margin-top: 6px;
}

.tag {
  padding: 2px 8px;
  border-radius: 7px;
  background: var(--mist);
  color: var(--ivy);
  font-size: 12px;
  font-weight: 700;
  white-space: nowrap;
}

.tag--quiet {
  background: var(--slate-soft, #eef0ee);
  color: var(--ink-2);
}

.tag-add {
  min-height: 28px;
  padding: 2px 4px;
  border: 0;
  background: none;
  color: var(--ivy);
  font: inherit;
  font-size: 12.5px;
  font-weight: 700;
  text-decoration: underline;
  text-underline-offset: 3px;
  cursor: pointer;
}

.tag-add:focus-visible {
  outline: 3px solid var(--gold);
  outline-offset: 2px;
}
</style>
