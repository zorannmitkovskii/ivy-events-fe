<template>
  <div class="dash-page">
    <PageHeader :title="t('invitationLinks.title')" :subtitle="t('invitationLinks.subtitle')" />

    <div v-if="loading" class="s-card s-card-pad">
      {{ t("settings.loading") }}
    </div>

    <div v-else-if="error" class="s-card s-card-pad">
      <div class="empty-title">{{ t("settings.errorTitle") }}</div>
      <div class="empty-sub">{{ error }}</div>
      <div style="margin-top: 12px">
        <ButtonMain variant="main" @click="loadEvent">{{ t("settings.retry") }}</ButtonMain>
      </div>
    </div>

    <EmptyState v-else-if="event?.id === 'demo'" :title="t('setup.noEventTitle')" :body="t('setup.noEventBody')">
      <template #action>
        <router-link class="btn btn-primary" :to="{ name: 'EventCategoryPage', params: { lang: locale } }">{{ t('setup.noEventAction') }}</router-link>
      </template>
    </EmptyState>

    <EmptyState v-else-if="withoutInvitation" :title="t('withoutInvitation.linksTitle')" :body="t('withoutInvitation.linksBody')" />

    <template v-else-if="event">
      <!-- Edit invitation button -->
      <div v-if="editInvitationUrl" class="edit-inv-bar">
        <ButtonMain variant="main" @click="openEditInvitation">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="margin-right:6px"><path d="M17 3a2.83 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/><path d="m15 5 4 4"/></svg>
          {{ t('invitationLinks.editInvitation') }}
        </ButtonMain>
      </div>

      <!-- Nobody can open it yet: what is left, in the order it is done (US-03). -->
      <div v-if="!isActive" data-testid="share-not-yet">
        <PublishProblems
          v-if="problems.length"
          :problems="problems"
          :timezone="event.timezone || ''"
          :invitation-url="editorUrl"
          :title="t('invitationLinks.fillFirst', { count: problems.length })"
        />
        <PublishCallout v-if="canPublish" :category="event.categoryType" class="share-publish">
          <router-link v-if="previewTo" class="btn btn-ghost" :to="previewTo">{{ t('publishStep.preview') }}</router-link>
        </PublishCallout>
        <div v-else class="inactive-banner" role="status">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
          <span>{{ t(`invitationLinks.notYet.${notYet}`) }}</span>
          <ButtonMain v-if="notYet === 'pending'" variant="main" @click="loadEvent">{{ t('invitationLinks.checkAgain') }}</ButtonMain>
          <router-link v-if="notYet === 'gallery'" class="btn btn-primary" :to="{ name: 'dashboard.packages', params: { lang: locale } }">{{ t('printCard.seePackages') }}</router-link>
          <router-link v-if="notYet === 'noDesign'" class="btn btn-primary" :to="{ name: 'dashboard.invitations', params: { lang: locale } }">{{ t('invitationLinks.chooseDesign') }}</router-link>
        </div>
      </div>

      <template v-else>
      <section v-if="!isGallery" class="s-card s-card-pad share-how" data-testid="share-how">
        <label v-if="languages.length">{{ t('shareHow.language') }}
          <select v-model="shareLang" data-testid="share-language">
            <option value="">{{ t('shareHow.asInvitation') }}</option>
            <option v-for="code in languages" :key="code" :value="code">{{ t(`guestMail.lang.${code}`) }}</option>
          </select>
        </label>
        <p>{{ t('shareHow.who') }}
          <router-link :to="{ name: 'dashboard.guests', params: { lang: locale } }">{{ t('shareHow.each') }}</router-link>
          <router-link :to="{ name: 'dashboard.announcements', params: { lang: locale } }">{{ t('shareHow.announce') }}</router-link>
        </p>
      </section>
      <div class="links-grid">
        <!-- Regular Invitation (hidden for Gallery) -->
        <LinkCard
          v-if="!isGallery"
          :title="t('invitationLinks.regular')"
          :description="t('invitationLinks.regularDesc')"
          :url="inLanguage(regularUrl)"
          share
          qr-file-name="invitation-qr-code.png"
        />

        <!-- TD-20: a short video of it; the card shows itself only where videos are made. -->
        <InvitationVideoCard
          v-if="!isGallery && eventId && event.id !== 'demo'"
          :event-id="String(eventId)"
          :song="trackOfTheme(event.invitation?.theme)"
        />

        <!-- Close Friends (hidden for Gallery) -->
        <LinkCard
          v-if="!isGallery"
          :title="t('invitationLinks.closeFriends')"
          :description="t('invitationLinks.closeFriendsDesc')"
          :url="inLanguage(closeFriendsUrl)"
          share
          qr-file-name="close-friends-qr-code.png"
        />

        <!-- Gallery Upload -->
        <LinkCard
          :title="t('invitationLinks.gallery')"
          :description="`${t('invitationLinks.galleryDesc')} ${t('qrGallery.whoSees')}`"
          :url="galleryUrl"
          qr-file-name="gallery-qr-code.png"
        >
          <template #actions>
            <button type="button" class="card-btn" data-testid="print-card-gallery" @click="openCard('GALLERY')">
              <i class="bi bi-printer" aria-hidden="true"></i>
              {{ t('printCard.gallery.button') }}
            </button>
          </template>
          <!-- IVA-4.4: a new token for the link; the old ones stop working. -->
          <template v-if="canRenewGallery" #footer>
            <div class="gallery-renew" data-testid="gallery-renew">
              <p v-if="galleryLink?.legacy" class="gallery-renew-note" data-testid="gallery-legacy-note">
                {{ t('galleryAccess.legacyNote') }}
              </p>
              <p v-else class="gallery-renew-note">{{ t('galleryAccess.renewHint') }}</p>
              <button
                type="button"
                class="gallery-renew-btn"
                :disabled="renewing"
                data-testid="gallery-renew-button"
                @click="renewGalleryLink"
              >
                <i class="bi bi-arrow-repeat"></i>
                {{ renewing ? t('galleryAccess.renewing') : t('galleryAccess.renew') }}
              </button>
              <p v-if="renewMessage" class="gallery-renew-msg" :class="{ 'is-error': renewFailed }" role="status" data-testid="gallery-renew-result">
                {{ renewMessage }}
              </p>
            </div>
          </template>
        </LinkCard>

        <!-- Table Lookup (hidden for Gallery) -->
        <LinkCard
          v-if="!isGallery"
          :title="t('invitationLinks.tableLookup')"
          :description="t('invitationLinks.tableLookupDesc')"
          :url="tableLookupUrl"
          qr-file-name="table-lookup-qr-code.png"
        >
          <template #actions>
            <button type="button" class="card-btn" data-testid="print-card-table" @click="openCard('TABLE_LOOKUP')">
              <i class="bi bi-printer" aria-hidden="true"></i>
              {{ t('printCard.table.button') }}
            </button>
          </template>
        </LinkCard>
      </div>

      </template>

      <PrintCardDialog v-if="cardKind" :event-id="String(eventId)" :kind="cardKind" @close="cardKind = null" />
    </template>
  </div>
</template>

<script setup>
import PageHeader from '@/components/ui/PageHeader.vue'
import { ref, computed, onMounted } from "vue";
import { useI18n } from "vue-i18n";
import { useRouter } from "vue-router";
import { designOfEvent, invitationEditorRoute } from "@/utils/invitationEditorLink";
import EmptyState from "@/components/ui/EmptyState.vue";
import { plannedWithoutInvitation } from "@/utils/withoutInvitation";
import { eventsService } from "@/services/events.service";
import { onboardingStore, setSelectedCategory } from "@/store/onboarding.store";
import { EventCategoryEnum } from "@/enums/EventCategory";
import ButtonMain from "@/components/generic/ButtonMain.vue";
import InvitationVideoCard from "@/components/dashboard/settings/InvitationVideoCard.vue";
import { trackOfTheme } from "@/config/musicTracks.js";
import LinkCard from "@/components/dashboard/settings/LinkCard.vue";
import { eventAddressService, invitationLinkFor } from "@/services/eventAddress.service";
import PublishCallout from "@/components/dashboard/overview/PublishCallout.vue";
import PublishProblems from "@/components/payment/PublishProblems.vue";
import { canOfferPublish } from "@/utils/publishStep";
import { serverPublishProblems } from "@/utils/prePublishCheck";
import { getErrorMessage } from "@/services/apiError";
import { galleryLinkService } from "@/services/galleryLink.service";
import { confirmDialog } from "@/composables/useConfirm";
import { addOnsService } from "@/services/addOns.service";
import PrintCardDialog from "@/components/dashboard/settings/PrintCardDialog.vue";

const { t, locale } = useI18n();
const router = useRouter();

const event = ref(null);
/** The event's own address, when it has one switched on — it replaces the regular link. */
const address = ref(null);
const regularUrl = computed(() => invitationLinkFor(address.value, event.value?.invitationUrl));
const loading = ref(false);

/** The language the guests read the invitation in; it is written in the address, when that one has it. */
const LANG_IN_PATH = /^(https?:\/\/[^/]+)?\/(mk|sq|en)(?=[/?#]|$)/;
const shareLang = ref("");
const languages = computed(() => (LANG_IN_PATH.test(regularUrl.value || "") ? ["mk", "sq", "en"] : []));
const inLanguage = (url) => (shareLang.value ? String(url).replace(LANG_IN_PATH, `$1/${shareLang.value}`) : url);
const error = ref(null);

const eventId = ref(onboardingStore.eventId);

const isGallery = computed(() => onboardingStore.selectedCategory === EventCategoryEnum.GALLERY);
const status = computed(() => event.value?.status || onboardingStore.eventStatus || "");
const isActive = computed(() => status.value === "ACTIVE");
const design = computed(() => designOfEvent(event.value));
const canPublish = computed(() =>
  canOfferPublish({ status: status.value, category: event.value?.categoryType, hasInvitation: !!design.value }));

/** Why there is nothing to share, where "Publish" is not the next step. */
const notYet = computed(() => {
  if (status.value === "PENDING") return "pending";
  if (status.value !== "DRAFT") return "over";
  if (isGallery.value) return "gallery";
  return design.value ? "draft" : "noDesign";
});

/** What the server would refuse the publish for, asked before anybody pays. */
const problems = ref([]);
const editorUrl = computed(() =>
  design.value ? `/${locale.value}/invitations/${design.value}?eventId=${eventId.value}` : "");
const previewTo = computed(() =>
  design.value ? { path: `/${locale.value}/invitations/${design.value}`, query: { preview: "1", eventId: eventId.value } } : null);

async function loadProblems() {
  problems.value = [];
  if (status.value !== "DRAFT" || !design.value || isGallery.value) return;
  try {
    const res = await eventsService.publishProblems(eventId.value);
    problems.value = serverPublishProblems((res?.data ?? res)?.problems);
  } catch {
    // Not known here: the server says it again when publishing starts.
  }
}

/**
 * IVA-4.4: `{ galleryUrl, token, legacy }` from the gallery-link endpoint.
 * Null on a server from before it (404) or when it could not be read: then
 * the event's own address is shown and there is nothing to renew.
 */
const galleryLink = ref(null);
const renewing = ref(false);
const renewMessage = ref("");
const renewFailed = ref(false);
const galleryUrl = computed(() => galleryLink.value?.galleryUrl || event.value?.galleryUrl || "");
const canRenewGallery = computed(() => !!galleryLink.value && !!eventId.value && event.value?.id !== "demo");

async function renewGalleryLink() {
  if (renewing.value) return;
  const yes = await confirmDialog(t("galleryAccess.renewConfirm"), {
    confirmLabel: t("galleryAccess.renewConfirmAction"),
    danger: true,
  });
  if (!yes) return;
  renewing.value = true;
  renewMessage.value = "";
  renewFailed.value = false;
  try {
    const link = await galleryLinkService.renew(eventId.value);
    if (link) galleryLink.value = link;
    renewMessage.value = t("galleryAccess.renewed");
  } catch (e) {
    renewFailed.value = true;
    const status = e?.status ?? e?.response?.status;
    renewMessage.value = status === 403 ? getErrorMessage(e) : t("galleryAccess.renewFailed");
  } finally {
    renewing.value = false;
  }
}

/** TD-17: which card is open, GALLERY or TABLE_LOOKUP. */
const cardKind = ref(null);

/** The card comes with a gallery package; without one the button leads to the packages. */
async function openCard(kind) {
  if (!eventId.value) return;
  try {
    const res = await addOnsService.forEvent(eventId.value);
    if ((res?.data ?? res)?.hasGallery === false) {
      const go = await confirmDialog(t("printCard.needsGallery"), { confirmLabel: t("printCard.seePackages") });
      if (go) router.push({ name: "dashboard.packages", params: { lang: locale.value } });
      return;
    }
  } catch {
    // Could not ask: the dialog opens and the server decides.
  }
  cardKind.value = kind;
}

const closeFriendsUrl = computed(() => {
  if (event.value?.privateInvitationUrl) return event.value.privateInvitationUrl;
  const url = event.value?.invitationUrl;
  if (!url) return "";
  const sep = url.includes("?") ? "&" : "?";
  return `${url}${sep}isPrivate=true`;
});

// TD-06 §6: the editor of this event's invitation, with its id, in the
// screen's language (not the invitation's, which its own link carries).
const withoutInvitation = computed(() => event.value?.id !== "demo" && plannedWithoutInvitation(event.value));

const editInvitationUrl = computed(() => {
  if (!event.value || event.value.id === 'demo' || !eventId.value) return '';
  if (!design.value) return '';
  return router.resolve(invitationEditorRoute({ lang: locale.value, design: design.value, eventId: eventId.value })).href;
});

function openEditInvitation() {
  if (editInvitationUrl.value) {
    window.open(editInvitationUrl.value, '_blank');
  }
}

const tableLookupUrl = computed(() => {
  if (!eventId.value) return "";
  return `${window.location.origin}/${locale.value}/table-lookup?eventId=${eventId.value}`;
});

async function loadEvent() {
  loading.value = true;
  error.value = null;

  try {
    // See EventSettingsPage: no event, not the literal id "demo".
    if (!eventId.value) {
      event.value = {
        id: "demo",
        invitationUrl: `${window.location.origin}/${locale.value}/invitations/coastal-breeze?event=demo`,
        galleryUrl: `${window.location.origin}/${locale.value}/gallery?eventId=demo`,
        categoryType: "WEDDINGS",
      };
      return;
    }

    const id = eventId.value;
    const res = await eventsService.getById(id);
    const data = res?.data || res;
    const inv = data?.invitation || {};
    event.value = {
      ...data,
      invitationUrl: inv.invitationUrl || data.invitationUrl || '',
      galleryUrl: inv.galleryUrl || data.galleryUrl || '',
      privateInvitationUrl: inv.privateInvitationUrl || data.privateInvitationUrl || '',
      invitationName: inv.invitationName || '',
    };
    // Best effort: without it the ordinary invitation address is shown, which still works.
    address.value = await eventAddressService.get(id).catch(() => null);
    galleryLink.value = await galleryLinkService.get(id).catch(() => null);
    if (id !== eventId.value) return; // another event was chosen meanwhile (ST-02)

    const cat = data?.categoryType || data?.category || "";
    if (cat) {
      const upper = cat.toUpperCase().replace(/\s+/g, "_");
      const match = Object.values(EventCategoryEnum).find(v => v === upper);
      setSelectedCategory(match || cat);
    }
    await loadProblems();
  } catch (e) {
    error.value = getErrorMessage(e);
  } finally {
    loading.value = false;
  }
}

onMounted(loadEvent);
</script>

<style scoped>
.share-how { display: grid; gap: 10px; margin-bottom: 16px; }
.share-how label { display: grid; gap: 6px; max-width: 320px; font-size: 14px; font-weight: 600; }
.share-how select { min-height: 44px; padding: 0 12px; border: 1px solid var(--line, #ddd); border-radius: 10px; background: var(--card); color: inherit; font: inherit; font-size: 16px; }
.share-how p { display: flex; flex-wrap: wrap; align-items: center; gap: 0 16px; margin: 0; font-size: 14px; }
.share-how a { display: inline-flex; align-items: center; min-height: 44px; text-decoration: underline; }
.card-btn {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-height: 44px;
  padding: 0 16px;
  border: 1px solid var(--dash-charcoal);
  border-radius: 10px;
  background: transparent;
  color: var(--dash-charcoal);
  font: inherit;
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
}

.edit-inv-bar {
  margin-bottom: 16px;
}

.links-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(380px, 1fr));
  gap: 16px;
}

.s-card {
  background: var(--dash-cream-card);
  border-radius: var(--dash-radius);
  border: 1px solid var(--dash-cream-border);
  box-shadow: var(--dash-shadow-sm);
  padding: 24px;
}

.s-card-pad {
  padding: 20px 24px;
}

.gallery-renew {
  margin-top: 16px;
  padding-top: 14px;
  border-top: 1px solid var(--dash-cream-border);
}
.gallery-renew-note {
  margin: 0 0 10px;
  font-size: 13px;
  color: var(--dash-muted);
}
.gallery-renew-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 40px;
  padding: 8px 14px;
  border-radius: 10px;
  border: 1px solid var(--dash-cream-border);
  background: #fff;
  color: var(--dash-charcoal);
  font: inherit;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
}
.gallery-renew-btn:disabled { opacity: 0.6; cursor: progress; }
.gallery-renew-msg { margin: 10px 0 0; font-size: 13px; color: #2e7d32; }
.gallery-renew-msg.is-error { color: #b71c1c; }

.empty-title {
  font-family: var(--font-display);
  font-weight: 400;
  font-size: 18px;
  color: var(--dash-charcoal);
}

.empty-sub {
  margin-top: 6px;
  font-size: 13px;
  color: var(--dash-muted);
}

.inactive-banner {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 20px 24px;
  background: var(--dash-cream-card);
  border: 1.5px dashed var(--dash-cream-border);
  border-radius: var(--dash-radius);
  font-size: 14px;
  color: var(--dash-muted);
  text-align: center;
  justify-content: center;
  flex-wrap: wrap;
}

.share-publish {
  margin-top: 16px;
}

@media (max-width: 640px) {
  .links-grid {
    grid-template-columns: 1fr;
  }
}
</style>
