<template>
  <BaseModal :open="open" :title="t('approvals.ask')" @close="$emit('close')">
    <form id="ask-approval" class="form" novalidate @submit.prevent="send">
      <label class="wide"><span>{{ t('approvals.what') }} *</span>
        <select v-model="form.kind" class="input" data-testid="approval-kind">
          <option v-for="kind in APPROVAL_KINDS" :key="kind" :value="kind">{{ t(`approvals.kind.${kind}`) }}</option>
        </select></label>
      <label v-if="form.kind === 'CONCEPT' && concepts.length" class="wide"><span>{{ t('approvals.concept') }} *</span>
        <select v-model="form.itemId" class="input" data-testid="approval-concept">
          <option v-for="one in concepts" :key="one.id" :value="one.id">{{ one.name }}</option>
        </select></label>
      <label><span>{{ t('approvals.whom') }} *</span>
        <select v-model="form.who" class="input" data-testid="approval-who">
          <option v-for="one in approvers" :key="one.spaceId ?? OWNER" :value="one.spaceId ?? OWNER">{{ one.name || t('approvals.couple') }}{{ one.waiting ? ` (${t('approvals.notInside')})` : '' }}</option>
        </select></label>
      <label><span>{{ t('approvals.due') }}</span><DateInput v-model="form.dueDate" input-class="input" /></label>
      <label v-if="form.kind === 'MENU'" class="wide"><span>{{ t('approvals.menuText') }}{{ draft ? '' : ' *' }}</span><textarea v-model="form.text" class="input" rows="6" maxlength="10000" data-testid="approval-text"></textarea></label>
      <label class="wide"><span>{{ t('approvals.note') }}</span><textarea v-model="form.note" class="input" rows="2" maxlength="2000"></textarea></label>
      <section class="wide seen" data-testid="approval-draft">
        <h3>{{ t('approvals.willSee') }}</h3>
        <p v-if="loading" role="status">{{ t('common.loading') }}</p>
        <ApprovalContent v-else-if="shown" :kind="form.kind" :content="shown" />
        <p v-else>{{ t(`approvals.empty${form.kind}`) }}</p>
        <p v-if="shown && form.kind !== 'MENU'" class="quiet">{{ t(`approvals.leftOut${form.kind}`) }}</p>
      </section>
    </form>
    <p v-if="problem" class="err" role="alert">{{ problem }}</p>
    <template #footer>
      <ButtonMain variant="outline" type="button" @click="$emit('close')">{{ t('common.cancel') }}</ButtonMain>
      <ButtonMain variant="main" type="submit" form="ask-approval" :loading="busy" :disabled="!shown || loading" data-testid="approval-send">{{ t('approvals.send') }}</ButtonMain>
    </template>
  </BaseModal>
</template>

<script setup>
/** Sends one version to one person. What they will see is shown first, as the server will keep it (AG-77). */
import { computed, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import BaseModal from '@/components/ui/BaseModal.vue'
import ButtonMain from '@/components/generic/ButtonMain.vue'
import DateInput from '@/components/generic/DateInput.vue'
import ApprovalContent from '@/components/clientspace/ApprovalContent.vue'
import { APPROVAL_KINDS } from '@/config/approvalKinds'
import { getErrorMessage } from '@/services/apiError'
import { crmService } from '@/services/crm.service'
import { collectionsService } from '@/services/planning.service'

const OWNER = 'owner'
const props = defineProps({
  open: Boolean,
  eventId: { type: String, required: true },
  approvers: { type: Array, required: true },
  /** Asked again: what kind, and of whom. */
  again: { type: Object, default: null },
})
const emit = defineEmits(['close', 'sent'])
const { t } = useI18n()

const form = reactive({})
/** What is put together on the inspiration board. */
const concepts = ref([])
const draft = ref(null)
const loading = ref(false)
const busy = ref(false)
const problem = ref('')

/** The menu may be only words, so what is written shows as it is typed. */
const shown = computed(() => {
  const text = form.kind === 'MENU' ? form.text?.trim() || null : null
  return draft.value ? { ...draft.value, ...(form.kind === 'MENU' && { text }) } : text ? { dishes: [], text } : null
})

watch(() => props.open, (open) => {
  if (!open) return
  problem.value = ''
  Object.assign(form, { kind: props.again?.kind ?? APPROVAL_KINDS[0], who: props.approvers[0]?.spaceId ?? OWNER, dueDate: '', text: props.again?.text ?? '', note: '', itemId: props.again?.itemId ?? '' })
}, { immediate: true })

watch(() => props.open && [form.kind, form.kind === 'CONCEPT' ? form.itemId : ''].join(':'), async (asked) => {
  if (!asked) return
  const kind = form.kind
  const current = () => asked === [form.kind, form.kind === 'CONCEPT' ? form.itemId : ''].join(':')
  draft.value = null
  loading.value = true
  problem.value = ''
  try {
    if (kind === 'CONCEPT') {
      concepts.value = (await collectionsService.list(props.eventId)) ?? []
      if (current() && !concepts.value.some((one) => one.id === form.itemId) && concepts.value.length) {
        form.itemId = concepts.value[0].id
        return
      }
    }
    const now = kind === 'CONCEPT' && !concepts.value.length ? null : (await crmService.approvalDraft(props.eventId, kind, kind === 'CONCEPT' ? form.itemId : null))?.data ?? null
    if (current()) draft.value = now
  } catch (failure) {
    if (current()) problem.value = getErrorMessage(failure)
  } finally {
    if (current()) loading.value = false
  }
}, { immediate: true })

async function send() {
  if (!shown.value || busy.value) return
  busy.value = true
  problem.value = ''
  try {
    await crmService.requestApproval(props.eventId, {
      kind: form.kind,
      title: shown.value.name || t(`approvals.kind.${form.kind}`),
      note: form.note.trim() || null,
      text: form.kind === 'MENU' ? form.text.trim() || null : null,
      dueDate: form.dueDate || null,
      spaceId: form.who === OWNER ? null : form.who,
      itemId: form.kind === 'CONCEPT' ? form.itemId : null,
    })
    emit('sent')
  } catch (failure) {
    problem.value = getErrorMessage(failure)
  } finally {
    busy.value = false
  }
}
</script>

<style scoped src="../dashboard/budget/budget-form.css"></style>
<style scoped>
.seen { display: grid; gap: 10px; padding: 14px; border: 1px solid var(--line, #ddd); border-radius: 12px; }
.seen h3, .seen p { margin: 0; }
.seen h3 { font-size: 16px; }
.quiet { color: var(--ink-3); font-size: 14px; }
.err { margin: 12px 0 0; }
</style>
