<template>
  <details class="open-form">
    <summary data-testid="open-vendor">{{ t('vendorOpen.title') }}</summary>
    <p class="hint">{{ t('vendorOpen.hint') }}</p>

    <form @submit.prevent="submit">
      <label class="field"><span>{{ t('vendorJoin.businessName') }}</span><input v-model.trim="draft.name" required maxlength="160" /></label>
      <label class="field">
        <span>{{ t('vendorStatus.type') }}</span>
        <select v-model="draft.type" required>
          <option value="" disabled>{{ t('vendorJoin.choose') }}</option>
          <option v-for="type in codes" :key="type" :value="type">{{ t(`vendorType.${type}`) }}</option>
        </select>
      </label>
      <label class="field"><span>{{ t('vendorJoin.city') }}</span><input v-model.trim="draft.city" required maxlength="120" /></label>
      <label class="field"><span>{{ t('vendorOwner.email') }}</span><input v-model.trim="draft.email" type="email" required autocomplete="off" /></label>
      <label class="field"><span>{{ t('vendorOwner.firstName') }}</span><input v-model.trim="draft.firstName" required autocomplete="off" /></label>
      <label class="field"><span>{{ t('vendorOwner.lastName') }}</span><input v-model.trim="draft.lastName" required autocomplete="off" /></label>
      <button class="btn" type="submit" :disabled="saving">{{ saving ? t('vendorOwner.saving') : t('vendorOpen.submit') }}</button>
    </form>

    <p v-if="done" class="done" role="status" data-testid="open-vendor-done">{{ done }}</p>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
  </details>
</template>

<script setup>
/** A vendor Ivy brings in itself: the draft and its owner's account in one step. */
import { reactive, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { getErrorMessage } from '@/services/apiError'
import { vendorApplicationService } from '@/services/vendorDirectory.service'
import { useVendorTypes } from '@/composables/usePublicCatalog'

const emit = defineEmits(['opened'])

const EMPTY = { name: '', type: '', city: '', email: '', firstName: '', lastName: '' }

const { t } = useI18n()
const { codes, load } = useVendorTypes()
load()

const draft = reactive({ ...EMPTY })
const saving = ref(false)
const done = ref('')
const error = ref('')

async function submit() {
  saving.value = true
  done.value = ''
  error.value = ''
  try {
    await vendorApplicationService.open({ ...draft })
    done.value = t('vendorOpen.done', { vendor: draft.name, email: draft.email })
    Object.assign(draft, EMPTY)
    emit('opened')
  } catch (e) {
    error.value = getErrorMessage(e)
  } finally {
    saving.value = false
  }
}
</script>

<style scoped>
.open-form { padding: 16px; border-radius: 10px; background: var(--surface); border: 1px solid var(--line); }
.open-form summary { padding: 0; font-size: 17px; }
.hint { margin: 8px 0 12px; font-size: 13px; color: var(--ink-2); }
form { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 10px; max-width: 720px; }
.field { display: flex; flex-direction: column; gap: 4px; font-size: 12.5px; }
.field input, .field select { min-height: 40px; padding: 8px 10px; border: 1px solid var(--line-2); border-radius: 8px; font-size: 13.5px; background: var(--surface); }
.btn { grid-column: 1 / -1; justify-self: start; padding: 11px 16px; border: 0; border-radius: 8px; background: var(--brand); color: var(--on-ivy); font-size: 14px; cursor: pointer; }
.btn:disabled { opacity: .55; }
.done { margin: 10px 0 0; font-size: 13px; color: var(--success); }
.error { margin: 10px 0 0; font-size: 13px; color: var(--error); }
</style>
