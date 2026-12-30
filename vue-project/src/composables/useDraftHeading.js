import { computed } from "vue";
import { useI18n } from "vue-i18n";
import { useRoute } from "vue-router";
import { hasPendingDraft, pendingDraftDesign } from "@/composables/useDraftSync";
import { useDesignName } from "@/composables/useDesignName";
import { packageIsForAnother } from "@/store/onboarding.store";
import { pendingGoogleRedirect } from "@/services/googleOAuth";
import { agencyDestination } from "@/utils/agencyDestination";

/**
 * For sign-up and sign-in: whether an invitation made as a guest is waiting,
 * and the one line above the title that names its design ("" without one).
 *
 * `draftFirst` says whether the page is about that invitation: not when a
 * package for something else was picked on the price list after it, and not
 * when they are signing in to the agency workspace (`forAgency`, AG-38).
 */
export function useDraftHeading() {
  const { t } = useI18n();
  const nameOfDesign = useDesignName();
  const draftWaiting = hasPendingDraft();
  // Read once: the Google flow clears its own note as soon as it goes on.
  const forAgency = !!agencyDestination(useRoute()?.query?.redirect || pendingGoogleRedirect());
  const draftFirst = computed(() => draftWaiting && !forAgency && !packageIsForAnother());
  const designLine = computed(() => {
    const name = draftFirst.value ? nameOfDesign(pendingDraftDesign()) : null;
    return name ? t("auth.draftNotice.design", { name }) : "";
  });
  return { draftWaiting, draftFirst, designLine, forAgency };
}
