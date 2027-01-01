<template>
  <section aria-labelledby="add-ons-title">
    <div class="head">
      <div>
        <h2 id="add-ons-title" class="title">{{ t('adminAddOns.title') }}</h2>
        <p class="muted">{{ t('adminAddOns.intro') }}</p>
      </div>
      <button type="button" class="btn-main" data-testid="add-on-new" @click="open()">+ {{ t('adminAddOns.create') }}</button>
    </div>

    <p v-if="error" class="error" role="alert">
      {{ error }} <button type="button" class="link" @click="load">{{ t('guests.retry') }}</button>
    </p>
    <DataTable v-else :columns="columns" :rows="rows" row-key="id" :loading="loading" :empty-title="t('adminAddOns.empty')">
      <template #cell-name="{ row }">
        <strong>{{ row.nameI18n.mk }}</strong>
        <div class="muted small">{{ effectOf(row) }}</div>
      </template>
      <template #cell-packages="{ row }">
        <span class="small">{{ row.packages.map(packageLabel).join(', ') }}</span>
      </template>
      <template #cell-price="{ row }">
        <span class="price">{{ row.price != null ? `${row.price} ${row.currency}` : t('adminAddOns.noPrice') }}</span>
      </template>
      <template #cell-active="{ row }">
        <StatusPill :tone="row.active ? 'ok' : 'neutral'">{{ t(row.active ? 'adminAddOns.on' : 'adminAddOns.off') }}</StatusPill>
      </template>
      <template #cell-actions="{ row }">
        <div class="actions">
          <button type="button" class="btn" :data-testid="`add-on-edit-${row.id}`" @click="open(row)">{{ t('adminPackages.edit') }}</button>
          <button type="button" class="btn btn--danger" :data-testid="`add-on-delete-${row.id}`" @click="remove(row)">{{ t('adminPackages.delete') }}</button>
        </div>
      </template>
    </DataTable>

    <BaseModal :open="!!form" :title="t(editingId ? 'adminAddOns.editTitle' : 'adminAddOns.createTitle')" @close="close">
      <form v-if="form" id="add-on-form" class="form" novalidate @submit.prevent="save">
        <fieldset class="field">
          <legend>{{ t('adminPackages.name') }}</legend>
          <label v-for="language in LANGUAGES" :key="language" class="language">
            <span>{{ language.toUpperCase() }}</span>
            <input v-model="form.nameI18n[language]" type="text" maxlength="120" :data-testid="`add-on-name-${language}`">
          </label>
        </fieldset>
        <fieldset class="field">
          <legend>{{ t('adminPackages.description') }}</legend>
          <label v-for="language in LANGUAGES" :key="language" class="language">
            <span>{{ language.toUpperCase() }}</span>
            <textarea v-model="form.descriptionI18n[language]" rows="2" maxlength="1000" />
          </label>
        </fieldset>

        <fieldset class="field">
          <legend>{{ t('adminAddOns.afterPayment') }}</legend>
          <label v-for="kind in KINDS" :key="kind" class="choice">
            <input v-model="form.kind" type="radio" name="add-on-kind" :value="kind">
            <span><strong>{{ t(`adminAddOns.kinds.${kind}.name`) }}</strong><small>{{ t(`adminAddOns.kinds.${kind}.hint`) }}</small></span>
          </label>
        </fieldset>
        <label v-if="form.kind === 'STORAGE'" class="field">
          <span>{{ t('adminAddOns.gigabytes') }}</span>
          <input v-model.number="form.storageGb" type="number" min="1" max="1000" step="1" data-testid="add-on-gb">
        </label>
        <label v-if="form.kind === 'FEATURE'" class="field">
          <span>{{ t('adminAddOns.feature') }}</span>
          <select v-model="form.feature">
            <option v-for="feature in FEATURES" :key="feature" :value="feature">{{ packageLabel(feature) }}</option>
          </select>
        </label>

        <fieldset v-if="!alone(form)" class="field">
          <legend>{{ t('adminAddOns.packages') }}</legend>
          <label v-for="type in carriersFor(form.kind)" :key="type" class="choice">
            <input v-model="form.packages" type="checkbox" :value="type">
            <span>{{ packageLabel(type) }}</span>
          </label>
        </fieldset>

        <label class="field">
          <span>{{ t('adminPackages.price') }} (MKD)</span>
          <input v-model.number="form.price" type="number" min="1" step="1" data-testid="add-on-price">
        </label>
        <label v-if="form.kind !== 'FEATURE'" class="choice">
          <input v-model="form.repeatable" type="checkbox">
          <span>{{ t('adminAddOns.repeatable') }}</span>
        </label>
        <label class="choice">
          <input v-model="form.active" type="checkbox" data-testid="add-on-active">
          <span>{{ t('adminAddOns.active') }}</span>
        </label>
        <p v-if="formError" class="error" role="alert" data-testid="add-on-error">{{ formError }}</p>
      </form>
      <template #footer>
        <button type="button" class="btn" :disabled="saving" @click="close">{{ t('common.cancel') }}</button>
        <button type="submit" form="add-on-form" class="btn-main" :disabled="saving" data-testid="add-on-save">
          {{ t(saving ? 'adminPackages.saving' : 'adminPackages.update') }}
        </button>
      </template>
    </BaseModal>
  </section>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import BaseModal from '@/components/ui/BaseModal.vue'
import DataTable from '@/components/ui/DataTable.vue'
import StatusPill from '@/components/ui/StatusPill.vue'
import { confirmDialog } from '@/composables/useConfirm'
import { addOnsService } from '@/services/addOns.service'
import { getErrorMessage } from '@/services/apiError'
import { carriersFor, RSVP_PAGE } from '@/utils/addOns'

/** The administrator's price list of extra services. */
const LANGUAGES = ['mk', 'sq', 'en']
const KINDS = ['STORAGE', 'FEATURE', 'MANUAL']
/** Functions the application can switch on; mirrors the backend's list. */
const FEATURES = ['ADVANCED_CHECKIN', RSVP_PAGE]

const { t } = useI18n()
const rows = ref([])
const loading = ref(true)
const error = ref('')
const form = ref(null)
const editingId = ref(null)
const formError = ref('')
const saving = ref(false)

const columns = computed(() => [
  { key: 'name', label: t('adminPackages.name') },
  { key: 'packages', label: t('adminAddOns.packages') },
  { key: 'price', label: t('adminPackages.price') },
  { key: 'active', label: t('adminAddOns.status') },
  { key: 'actions', label: t('adminPackages.actions'), align: 'right' },
])

onMounted(load)

async function load() {
  loading.value = true
  error.value = ''
  try {
    const response = await addOnsService.list()
    rows.value = response?.data ?? response ?? []
  } catch (failure) {
    error.value = getErrorMessage(failure)
  } finally {
    loading.value = false
  }
}

function packageLabel(type) {
  return t(`adminRevenue.packages.${type}`)
}

function effectOf(row) {
  if (row.kind === 'STORAGE') return t('adminAddOns.addsSpace', { gb: row.storageGb })
  if (row.kind === 'FEATURE') return t('adminAddOns.turnsOn', { feature: packageLabel(row.feature) })
  return t('adminAddOns.kinds.MANUAL.name')
}

function texts(given) {
  return Object.fromEntries(LANGUAGES.map((language) => [language, given?.[language] ?? '']))
}

function open(row) {
  editingId.value = row?.id ?? null
  formError.value = ''
  form.value = {
    nameI18n: texts(row?.nameI18n),
    descriptionI18n: texts(row?.descriptionI18n),
    kind: row?.kind ?? 'MANUAL',
    storageGb: row?.storageGb ?? 2,
    feature: row?.feature ?? FEATURES[0],
    packages: [...(row?.packages ?? carriersFor('MANUAL'))],
    price: row?.price ?? null,
    repeatable: row?.repeatable ?? false,
    active: row?.active ?? false,
  }
}

/** Bought without a package, so none is asked for. */
const alone = (service) => service.kind === 'FEATURE' && service.feature === RSVP_PAGE

function close() {
  if (!saving.value) form.value = null
}

function problemWith(request) {
  if (!request.nameI18n.mk.trim()) return t('adminAddOns.errors.name')
  if (request.kind === 'STORAGE' && !(request.storageGb >= 1)) return t('adminAddOns.errors.gigabytes')
  if (!request.packages.length && request.feature !== RSVP_PAGE) return t('adminAddOns.errors.packages')
  if (request.price != null && !(request.price > 0)) return t('adminAddOns.errors.price')
  if (request.active && request.price == null) return t('adminAddOns.errors.activePrice')
  return ''
}

async function save() {
  const { kind, price } = form.value
  const request = {
    ...form.value,
    price: price === '' ? null : price,
    storageGb: kind === 'STORAGE' ? form.value.storageGb : null,
    feature: kind === 'FEATURE' ? form.value.feature : null,
    // A package chosen before the kind changed may not be on offer any more.
    packages: alone(form.value) ? [] : form.value.packages.filter((type) => carriersFor(kind).includes(type)),
  }
  formError.value = problemWith(request)
  if (formError.value || saving.value) return
  saving.value = true
  try {
    await (editingId.value ? addOnsService.update(editingId.value, request) : addOnsService.create(request))
    form.value = null
    await load()
  } catch (failure) {
    formError.value = getErrorMessage(failure)
  } finally {
    saving.value = false
  }
}

async function remove(row) {
  if (!(await confirmDialog(t('adminAddOns.confirmDelete', { name: row.nameI18n.mk }), { danger: true }))) return
  try {
    await addOnsService.remove(row.id)
    await load()
  } catch (failure) {
    error.value = getErrorMessage(failure)
  }
}
</script>

<style scoped>
.head { display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; margin-bottom: 16px; flex-wrap: wrap; }
.title { margin: 0 0 4px; font-size: 18px; font-weight: 700; color: var(--ink); }
.muted { margin: 0; color: var(--ink-3); font-size: 14px; }
.small { font-size: 13px; }
.price { font-size: 15px; font-weight: 700; white-space: nowrap; }
.actions { display: flex; justify-content: flex-end; gap: 6px; }
.btn, .btn-main { padding: 9px 16px; border-radius: 8px; font-size: 14px; font-weight: 600; cursor: pointer; }
.btn { border: 1px solid var(--line); background: var(--card); color: var(--ink-2); }
.btn:hover { background: var(--sunken); }
.btn--danger { color: #dc2626; }
.btn-main { border: 1px solid var(--brand-main); background: var(--brand-main); color: var(--on-ivy); }
.btn-main:hover { background: var(--brand-dark); }
.btn:disabled, .btn-main:disabled { opacity: 0.6; cursor: not-allowed; }
.link { border: none; background: none; color: inherit; text-decoration: underline; cursor: pointer; }
.error { margin: 0; padding: 8px 12px; background: #fef2f2; border: 1px solid #fecaca; border-radius: 8px; color: #b91c1c; font-size: 14px; }
.form { display: flex; flex-direction: column; gap: 18px; }
.field { display: flex; flex-direction: column; gap: 8px; margin: 0; padding: 0; border: none; font-size: 14px; }
.field legend, .field > span { padding: 0; margin-bottom: 4px; font-size: 14px; font-weight: 600; color: var(--ink-2); }
.field input:not([type='radio'], [type='checkbox']), .field select, .field textarea {
  width: 100%; padding: 9px 12px; border: 1px solid var(--line); border-radius: 8px; font: inherit; background: var(--card);
}
.language { display: flex; align-items: center; gap: 10px; }
.language span { width: 24px; font-size: 12px; font-weight: 700; color: var(--ink-3); }
.choice { display: flex; align-items: flex-start; gap: 10px; font-size: 14px; cursor: pointer; }
.choice input { width: 16px; height: 16px; margin-top: 2px; flex-shrink: 0; }
.choice small { display: block; color: var(--ink-3); }
</style>
