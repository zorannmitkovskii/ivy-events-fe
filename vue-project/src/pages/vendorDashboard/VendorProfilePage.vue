<template>
  <div class="vendor-profile">
    <PageHead :title="t('vendorWork.profile.title')" :subtitle="t('vendorWork.profile.subtitle')" />

    <p v-if="loadError" class="error" role="alert">{{ loadError }}</p>
    <p v-else-if="!form" class="muted">{{ t('common.loading') }}</p>

    <div v-else class="two-col">
      <section class="card form-card">
        <div class="pane-tabs" role="tablist">
          <button
            v-for="tab in TABS"
            :key="tab"
            type="button"
            role="tab"
            :aria-selected="active === tab"
            :class="{ on: active === tab }"
            @click="active = tab"
          >{{ tabLabel(tab) }}</button>
        </div>

        <!-- Its own forms, so it stands outside this one. -->
        <VendorServicesEditor v-show="active === 'services'" @changed="reloadApplication" />

        <form class="profile-form" @submit.prevent="save">
          <p v-if="locked" class="help" data-testid="profile-locked">{{ t('vendorStatus.locked') }}</p>
          <fieldset class="lockable" :disabled="locked">
          <div v-show="active === 'basic'" class="form-grid">
            <label class="field"><span>{{ t('vendorWork.profile.name') }} *</span><input v-model="form.name" required maxlength="160" /></label>
            <label class="field"><span>{{ t('vendorWork.profile.tagline') }}</span><input v-model="form.tagline" maxlength="120" /></label>
            <label class="field span2">
              <span>{{ t('vendorWork.profile.description') }} *</span>
              <textarea v-model="form.description" required rows="5"></textarea>
              <small>{{ t('vendorWork.profile.descriptionHelp') }}</small>
            </label>
            <label class="field"><span>{{ t('vendorWork.profile.city') }} *</span><input v-model="form.city" required maxlength="80" /></label>
            <div class="field"><label class="field-name" for="vendor-regions">{{ t('vendorRegions.title') }}</label>
              <RegionInput v-model="form.serviceArea" input-id="vendor-regions" /><small>{{ t('vendorRegions.help') }}</small></div>
          </div>

          <div v-show="active === 'services'" class="form-grid">
            <label class="field span2">
              <span>{{ t('vendorWork.profile.services') }}</span>
              <input v-model="form.services" maxlength="300" />
              <small>{{ t('vendorWork.profile.servicesHelp') }}</small>
            </label>
            <label class="field"><span>{{ t('vendorWork.profile.delivery') }}</span><input v-model="form.delivery" maxlength="120" /></label>
            <label class="field">
              <span>{{ t('vendorWork.profile.availability') }}</span>
              <select v-model="form.availabilityMode">
                <option value="ON_REQUEST">{{ t('vendorWork.profile.availabilityMode.ON_REQUEST') }}</option>
                <option value="FREE_DATES">{{ t('vendorWork.profile.availabilityMode.FREE_DATES') }}</option>
              </select>
            </label>
            <label class="field span2">
              <span>{{ t('vendorWork.profile.included') }}</span>
              <textarea v-model="form.included" rows="3" :placeholder="t('vendorWork.profile.includedPlaceholder')"></textarea>
            </label>
          </div>

          <div v-show="active === 'contact'" class="form-grid">
            <label class="field"><span>{{ t('vendorWork.profile.email') }}</span><input v-model="form.email" type="email" maxlength="200" /></label>
            <label class="field"><span>{{ t('vendorWork.profile.phone') }}</span><input v-model="form.phone" maxlength="40" /></label>
            <label class="field"><span>Instagram</span><input v-model="form.instagram" maxlength="200" /></label>
            <label class="field"><span>{{ t('vendorWork.profile.website') }}</span><input v-model="form.website" type="url" placeholder="https://" maxlength="200" /></label>
            <label class="show"><input v-model="form.showEmail" type="checkbox" /> {{ t('vendorRegions.showEmail') }}</label>
            <label class="show"><input v-model="form.showPhone" type="checkbox" /> {{ t('vendorRegions.showPhone') }}</label>
            <p class="help span2">{{ t('vendorWork.profile.contactHelp') }}</p>
          </div>

          <div v-show="active === 'faq'" class="faq">
            <p class="help">{{ t('vendorWork.profile.faqHelp') }}</p>
            <fieldset v-for="(item, index) in form.faq" :key="index" class="faq-item">
              <legend class="visually-hidden">{{ t('vendorWork.profile.faqItem', { n: index + 1 }) }}</legend>
              <label class="field"><span>{{ t('vendorWork.profile.question') }}</span><input v-model="item.question" maxlength="200" /></label>
              <label class="field"><span>{{ t('vendorWork.profile.answer') }}</span><textarea v-model="item.answer" rows="3" maxlength="1000"></textarea></label>
              <button type="button" class="link-btn" @click="form.faq.splice(index, 1)">{{ t('vendorWork.profile.removeQuestion') }}</button>
            </fieldset>
            <button type="button" class="btn btn-ghost btn-sm" @click="form.faq.push({ question: '', answer: '' })">
              + {{ t('vendorWork.profile.addQuestion') }}
            </button>
          </div>

          <div v-show="active === 'tags'">
            <VendorTagPicker v-model="tags" />
          </div>
          </fieldset>

          <ProfileChanged :stale="changed.stale.value" :busy="changed.busy.value" :typed="changed.typed.value" @reload="changed.reload" @use="changed.use" @dismiss="changed.dismiss" />
          <p v-if="changed.problem.value" class="error" role="alert">{{ changed.problem.value }}</p>
          <p v-if="saveError" class="error" role="alert">{{ saveError }}</p>
          <p v-if="savedAt" class="saved" role="status">{{ isPublic ? t('vendorWork.profile.saved') : t('vendorWork.profile.savedPrivate') }}</p>

          <div class="form-actions">
            <button type="submit" class="btn btn-primary btn-sm" :disabled="saving || locked">{{ isPublic ? t('vendorWork.profile.saveLive') : t('vendorWork.profile.save') }}</button>
            <RouterLink class="btn btn-ghost btn-sm" :to="{ name: 'vendor.microsite.preview' }">{{ t('vendorWork.profile.preview') }} ↗</RouterLink>
          </div>
        </form>
      </section>

      <aside class="card">
        <h3>{{ t('vendorWork.profile.statusTitle') }}</h3>
        <p class="lede">{{ t('vendorWork.profile.statusHint') }}</p>
        <ReadinessMeter :readiness="readiness" :approval-status="application?.approvalStatus ?? approvalStatus" />
        <RouterLink v-if="approvalStatus !== 'APPROVED'" class="text-link" :to="{ name: 'vendor.application' }">
          {{ t('vendorWork.profile.toApplication') }} →
        </RouterLink>
        <template v-else-if="isOwner && application?.draft && !application.draft.withdrawn">
          <p class="lede withdraw">{{ t('vendorDraft.withdrawHint') }}</p>
          <button type="button" class="link-btn" data-testid="withdraw" @click="withdraw">{{ t('vendorDraft.withdraw') }}</button>
        </template>
      </aside>
    </div>
  </div>
</template>

<script setup>
/**
 * The vendor's profile (2026 vendor design, "Мој профил").
 *
 * <p>Five tabs over one form, saved together: what the studio is, what it
 * offers, how to reach it, the questions couples ask before they write, and
 * the shared tags it is filed under (picked from the admin's list).
 * What is written on an approved profile is a draft until Ivy approves it
 * (VD-10); how to reach the vendor and the prices change at once.
 */
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import PageHead from '@/components/dashboard/shell/PageHead.vue'
import ReadinessMeter from '@/components/vendor/ReadinessMeter.vue'
import VendorServicesEditor from '@/components/vendor/VendorServicesEditor.vue'
import RegionInput from '@/components/vendor/RegionInput.vue'
import VendorTagPicker from '@/components/vendor/VendorTagPicker.vue'
import { tagsService } from '@/services/tags.service'
import { unwrap, vendorWorkspaceService } from '@/services/vendorWorkspace.service'
import { getErrorMessage } from '@/services/apiError'
import { vendorApplicationService } from '@/services/vendorDirectory.service'
import { confirmDialog } from '@/composables/useConfirm'
import { hasRole } from '@/services/auth.service'
import { useVendorProfile } from '@/composables/useVendorProfile'
import { useVendorApplication } from '@/composables/useVendorApplication'
import { useProfileVersion } from '@/composables/useProfileVersion'
import ProfileChanged from '@/components/vendor/ProfileChanged.vue'
import { useRoute } from 'vue-router'

const TABS = ['basic', 'services', 'contact', 'faq', 'tags']
const EDITABLE = [
  'name', 'tagline', 'description', 'city', 'serviceArea', 'services', 'delivery',
  'availabilityMode', 'included', 'email', 'phone', 'instagram', 'website',
]

const { t, locale } = useI18n()
const { reset: resetCachedProfile, load: reloadCachedProfile } = useVendorProfile()

const { application, locked, load: reloadApplication, replace: replaceApplication } = useVendorApplication()
const isOwner = hasRole('VENDOR')
const route = useRoute()

// The list of what is missing links straight to the tab that has it.
const active = ref('basic')
watch(() => route?.query?.tab, (tab) => { active.value = TABS.includes(tab) ? tab : 'basic' }, { immediate: true })
const form = ref(null)
const readiness = ref({ percent: 0, steps: [] })
const approvalStatus = ref('')
/** What is saved on an approved profile waits for approval; the button and the message say so (VD-10). */
const isPublic = computed(() => approvalStatus.value === 'APPROVED')
const loadError = ref('')
const saveError = ref('')
const saving = ref(false)
const savedAt = ref(null)
/** The shared tags picked, as slugs. Saved with the profile, through their own endpoint. */
const tags = ref([])

/** The tags tab is labelled from the shared tags' own copy. */
const tabLabel = (tab) => (tab === 'tags' ? t('tags.picker.tab') : t(`vendorWork.profile.tab.${tab}`))

const LABELS = {
  name: 'vendorWork.profile.name', tagline: 'vendorWork.profile.tagline', description: 'vendorWork.profile.description',
  city: 'vendorWork.profile.city', serviceArea: 'vendorRegions.title', services: 'vendorWork.profile.services',
  delivery: 'vendorWork.profile.delivery', availabilityMode: 'vendorWork.profile.availability', included: 'vendorWork.profile.included',
  email: 'vendorWork.profile.email', phone: 'vendorWork.profile.phone', website: 'vendorWork.profile.website',
  faq: 'vendorWork.profile.tab.faq', showEmail: 'vendorRegions.showEmail', showPhone: 'vendorRegions.showPhone',
}
/** Saved from another window meanwhile: what was typed here is kept beside the new version (VST-01). */
const changed = useProfileVersion({
  form: () => form.value,
  read: async () => apply(unwrap(await vendorWorkspaceService.profile())),
  words(key, value) {
    if (key === 'faq') return (value ?? []).map((item) => `${item.question}\n${item.answer}`).join('\n\n')
    if (key === 'availabilityMode') return t(`vendorWork.profile.availabilityMode.${value}`)
    if (typeof value === 'boolean') return t(value ? 'common.yes' : 'common.no')
    return String(value ?? '')
  },
  label: (key) => (LABELS[key] ? t(LABELS[key]) : 'Instagram'),
})

function apply(profile) {
  const next = Object.fromEntries(EDITABLE.map((key) => [key, profile?.[key] ?? '']))
  next.availabilityMode = next.availabilityMode || 'ON_REQUEST'
  next.showEmail = profile?.showEmail !== false
  next.showPhone = profile?.showPhone !== false
  next.faq = (profile?.faq ?? []).map((item) => ({ question: item.question ?? '', answer: item.answer ?? '' }))
  form.value = next
  changed.filled(profile?.version)
  readiness.value = profile?.readiness ?? { percent: 0, steps: [] }
  approvalStatus.value = profile?.approvalStatus ?? ''
}

onMounted(async () => {
  try {
    const [profile, mine] = await Promise.all([
      vendorWorkspaceService.profile(),
      tagsService.mine(locale.value),
    ])
    apply(unwrap(profile))
    tags.value = (unwrap(mine) ?? []).map((tag) => tag.slug)
  } catch (failure) {
    loadError.value = getErrorMessage(failure)
  }
})

/** Off the directory, with every booking and conversation kept. */
async function withdraw() {
  if (!await confirmDialog(t('vendorDraft.withdrawAsk'), { confirmLabel: t('vendorDraft.withdraw'), danger: true })) return
  try {
    replaceApplication(unwrap(await vendorApplicationService.setVisible(false)))
  } catch (failure) {
    saveError.value = getErrorMessage(failure)
  }
}

async function save() {
  saving.value = true
  saveError.value = ''
  savedAt.value = null
  try {
    const payload = {
      ...form.value,
      // Half-filled questions are dropped rather than saved as empty rows on the site.
      faq: form.value.faq.filter((item) => item.question.trim() && item.answer.trim()),
      version: changed.current() ?? undefined,
    }
    apply(unwrap(await vendorWorkspaceService.saveProfile(payload)))
    tags.value = (unwrap(await tagsService.setMine(tags.value, locale.value)) ?? []).map((tag) => tag.slug)
    changed.dismiss()
    savedAt.value = Date.now()
    // The sidebar's name comes from the cached profile; a renamed studio should show it.
    resetCachedProfile()
    reloadCachedProfile()
    reloadApplication()
  } catch (failure) {
    if (!changed.refused(failure)) saveError.value = getErrorMessage(failure)
  } finally {
    saving.value = false
  }
}
</script>

<style scoped src="../../components/agency/agency-panels.css"></style>

<style scoped>
.lockable { min-width: 0; margin: 0; padding: 0; border: 0; }
.lockable:disabled { opacity: 0.65; }
.form-actions .btn:disabled { opacity: 0.5; cursor: not-allowed; }

.two-col {
  display: grid;
  grid-template-columns: minmax(0, 1.25fr) minmax(300px, 0.85fr);
  gap: 16px;
  align-items: start;
}

.form-card {
  padding: 0;
  overflow: hidden;
}

.pane-tabs {
  display: flex;
  gap: 6px;
  padding: 12px 18px 0;
  border-bottom: 1px solid var(--line);
  overflow-x: auto;
}

.pane-tabs button {
  padding: 9px 10px;
  border: 0;
  border-bottom: 2px solid transparent;
  background: none;
  color: var(--ink-3);
  font-size: 14px;
  white-space: nowrap;
}

.pane-tabs button.on {
  border-color: var(--gold);
  color: var(--ivy);
  font-weight: 700;
}

.profile-form {
  padding: 18px;
}

.form-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px;
}

.span2 {
  grid-column: 1 / -1;
}

.show { display: flex; align-items: center; gap: 8px; font-size: 14px; }

.field > .field-name,
.field > span {
  display: block;
  margin-bottom: 5px;
  color: var(--ink-3);
  font-size: 12.5px;
  font-weight: 600;
}

.field input,
.field select,
.field textarea {
  width: 100%;
  min-height: 38px;
  padding: 8px 10px;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: var(--card);
  color: var(--ink);
  font: inherit;
  font-size: 14px;
}

.field small,
.help {
  display: block;
  margin-top: 4px;
  color: var(--ink-3);
  font-size: 12.5px;
}

.faq {
  display: flex;
  flex-direction: column;
  gap: 12px;
  align-items: flex-start;
}

.faq-item {
  width: 100%;
  margin: 0;
  padding: 12px;
  border: 1px solid var(--line);
  border-radius: 10px;
  display: grid;
  gap: 10px;
}

.link-btn {
  justify-self: start;
  border: 0;
  background: none;
  color: var(--rose-ink);
  font-size: 13px;
}

.form-actions {
  display: flex;
  gap: 8px;
  margin-top: 18px;
}

.card h3 {
  margin: 0 0 4px;
  font-size: 19px;
}

.text-link {
  display: inline-block;
  margin-top: 10px;
}

.saved {
  margin-top: 12px;
  color: var(--moss);
  font-weight: 600;
}

.error {
  margin-top: 12px;
  color: var(--rose-ink);
}

.muted {
  color: var(--ink-3);
}

@media (max-width: 1000px) {
  .two-col,
  .form-grid {
    grid-template-columns: 1fr;
  }
}
</style>
