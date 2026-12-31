<template>
  <section ref="box" class="known" role="status">
    <b>{{ t('vendorWork.entry.known') }}</b>
    <div v-for="one in known" :key="one.clientId || one.inquiryId" class="known__row">
      <span>{{ one.name || t('inbox.someone') }}<small>{{ [one.phone, one.email].filter(Boolean).join(' · ') }} · {{ t('vendorWork.clients.requests', { n: one.inquiries }) }}</small></span>
      <button type="button" class="btn btn-ghost btn-sm" :disabled="busy" data-testid="entry-same" @click="$emit('same', one)">{{ t('vendorWork.entry.same') }}</button>
    </div>
    <button type="button" class="btn btn-ghost btn-sm" :disabled="busy" data-testid="entry-separate" @click="$emit('separate')">{{ t('vendorWork.entry.separate') }}</button>
  </section>
</template>

<script setup>
/** Asks whose a contact is that the vendor has already; nothing is joined without the answer (VD-33). */
import { onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'

defineProps({ known: { type: Array, required: true }, busy: { type: Boolean, default: false } })
defineEmits(['same', 'separate'])
const { t } = useI18n()
const box = ref(null)
// On a phone the question is below the fields.
onMounted(() => box.value?.scrollIntoView?.({ block: 'nearest' }))
</script>

<style scoped>
.known { display: grid; gap: 10px; justify-items: start; padding: 14px; border: 1px solid var(--line); border-radius: 12px; background: var(--mist-2); }
.known__row { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; width: 100%; }
.known__row small { display: block; color: var(--ink-3); }
</style>
