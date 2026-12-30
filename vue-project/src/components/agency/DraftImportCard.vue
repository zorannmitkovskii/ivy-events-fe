<template>
  <section v-if="waiting" class="card draft-import" aria-labelledby="draft-import-title" data-testid="draft-import">
    <div>
      <h2 id="draft-import-title">{{ t('draftImport.title') }}</h2>
      <p>{{ t('draftImport.body', { name }) }}</p>
    </div>
    <button type="button" class="btn btn-ghost btn-sm" data-testid="draft-import-open" @click="open">{{ t('draftImport.action') }}</button>

    <BaseModal :open="asking" :title="t('draftImport.dialogTitle')" @close="close">
      <form id="draft-import-form" class="form" @submit.prevent="confirm">
        <p>{{ t('draftImport.dialogBody', { name }) }}</p>
        <fieldset>
          <legend>{{ t('draftImport.owner') }}</legend>
          <label v-for="option in owners" :key="option" class="owner">
            <input v-model="owner" type="radio" name="draft-owner" :value="option" :disabled="busy" />
            <span>
              <b>{{ t(`draftImport.owners.${option}.title`) }}</b>
              <small>{{ t(`draftImport.owners.${option}.body`) }}</small>
            </span>
          </label>
        </fieldset>
        <p v-if="error" class="error" role="alert">{{ error }}</p>
      </form>
      <template #footer>
        <button type="button" class="action" :disabled="busy" @click="close">{{ t('common.cancel') }}</button>
        <button type="submit" form="draft-import-form" class="action action--main" :disabled="!owner || busy" data-testid="draft-import-confirm">
          {{ t('draftImport.confirm') }}
        </button>
      </template>
    </BaseModal>
  </section>
</template>

<script setup>
/**
 * An invitation this browser holds, offered to somebody who works in an agency
 * (AG-38). Signing in no longer turns it into the agency's event: it is saved
 * only from here, once, to the owner chosen here. Until then it stays on the
 * device.
 */
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import BaseModal from '@/components/ui/BaseModal.vue'
import { hasPendingDraft, importDraft } from '@/composables/useDraftSync'
import { getDraftFullPayload } from '@/store/invitationDraft.store'
import { getErrorMessage } from '@/services/apiError'

const props = defineProps({
  /** Whether they may start an agency event; anybody else keeps the draft as their own. */
  forAgency: { type: Boolean, default: false },
})

const { t } = useI18n()
const route = useRoute()
const router = useRouter()

const waiting = computed(hasPendingDraft)
const name = computed(() => getDraftFullPayload()?.name || t('draftImport.unnamed'))
const owners = computed(() => (props.forAgency ? ['agency', 'personal'] : ['personal']))

const asking = ref(false)
const owner = ref('')
const busy = ref(false)
const error = ref('')

function open() {
  owner.value = ''
  error.value = ''
  asking.value = true
}

function close() {
  if (!busy.value) asking.value = false
}

async function confirm() {
  if (!owner.value || busy.value) return
  busy.value = true
  error.value = ''
  try {
    await router.push(await importDraft(route.params.lang, { personal: owner.value === 'personal' }))
  } catch (failure) {
    error.value = failure?.claimed ? t('draftImport.claimed') : getErrorMessage(failure)
  } finally {
    busy.value = false
  }
}
</script>

<style scoped>
.draft-import {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px 20px;
  margin-bottom: 16px;
}

.draft-import h2 {
  margin: 0;
  font-size: 18px;
}

.draft-import p {
  margin: 4px 0 0;
  color: var(--ink-2);
  font-size: 15px;
  overflow-wrap: anywhere;
}

.form {
  display: grid;
  gap: 16px;
  font-size: 16px;
}

.form p {
  margin: 0;
}

.form fieldset {
  display: grid;
  gap: 10px;
  margin: 0;
  padding: 0;
  border: 0;
}

.form legend {
  margin-bottom: 8px;
  font-weight: 600;
}

.owner {
  display: flex;
  gap: 12px;
  padding: 12px 14px;
  border: 1px solid var(--line);
  border-radius: 12px;
  cursor: pointer;
}

.owner:has(input:checked) {
  border-color: var(--ivy);
  background: var(--mist);
}

.owner input {
  flex: none;
  margin-top: 4px;
}

.owner small {
  display: block;
  color: var(--ink-2);
  font-size: 14px;
}

.error {
  color: var(--rose-ink);
}

.action {
  min-height: 44px;
  padding: 8px 18px;
  border: 1px solid var(--line, #d9d5ca);
  border-radius: 10px;
  background: var(--card, #fff);
  color: var(--ink, #142019);
  font-size: 15px;
}

.action--main {
  border-color: var(--ivy, #1f4d3a);
  background: var(--ivy, #1f4d3a);
  color: var(--on-ivy, #fff);
}

.action:disabled {
  opacity: 0.6;
}

.action:focus-visible {
  outline: 2px solid var(--ivy, #1f4d3a);
  outline-offset: 2px;
}
</style>
