import { computed } from "vue";
import { useI18n } from "vue-i18n";
import { hasPendingDraft, pendingDraftDesign } from "@/composables/useDraftSync";
import { useDesignName } from "@/composables/useDesignName";
import { packageIsForAnother } from "@/store/onboarding.store";

/**
 * For sign-up and sign-in: whether an invitation made as a guest is waiting,
 * and the one line above the title that names its design ("" without one).
 *
 * `draftFirst` says whether the page is about that invitation: not when a
 * package for something else was picked on the price list after it.
 */
export function useDraftHeading() {
  const { t } = useI18n();
  const nameOfDesign = useDesignName();
  const draftWaiting = hasPendingDraft();
  const draftFirst = computed(() => draftWaiting && !packageIsForAnother());
  const designLine = computed(() => {
    const name = draftFirst.value ? nameOfDesign(pendingDraftDesign()) : null;
    return name ? t("auth.draftNotice.design", { name }) : "";
  });
  return { draftWaiting, draftFirst, designLine };
}
