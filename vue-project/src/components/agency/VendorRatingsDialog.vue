<template>
  <BaseModal :open="!!vendor" :title="t('vendorRating.of', { vendor: vendor?.name })" @close="$emit('close')">
    <template v-if="summary">
      <p class="sum">{{ MARKS.map((mark) => `${t(`vendorRating.${mark}`)} ${decimal(summary[mark])}`).join(' · ') }}</p>
      <ul>
        <li v-for="(one, i) in summary.ratings" :key="i" data-testid="vendor-rating">
          <b>{{ MARKS.map((mark) => `${t(`vendorRating.${mark}`)} ${one.marks[mark]}`).join(' · ') }}</b>
          <p v-if="one.marks.comment">{{ one.marks.comment }}</p>
          <small>{{ [one.service, dayText(one.date, locale), one.author].filter(Boolean).join(' · ') }}</small>
          <router-link v-if="one.eventId" :to="{ path: `/${locale}/dashboard/events/quotes`, query: { eventId: one.eventId } }">{{ one.event }}</router-link>
        </li>
      </ul>
    </template>
    <p class="private">{{ t('vendorRating.hint') }}</p>
  </BaseModal>
</template>

<script setup>
/** What the agency's people said of one of its vendors (AG-90). */
import { useI18n } from 'vue-i18n'
import BaseModal from '@/components/ui/BaseModal.vue'
import { dayText } from '@/composables/useAdminNames'

defineProps({ vendor: { type: Object, default: null }, summary: { type: Object, default: null } })
defineEmits(['close'])
const { t, locale } = useI18n()
const MARKS = ['punctuality', 'quality', 'price']
const decimal = (n) => Number(n).toLocaleString(locale.value, { minimumFractionDigits: 1, maximumFractionDigits: 1 })
</script>

<style scoped>
.sum { margin: 0 0 8px; font-weight: 600; }
ul { margin: 0; padding: 0; list-style: none; }
li { padding: 12px 0; border-top: 1px solid var(--line, #ddd); overflow-wrap: anywhere; }
li p { margin: 4px 0; white-space: pre-line; }
li small { display: block; font-size: 14px; opacity: 0.85; }
li a { display: inline-flex; align-items: center; min-height: 44px; color: inherit; text-decoration: underline; }
.private { margin: 8px 0 0; font-size: 14px; opacity: 0.85; }
</style>
