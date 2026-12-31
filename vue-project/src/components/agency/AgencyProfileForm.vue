<template>
  <form class="profile" novalidate data-testid="agency-profile" @submit.prevent="save">
    <p v-if="loading" role="status">{{ t("common.loading") }}</p>
    <template v-else-if="ready">
      <fieldset data-testid="profile-public">
        <legend>{{ t("agencyProfile.publicTitle") }} <em class="tag tag--public">{{ t("agencyProfile.public") }}</em></legend>
        <p>{{ t(published ? "agencyProfile.publicHint" : "agencyProfile.publicHintDraft") }}</p>
        <div class="profile__grid">
          <label v-for="field in PUBLIC" :key="field.key" :class="{ wide: field.wide }">
            <span>{{ t(`agencyProfile.fields.${field.key}`) }}</span>
            <input v-model="shown[field.key]" :type="field.type || 'text'" :maxlength="field.max" :autocomplete="field.auto" :data-testid="`public-${field.key}`" />
          </label>
        </div>
      </fieldset>

      <fieldset data-testid="profile-private">
        <legend>{{ t("agencyProfile.privateTitle") }} <em class="tag">{{ t("agencyProfile.private") }}</em></legend>
        <p>{{ t("agencyProfile.privateHint") }}</p>
        <div class="profile__grid">
          <label v-for="field in PRIVATE" :key="field.key" :class="{ wide: field.wide }">
            <span>{{ t(`agencyProfile.fields.${field.key}`) }}<template v-if="field.needed"> *</template></span>
            <input v-model="billing[field.key]" :type="field.type || 'text'" :maxlength="field.max" :inputmode="field.mode" :data-testid="`billing-${field.key}`"
                   :aria-invalid="!!problems[field.key]" :aria-describedby="problems[field.key] ? `billing-${field.key}-problem` : undefined" />
            <small v-if="problems[field.key]" :id="`billing-${field.key}-problem`" class="profile__error">{{ problemOf(field.key) }}</small>
          </label>
          <label class="profile__check wide"><input v-model="billing.vatPayer" type="checkbox" /> {{ t("vendorPlan.vatPayer") }}</label>
        </div>
        <p class="profile__note">{{ t("agencyProfile.issuedStay") }}</p>
      </fieldset>

      <section class="profile__seen" data-testid="profile-seen">
        <h3>{{ t("agencyProfile.seen") }}</h3>
        <p v-if="!seen.length">{{ t("agencyProfile.seenNothing") }}</p>
        <ul v-else><li v-for="line in seen" :key="line.key"><b>{{ t(`agencyProfile.fields.${line.key}`) }}:</b> {{ line.value }}</li></ul>
      </section>

      <div>
        <ButtonMain type="submit" variant="main" :disabled="saving" data-testid="profile-save">{{ t("common.save") }}</ButtonMain>
      </div>
    </template>
    <p v-if="saved" role="status">{{ t("agencyProfile.saved") }}</p>
    <p v-if="error" class="profile__error" role="alert">{{ error }}</p>
  </form>
</template>

<script setup>
/**
 * The agency's business profile (AG-47). What everybody will see is said, and
 * listed as it will stand, before it is saved; the company and the billing
 * contact are for invoices alone. A failed save leaves everything as typed.
 */
import { computed, onMounted, reactive, ref } from "vue";
import { useI18n } from "vue-i18n";
import ButtonMain from "@/components/generic/ButtonMain.vue";
import { agencyProfileService } from "@/services/agencyProfile.service";
import { getErrorMessage } from "@/services/apiError";

const PUBLIC = [
  { key: "name", max: 120, auto: "organization", wide: true },
  { key: "phone", max: 40, type: "tel", auto: "tel" },
  { key: "email", max: 200, type: "email", auto: "email" },
  { key: "address", max: 300, auto: "street-address" },
  { key: "city", max: 120, auto: "address-level2" },
];
const PRIVATE = [
  { key: "companyName", max: 200, needed: true, wide: true },
  { key: "taxId", max: 40, needed: true, mode: "numeric" },
  { key: "city", max: 120, needed: true },
  { key: "address", max: 300, needed: true, wide: true },
  { key: "contactName", max: 160, wide: true },
  { key: "contactPhone", max: 40, type: "tel" },
  { key: "contactEmail", max: 200, type: "email" },
];
const PROBLEMS = ["required", "thirteenDigits", "email", "tooLong"];

const { t } = useI18n();

const shown = reactive({});
const billing = reactive({});
const published = ref(false);
const billingSaved = ref(false);
const problems = ref({});
const loading = ref(true);
const ready = ref(false);
const saving = ref(false);
const saved = ref(false);
const error = ref("");
/** The billing as it was filled in for them; until it is touched there is nothing of theirs to save. */
let offered = "";

const seen = computed(() => PUBLIC.map(({ key }) => ({ key, value: shown[key]?.trim() })).filter((line) => line.value));
const problemOf = (field) => t(`agencyProfile.problem.${PROBLEMS.includes(problems.value[field]) ? problems.value[field] : "required"}`);

function adopt(profile) {
  for (const { key } of PUBLIC) shown[key] = profile?.shown?.[key] ?? "";
  for (const { key } of PRIVATE) billing[key] = profile?.billing?.[key] ?? "";
  billing.vatPayer = !!profile?.billing?.vatPayer;
  published.value = !!profile?.published;
  billingSaved.value = !!profile?.billingSaved;
  offered = JSON.stringify(billing);
}

onMounted(async () => {
  try {
    adopt(await agencyProfileService.get());
    ready.value = true;
  } catch (failure) {
    error.value = getErrorMessage(failure);
  } finally {
    loading.value = false;
  }
});

async function save() {
  if (saving.value) return;
  saving.value = true;
  saved.value = false;
  error.value = "";
  problems.value = {};
  try {
    const touched = billingSaved.value || JSON.stringify(billing) !== offered;
    adopt(await agencyProfileService.save({ shown: { ...shown }, ...(touched && { billing: { ...billing } }) }));
    saved.value = true;
  } catch (failure) {
    problems.value = failure?.validationErrors ?? {};
    error.value = Object.keys(problems.value).length ? t("agencyProfile.check") : getErrorMessage(failure);
  } finally {
    saving.value = false;
  }
}
</script>

<style scoped>
.profile { display: grid; gap: 20px; }
.profile p { margin: 0; }
.profile fieldset { min-width: 0; margin: 0; padding: 0; border: 0; }
.profile legend { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; padding: 0; font-size: 18px; font-weight: 600; }
.profile fieldset > p { color: var(--ink-2); }
.tag { padding: 2px 10px; border: 1px solid var(--line-2); border-radius: 999px; font-size: 13px; font-style: normal; font-weight: 600; }
.tag--public { border-color: var(--ivy); background: var(--ivy); color: var(--on-ivy); }
.profile__grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; margin: 12px 0; }
.profile__grid label { display: grid; align-content: start; gap: 6px; }
.profile__grid .wide { grid-column: 1 / -1; }
.profile__grid input:not([type="checkbox"]) { width: 100%; min-height: 44px; padding: 0 12px; border: 1px solid var(--line-2); border-radius: 10px; background: var(--card); color: inherit; font: inherit; }
.profile__grid input[aria-invalid="true"] { border-color: var(--rose-ink); }
.profile__grid .profile__check { display: flex; align-items: center; min-height: 44px; }
.profile__error { color: var(--rose-ink); }
.profile__seen { padding: 14px 16px; border: 1px solid var(--line); border-radius: 12px; background: var(--mist); }
.profile__seen h3 { margin: 0 0 6px; font-size: 16px; }
.profile__seen ul { margin: 0; padding: 0; list-style: none; overflow-wrap: anywhere; }
@media (max-width: 600px) { .profile__grid { grid-template-columns: minmax(0, 1fr); } }
</style>
