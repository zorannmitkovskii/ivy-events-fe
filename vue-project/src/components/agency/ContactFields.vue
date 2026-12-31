<template>
  <label><span>{{ t('clientCard.personName') }}</span><input v-model.trim="person.name" type="text" maxlength="160" autocomplete="off" :disabled="busy" data-testid="person-name" /></label>
  <label><span>{{ t('clientCard.role') }}</span><input v-model.trim="person.role" type="text" maxlength="80" :placeholder="t('clientCard.rolePh')" :disabled="busy" data-testid="person-role" /></label>
  <label><span>{{ t('crm.form.phone') }}</span><input v-model.trim="person.phone" type="tel" maxlength="40" autocomplete="off" :disabled="busy" /></label>
  <label><span>{{ t('crm.email') }}</span><input v-model.trim="person.email" type="email" maxlength="200" autocomplete="off" :disabled="busy" /></label>
  <p class="do">
    <button type="submit" class="act act--main" :disabled="busy || !person.name" data-testid="person-save">{{ t('crm.form.save') }}</button>
    <button type="button" class="act" :disabled="busy" @click="$emit('cancel')">{{ t('common.cancel') }}</button>
  </p>
</template>

<script setup>
/** One of a client's people, being written down or corrected (AG-68). */
import { useI18n } from 'vue-i18n'

defineProps({ busy: { type: Boolean, default: false } })
defineEmits(['cancel'])
const person = defineModel({ type: Object, required: true })
const { t } = useI18n()
</script>

<style scoped>
.do { display: flex; flex-wrap: wrap; gap: 8px; margin: 0; }
</style>
