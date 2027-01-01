<template>
  <div class="application">
    <header class="head">
      <h1>{{ t('vendorApp.title') }}</h1>
      <p class="sub">{{ t('vendorApp.subtitle') }}</p>
    </header>

    <p v-if="loading" class="state">{{ t('directory.loading') }}</p>

    <p v-else-if="!profile" class="error" role="alert">{{ error }}</p>

    <template v-else>
      <!-- Until it is approved, the banner above the page says the status. -->
      <p v-if="profile.approvalStatus === 'APPROVED'" class="status ok" role="status">
        {{ t('vendorApp.status.APPROVED') }}
      </p>

      <div class="completeness">
        <div class="bar"><div class="fill" :style="{ width: profile.completeness + '%' }"></div></div>
        <span>{{ t('vendorApp.complete', { n: profile.completeness }) }}</span>
      </div>

      <!-- Drawn from the schema the server sent, so one screen renders any
           vendor type and the two cannot drift apart. -->
      <fieldset class="card" :disabled="!editable">
        <legend class="visually-hidden">{{ t('vendorApp.title') }}</legend>

        <label v-for="field in profile.fields" :key="field.key" class="field">
          <span>
            {{ t(field.labelKey, readable(field.key)) }}
            <em v-if="field.required" class="required">{{ t('vendorApp.required') }}</em>
          </span>

          <textarea
            v-if="field.kind === 'LONG_TEXT'"
            v-model="values[field.key]"
            rows="4"
          ></textarea>
          <input
            v-else
            v-model="values[field.key]"
            :type="inputType(field.kind)"
          />
        </label>

        <ProfileChanged :stale="changed.stale.value" :busy="changed.busy.value" :typed="changed.typed.value" @reload="changed.reload" @use="changed.use" @dismiss="changed.dismiss" />

        <div class="buttons">
          <button class="btn" type="button" :disabled="busy" @click="save">{{ profile.approvalStatus === 'APPROVED' ? t('vendorWork.profile.saveLive') : t('vendorApp.save') }}</button>
          <button
            v-if="profile.approvalStatus === 'DRAFT' || profile.approvalStatus === 'CHANGES_REQUESTED'"
            class="link-btn"
            type="button"
            :disabled="busy || stillMissing.length > 0"
            @click="submitApplication"
          >
            {{ t('vendorApp.submit') }}
          </button>
        </div>
      </fieldset>

      <section v-if="profile.slug && editable" class="card">
        <h2>{{ t('vendorApp.address') }}</h2>
        <p class="address">/vendors/{{ categorySlug }}/{{ profile.slug }}</p>
        <label class="field">
          <span>{{ t('vendorApp.changeAddress') }}</span>
          <input v-model="newSlug" type="text" :placeholder="profile.slug" />
        </label>
        <!-- Said out loud: the old one keeps working, so renaming is not a
             decision somebody has to be afraid of. -->
        <p class="hint">{{ t('vendorApp.oldAddressKeepsWorking') }}</p>
        <button class="link-btn" :disabled="!newSlug.trim()" @click="changeSlug">
          {{ t('vendorApp.saveAddress') }}
        </button>
      </section>

      <p v-if="error || changed.problem.value" class="error" role="alert">{{ error || changed.problem.value }}</p>
    </template>
  </div>
</template>

<script setup>
import { getErrorMessage } from '@/services/apiError'
import { computed, onMounted, reactive, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { vendorApplicationService } from '@/services/vendorDirectory.service'
import { useVendorApplication } from '@/composables/useVendorApplication'
import { useProfileVersion } from '@/composables/useProfileVersion'
import ProfileChanged from '@/components/vendor/ProfileChanged.vue'

const { t } = useI18n()

// Shared with the banner above the page, so what is still missing there
// follows every save here.
const { application: profile, replace, submit } = useVendorApplication()
const busy = ref(false)
const values = reactive({})
const loading = ref(true)
const error = ref('')
const newSlug = ref('')

function unwrap(response) {
  return response?.data ?? response ?? null
}

const changed = useProfileVersion({
  form: () => values,
  read: async () => useLoadedProfile(unwrap(await vendorApplicationService.mine())),
  words: (key, value) => String(value ?? ''),
  label: (key) => t(profile.value?.fields?.find((field) => field.key === key)?.labelKey ?? key, readable(key)),
})

onMounted(load)

async function load() {
  loading.value = true
  try {
    useLoadedProfile(unwrap(await vendorApplicationService.mine()))
  } catch (e) {
    error.value = getErrorMessage(e)
  } finally {
    loading.value = false
  }
}

function useLoadedProfile(loaded) {
  replace(loaded)
  Object.keys(values).forEach(key => delete values[key])
  Object.assign(values, loaded?.values || {})
  changed.filled(loaded?.draft?.version)
}

/** What the application needs that is neither saved nor typed in this form. */
const stillMissing = computed(() =>
  (profile.value?.missing ?? []).filter(item => !String(values[item.key] ?? '').trim()))

/** @returns whether it was saved, so nothing unsaved is ever submitted */
async function save() {
  error.value = ''
  busy.value = true
  try {
    // Nulls rather than empty strings: a cleared field is a field with no
    // value, not a field containing nothing.
    const payload = Object.fromEntries(
      Object.entries(values).map(([key, value]) => [key, value === '' ? null : value]))
    useLoadedProfile(unwrap(await vendorApplicationService.updateFields(payload, changed.current())))
    changed.dismiss()
    return true
  } catch (e) {
    if (!changed.refused(e)) error.value = getErrorMessage(e)
    return false
  } finally {
    busy.value = false
  }
}

async function submitApplication() {
  if (!(await save())) return
  busy.value = true
  try {
    await submit()
  } catch (e) {
    error.value = getErrorMessage(e)
  } finally {
    busy.value = false
  }
}

async function changeSlug() {
  error.value = ''
  try {
    useLoadedProfile(unwrap(await vendorApplicationService.changeSlug(newSlug.value.trim())))
    newSlug.value = ''
  } catch (e) {
    error.value = getErrorMessage(e)
  }
}

const editable = computed(() => profile.value?.editable !== false)

const categorySlug = computed(() =>
  (profile.value?.type || 'OTHER').toLowerCase().replace(/_/g, '-'))

function inputType(kind) {
  if (kind === 'NUMBER' || kind === 'MONEY') return 'number'
  if (kind === 'URL') return 'url'
  return 'text'
}

function readable(value) {
  return (value || '').toLowerCase().replace(/_/g, ' ')
}
</script>

<style scoped>
.application { max-width: 640px; display: flex; flex-direction: column; gap: 16px; padding: 4px; }
.head h1 { margin: 0; font-size: 22px; }
.sub { margin: 4px 0 0; font-size: 13px; color: #6b6b6b; }

.status { margin: 0; padding: 10px 14px; border-radius: 8px; font-size: 13.5px; background: #f0efe9; }
.status.ok { background: #e6f2e2; color: #2f6b28; }

.completeness { display: flex; gap: 10px; align-items: center; font-size: 12.5px; color: #6b6b6b; }
.bar { flex: 1; height: 6px; border-radius: 3px; background: #ece8e0; overflow: hidden; }
.fill { height: 100%; background: var(--brand); transition: width 200ms ease; }

.card { border: 1px solid #ece8e0; border-radius: 10px; background: #fff; padding: 16px;
  display: flex; flex-direction: column; gap: 12px; }
.card h2 { margin: 0; font-size: 15px; }
.card:disabled { opacity: 0.6; }

.field { display: flex; flex-direction: column; gap: 4px; font-size: 13px; }
.field input, .field select, .field textarea {
  padding: 8px 10px; border: 1px solid #ddd8cf; border-radius: 8px;
  font-size: 14px; font-family: inherit;
}
.required { font-style: normal; color: #a3271f; font-size: 11px; margin-left: 4px; }

.address { margin: 0; font-family: ui-monospace, monospace; font-size: 13px; color: #4a4a4a; }
.hint { margin: 0; font-size: 11.5px; color: #8a8a8a; }

.buttons { display: flex; gap: 14px; align-items: center; }
.btn { align-self: flex-start; padding: 9px 16px; border: 0; border-radius: 8px;
  background: var(--brand); color: var(--on-ivy); font-size: 14px; cursor: pointer; }
.btn:disabled { opacity: 0.5; cursor: default; }
.link-btn { border: 0; background: none; color: var(--brand); cursor: pointer; font-size: 13px; padding: 0; }
.link-btn:disabled { opacity: 0.5; cursor: default; }

.state { color: #6b6b6b; }
.error { font-size: 13px; color: #a3271f; }

.visually-hidden {
  position: absolute; width: 1px; height: 1px; overflow: hidden;
  clip: rect(0 0 0 0); white-space: nowrap;
}
</style>
