<template>
  <div v-if="form">
    <!-- Event Details -->
    <div class="s-card" data-testid="settings-event-details">
      <h2 class="section-title">{{ t("settings.eventDetails") }}</h2>

      <!-- TD-06 §6: the names, date, place and language are the invitation's
           (its Info section): shown here, changed in the editor. -->
      <template v-if="locked">
        <p class="section-desc">{{ t("settings.inInvitationHint") }}</p>
        <dl class="details-grid" data-testid="settings-readonly">
          <div class="detail-row">
            <dt class="detail-label">{{ t("settings.eventName") }}</dt>
            <dd class="detail-value" data-testid="settings-name">{{ form.name || "—" }}</dd>
          </div>
          <div class="detail-row">
            <dt class="detail-label">{{ t("settings.eventDate") }}</dt>
            <dd class="detail-value" data-testid="settings-date">{{ dateLabel || "—" }}</dd>
          </div>
          <div class="detail-row">
            <dt class="detail-label">{{ t("settings.eventLocation") }}</dt>
            <dd class="detail-value" data-testid="settings-location">{{ locationLabel || "—" }}</dd>
          </div>
          <div class="detail-row">
            <dt class="detail-label">{{ t("settings.eventCategory") }}</dt>
            <dd class="detail-value">{{ categoryLabel || "—" }}</dd>
          </div>
          <div class="detail-row">
            <dt class="detail-label">{{ t("settings.language") }}</dt>
            <dd class="detail-value">{{ LANG_NAMES[form.lang] || form.lang || "—" }}</dd>
          </div>
        </dl>
        <div class="card-actions">
          <ButtonMain variant="main" data-testid="settings-edit-in-invitation" @click="$emit('edit-in-invitation')">
            {{ t("dashboardPreview.editInInvitation") }}
          </ButtonMain>
        </div>
      </template>

      <div v-else class="details-grid">
        <div class="detail-row">
          <label class="detail-label" for="s-name">{{ t("settings.eventName") }}</label>
          <input id="s-name" v-model="form.name" type="text" class="detail-input" />
        </div>

        <div class="detail-row">
          <label class="detail-label" for="s-date">{{ t("settings.eventDate") }}</label>
          <DateInput input-class="detail-input" v-model="form.date" />
        </div>

        <div class="detail-row detail-row--full">
          <label class="detail-label">{{ t("settings.eventLocation") }}</label>
          <div class="location-input-wrap">
            <AuthLocationInput
              v-model="form.locationObj"
              :label="''"
              :placeholder="t('settings.locationPh') || 'Search for a venue or address...'"
              :types="[]"
              :pickOnMapLabel="t('common.pickOnMap') || 'Pick on map'"
              :cancelLabel="t('common.cancel')"
              :useThisLocationLabel="t('common.useThisLocation') || 'Use this location'"
              :searchPlaceholder="t('common.searchPlaces') || 'Search places'"
              :locatingLabel="t('common.locateMe') || 'Locate me'"
              :locatingLabelLoading="t('common.locating') || 'Locating...'"
              :selectedLabel="t('common.selected') || 'Selected:'"
              :loadingAddressLabel="t('common.loadingAddress') || 'Loading address...'"
            />
          </div>
        </div>

        <div class="detail-row">
          <label class="detail-label" for="s-category">{{ t("settings.eventCategory") }}</label>
          <!-- Read-only, so it shows the category's name, not its code ("WEDDING"). -->
          <input id="s-category" :value="categoryLabel" type="text" class="detail-input" readonly />
        </div>

        <div class="detail-row">
          <label class="detail-label" for="s-lang">{{ t("settings.language") }}</label>
          <select id="s-lang" v-model="form.lang" class="detail-input detail-select">
            <option value="mk">{{ LANG_NAMES.mk }}</option>
            <option value="en">{{ LANG_NAMES.en }}</option>
            <option value="sq">{{ LANG_NAMES.sq }}</option>
          </select>
        </div>
      </div>
    </div>

    <div class="s-card">
      <TaskMailSetting @go-packages="$emit('go-packages')" />
      <TaskMailSetting :service="rsvpMailService" texts="settings.rsvpMail" test-id="rsvp-mail-switch" @go-packages="$emit('go-packages')" />
    </div>

    <!-- The invitation: its editor, or the choice of design while there is none -->
    <div v-if="!isGallery" class="s-card">
      <ButtonMain variant="main" data-testid="settings-edit-invitation" @click="$emit('edit-invitation')">
        {{ t("overview.editInvitation") }}
      </ButtonMain>
    </div>

  </div>
</template>

<script setup>
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import ButtonMain from "@/components/generic/ButtonMain.vue";
import DateInput from "@/components/generic/DateInput.vue";
import TaskMailSetting from "@/components/dashboard/settings/TaskMailSetting.vue";
import { rsvpMailService } from "@/services/rsvpMail.service";
import AuthLocationInput from "@/components/auth/AuthLocationInput.vue";

const { t, te, locale } = useI18n();

const props = defineProps({
  form: { type: Object, default: null },
  isGallery: { type: Boolean, default: false },
  saving: { type: Boolean, default: false },
  /** The event has an invitation: its names, date, place and language are edited there. */
  locked: { type: Boolean, default: false },
});

defineEmits(["save", "edit-invitation", "edit-in-invitation", "go-packages"]);

const LANG_NAMES = { mk: "Македонски", en: "English", sq: "Shqip" };

const categoryLabel = computed(() => {
  const code = String(props.form?.category || "").toUpperCase();
  return code && te(`eventTypes.${code}`) ? t(`eventTypes.${code}`) : props.form?.category || "";
});

const dateLabel = computed(() => {
  const raw = props.form?.date || "";
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(raw);
  if (!m) return raw;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return d.toLocaleDateString(locale.value, { year: "numeric", month: "long", day: "numeric" });
});

const locationLabel = computed(() => {
  const loc = props.form?.locationObj || {};
  return [loc.name, loc.address].filter((v, i, all) => v && all.indexOf(v) === i).join(", ");
});
</script>

<style scoped>
.s-card {
  background: #fff;
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-sm);
  border: 1px solid rgba(0, 0, 0, 0.06);
  padding: 24px;
  margin-bottom: 16px;
}

.section-title {
  font-size: 18px;
  font-weight: 700;
  color: var(--neutral-900);
  margin: 0 0 4px;
}

.section-desc {
  font-size: 13px;
  color: var(--neutral-500);
  margin: 0 0 16px;
}

.details-grid {
  display: grid;
  gap: 0;
  margin-top: 16px;
}

.detail-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 14px 0;
  border-bottom: 1px solid rgba(0, 0, 0, 0.06);
}
.detail-row:last-child { border-bottom: none; }

.detail-label {
  font-size: 14px;
  font-weight: 600;
  color: var(--neutral-500);
  flex-shrink: 0;
  margin-right: 16px;
}

.detail-input {
  font-size: 14px;
  font-weight: 600;
  color: var(--neutral-900);
  background: var(--bg-main, #f8f6f1);
  border: 1px solid var(--neutral-300, #ddd);
  border-radius: var(--radius-md, 8px);
  padding: 8px 12px;
  width: 280px;
  max-width: 100%;
  transition: border-color 0.15s ease;
}
.detail-input:focus {
  outline: none;
  border-color: var(--brand-gold, var(--brand-gold));
  box-shadow: 0 0 0 2px rgba(200, 162, 77, 0.15);
}
.detail-input[readonly] { opacity: 0.6; cursor: default; }
.detail-value { margin: 0; font-size: 14px; font-weight: 600; color: var(--neutral-900); text-align: right; overflow-wrap: anywhere; }
.card-actions { margin-top: 16px; }
.detail-select { cursor: pointer; appearance: auto; }

.detail-row--full {
  flex-direction: column;
  align-items: flex-start;
  gap: 6px;
}
.detail-row--full .location-input-wrap,
.location-input-wrap { width: 100%; }



@media (max-width: 640px) {
  .s-card { padding: 18px 16px; }
  .detail-row { flex-direction: column; align-items: flex-start; gap: 6px; }
  .detail-input { width: 100%; }
}
</style>
